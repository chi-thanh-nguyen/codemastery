// Sanitized, informational evidence for the CI E2E job (ADR008 CT34-CI-2026-11-09-r1, Section 7).
//
// Writes Markdown to stdout from an allowlist of facts only: the Playwright and browser revisions
// pinned by the lockfile, per-project test counts and the titles of failed or skipped tests from
// test-results/results.json, and non-secret fields of the run inventory (run ID, final state, image
// IDs and per-resource outcomes). It never copies error messages, attachments, traces, request
// bodies, storage state, environment values or log output: those can carry the run's synthetic
// credentials and session material, and redacting known variables would not sanitize them.
// It always exits 0; the test and cleanup steps are the gate.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { partitionOf, partitionSpec } from './ci-partitions.mjs';

const e2e = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(e2e, 'package.json'));
/** A literal code span that no title can break out of: backticks, pipes and newlines are neutralized. */
const code = (text) => `\`${String(text ?? '').replace(/[`|\r\n]/g, ' ').slice(0, 200)}\``;
const read = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; } };

export function evidenceSummary(results, record, engine = null, partition = null) {
    const out = [];
    const line = (text = '') => out.push(text);

    line('### E2E test evidence');
    line();
    line('| Item | Value |');
    line('| --- | --- |');
    let playwright = 'unavailable';
    try { playwright = require('@playwright/test/package.json').version; } catch { /* reported as unavailable */ }
    line(`| \`@playwright/test\` (lockfile) | ${code(playwright)} |`);
    try {
        // browsers.json is not in playwright-core's exports map, so it is read next to the resolved manifest.
        const browsers = JSON.parse(readFileSync(join(dirname(require.resolve('playwright-core/package.json')), 'browsers.json'), 'utf8')).browsers
            .filter((entry) => ['chromium', 'chromium-headless-shell', 'firefox', 'webkit'].includes(entry.name));
        for (const entry of browsers) line(`| Pinned browser ${code(entry.name)} | revision ${code(entry.revision)}, version ${code(entry.browserVersion ?? 'n/a')} |`);
    } catch {
        line('| Pinned browsers | unavailable |');
    }

    if (record) {
        line(`| Run ID, mode | ${code(record.runId)}, ${code(record.mode ?? 'unknown')} |`);
        line(`| Lifecycle purpose | ${record.command?.includes('--list') ? 'discovery only; no disposable suite ran' : 'suite/recovery record; report provenance checked below'} |`);
        line(`| Final inventory state | ${code(record.state)} |`);
        for (const intent of (record.intents ?? []).filter((entry) => entry.kind === 'container')) {
            line(`| ${code(intent.role ?? intent.name)} image | ${code(intent.image ?? 'not recorded')} |`);
        }
        const outcomes = {};
        for (const intent of record.intents ?? []) outcomes[`${intent.kind} ${intent.state}`] = (outcomes[`${intent.kind} ${intent.state}`] ?? 0) + 1;
        line(`| Resource outcomes | ${Object.entries(outcomes).map(([key, total]) => code(`${total} ${key}`)).join(', ') || 'none recorded'} |`);
        for (const [role, entry] of Object.entries(record.processes ?? {})) line(`| Process ${code(role)} | ${code(entry.state)} |`);
    } else {
        line('| Run inventory | unavailable: no record could be read, so no cleanup outcome is claimed |');
    }
    line();

    const selector = partition ? partitionSpec(partition).selector : engine ? `${engine}-*` : null;
    const command = selector ? ['test', `--project=${selector}`] : ['test'];
    const start = Date.parse(results?.stats?.startTime), admitted = Date.parse(record?.startedAt);
    const discovery = results?.config?.argv?.includes('--list');
    const bound = Array.isArray(results?.suites) && Array.isArray(results.errors)
        && JSON.stringify(results.config?.argv?.slice(2)) === JSON.stringify(command)
        && JSON.stringify(record?.command?.slice(1)) === JSON.stringify(command)
        && Number.isFinite(start) && Number.isFinite(admitted) && start >= admitted;
    if (discovery) {
        line('Discovery inventory only. No suite execution, execution counts, suite duration or disposable-suite cleanup is claimed.');
    } else if (!bound) {
        line('Execution report unavailable or unrelated to the current lifecycle record. No execution counts or suite duration are claimed.');
    } else {
        const configured = (results.config?.projects ?? []).map(project => project.name);
        const selected = partition ? configured.filter(name => partitionOf(name) === partition)
            : engine ? configured.filter(name => name.startsWith(`${engine}-`)) : configured;
        const tally = Object.fromEntries(selected.map(name => [name, { passed: 0, failed: 0, flaky: 0, skipped: 0, interrupted: 0, notRun: 0, milliseconds: 0 }]));
        const notable = [];
        let unexpectedProjects = 0;
        const walk = (suite, trail) => {
            for (const spec of suite.specs ?? []) {
                for (const entry of spec.tests ?? []) {
                    const bucket = tally[entry.projectName];
                    if (!bucket) { unexpectedProjects++; continue; }
                    const kind = !entry.results?.length ? 'notRun' : entry.results.some(result => result.status === 'interrupted') ? 'interrupted'
                        : entry.status === 'skipped' && entry.expectedStatus !== 'skipped' ? 'notRun'
                        : entry.status === 'expected' ? 'passed' : entry.status === 'unexpected' ? 'failed' : entry.status === 'flaky' ? 'flaky' : 'skipped';
                    bucket[kind]++;
                    bucket.milliseconds += (entry.results ?? []).reduce((sum, result) => sum + (Number.isFinite(result.duration) ? result.duration : 0), 0);
                    // A skip's reason is the test's own authored annotation, not runtime output.
                    const reason = kind === 'skipped' ? (entry.annotations ?? []).find((note) => note.type === 'skip')?.description : null;
                    if (kind !== 'passed') notable.push(`| ${code(entry.projectName)} | ${kind}${reason ? ` (${code(reason)})` : ''} | ${code([...trail, spec.title].filter(Boolean).join(' › '))} |`);
                }
            }
            for (const child of suite.suites ?? []) walk(child, [...trail, child.title]);
        };
        for (const suite of results.suites) walk(suite, [suite.title]);
        line(engine ? `Browser partition: ${code(partition ?? engine)}, engine: ${code(engine)}. This job represents only its selected projects; the required E2E aggregate covers the complete plan.`
            : 'Unpartitioned execution.');
        line(`Selected projects: ${selected.map(code).join(', ') || 'none'}.`);
        line('Execution report present; job qualification determines whether coverage and cleanup are complete.');
        if (Number.isFinite(results.stats?.duration)) line(`Playwright wall time including setup/teardown: ${Math.round(results.stats.duration)} ms.`);
        line();
        line('| Project | Passed | Failed | Flaky | Skipped | Interrupted | Not run | Accumulated test seconds |');
        line('| --- | --- | --- | --- | --- | --- | --- | --- |');
        for (const [name, counts] of Object.entries(tally)) line(`| ${code(name)} | ${counts.passed} | ${counts.failed} | ${counts.flaky} | ${counts.skipped} | ${counts.interrupted} | ${counts.notRun} | ${(counts.milliseconds / 1000).toFixed(1)} |`);
        const total = Object.values(tally).reduce((sum, counts) => sum + counts.passed + counts.failed + counts.flaky + counts.skipped + counts.interrupted, 0);
        line();
        line(`Total test results: ${total}. Run-level errors reported by Playwright: ${(results.errors ?? []).length} (messages are in the test step log, not copied here).`);
        if (unexpectedProjects) line(`Unexpected project entries excluded from partition counts: ${unexpectedProjects}. This is incomplete partition evidence.`);
        if (Object.values(tally).some(counts => counts.notRun)) line('Partial execution report: tests without an executed result are listed as Not run.');
        if (total === 0) line('**Zero tests ran: this is not coverage.**');
        if (notable.length) {
            line();
            line('| Project | Outcome | Test |');
            line('| --- | --- | --- |');
            out.push(...notable.slice(0, 200));
        }
    }
    line();
    line('Raw reports, traces and screenshots are not published: they can contain the run\'s synthetic credentials and session material. '
        + 'This E2E infrastructure check is not CT19/CT35/CT20.F Final main-flow acceptance. This summary is informational; partition qualification and the required E2E aggregate are the gate.');
    return `${out.join('\n')}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const inventory = spawnSync('/usr/bin/python3', [join(e2e, 'fixtures', 'lifecycle.py'), 'inspect'], { encoding: 'utf8', cwd: e2e });
    const record = inventory.status === 0 ? (() => { try { return JSON.parse(inventory.stdout).record; } catch { return null; } })() : null;
    process.stdout.write(evidenceSummary(read(join(e2e, 'test-results', 'results.json')), record, process.env.E2E_ENGINE, process.env.E2E_PARTITION));
}
