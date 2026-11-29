'use strict';
// Controlled REST responses through the existing owned-build presentation harness; never backend evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
module.exports = async function ({ playwright, engine, baseUrl, out, caseFilter }) {
    const result = { engine, version: null, passed: [], failed: [], pageErrors: [], measurements: [], notExercised: ['Real backend integration', 'Screen-reader and physical-device acceptance'] };
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); } catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version();
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const login = role => {
        const iat = Math.floor(Date.now() / 1000);
        return { accessToken: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id(99), sid: id(99), iss: 'codemastery', aud: 'codemastery-api', iat, exp: iat + 900 })}.${'A'.repeat(43)}`, tokenType: 'Bearer', expiresIn: 900, user: { id: id(99), displayName: 'Synthetic Administrator', role } };
    };
    const check = async (name, run) => { if (caseFilter && !name.includes(caseFilter)) return; try { await run(); result.passed.push(name); console.log(`PASS [${engine}] ${name}`); } catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${error}`); } };
    const open = async (width = 1280, preference = 'light', role = 'Administrator', height = 1000) => {
        const context = await browser.newContext({ viewport: { width, height }, colorScheme: 'dark', reducedMotion: 'reduce' });
        await context.addInitScript(p => localStorage.setItem('codemastery.theme', p), preference);
        const page = await context.newPage(); page.setDefaultTimeout(6000); page.on('pageerror', error => result.pageErrors.push({ error: String(error), url: page.url(), width, preference, role }));
        const state = { requests: [], writes: [], fail: false, unknown: false, noOp: false, hold: null,
            rows: Array.from({ length: 23 }, (_, i) => ({ courseId: id(i + 1), title: i === 0 ? 'A' + 'W'.repeat(130) : `Course ${String(i + 1).padStart(2, '0')}`, publicationStatus: i === 1 ? 'hidden' : 'published', instructorId: id(99), instructorDisplayName: i % 3 === 0 ? null : 'Instructor ' + 'LongName'.repeat(8) })) };
        await page.route('**/api/**', async route => {
            const req = route.request(), url = new URL(req.url()), p = url.pathname;
            state.requests.push(req.method() + ' ' + p + url.search);
            const ok = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
            if (p === '/api/auth/refresh') return role ? ok(login(role)) : route.fulfill({ status: 401, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'Sign in', instance: p }) });
            if (p === '/api/auth/logout') return route.fulfill({ status: 204 });
            if (p === '/api/me/notifications/unread-count') return ok({ unreadCount: 0 });
            if (p === '/api/admin/courses') {
                assert(req.headers().authorization?.startsWith('Bearer '));
                if (state.fail) return route.fulfill({ status: 500, contentType: 'application/problem+json', body: '{}' });
                const query = url.searchParams.get('query') || '', status = url.searchParams.get('publicationStatus');
                const rows = state.rows.filter(r => r.title.toLowerCase().includes(query.toLowerCase()) && (!status || r.publicationStatus === status));
                const page = +(url.searchParams.get('page') || 0), size = +(url.searchParams.get('size') || 20);
                return ok({ content: rows.slice(page * size, (page + 1) * size), page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size) });
            }
            if (/\/api\/admin\/courses\/[^/]+\/publication$/.test(p)) {
                assert.equal(req.method(), 'PUT'); assert.deepEqual(req.postDataJSON(), { publicationStatus: 'hidden' });
                state.writes.push(req.postDataJSON()); if (state.hold) await state.hold;
                const row = state.rows.find(r => r.courseId === p.split('/')[4]); row.publicationStatus = 'hidden';
                if (state.unknown) return route.abort(); return ok({ course: row, changed: !state.noOp });
            }
            throw new Error(`Unexpected operation ${req.method()} ${p}`);
        });
        await page.goto(new URL('/admin/courses', baseUrl).href);
        return { page, context, state };
    };
    const ready = page => page.getByRole('button', { name: /^Hide course:/ }).first().waitFor();
    const geometry = async page => {
        await page.evaluate(() => document.fonts.ready);
        const data = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth, scheme: document.documentElement.dataset.colorScheme,
            clipped: [...document.querySelectorAll('main input, main button, main h1, [role="dialog"] button')].filter(n => n.getClientRects().length).map(n => { const r = n.getBoundingClientRect(); return { name: n.getAttribute('aria-label') || n.textContent, x: r.x, right: r.right }; }).filter(r => r.x < -1 || r.right > innerWidth + 1) }));
        result.measurements.push(data); assert(data.scroll <= data.width + 1, 'no horizontal page overflow'); assert.deepEqual(data.clipped, [], 'controls and headings remain in viewport'); return data;
    };
    const hide = async page => { await page.getByRole('button', { name: /^Hide course:/ }).first().click(); await page.getByRole('dialog').getByRole('button', { name: 'Hide course', exact: true }).click(); };
    // Read painted pixels, not just computed outline properties: an ancestor can clip a valid outline.
    const focusPaint = async (page, screenshotPath) => {
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const focus = await page.evaluate(() => {
            const n = document.activeElement, r = n.getBoundingClientRect(), own = getComputedStyle(n), pill = getComputedStyle(n, '::before');
            const ring = own.outlineStyle !== 'none' && Number.parseFloat(own.outlineWidth) > 0 ? own : pill;
            return { label: n.textContent, pressed: n.getAttribute('aria-pressed'), keyboard: n.matches(':focus-visible'),
                width: r.width, height: r.height, x: r.x, y: r.y, right: r.right, bottom: r.bottom,
                color: ring.outlineColor, style: ring.outlineStyle, ground: getComputedStyle(n.parentElement).backgroundColor };
        });
        assert(focus.keyboard && focus.style === 'solid', 'a real keyboard focus indicator is active');
        assert(focus.width >= 44 && focus.height >= 44, 'focus painting preserves the interactive target');
        const png = (await page.screenshot({ path: screenshotPath, animations: 'disabled' })).toString('base64');
        const painted = await page.evaluate(async ({ png, focus }) => {
            const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
            const canvas = document.createElement('canvas'); canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
            const scale = img.naturalWidth / innerWidth;
            const swatch = document.createElement('canvas'); swatch.width = swatch.height = 1;
            const color = swatch.getContext('2d');
            // System Highlight can be translucent; compare its painted composite on the track.
            color.fillStyle = focus.ground; color.fillRect(0, 0, 1, 1);
            color.fillStyle = focus.color; color.fillRect(0, 0, 1, 1);
            const rgb = [...color.getImageData(0, 0, 1, 1).data].slice(0, 3);
            const cx = (focus.x + focus.right) / 2, cy = (focus.y + focus.bottom) / 2;
            const bands = { top: [cx - 1, focus.y, cx + 1, focus.y + 3], bottom: [cx - 1, focus.bottom - 3, cx + 1, focus.bottom - 1],
                left: [focus.x - 4, cy - 1, focus.x - 1, cy + 1], right: [focus.right + 1, cy - 1, focus.right + 3, cy + 1] };
            return Object.fromEntries(Object.entries(bands).map(([edge, [left, top, right, bottom]]) => {
                let found = false;
                for (let y = Math.floor(top * scale); y <= Math.ceil(bottom * scale); y++) for (let x = Math.floor(left * scale); x <= Math.ceil(right * scale); x++) {
                    const pixel = ctx.getImageData(x, y, 1, 1).data;
                    if (rgb.every((channel, index) => Math.abs(channel - pixel[index]) <= 24)) found = true;
                }
                return [edge, found];
            }));
        }, { png, focus });
        assert(Object.values(painted).every(Boolean), `${focus.label} has painted focus on all four edges: ${JSON.stringify({ focus, painted })}`);
        return { ...focus, painted };
    };
    try {
        for (const preference of ['light', 'dark']) for (const forcedColors of engine === 'chromium' ? [false, true] : [false]) {
            await check(`VQA Focus ring painting ${preference}${forcedColors ? ' forced colours' : ''}`, async () => {
                const x = await open(390, preference, 'Administrator', 844), { page } = x;
                try {
                    if (forcedColors) await page.emulateMedia({ forcedColors: 'active' });
                    await ready(page); await page.evaluate(() => document.fonts.ready);
                    await page.getByRole('button', { name: 'Search', exact: true }).focus(); await page.keyboard.press('Tab');
                    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'All');
                    for (const [label, selected] of [['All', true], ['Published', false], ['Published', true], ['Hidden', false], ['Hidden', true]]) {
                        if (label !== await page.evaluate(() => document.activeElement.textContent)) await page.keyboard.press('ArrowRight');
                        if (selected && label !== 'All') await page.keyboard.press('Enter');
                        await page.waitForFunction(({ label, selected }) => document.activeElement.textContent === label &&
                            document.activeElement.getAttribute('aria-pressed') === String(selected), { label, selected });
                        result.measurements.push({ preference, forcedColors, focus: await focusPaint(page,
                            path.join(dir, `focus-${preference}-${forcedColors}-${label}-${selected}.png`)) });
                    }
                } finally { await x.context.close(); }
            });
        }
        for (const [width, height] of [[1280, 720], [390, 844]]) for (const preference of ['light', 'dark', 'system']) await check(`VQA targets and first viewport ${width}x${height} ${preference}`, async () => {
            const x = await open(width, preference, 'Administrator', height), { page, state } = x;
            try {
                await ready(page); await geometry(page);
                for (const target of [page.getByRole('searchbox', { name: 'Search courses' }), page.getByRole('button', { name: /^Hide course:/ }).first()]) {
                    const box = await target.boundingBox(); assert(box.y >= 0 && box.y + box.height <= height, 'Search and first Hide visible before scroll');
                }
                for (const label of ['Published', 'Hidden', 'All']) {
                    const button = page.getByRole('button', { name: label, exact: true });
                    const box = await button.boundingBox(); assert(box.width >= 44 && box.height >= 44, `${label} target >=44x44`);
                    result.measurements.push({ width, height, preference, label, target: box });
                    const response = expected => page.waitForResponse(reply => {
                        const url = new URL(reply.url());
                        return reply.request().method() === 'GET' && url.pathname === '/api/admin/courses' &&
                            url.searchParams.get('publicationStatus') === (expected === 'All' ? null : expected.toLowerCase());
                    });
                    for (const edge of ['top', 'bottom', 'left', 'right']) {
                        // Every edge must cause a fresh transition/request; a repeated selected click proves neither.
                        const alternate = label === 'Published' ? 'Hidden' : 'Published';
                        const other = page.getByRole('button', { name: alternate, exact: true });
                        if (await other.getAttribute('aria-pressed') !== 'true') {
                            const next = response(alternate); await other.click(); await next;
                        }
                        await page.waitForFunction(label => document.querySelector('[aria-label="Publication"] button[aria-pressed="true"]')?.textContent === label, alternate);
                        // The authoritative count can move this right-aligned toolbar after each response.
                        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                        const current = await button.boundingBox();
                        const x = edge === 'left' ? current.x + 1 : edge === 'right' ? current.x + current.width - 1 : current.x + current.width / 2;
                        const y = edge === 'top' ? current.y + 1 : edge === 'bottom' ? current.y + current.height - 1 : current.y + current.height / 2;
                        assert(await button.evaluate((n, p) => n.contains(document.elementFromPoint(p.x, p.y)), { x, y }), `${label} ${edge} belongs to intended segment`);
                        const before = state.requests.length, next = response(label);
                        await page.mouse.click(x, y); await next;
                        await page.waitForFunction(label => document.querySelector('[aria-label="Publication"] button[aria-pressed="true"]')?.textContent === label, label);
                        assert(state.requests.slice(before).some(r => r.startsWith('GET /api/admin/courses')), 'the edge dispatched a new authoritative request');
                    }
                    const request = state.requests.filter(r => r.startsWith('GET /api/admin/courses')).at(-1);
                    assert(label === 'All' ? !request.includes('publicationStatus=') : request.includes(`publicationStatus=${label.toLowerCase()}`), 'authoritative filter request');
                    const boxes = await page.locator('[aria-label="Publication"] button').evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return { x: r.x, right: r.right, y: r.y, bottom: r.bottom }; }));
                    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert(boxes[i].right <= boxes[j].x || boxes[j].right <= boxes[i].x || boxes[i].bottom <= boxes[j].y || boxes[j].bottom <= boxes[i].y, 'targets do not overlap');
                }
                await ready(page); await page.getByRole('button', { name: /^Hide course:/ }).first().click();
                const dialog = page.getByRole('dialog'); await dialog.waitFor(); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cancel');
                const box = await dialog.boundingBox(); assert(box.y >= 0 && box.y + box.height <= height, 'confirmation inside viewport');
                const title = await dialog.locator('h2').evaluate(n => ({ client: n.clientWidth, scroll: n.scrollWidth })); assert(title.scroll <= title.client + 1, 'long title wraps');
                await page.screenshot({ path: path.join(dir, `vqa-${width}-${preference}.png`), animations: 'disabled' });
                await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' }); assert.equal(state.writes.length, 0);
                assert(await page.getByRole('button', { name: /^Hide course:/ }).first().evaluate(n => n === document.activeElement), 'Cancel restores trigger');
                await hide(page); await page.getByText('Course hidden.', { exact: true }).waitFor(); assert.equal(state.writes.length, 1);
                await dialog.waitFor({ state: 'hidden' }); await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Search courses'); await geometry(page);
            } finally { await x.context.close(); }
        });
        for (const width of [360, 768, 1024, 1280, 1440]) for (const preference of ['light', 'dark', 'system']) await check(`S24 table/dialog ${width}px ${preference}`, async () => {
            const x = await open(width, preference); const { page } = x;
            try {
                await ready(page); const data = await geometry(page); assert.equal(data.scheme, preference === 'system' ? 'dark' : preference);
                assert.equal(await page.getByText('Enrolments', { exact: true }).count(), 0); assert.equal(await page.getByRole('button', { name: /Publish course|Unhide|Delete|Edit/ }).count(), 0);
                assert(await page.getByText('Name unavailable', { exact: true }).count() > 0);
                assert.equal(await page.getByRole(width < 600 ? 'list' : 'table', { name: 'Courses', exact: true }).count(), 1);
                await page.getByRole('button', { name: /^Hide course:/ }).first().focus(); await page.keyboard.press('Enter');
                const dialog = page.getByRole('dialog'); await dialog.waitFor(); await page.getByText('Learners will no longer see this course. Only its instructor can publish it again.', { exact: true }).waitFor();
                assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cancel'); await geometry(page);
                // Text can clip inside a bounded paper even when the page and buttons fit.
                const title = await dialog.locator('h2').evaluate(node => ({ client: node.clientWidth, scroll: node.scrollWidth }));
                assert(title.scroll <= title.client + 1, 'complete target title wraps inside the dialog');
                await page.screenshot({ path: path.join(dir, `s24-${width}-${preference}-dialog.png`), animations: 'disabled' });
                await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' }); assert.equal(x.state.writes.length, 0);
                assert(await page.getByRole('button', { name: /^Hide course:/ }).first().evaluate(n => n === document.activeElement), 'Cancel returns focus to trigger');
                await page.screenshot({ path: path.join(dir, `s24-${width}-${preference}.png`), fullPage: true });
                if (preference === 'system') { await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'light'); }
            } finally { await x.context.close(); }
        });
        await check('submitted server search, filter, pagination and no-op feedback', async () => {
            const x = await open(); try {
                await ready(x.page); await x.page.getByRole('button', { name: 'Go to page 2', exact: true }).click(); await x.page.getByText('Showing 21–23 of 23 courses', { exact: true }).waitFor();
                await x.page.getByRole('searchbox', { name: 'Search courses' }).fill('Course 03'); await x.page.keyboard.press('Enter'); await x.page.getByText('Showing 1 of 1 course', { exact: true }).waitFor();
                assert(x.state.requests.at(-1).includes('query=Course+03&page=0&size=20')); x.state.noOp = true;
                await hide(x.page); await x.page.getByText('No change was needed.', { exact: true }).waitFor(); assert.equal(x.state.writes.length, 1);
                await x.page.getByRole('button', { name: 'Hidden', exact: true }).click(); await x.page.getByText('Showing 1 of 1 course', { exact: true }).waitFor();
                assert.equal(await x.page.getByRole('button', { name: /^Hide course:/ }).count(), 0);
            } finally { await x.context.close(); }
        });
        await check('unknown committed outcome refreshes without replay or fabricated success; lost trigger gets safe focus', async () => {
            const x = await open(); try {
                await ready(x.page); x.state.unknown = true; await hide(x.page); await x.page.getByText(/The hide outcome could not be confirmed/).waitFor();
                assert.equal(x.state.writes.length, 1); assert.equal(await x.page.getByText('Course hidden.', { exact: true }).count(), 0);
                await x.page.getByRole('dialog').waitFor({ state: 'hidden' });
                await x.page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Search courses', null, { timeout: 1500 }).catch(async () => { throw new Error('Focus receipt: ' + JSON.stringify(await x.page.evaluate(() => ({ active: document.activeElement?.outerHTML.slice(0, 500), connected: document.activeElement?.isConnected, ancestors: document.activeElement?.parentElement?.outerHTML.slice(0, 2000) })))); });
                assert(x.state.requests.filter(p => p.startsWith('GET /api/admin/courses')).length >= 2);
            } finally { await x.context.close(); }
        });
        await check('pending hide prevents duplicate submit and dismissal', async () => {
            const x = await open(); let release; try {
                await ready(x.page); x.state.hold = new Promise(r => { release = r; }); await hide(x.page);
                await x.page.getByText('Hiding course…', { exact: true }).waitFor(); assert(await x.page.getByRole('button', { name: 'Cancel', exact: true }).isDisabled());
                assert(await x.page.getByRole('dialog').getByRole('button', { name: 'Hide course', exact: true }).isDisabled());
                await x.page.keyboard.press('Escape'); assert(await x.page.getByRole('dialog').isVisible()); release();
                await x.page.getByText('Course hidden.', { exact: true }).waitFor(); assert.equal(x.state.writes.length, 1);
            } finally { release?.(); await x.context.close(); }
        });
        await check('read error retries GET only and filtered empty state stays usable at 320px and 200% CSS zoom', async () => {
            const x = await open(320); try {
                await ready(x.page); x.state.fail = true; await x.page.getByRole('button', { name: 'Search', exact: true }).click(); await x.page.getByText('Courses could not be loaded', { exact: true }).waitFor();
                x.state.fail = false; x.state.rows = []; await x.page.getByRole('button', { name: 'Try again', exact: true }).click(); await x.page.getByText('No courses yet', { exact: true }).waitFor();
                await x.page.getByRole('searchbox', { name: 'Search courses' }).fill('missing'); await x.page.keyboard.press('Enter'); await x.page.getByText('No courses match', { exact: true }).waitFor();
                await geometry(x.page); await x.page.setViewportSize({ width: 1280, height: 1000 }); await x.page.evaluate(() => { document.documentElement.style.zoom = '2'; }); await geometry(x.page); assert.equal(x.state.writes.length, 0);
            } finally { await x.context.close(); }
        });
        for (const role of [null, 'Learner', 'Instructor']) await check(`production guard before requests ${role || 'anonymous'}`, async () => {
            const x = await open(1280, 'light', role); try {
                await x.page.getByRole('heading', { name: role ? "You don't have access to this page" : 'Sign in', exact: true }).waitFor();
                assert.equal(x.state.requests.filter(r => r.includes('/api/admin/')).length, 0);
            } finally { await x.context.close(); }
        });
        await check('unrelated Administrator moderation preview remains isolated', async () => {
            const x = await open(); try {
                await ready(x.page); const before = x.state.requests.length; await x.page.goto(new URL('/preview?screen=admin-reports', baseUrl).href);
                await x.page.getByRole('heading', { name: 'Content reports', exact: true }).waitFor(); assert.equal(x.state.requests.length, before);
                await x.page.goto(new URL('/preview?screen=admin-courses', baseUrl).href); await x.page.getByRole('heading', { name: 'Courses', exact: true }).waitFor();
                assert.equal(x.state.requests.length, before); assert.equal(await x.page.getByRole('button', { name: /Publish course/ }).count(), 0);
            } finally { await x.context.close(); }
        });
        await check('no uncaught page errors', async () => assert.deepEqual(result.pageErrors, []));
    } finally { await browser.close(); }
    return result;
};
