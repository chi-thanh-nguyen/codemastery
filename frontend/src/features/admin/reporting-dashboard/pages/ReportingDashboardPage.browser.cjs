'use strict';
// Synthetic HTTP doubles, executed by the existing owned-build browser harness.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
module.exports = async function ({ playwright, engine, baseUrl, out }) {
    const result = { engine, version: null, passed: [], failed: [], pageErrors: [], measurements: [], notExercised: ['Real backend integration', 'Screen reader and physical device acceptance'] };
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); } catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version();
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const encode = v => Buffer.from(JSON.stringify(v)).toString('base64url');
    const login = role => {
        const iat = Math.floor(Date.now() / 1000);
        return { accessToken: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id(99), sid: id(99), iss: 'codemastery', aud: 'codemastery-api', iat, exp: iat + 900 })}.${'A'.repeat(43)}`, tokenType: 'Bearer', expiresIn: 900, user: { id: id(99), displayName: 'Synthetic Administrator', role } };
    };
    const metric = n => ({ courseId: id(n), title: n === 1 ? 'Hidden course ' + 'W'.repeat(90) : `Course ${String(n).padStart(2, '0')}`, publicationStatus: n === 1 ? 'hidden' : 'published', activeEnrollments: n === 1 ? 0 : 3, completedEnrollments: 0, leftEnrollments: 1, joinedLearners: n === 1 ? 0 : 3, completedLearners: n === 1 ? 0 : 1, completionRatePercent: n === 1 ? null : 33, averageQuizScore: n === 1 ? null : 87.45, scoredLearnerQuizPairs: n === 1 ? 0 : 2 });
    const check = async (name, run) => { try { await run(); result.passed.push(name); console.log(`PASS [${engine}] ${name}`); } catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${error}`); } };
    const open = async (routePath, width = 1280, preference = 'light', role = 'Administrator', metricsRows) => {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: 'dark', timezoneId: 'America/Los_Angeles', reducedMotion: 'reduce' });
        await context.addInitScript(p => localStorage.setItem('codemastery.theme', p), preference);
        const page = await context.newPage(); page.setDefaultTimeout(6000);
        page.on('pageerror', error => result.pageErrors.push(String(error)));
        const state = { requests: [], failLogs: false, detailFailure: false, gate: null };
        await page.route('**/api/**', async route => {
            const req = route.request(), url = new URL(req.url()), pathname = url.pathname;
            state.requests.push({ method: req.method(), pathname, query: Object.fromEntries(url.searchParams) });
            if (state.gate?.path === pathname) { const gate = state.gate; state.gate = null; await gate.promise; }
            const ok = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
            const failure = status => route.fulfill({ status, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'Refused', status, detail: 'Synthetic refusal', instance: pathname }) });
            if (pathname === '/api/auth/refresh') return role ? ok(login(role)) : failure(401);
            if (pathname === '/api/me/notifications/unread-count') return ok({ unreadCount: 0 });
            assert.equal(req.method(), 'GET', 'FE23 is read-only'); assert(req.headers().authorization?.startsWith('Bearer '));
            const p = +(url.searchParams.get('page') || 0), size = +(url.searchParams.get('size') || 20);
            const paged = rows => ({ content: rows.slice(p * size, (p + 1) * size), page: p, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size) });
            if (pathname === '/api/admin/metrics/courses') return ok(paged(metricsRows ?? Array.from({ length: 21 }, (_, i) => metric(i + 1))));
            if (pathname.startsWith('/api/admin/metrics/courses/')) {
                if (state.detailFailure) return failure(500);
                const n = +pathname.split('/').at(-1).slice(-12), row = metric(n);
                return ok({ ...row, masteryDistribution: [{ skillId: id(50), skillName: 'Programming foundations', unknown: n === 1 ? 0 : 1, learning: n === 1 ? 0 : 1, mastered: n === 1 ? 0 : 1, weak: 0 }] });
            }
            if (pathname === '/api/admin/audit-logs') {
                if (state.failLogs) return failure(500);
                const query = url.searchParams;
                return ok(paged(Array.from({ length: 21 }, (_, i) => ({ id: id(120 - i), actorId: query.get('actorId') || id(99), actorDisplayName: i === 0 ? null : 'Synthetic Administrator', action: query.get('action') || 'user_locked', targetType: query.get('targetType') || 'user', targetReference: query.get('targetReference') || id(3), occurredAt: '2026-12-03T12:34:56.123456Z' }))));
            }
            if (pathname === '/api/admin/users') return ok(paged([{ userId: id(3), displayName: 'Same name', email: 'one@example.test', role: 'Administrator', accountStatus: 'active' }, { userId: id(4), displayName: 'Same name', email: 'two@example.test', role: 'Learner', accountStatus: 'locked' }, ...Array.from({ length: 19 }, (_, i) => ({ userId: id(i + 200), displayName: 'Other Actor', email: `actor${i}@example.test`, role: 'Learner', accountStatus: 'active' }))]));
            throw new Error(`Unexpected operation ${pathname}`);
        });
        await page.goto(new URL(routePath, baseUrl).href);
        return { context, page, state };
    };
    const ready = (page, kind) => kind === '/admin' ? page.getByRole('region', { name: 'Per-course metrics' }).getByRole('button', { name: 'Course 02', exact: true }).waitFor() : page.getByText('Unknown user', { exact: true }).waitFor();
    try {
        for (const width of [360, 1280]) await check(`Quantitative bars retain exact proportions ${width}px`, async () => {
            const rows = [100, 90, 10].map((value, index) => ({ ...metric(index + 1), title: `Course ${value}`, activeEnrollments: value, completedEnrollments: 0, leftEnrollments: 0, joinedLearners: value, completedLearners: 0, completionRatePercent: 0 }));
            const x = await open('/admin', width, width === 360 ? 'dark' : 'light', 'Administrator', rows);
            try {
                await x.page.getByRole('region', { name: 'Per-course metrics' }).getByRole('button', { name: 'Course 100', exact: true }).waitFor();
                await x.page.evaluate(() => document.fonts.ready);
                const bars = await x.page.locator('section[aria-labelledby="metric-enrolments"] li').evaluateAll(items => items.map(item => ({
                    bar: item.querySelector('[aria-hidden]').getBoundingClientRect().width,
                    track: item.querySelector('[data-bar-track]').getBoundingClientRect().width,
                })));
                assert.equal(bars.length, 3);
                bars.forEach((bar, index) => {
                    assert(Math.abs(bar.track - bars[0].track) < .1, 'every value shares the same scale');
                    assert(Math.abs(bar.bar / bar.track - [1, .9, .1][index]) < .002, 'bar length represents its exact metric');
                });
                assert(await x.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'chart remains contained');
                result.measurements.push({ name: 'quantitative bars', width, bars });
                await x.page.screenshot({ path: path.join(dir, `bar-proportions-${width}.png`), fullPage: true });
            } finally { await x.context.close(); }
        });
        for (const width of [360, 768, 1024, 1280, 1440]) for (const theme of ['light', 'dark', 'system']) await check(`S23/S24 ${width}px ${theme}`, async () => {
            const x = await open('/admin', width, theme);
            try {
                for (const routePath of ['/admin', '/admin/audit']) {
                    if (routePath !== '/admin') {
                        if (width < 1024) await x.page.getByRole('button', { name: 'Toggle navigation', exact: true }).click();
                        await x.page.getByRole('link', { name: 'Audit log', exact: true }).filter({ visible: true }).first().click();
                    }
                    await ready(x.page, routePath); await x.page.evaluate(() => document.fonts.ready);
                    const measure = await x.page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, clipped: [...document.querySelectorAll('main section, main form, main input, main h1')].filter(n => n.getClientRects().length).map(n => ({ name: n.getAttribute('aria-label') || n.tagName, left: n.getBoundingClientRect().left, right: n.getBoundingClientRect().right })).filter(r => r.left < -1 || r.right > innerWidth + 1), scheme: document.documentElement.dataset.colorScheme, h1: document.querySelector('main h1').textContent }));
                    result.measurements.push({ ...measure, theme }); assert(measure.scrollWidth <= width + 1, 'no page overflow'); assert.deepEqual(measure.clipped, [], 'sections and controls fit without shell clipping'); assert.equal(measure.scheme, theme === 'system' ? 'dark' : theme);
                    if (width === 360 || width === 1280) await x.page.screenshot({ path: path.join(dir, `${routePath === '/admin' ? 'metrics' : 'audit'}-${width}-${theme}.png`), fullPage: true });
                    if (width === 360 || width === 1280) await x.page.screenshot({ path: path.join(dir, `${routePath === '/admin' ? 'metrics' : 'audit'}-${width}-${theme}-viewport.png`) });
                }
            } finally { await x.context.close(); }
        });
        await check('Course pagination, nulls, decimal precision, table alternatives and detail retry', async () => {
            const x = await open('/admin');
            try {
                await ready(x.page, '/admin'); assert(await x.page.getByText('— · No joined learners', { exact: true }).count()); assert(await x.page.getByText('87.45%', { exact: true }).count());
                await x.page.getByRole('button', { name: 'Show as table', exact: true }).first().click(); assert(await x.page.getByRole('table', { name: 'Joined learners by course' }).count());
                await x.page.getByRole('button', { name: 'Go to page 2', exact: true }).click(); await x.page.getByRole('button', { name: 'Course 21', exact: true }).waitFor();
                assert(x.state.requests.some(req => req.pathname === '/api/admin/metrics/courses' && req.query.page === '1'));
                assert.equal(x.state.requests.filter(req => req.pathname.startsWith('/api/admin/metrics/courses/')).length, 0, 'no automatic mastery on landing or pagination');
                x.state.detailFailure = true; await x.page.getByRole('button', { name: 'Course 21', exact: true }).click(); await x.page.getByText("Couldn't load course mastery", { exact: true }).waitFor();
                const before = x.state.requests.filter(req => req.pathname === '/api/admin/metrics/courses').length;
                x.state.detailFailure = false; await x.page.getByRole('button', { name: 'Try again', exact: true }).click(); await x.page.getByRole('heading', { name: 'Mastery distribution by skill' }).waitFor();
                assert.equal(await x.page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Selected course mastery');
                assert.equal(x.state.requests.filter(req => req.pathname === '/api/admin/metrics/courses').length, before);
            } finally { await x.context.close(); }
        });
        for (const kind of ['uuid', 'dates']) await check(`Repeated invalid ${kind} submissions focus one summary and preserve correction`, async () => {
            const width = kind === 'uuid' ? 360 : 1280;
            const x = await open('/admin/audit', width, width === 360 ? 'dark' : 'light');
            try {
                await ready(x.page, '/admin/audit');
                const field = x.page.getByLabel(kind === 'uuid' ? 'Target UUID' : 'From (UTC)', { exact: true });
                await field.fill(kind === 'uuid' ? 'invalid' : '2026-12-04');
                if (kind === 'dates') await x.page.getByLabel('To (UTC, inclusive)', { exact: true }).fill('2026-12-03');
                const reads = () => x.state.requests.filter(req => req.pathname === '/api/admin/audit-logs').length;
                const before = reads(), apply = x.page.getByRole('button', { name: 'Apply filters', exact: true });
                const message = kind === 'uuid' ? 'Enter a valid Target UUID.' : 'From must be on or before To.';
                for (let attempt = 0; attempt < 2; attempt++) {
                    await apply.focus(); await x.page.keyboard.press('Enter');
                    const summary = x.page.getByRole('alert'); await summary.getByText(message, { exact: true }).waitFor();
                    assert.equal(await summary.count(), 1); assert.equal(reads(), before, 'invalid filters issue no read');
                    assert.equal(await field.inputValue(), kind === 'uuid' ? 'invalid' : '2026-12-04');
                    assert.equal(await field.getAttribute('aria-describedby'), await summary.getAttribute('id'));
                    if (attempt === 1) await x.page.screenshot({ path: path.join(dir, `repeated-validation-${kind}-${width}.png`) });
                    assert(await summary.evaluate(el => el === document.activeElement), 'every failed submit focuses the summary');
                }
                if (kind === 'uuid') await field.fill(id(3));
                // Keep the corrected range around the synthetic row's 3 December timestamp.
                else await field.fill('2026-12-03');
                const corrected = x.page.waitForResponse(response => new URL(response.url()).pathname === '/api/admin/audit-logs');
                await apply.focus(); await x.page.keyboard.press('Enter'); assert.equal((await corrected).status(), 200);
                assert.equal(await x.page.getByRole('alert').count(), 0); assert(await apply.evaluate(el => el === document.activeElement));
                const cleared = x.page.waitForResponse(response => new URL(response.url()).pathname === '/api/admin/audit-logs');
                const clear = x.page.getByRole('button', { name: 'Clear filters', exact: true }); await clear.click(); await cleared;
                assert.equal(await field.inputValue(), ''); assert.equal(await field.getAttribute('aria-describedby'), null);
                assert.equal(await x.page.getByRole('alert').count(), 0);
            } finally { await x.context.close(); }
        });
        await check('All audit filters, same-day UTC boundaries, Actor identity, retry and pagination', async () => {
            const x = await open('/admin/audit');
            try {
                await ready(x.page, '/admin/audit');
                await x.page.getByLabel('Action', { exact: true }).click(); await x.page.getByRole('option', { name: 'User locked', exact: true }).click();
                await x.page.getByLabel('Target type', { exact: true }).click(); await x.page.getByRole('option', { name: 'User', exact: true }).click();
                await x.page.getByLabel('Target UUID', { exact: true }).fill(id(3));
                await x.page.getByLabel('From (UTC)', { exact: true }).fill('2026-12-03'); await x.page.getByLabel('To (UTC, inclusive)', { exact: true }).fill('2026-12-03');
                await x.page.getByLabel('Search users for Actor', { exact: true }).fill('Same name'); await x.page.getByRole('button', { name: 'Search users', exact: true }).click();
                await x.page.getByRole('button', { name: `Same name · two@example.test · ${id(4)}`, exact: true }).click();
                x.state.failLogs = true; await x.page.getByRole('button', { name: 'Apply filters', exact: true }).click(); await x.page.getByText("Couldn't load audit log", { exact: true }).waitFor();
                assert(await x.page.getByLabel('Target UUID', { exact: true }).isVisible()); x.state.failLogs = false; await x.page.getByRole('button', { name: 'Try again', exact: true }).click(); await ready(x.page, '/admin/audit');
                assert.equal(await x.page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Audit results');
                await x.page.getByRole('button', { name: 'Go to page 2', exact: true }).last().click(); await x.page.getByText('Showing 21 of 21 entries', { exact: true }).waitFor();
                const req = x.state.requests.filter(req => req.pathname === '/api/admin/audit-logs').at(-1);
                assert.deepEqual(req.query, { page: '1', size: '20', actorId: id(4), action: 'user_locked', targetType: 'user', targetReference: id(3), occurredFrom: '2026-12-03T00:00:00.000Z', occurredTo: '2026-12-04T00:00:00.000Z' });
                await x.page.getByRole('button', { name: 'Apply filters', exact: true }).focus(); await x.page.keyboard.press('Tab'); assert.equal(await x.page.evaluate(() => document.activeElement.textContent), 'Clear filters');
            } finally { await x.context.close(); }
        });
        for (const kind of ['metrics', 'audit', 'actors']) await check(`Keyboard pagination retains focus during delayed ${kind} response`, async () => {
            const x = await open(kind === 'metrics' ? '/admin' : '/admin/audit');
            let release;
            try {
                await ready(x.page, kind === 'metrics' ? '/admin' : '/admin/audit');
                if (kind === 'actors') { await x.page.getByRole('button', { name: 'Search users', exact: true }).click(); await x.page.getByRole('region', { name: 'Actor filter' }).getByRole('button', { name: 'Go to page 2', exact: true }).waitFor(); }
                const pathname = kind === 'metrics' ? '/api/admin/metrics/courses' : kind === 'audit' ? '/api/admin/audit-logs' : '/api/admin/users';
                const scope = kind === 'actors' ? x.page.getByRole('region', { name: 'Actor filter' }) : kind === 'audit' ? x.page.getByRole('main') : x.page.getByRole('region', { name: 'Per-course metrics' });
                const button = scope.getByRole('button', { name: 'Go to page 2', exact: true });
                const handle = await button.elementHandle();
                x.state.gate = { path: pathname, promise: new Promise(resolve => { release = resolve; }) };
                await button.focus();
                const requested = x.page.waitForRequest(req => new URL(req.url()).pathname === pathname && new URL(req.url()).searchParams.get('page') === '1');
                await x.page.keyboard.press('Enter'); await requested;
                assert(await handle.evaluate(el => el === document.activeElement), 'focused pagination button remains mounted while loading');
                if (kind === 'metrics') assert.equal(await x.page.getByRole('button', { name: 'Course 02', exact: true }).count(), 0, 'old rows are masked');
                const answered = x.page.waitForResponse(response => new URL(response.url()).pathname === pathname && new URL(response.url()).searchParams.get('page') === '1');
                release(); await answered;
                await scope.getByText(kind === 'metrics' ? 'Showing 21 of 21 courses' : kind === 'audit' ? 'Showing 21 of 21 entries' : 'Showing 21 of 21 users', { exact: true }).waitFor();
                assert(await handle.evaluate(el => el === document.activeElement), 'focus survives result publication');
            } finally { release?.(); await x.context.close(); }
        });
        await check('Metric definitions have native keyboard triggers and Escape dismisses tooltips', async () => {
            const x = await open('/admin');
            try {
                await ready(x.page, '/admin'); const trigger = x.page.getByRole('button', { name: 'Joined learners definition', exact: true });
                const box = await trigger.boundingBox(); assert(box.width >= 44 && box.height >= 44, 'definition trigger has a 44px target');
                // Keyboard navigation enables focus-visible behavior rather than a pointer-only tooltip.
                await trigger.focus(); await x.page.keyboard.press('Tab'); await x.page.keyboard.press('Shift+Tab');
                await x.page.getByRole('tooltip').waitFor(); assert(await trigger.getAttribute('aria-describedby'));
                await x.page.keyboard.press('Escape'); await x.page.getByRole('tooltip').waitFor({ state: 'hidden' });
            } finally { await x.context.close(); }
        });
        for (const role of [null, 'Learner', 'Instructor']) await check(`No reporting requests for ${role || 'anonymous'}`, async () => {
            const x = await open('/admin', 1280, 'light', role);
            try { await x.page.getByRole('heading', { name: role ? "You don't have access to this page" : 'Sign in', exact: true }).waitFor(); assert(!x.state.requests.some(req => req.pathname.startsWith('/api/admin/'))); } finally { await x.context.close(); }
        });
        await check('Preview document never restores a session or fetches reporting', async () => {
            const x = await open('/preview'); try { await x.page.getByRole('heading', { level: 1 }).first().waitFor(); assert.equal(x.state.requests.length, 0); } finally { await x.context.close(); }
        });
    } finally { await browser.close(); }
    return result;
};
