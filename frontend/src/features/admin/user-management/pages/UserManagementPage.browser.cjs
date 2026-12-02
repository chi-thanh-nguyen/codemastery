'use strict';
// The existing owned-build runner supplies lifecycle and Playwright. Controlled REST, never backend evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
module.exports = async function ({ playwright, engine, baseUrl, out, caseFilter }) {
    const result = { engine, passed: [], failed: [], pageErrors: [], measurements: [], notExercised: ['Physical devices', 'Screen readers', 'Real backend (separate E2E journey)'] };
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
    const check = async (name, run) => {
        if (caseFilter && !name.includes(caseFilter)) return;
        try { await run(); result.passed.push(name); console.log(`PASS [${engine}] ${name}`); }
        catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${error}`); }
    };
    const open = async (width = 1280, preference = 'light', role = 'Administrator') => {
        const context = await browser.newContext({ viewport: { width, height: 960 }, colorScheme: 'dark', reducedMotion: 'reduce' });
        await context.addInitScript(p => localStorage.setItem('codemastery.theme', p), preference);
        const page = await context.newPage(); page.setDefaultTimeout(7000); page.on('pageerror', e => result.pageErrors.push(String(e)));
        const state = { reads: [], writes: [], unknown: false, failRead: false, denied: false, hold: null, noOp: false,
            rows: Array.from({ length: 23 }, (_, i) => ({ userId: id(i === 0 ? 99 : i), displayName: i === 0 ? 'Synthetic Administrator' : `User ${String(i).padStart(2, '0')}${i === 1 ? 'W'.repeat(90) : ''}`, email: `synthetic-${String(i).padStart(2, '0')}@example.test`, role: i === 0 ? 'Administrator' : 'Learner', accountStatus: i === 2 ? 'locked' : 'active' })) };
        await page.route('**/api/**', async route => {
            const req = route.request(), url = new URL(req.url()), p = url.pathname;
            const ok = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
            if (p === '/api/auth/refresh') return role ? ok(login(role)) : route.fulfill({ status: 401 });
            if (p === '/api/me/notifications/unread-count') return ok({ unreadCount: 0 });
            if (p === '/api/auth/logout') return route.fulfill({ status: 204 });
            if (p === '/api/admin/users') {
                assert(req.headers().authorization?.startsWith('Bearer ')); state.reads.push(url.search);
                if (state.denied) return route.fulfill({ status: 403 });
                if (state.failRead) return route.fulfill({ status: 500 });
                const query = (url.searchParams.get('query') || '').trim().toLowerCase(), roleFilter = url.searchParams.get('role'), status = url.searchParams.get('accountStatus');
                const rows = state.rows.filter(r => (!query || `${r.email} ${r.displayName}`.toLowerCase().includes(query)) && (!roleFilter || r.role === roleFilter) && (!status || r.accountStatus === status));
                const number = +(url.searchParams.get('page') || 0), size = +(url.searchParams.get('size') || 20);
                return ok({ content: rows.slice(number * size, (number + 1) * size), page: number, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size) });
            }
            if (/^\/api\/admin\/users\/[^/]+\/(role|account-status)$/.test(p)) {
                assert.equal(req.method(), 'PUT'); state.writes.push(req.postDataJSON()); state.onDispatch?.(); if (state.hold) await state.hold;
                const row = state.rows.find(r => r.userId === p.split('/')[4]); Object.assign(row, req.postDataJSON()); state.onCommit?.();
                if (state.unknown) return route.abort(); return ok({ user: row, changed: !state.noOp });
            }
            throw new Error(`Unexpected operation ${req.method()} ${p}`);
        });
        await page.goto(new URL('/admin/users', baseUrl).href);
        return { page, context, state };
    };
    const ready = page => page.getByRole('button', { name: 'Actions for User 03', exact: true }).waitFor();
    const action = async (page, name, row = 'User 03') => { await page.getByRole('button', { name: `Actions for ${row}`, exact: true }).click(); await page.getByRole('menuitem', { name, exact: true }).click(); };
    const geometry = async page => {
        await page.evaluate(() => document.fonts.ready);
        const value = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth, scheme: document.documentElement.dataset.colorScheme,
            clipped: [...document.querySelectorAll('main input,main button,main h1,[role="dialog"] button')].filter(n => n.getClientRects().length).map(n => { const r = n.getBoundingClientRect(); return { name: n.getAttribute('aria-label') || n.textContent, x: r.x, right: r.right }; }).filter(r => r.x < -1 || r.right > innerWidth + 1) }));
        result.measurements.push(value); assert(value.scroll <= value.width + 1, 'no horizontal page overflow'); assert.deepEqual(value.clipped, [], 'no clipped controls'); return value;
    };
    try {
        for (const width of [360, 768, 1024, 1280, 1440]) for (const preference of ['light', 'dark', 'system']) await check(`S24 layout ${width} ${preference}`, async () => {
            const { page, context } = await open(width, preference);
            try {
                await ready(page); const g = await geometry(page); assert.equal(g.scheme, preference === 'system' ? 'dark' : preference);
                if ([360, 1280].includes(width) && preference !== 'system') await page.screenshot({ path: path.join(dir, `users-${width}-${preference}.png`), animations: 'disabled' });
                assert.equal(await page.getByRole('button', { name: 'Actions for Synthetic Administrator' }).count(), 0);
                await page.getByRole('button', { name: 'View user: User 03', exact: true }).click();
                const details = page.getByRole('dialog', { name: 'User details' }); await details.waitFor();
                await page.waitForFunction(() => { const panel = document.querySelector('[role="dialog"][aria-labelledby]'); return panel && Math.abs(panel.getBoundingClientRect().right - innerWidth) < 1; });
                assert.equal(Math.round((await details.boundingBox()).width), width < 900 ? width : 480); await geometry(page);
                await page.getByRole('button', { name: 'Close user details' }).click();
                await details.waitFor({ state: 'detached' });
                await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'View user: User 03');
                await action(page, 'Lock account'); const dialog = page.getByRole('dialog', { name: "Lock User 03's account?" }); await dialog.waitFor(); await geometry(page);
                assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cancel');
                await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
            } finally { await context.close(); }
        });
        await check('320px reflow, 200% equivalent zoom and System OS transition', async () => {
            const { page, context } = await open(320, 'system');
            try { await ready(page); await geometry(page); await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'light'); await geometry(page); await page.setViewportSize({ width: 640, height: 480 }); await geometry(page); }
            finally { await context.close(); }
        });
        await check('Mobile role selector supports keyboard filtering and clear resets it', async () => {
            const { page, context, state } = await open(360);
            try {
                await ready(page); await page.getByRole('combobox', { name: 'Role', exact: true }).focus();
                await page.keyboard.press('Enter'); await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
                await page.getByText('Showing 1–20 of 22 users').waitFor(); assert.equal(new URLSearchParams(state.reads.at(-1)).get('role'), 'Learner');
                await page.getByRole('button', { name: 'Clear filters', exact: true }).first().click(); await page.getByText('Showing 1–20 of 23 users').waitFor();
                assert.equal(new URLSearchParams(state.reads.at(-1)).has('role'), false);
            } finally { await context.close(); }
        });
        await check('Production search, server filters, pagination, details, all confirmations and no-op', async () => {
            const { page, context, state } = await open();
            try {
                await ready(page); assert.equal(state.reads.length, 1); await page.getByRole('button', { name: 'Go to page 2', exact: true }).click(); await page.getByText('Showing 21–23 of 23 users').waitFor();
                await page.getByRole('button', { name: 'Go to page 1', exact: true }).click(); await ready(page);
                await page.getByRole('searchbox', { name: 'Search users' }).fill('User 03'); await page.getByText('Showing 1 of 1 users').waitFor();
                await action(page, 'Change role'); const dialog = page.getByRole('dialog'); await dialog.getByRole('radio', { name: 'Instructor', exact: true }).check();
                assert((await dialog.innerText()).includes('Until then, pages for their previous role show an access message.'));
                await dialog.getByRole('button', { name: 'Change role', exact: true }).click(); await page.getByText('Role changed.', { exact: true }).waitFor();
                await action(page, 'Lock account'); await page.getByRole('dialog').getByRole('button', { name: 'Lock account', exact: true }).click(); await page.getByText('Account locked.', { exact: true }).waitFor();
                await page.getByRole('group', { name: 'Account status' }).getByRole('button', { name: 'Active', exact: true }).click(); await page.getByText('No users match', { exact: true }).waitFor();
                await page.getByRole('group', { name: 'Account status' }).getByRole('button', { name: 'Locked', exact: true }).click(); await page.getByText('Showing 1 of 1 users').waitFor();
                await action(page, 'Unlock account'); await page.getByRole('dialog').getByRole('button', { name: 'Unlock account', exact: true }).click(); await page.getByText('Account unlocked.', { exact: true }).waitFor(); await page.getByText('No users match', { exact: true }).waitFor();
                await page.getByRole('button', { name: 'Clear filters', exact: true }).first().click(); await ready(page);
                state.noOp = true; await action(page, 'Change role'); await page.getByRole('dialog').getByRole('button', { name: 'Change role', exact: true }).click(); await page.getByText('No change was needed.', { exact: true }).waitFor();
                assert.equal(state.writes.length, 4);
            } finally { await context.close(); }
        });
        await check('Pending confirmation rejects duplicate clicks, Escape and replacement', async () => {
            const { page, context, state } = await open(); let release;
            try {
                await ready(page); state.hold = new Promise(r => { release = r; });
                const dispatched = new Promise(resolve => { state.onDispatch = resolve; }); await action(page, 'Lock account');
                await page.getByRole('dialog').getByRole('button', { name: 'Lock account', exact: true }).click();
                await dispatched; await page.waitForFunction(() => document.querySelector('[role="dialog"] [aria-busy="true"]'));
                await page.keyboard.press('Escape'); assert.equal(await page.getByRole('dialog').count(), 1); assert.equal(await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).isDisabled(), true);
                release(); await page.getByText('Account locked.', { exact: true }).waitFor(); assert.equal(state.writes.length, 1);
            } finally { release?.(); await context.close(); }
        });
        await check('Lost PUT response persists through failed GET and requires explicit read-only review', async () => {
            const { page, context, state } = await open();
            try {
                await ready(page); state.unknown = true; state.failRead = true; await action(page, 'Lock account'); await page.getByRole('dialog').getByRole('button', { name: 'Lock account', exact: true }).click();
                await page.getByText('Users could not be loaded').waitFor(); assert.equal(await page.getByRole('button', { name: "I've reviewed current users" }).isDisabled(), true);
                state.failRead = false; await page.getByRole('button', { name: 'Try again' }).click(); await ready(page);
                assert.equal(await page.getByRole('button', { name: 'Actions for User 03', exact: true }).isDisabled(), true);
                await page.getByRole('button', { name: "I've reviewed current users" }).click(); assert.equal(state.writes.length, 1);
                assert((await page.locator('main').innerText()).includes('earlier change outcome remains unconfirmed'));
            } finally { await context.close(); }
        });
        await check('Late server settlement can follow explicit review and a new confirmation', async () => {
            const { page, context, state } = await open(); let release;
            try {
                await ready(page); await page.clock.install(); state.hold = new Promise(r => { release = r; });
                const dispatched = new Promise(resolve => { state.onDispatch = resolve; });
                await action(page, 'Change role'); await page.getByRole('dialog').getByRole('radio', { name: 'Instructor', exact: true }).check();
                await page.getByRole('dialog').getByRole('button', { name: 'Change role', exact: true }).click();
                await page.waitForFunction(() => document.querySelector('[role="dialog"] [aria-busy="true"]'));
                await dispatched; await page.clock.runFor(30001);
                await page.getByRole('button', { name: "I've reviewed current users" }).waitFor();
                assert((await page.locator('main').innerText()).includes('may still complete later, including after another change'));
                await page.getByRole('button', { name: "I've reviewed current users" }).click();
                state.hold = null; await action(page, 'Change role');
                await page.getByRole('dialog').getByRole('radio', { name: 'Administrator', exact: true }).check();
                await page.getByRole('dialog').getByRole('button', { name: 'Change role', exact: true }).click();
                await page.getByText('Role changed.', { exact: true }).waitFor();
                assert.equal(state.rows.find(r => r.userId === id(3)).role, 'Administrator');
                const committed = new Promise(resolve => { state.onCommit = resolve; }); release(); await committed; state.onCommit = null;
                // No automatic GET is promised for an obsolete response: explicitly inspect again.
                await page.getByRole('button', { name: 'Refresh users', exact: true }).click();
                await page.getByRole('row').filter({ has: page.getByRole('button', { name: 'View user: User 03', exact: true }) }).getByText('Instructor', { exact: true }).waitFor();
                assert.equal(state.writes.length, 2);
            } finally { release?.(); await context.close(); }
        });
        await check('Reload loses document-memory uncertainty without fabricating transaction settlement', async () => {
            const { page, context, state } = await open(); let release;
            try {
                await ready(page); state.hold = new Promise(r => { release = r; });
                const dispatched = new Promise(resolve => { state.onDispatch = resolve; }); await action(page, 'Lock account');
                await page.getByRole('dialog').getByRole('button', { name: 'Lock account', exact: true }).click();
                await dispatched; await page.waitForFunction(() => document.querySelector('[role="dialog"] [aria-busy="true"]'));
                await page.reload(); await ready(page);
                assert.equal(await page.getByRole('button', { name: "I've reviewed current users" }).count(), 0);
                assert.equal(await page.getByRole('button', { name: 'Actions for User 03', exact: true }).isEnabled(), true);
                assert.equal(state.writes.length, 1); release();
            } finally { release?.(); await context.close(); }
        });
        await check('Authoritative 403 removes directory and actions', async () => {
            const { page, context, state } = await open();
            try { await ready(page); state.denied = true; await page.getByRole('button', { name: 'Refresh users', exact: true }).click(); await page.getByRole('heading', { name: "You don't have access to this page" }).waitFor(); assert.equal(await page.getByRole('button', { name: /^View user:/ }).count(), 0); assert(!(await page.locator('main').innerText()).includes('@example.test')); }
            finally { await context.close(); }
        });
        for (const role of ['Learner', 'Instructor', null]) await check(`Direct route guard ${role || 'anonymous'}`, async () => {
            const { page, context, state } = await open(1280, 'light', role);
            try { await page.getByRole('heading', { name: role ? "You don't have access to this page" : 'Sign in' }).waitFor(); assert.equal(state.reads.length, 0); assert.equal(state.writes.length, 0); }
            finally { await context.close(); }
        });
        await check('Preview stays fixture-only and sends no API traffic', async () => {
            const context = await browser.newContext(), page = await context.newPage(); let requests = 0;
            try { await page.route('**/api/**', async route => { ++requests; await route.abort(); }); await page.goto(new URL('/preview', baseUrl).href); await page.getByRole('heading', { name: /Design preview/i }).waitFor(); assert.equal(requests, 0); }
            finally { await context.close(); }
        });
    } finally { await browser.close(); }
    return result;
};
