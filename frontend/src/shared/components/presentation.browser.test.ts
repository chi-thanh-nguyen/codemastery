// @vitest-environment node
// Lifecycle checks for the browser harness (presentation.browser.cjs): readiness must identify the harness's own
// temporary build, and a failed start must still remove that build. No browser, screenshot or design check runs here.
import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const harnessPath = fileURLToPath(new URL('./presentation.browser.cjs', import.meta.url));
const harness = createRequire(import.meta.url)(harnessPath) as {
    publicRoutePaths: (source: string) => string[];
    assertExploratoryScenarios: (routes: { id: string; path: string }[], scenarios: string[][]) => void;
    createExploratoryApi: (role: string) => { ids: Record<string, string>; unexpected: unknown[]; handle: (route: unknown) => Promise<void> };
    routeRegistryData: (source: string) => unknown;
    exploratoryRoutes: () => { id: string; path: string }[];
    buildMarker: (token: string) => string;
    markBuild: (dist: string, token: string) => void;
    waitForUrl: (url: string, ms: number, child: ChildProcess, token: string, options?: { probeMs?: number; intervalMs?: number }) => Promise<void>;
    waitForAcknowledgement: (acknowledged: Promise<unknown>, ms?: number) => Promise<void>;
};
const token = 'c'.repeat(32), fast = { probeMs: 300, intervalMs: 100 };
const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });

async function serve(handler: (req: IncomingMessage, res: ServerResponse) => void) {
    const server = createServer(handler).listen(0, '127.0.0.1');
    await once(server, 'listening');
    cleanups.push(() => { server.closeAllConnections(); server.close(); });
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
}
function child(code = 'setInterval(() => {}, 1000)') {
    const process_ = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'ignore', 'pipe'] });
    cleanups.push(async () => { if (process_.exitCode === null && process_.signalCode === null) { process_.kill(); await once(process_, 'exit'); } });
    return process_;
}

describe('browser harness readiness', () => {
    it.each(['Theme menu:', 'first paint:', 'exactly one 44 px Theme control', 'A13:', '__NO_MATCH__', ''])
    ('filters complete Theme scenarios before browser work, reports failures and closes resources (%s)', caseFilter => {
        const temp = mkdtempSync(join(tmpdir(), 'codemastery-theme-gates-'));
        cleanups.push(() => rmSync(temp, { recursive: true, force: true }));
        const modulePath = join(temp, 'playwright.cjs'), evidence = join(temp, 'evidence'), lifecycle = join(temp, 'lifecycle');
        // Run the real entry point and complete themeChecks orchestration. Only browser operations are
        // controlled: navigation fails after emitting errors, so no scenario function is replaced.
        writeFileSync(modulePath, `const fs = require('node:fs'), { EventEmitter } = require('node:events');
const log = ${JSON.stringify(lifecycle)}, note = value => fs.appendFileSync(log, value + '\\n');
let pages = 0;
module.exports = { chromium: { launch: async () => { note('launch'); return {
    version: () => 'theme-stub', close: async () => note('browser close'),
    newContext: async () => {
        note('context'); const context = new EventEmitter();
        Object.assign(context, { route: async () => {}, addInitScript: async () => {}, close: async () => note('context close'),
            newPage: async () => {
                note('page'); const page = new EventEmitter(), index = ++pages;
                Object.assign(page, { setViewportSize: async () => {}, locator: () => ({ first: () => ({ waitFor: async () => {} }) }), evaluate: async () => {},
                    screenshot: async () => { note('screenshot'); throw new Error('Excluded screenshot'); },
                    goto: async url => {
                        note('goto ' + new URL(url).pathname);
                        if (${JSON.stringify(caseFilter)} === 'A13:' && index === 1) return;
                        page.emit('pageerror', new Error('Synthetic Theme runtime error'));
                        page.emit('console', { type: () => 'error', location: () => ({ url: '' }), text: () => 'Synthetic Theme console error' });
                        throw new Error('Synthetic selected navigation failure');
                    } });
                context.emit('page', page); return page;
            } });
        return context;
    } }; } } };`);
        const result = spawnSync(process.execPath, [harnessPath, '--theme', ...(caseFilter ? ['--case', caseFilter] : []), '--engine', 'chromium',
            '--url', 'http://127.0.0.1/', '--playwright', modulePath, '--out', evidence], { encoding: 'utf8', timeout: 10_000 });
        expect(result.status, result.stderr).toBe(1);
        const report = JSON.parse(readFileSync(join(evidence, 'browser-report.json'), 'utf8')).engines[0];
        const operations = readFileSync(lifecycle, 'utf8').trim().split('\n');
        expect(report.launchError).toBeUndefined(); expect(report.passed).toEqual([]);
        expect(operations.at(-1)).toBe('browser close'); expect(operations).not.toContain('screenshot');
        const contextCount = operations.filter((entry: string) => entry === 'context').length;
        expect(operations.filter((entry: string) => entry === 'context close')).toHaveLength(contextCount);
        if (caseFilter === '__NO_MATCH__') {
            expect(report.failed).toEqual([{ name: 'case selection', error: `No scenarios matched --case ${JSON.stringify(caseFilter)}.` }]);
            expect(operations).toEqual(['launch', 'browser close']);
        } else {
            expect(report.failed).toEqual(expect.arrayContaining([
                { name: 'no unexpected console errors', error: expect.stringContaining('Synthetic Theme console error') },
                { name: 'uncaught page errors', error: expect.stringContaining('Synthetic Theme runtime error') },
            ]));
            const scenarios = report.failed.filter((failure: { error: string }) => failure.error === 'Synthetic selected navigation failure');
            if (caseFilter) {
                expect(scenarios).toHaveLength(1);
                expect(scenarios[0].name).toContain(caseFilter);
                expect(contextCount).toBe(1);
                expect(operations.filter((entry: string) => entry === 'page')).toHaveLength(caseFilter === 'A13:' ? 2 : 1);
                expect(report.failed).toHaveLength(3);
            } else {
                // No filter keeps the complete matrix, including the previously eager first-paint,
                // shell, live-system, cross-tab, focus-bar, preview, landing and special-mode paths.
                for (const prefix of ['first paint:', 'System follows', 'the Theme button', 'Tab and Shift+Tab', 'the "Theme" tooltip',
                    'a choice in one tab', 'Theme menu:', 'the drawer Theme', 'G-02:', 'StatusPill', 'header order:',
                    'exactly one 44 px', 'below 600 px', '/preview loads', 'A13:',
                    'dark surfaces:', 'prefers-contrast:', 'forced colours:']) {
                    expect(scenarios.some((scenario: { name: string }) => scenario.name.startsWith(prefix)), prefix).toBe(true);
                }
                expect(scenarios.filter((scenario: { name: string }) => scenario.name.startsWith('the landing page'))).toHaveLength(3);
                expect(scenarios.filter((scenario: { name: string }) => scenario.name.startsWith('the Theme tooltip closes'))).toHaveLength(2);
                expect(scenarios).toHaveLength(23);
                expect(contextCount).toBe(scenarios.length);
            }
        }
    });
    it('bounds a missing pagination acknowledgement and clears the timer on every outcome', async () => {
        vi.useFakeTimers();
        try {
            await expect(harness.waitForAcknowledgement(Promise.resolve(), 10)).resolves.toBeUndefined();
            expect(vi.getTimerCount()).toBe(0);
            await expect(harness.waitForAcknowledgement(Promise.reject(new Error('Synthetic request failure')), 10)).rejects.toThrow('Synthetic request failure');
            expect(vi.getTimerCount()).toBe(0);
            const missing = expect(harness.waitForAcknowledgement(new Promise(() => {}), 10)).rejects.toThrow('Pagination request was not acknowledged');
            await vi.advanceTimersByTimeAsync(10); await missing;
            expect(vi.getTimerCount()).toBe(0);
        } finally { vi.useRealTimers(); }
    });
    it('records every unavailable completion engine and fails the aggregate', () => {
        const temp = mkdtempSync(join(tmpdir(), 'codemastery-completion-launch-'));
        cleanups.push(() => rmSync(temp, { recursive: true, force: true }));
        const modulePath = join(temp, 'playwright.cjs'), evidence = join(temp, 'evidence');
        writeFileSync(modulePath, `module.exports = Object.fromEntries(['chromium', 'firefox', 'webkit'].map(engine => [engine, {
            launch: async () => { throw new Error('Synthetic unavailable ' + engine); }
        }]));`);
        const result = spawnSync(process.execPath, [harnessPath, '--completion', '--engine', 'all',
            '--url', 'http://127.0.0.1/', '--playwright', modulePath, '--out', evidence], { encoding: 'utf8', timeout: 10_000 });
        expect(result.status).toBe(1);
        const report = JSON.parse(readFileSync(join(evidence, 'browser-report.json'), 'utf8'));
        expect(report.engines.map((r: { engine: string }) => r.engine)).toEqual(['chromium', 'webkit', 'firefox']);
        for (const engine of report.engines) {
            expect(engine.launchError).toContain(`Synthetic unavailable ${engine.engine}`);
            expect(engine.passed).toEqual([]);
            expect(result.stdout).toContain(`${engine.engine} `);
        }
    });
    it.each([
        ['--fe22-targeted', '__NO_MATCH__'], ['--fe21', '__NO_MATCH__'],
        ['--fe21', 'no uncaught page errors'],
        ['--fe28-remediation', 'supplemental no uncaught page errors'],
    ])('fails when %s selects no substantive scenarios with %s', (mode, caseFilter) => {
        const temp = mkdtempSync(join(tmpdir(), 'codemastery-harness-selection-'));
        cleanups.push(() => rmSync(temp, { recursive: true, force: true }));
        const modulePath = join(temp, 'playwright.cjs'), evidence = join(temp, 'evidence'), lifecycle = join(temp, 'lifecycle');
        // Only launch/close are available: zero selected cases must fail before any page is created.
        writeFileSync(modulePath, `const fs = require('node:fs'); const log = ${JSON.stringify(lifecycle)};
module.exports = { chromium: { launch: async () => { fs.writeFileSync(log, 'launch\\n'); return {
    version: () => 'selection-stub', close: async () => fs.appendFileSync(log, 'close\\n') }; } } };`);
        const result = spawnSync(process.execPath, [harnessPath, mode, '--case', caseFilter, '--engine', 'chromium',
            '--url', 'http://127.0.0.1/', '--playwright', modulePath, '--out', evidence], { encoding: 'utf8', timeout: 10_000 });
        expect(result.status).toBe(1);
        const report = JSON.parse(readFileSync(join(evidence, 'browser-report.json'), 'utf8'));
        expect(report.engines[0].passed).toEqual([]);
        expect(report.engines[0].failed).toContainEqual({ name: 'case selection', error: `No scenarios matched --case ${JSON.stringify(caseFilter)}.` });
        expect(report.engines[0].launchError).toBeUndefined();
        expect(readFileSync(lifecycle, 'utf8')).toBe('launch\nclose\n');
    });
    it('fails the aggregate when a no-navigation fixture page throws despite passing geometry', () => {
        const temp = mkdtempSync(join(tmpdir(), 'codemastery-fixture-pageerror-'));
        cleanups.push(() => rmSync(temp, { recursive: true, force: true }));
        const modulePath = join(temp, 'playwright.cjs'), evidence = join(temp, 'evidence'), lifecycle = join(temp, 'lifecycle');
        // Controlled orchestration only: geometry is synthetic and no real browser/page/screenshot runs.
        // Without the pageerror listener the same selected scenario passes and exits 0.
        writeFileSync(modulePath, `const fs = require('node:fs'), log = ${JSON.stringify(lifecycle)};
const note = s => fs.appendFileSync(log, s + '\\n');
module.exports = { chromium: { launch: async () => { note('launch'); return {
    version: () => 'pageerror-stub', close: async () => note('browser close'),
    newContext: async () => ({ close: async () => note('context close'), newPage: async () => {
        note('page'); const listeners = {};
        return { setDefaultTimeout: () => {}, on: (event, handler) => { listeners[event] = handler; },
            goto: async () => { listeners.pageerror?.(new Error('Synthetic fixture exception')); },
            getByRole: () => ({ waitFor: async () => {} }), evaluate: async () => {}, waitForFunction: async () => {},
            locator: () => ({ screenshot: async () => {}, evaluate: async () => ({
                slot: { width: 254 }, brand: { width: 204 }, compact: false, nav: 0, docWidth: 390, viewport: 390
            }) }) };
    } }) }; } } };`);
        const result = spawnSync(process.execPath, [harnessPath, '--fe22-targeted', '--case', 'header no-navigation 390px 100%',
            '--engine', 'chromium', '--url', 'http://127.0.0.1/', '--fixture-url', 'http://127.0.0.1/',
            '--playwright', modulePath, '--out', evidence], { encoding: 'utf8', timeout: 10_000 });
        expect(result.status).toBe(1);
        const report = JSON.parse(readFileSync(join(evidence, 'browser-report.json'), 'utf8')).engines[0];
        expect(report.version).toBe('pageerror-stub'); expect(report.launchError).toBeUndefined();
        expect(report.passed).toEqual(['header no-navigation 390px 100%']);
        expect(report.pageErrors).toEqual([{ name: 'header no-navigation 390px 100%', error: 'Error: Synthetic fixture exception' }]);
        expect(report.failed).toContainEqual({ name: 'uncaught page errors', error: JSON.stringify(report.pageErrors) });
        expect(readFileSync(lifecycle, 'utf8')).toBe('launch\npage\ncontext close\nbrowser close\n');
    });
    it('marks the temporary build and is ready only for the server that serves it', async () => {
        const dist = mkdtempSync(join(tmpdir(), 'codemastery-harness-dist-')); cleanups.push(() => rmSync(dist, { recursive: true, force: true }));
        writeFileSync(join(dist, 'index.html'), '<!doctype html><html><head><title>CodeMastery</title></head><body></body></html>');
        harness.markBuild(dist, token);
        const html = readFileSync(join(dist, 'index.html'), 'utf8');
        expect(html).toContain(`${harness.buildMarker(token)}</head>`);
        await harness.waitForUrl(await serve((_, res) => res.end(html)), 2000, child(), token, fast);
    });
    it.each([
        ['200 without the marker', '<!doctype html><html><head><title>CodeMastery</title></head><body></body></html>'],
        ['unrelated HTML', '<html><body>It works!</body></html>'],
        ['another build marker', `<html><head>${'<meta name="codemastery-browser-build" content="' + 'd'.repeat(32) + '">'}</head></html>`],
    ])('is not ready for a foreign server answering %s', async (_, body) => {
        const url = await serve((__, res) => res.end(body));
        await expect(harness.waitForUrl(url, 800, child(), token, fast)).rejects.toThrow(/Timed out waiting for .* to serve this harness's build/);
    });
    it('fails promptly with the preview stderr when the preview exits first', async () => {
        const url = await serve((_, res) => res.end('FOREIGN')), started = Date.now();
        const exiting = child('console.error("error when starting preview server: Port is already in use"); process.exit(1)');
        await expect(harness.waitForUrl(url, 30_000, exiting, token, fast)).rejects.toThrow(/preview server exited \(1\)[\s\S]*Port is already in use/);
        expect(Date.now() - started).toBeLessThan(10_000);
    });
    it('does not report ready when the preview exits while the probe is answered', async () => {
        const preview = child();
        const url = await serve(async (_, res) => { preview.kill(); await once(preview, 'exit'); res.end(`<html><head>${harness.buildMarker(token)}</head></html>`); });
        await expect(harness.waitForUrl(url, 2000, preview, token, fast)).rejects.toThrow(/preview server exited/);
    });
    it('bounds each probe when a server accepts but never answers', async () => {
        const url = await serve(() => { /* never answers */ }), started = Date.now();
        await expect(harness.waitForUrl(url, 500, child(), token, { probeMs: 200, intervalMs: 100 })).rejects.toThrow(/Timed out/);
        expect(Date.now() - started).toBeLessThan(3000);
    });
    it('removes the temporary build when the preview cannot start', () => {
        // Stub npx: `vite build` writes an index.html, `vite preview` fails as on a taken port. A stub Playwright module
        // stands in for the real one, which is never reached.
        const stub = mkdtempSync(join(tmpdir(), 'codemastery-harness-stub-')), temp = mkdtempSync(join(tmpdir(), 'codemastery-harness-tmp-'));
        cleanups.push(() => { rmSync(stub, { recursive: true, force: true }); rmSync(temp, { recursive: true, force: true }); });
        writeFileSync(join(stub, 'npx'), `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path'), args = process.argv.slice(2), out = args[args.indexOf('--outDir') + 1];
if (args[1] === 'build') fs.writeFileSync(path.join(out, 'index.html'), '<html><head></head><body></body></html>');
else { console.error('error when starting preview server: Port is already in use'); process.exit(1); }
`);
        chmodSync(join(stub, 'npx'), 0o755);
        writeFileSync(join(stub, 'playwright.cjs'), 'module.exports = {};');
        const result = spawnSync(process.execPath, [harnessPath, '--playwright', join(stub, 'playwright.cjs'), '--out', join(temp, 'evidence')],
            { encoding: 'utf8', timeout: 30_000, env: { ...process.env, PATH: `${stub}:${process.env.PATH}`, TMPDIR: temp } });
        expect(result.status).toBe(1);
        expect(result.stderr).toMatch(/preview server exited \(1\)[\s\S]*Port is already in use/);
        expect(readdirSync(temp).filter((name) => name.startsWith('codemastery-browser-dist-'))).toEqual([]);
    });
});


describe('route registry discovery without execution', () => {
    it('reads the actual production registry and retains inherited index paths', () => {
        const routes = harness.exploratoryRoutes();
        expect(routes).toHaveLength(44);
        expect(routes.find(route => route.id === 'insight-course')?.path).toBe('/teach/learners/:courseId');
        expect(routes.find(route => route.id === 'insight-learner')?.path).toBe('/teach/learners/:courseId/:learnerId');
        expect(new Set(routes.map(route => route.id)).size).toBe(routes.length);
        expect(routes.find(route => route.id === 'catalogue-index')?.path).toBe('/courses');
        expect(routes.find(route => route.id === 'course-content-index')?.path).toBe('/teach/courses/:courseId');
        expect(routes.find(route => route.id === 'public:/login')?.path).toBe('/login');
    });
    it('reads literal data and known references without running unrelated top-level code', () => {
        const source = `throw new Error('must never execute');
            export const ROUTE_PATHS = { HOME: '/home' } as const;
            export const WORKSPACE_ROUTES: RouteObject[] = [{id:'home',path:ROUTE_PATHS.HOME,index:true,handle:{roles:['Learner']}}];`;
        expect(harness.routeRegistryData(source)).toEqual([{ id: 'home', path: '/home', index: true, handle: { roles: ['Learner'] } }]);
    });
    it.each([
        `(() => { throw new Error('executed'); })()`,
        `[{ get path() { throw new Error('executed'); } }]`,
        `[{ ...other }]`, `[{ [name]: '/home' }]`, `[...other]`,
        `[{path:ROUTE_PATHS.UNKNOWN}]`, `[{path:ROUTE_PATHS.constructor}]`,
    ])('rejects unsupported or executable registry expressions: %s', expression => {
        expect(() => harness.routeRegistryData(`export const ROUTE_PATHS = {HOME:'/home'} as const; export const WORKSPACE_ROUTES = ${expression};`))
            .toThrow(/Unsupported executable route expression|Only literal route properties/);
    });
});

describe('public route inventory and controlled method matching', () => {
    it('reads literal public routes regardless of attribute order and excludes only preview/workspace/catch-all', () => {
        const source = `const tree = <Routes><Route element={<Landing />} path="/" />
            <Route path={"/help"} element={<Help />} /><Route path={PREVIEW_PATH} element={<Preview />} />
            <Route element={<Workspace />}><Route path={dynamicWorkspace()} /></Route><Route path="*" element={<Missing />} /></Routes>`;
        expect(harness.publicRoutePaths(source)).toEqual(['/', '/help']);
    });
    it.each(['HELP_PATH', 'makePath()', '`/help`'])('fails closed on unsupported public path %s without executing it', expression => {
        expect(() => harness.publicRoutePaths(`<Routes><Route path={${expression}} element={<Help />} /></Routes>`)).toThrow('Unsupported executable public route path');
    });
    it.each([
        '{true && <Route path="/help" element={<Help />} />}',
        '{items.map(item => <Route path={item.path} />)}',
        '<><Route path="/help" element={<Help />} /></>',
        'unexpected text',
    ])('rejects an unsupported public child rather than silently omitting it: %s', child => {
        expect(() => harness.publicRoutePaths(`<Routes>{/* allowed comment */}${child}<Route path="/" element={<Landing />} /></Routes>`)).toThrow('Unsupported public route child');
    });
    it('ignores whitespace and comments without losing explicit routes', () => {
        expect(harness.publicRoutePaths(`<Routes>  {/* comment */}
<Route path="/" element={<Landing />} />
</Routes>`)).toEqual(['/']);
    });
    it('checks concrete scenario paths against the most specific discovered route', () => {
        const routes = [{ id: 'index', path: '/teach/courses/:courseId' }, { id: 'content', path: '/teach/courses/:courseId/content' }];
        expect(() => harness.assertExploratoryScenarios(routes, [['index', '/teach/courses/one'], ['content', '/teach/courses/one/content?q=ignored#ignored']])).not.toThrow();
        expect(() => harness.assertExploratoryScenarios(routes, [['index', '/teach/courses/one'], ['content', '/teach/courses/one']])).toThrow('Scenario content must resolve');
        expect(() => harness.assertExploratoryScenarios(routes, [['index', '/teach/courses/one'], ['content', '/unavailable']])).toThrow('Scenario content must resolve');
    });
    it('delegates only supported membership method/path pairs', async () => {
        const api = harness.createExploratoryApi('Learner'), responses: { status: number }[] = [];
        const route = (method: string) => ({ request: () => ({ url: () => `http://localhost/api/courses/${api.ids.course}/membership`, method: () => method }), fulfill: async (response: { status: number }) => { responses.push(response); } });
        for (const method of ['GET', 'PUT', 'DELETE']) { await api.handle(route(method)); expect(responses.at(-1)?.status).toBe(200); }
        for (const method of ['POST', 'PATCH']) { await api.handle(route(method)); expect(responses.at(-1)?.status).toBe(405); }
        expect(api.unexpected).toEqual(['POST', 'PATCH'].map(method => ({ method, path: `/api/courses/${api.ids.course}/membership` })));
    });
    it('does not silently accept a mutation at a read fixture or the obsolete reset path', async () => {
        const api = harness.createExploratoryApi('Learner'), responses: { status: number }[] = [];
        const route = (path: string, method: string) => ({ request: () => ({ url: () => `http://localhost${path}`, method: () => method }), fulfill: async (response: { status: number }) => { responses.push(response); } });
        const path = `/api/courses/${api.ids.course}/quizzes/${api.ids.quiz}/attempts/${api.ids.attempt}`;
        await api.handle(route(path, 'GET')); expect(responses.at(-1)?.status).toBe(200);
        await api.handle(route(path, 'PUT')); expect(responses.at(-1)?.status).toBe(405);
        await api.handle(route('/api/auth/password-resets', 'POST')); expect(responses.at(-1)?.status).toBe(200);
        await api.handle(route('/api/auth/password-reset-confirmations', 'POST')); expect(responses.at(-1)?.status).toBe(405);
        expect(api.unexpected).toHaveLength(2);
    });
});
