import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { aggregate, digest, engineOf, inventory, partitionPlan, qualify, testRows } from './ci-partitions.mjs';

const copy = value => structuredClone(value);
function discovery(projects = ['chromium-desktop', 'firefox-desktop', 'webkit-desktop', 'chromium-mobile', 'webkit-mobile']) {
    return { config: { workers: 1, projects: projects.map(name => ({ name, retries: 0, repeatEach: 1 })) }, errors: [],
        suites: [{ title: 'journey.spec.ts', suites: [{ title: 'parameterized journey', specs: projects.flatMap(projectName =>
            ['case A', 'case B'].map(title => ({ title, file: 'journey.spec.ts', tests: [{ projectName,
                expectedStatus: 'passed', annotations: [], results: [], status: 'skipped' }] }))) }] }] };
}
function world() {
    const found = inventory(discovery()), context = { sha: 'b'.repeat(40), run: '21', attempt: '2' };
    const snapshot = { found, context, engine: 'chromium', inventory: digest(found), discoveryRunId: 'discovery-run' };
    const report = discovery(found.projects.filter(p => engineOf(p) === 'chromium'));
    // Playwright 1.63 reports full configuration even when execution selects an engine.
    report.config.projects = discovery().config.projects;
    report.config.argv = ['node', 'playwright', 'test', '--project=chromium-*'];
    for (const { test } of testRows(report)) Object.assign(test, { status: 'expected', results: [{ status: 'passed', retry: 0 }] });
    report.stats = { startTime: '2026-12-02T10:00:01.000Z', duration: 2000, expected: 4, skipped: 0, unexpected: 0, flaky: 0 };
    const record = { runId: 'suite-run', mode: 'disposable', state: 'complete',
        command: ['playwright', 'test', '--project=chromium-*'], startedAt: '2026-12-02T10:00:00Z',
        docker: { daemonId: 'daemon' }, temp: { state: 'removed' },
        intents: ['backend', 'postgres', 'minio', 'minio-init'].map(role => ({ kind: 'container', role, state: 'removed' })) };
    return { snapshot, report, record, context };
}
const verify = w => qualify(w.snapshot, w.report, w.record, w.context);
const needs = () => ({ plan: { result: 'success', outputs: { matrix: JSON.stringify({ engine: ['chromium', 'firefox', 'webkit'] }), inventory: 'a'.repeat(64) } }, browsers: { result: 'success' } });

test('engine partition union preserves each identity, parameterization and project exactly once as inventory grows', () => {
    for (const names of [undefined, ['webkit-mobile', 'chromium-new-viewport', 'firefox-desktop', 'chromium-desktop']]) {
        const found = inventory(discovery(names)), plan = partitionPlan(found);
        const partitions = plan.matrix.engine.map(engine => found.tests.filter(t => engineOf(t.project) === engine));
        assert.deepEqual(partitions.flat().map(t => t.key).sort(), found.tests.map(t => t.key).sort());
        assert.equal(new Set(partitions.flat().map(t => t.key)).size, found.tests.length);
        assert.ok(found.tests.some(t => t.key.includes('case A')) && found.tests.some(t => t.key.includes('case B')));
    }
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
    const report = discovery(['chromium-desktop']);
    const group = report.suites[0].suites[0], template = group.specs[0];
    group.specs = ['😀', '\uE000', 'Å', 'a', 'Z'].map(title => ({ ...copy(template), title }));
    assert.deepEqual(inventory(report).tests.map(entry => JSON.parse(entry.key).at(-1)),
        ['Z', 'a', 'Å', '\uE000', '😀']);
});
for (const [name, mutate] of [
    ['empty inventory', r => { r.suites = []; }],
    ['run error', r => { r.errors = [{ message: 'PRIVATE SENTINEL' }]; }],
    ['duplicate identity', r => r.suites[0].suites[0].specs.push(copy(r.suites[0].suites[0].specs[0]))],
    ['empty configured project', r => r.config.projects.push({ name: 'chromium-empty', retries: 0, repeatEach: 1 })],
    ['unassigned project', r => { r.config.projects[0].name = 'newengine-desktop'; }],
    ['duplicate project', r => r.config.projects.push(copy(r.config.projects[0]))],
    ['retry policy', r => { r.config.projects[0].retries = 1; }],
    ['repeat policy', r => { r.config.projects[0].repeatEach = 2; }],
]) test(`discovery rejects ${name}`, () => { const r = discovery(); mutate(r); assert.throws(() => inventory(r)); });

test('complete source-bound execution and cleanup qualify', () => {
    assert.deepEqual(verify(world()), { passed: 4, skipped: 0, tests: 4, projects: 2, durationMs: 2000 });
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
    ['missing backend qualification', w => { w.record.intents.pop(); }],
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
]) test(`completion rejects ${name}`, () => { const w = world(); mutate(w); assert.throws(() => verify(w)); });

test('a source-declared skip cannot turn into a pass or lose its applicability annotation', () => {
    const w = world(), expected = w.snapshot.found.tests[0];
    expected.declaredSkip = true; expected.skips = ['platform-specific']; w.snapshot.inventory = digest(w.snapshot.found);
    assert.throws(() => verify(w));
});
test('aggregate accepts only complete prerequisites and a nonempty authenticated plan', () => {
    assert.doesNotThrow(() => aggregate(needs()));
});
for (const job of ['plan', 'browsers']) for (const result of ['failure', 'cancelled', 'skipped', 'timed_out', '', null, undefined]) {
    test(`aggregate refuses ${job} ${result}`, () => { const n = needs(); n[job].result = result; assert.throws(() => aggregate(n)); });
}
for (const [name, mutate] of [
    ['missing prerequisite', n => { delete n.plan; }],
    ['missing partitions', n => { delete n.browsers; }],
    ['missing identity', n => { delete n.plan.outputs.inventory; }],
    ['missing plan', n => { delete n.plan.outputs.matrix; }],
    ['empty plan', n => { n.plan.outputs.matrix = '{"engine":[]}'; }],
    ['duplicate partition', n => { n.plan.outputs.matrix = '{"engine":["chromium","chromium"]}'; }],
    ['unassigned engine', n => { n.plan.outputs.matrix = '{"engine":["other"]}'; }],
]) test(`aggregate refuses ${name}`, () => { const n = needs(); mutate(n); assert.throws(() => aggregate(n)); });

test('the workflow gate CLI propagates failure without printing malformed private input', () => {
    const cli = fileURLToPath(new URL('./ci-partitions.mjs', import.meta.url));
    for (const input of [JSON.stringify(needs()), '{"PRIVATE GATE SENTINEL":', JSON.stringify({ ...needs(), browsers: { result: 'failure' } })]) {
        const result = spawnSync(process.execPath, [cli, 'gate'], { env: { ...process.env, E2E_NEEDS: input }, encoding: 'utf8' });
        assert.equal(result.status, input === JSON.stringify(needs()) ? 0 : 1);
        assert.ok(!`${result.stdout}${result.stderr}`.includes('PRIVATE GATE SENTINEL'));
    }
});
