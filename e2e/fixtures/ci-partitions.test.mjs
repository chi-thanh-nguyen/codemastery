import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { aggregate, digest, inventory, partitionOf, partitionPlan, partitionSpec, qualify, testRows } from './ci-partitions.mjs';
import { evidenceSummary } from './ci-evidence.mjs';

const copy = value => structuredClone(value);
function discovery(projects = ['chromium-desktop', 'firefox-desktop', 'webkit-desktop', 'chromium-mobile', 'webkit-mobile']) {
    return { config: { workers: 1, projects: projects.map(name => ({ name, retries: 0, repeatEach: 1 })) }, errors: [],
        suites: [{ title: 'journey.spec.ts', suites: [{ title: 'parameterized journey', specs: projects.flatMap(projectName =>
            ['case A', 'case B'].map(title => ({ title, file: 'journey.spec.ts', tests: [{ projectName,
                expectedStatus: 'passed', annotations: [], results: [], status: 'skipped' }] }))) }] }] };
}
function world(partition = 'chromium') {
    const { engine, selector } = partitionSpec(partition);
    const found = inventory(discovery()), context = { sha: 'b'.repeat(40), run: '21', attempt: '2' };
    const snapshot = { found, context, partition, engine, inventory: digest(found), discoveryRunId: 'discovery-run' };
    const report = discovery(found.projects.filter(p => partitionOf(p) === partition));
    // Playwright 1.63 reports full configuration even when execution selects a project.
    report.config.projects = discovery().config.projects;
    report.config.argv = ['node', 'playwright', 'test', `--project=${selector}`];
    for (const { test } of testRows(report)) Object.assign(test, { status: 'expected', results: [{ status: 'passed', retry: 0 }] });
    report.stats = { startTime: '2026-12-02T10:00:01.000Z', duration: 2000, expected: testRows(report).length, skipped: 0, unexpected: 0, flaky: 0 };
    const record = { runId: 'suite-run', mode: 'disposable', state: 'complete',
        command: ['playwright', 'test', `--project=${selector}`], startedAt: '2026-12-02T10:00:00Z',
        docker: { daemonId: 'daemon' }, temp: { state: 'removed' },
        intents: ['backend', 'postgres', 'minio', 'minio-init'].map(role => ({ kind: 'container', role, state: 'removed' })) };
    return { snapshot, report, record, context };
}
const verify = w => qualify(w.snapshot, w.report, w.record, w.context);
const partitionNames = ['chromium', 'firefox', 'webkit-desktop', 'webkit-mobile'];
const needs = () => ({ plan: { result: 'success', outputs: { matrix: JSON.stringify({ include: partitionNames.map(partitionSpec) }), inventory: 'a'.repeat(64) } }, browsers: { result: 'success' } });
const changeMatrix = (n, mutate) => { const matrix = JSON.parse(n.plan.outputs.matrix); mutate(matrix); n.plan.outputs.matrix = JSON.stringify(matrix); };
const gateContext = { sha: 'b'.repeat(40), run: '21', attempt: '2' };
const jobPages = () => [{ total_count: 5, jobs: ['E2E inventory and infrastructure', ...partitionNames.map(p => `E2E browser (${p})`)].map((name, id) => ({ id: id + 1, name, run_id: 21,
    run_attempt: 2, head_sha: gateContext.sha, status: 'completed', conclusion: 'success' })) }];
const gate = n => aggregate(n, jobPages(), gateContext);

test('the aggregate API credential is not passed to checkout code or persisted by checkout', () => {
    const workflow = readFileSync(new URL('../../.github/workflows/ci-e2e.yml', import.meta.url), 'utf8');
    const aggregateJob = workflow.split('\n  e2e:\n')[1];
    assert.ok(aggregateJob, 'the required aggregate job exists');
    assert.doesNotMatch(aggregateJob.split('\n    steps:')[0], /\n    env:/, 'no job-wide credential environment');
    const steps = aggregateJob.split(/(?=^      - )/m);
    const checkout = steps.find(step => step.includes('uses: actions/checkout@'));
    const api = steps.find(step => step.includes('gh api --paginate --slurp'));
    const verifier = steps.find(step => step.includes('node e2e/fixtures/ci-partitions.mjs gate'));
    assert.ok(api && verifier, 'both authoritative API retrieval and local verification remain required');
    assert.notEqual(api, verifier, 'the token-bearing API step must not execute the checkout verifier');
    assert.match(checkout, /persist-credentials: false/, 'checkout must not persist the Actions-read credential');
    assert.match(api, /GH_TOKEN: \$\{\{ github.token \}\}/);
    assert.doesNotMatch(verifier, /GH_TOKEN|GITHUB_TOKEN|github\.token/, 'the verifier must not inherit an API credential');
    assert.doesNotMatch(api, /\b(?:node|npm|python3?)\b/, 'the credential-bearing step runs only the trusted API client');
});

test('four-partition union preserves each identity, parameterization and project exactly once as inventory grows', () => {
    for (const names of [undefined, [...discovery().config.projects.map(p => p.name), 'chromium-new-viewport', 'webkit-new-viewport'].reverse()]) {
        const found = inventory(discovery(names)), plan = partitionPlan(found);
        const partitions = plan.matrix.include.map(entry => found.tests.filter(t => partitionOf(t.project) === entry.partition));
        assert.deepEqual(partitions.flat().map(t => t.key).sort(), found.tests.map(t => t.key).sort());
        assert.equal(new Set(partitions.flat().map(t => t.key)).size, found.tests.length);
        assert.ok(found.tests.some(t => t.key.includes('case A')) && found.tests.some(t => t.key.includes('case B')));
    }
});
test('the five mandatory projects map to four explicit engine-bound selectors', () => {
    assert.deepEqual(partitionPlan(inventory(discovery())).matrix, { include: [
        { partition: 'chromium', engine: 'chromium', selector: 'chromium-*' },
        { partition: 'firefox', engine: 'firefox', selector: 'firefox-*' },
        { partition: 'webkit-desktop', engine: 'webkit', selector: 'webkit-desktop' },
        { partition: 'webkit-mobile', engine: 'webkit', selector: 'webkit-mobile' },
    ] });
    assert.equal(partitionOf('chromium-mobile'), 'chromium');
    assert.equal(partitionOf('webkit-desktop'), 'webkit-desktop');
    assert.equal(partitionOf('webkit-mobile'), 'webkit-mobile');
});
test('inventory digest ignores source lines and absolute annotation locations but binds skip applicability', () => {
    const a = discovery(), b = copy(a);
    b.suites[0].line = 250;
    const annotation = { type: 'skip', description: 'authored reason' };
    const first = b.suites[0].suites[0].specs[0].tests[0];
    first.annotations.push({ ...annotation, location: { file: '/different/checkout', line: 500 } });
    const other = a.suites[0].suites[0].specs[0].tests[0];
    other.annotations.push({ ...annotation, location: { file: '/original/checkout', line: 2 } });
    assert.equal(digest(inventory(a)), digest(inventory(b)));
    first.expectedStatus = 'skipped';
    assert.notEqual(digest(inventory(a)), digest(inventory(b)));
});
test('inventory identities use UTF-8 order rather than host-language collation', () => {
    const report = discovery();
    const group = report.suites[0].suites[0], template = group.specs[0];
    group.specs = report.config.projects.flatMap(({ name }) => ['😀', '\uE000', 'Å', 'a', 'Z'].map(title =>
        ({ ...copy(template), title, tests: [{ ...copy(template.tests[0]), projectName: name }] })));
    assert.deepEqual(inventory(report).tests.filter(t => t.project === 'chromium-desktop').map(entry => JSON.parse(entry.key).at(-1)),
        ['Z', 'a', 'Å', '\uE000', '😀']);
});
for (const [name, mutate] of [
    ['empty inventory', r => { r.suites = []; }],
    ['run error', r => { r.errors = [{ message: 'PRIVATE SENTINEL' }]; }],
    ['duplicate identity', r => r.suites[0].suites[0].specs.push(copy(r.suites[0].suites[0].specs[0]))],
    ['empty specification', r => { r.suites[0].suites[0].specs[0].tests = []; }],
    ['empty configured project', r => r.config.projects.push({ name: 'chromium-empty', retries: 0, repeatEach: 1 })],
    ['unassigned project', r => { r.config.projects[0].name = 'newengine-desktop'; }],
    ['duplicate project', r => r.config.projects.push(copy(r.config.projects[0]))],
    ['retry policy', r => { r.config.projects[0].retries = 1; }],
    ['repeat policy', r => { r.config.projects[0].repeatEach = 2; }],
]) test(`discovery rejects ${name}`, () => {
    const r = discovery(); assert.doesNotThrow(() => inventory(r)); mutate(r);
    const reasons = { 'empty inventory': /Empty test inventory/, 'run error': /run-level errors/, 'duplicate identity': /Duplicate test identity/,
        'empty configured project': /nonempty inventory/, 'unassigned project': /supported browser-engine/, 'duplicate project': /Duplicate project/,
        'retry policy': /retries or repeated/, 'repeat policy': /retries or repeated/, 'empty specification': /Malformed or empty test specification/ };
    assert.throws(() => inventory(r), reasons[name]);
});
for (const { name } of discovery().config.projects) test(`discovery refuses removal of mandatory ${name}`, () => {
    assert.doesNotThrow(() => inventory(discovery()));
    assert.throws(() => inventory(discovery(discovery().config.projects.map(p => p.name).filter(p => p !== name))), /Missing mandatory browser\/device project/);
});

test('complete source-bound execution and cleanup qualify', () => {
    assert.deepEqual(verify(world()), { passed: 4, skipped: 0, tests: 4, projects: 2, durationMs: 2000 });
});
for (const partition of ['webkit-desktop', 'webkit-mobile']) test(`${partition} qualifies only its own project and exact command`, () => {
    const w = world(partition);
    assert.deepEqual(verify(w), { passed: 2, skipped: 0, tests: 2, projects: 1, durationMs: 2000 });
    assert.ok(testRows(w.report).every(row => row.project === partition));
    const summary = evidenceSummary(w.report, w.record, 'webkit', partition);
    assert.match(summary, /Total test results: 2\./);
    const other = partition === 'webkit-desktop' ? 'webkit-mobile' : 'webkit-desktop';
    assert.ok(!summary.includes(`| \`${other}\` |`));
    w.record.command[2] = '--project=webkit-*'; w.report.config.argv[3] = '--project=webkit-*';
    assert.throws(() => verify(w), /completed disposable-suite ownership/);
    assert.match(evidenceSummary(w.report, w.record, 'webkit', partition), /unavailable or unrelated/);
});
test('a WebKit partition cannot conceal execution of its sibling or claim another engine', () => {
    const w = world('webkit-mobile'); assert.doesNotThrow(() => verify(w));
    testRows(w.report)[0].test.projectName = 'webkit-desktop';
    assert.throws(() => verify(w), /Executed inventory differs/);
    const other = world('webkit-mobile'); other.snapshot.engine = 'chromium';
    assert.throws(() => verify(other), /Partition engine mismatch/);
});
test('authored runtime skip is reported separately and each project still runs substantive tests', () => {
    const w = world(), entry = testRows(w.report)[0].test;
    Object.assign(entry, { expectedStatus: 'skipped', status: 'skipped', annotations: [{ type: 'skip' }], results: [{ status: 'skipped', retry: 0 }] });
    Object.assign(w.report.stats, { expected: 3, skipped: 1 });
    assert.equal(verify(w).skipped, 1);
});
for (const [name, mutate] of [
    ['omitted test', w => w.report.suites[0].suites[0].specs.pop()],
    ['duplicate test', w => w.report.suites[0].suites[0].specs.push(copy(w.report.suites[0].suites[0].specs[0]))],
    ['changed parameterization', w => { w.report.suites[0].suites[0].specs[0].title = 'case C'; }],
    ['wrong project', w => { testRows(w.report)[0].test.projectName = 'firefox-desktop'; }],
    ['run-level error', w => { w.report.errors.push({ message: 'PRIVATE SENTINEL' }); }],
    ['missing results', w => { testRows(w.report)[0].test.results = []; }],
    ['retried result', w => { testRows(w.report)[0].test.results[0].retry = 1; }],
    ['duplicate results', w => { testRows(w.report)[0].test.results.push(copy(testRows(w.report)[0].test.results[0])); }],
    ['unexpected result', w => { testRows(w.report)[0].test.status = 'unexpected'; }],
    ['failure', w => { testRows(w.report)[0].test.results[0].status = 'failed'; }],
    ['timeout', w => { testRows(w.report)[0].test.results[0].status = 'timedOut'; }],
    ['interruption', w => { testRows(w.report)[0].test.results[0].status = 'interrupted'; }],
    ['unexplained skip', w => { const t = testRows(w.report)[0].test; Object.assign(t, { expectedStatus: 'skipped', status: 'skipped', results: [{ retry: 0, status: 'skipped' }] }); }],
    ['all-skipped project', w => { for (const { test: t } of testRows(w.report).filter(r => r.project === 'chromium-mobile')) Object.assign(t, { expectedStatus: 'skipped', status: 'skipped', annotations: [{ type: 'skip' }], results: [{ retry: 0, status: 'skipped' }] }); Object.assign(w.report.stats, { expected: 2, skipped: 2 }); }],
    ['stale run', w => { w.context = { ...w.context, run: '22' }; }],
    ['stale attempt', w => { w.context = { ...w.context, attempt: '3' }; }],
    ['wrong source', w => { w.context = { ...w.context, sha: 'c'.repeat(40) }; }],
    ['corrupt discovery', w => { w.snapshot.found.tests.pop(); }],
    ['discovery presented as execution', w => { w.record.runId = w.snapshot.discoveryRunId; }],
    ['missing lifecycle record', w => { w.record = null; }],
    ['external target', w => { w.record.mode = 'external'; }],
    ['incomplete cleanup', w => { w.record.state = 'incomplete'; }],
    ['preserved resource', w => { w.record.intents[0].state = 'preserved'; }],
    ['failed resource removal', w => { w.record.intents[0].state = 'failed'; }],
    ['missing storage initializer qualification', w => { w.record.intents.pop(); }],
    ['live build directory', w => { w.record.temp.state = 'created'; }],
    ['missing daemon', w => { w.record.docker = null; }],
    ['filtered suite command', w => { w.record.command.push('--grep=smoke'); }],
    ['wrong report command', w => { w.report.config.argv.push('--list'); }],
    ['old report', w => { w.report.stats.startTime = '2026-12-01T10:00:00Z'; }],
    ['invalid duration', w => { w.report.stats.duration = 0; }],
    ['multiple workers', w => { w.report.config.workers = 2; }],
    ['missing project metadata', w => { w.report.config.projects = []; }],
    ['missing inactive project metadata', w => { w.report.config.projects.pop(); }],
    ['duplicate project metadata', w => { w.report.config.projects.push(copy(w.report.config.projects[0])); }],
    ['runtime retry policy', w => { w.report.config.projects[0].retries = 1; }],
    ['runtime repeat policy', w => { w.report.config.projects[0].repeatEach = 2; }],
    ['inconsistent counts', w => { w.report.stats.expected = 1; }],
]) test(`completion rejects ${name}`, () => {
    const w = world(); assert.doesNotThrow(() => verify(w)); mutate(w);
    const reason = name === 'duplicate test' ? /Duplicate test identity/
        : ['omitted test', 'changed parameterization', 'wrong project'].includes(name) ? /Executed inventory differs/
        : name === 'run-level error' ? /run-level errors/
        : ['missing results', 'retried result', 'duplicate results'].includes(name) ? /Missing, duplicate or retried/
        : ['unexpected result', 'failure', 'timeout', 'interruption', 'unexplained skip'].includes(name) ? /unexplained test outcome/
        : name === 'all-skipped project' ? /all-skipped project/
        : ['stale run', 'stale attempt', 'wrong source', 'corrupt discovery'].includes(name) ? /Stale or malformed discovery/
        : ['old report', 'invalid duration'].includes(name) ? /admitted suite interval/
        : ['multiple workers', 'missing project metadata', 'missing inactive project metadata', 'duplicate project metadata', 'runtime retry policy', 'runtime repeat policy'].includes(name) ? /one worker and zero retries/
        : name === 'inconsistent counts' ? /Inconsistent result totals/ : /completed disposable-suite ownership/;
    assert.throws(() => verify(w), reason);
});

test('a source-declared skip cannot turn into a pass', () => {
    const w = world(), expected = w.snapshot.found.tests[0];
    expected.declaredSkip = true; expected.skips = ['platform-specific']; w.snapshot.inventory = digest(w.snapshot.found);
    assert.throws(() => verify(w), /unexplained test outcome/);
});
test('source-declared skip applicability has a valid positive control before the annotation is changed', () => {
    const w = world(), expected = w.snapshot.found.tests[0], t = testRows(w.report)[0].test;
    expected.declaredSkip = true; expected.skips = ['platform-specific']; w.snapshot.inventory = digest(w.snapshot.found);
    Object.assign(t, { expectedStatus: 'skipped', status: 'skipped', annotations: [{ type: 'skip', description: 'platform-specific' }],
        results: [{ status: 'skipped', retry: 0 }] });
    Object.assign(w.report.stats, { expected: 3, skipped: 1 });
    assert.equal(verify(w).skipped, 1);
    t.annotations[0].description = 'different applicability';
    assert.throws(() => verify(w), /Declared skip applicability changed/);
});
test('aggregate accepts only complete prerequisites and a nonempty authenticated plan', () => {
    assert.doesNotThrow(() => gate(needs()));
});
for (const job of ['plan', 'browsers']) for (const result of ['failure', 'cancelled', 'skipped', 'timed_out', '', null, undefined]) {
    test(`aggregate refuses ${job} ${result}`, () => { const n = needs(); assert.doesNotThrow(() => gate(n)); n[job].result = result; assert.throws(() => gate(n), /Every prerequisite/); });
}
for (const [name, mutate] of [
    ['missing prerequisite', n => { delete n.plan; }],
    ['missing partitions', n => { delete n.browsers; }],
    ['missing identity', n => { delete n.plan.outputs.inventory; }],
    ['missing plan', n => { delete n.plan.outputs.matrix; }],
    ['empty plan', n => changeMatrix(n, m => { m.include = []; })],
    ['duplicate partition', n => changeMatrix(n, m => { m.include.push(copy(m.include[0])); })],
    ['wrong installation engine', n => changeMatrix(n, m => { m.include[2].engine = 'chromium'; })],
    ['broadened WebKit selector', n => changeMatrix(n, m => { m.include[3].selector = 'webkit-*'; })],
    ['missing WebKit mobile', n => changeMatrix(n, m => { m.include.pop(); })],
    ['unexpected selector field', n => changeMatrix(n, m => { m.include[0].grep = 'smoke'; })],
    ['legacy engine-only matrix', n => { n.plan.outputs.matrix = '{"engine":["chromium","firefox","webkit"]}'; }],
    ['malformed JSON', n => { n.plan.outputs.matrix = '{'; }],
]) test(`aggregate refuses ${name}`, () => {
    const n = needs(); assert.doesNotThrow(() => gate(n)); mutate(n);
    assert.throws(() => gate(n), name === 'malformed JSON' ? SyntaxError
        : ['missing prerequisite', 'missing partitions'].includes(name) ? /Every prerequisite/
        : name === 'missing identity' ? /Missing inventory/
        : ['wrong installation engine', 'broadened WebKit selector'].includes(name) ? /Partition engine or selector differs/ : /Missing or invalid partition plan/);
});

test('the workflow gate CLI propagates failure without printing malformed private input', () => {
    const cli = fileURLToPath(new URL('./ci-partitions.mjs', import.meta.url));
    const root = mkdtempSync(join(tmpdir(), 'cm-gate-cli-')), path = join(root, 'jobs.json');
    writeFileSync(path, JSON.stringify(jobPages()));
    try {
    for (const input of [JSON.stringify(needs()), '{"PRIVATE GATE SENTINEL":', JSON.stringify({ ...needs(), browsers: { result: 'failure' } })]) {
        const result = spawnSync(process.execPath, [cli, 'gate', path], { env: { ...process.env, E2E_NEEDS: input,
            E2E_JOB_SOURCE_SHA: gateContext.sha, GITHUB_RUN_ID: gateContext.run, GITHUB_RUN_ATTEMPT: gateContext.attempt }, encoding: 'utf8' });
        assert.equal(result.status, input === JSON.stringify(needs()) ? 0 : 1);
        assert.ok(!`${result.stdout}${result.stderr}`.includes('PRIVATE GATE SENTINEL'));
    }
    } finally { rmSync(root, { recursive: true, force: true }); }
});

for (const conclusion of ['failure', 'cancelled', 'skipped', 'timed_out', null]) test(`GitHub job evidence refuses concealed ${conclusion}`, () => {
    const pages = jobPages(); assert.doesNotThrow(() => aggregate(needs(), pages, gateContext));
    pages[0].jobs[2].conclusion = conclusion;
    assert.throws(() => aggregate(needs(), pages, gateContext), /Every planned GitHub job/);
});
for (const name of partitionNames) test(`aggregate refuses the unsuccessful ${name} partition even with a successful matrix wrapper`, () => {
    const pages = jobPages(); assert.doesNotThrow(() => aggregate(needs(), pages, gateContext));
    pages[0].jobs.find(job => job.name === `E2E browser (${name})`).conclusion = 'failure';
    assert.throws(() => aggregate(needs(), pages, gateContext), /Every planned GitHub job/);
});
test('a newly configured WebKit project is planned and must also finish successfully', () => {
    const found = inventory(discovery([...discovery().config.projects.map(p => p.name), 'webkit-new-viewport']));
    const plan = partitionPlan(found), n = needs(), pages = jobPages();
    assert.ok(plan.matrix.include.some(entry => entry.partition === 'webkit-new-viewport' && entry.selector === 'webkit-new-viewport'));
    n.plan.outputs.matrix = JSON.stringify(plan.matrix);
    assert.throws(() => aggregate(n, pages, gateContext), /Every planned GitHub job/);
    pages[0].jobs.push({ ...pages[0].jobs[0], id: 6, name: 'E2E browser (webkit-new-viewport)' }); pages[0].total_count++;
    assert.doesNotThrow(() => aggregate(n, pages, gateContext));
});
for (const [name, mutate, reason] of [
    ['missing leg', p => { p[0].jobs.pop(); p[0].total_count--; }, /Every planned GitHub job/],
    ['truncated page', p => p[0].jobs.pop(), /Incomplete or unrelated/],
    ['duplicate id', p => { p[0].jobs[1].id = p[0].jobs[0].id; }, /Incomplete or unrelated/],
    ['duplicate name', p => { p[0].jobs[1].name = p[0].jobs[0].name; }, /Every planned GitHub job/],
    ['wrong source', p => { p[0].jobs[0].head_sha = 'c'.repeat(40); }, /Incomplete or unrelated/],
    ['wrong run', p => { p[0].jobs[0].run_id++; }, /Incomplete or unrelated/],
    ['stale local attempt', p => { p[0].jobs[0].run_attempt--; }, /Incomplete or unrelated/],
    ['pending leg', p => { p[0].jobs[2].status = 'in_progress'; }, /Every planned GitHub job/],
    ['extra engine', p => { p[0].jobs.push({ ...p[0].jobs[0], id: 10, name: 'E2E browser (other)' }); p[0].total_count++; }, /Unexpected browser partition/],
]) test(`GitHub job evidence rejects ${name}`, () => {
    const pages = jobPages(); assert.doesNotThrow(() => aggregate(needs(), pages, gateContext)); mutate(pages);
    assert.throws(() => aggregate(needs(), pages, gateContext), reason);
});
test('attempt listing accepts GitHub-retained successful prerequisites but never a retained failure', () => {
    const pages = jobPages();
    pages[0].jobs[0].started_at = '2026-12-01T10:00:00Z';
    assert.doesNotThrow(() => aggregate(needs(), pages, gateContext));
    pages[0].jobs[4].conclusion = 'failure';
    assert.throws(() => aggregate(needs(), pages, gateContext), /Every planned GitHub job/);
});
test('paginated attempt evidence requires the complete listing', () => {
    const all = jobPages()[0];
    assert.doesNotThrow(() => aggregate(needs(), [{ ...all, jobs: all.jobs.slice(0, 2) }, { ...all, jobs: all.jobs.slice(2) }], gateContext));
});
test('a skip annotation alone cannot excuse an unexecuted expected-pass case', () => {
    const w = world(), t = testRows(w.report)[0].test;
    assert.doesNotThrow(() => verify(w));
    Object.assign(t, { status: 'skipped', annotations: [{ type: 'skip', description: 'authored metadata' }], results: [{ status: 'skipped', retry: 0 }] });
    assert.throws(() => verify(w), /unexplained test outcome/);
});
test('summary distinguishes discovery, unavailable, partial and completed execution without private data', () => {
    const w = world();
    const complete = evidenceSummary(w.report, w.record, 'chromium');
    assert.match(complete, /Total test results: 4\./);
    const discoveryReport = discovery(); discoveryReport.config.argv = ['node', 'playwright', 'test', '--list', '--reporter=json'];
    discoveryReport.stats = { duration: 123, skipped: 10 };
    const discoveryText = evidenceSummary(discoveryReport, { command: ['playwright', 'test', '--list', '--reporter=json'] }, 'chromium');
    assert.match(discoveryText, /Discovery inventory only/);
    assert.doesNotMatch(discoveryText, /Total test results|Playwright wall time|\| `firefox-desktop` \|/);
    for (const report of [null, {}, { ...w.report, config: discoveryReport.config }]) {
        assert.doesNotMatch(evidenceSummary(report, w.record, 'chromium'), /Total test results|Playwright wall time/);
    }
    w.report.stats.startTime = '2026-12-01T00:00:00Z';
    assert.match(evidenceSummary(w.report, w.record, 'chromium'), /unavailable or unrelated/);
    w.report.stats.startTime = '2026-12-02T10:00:01Z';
    const first = testRows(w.report)[0].test;
    first.results = [];
    w.report.errors.push({ message: 'PRIVATE SUMMARY SENTINEL', stack: 'PRIVATE SUMMARY SENTINEL' });
    const partial = evidenceSummary(w.report, w.record, 'chromium');
    assert.match(partial, /Partial execution report/);
    assert.match(partial, /Total test results: 3\./);
    assert.doesNotMatch(partial, /PRIVATE SUMMARY SENTINEL/);
    first.results = [{ status: 'interrupted', retry: 0 }];
    first.status = 'skipped';
    const interrupted = evidenceSummary(w.report, w.record, 'chromium');
    assert.match(interrupted, /\| interrupted \|/);
    assert.doesNotMatch(interrupted, /Partial execution report/);
});
