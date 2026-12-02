// CI-only inventory and completion guards. No reports or credentials cross jobs:
// the plan exports only browser engines and a digest of lifecycle-owned discovery.
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINES = ['chromium', 'firefox', 'webkit'];
class QualificationError extends Error {}
const fail = message => { throw new QualificationError(message); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const read = path => JSON.parse(readFileSync(path, 'utf8'));
// Fingerprints use canonical UTF-8 order, independent of host locale and ICU.
const compareText = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
export const engineOf = name => {
    if (typeof name !== 'string' || !/^[a-z]+-[a-z0-9-]+$/.test(name)
        || !ENGINES.includes(name.split('-')[0])) fail('Project has no supported browser-engine partition');
    return name.split('-')[0];
};

/** Full title includes describe/parameterization; source lines and checkout paths are not identity. */
export function testRows(report) {
    if (!Array.isArray(report?.suites) || !Array.isArray(report.errors) || report.errors.length)
        fail('Missing discovery/report or run-level errors');
    const rows = [], seen = new Set();
    const visit = (suite, trail) => {
        for (const spec of suite.specs ?? []) for (const test of spec.tests ?? []) {
            if (!spec.file || typeof spec.title !== 'string' || !spec.title || !test.projectName)
                fail('Malformed test identity');
            const key = JSON.stringify([test.projectName, spec.file, ...trail, spec.title]);
            if (seen.has(key)) fail('Duplicate test identity');
            seen.add(key);
            rows.push({ key, project: test.projectName, test });
        }
        for (const child of suite.suites ?? []) visit(child, [...trail, child.title]);
    };
    for (const suite of report.suites) visit(suite, [suite.title]);
    if (!rows.length) fail('Empty test inventory');
    return rows.sort((a, b) => compareText(a.key, b.key));
}

export function inventory(report) {
    const configured = report?.config?.projects;
    if (!Array.isArray(configured) || !configured.length
        || configured.some(p => p.retries !== 0 || p.repeatEach !== 1))
        fail('Missing projects, retries or repeated executions are not admitted');
    const projects = configured.map(p => p.name).sort(compareText);
    if (new Set(projects).size !== projects.length) fail('Duplicate project');
    projects.forEach(engineOf);
    const rows = testRows(report);
    if (!same([...new Set(rows.map(r => r.project))].sort(compareText), projects))
        fail('Every configured project must have a nonempty inventory');
    const tests = rows.map(({ key, project, test }) => {
        if (!['passed', 'skipped'].includes(test.expectedStatus)) fail('Unexpected test expectation');
        return { key, project, declaredSkip: test.expectedStatus === 'skipped',
            skips: (test.annotations ?? []).filter(a => a.type === 'skip').map(a => a.description ?? null) };
    });
    return { projects, tests };
}

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function partitionPlan(found) {
    const engine = [...new Set(found.projects.map(engineOf))].sort(compareText);
    if (!engine.length) fail('Empty partition plan');
    return { matrix: { engine }, inventory: digest(found) };
}

/** The native matrix result covers every expansion; fail-fast is disabled in the workflow. */
export function aggregate(needs) {
    if (!needs || !same(Object.keys(needs).sort(compareText), ['browsers', 'plan'])
        || needs.plan?.result !== 'success' || needs.browsers?.result !== 'success')
        fail('Every prerequisite and browser partition must succeed');
    const output = needs.plan.outputs;
    if (!/^[a-f0-9]{64}$/.test(output?.inventory ?? '')) fail('Missing inventory identity');
    const matrix = JSON.parse(output.matrix ?? 'null');
    if (!matrix || !same(Object.keys(matrix), ['engine']) || !Array.isArray(matrix.engine)
        || !matrix.engine.length || new Set(matrix.engine).size !== matrix.engine.length
        || matrix.engine.some(e => !ENGINES.includes(e))) fail('Missing or invalid partition plan');
}

export function qualify(snapshot, report, record, context) {
    if (!snapshot || !same(snapshot.context, context) || typeof snapshot.discoveryRunId !== 'string'
        || !snapshot.discoveryRunId || snapshot.inventory !== digest(snapshot.found))
        fail('Stale or malformed discovery identity');
    const engine = snapshot.engine;
    if (!ENGINES.includes(engine)) fail('Unknown engine');
    const expected = snapshot.found.tests.filter(t => engineOf(t.project) === engine);
    const projects = snapshot.found.projects.filter(p => engineOf(p) === engine);
    const rows = testRows(report);
    if (!expected.length || !same(rows.map(r => r.key), expected.map(r => r.key)))
        fail('Executed inventory differs from the complete partition');
    const command = ['test', `--project=${engine}-*`];
    if (!record || record.runId === snapshot.discoveryRunId || record.mode !== 'disposable'
        || record.state !== 'complete' || !same(record.command?.slice(1), command)
        || !same(report.config?.argv?.slice(2), command)
        || !record.docker?.daemonId || !['removed', 'absent'].includes(record.temp?.state)
        || !Array.isArray(record.intents) || !record.intents.length
        || record.intents.some(i => !['removed', 'absent'].includes(i.state))
        || ['backend', 'postgres', 'minio', 'minio-init'].some(role =>
            !record.intents.some(i => i.kind === 'container' && i.role === role)))
        fail('Missing completed disposable-suite ownership and cleanup evidence');
    const start = Date.parse(report.stats?.startTime), admitted = Date.parse(record.startedAt);
    if (!Number.isFinite(start) || !Number.isFinite(admitted) || start < admitted
        || !Number.isFinite(report.stats?.duration) || report.stats.duration <= 0)
        fail('Report does not belong to the admitted suite interval');
    if (report.config?.workers !== 1 || !Array.isArray(report.config.projects)
        || !same(report.config.projects.map(p => p.name).sort(compareText), snapshot.found.projects)
        || report.config.projects.some(p => p.retries !== 0 || p.repeatEach !== 1))
        fail('Partition must retain one worker and zero retries');
    let passed = 0, skipped = 0;
    for (const [index, { test }] of rows.entries()) {
        const result = test.results;
        if (!Array.isArray(result) || result.length !== 1 || result[0].retry !== 0)
            fail('Missing, duplicate or retried test execution');
        if (test.expectedStatus === 'skipped' && test.status === 'skipped' && result[0].status === 'skipped'
            && (test.annotations ?? []).some(a => a.type === 'skip')) skipped++;
        else if (!expected[index].declaredSkip && test.expectedStatus === 'passed' && test.status === 'expected'
            && result[0].status === 'passed') passed++;
        else fail('Failed, interrupted or unexplained test outcome');
        if (expected[index].skips.some(reason => !(test.annotations ?? []).some(a => a.type === 'skip'
            && (a.description ?? null) === reason))) fail('Declared skip applicability changed');
    }
    if (projects.some(p => !rows.some(r => r.project === p && r.test.results[0].status === 'passed')))
        fail('Empty or all-skipped project');
    if (report.stats.expected !== passed || report.stats.skipped !== skipped
        || report.stats.unexpected !== 0 || report.stats.flaky !== 0) fail('Inconsistent result totals');
    return { passed, skipped, tests: rows.length, projects: projects.length, durationMs: report.stats.duration };
}

function contextAt(e2e) {
    // Qualified macOS/Ubuntu system tools must not be selected by checkout PATH entries.
    const git = spawnSync('/usr/bin/git', ['rev-parse', 'HEAD'], { cwd: e2e, encoding: 'utf8' });
    const sha = git.stdout?.trim();
    if (git.status !== 0 || !/^[a-f0-9]{40}$/.test(sha)
        || process.env.GITHUB_SHA && process.env.GITHUB_SHA !== sha) fail('Checked-out source identity mismatch');
    return { sha, run: process.env.GITHUB_RUN_ID ?? null, attempt: process.env.GITHUB_RUN_ATTEMPT ?? null };
}
function inspect(e2e) {
    const result = spawnSync('/usr/bin/python3', ['fixtures/lifecycle.py', 'inspect'], { cwd: e2e, encoding: 'utf8' });
    if (result.status !== 0) fail('Lifecycle inventory is unavailable');
    const inspected = JSON.parse(result.stdout);
    if (inspected.earlierIdentityRecords?.length) fail('Unresolved earlier checkout identity');
    return inspected.record;
}
function discover(e2e) {
    const env = { ...process.env };
    for (const key of ['E2E_BASE_URL', 'E2E_API_URL', 'E2E_USERNAME', 'E2E_PASSWORD', 'E2E_BACKEND_IMAGE', 'E2E_POSTGRES_IMAGE']) delete env[key];
    // --list does not run globalSetup. Match its non-secret feature flags so describe-level
    // skip declarations represent the disposable fixture, without starting a stack.
    Object.assign(env, { E2E_STACK: 'disposable', E2E_MATERIAL_FILES: '1', E2E_WORKERS: '1',
        E2E_QUIZ_AUTO_SUBMIT_ENABLED: 'true', PLAYWRIGHT_JSON_OUTPUT_FILE: join(e2e, 'test-results/results.json') });
    const child = spawnSync('/usr/bin/python3', ['fixtures/lifecycle.py', 'run', '--', join(e2e, 'node_modules/.bin/playwright'),
        'test', '--list', '--reporter=json'], { cwd: e2e, env, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 8 * 1024 * 1024 });
    if (child.status !== 0) fail('Lifecycle-owned discovery failed');
    const record = inspect(e2e);
    if (!record?.runId || record.state !== 'complete'
        || !same(record.command?.slice(1), ['test', '--list', '--reporter=json']))
        fail('Discovery ownership did not complete');
    return { found: inventory(read(join(e2e, 'test-results/results.json'))), discoveryRunId: record.runId };
}

async function main() {
    const [command, snapshotFile] = process.argv.slice(2);
    const e2e = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    if (command === 'gate') { aggregate(JSON.parse(process.env.E2E_NEEDS ?? 'null')); return; }
    const context = contextAt(e2e);
    if (command === 'plan' || command === 'discover') {
        const { found, discoveryRunId } = discover(e2e), plan = partitionPlan(found);
        console.log(`Discovered ${found.tests.length} executions across ${found.projects.length} projects (${plan.matrix.engine.length} engine partitions).`);
        if (command === 'plan') {
            if (!process.env.GITHUB_OUTPUT) fail('GITHUB_OUTPUT is required');
            appendFileSync(process.env.GITHUB_OUTPUT, `matrix=${JSON.stringify(plan.matrix)}\ninventory=${plan.inventory}\n`);
        } else {
            const engine = process.env.E2E_ENGINE;
            if (!snapshotFile || !plan.matrix.engine.includes(engine) || plan.inventory !== process.env.E2E_EXPECTED_INVENTORY)
                fail('Partition does not match the source plan');
            writeFileSync(snapshotFile, JSON.stringify({ context, found, engine, inventory: plan.inventory,
                discoveryRunId }), { mode: 0o600 });
        }
        return;
    }
    if (command === 'verify') {
        if (process.env.E2E_OUTCOME !== 'success' || process.env.CLEANUP_OUTCOME !== 'success')
            fail('Suite and independent cleanup must both succeed');
        const result = qualify(read(snapshotFile), read(join(e2e, 'test-results/results.json')), inspect(e2e), context);
        console.log(`Qualified partition: ${JSON.stringify(result)}`);
        return;
    }
    fail('Use plan, discover <snapshot>, verify <snapshot> or gate');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch(error => {
        // Parser, filesystem and subprocess diagnostics may contain private data.
        console.error(`E2E partition qualification failed: ${error instanceof QualificationError
            ? error.message : 'evidence unavailable or malformed; inspect the preceding step outcomes and private local evidence'}.`);
        process.exitCode = 1;
    });
}
