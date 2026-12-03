// CI-only inventory and completion guards. No reports or credentials cross jobs:
// the plan exports only partition IDs, engines/selectors and an owned-inventory digest.
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINES = ['chromium', 'firefox', 'webkit'];
// CT34's minimum browser/device coverage; additional projects remain dynamic.
const REQUIRED_PROJECTS = ['chromium-desktop', 'chromium-mobile', 'firefox-desktop', 'webkit-desktop', 'webkit-mobile'];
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

/** Keep Chromium/Firefox grouped; each WebKit project owns an independent stack. */
export const partitionOf = project => engineOf(project) === 'webkit' ? project : engineOf(project);
export function partitionSpec(partition) {
    if (partition === 'chromium' || partition === 'firefox')
        return { partition, engine: partition, selector: `${partition}-*` };
    if (engineOf(partition) === 'webkit') return { partition, engine: 'webkit', selector: partition };
    fail('Unknown browser partition');
}

function matrixPartitions(matrix) {
    if (!matrix || !same(Object.keys(matrix), ['include']) || !Array.isArray(matrix.include) || !matrix.include.length)
        fail('Missing or invalid partition plan');
    const partitions = matrix.include.map(entry => {
        if (!entry || !same(Object.keys(entry).sort(compareText), ['engine', 'partition', 'selector']))
            fail('Missing or invalid partition plan');
        const expected = partitionSpec(entry.partition);
        if (entry.engine !== expected.engine || entry.selector !== expected.selector)
            fail('Partition engine or selector differs from its admitted projects');
        return entry.partition;
    });
    if (new Set(partitions).size !== partitions.length
        || REQUIRED_PROJECTS.some(project => !partitions.includes(partitionOf(project))))
        fail('Missing or invalid partition plan');
    return partitions;
}

/** Full title includes describe/parameterization; source lines and checkout paths are not identity. */
export function testRows(report) {
    if (!Array.isArray(report?.suites) || !Array.isArray(report.errors) || report.errors.length)
        fail('Missing discovery/report or run-level errors');
    const rows = [], seen = new Set();
    const visit = (suite, trail) => {
        for (const spec of suite.specs ?? []) {
            if (!Array.isArray(spec.tests) || !spec.tests.length) fail('Malformed or empty test specification');
            for (const test of spec.tests) {
                if (!spec.file || typeof spec.title !== 'string' || !spec.title || !test.projectName)
                    fail('Malformed test identity');
                const key = JSON.stringify([test.projectName, spec.file, ...trail, spec.title]);
                if (seen.has(key)) fail('Duplicate test identity');
                seen.add(key);
                rows.push({ key, project: test.projectName, test });
            }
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
    if (REQUIRED_PROJECTS.some(name => !projects.includes(name))) fail('Missing mandatory browser/device project');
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
    const include = [...new Set(found.projects.map(partitionOf))].sort(compareText).map(partitionSpec);
    matrixPartitions({ include });
    return { matrix: { include }, inventory: digest(found) };
}

/** Also require GitHub's job records: a matrix wrapper can conceal an unacquired/cancelled leg. */
export function aggregate(needs, pages, context) {
    if (!needs || !same(Object.keys(needs).sort(compareText), ['browsers', 'plan'])
        || needs.plan?.result !== 'success' || needs.browsers?.result !== 'success')
        fail('Every prerequisite and browser partition must succeed');
    const output = needs.plan.outputs;
    if (!/^[a-f0-9]{64}$/.test(output?.inventory ?? '')) fail('Missing inventory identity');
    const matrix = JSON.parse(output.matrix ?? 'null');
    const partitions = matrixPartitions(matrix);
    if (!context || !/^[a-f0-9]{40}$/.test(context.sha ?? '')
        || !/^[1-9][0-9]*$/.test(context.run ?? '') || !/^[1-9][0-9]*$/.test(context.attempt ?? '')
        || !Array.isArray(pages) || !pages.length) fail('Missing GitHub job evidence');
    const jobs = [];
    for (const page of pages) {
        if (!Array.isArray(page?.jobs) || !Number.isSafeInteger(page.total_count) || page.total_count < 1)
            fail('Malformed GitHub job listing');
        jobs.push(...page.jobs);
    }
    if (pages.some(page => page.total_count !== jobs.length)
        || jobs.some(job => !Number.isSafeInteger(job?.id) || job.id < 1
            || String(job.run_id) !== context.run || String(job.run_attempt) !== context.attempt
            || job.head_sha !== context.sha)
        || new Set(jobs.map(job => job.id)).size !== jobs.length) fail('Incomplete or unrelated GitHub job listing');
    const expected = ['E2E inventory and infrastructure', ...partitions.map(partition => `E2E browser (${partition})`)];
    for (const name of expected) {
        const named = jobs.filter(job => job.name === name);
        if (named.length !== 1 || named[0].status !== 'completed' || named[0].conclusion !== 'success')
            fail('Every planned GitHub job must have one completed successful evaluation');
    }
    if (jobs.some(job => job.name?.startsWith('E2E browser (') && !expected.includes(job.name)))
        fail('Unexpected browser partition');
}

export function qualify(snapshot, report, record, context) {
    if (!snapshot || !same(snapshot.context, context) || typeof snapshot.discoveryRunId !== 'string'
        || !snapshot.discoveryRunId || snapshot.inventory !== digest(snapshot.found))
        fail('Stale or malformed discovery identity');
    const { engine, selector } = partitionSpec(snapshot.partition);
    if (snapshot.engine !== engine) fail('Partition engine mismatch');
    const expected = snapshot.found.tests.filter(t => partitionOf(t.project) === snapshot.partition);
    const projects = snapshot.found.projects.filter(p => partitionOf(p) === snapshot.partition);
    const rows = testRows(report);
    if (!expected.length || !same(rows.map(r => r.key), expected.map(r => r.key)))
        fail('Executed inventory differs from the complete partition');
    const command = ['test', `--project=${selector}`];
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
export async function discover(e2e) {
    const env = { ...process.env };
    for (const key of ['E2E_BASE_URL', 'E2E_API_URL', 'E2E_USERNAME', 'E2E_PASSWORD', 'E2E_BACKEND_IMAGE', 'E2E_POSTGRES_IMAGE']) delete env[key];
    // --list does not run globalSetup. Match its non-secret feature flags so describe-level
    // skip declarations represent the disposable fixture, without starting a stack.
    Object.assign(env, { E2E_STACK: 'disposable', E2E_MATERIAL_FILES: '1', E2E_WORKERS: '1',
        E2E_QUIZ_AUTO_SUBMIT_ENABLED: 'true', PLAYWRIGHT_JSON_OUTPUT_FILE: join(e2e, 'test-results/results.json') });
    // Keep the event loop available to forward runner cancellation to the real owner.
    // Wait for its finalizer before returning; never print private child diagnostics.
    const child = spawn('/usr/bin/python3', ['fixtures/lifecycle.py', 'run', '--', join(e2e, 'node_modules/.bin/playwright'),
        'test', '--list', '--reporter=json'], { cwd: e2e, env, stdio: 'ignore' });
    let interrupted = false;
    const forward = signal => { interrupted = true; child.kill(signal); };
    const handlers = ['SIGINT', 'SIGTERM', 'SIGHUP'].map(signal => {
        const handler = () => forward(signal);
        process.on(signal, handler);
        return [signal, handler];
    });
    let status;
    try {
        status = await new Promise((done, reject) => {
            child.once('error', reject);
            child.once('close', done);
        });
    } finally {
        for (const [signal, handler] of handlers) process.removeListener(signal, handler);
    }
    if (status !== 0 || interrupted) fail('Lifecycle-owned discovery failed or was interrupted');
    const record = inspect(e2e);
    if (!record?.runId || record.state !== 'complete'
        || !same(record.command?.slice(1), ['test', '--list', '--reporter=json']))
        fail('Discovery ownership did not complete');
    return { found: inventory(read(join(e2e, 'test-results/results.json'))), discoveryRunId: record.runId };
}

async function main() {
    const [command, snapshotFile] = process.argv.slice(2);
    const e2e = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    if (command === 'gate') {
        aggregate(JSON.parse(process.env.E2E_NEEDS ?? 'null'), read(snapshotFile), {
            sha: process.env.E2E_JOB_SOURCE_SHA, run: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT });
        return;
    }
    const context = contextAt(e2e);
    if (command === 'plan' || command === 'discover') {
        const { found, discoveryRunId } = await discover(e2e), plan = partitionPlan(found);
        console.log(`Discovered ${found.tests.length} executions across ${found.projects.length} projects (${plan.matrix.include.length} browser partitions).`);
        if (command === 'plan') {
            if (!process.env.GITHUB_OUTPUT) fail('GITHUB_OUTPUT is required');
            appendFileSync(process.env.GITHUB_OUTPUT, `matrix=${JSON.stringify(plan.matrix)}\ninventory=${plan.inventory}\n`);
        } else {
            const selected = plan.matrix.include.find(entry => entry.partition === process.env.E2E_PARTITION);
            if (!snapshotFile || !selected || selected.engine !== process.env.E2E_ENGINE
                || selected.selector !== process.env.E2E_PROJECT_SELECTOR || plan.inventory !== process.env.E2E_EXPECTED_INVENTORY)
                fail('Partition does not match the source plan');
            writeFileSync(snapshotFile, JSON.stringify({ context, found, partition: selected.partition, engine: selected.engine,
                inventory: plan.inventory, discoveryRunId }), { mode: 0o600 });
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
