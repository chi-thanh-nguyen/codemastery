#!/usr/bin/env node
// Optional real-browser presentation harness for the "Lit Path" UI (DESIGN-2026-11-06-r1; FE34 colour
// schemes and the Theme control per DESIGN-2026-11-19-r12).
//
// What it covers: every /preview screen (S5–S26 sample data), the live Group A pages with
// CONTROLLED API responses (page.route test doubles, never a backend), layout at ten widths
// and 200% zoom, the self-hosted font, contrast, focus visibility and order, skip link,
// drawer, dialogs, reduced motion, skeleton motion, the Mastery Map graph and production/
// preview chunk isolation. It writes screenshots, accessibility snapshots and a JSON report.
// It does not prove backend integration (see e2e/), screen-reader output or WCAG conformance.
//
// Usage (from frontend/):
//   npm run test:browser -- --fe32 --fixture-url <isolated-fixture-url> --url <owned-production-url> --engine firefox
//   npm run test:browser -- --fe28-remediation [--reproduce] [--case <substring>]
//   npm run test:browser -- --exploratory            # all production routes; populated controlled REST visual ledger
//   npm run test:browser -- --refinement             # DESIGN r15 production/shared regressions
//   npm run test:browser -- --layout [--case <substring>]   # width policy and spatial-balance geometry
//   npm run test:browser -- --navigation [--case <substring>]   # back links, history restoration, canvas outline and reach motion
//   npm run test:browser -- --fe20                 # production user management, controlled REST
//   npm run test:browser -- --fe23                 # production metrics/audit, controlled REST
//   npm run test:browser -- --fe33                 # production Learner home, controlled REST
//   npm run test:browser                          # builds, serves on a free 127.0.0.1 port, Chromium
//   npm run test:browser -- --engine all          # chromium, webkit and firefox in turn
//   npm run test:browser -- --url http://127.0.0.1:4173/ --out /tmp/evidence --engine webkit
//   npm run test:browser -- --playwright /path/to/@playwright/test
//   npm run test:browser -- --theme --case 'Theme menu:' --engine chromium,webkit
// Playwright comes from --playwright, else ../e2e/node_modules/@playwright/test (npm ci in e2e/),
// else a resolvable "playwright". No browser is downloaded; install the pinned ones from e2e/.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');

const frontendRoot = path.resolve(__dirname, '../../..');
const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(`--${name}`); return index >= 0 && args[index + 1] ? args[index + 1] : fallback; };
// Positional compatibility with the FE01 interface: <playwright-module> <evidence-dir> <url> [engine].
const positional = args.filter((value, index) => !value.startsWith('--') && !(index > 0 && args[index - 1].startsWith('--')));
const modulePath = flag('playwright', positional[0]);
const out = path.resolve(flag('out', positional[1] || path.join(os.tmpdir(), `codemastery-browser-evidence-${Date.now()}`)));
const externalUrl = flag('url', positional[2]);
const engineArg = flag('engine', positional[3] || 'chromium');
const engines = engineArg === 'all' ? ['chromium', 'webkit', 'firefox'] : engineArg.split(',');

function loadPlaywright() {
    const candidates = [modulePath, path.resolve(frontendRoot, '../e2e/node_modules/@playwright/test'), 'playwright'].filter(Boolean);
    for (const candidate of candidates) { try { return require(candidate); } catch { /* try next */ } }
    throw new Error('Playwright not found. Run `npm ci` in e2e/ or pass --playwright <module path>.');
}
const freePort = () => new Promise((resolve, reject) => { const server = net.createServer(); server.unref(); server.on('error', reject); server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); }); });
/** The marker written into the harness's temporary build; no other server on the port can answer with it. */
const buildMarker = (token) => `<meta name="codemastery-browser-build" content="${token}">`;
/** Marks the temporary build's index.html (outside the source tree) with `token`. */
function markBuild(dist, token) {
    const file = path.join(dist, 'index.html'), html = fs.readFileSync(file, 'utf8');
    if (!html.includes('</head>')) throw new Error(`${file} has no </head> to carry the build marker`);
    fs.writeFileSync(file, html.replace('</head>', `${buildMarker(token)}</head>`));
}
/**
 * Polls `url` until it serves the build marked with `token` (HTTP 200 from another server on the port is not enough).
 * Fails at once, with its stderr tail, if `child` exits first (for example on a taken port), and does not report
 * ready if `child` exited while the probe was answered.
 */
async function waitForUrl(url, ms, child, token, { probeMs = 3000, intervalMs = 500 } = {}) {
    let stderr = '';
    child.stderr?.on('data', (chunk) => { stderr = (stderr + chunk).slice(-2000); });
    const exited = () => {
        if (child.exitCode !== null || child.signalCode !== null) throw new Error(`The preview server exited (${child.exitCode ?? child.signalCode}) before ${url} was ready.${stderr ? `\n${stderr.trim()}` : ''}`);
    };
    const end = Date.now() + ms;
    for (;;) {
        exited();
        let ready = false;
        // Each probe, body included, is bounded, so a socket that accepts but never answers cannot stall the loop.
        try { const response = await fetch(url, { signal: AbortSignal.timeout(probeMs) }); ready = response.ok && (await response.text()).includes(buildMarker(token)); } catch { /* starting */ }
        if (ready) { exited(); return; }
        if (Date.now() > end) throw new Error(`Timed out waiting for ${url} to serve this harness's build${stderr ? `\n${stderr.trim()}` : ''}`);
        await new Promise((r) => setTimeout(r, intervalMs));
    }
}

// ── Controlled API doubles (presentation only) ───────────────────────────────
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const instructorId = '00000000-0000-4000-8000-000000000001';
const primaryId = '00000000-0000-4000-8000-000000000002';
const courses = [
    { id: primaryId, title: 'Introduction to Programming', description: 'Variables, decisions and loops for first-year students.', instructorId, instructorDisplayName: 'Instructor Demo', prerequisiteDescription: 'Comfortable with basic arithmetic.' },
    ...Array.from({ length: 20 }, (_, i) => ({ id: `00000000-0000-4000-8001-${String(i + 1).padStart(12, '0')}`, title: i === 0 ? 'W'.repeat(100) : `Course ${String(i + 1).padStart(2, '0')}`,
        description: i === 1 ? 'D'.repeat(500) : `Practice course ${i + 1}.`, instructorId, instructorDisplayName: i === 2 ? null : 'Instructor Demo', prerequisiteDescription: null })),
].sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
const summary = ({ prerequisiteDescription, ...rest }) => rest;
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
function loginBody(role = 'Learner', displayName = 'Harness Learner', sessionId = instructorId) {
    const iat = Math.floor(Date.now() / 1000);
    return { accessToken: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: instructorId, sid: sessionId, iss: 'codemastery', aud: 'codemastery-api', iat, exp: iat + 900 })}.${'A'.repeat(43)}`,
        tokenType: 'Bearer', expiresIn: 900, user: { id: instructorId, displayName, role } };
}
const problem = (status, detail, instance) => ({ status, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: { 400: 'Bad Request', 401: 'Unauthorized', 404: 'Not Found', 500: 'Internal Server Error' }[status], status, detail, instance }) });
const ok = (value) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(value) });

function createApi() {
    const state = { notifications: [], newAfterMarkAll: null, role: 'Learner', displayName: 'Harness Learner', sessionId: instructorId, restore: false, requests: [], hold: null, fail: new Map(), memberships: new Map([[primaryId, 'active'], [courses[3].id, 'left']]) };
    async function handle(route) {
        const request = route.request(), url = new URL(request.url()), p = url.pathname.replace(/^\/api/, '');
        state.requests.push(`${request.method()} ${url.pathname}${url.search}`);
        if (state.hold && state.hold.test(p)) { const release = await new Promise((resolve) => { state.release = resolve; }); if (release === 'abort') return route.abort(); }
        if (state.fail.has(p)) return route.fulfill(problem(state.fail.get(p), 'The request could not be completed.', url.pathname));
        if (/^\/me\/up-next\/(deadlines|results|replies)$/.test(p) && request.method() === 'GET') {
            return route.fulfill(ok({ content: [], page: +(url.searchParams.get('page') || 0), size: +(url.searchParams.get('size') || 3), totalElements: 0, totalPages: 0 }));
        }
        if (p === '/me/notifications/activity' && request.method() === 'GET') {
            const page = +(url.searchParams.get('page') || 0), size = +(url.searchParams.get('size') || 20), courseId = url.searchParams.get('courseId');
            const rows = state.notifications.filter(row => !row.read && ['CONTENT','DEADLINE','RESULT','REPLY','GRADING'].includes(row.type) && (!courseId || row.destination?.courseId === courseId));
            return route.fulfill(ok({ content: rows.slice(page * size, (page + 1) * size), page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size) }));
        }
        if (/^\/me\/teaching\/(grading|questions|readiness)$/.test(p) && request.method() === 'GET') {
            return route.fulfill(ok({ content: [], page: +(url.searchParams.get('page') || 0), size: +(url.searchParams.get('size') || 5), totalElements: 0, totalPages: 0 }));
        }
        if (p === '/me/notifications/unread-count') return route.fulfill(ok({ unreadCount: state.notifications.filter((item) => !item.read).length }));
        if (p === '/me/notifications' && request.method() === 'GET') {
            const page = Number(url.searchParams.get('page')), size = Number(url.searchParams.get('size'));
            const rows = state.notifications.filter((item) => url.searchParams.get('unreadOnly') !== 'true' || !item.read);
            return route.fulfill(ok({ content: rows.slice(page * size, (page + 1) * size), page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size) }));
        }
        if (p === '/me/notifications/read-all' && request.method() === 'PUT') {
            const markedCount = state.notifications.filter((item) => !item.read).length;
            state.notifications.forEach((item) => { item.read = true; });
            if (state.newAfterMarkAll) { state.notifications.unshift(state.newAfterMarkAll); state.newAfterMarkAll = null; }
            return route.fulfill(ok({ markedCount }));
        }
        const notice = /^\/me\/notifications\/([^/]+)\/read$/.exec(p);
        if (notice && request.method() === 'PUT') {
            const item = state.notifications.find((item) => item.id === notice[1]);
            if (!item) return route.fulfill(problem(404, 'Not found.', url.pathname));
            item.read = true; return route.fulfill(ok(item));
        }
        if (p === '/auth/login' && request.method() === 'POST') {
            const body = request.postDataJSON();
            return body.password === 'wrong-password-123' ? route.fulfill(problem(401, 'Invalid email or password.', url.pathname)) : route.fulfill(ok(loginBody(state.role, state.displayName, state.sessionId)));
        }
        // ADR014: the harness browser holds no refresh cookie, so the load-time session check is refused.
        if (p === '/auth/refresh' && request.method() === 'POST') return state.restore ? route.fulfill(ok(loginBody(state.role, state.displayName, state.sessionId))) : route.fulfill(problem(401, 'Authentication failed.', url.pathname));
        if (p === '/courses' && request.method() === 'GET') {
            const q = (url.searchParams.get('q') || '').toLowerCase(), pre = url.searchParams.get('prerequisites') || 'any';
            const page = Number(url.searchParams.get('page') || 0), size = Number(url.searchParams.get('size') || 20);
            const rows = courses.filter((c) => (!q || c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
                && (pre === 'any' || (pre === 'none' ? c.prerequisiteDescription === null : c.prerequisiteDescription !== null)));
            return route.fulfill(ok({ content: rows.slice(page * size, page * size + size).map(summary), page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size) }));
        }
        const detail = /^\/courses\/([^/]+)$/.exec(p);
        if (detail && request.method() === 'GET') {
            if (!uuid.test(detail[1])) return route.fulfill(problem(400, 'The request is invalid.', url.pathname));
            const course = courses.find((c) => c.id === detail[1]);
            if (!course) return route.fulfill(problem(404, 'Course not found.', url.pathname));
            return route.fulfill(ok({ ...course, syllabus: [
                { id: '00000000-0000-4000-8002-000000000001', title: 'Getting Started', position: 1, lessons: [{ id: '00000000-0000-4000-8003-000000000001', title: 'What a Program Is', position: 1 }, { id: '00000000-0000-4000-8003-000000000002', title: 'Variables and Values', position: 2 }] },
                { id: '00000000-0000-4000-8002-000000000002', title: 'Making Decisions', position: 2, lessons: [{ id: '00000000-0000-4000-8003-000000000003', title: 'If Statements', position: 1 }] }] }));
        }
        const membership = /^\/courses\/([^/]+)\/membership$/.exec(p);
        if (membership) {
            const id = membership[1], method = request.method();
            if (method === 'PUT') state.memberships.set(id, 'active');
            if (method === 'DELETE') state.memberships.set(id, 'left');
            return route.fulfill(ok({ courseId: id, status: state.memberships.get(id) || 'none' }));
        }
        if (p === '/me/courses') {
            const filter = url.searchParams.get('status') || 'joined';
            const rows = courses.filter((c) => state.memberships.has(c.id)).map((c) => ({ ...summary(c), status: state.memberships.get(c.id) }))
                .filter((c) => filter === 'all' || (filter === 'joined' ? c.status !== 'left' : c.status === filter));
            return route.fulfill(ok({ content: rows, page: 0, size: 20, totalElements: rows.length, totalPages: rows.length ? 1 : 0 }));
        }
        if (p === '/me/resume') return route.fulfill(ok({ position: null }));
        if (p === '/me/course-progress' || p === '/me/recommendations') {
            const visible = courses.filter(c => state.memberships.get(c.id) === 'active');
            const rows = p === '/me/recommendations'
                ? visible.map(c => ({ courseId: c.id, courseTitle: c.title, recommendation: null, targetLessonTitle: null }))
                : visible.filter(c => !url.searchParams.has('courseId') || url.searchParams.getAll('courseId').includes(c.id))
                    .map(c => ({ courseId: c.id, title: c.title, membershipStatus: 'active', completedLessons: 0, totalLessons: 3, progressPercentage: 0, isComplete: false, nextLessonId: '00000000-0000-4000-8003-000000000001', nextLessonTitle: 'NextLessonTitle'.repeat(12) }));
            const page = Number(url.searchParams.get('page') || 0), size = Number(url.searchParams.get('size') || 20);
            return route.fulfill(ok({ content: rows.slice(page * size, (page + 1) * size), page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size) }));
        }
        return route.fulfill(problem(404, 'Not found.', url.pathname));
    }
    return { state, handle };
}

// ── Colour helpers ───────────────────────────────────────────────────────────
function contrast(a, b) {
    const lum = (rgb) => rgb.map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const [lo, hi] = [lum(a), lum(b)].sort((x, y) => x - y);
    return (hi + 0.05) / (lo + 0.05);
}
/** Text nodes in the page with their colour, effective background and size (visible text only). */
const sampleText = () => {
    const parse = (value) => { const m = value.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 0]; };
    const background = (element) => {
        for (let node = element; node; node = node.parentElement) {
            const style = getComputedStyle(node), [r, g, b, a = 1] = parse(style.backgroundColor);
            if (style.backgroundImage !== 'none' && !style.backgroundImage.startsWith('linear-gradient')) return null;
            if (a >= 0.99) return [r, g, b];
        }
        return [10, 11, 15];
    };
    const rows = [], seen = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode(); text && rows.length < 400; text = walker.nextNode()) {
        const element = text.parentElement, value = text.textContent.trim();
        if (!element || !value || seen.has(element)) continue;
        seen.add(element);
        if (element.closest('.cm-visually-hidden, [aria-hidden="true"], svg, .Mui-disabled, [disabled], .react-flow__attribution')) continue;
        const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
        if (rect.width === 0 || rect.height === 0 || style.visibility === 'hidden' || Number(style.opacity) < 0.5) continue;
        const bg = background(element); if (!bg) continue;
        const [r, g, b, a = 1] = parse(style.color);
        const size = parseFloat(style.fontSize), weight = Number(style.fontWeight) || 400;
        rows.push({ text: value.slice(0, 40), color: [r, g, b].map((c, i) => c * a + bg[i] * (1 - a)), bg, large: size >= 24 || (size >= 18.66 && weight >= 700) });
    }
    return rows;
};

// Read painted pixels, not just computed outline properties: an ancestor can clip a valid outline.
async function focusPaint(page, screenshotPath, native = false) {
    await page.evaluate(() => document.fonts.ready);
    // Local segments paint an inset pseudo-element; outlined links use the shared native outline.
    await page.waitForFunction(native => {
        const n = document.activeElement, ring = getComputedStyle(n, native ? null : '::before');
        return n.matches(':focus-visible') && (native || getComputedStyle(n).outlineStyle === 'none') && ring.outlineStyle === 'solid' &&
            Number.parseFloat(ring.outlineWidth) === 2 && Number.parseFloat(ring.outlineOffset) === 2;
    }, native);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const readFocus = () => page.evaluate(native => {
        const n = document.activeElement, r = n.getBoundingClientRect(), ring = getComputedStyle(n, native ? null : '::before');
        let ground = n.parentElement;
        if (native) {
            while (ground?.parentElement && getComputedStyle(ground).backgroundColor === 'rgba(0, 0, 0, 0)') ground = ground.parentElement;
        }
        return { label: n.textContent, pressed: n.getAttribute('aria-pressed'), keyboard: n.matches(':focus-visible'),
            width: r.width, height: r.height, x: r.x, y: r.y, right: r.right, bottom: r.bottom,
            color: ring.outlineColor, style: ring.outlineStyle, native, ground: getComputedStyle(ground).backgroundColor };
    }, native);
    // Screenshot capture can itself settle a pending font/layout update in WebKit. Discard only
    // captures whose geometry/style changed during capture; missing paint never causes a retry.
    let focus, png, settled = false, settlementAttempts = 0;
    for (; settlementAttempts < 4; settlementAttempts++) {
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const before = await readFocus();
        png = (await page.screenshot({ path: screenshotPath, animations: 'disabled' })).toString('base64');
        focus = await readFocus();
        if (JSON.stringify(before) === JSON.stringify(focus)) { settled = true; break; }
    }
    assert(settled, 'focus geometry/style must settle across screenshot capture');
    assert(focus.keyboard && focus.style === 'solid', 'a real keyboard focus indicator is active');
    assert(focus.width >= 44 && focus.height >= 44, 'focus painting preserves the interactive target');
    const painted = await page.evaluate(async ({ png, focus }) => {
        const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
        const canvas = document.createElement('canvas'); canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
        const scaleX = img.naturalWidth / innerWidth, scaleY = img.naturalHeight / innerHeight;
        const swatch = document.createElement('canvas'); swatch.width = swatch.height = 1;
        const color = swatch.getContext('2d');
        // System Highlight can be translucent. Outlined links have a transparent nav:
        // sample the actual adjacent canvas ground before compositing its native outline.
        const adjacent = focus.native ? ctx.getImageData(Math.floor((focus.x - 6) * scaleX), Math.floor((focus.y + focus.height / 2) * scaleY), 1, 1).data : null;
        color.fillStyle = adjacent ? `rgb(${adjacent[0]}, ${adjacent[1]}, ${adjacent[2]})` : focus.ground;
        color.fillRect(0, 0, 1, 1);
        const ground = [...color.getImageData(0, 0, 1, 1).data].slice(0, 3);
        color.fillStyle = focus.color; color.fillRect(0, 0, 1, 1);
        const rgb = [...color.getImageData(0, 0, 1, 1).data].slice(0, 3);
        if (rgb.every((channel, index) => Math.abs(channel - ground[index]) <= 24)) throw new Error('Focus sampling cannot distinguish the ring from the track.');
        const cx = (focus.x + focus.right) / 2, cy = (focus.y + focus.bottom) / 2;
        const bands = { top: focus.native ? [cx - 1, focus.y - 4, cx + 1, focus.y - 1] : [cx - 1, focus.y, cx + 1, focus.y + 3],
            bottom: focus.native ? [cx - 1, focus.bottom + 1, cx + 1, focus.bottom + 4] : [cx - 1, focus.bottom - 3, cx + 1, focus.bottom - 1],
            left: [focus.x - 4, cy - 1, focus.x - 1, cy + 1], right: [focus.right + 1, cy - 1, focus.right + 3, cy + 1] };
        return Object.fromEntries(Object.entries(bands).map(([edge, [left, top, right, bottom]]) => {
            let found = false;
            for (let y = Math.floor(top * scaleY); y <= Math.ceil(bottom * scaleY); y++) for (let x = Math.floor(left * scaleX); x <= Math.ceil(right * scaleX); x++) {
                const pixel = ctx.getImageData(x, y, 1, 1).data;
                if (rgb.every((channel, index) => Math.abs(channel - pixel[index]) <= 24)) found = true;
            }
            return [edge, found];
        }));
    }, { png, focus });
    assert(Object.values(painted).every(Boolean), `${focus.label} has painted focus on all four edges: ${JSON.stringify({ focus, painted })}`);
    return { ...focus, painted, settlementAttempts: settlementAttempts + 1 };
}

async function main() {
    const playwright = loadPlaywright();
    fs.mkdirSync(out, { recursive: true });
    let preview, dist, baseUrl = externalUrl, report = null, failed = 0;
    // Startup is inside the try as well: a build or preview failure still stops the preview process
    // and removes the temporary build directory.
    try {
        if (!baseUrl) {
            dist = fs.mkdtempSync(path.join(os.tmpdir(), 'codemastery-browser-dist-'));
            execFileSync('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], { cwd: frontendRoot, env: { ...process.env, VITE_API_BASE_URL: '/api' }, stdio: 'inherit' });
            const token = randomBytes(16).toString('hex');
            markBuild(dist, token);
            // The port is chosen right before vite preview binds it; probing does not reserve it, so readiness also
            // requires the build marker and a collision fails instead of testing another server.
            const port = await freePort();
            preview = spawn('npx', ['vite', 'preview', '--outDir', dist, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: frontendRoot, stdio: ['ignore', 'ignore', 'pipe'] });
            baseUrl = `http://127.0.0.1:${port}/`;
            await waitForUrl(baseUrl, 60000, preview, token);
        }
        report = { revision: (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: frontendRoot, encoding: 'utf8' }).trim(); } catch { return null; } })(),
            dirty: (() => { try { return execFileSync('git', ['status', '--porcelain'], { cwd: frontendRoot, encoding: 'utf8' }).trim().length > 0; } catch { return null; } })(),
            baseUrl, api: 'Controlled page.route responses only; no backend', engines: [] };
        for (const engine of engines) {
            const fixtureUrl = flag('fixture-url');
            if (args.includes('--fe32') && !fixtureUrl) throw new Error('--fe32 requires --fixture-url serving createFE32Fixture output; never activate production routes.');
            const result = args.includes('--pr344') ? await require('./refinements.browser.cjs')({ playwright, engine, baseUrl, out, createExploratoryApi, waitForAcknowledgement, caseFilter: flag('case') }) : args.includes('--navigation') ? await runNavigationEngine(playwright, engine, baseUrl) : args.includes('--completion') ? await runCompletionEngine(playwright, engine, baseUrl) : args.includes('--exploratory') ? await runExploratoryEngine(playwright, engine, baseUrl) : args.includes('--refinement') ? await runRefinementEngine(playwright, engine, baseUrl) : args.includes('--layout') ? await runLayoutEngine(playwright, engine, baseUrl) : args.includes('--fe20') ? await require('../../features/admin/user-management/pages/UserManagementPage.browser.cjs')({ playwright, engine, baseUrl, out, caseFilter: flag('case') }) : args.includes('--fe23') ? await require('../../features/admin/reporting-dashboard/pages/ReportingDashboardPage.browser.cjs')({ playwright, engine, baseUrl, out }) : args.includes('--fe33') ? await require('../../features/learning/pages/LearnerHomePage.browser.cjs')({ playwright, engine, baseUrl, out, caseFilter: flag('case') }) : args.includes('--fe22-targeted') ? await runFE22TargetedEngine(playwright, engine, baseUrl) : args.includes('--fe21') ? await require('../../features/admin/course-management/pages/AdminCoursesPage.browser.cjs')({ playwright, engine, baseUrl, out, caseFilter: flag('case'), focusPaint }) : args.includes('--fe17') ? await runFE17Engine(playwright, engine, baseUrl) : args.includes('--fe28-remediation') ? await runFE28RemediationEngine(playwright, engine, baseUrl) : args.includes('--fe28') ? await runFE28Engine(playwright, engine, baseUrl) : args.includes('--fe32') ? await runFE32Engine(playwright, engine, baseUrl, fixtureUrl) : await runEngine(playwright, engine, baseUrl);
            if (!result.launchError && result.passed.length + result.failed.length === 0) {
                result.failed.push({ name: 'case selection', error: flag('case') ? `No scenarios matched --case ${JSON.stringify(flag('case'))}.` : 'No browser scenarios were executed.' });
            }
            // Error collection is a runner-wide gate even when --case excludes its named error check.
            if (result.pageErrors?.length) result.failed.push({ name: 'uncaught page errors', error: JSON.stringify(result.pageErrors) });
            report.engines.push(result); failed += result.failed.length;
        }
    } finally {
        if (preview && preview.exitCode === null && preview.signalCode === null) {
            preview.kill('SIGTERM');
            await new Promise((gone) => { preview.once('exit', gone); setTimeout(gone, 5000); });
        }
        if (dist) fs.rmSync(dist, { recursive: true, force: true });
        if (report) fs.writeFileSync(path.join(out, 'browser-report.json'), JSON.stringify(report, null, 2));
    }
    for (const result of report.engines) console.log(`${result.engine} ${result.version ?? ''}: ${result.passed.length} passed, ${result.failed.length} failed, ${result.notExercised?.length ?? 0} scenario(s) not exercised${result.launchError ? ` (launch: ${result.launchError})` : ''}`);
    console.log(`Evidence: ${out}`);
    if (failed > 0 || report.engines.some((r) => r.launchError)) process.exitCode = 1;
}

// ── FE34 colour schemes (DESIGN-2026-11-19-r12 › Themes) ─────────────────────
const CANVAS = { light: 'rgb(246, 246, 247)', dark: 'rgb(21, 23, 28)' };
const FRAME = 'rgb(10, 11, 15)';
/**
 * Rendered Light/Dark/System checks: first paint before the bundle, live operating-system changes,
 * other tabs, one Theme control per shell at the r12 widths, keyboard use, preview isolation and the
 * special modes (print, increased contrast, forced colours). Screenshots of each shell in both schemes
 * are written next to the report.
 */
async function themeChecks({ engine, check, notExercised, newPage, ready, overflow, url, dir }) {
    const scheme = (page) => page.evaluate(() => document.documentElement.dataset.colorScheme);
    const mainBg = (page) => page.evaluate(() => getComputedStyle(document.querySelector('main')).backgroundColor);
    const themeButton = (page) => page.locator('button[aria-label^="Theme:"]:visible');
    const waitScheme = (page, value) => page.waitForFunction((v) => document.documentElement.dataset.colorScheme === v, value, { timeout: 5000 });
    async function choose(page, label) {
        await themeButton(page).first().click();
        await page.getByRole('menuitemradio', { name: new RegExp(`^${label}`) }).click();
        await page.keyboard.press('Escape');
    }

    // First paint: the stored preference and the OS setting resolve before the application bundle runs.
    await check('first paint: the stored preference (System by default, invalid → System) and the OS setting set data-color-scheme and color-scheme before the bundle, on the frame colour, and the scheme never flips', async () => {
        const failures = [], rows = [['light', 'dark', 'light'], ['dark', 'light', 'dark'], ['system', 'dark', 'dark'], ['system', 'light', 'light'], [null, 'dark', 'dark'], ['sepia', 'dark', 'dark'], [null, 'no-preference', 'light']];
        for (const [stored, os, expected] of rows) {
            const { context, page } = await newPage({ colorScheme: os });
            await context.addInitScript(() => {
                // The root element may not exist yet when init scripts run, so observe the document.
                window.__fe34Schemes = [];
                new MutationObserver((records) => { for (const record of records) if (record.target === document.documentElement) window.__fe34Schemes.push(document.documentElement.getAttribute('data-color-scheme')); })
                    .observe(document, { attributes: true, subtree: true, attributeFilter: ['data-color-scheme'] });
            });
            await page.goto(url('/courses')); await ready(page);
            // Playwright's WebKit does not emulate "no preference": it reports the host appearance instead (verified on
            // WebKit 26.6 with a macOS host in Dark), so on such a host this row cannot be exercised there. That known
            // limitation is recorded as not exercised, never as a pass. Any other engine reporting dark here is an
            // unexpected emulation failure (of the browser, not of the application) and fails the check.
            if (os === 'no-preference' && await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)) {
                const row = `${stored ?? 'missing'}+os:${os}`;
                if (engine === 'webkit') notExercised(`first paint row ${row}`, 'browser emulation limitation: WebKit reports the host appearance (prefers-color-scheme: dark) instead of "no-preference"');
                else failures.push(`${row}: emulation failure, not an application result: ${engine} reported prefers-color-scheme: dark under "no-preference"`);
                await context.close(); continue;
            }
            await page.evaluate((value) => { if (value === null) localStorage.removeItem('codemastery.theme'); else localStorage.setItem('codemastery.theme', value); }, stored);
            let release; const gate = new Promise((done) => { release = done; });
            await page.route(/\/assets\/index-[^/]+\.js$/, async (route) => { await gate; await route.continue(); });
            await page.evaluate(() => { window.__fe34Previous = true; });
            const navigation = page.goto(url('/courses'));
            // Wait for the new document (not the one being replaced) to reach the first-paint state.
            await page.waitForFunction(() => !window.__fe34Previous && document.documentElement.hasAttribute('data-color-scheme'));
            const before = await page.evaluate(() => ({ scheme: document.documentElement.dataset.colorScheme, colorScheme: getComputedStyle(document.documentElement).colorScheme,
                root: getComputedStyle(document.documentElement).backgroundColor, app: document.getElementById('root')?.childElementCount ?? 0 }));
            release(); await navigation; await ready(page);
            const after = await page.evaluate(() => ({ scheme: document.documentElement.dataset.colorScheme, flips: window.__fe34Schemes }));
            const canvas = await mainBg(page);
            const label = `${stored ?? 'missing'}+os:${os}`;
            if (before.app !== 0) failures.push(`${label}: bundle ran before the check`);
            if (before.scheme !== expected || before.colorScheme !== expected) failures.push(`${label}: before bundle ${JSON.stringify(before)}`);
            if (before.root !== FRAME) failures.push(`${label}: root ${before.root}`);
            if (after.scheme !== expected || after.flips.join() !== expected) failures.push(`${label}: after ${JSON.stringify(after)}`);
            if (canvas !== CANVAS[expected]) failures.push(`${label}: canvas ${canvas}`);
            if (stored === 'sepia' && await page.evaluate(() => localStorage.getItem('codemastery.theme')) !== 'sepia') failures.push('invalid value was rewritten without a choice');
            await context.close();
        }

        assert.deepEqual(failures, []);
    });

    // Live operating-system changes, Light/Dark ignoring them, announcements and keyboard use.
    {
        await check('System follows a live operating-system change without reload; Light and Dark ignore it', async () => {
            const { context, page } = await newPage({ colorScheme: 'light' });
            await page.goto(url('/courses')); await ready(page);

            assert.equal(await scheme(page), 'light');
            assert.equal(await themeButton(page).getAttribute('aria-label'), 'Theme: System (currently Light)');
            const marker = await page.evaluate(() => { window.__fe34Document = Math.random(); return window.__fe34Document; });
            await page.emulateMedia({ colorScheme: 'dark' }); await waitScheme(page, 'dark');
            assert.equal(await themeButton(page).getAttribute('aria-label'), 'Theme: System (currently Dark)');
            assert.equal(await mainBg(page), CANVAS.dark);
            await choose(page, 'Light'); assert.equal(await scheme(page), 'light');
            await page.emulateMedia({ colorScheme: 'light' }); await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(100);
            assert.equal(await scheme(page), 'light');
            assert.equal(await page.evaluate(() => localStorage.getItem('codemastery.theme')), 'light');
            assert.equal(await page.evaluate(() => window.__fe34Document), marker, 'the document was reloaded');

            await context.close();
        });
        await check('the Theme button and menu work by keyboard: Enter opens on the chosen item, arrows move, Enter selects and stays open, Escape returns focus; one polite status message', async () => {
            const { context, page } = await newPage({ colorScheme: 'light' });
            await context.addInitScript(value => localStorage.setItem('codemastery.theme', value), 'light');
            await page.goto(url('/courses')); await ready(page);

            const button = themeButton(page).first();
            await button.focus(); await page.keyboard.press('Enter');
            const menu = page.getByRole('menu', { name: 'Theme' }); await menu.waitFor();
            assert.equal(await button.getAttribute('aria-expanded'), 'true');
            assert.deepEqual(await page.evaluate(() => [document.activeElement?.getAttribute('role'), document.activeElement?.getAttribute('aria-checked'), document.activeElement?.textContent]), ['menuitemradio', 'true', 'Light']);
            await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
            assert.equal(await scheme(page), 'dark'); assert(await menu.isVisible(), 'menu stays open');
            assert.deepEqual(await page.evaluate(() => [document.activeElement?.getAttribute('aria-checked'), document.activeElement?.textContent]), ['true', 'Dark']);
            const raised = await menu.evaluate((node) => { const paper = node.closest('.MuiPaper-root'); const s = getComputedStyle(paper); return [s.backgroundColor, s.boxShadow.includes('inset')]; });
            assert.deepEqual(raised, ['rgb(44, 48, 56)', true]); // bg.raised (graphite-700) with the dark hairline outline
            assert.equal(await page.locator('[role="status"]', { hasText: 'Theme set to' }).allTextContents().then((texts) => texts.join('|')), 'Theme set to Dark.');
            await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' });
            assert.equal(await button.evaluate((node) => node === document.activeElement), true);
            const ring = await button.evaluate((node) => { const s = getComputedStyle(node); return [s.outlineStyle, parseFloat(s.outlineWidth)]; });
            assert(ring[0] !== 'none' && ring[1] >= 2, `focus ring ${ring}`);

            await context.close();
        });
        await check('Tab and Shift+Tab from the open Theme menu close it and continue the tab sequence from the Theme button, not from the document start', async () => {
            const { context, page } = await newPage({ colorScheme: 'light' });
            await context.addInitScript(value => localStorage.setItem('codemastery.theme', value), 'dark');
            await page.goto(url('/courses')); await ready(page);

            const button = themeButton(page).first();
            // The neighbours of the Theme button in the real tab sequence (it is the first top-bar utility).
            const neighbours = await button.evaluate((node) => {
                const order = [...document.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
                    .filter((element) => element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
                const at = order.indexOf(node), name = (element) => element?.getAttribute('aria-label') ?? element?.textContent?.trim() ?? null;
                return [name(order[at - 1]), name(order[at + 1])];
            });
            const focusedName = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim() ?? null);
            for (const [keys, expected] of [['Tab', neighbours[1]], ['Shift+Tab', neighbours[0]]]) {
                await button.focus(); await page.keyboard.press('Enter');
                const menu = page.getByRole('menu', { name: 'Theme' }); await menu.waitFor();
                await page.keyboard.press(keys); await menu.waitFor({ state: 'hidden' });
                assert.equal(await button.getAttribute('aria-expanded'), 'false');
                assert.equal(await focusedName(), expected, `${keys} from the menu`);
            }

            await context.close();
        });
        await check('the "Theme" tooltip never covers the open Theme menu (hover or keyboard focus first), and the menu is not inside a tooltip role', async () => {
            const { context, page } = await newPage({ colorScheme: 'light' });
            await context.addInitScript(value => localStorage.setItem('codemastery.theme', value), 'dark');
            await page.goto(url('/courses')); await ready(page);

            const button = themeButton(page).first();
            const visibleTips = () => page.evaluate(() => [...document.querySelectorAll('.MuiTooltip-popper')]
                .filter((node) => node.textContent === 'Theme' && node.getClientRects().length && Number(getComputedStyle(node.firstElementChild ?? node).opacity) > 0).length);
            for (const open of [async () => { await button.hover(); await page.waitForTimeout(600); await button.click(); },
                async () => { await page.mouse.move(1, 1); await button.focus(); await page.waitForTimeout(600); await page.keyboard.press('Enter'); }]) {
                await open();
                const menu = page.getByRole('menu', { name: 'Theme' }); await menu.waitFor(); await page.waitForTimeout(400);
                assert.equal(await visibleTips(), 0, 'tooltip shown over the open menu');
                assert.equal(await menu.evaluate((node) => !!node.closest('[role="tooltip"]')), false);
                await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' });
            }

            await context.close();
        });
        await check('a choice in one tab applies in another open tab through the storage event', async () => {
            const { context, page } = await newPage({ colorScheme: 'light' });
            // New tabs first open an opaque about:blank document; preserve storage errors on real origins.
            await context.addInitScript(value => {
                if (location.protocol === 'http:' || location.protocol === 'https:') localStorage.setItem('codemastery.theme', value);
            }, 'dark');
            await page.goto(url('/courses')); await ready(page);
            await page.emulateMedia({ colorScheme: 'dark' });

            const other = await context.newPage(); await other.goto(url('/login')); await ready(other);
            assert.equal(await scheme(other), 'dark');
            await choose(page, 'Light'); await waitScheme(other, 'light');
            assert.equal(await other.locator('button[aria-label^="Theme:"]').getAttribute('aria-label'), 'Theme: Light');
            // System resolves per tab: this tab's emulated OS is dark, the other tab's is light.
            await choose(page, 'System'); assert.equal(await scheme(page), 'dark');
            await other.waitForFunction(() => document.querySelector('button[aria-label^="Theme:"]')?.getAttribute('aria-label') === 'Theme: System (currently Light)', null, { timeout: 5000 });
            assert.equal(await scheme(other), 'light');
            await other.close();

            await context.close();
        });
    }

    // r13 (D13-1 – D13-5): icon colours, menu item states, header order and the Theme tooltip lifecycle.
    {
        const TRANSPARENT = 'rgba(0, 0, 0, 0)', ITEM_HOVER = { light: 'rgb(238, 238, 240)', dark: 'rgb(54, 58, 67)' };
        await check('Theme menu: transparent selection, neutral hover and keyboard focus stay distinguishable in both schemes (D25-3/D27-1)', async () => {
            for (const [preference, os, rendered] of [['system', 'light', 'light'], ['system', 'dark', 'dark'], ['light', 'dark', 'light'], ['dark', 'light', 'dark']]) {
                const { context, page } = await newPage({ colorScheme: os });
                await context.addInitScript((value) => { try { localStorage.setItem('codemastery.theme', value); } catch { /* blocked */ } }, preference);
                await page.goto(url('/courses')); await ready(page);
                const where = `${preference}/${rendered}`;
                await themeButton(page).first().click();
                const items = page.getByRole('menuitemradio'); await items.first().waitFor();
                const selected = ['system', 'light', 'dark'].indexOf(preference);
                const state = (index) => items.nth(index).evaluate((node) => { const s = getComputedStyle(node); return { bg: s.backgroundColor, ring: s.boxShadow.includes('inset'), outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2, weight: s.fontWeight, checked: node.getAttribute('aria-checked') }; });
                const settled = async (index, bg, outline = false) => page.waitForFunction(({ node, bg, outline }) => {
                    const css = getComputedStyle(node);
                    return css.backgroundColor === bg && (!outline || css.outlineStyle !== 'none' && Number.parseFloat(css.outlineWidth) >= 2);
                }, { node: await items.nth(index).elementHandle(), bg, outline });
                await page.mouse.move(1, 1); await settled(selected, TRANSPARENT);
                const rest = await state(selected);
                const marks = await items.evaluateAll(nodes => nodes.map(node => {
                    const glyphs = [...node.querySelectorAll(':scope > svg')], glyph = glyphs[0];
                    if (!glyph) return { count: 0 };
                    const path = glyph.querySelector('path'), rect = glyph.getBoundingClientRect(), ink = path?.getBoundingClientRect(),
                        label = node.querySelector(':scope > span').getBoundingClientRect(), css = getComputedStyle(glyph), paint = path && getComputedStyle(path);
                    return { count: glyphs.length, path: path?.getAttribute('d'),
                        visible: rect.width > 0 && rect.height > 0 && css.visibility === 'visible' && Number(css.opacity) > 0
                            && ink?.width > 0 && ink?.height > 0 && paint.visibility === 'visible' && Number(paint.opacity) > 0
                            && paint.stroke !== 'none' && Number(paint.strokeOpacity) > 0 && Number.parseFloat(paint.strokeWidth) > 0,
                        trailing: rect.left >= label.right - 1, color: css.color, labelColor: getComputedStyle(node).color };
                }));
                for (let index = 0; index < 3; index++) {
                    const mark = marks[index];
                    assert.equal(mark.count, index === selected ? 1 : 0, `${where} item ${index}: only the selected item has a trailing check`);
                    if (index === selected) {
                        assert.equal(mark.path, 'm5 12.5 4.5 4.5L19 7.5', `${where} the trailing glyph is the check`);
                        assert(mark.visible && mark.trailing, `${where} selected check is visible after the label`);
                        assert.equal(mark.color, mark.labelColor, `${where} selected check inherits the label foreground`);
                    }
                }
                assert.deepEqual([rest.bg, rest.ring, rest.weight, rest.checked], [TRANSPARENT, false, '600', 'true'], `${where} selected at rest`);
                for (let index = 0; index < 3; index++) {
                    await items.nth(index).hover(); await settled(index, ITEM_HOVER[rendered]);
                    if (index !== selected) await settled(selected, TRANSPARENT);
                    const hovered = await state(index), still = await state(selected);
                    if (index === selected) {
                        assert.equal(hovered.bg, ITEM_HOVER[rendered], `${where} selected + hover uses the neutral fill`);
                        assert.equal(hovered.ring, false, `${where} selected + hover has no inset ring`);
                        assert.deepEqual([hovered.weight, hovered.checked], ['600', 'true'], `${where} hover preserves selection`);
                    } else {
                        assert.equal(hovered.bg, ITEM_HOVER[rendered], `${where} hover of item ${index}`);
                        assert.notEqual(hovered.bg, still.bg, `${where} hovered item ${index} looks like the selected one`);
                        assert.equal(still.bg, TRANSPARENT, `${where} selected item while ${index} is hovered`);
                        assert.equal(hovered.checked, 'false');
                    }
                }
                await page.mouse.move(1, 1);
                // Keyboard focus: a 2 px ring on the focused item, whether it is selected or not.
                await page.keyboard.press('ArrowDown');
                const focusedIndex = (selected + 1) % 3;
                await settled(focusedIndex, ITEM_HOVER[rendered], true);
                const focused = await state(focusedIndex);
                assert.equal(focused.outline, true, `${where} keyboard focus ring`);
                assert.equal(focused.bg, ITEM_HOVER[rendered], `${where} keyboard focus fill`);
                await page.keyboard.press('ArrowUp'); await settled(selected, ITEM_HOVER[rendered], true);
                assert.equal((await state(selected)).outline, true, `${where} keyboard focus ring on the selected item`);
                assert.equal((await state(selected)).bg, ITEM_HOVER[rendered], `${where} selected keyboard focus fill`);
                await page.keyboard.press('Escape');
                assert.equal(await themeButton(page).first().evaluate(node => node === document.activeElement), true, `${where} Escape restores trigger focus`);
                await context.close();
            }
        });
        await check('the drawer Theme control keeps the selected segment distinct from a hovered one (D13-4)', async () => {
            for (const stored of ['light', 'dark']) {
                const { context, page } = await newPage({ viewport: { width: 390, height: 844 } });
                await context.addInitScript((value) => { try { localStorage.setItem('codemastery.theme', value); } catch { /* blocked */ } }, stored);
                await page.goto(url('/courses')); await ready(page);
                await page.getByRole('button', { name: 'Toggle navigation' }).click();
                const group = page.getByRole('radiogroup', { name: 'Theme' }); await group.waitFor();
                const pill = (name) => group.getByRole('radio', { name }).evaluate((node) => [getComputedStyle(node, '::before').backgroundColor, getComputedStyle(node).color]);
                const selectedName = stored === 'light' ? 'Light' : 'Dark', otherName = 'System';
                await group.getByRole('radio', { name: otherName }).hover(); await page.waitForTimeout(250);
                const [selectedPill, hoveredPill] = [await pill(selectedName), await pill(otherName)];
                assert.notEqual(selectedPill[0], hoveredPill[0], `${stored}: hovered segment looks selected`);
                assert.deepEqual(selectedPill, ['rgb(255, 255, 255)', 'rgb(10, 11, 15)']);
                await context.close();
            }
        });
        await check('G-02: drawer Theme labels and glyphs stay inside their segments at 100%, 120% and 200% text size, including 320 px, with keyboard selection intact', async () => {
            for (const os of ['light', 'dark']) for (const width of [320, 640]) for (const textSize of [100, 120, 200]) {
                for (const screen of ['learner-home', 'teaching', 'admin-overview']) {
                    const { context, page } = await newPage({ colorScheme: os, viewport: { width, height: 844 } });
                    const where = `${screen}/${os}/${width}/${textSize}%`;
                    try {
                        await page.goto(url(`/preview?screen=${screen}`)); await ready(page);
                        await page.addStyleTag({ content: `html { font-size: ${textSize}% !important; }` });
                        await page.evaluate(() => document.fonts.ready);
                        await page.getByRole('button', { name: 'Toggle navigation' }).click();
                        const group = page.getByRole('radiogroup', { name: 'Theme', exact: true }); await group.waitFor();
                        await page.waitForTimeout(400); // Measure the settled drawer, never its Slide transition.
                        const inspect = async (selected) => {
                            const rows = await group.getByRole('radio').evaluateAll((nodes) => nodes.map((node) => {
                                const rect = node.getBoundingClientRect(), pill = getComputedStyle(node, '::before');
                                const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), content = [node.querySelector('svg').getBoundingClientRect()];
                                for (let text = walker.nextNode(); text; text = walker.nextNode()) if (text.textContent.trim() && !text.parentElement.closest('svg, style')) {
                                    const range = document.createRange(); range.selectNodeContents(text); content.push(range.getBoundingClientRect());
                                }
                                return { label: node.textContent, checked: node.getAttribute('aria-checked'), width: rect.width, height: rect.height,
                                    contained: content.every((part) => part.width > 0 && part.height > 0 && part.left >= rect.left + parseFloat(pill.left) - 1
                                        && part.right <= rect.right - parseFloat(pill.right) + 1 && part.top >= rect.top + parseFloat(pill.top) - 1
                                        && part.bottom <= rect.bottom - parseFloat(pill.bottom) + 1),
                                    fill: pill.backgroundColor, color: getComputedStyle(node).color, glyphColor: getComputedStyle(node.querySelector('svg')).color,
                                    fontRatio: parseFloat(getComputedStyle(node).fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize) };
                            }));
                            assert.equal(rows.length, 3, where);
                            assert.deepEqual(rows.filter((row) => row.checked === 'true').map((row) => row.label), [selected], where);
                            for (const row of rows) {
                                assert(row.width >= 44 && row.height >= 44, `${where}/${row.label}: target ${row.width} × ${row.height}`);
                                assert(row.contained, `${where}/${row.label}: label or glyph escapes its pill`);
                                assert(row.fontRatio >= .8125 - .001, `${where}/${row.label}: text enlargement was suppressed`);
                                assert.equal(row.glyphColor, row.color, `${where}/${row.label}: glyph follows its label`);
                            }
                            const active = rows.find((row) => row.checked === 'true');
                            assert.deepEqual([active.fill, active.color], ['rgb(255, 255, 255)', 'rgb(10, 11, 15)'], where);
                            if (textSize === 100) assert.equal(Math.round((await group.boundingBox()).height), 44, `${where}: normal track height`);
                        };
                        await inspect('System');
                        await group.getByRole('radio', { name: 'System', exact: true }).focus();
                        for (const [key, label] of [['ArrowRight', 'Light'], ['ArrowRight', 'Dark'], ['Home', 'System']]) {
                            await page.keyboard.press(key); await page.waitForTimeout(150);
                            await inspect(label);
                            const selected = group.getByRole('radio', { name: label, exact: true });
                            assert(await selected.evaluate((node) => node === document.activeElement), `${where}: keyboard focus on ${label}`);
                            assert(await selected.evaluate((node) => getComputedStyle(node).outlineStyle !== 'none' && parseFloat(getComputedStyle(node).outlineWidth) >= 2), `${where}: visible focus`);
                            assert.equal(await group.isVisible(), true, `${where}: drawer stays open`);
                            assert.equal(await scheme(page), label === 'System' ? os : label.toLowerCase(), where);
                        }
                        if (width === 320 && screen === 'learner-home') await page.screenshot({ path: path.join(dir, `g02-drawer-${os}-${textSize}.png`) });
                        await page.keyboard.press('Escape');
                        assert(await page.getByRole('button', { name: 'Toggle navigation' }).evaluate((node) => node === document.activeElement), `${where}: drawer restores focus`);
                    } finally { await context.close(); }
                }
            }
        });
        await check('StatusPill glyphs take their label colour; Needs-attention headers share primary content foreground (D13-1/D26-1)', async () => {
            for (const stored of ['light', 'dark']) {
                const { context, page } = await newPage();
                await context.addInitScript((value) => { try { localStorage.setItem('codemastery.theme', value); } catch { /* blocked */ } }, stored);
                for (const screen of ['teaching', 'admin-courses', 'course', 'overview']) {
                    await page.goto(url(`/preview?screen=${screen}`)); await ready(page);
                    const pills = await page.evaluate(() => [...document.querySelectorAll('span[data-tone]')].filter((node) => node.querySelector('svg'))
                        .map((node) => [node.textContent, getComputedStyle(node).color, getComputedStyle(node.querySelector('svg')).color, getComputedStyle(node.querySelector(':scope > span')).color]));
                    assert(pills.length > 0, `${screen}: no pills`);
                    for (const [text, pillColor, glyph, label] of pills) assert(glyph === label && label === pillColor, `${stored}/${screen} ${text}: glyph ${glyph}, label ${label}`);
                    if (screen === 'teaching') {
                        const published = pills.find(([text]) => text === 'Published');
                        assert(published, 'Published pill');
                        const attention = await page.locator('aside[aria-label="Needs attention"] [data-guidance-header]').evaluateAll(nodes => {
                            const probe = document.createElement('span'); probe.style.color = 'var(--mui-palette-roles-text-primary)'; document.body.append(probe);
                            const expected = getComputedStyle(probe).color; probe.remove();
                            return nodes.map(node => [getComputedStyle(node.querySelector(':scope > svg')).color,
                                getComputedStyle(node.querySelector(':scope > span')).color, expected]);
                        });
                        assert.equal(attention.length, 3);
                        for (const [glyph, text, expected] of attention) assert.deepEqual([glyph, text], [expected, expected], `${stored}: attention header foreground ownership`);
                    }
                }
                await context.close();
            }
        });
        await check('header order: landing Theme → Sign in → Create account (D21-4); workspace Theme → utilities → account menu (D15-1)', async () => {
            const { context, page } = await newPage();
            await page.goto(url('/')); await ready(page);
            const landing = await page.locator('header :is(a, button):visible').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')?.startsWith('Theme:') ? 'Theme' : node.textContent.trim()));
            assert.deepEqual(landing, ['Theme', 'Sign in', 'Create account']);
            await page.goto(url('/preview?screen=learner-home')); await ready(page);
            const right = await page.locator('header :is(button, a[aria-label]):visible').evaluateAll((nodes) => nodes.map((node) => (node.getAttribute('aria-label') ?? node.textContent).replace(/^(Theme|Account menu|Notifications).*/, '$1')));
            assert.deepEqual(right.slice(-3), ['Theme', 'Notifications', 'Account menu']);
            await context.close();
        });
        for (const reducedMotion of ['no-preference', 'reduce']) await check(`the Theme tooltip closes with the menu and never stays behind after dismissal, by pointer and keyboard (${reducedMotion} motion) (D13-5)`, async () => {
            const { context, page } = await newPage({ reducedMotion });
            await page.goto(url('/preview?screen=learner-home')); await ready(page);
            const button = themeButton(page).first(), menu = page.getByRole('menu', { name: 'Theme' });
            const tips = () => page.evaluate(() => [...document.querySelectorAll('.MuiTooltip-popper')].filter((node) => node.textContent === 'Theme' && node.getClientRects().length && Number(getComputedStyle(node.firstElementChild ?? node).opacity) > 0.5).length);
            // Any trace of the tooltip (a fading one too) while the menu is open would overlap the menu.
            const traces = () => page.evaluate(() => [...document.querySelectorAll('.MuiTooltip-popper')].filter((node) => node.textContent === 'Theme' && node.getClientRects().length && Number(getComputedStyle(node.firstElementChild ?? node).opacity) > 0.05).length);
            const settle = () => page.waitForTimeout(700);
            const box = await button.boundingBox(), away = async () => { await page.mouse.move(box.x - 300, box.y + 400); await settle(); };
            for (const label of ['System', 'Light', 'Dark']) {
                await away(); await button.hover(); await settle(); assert.equal(await tips(), 1, `${label}: hover shows the tooltip`);
                await button.click(); await menu.waitFor(); await page.waitForTimeout(50); assert.equal(await traces(), 0, `${label}: the tooltip fades over the open menu`);
                await settle(); assert.equal(await tips(), 0, `${label}: hidden while the menu is open`);
                await page.getByRole('menuitemradio', { name: new RegExp(`^${label}`) }).click();
                await page.mouse.click(box.x - 300, box.y + 400); await menu.waitFor({ state: 'hidden' }); await settle();
                assert.equal(await tips(), 0, `${label}: stranded after an outside click`);
                await away(); assert.equal(await tips(), 0);
                await button.hover(); await settle(); assert.equal(await tips(), 1, `${label}: a new hover shows it again`);
            }
            // Opened and closed without a selection, the pointer staying on the button: no stale reopening.
            await button.click(); await menu.waitFor(); await button.click(); await menu.waitFor({ state: 'hidden' }); await settle();
            assert.equal(await tips(), 0, 'stale hover after closing with the button');
            await away(); await button.hover(); await settle(); assert.equal(await tips(), 1);
            // The pointer leaves while the menu is open; Escape restores focus without a tooltip.
            await button.click(); await menu.waitFor(); await away(); await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' }); await settle();
            assert.equal(await button.evaluate((node) => node === document.activeElement), true);
            assert.equal(await tips(), 0, 'synthetic focus restoration reopened the tooltip');
            // Keyboard: Tab onto the button shows it; Enter opens; arrows and Enter select; Escape returns focus without it.
            await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); await settle();
            assert.equal(await button.evaluate((node) => node === document.activeElement), true); assert.equal(await tips(), 1, 'keyboard focus shows the tooltip');
            await page.keyboard.press('Enter'); await menu.waitFor(); await settle(); assert.equal(await tips(), 0);
            await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' }); await settle();
            assert.equal(await button.evaluate((node) => node === document.activeElement), true); assert.equal(await tips(), 0, 'Escape left a tooltip');
            await page.keyboard.press('Tab'); await settle(); assert.equal(await tips(), 0);
            await page.keyboard.press('Shift+Tab'); await settle(); assert.equal(await tips(), 1, 'returning by keyboard shows it again');
            // AUD-02/F-01 and F-03: the pointer rests on the button through a close by Escape and then moves over the
            // glyph (stale hover: nothing); Tab away and Shift+Tab back without moving it: keyboard focus shows the
            // tooltip at once (no 400 ms hover delay), even though the pointer still rests on the button.
            const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
            await away(); await page.mouse.move(centre.x, centre.y); await settle();
            await button.click(); await menu.waitFor(); await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' });
            for (const [dx, dy] of [[-6, 5], [6, -5], [0, 0]]) await page.mouse.move(centre.x + dx, centre.y + dy, { steps: 3 });
            await settle(); assert.equal(await tips(), 0, 'stale hover after Escape reopened the tooltip');
            await page.keyboard.press('Tab'); await settle(); await page.keyboard.press('Shift+Tab');
            await page.waitForFunction(() => [...document.querySelectorAll('.MuiTooltip-popper')].some((node) => node.textContent === 'Theme' && node.getClientRects().length), null, { timeout: 250 })
                .catch(() => { throw new Error('keyboard refocus under a resting pointer did not show the tooltip within 250 ms (AUD-02/F-01, F-03)'); });
            assert.equal(await button.evaluate((node) => node === document.activeElement), true);
            // Cold keyboard focus (no tooltip shown in the last second) also shows it without the hover delay.
            await page.keyboard.press('Tab'); await away(); await page.waitForTimeout(1000); await page.keyboard.press('Shift+Tab');
            await page.waitForFunction(() => [...document.querySelectorAll('.MuiTooltip-popper')].some((node) => node.textContent === 'Theme' && node.getClientRects().length), null, { timeout: 250 })
                .catch(() => { throw new Error('cold keyboard focus did not show the tooltip within 250 ms (F-03)'); });
            await page.keyboard.press('Tab'); await settle();
            // N-04: Escape within 400 ms of keyboard focus leaves MUI's pending focus timer running. With focus unchanged, a later
            // pointer hover must still take the full 400 ms: MUI's 200 ms hysteresis delay (left set by that timer) would open it at ~200 ms.
            const present = () => page.evaluate(() => [...document.querySelectorAll('.MuiTooltip-popper')].some((node) => node.textContent === 'Theme' && node.getClientRects().length));
            await away(); await page.waitForTimeout(1000); await page.keyboard.press('Shift+Tab');
            await page.waitForTimeout(100); await page.keyboard.press('Escape'); await page.waitForTimeout(2000);
            assert.equal(await tips(), 0, 'N-04: Escape did not dismiss the keyboard-focus tooltip for good');
            assert.equal(await button.evaluate((node) => node === document.activeElement), true);
            await page.mouse.move(centre.x, centre.y, { steps: 2 }); await page.waitForTimeout(300);
            assert.equal(await present(), false, 'N-04: the hover tooltip opened before its 400 ms delay (hysteresis left set by the focus timer)');
            await page.waitForFunction(() => [...document.querySelectorAll('.MuiTooltip-popper')].some((node) => node.textContent === 'Theme' && node.getClientRects().length), null, { timeout: 800 })
                .catch(() => { throw new Error('N-04: the hover tooltip did not open after its 400 ms delay'); });
            await page.keyboard.press('Tab'); await away(); await settle();
            // Repeated cycles, then a route change: nothing stays behind.
            for (let round = 0; round < 4; round++) { await button.click(); await menu.waitFor(); await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' }); }
            await away(); await page.getByRole('link', { name: 'My courses' }).first().click(); await ready(page); await settle();
            assert.equal(await tips(), 0, 'a tooltip survived the route change');
            await context.close();
        });
    }

    // One control per rendered shell at the r12 widths, both schemes, with screenshots.
    await check('exactly one 44 px Theme control per rendered shell (top bar ≥ 900 px, 44 px drawer track below, landing, auth, quiz and diagnostic Focus bar) at 320–1440 px in both schemes, without page overflow', async () => {
        const failures = [];
        const shells = [['workspace', '/courses', true], ['landing', '/', false], ['auth', '/login', false], ['focus-bar', '/preview?screen=quiz-attempt', false], ['preview-learner', '/preview?screen=learner-home', true], ['diagnostic', '/preview?screen=quiz-attempt&item=diagnostic', false]];
        for (const stored of ['light', 'dark']) {
            const { context, page } = await newPage();
            await context.addInitScript((value) => { try { localStorage.setItem('codemastery.theme', value); } catch { /* blocked */ } }, stored);
            for (const width of [320, 360, 768, 1024, 1280, 1440]) {
                await page.setViewportSize({ width, height: 900 });
                for (const [name, route, workspace] of shells) {
                    await page.goto(url(route)); await ready(page); await page.waitForTimeout(100);
                    const where = `${name}@${width}/${stored}`;
                    if (await scheme(page) !== stored) failures.push(`${where}: scheme ${await scheme(page)}`);
                    const visible = await themeButton(page).count();
                    const expected = workspace && width < 900 ? 0 : 1;
                    if (visible !== expected) failures.push(`${where}: ${visible} visible Theme buttons, expected ${expected}`);
                    if (workspace && width < 900) {
                        await page.getByRole('button', { name: 'Toggle navigation' }).click();
                        const groups = page.getByRole('radiogroup', { name: 'Theme' }); await groups.first().waitFor();
                        if (await groups.count() !== 1) failures.push(`${where}: drawer radiogroups ${await groups.count()}`);
                        if (await themeButton(page).count() !== 0) failures.push(`${where}: a Theme button shows with the drawer`);
                        const height = await groups.first().evaluate((node) => node.getBoundingClientRect().height);
                        if (Math.round(height) !== 44) failures.push(`${where}: drawer track ${height}px`);
                        if ([360, 768].includes(width)) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(dir, `fe34-${name}-drawer-${stored}-${width}.png`) }); }
                        await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'hidden' });
                    } else {
                        const box = await themeButton(page).first().boundingBox();
                        if (!box || Math.round(box.width) < 44 || Math.round(box.height) < 44) failures.push(`${where}: hit area ${JSON.stringify(box)}`);
                    }
                    const { scroll, client } = await overflow(page);
                    if (scroll > client) failures.push(`${where}: page overflow ${scroll} > ${client}`);
                    if ([360, 1280].includes(width)) await page.screenshot({ path: path.join(dir, `fe34-${name}-${stored}-${width}.png`) });
                }
            }
            await context.close();
        }

        assert.deepEqual(failures, []);
    });

    // Focus bar below 600 px: exit, Theme, timer and Submit stay; title and counter move to the navigator strip.
    await check('below 600 px the Focus bar keeps exit, Theme, timer and Submit, and the title and counter move into the navigator strip (D10-1)', async () => {
        const { context, page } = await newPage({ viewport: { width: 390, height: 844 } });
        await page.goto(url('/preview?screen=quiz-attempt')); await ready(page);

        const bar = page.locator('header').first();
        assert(await bar.getByRole('button', { name: 'Leave quiz' }).isVisible());
        assert(await bar.getByRole('button', { name: /^Theme: / }).isVisible());
        assert(await bar.getByRole('button', { name: 'Submit quiz' }).isVisible());
        const strip = await bar.evaluate((node) => { const visible = (el) => el && el.getBoundingClientRect().height > 0 && getComputedStyle(el).display !== 'none';
            const texts = [...node.querySelectorAll('p')].filter(visible).map((p) => p.textContent); return texts; });
        assert(strip.some((text) => /^Question \d+ of \d+$/.test(text)), JSON.stringify(strip));
        const timerBefore = await bar.evaluate((node) => node.textContent.match(/\d+:\d{2}/)?.[0]);
        const answeredBefore = await page.locator('main input:checked').count();
        await choose(page, 'Dark');
        assert.equal(await scheme(page), 'dark');
        assert.equal(await page.getByRole('dialog').count(), 0); // no leave or submit confirmation
        assert(timerBefore, 'timer visible');
        assert.equal(await page.locator('main input:checked').count(), answeredBefore);
        assert.equal(await bar.getByRole('button', { name: /^Theme: / }).evaluate((node) => node === document.activeElement), true);

        await context.close();
    });

    // Preview isolation: the preview-local choice is memory-only and does not reach other tabs.
    await check('/preview loads the stored scheme; its choice is memory-only, reaches no other tab, survives Reset sample data and is gone on reload', async () => {
        const { context, page } = await newPage();
        await page.goto(url('/courses')); await ready(page);
        await page.evaluate(() => localStorage.setItem('codemastery.theme', 'light'));
        await page.goto(url('/preview?screen=learner-home')); await ready(page);

        const other = await context.newPage(); await other.goto(url('/courses')); await ready(other);
        assert.equal(await scheme(page), 'light');
        await choose(page, 'Dark'); assert.equal(await scheme(page), 'dark');
        assert.equal(await page.evaluate(() => localStorage.getItem('codemastery.theme')), 'light');
        await other.waitForTimeout(200); assert.equal(await scheme(other), 'light');
        await page.getByRole('button', { name: /^Account menu/ }).click();
        await page.getByRole('menuitem', { name: 'Reset sample data' }).click();
        assert.equal(await scheme(page), 'dark');
        await page.reload(); await ready(page);
        assert.equal(await scheme(page), 'light');
        assert.equal(await page.evaluate(() => sessionStorage.length), 0);
        await other.close();

        await context.close();
    });

    // FE34 + FE03: the landing restore state keeps one Theme control (controlled refresh timing).
    for (const width of [390, 768, 1280]) await check(`the landing page shows one Theme control while the session restore runs and one after it (${width} px)`, async () => {
        const { context, page, api } = await newPage({ viewport: { width, height: 844 } });
        await context.addInitScript(() => { try { localStorage.setItem('codemastery.theme', 'dark'); } catch { /* blocked */ } });
        api.state.hold = /^\/auth\/refresh$/;

        await page.goto(url('/'));
        await page.getByText('Restoring your session…').waitFor();
        assert.equal(await themeButton(page).count(), 1);
        assert.equal(await page.getByRole('link', { name: 'Sign in' }).count(), 0);
        assert.equal(await scheme(page), 'dark');
        const restoringHeader = await page.locator('header').first().boundingBox();
        await page.screenshot({ path: path.join(dir, `fe34-landing-restoring-${width}.png`) });
        await choose(page, 'Light'); assert.equal(await scheme(page), 'light');
        api.state.hold = null; api.state.release?.();
        await page.getByRole('heading', { level: 1, name: 'Learn programming at the pace of what you actually know.' }).waitFor();
        assert.equal(await themeButton(page).count(), 1);
        const landingHeader = await page.locator('header').first().boundingBox();
        assert.equal(Math.round(restoringHeader.height), Math.round(landingHeader.height), 'the header keeps its height');
        assert.deepEqual(api.state.requests.filter((entry) => entry.includes('/api/auth/')), ['POST /api/auth/refresh']);
        const { scroll, client } = await overflow(page); assert(scroll <= client, `overflow ${scroll} > ${client}`);

        await context.close();
    });

    // A13 (DESIGN S26, ADR014 §7): two real tabs; the preview tab sends nothing when the other signs in or out.
    await check('A13: with /preview open, a sign-in and a sign-out in another real tab send no request from the preview and install no session there', async () => {
        const { context, page: preview } = await newPage();
        const previewRequests = [];
        preview.on('request', (request) => { if (new URL(request.url()).pathname.startsWith('/api/')) previewRequests.push(`${request.method()} ${new URL(request.url()).pathname}`); });
        await preview.goto(url('/preview?screen=learner-home')); await ready(preview);

        const live = await context.newPage(); await live.goto(url('/login')); await ready(live);
        await live.locator('#login-email').fill('learner@example.test'); await live.locator('#login-password').fill('correct-password-123');
        await live.getByRole('button', { name: 'Sign in', exact: true }).click();
        await live.waitForURL(/\/home$/);
        await preview.waitForTimeout(500);
        await live.getByRole('button', { name: /^Account menu/ }).click();
        await live.getByRole('menuitem', { name: 'Sign out' }).click();
        await live.waitForURL(/\/login$/);
        await live.goto(url('/login')); await ready(live);
        await live.locator('#login-email').fill('learner@example.test'); await live.locator('#login-password').fill('correct-password-123');
        await live.getByRole('button', { name: 'Sign in', exact: true }).click();
        await live.waitForURL(/\/home$/);
        await preview.waitForTimeout(500);
        assert.deepEqual(previewRequests, []);
        assert.equal(new URL(preview.url()).pathname, '/preview');
        assert.equal(await preview.getByText('Restoring your session…').count(), 0);
        await live.close();

        await context.close();
    });

    // Special modes.
    {
        await check('dark surfaces: frame ink, lifted canvas, brighter tiles, mist text; printing always uses the light scheme', async () => {
            const { context, page } = await newPage();
            await context.addInitScript(() => { try { localStorage.setItem('codemastery.theme', 'dark'); } catch { /* blocked */ } });
            await page.goto(url('/preview?screen=learner-home')); await ready(page);

            const surfaces = await page.evaluate(() => ({ body: getComputedStyle(document.body).backgroundColor, main: getComputedStyle(document.querySelector('main')).backgroundColor,
                text: getComputedStyle(document.querySelector('main h1')).color, header: getComputedStyle(document.querySelector('header')).backgroundColor }));
            assert.deepEqual(surfaces, { body: FRAME, main: CANVAS.dark, text: 'rgb(236, 237, 239)', header: FRAME });
            await page.emulateMedia({ media: 'print' });
            assert.equal(await mainBg(page), CANVAS.light);
            assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('main h1')).color), 'rgb(21, 23, 28)');
            // Native controls and system colours print light too: the print rule beats the inline color-scheme.
            assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light');
            await page.emulateMedia({ media: 'screen' });
            assert.equal(await mainBg(page), CANVAS.dark);
            assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark');

            await context.close();
        });
        await check('prefers-contrast: more strengthens hairlines and tertiary text in both schemes', async () => {
            // A context created with the preference: Playwright's Firefox updates matchMedia after a runtime
            // emulateMedia({ contrast }) but does not re-evaluate the stylesheets, so that path is engine-dependent.
            const { context: contrastContext, page: contrastPage } = await newPage({ contrast: 'more' });
            await contrastContext.addInitScript(() => { try { localStorage.setItem('codemastery.theme', 'dark'); } catch { /* blocked */ } });
            await contrastPage.goto(url('/preview?screen=learner-home')); await ready(contrastPage);
            const roleValues = () => contrastPage.evaluate(() => ['--mui-palette-roles-line-hairline', '--mui-palette-roles-text-tertiary']
                .map((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim().toUpperCase()));
            assert.deepEqual(await roleValues(), ['#7B818B', '#B4B8C0']);
            await choose(contrastPage, 'Light');
            assert.deepEqual(await roleValues(), ['#80858E', '#50545C']);
            await contrastContext.close();
        });
        if (engine === 'chromium') await check('forced colours: tinted states get a real border and keyboard focus keeps a visible outline (Chromium emulation)', async () => {
            const { context, page } = await newPage();
            await context.addInitScript(() => { try { localStorage.setItem('codemastery.theme', 'dark'); } catch { /* blocked */ } });
            await page.goto(url('/preview?screen=learner-home')); await ready(page);

            // S6 has no status pills or KPI tiles. Exercise a screen that actually owns tinted states.
            await page.goto(url('/preview?screen=mastery')); await ready(page);
            await page.emulateMedia({ forcedColors: 'active' });
            const borders = await page.evaluate(() => [...document.querySelectorAll('[data-tone]')].slice(0, 5).map((node) => getComputedStyle(node).borderStyle));
            assert(borders.length > 0 && borders.every((style) => style !== 'none'), JSON.stringify(borders));
            const button = themeButton(page).first(); await button.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
            const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return [s.outlineStyle, parseFloat(s.outlineWidth)]; });
            assert(ring[0] !== 'none' && ring[1] >= 2, JSON.stringify(ring));
            // Floating surfaces draw their edge with a shadow, which forced colours removes: they need a real line.
            const edge = (locator) => locator.evaluate((node) => { const s = getComputedStyle(node.closest('.MuiPaper-root')); return [s.outlineStyle, parseFloat(s.outlineWidth), s.borderStyle]; });
            await button.focus(); await page.keyboard.press('Enter');
            const themeMenu = page.getByRole('menu', { name: 'Theme' }); await themeMenu.waitFor();
            const themeEdge = await edge(themeMenu);
            assert(themeEdge[0] !== 'none' && themeEdge[1] >= 1 || themeEdge[2] !== 'none', `Theme menu edge ${themeEdge}`);
            await page.keyboard.press('Escape'); await themeMenu.waitFor({ state: 'hidden' });
            await page.getByRole('button', { name: /^Account menu/ }).click();
            const accountMenu = page.getByRole('menu').first(); await accountMenu.waitFor();
            const accountEdge = await edge(accountMenu);
            assert(accountEdge[0] !== 'none' && accountEdge[1] >= 1 || accountEdge[2] !== 'none', `account menu edge ${accountEdge}`);
            await page.keyboard.press('Escape'); await accountMenu.waitFor({ state: 'hidden' });
            await page.screenshot({ path: path.join(dir, 'fe34-forced-colors.png') });
            await page.emulateMedia({ forcedColors: 'none' });

            await context.close();
        });
    }
}

async function runEngine(playwright, engine, baseUrl) {
    // notExercised: scenarios that did not run (for example a verified browser-emulation limitation). They are neither
    // passes nor failures and are listed separately in the summary and the JSON report.
    const result = { engine, version: null, passed: [], failed: [], notExercised: [], screens: [] };
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); }
    catch (error) { result.launchError = String(error.message || error).split('\n').slice(0, 6).join(' | '); return result; }
    result.version = browser.version();
    const url = (p) => new URL(p, baseUrl).href;
    // Theme callbacks own complete scenarios, so selection precedes context creation and navigation.
    const check = async (name, fn) => {
        if (args.includes('--theme') && flag('case') && !name.includes(flag('case'))) return;
        try { await fn(); result.passed.push(name); console.log(`PASS [${engine}] ${name}`); }
        catch (error) { result.failed.push({ name, error: String(error.message || error).slice(0, 1500) }); console.log(`FAIL [${engine}] ${name}\n  ${String(error.message || error).split('\n')[0]}`); }
        finally { if (args.includes('--theme')) await Promise.all([...activeContexts].map(context => context.close())); }
    };
    const notExercised = (scenario, reason) => { result.notExercised.push({ scenario, reason }); console.log(`NOT EXERCISED [${engine}] ${scenario}: ${reason}`); };
    const errors = [], unexpectedConsole = [], activeContexts = new Set();
    const observedPages = new WeakSet();
    function observePage(page) {
        if (observedPages.has(page)) return;
        observedPages.add(page);
        page.on('pageerror', (error) => errors.push(`${engine}: ${error.message}`));
        page.on('console', (message) => {
            if (message.type() !== 'error') return;
            const location = message.location().url || '';
            if (/Failed to load resource|status of (400|401|404|500)/.test(message.text()) && location.includes('/api/')) return; // controlled API failures
            unexpectedConsole.push(`${engine}: ${message.text().slice(0, 300)}`);
        });
        page.on('dialog', (dialog) => dialog.accept());
    }
    async function newPage(options = {}) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US', timezoneId: 'UTC', ...options });
        activeContexts.add(context);
        const close = context.close.bind(context);
        context.close = async () => { await close(); activeContexts.delete(context); };
        // Include secondary tabs in the same unconditional runtime/console gates.
        context.on?.('page', observePage);
        const api = createApi();
        await context.route((u) => new URL(u).pathname.startsWith('/api/'), api.handle);
        const page = await context.newPage(); observePage(page);
        return { context, page, api };
    }
    const overflow = (page) => page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    const ready = async (page) => { await page.locator('main h1, h1').first().waitFor({ timeout: 15000 }); await page.evaluate(() => document.fonts.ready); };

    try {
        if (args.includes('--theme')) {
            await themeChecks({ engine, check, notExercised, newPage, ready, overflow, url, dir });
            // The focused path retains runner-wide error gates even when --case filters their names.
            result.pageErrors = errors;
            if (unexpectedConsole.length) result.failed.push({ name: 'no unexpected console errors', error: JSON.stringify(unexpectedConsole) });
            return result;
        }
        // ── Assets, font and licence ────────────────────────────────────────
        {
            const { context, page } = await newPage();
            await page.goto(url('/courses')); await ready(page);
            await check('favicon, theme colour and canonical logo are served', async () => {
                const icon = await page.locator('link[rel="icon"]').getAttribute('href');
                assert.match(icon, /favicon\.ico\?v=[0-9a-f]{12}$/);
                assert((await context.request.get(url(icon))).ok()); assert((await context.request.get(url('/favicon.svg'))).ok());
                assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#0A0B0F');
                const logo = page.locator('header img').first(); await logo.waitFor();
                assert(await logo.evaluate((img) => img.complete && img.naturalWidth > 0));
            });
            await check('one UI face (Google Sans Flex), JetBrains Mono for code and the wordmark face load from this origin with their OFL texts; no retired face remains', async () => {
                const faces = await page.evaluate(async () => {
                    for (const weight of [400, 500, 600, 700]) { const loaded = await document.fonts.load(`${weight} 16px "Google Sans Flex"`, 'Learning 0123 Tiếng Việt Đ'); if (!loaded.length) throw new Error(`UI weight ${weight}`); }
                    if (!(await document.fonts.load('400 16px "JetBrains Mono"', 'for i in range(3):')).length) throw new Error('code face');
                    if (!(await document.fonts.load('800 20px "CodeMastery Wordmark"', 'CodeMastery')).length) throw new Error('wordmark face');
                    return [...new Set([...document.fonts].map((f) => f.family.replace(/["']/g, '')))];
                });
                assert.deepEqual(faces.sort(), ['CodeMastery Wordmark', 'Google Sans Flex', 'JetBrains Mono'], JSON.stringify(faces));
                const woff = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.name.includes('.woff2')).map((e) => new URL(e.name)));
                assert(woff.length > 0 && woff.every((u) => u.origin === new URL(baseUrl).origin));
                assert(woff.some((u) => /google-sans-flex-vietnamese/.test(u.pathname)), 'the Vietnamese subset is fetched for Vietnamese text');
                for (const [file, owner] of [['/google-sans-flex-OFL.txt', 'Copyright 2015 Google LLC'], ['/jetbrains-mono-OFL.txt', 'The JetBrains Mono Project Authors'], ['/poppins-OFL.txt', 'The Poppins Project Authors']]) {
                    const licence = await context.request.get(url(file)); assert(licence.ok(), file); const text = await licence.text();
                    assert(text.includes(owner) && text.includes('SIL OPEN FONT LICENSE Version 1.1'), file);
                }
                for (const gone of ['/figtree-OFL.txt', '/plus-jakarta-sans-OFL.txt']) assert(!((await context.request.get(url(gone))).headers()['content-type'] ?? '').includes('text/plain'), `${gone} is no longer served`);
                assert.equal((await page.locator('main h1').evaluate((h) => getComputedStyle(h).fontFamily)).split(',')[0].replace(/["']/g, '').trim(), 'Google Sans Flex');
            });
            await check('Vietnamese text, code and the wordmark render with the shipped faces, without fallback glyphs', async () => {
                const vietnamese = 'Đường đi học lập trình: ăn, ân, ên, ôn, ơn, ưng — Ấ Ầ Ẩ Ẫ Ậ ặ ệ ộ ợ ự ỹ ỵ ĐĂÂÊÔƠƯ 0123456789';
                await page.evaluate((text) => {
                    const p = document.createElement('p'); p.id = 'vi-probe'; p.textContent = text; p.style.fontSize = '18px'; document.querySelector('main').append(p);
                    const c = document.createElement('code'); c.id = 'code-probe'; c.textContent = 'for i in range(3): print(i) # chào'; document.querySelector('main').append(c);
                }, vietnamese);
                await page.evaluate(() => document.fonts.ready);
                assert(await page.evaluate((text) => document.fonts.check('16px "Google Sans Flex"', text), vietnamese));
                if (engine === 'chromium') {
                    const cdp = await context.newCDPSession(page); await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
                    const { root } = await cdp.send('DOM.getDocument');
                    const rendered = async (selector) => {
                        const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
                        return (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts;
                    };
                    const vi = await rendered('#vi-probe'), code = await rendered('#code-probe'), mark = await rendered('header [data-wordmark]');
                    const only = (fonts, family) => fonts.length > 0 && fonts.every((f) => f.familyName.startsWith(family) && f.isCustomFont);
                    assert(only(vi, 'Google Sans Flex'), `Vietnamese: ${JSON.stringify(vi)}`);
                    assert(only(code, 'JetBrains Mono'), `code: ${JSON.stringify(code)}`);
                    assert(only(mark, 'Poppins'), `wordmark: ${JSON.stringify(mark)}`);
                    await cdp.detach();
                }
                const mark = await page.locator('header [data-wordmark]').evaluate((e) => { const s = getComputedStyle(e); return { family: s.fontFamily, weight: s.fontWeight }; });
                const first = (family) => family.split(',')[0].replace(/["']/g, '').trim();
                assert(first(mark.family) === 'CodeMastery Wordmark' && mark.weight === '800', JSON.stringify(mark));
                const nav = await page.locator('header nav a').first().evaluate((e) => getComputedStyle(e).fontFamily);
                assert.equal(first(nav), 'Google Sans Flex', `navigation keeps the UI face: ${nav}`);
                await page.evaluate(() => { document.getElementById('vi-probe')?.remove(); document.getElementById('code-probe')?.remove(); });
            });
            await check('the logo mark is sharp and its colour regions stay distinct on the ink frame at 16–40 px', async () => {
                const regions = await page.evaluate(async () => {
                    const svg = await (await fetch('/favicon.svg')).text();
                    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
                    return [...doc.querySelectorAll('linearGradient')].map((g) => ({ id: g.id, stops: [...g.querySelectorAll('stop')].map((s) => s.getAttribute('stop-color')) }));
                });
                const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
                const ink = lum('#0A0B0F');
                for (const region of regions) for (const stop of region.stops) assert((lum(stop) + 0.05) / (ink + 0.05) >= 3, `${region.id} ${stop} stands out from the ink frame`);
                const mean = (id) => { const stops = regions.find((r) => r.id === id).stops; return stops.reduce((sum, s) => sum + lum(s), 0) / stops.length; };
                assert(Math.abs(mean('nodeDark') - mean('cBlue')) > 0.1 && Math.abs(mean('nodeLight') - mean('cBlue')) > 0.1, 'nodes separate from the C');
                for (const size of [16, 24, 32, 40]) {
                    const shot = await page.evaluate(async (s) => {
                        const img = new Image(); img.src = '/favicon.svg'; await img.decode();
                        const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); x.fillStyle = '#0A0B0F'; x.fillRect(0, 0, s, s); x.drawImage(img, 0, 0, s, s);
                        const d = x.getImageData(0, 0, s, s).data; let lit = 0, violet = 0, sky = 0;
                        for (let i = 0; i < d.length; i += 4) { const [r, g, b] = [d[i], d[i + 1], d[i + 2]]; if (r + g + b > 150) lit++; if (r > 110 && b > 200 && g < 170) violet++; if (g > 150 && b > 200 && r < 120) sky++; }
                        return { lit, violet, sky };
                    }, size);
                    assert(shot.lit > size * 2 && shot.sky > 0 && (size < 24 || shot.violet > 0), `${size}px: ${JSON.stringify(shot)}`);
                }
            });
            await check('the landing page at / loads only its example-map chunk, never the preview, and sends only the anonymous session check', async () => {
                const { context: landingContext, page: landing, api: landingApi } = await newPage();
                await landing.goto(url('/')); await ready(landing);
                await landing.getByRole('heading', { name: 'Mastery Map', exact: true }).waitFor();
                const scripts = await landing.evaluate(() => performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname));
                assert(scripts.some((s) => /ExampleMasteryMap/.test(s)), scripts.join(','));
                assert(!scripts.some((s) => /PreviewApp/.test(s)));
                assert.deepEqual(landingApi.state.requests, ['POST /api/auth/refresh']);
                assert.equal(await landing.locator('header nav').count(), 0);
                assert.equal(await landing.getByRole('link', { name: 'Browse courses', exact: true }).getAttribute('href'), '/courses');
                assert.equal(await landing.locator('header a[href="/login"]').textContent(), 'Sign in');
                assert.equal(await landing.locator('header a[href="/register"]').textContent(), 'Create account');
                await landing.screenshot({ path: path.join(dir, 'landing-1280.png'), fullPage: true });
                await landingContext.close();
            });
            await check('production routes never load the preview chunk', async () => {
                const scripts = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.initiatorType === 'script' || e.name.endsWith('.js')).map((e) => new URL(e.name).pathname));
                assert(!scripts.some((s) => /PreviewApp/.test(s)), scripts.join(','));
                const html = await (await context.request.get(url('/courses'))).text();
                assert(!/Linh Pham|Sample data|loopsAnswerKey/.test(html));
            });
            await context.close();
        }

        // ── Preview: every screen, desktop and mobile ───────────────────────
        const screens = [];
        {
            const { context, page, api } = await newPage();
            await page.goto(url('/preview')); await ready(page);
            await check('preview index links every screen inside /preview and shows no preview chrome', async () => {
                await page.locator('[data-preview-screen="overview"]').waitFor();
                assert.equal(await page.locator('[aria-label="Design preview notice"], [aria-label="Preview workspace"]').count(), 0);
                const hrefs = await page.locator('a[href^="/preview?screen="]').evaluateAll((links) => [...new Set(links.map((a) => new URL(a.href).searchParams.get('screen')))]);
                screens.push(...hrefs.filter(Boolean));
                assert(screens.length >= 30, `found ${screens.length} screens`);
            });
            await check('the preview chunk loads only at /preview and sends no API request or storage write', async () => {
                const scripts = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname));
                assert(scripts.some((s) => /PreviewApp/.test(s)));
                assert.deepEqual(api.state.requests, []);
                assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
            });
            await page.locator('body').ariaSnapshot().then((snap) => fs.writeFileSync(path.join(dir, 'preview-index.aria.yml'), snap));
            await context.close();
        }
        for (const [width, height, label] of [[1280, 900, 'desktop'], [390, 844, 'mobile']]) {
            const { context, page, api } = await newPage({ viewport: { width, height } });
            const bad = [];
            for (const screen of screens) {
                await page.goto(url(`/preview?screen=${screen}`)); await ready(page);
                await page.waitForTimeout(150);
                const size = await overflow(page), h1 = await page.locator('h1').first().textContent();
                if (size.scroll > size.client) bad.push(`${screen}: ${size.scroll}>${size.client}`);
                result.screens.push({ screen, width, h1, overflow: size.scroll > size.client });
                await page.screenshot({ path: path.join(dir, `preview-${screen}-${label}.png`), fullPage: true });
            }
            await check(`all ${screens.length} preview screens render a heading without page overflow at ${width} px`, async () => { assert.deepEqual(bad, []); assert.deepEqual(api.state.requests, []); });
            await context.close();
        }

        // ── Live pages with controlled responses: widths and zoom ───────────
        const widths = [320, 360, 600, 768, 900, 1024, 1200, 1280, 1440, 1536];
        {
            const { context, page } = await newPage();
            const bad = [], nav = [];
            for (const width of widths) {
                await page.setViewportSize({ width, height: 900 });
                for (const route of ['/', '/courses', `/courses/${primaryId}`, '/login', '/register', '/no-such-page', '/preview?screen=mastery', '/preview?screen=admin-users', '/preview?screen=learners']) {
                    await page.goto(url(route)); await ready(page);
                    const size = await overflow(page);
                    if (size.scroll > size.client) bad.push(`${route}@${width}: ${size.scroll}>${size.client}`);
                }
                await page.goto(url('/courses')); await ready(page);
                const inline = await page.getByRole('navigation', { name: 'Main navigation' }).isVisible();
                const toggle = await page.getByRole('button', { name: 'Toggle navigation' }).isVisible();
                nav.push({ width, inline, toggle });
                if (inline !== width >= 900 || toggle !== width < 900) bad.push(`navigation mode at ${width}: inline=${inline} toggle=${toggle}`);
            }
            await check(`live and preview pages have no page overflow and the right navigation mode at ${widths.join(', ')} px`, async () => assert.deepEqual(bad, []));
            await context.close();
        }
        {
            // 200% browser zoom of a 1280 px window lays out at 640 CSS px with 2x pixels.
            const { context, page } = await newPage({ viewport: { width: 640, height: 450 }, deviceScaleFactor: 2 });
            const bad = [];
            for (const route of ['/', '/courses', `/courses/${primaryId}`, '/login', '/register', '/preview?screen=mastery', '/preview?screen=course', '/preview?screen=admin-users']) {
                await page.goto(url(route)); await ready(page);
                const size = await overflow(page); if (size.scroll > size.client) bad.push(`${route}: ${size.scroll}>${size.client}`);
            }
            await page.goto(url('/courses')); await ready(page);
            await page.screenshot({ path: path.join(dir, 'zoom-200-catalogue.png'), fullPage: true });
            await check('200% zoom (640 CSS px at 2x) keeps every checked page free of horizontal page scroll', async () => assert.deepEqual(bad, []));
            // Text-only zoom: root font size doubled at 1280 px.
            await page.setViewportSize({ width: 1280, height: 900 });
            const textBad = [];
            for (const route of ['/courses', `/courses/${primaryId}`, '/preview?screen=course']) {
                await page.goto(url(route)); await ready(page);
                await page.addStyleTag({ content: 'html { font-size: 200% !important; }' }); await page.waitForTimeout(100);
                const size = await overflow(page); if (size.scroll > size.client) textBad.push(`${route}: ${size.scroll}>${size.client}`);
            }
            await check('200% text size at 1280 px keeps the checked pages free of horizontal page scroll', async () => assert.deepEqual(textBad, []));
            await context.close();
        }

        // ── Contrast ─────────────────────────────────────────────────────────
        for (const scheme of ['light', 'dark']) {
            const { context, page } = await newPage();
            await context.addInitScript((value) => { try { localStorage.setItem('codemastery.theme', value); } catch { /* storage blocked */ } }, scheme);
            const failures = [];
            for (const [route, width] of [['/', 1280], ['/', 390], ['/courses', 1280], [`/courses/${primaryId}`, 1280], ['/login', 1280], ['/register', 390], ['/preview?screen=learner-home', 1280], ['/preview?screen=mastery', 1280], ['/preview?screen=assessments', 1280], ['/preview?screen=quiz-result', 1280], ['/preview?screen=admin-overview', 1280], ['/preview?screen=admin-users', 390], ['/preview?screen=notifications', 1280], ['/preview?screen=course', 390]]) {
                await page.setViewportSize({ width, height: 900 });
                await page.goto(url(route)); await ready(page); await page.waitForTimeout(200);
                for (const row of await page.evaluate(sampleText)) {
                    const ratio = contrast(row.color, row.bg), need = row.large ? 3 : 4.5;
                    if (ratio < need) failures.push(`${route}@${width} "${row.text}" ${ratio.toFixed(2)} < ${need}`);
                }
            }
            await check(`visible text meets 4.5:1 (3:1 large) against its effective background on fourteen sampled screens (${scheme} scheme)`, async () => assert.deepEqual([...new Set(failures)].slice(0, 25), []));
            await context.close();
        }

        // ── FE34 colour schemes and the Theme control (DESIGN r12 › Themes) ──
        await themeChecks({ engine, check, notExercised, newPage, ready, overflow, url, dir });

        // ── Keyboard: skip link, focus visibility, focus order ──────────────
        {
            const { context, page } = await newPage();
            await page.goto(url('/courses')); await ready(page);
            await check('skip link is the first tab stop, becomes visible on focus and moves focus to main', async () => {
                const first = await page.evaluate(() => document.querySelector('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')?.textContent);
                assert.equal(first, 'Skip to main content');
                const skip = page.getByRole('link', { name: 'Skip to main content' });
                await skip.focus(); const box = await skip.boundingBox(); assert(box && box.y >= 0 && box.height > 0);
                await page.keyboard.press('Enter');
                assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content');
            });
            await check('route change moves focus to the new page heading', async () => {
                await page.getByRole('link', { name: 'Introduction to Programming' }).click();
                await page.getByRole('heading', { level: 1, name: 'Introduction to Programming' }).waitFor();
                assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'H1');
            });
            await check('every keyboard focus stop on the catalogue shows a visible indicator', async () => {
                await page.goto(url('/courses')); await ready(page);
                await page.locator('main h1').focus();
                const missing = [];
                for (let i = 0; i < 14; i++) {
                    await page.keyboard.press('Tab');
                    const info = await page.evaluate(() => { const el = document.activeElement; if (!el || el === document.body) return null; const s = getComputedStyle(el); const tile = el.closest('article'); const ts = tile ? getComputedStyle(tile) : null;
                        const field = el.closest('.MuiOutlinedInput-root'), edge = field?.querySelector('fieldset'), fs = edge ? getComputedStyle(edge) : null;
                        const fieldOutline = !!field?.classList.contains('Mui-focused') && !!fs && fs.borderTopStyle !== 'none' && parseFloat(fs.borderTopWidth) >= 2 && fs.borderTopColor !== 'transparent' && fs.borderTopColor !== 'rgba(0, 0, 0, 0)';
                        const before = getComputedStyle(el, '::before'), insetOutline = before.content !== 'none' && before.outlineStyle !== 'none' && parseFloat(before.outlineWidth) >= 2;
                        return { name: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40), outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2, shadow: s.boxShadow !== 'none', tileShadow: !!ts && ts.boxShadow !== 'none', fieldOutline, insetOutline }; });
                    if (info && !(info.outline || info.shadow || info.tileShadow || info.fieldOutline || info.insetOutline)) missing.push(info.name);
                }
                assert.deepEqual(missing, []);
            });
            await context.close();
        }

        // ── Mobile drawer ───────────────────────────────────────────────────
        {
            const { context, page } = await newPage({ viewport: { width: 390, height: 844 } });
            await page.goto(url('/courses')); await ready(page);
            await check('the landing header keeps the lockup, Sign in and the Theme button at 390 px; Browse courses reaches the catalogue (D9-7)', async () => {
                try {
                    await page.goto(url('/')); await ready(page);
                    const header = page.locator('header').first();
                    assert(await header.getByRole('link', { name: 'Sign in' }).isVisible());
                    assert(await header.getByRole('button', { name: /^Theme: / }).isVisible());
                    assert.equal(await header.locator('nav').count(), 0, 'Landing uses its Hero CTA instead of duplicate Catalogue navigation (D21-4)');
                    assert(await page.getByRole('main').getByRole('link', { name: 'Browse courses' }).isVisible());
                    assert(await page.getByRole('main').getByRole('link', { name: 'Create account' }).isVisible());
                } finally { await page.goto(url('/courses')); await ready(page); }
            });
            await check('mobile drawer opens, marks the current item, closes on Escape and returns focus', async () => {
                const toggle = page.getByRole('button', { name: 'Toggle navigation' });
                await toggle.click(); const drawer = page.getByRole('dialog'); await drawer.waitFor();
                assert.equal(await drawer.getByRole('link', { name: 'Catalogue' }).getAttribute('aria-current'), 'page');
                assert(await drawer.getByRole('link', { name: 'Create account' }).isVisible());
                await page.keyboard.press('Escape'); await drawer.waitFor({ state: 'hidden' });
                assert.equal(await toggle.evaluate((el) => el === document.activeElement), true);
            });
            await check('an open drawer closes when the window crosses the 900 px breakpoint', async () => {
                await page.getByRole('button', { name: 'Toggle navigation' }).click(); await page.getByRole('dialog').waitFor();
                await page.setViewportSize({ width: 1024, height: 844 }); await page.getByRole('dialog').waitFor({ state: 'hidden' });
                assert(await page.getByRole('navigation', { name: 'Main navigation' }).isVisible());
            });
            await context.close();
        }

        // ── Dialogs: focus, trap, restore, full-screen sheet ────────────────
        for (const [width, sheet] of [[1280, false], [390, true]]) {
            const { context, page } = await newPage({ viewport: { width, height: 844 } });
            await page.goto(url('/preview?screen=admin-users')); await ready(page);
            await check(`destructive dialog focuses Cancel, traps Tab, restores focus on Escape${sheet ? ' and fills the screen below 600 px' : ''} (${width} px)`, async () => {
                const trigger = page.getByRole('button', { name: 'Actions for Linh Pham' });
                await trigger.click(); await page.getByRole('menuitem', { name: 'Lock account' }).click();
                const dialog = page.getByRole('dialog', { name: /Lock Linh Pham/ }); await dialog.waitFor();
                await page.waitForTimeout(350);
                assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Cancel');
                for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); assert(await dialog.evaluate((d) => d.contains(document.activeElement)), 'focus left the dialog'); }
                const box = await dialog.boundingBox();
                if (sheet) assert(box.width >= width - 1 && box.height >= 843, JSON.stringify(box)); else assert(box.width <= 560 + 1, JSON.stringify(box));
                await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
                await page.waitForTimeout(350);
                assert.equal(await trigger.evaluate((el) => el === document.activeElement), true, 'focus returns to the row menu trigger');
            });
            await context.close();
        }

        // ── Forms: labels, errors, announcements, pagehide blur ─────────────
        {
            const { context, page } = await newPage();
            await page.goto(url('/register')); await ready(page);
            await check('registration labels every field, marks required ones in text and announces client validation', async () => {
                for (const id of ['register-displayName', 'register-email', 'register-password', 'register-confirm']) {
                    const marker = await page.locator(`label[for="${id}"] .MuiFormLabel-asterisk`).evaluate((a) => getComputedStyle(a, '::after').content);
                    assert.equal(marker, '" (required)"', id);
                    assert.equal(await page.locator(`#${id}`).evaluate((input) => input.required), true, `${id} keeps the required attribute`);
                }
                await page.getByRole('button', { name: 'Create account', exact: true }).click();
                const alert = page.getByRole('alert').first(); await alert.waitFor();
                assert((await alert.textContent()).trim().length > 0, 'an error summary is announced');
                const focused = await page.evaluate(() => ({ id: document.activeElement?.id, first: document.querySelector('form [aria-invalid="true"]')?.id }));
                assert(focused.id && focused.id === focused.first, `focus moves to the first invalid field: ${JSON.stringify(focused)}`);
                assert.equal(await page.locator('#register-email').getAttribute('aria-invalid'), 'true');
                const described = await page.locator('#register-email').getAttribute('aria-describedby');
                assert(described && (await page.locator(`[id="${described.split(' ')[0]}"]`).textContent()).trim().length > 0);
            });
            await page.goto(url('/login')); await ready(page);
            await check('sign-in announces a server rejection in an alert and keeps the email', async () => {
                await page.locator('#login-email').fill('learner@example.test'); await page.locator('#login-password').fill('wrong-password-123');
                await page.getByRole('button', { name: 'Sign in', exact: true }).click();
                const alert = page.getByRole('alert').first(); await alert.waitFor();
                assert.equal((await alert.textContent()).trim(), 'Incorrect email address or password. Please try again.'); // code-owned generic credential feedback
                assert.equal(await page.locator('#login-email').inputValue(), 'learner@example.test');
            });
            await check('a focused password input is blurred on pagehide without clearing the form', async () => {
                await page.locator('#login-password').focus();
                await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
                assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'login-password');
                assert.equal(await page.locator('#login-email').inputValue(), 'learner@example.test');
            });
            await context.close();
        }

        // ── Catalogue semantics and error states with controlled responses ──
        {
            const { context, page, api } = await newPage();
            await page.goto(url('/courses')); await ready(page);
            await check('catalogue search waits for submit; the prerequisite filter applies on selection', async () => {
                await page.getByRole('list', { name: 'Published courses' }).waitFor();
                const before = api.state.requests.length;
                await page.getByRole('searchbox', { name: 'Search courses' }).fill('introduction'); await page.waitForTimeout(500);
                assert.equal(api.state.requests.length, before, 'typing alone sends nothing');
                await page.getByRole('button', { name: 'Search', exact: true }).click();
                await page.getByText('1 course', { exact: true }).waitFor();
                assert.match(api.state.requests.at(-1), /q=introduction/);
                await page.getByRole('button', { name: 'No prerequisites' }).click();
                await page.getByRole('heading', { name: 'No courses match these filters' }).waitFor();
                assert.match(api.state.requests.at(-1), /prerequisites=none/);
            });
            await check('catalogue and detail failures show recoverable, specific states', async () => {
                api.state.fail.set('/courses', 500);
                await page.goto(url('/courses')); await page.getByRole('heading', { name: "Couldn't load the catalogue" }).waitFor();
                api.state.fail.delete('/courses');
                await page.getByRole('button', { name: 'Try again' }).click(); await page.getByRole('list', { name: 'Published courses' }).waitFor();
                await page.goto(url('/courses/not-a-uuid')); await page.getByRole('heading', { level: 1, name: 'Course details' }).waitFor();
                await page.getByText("Couldn't load this course").waitFor();
                await page.goto(url('/courses/abcdefab-cdef-4abc-8def-abcdefabcdef')); await page.getByRole('heading', { level: 1, name: 'Course not available' }).waitFor();
            });
            await check('loading skeletons shimmer for 1.2 s and name what is loading, without a spinner', async () => {
                api.state.hold = /^\/courses$/;
                await page.goto(url('/courses'));
                await page.locator('.MuiSkeleton-root').first().waitFor();
                const style = await page.locator('.MuiSkeleton-root').first().evaluate((el) => { const s = getComputedStyle(el); return { name: s.animationName, duration: s.animationDuration }; });
                assert.equal(style.name, 'cm-shimmer'); assert.equal(style.duration, '1.2s');
                assert(await page.getByRole('status').filter({ hasText: /Loading available courses/ }).count() > 0);
                assert.equal(await page.locator('main .MuiCircularProgress-root, main [role="progressbar"]').count(), 0, 'no spinner while content loads');
                api.state.hold = null; api.state.release?.('continue');
                await page.getByRole('list', { name: 'Published courses' }).waitFor();
            });
            await context.close();
        }
        {
            const { context, page, api } = await newPage({ reducedMotion: 'reduce' });
            await check('reduced motion makes skeletons static and transitions instant', async () => {
                api.state.hold = /^\/courses$/;
                await page.goto(url('/courses')); await page.locator('.MuiSkeleton-root').first().waitFor();
                const skeleton = await page.locator('.MuiSkeleton-root').first().evaluate((el) => getComputedStyle(el).animationName);
                assert.equal(skeleton, 'none');
                api.state.hold = null; api.state.release?.('continue');
                await page.getByRole('list', { name: 'Published courses' }).waitFor();
                const transition = await page.getByRole('button', { name: 'Search', exact: true }).evaluate((el) => getComputedStyle(el).transitionDuration);
                assert(transition.split(',').every((d) => parseFloat(d) <= 0.00001 * 1000), transition);
            });
            await context.close();
        }

        // ── Signed-in Learner pages with controlled responses ───────────────
        for (const width of [1280, 390]) {
            const { context, page, api } = await newPage({ viewport: { width, height: 844 } });
            await page.goto(url('/login')); await ready(page);
            await page.locator('#login-email').fill('learner@example.test'); await page.locator('#login-password').fill('correct-password-123');
            // A Learner signs in to Learner home (Leader instruction, 7 November 2026; other roles keep /courses).
            await page.getByRole('button', { name: 'Sign in', exact: true }).click(); await page.waitForURL(/\/home$/);
            await check(`sign-in lands a Learner on Learner home with active memberships and authoritative FE33 empty states (${width} px)`, async () => {
                await page.getByRole('heading', { level: 1, name: 'Welcome back, Harness Learner' }).waitFor();
                if (width >= 900) assert.equal(await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Home' }).getAttribute('aria-current'), 'page');
                const list = page.getByRole('list', { name: 'Your active courses' }); await list.waitFor();
                assert.equal(await list.getByRole('listitem').count(), 1);
                assert(api.state.requests.some((r) => r.startsWith('GET /api/me/courses') && r.includes('status=active')));
                await page.getByText('No current recommendations.', { exact: true }).waitFor();
                await page.locator('[aria-labelledby="home-continue"]').waitFor({ state: 'detached' });
                assert.equal(await page.getByRole('heading', { name: 'Up next', exact: true }).count(), 1);
                await page.getByRole('link', { name: `Next lesson in Introduction to Programming: ${'NextLessonTitle'.repeat(12)}`, exact: true }).waitFor();
                const size = await overflow(page); assert(size.scroll <= size.client);
                await page.screenshot({ path: path.join(dir, `home-${width}.png`), fullPage: true });
            });
            await check(`My courses tile menu leaves with confirmation and re-enrolls (${width} px)`, async () => {
                if (width < 900) { await page.getByRole('button', { name: 'Toggle navigation' }).click(); await page.getByRole('dialog').getByRole('link', { name: 'My courses' }).click(); }
                else await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'My courses' }).click();
                await page.getByRole('heading', { level: 1, name: 'My courses' }).waitFor();
                const menu = page.getByRole('button', { name: 'More actions for Introduction to Programming' });
                await menu.click(); await page.getByRole('menuitem', { name: 'Leave course' }).click();
                const dialog = page.getByRole('dialog', { name: 'Leave course?' }); await dialog.waitFor(); await page.waitForTimeout(350);
                assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Cancel');
                if (width < 600) { const box = await dialog.boundingBox(); assert(box.width >= width - 1, 'full-screen sheet'); }
                await dialog.getByRole('button', { name: 'Leave course' }).click();
                await page.getByRole('status').filter({ hasText: 'You left Introduction to Programming.' }).waitFor();
                assert(api.state.requests.some((r) => r.startsWith(`DELETE /api/courses/${primaryId}/membership`)));
                await page.getByRole('button', { name: 'Left', exact: true }).click();
                await page.getByRole('button', { name: 'More actions for Introduction to Programming' }).click();
                await page.getByRole('menuitem', { name: 'Re-enroll' }).click();
                await page.getByRole('status').filter({ hasText: 'You re-enrolled in Introduction to Programming.' }).waitFor();
                const size = await overflow(page); assert(size.scroll <= size.client);
                await page.screenshot({ path: path.join(dir, `my-courses-${width}.png`), fullPage: true });
            });
            await context.close();
        }

        // ── Mastery Map graph ───────────────────────────────────────────────
        {
            const { context, page } = await newPage({ viewport: { width: 1440, height: 900 } });
            await page.goto(url('/preview?screen=mastery')); await ready(page);
            await check('Mastery Map nodes are 220 × 72, the first skills start in view, and Tab/Enter/Escape operate the graph', async () => {
                const canvas = page.locator('[role="group"][aria-label^="Skill map"]'); await canvas.waitFor();
                await page.waitForFunction(() => document.querySelector('[role="group"][aria-label^="Skill map"]')?.getAttribute('data-ready') === 'true');
                const nodes = canvas.locator('button[aria-pressed]');
                const size = await nodes.first().evaluate((el) => ({ w: el.offsetWidth, h: el.offsetHeight }));
                assert.deepEqual(size, { w: 220, h: 72 });
                const frame = await canvas.boundingBox(), first = await nodes.first().boundingBox();
                assert(first.x >= frame.x && first.x + first.width <= frame.x + frame.width && first.y >= frame.y, 'first node visible');
                const names = await nodes.evaluateAll((list) => list.map((n) => n.getAttribute('aria-label')));
                assert(names.every((n) => /, (Unknown|Learning|Mastered|Weak), \d+ prerequisites?/.test(n)), names.join(' | '));
                await nodes.first().focus(); await page.keyboard.press('Tab');
                assert.equal(await nodes.nth(1).evaluate((el) => el === document.activeElement), true, 'Tab moves to the next node in layer order');
                await page.keyboard.press('Enter'); assert.equal(await nodes.nth(1).getAttribute('aria-pressed'), 'true');
                await page.keyboard.press('Escape'); assert.equal(await nodes.nth(1).getAttribute('aria-pressed'), 'false');
                await page.screenshot({ path: path.join(dir, 'mastery-map-1440.png'), fullPage: true });
            });
            await context.close();
        }

        // ── Active navigation: concave curved bottom-edge indicator ──────────
        {
            // The reach is an opening cut into the header by its CSS mask (no painted element): read its geometry
            // from the mask itself and verify the opening with screenshot pixels.
            const geometry = (page) => page.evaluate(() => {
                const header = document.querySelector('header[data-canvas-reach]'), active = document.querySelector('header nav [aria-current="page"]');
                if (!header || !active) return null;
                const st = getComputedStyle(header), h = header.getBoundingClientRect(), a = active.getBoundingClientRect();
                const image = st.maskImage || st.webkitMaskImage, size = (st.maskSize || st.webkitMaskSize).split(',')[1].trim().split(' ').map(parseFloat);
                const composite = st.maskComposite || st.webkitMaskComposite;
                const svg = decodeURIComponent(image.match(/url\("data:image\/svg\+xml,([^"]+)"\)/)[1]);
                const d = svg.match(/ d="([^"]+)"/)[1];
                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', d);
                const holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); holder.append(path); document.body.append(holder);
                const total = path.getTotalLength(), pts = [];
                for (let i = 0; i <= 200; i++) { const q = path.getPointAtLength((total * i) / 200); pts.push([q.x, q.y]); }
                holder.remove();
                const w = size[0], curve = pts.filter(([, y]) => y < 14 - 1e-3);
                const asym = Math.max(...curve.map(([x, y]) => Math.min(...curve.filter(([, yy]) => Math.abs(yy - y) < 0.2).map(([xx]) => Math.abs(xx - (w - x))))));
                const x = Number(header.dataset.reachX);
                return { reachCentre: h.left + x + w / 2, activeCentre: a.left + a.width / 2, width: size[0], height: size[1], headerBottom: h.bottom, headerLeft: h.left, x,
                    crest: Math.min(...pts.map(([, y]) => y)), asym, composite, for: header.dataset.reachFor, label: active.textContent,
                    painted: document.querySelectorAll('header [data-canvas-reach], header svg[data-reach]').length };
            });
            /** RGB of screenshot pixels at viewport points (decoded in the page through a canvas). */
            const pixels = async (page, points) => {
                const png = (await page.screenshot()).toString('base64');
                return page.evaluate(async ({ png, points }) => {
                    const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
                    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
                    const scale = img.naturalWidth / innerWidth;
                    return points.map(([px, py]) => [...x.getImageData(Math.round(px * scale), Math.round(py * scale), 1, 1).data].slice(0, 3).join(','));
                }, { png, points });
            };
            const settled = async (page) => { await page.waitForTimeout(400); return geometry(page); };
            const assertAligned = (g, label) => {
                assert(g, `${label}: indicator present`);
                assert(Math.abs(g.reachCentre - g.activeCentre) <= 1, `${label}: centred under the active item ${JSON.stringify(g)}`);
                assert.equal(g.width, 88); assert.equal(g.height, 15); assert(g.crest < 0.01, `${label}: crest reaches the top (${g.crest})`); assert(g.asym < 0.6, `${label}: symmetric (${g.asym})`);
                assert.match(g.composite, /exclude|xor/, `${label}: the bell is subtracted from the header`); assert.equal(g.painted, 0, `${label}: nothing painted to fake the opening`);
            };
            const { context, page } = await newPage({ viewport: { width: 1280, height: 900 } });
            await check('the active tab carries one symmetric concave reach that follows clicks, child routes and history', async () => {
                await page.goto(url('/preview?screen=admin-overview')); await ready(page);
                let g = await settled(page); assertAligned(g, 'Overview'); assert.equal(g.label, 'Overview');
                await page.screenshot({ path: path.join(dir, 'nav-reach-admin-1280.png'), clip: { x: 0, y: 0, width: 1280, height: 120 } });
                await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Reports' }).click();
                g = await settled(page); assertAligned(g, 'Reports'); assert.equal(g.label, 'Reports');
                await page.goBack(); g = await settled(page); assert.equal(g.label, 'Overview'); assertAligned(g, 'back');
                await page.goForward(); g = await settled(page); assert.equal(g.label, 'Reports'); assertAligned(g, 'forward');
                await page.goto(url('/preview?screen=teaching')); await ready(page); g = await settled(page); assertAligned(g, 'Teaching');
                await page.goto(url('/preview?screen=course-editor&item=c-intro')); await ready(page); g = await settled(page); assert.equal(g.label, 'Teaching', 'a child screen keeps its parent current'); assertAligned(g, 'child');
                await page.goto(url('/preview?screen=learner-home')); await ready(page); g = await settled(page); assertAligned(g, 'Learner Home');
                await page.goto(url('/courses')); await ready(page); g = await settled(page); assertAligned(g, 'Catalogue');
                await page.getByRole('link', { name: 'Introduction to Programming' }).click(); await page.getByRole('heading', { level: 1, name: 'Introduction to Programming' }).waitFor();
                g = await settled(page); assert.equal(g.label, 'Catalogue'); assertAligned(g, 'course detail');
                await page.screenshot({ path: path.join(dir, 'nav-reach-catalogue-1280.png'), clip: { x: 0, y: 0, width: 1280, height: 120 } });
            });
            await check('icon-only navigation at 1024 px keeps the reach under the active item; below 900 px it is not drawn', async () => {
                await page.setViewportSize({ width: 1024, height: 800 }); await page.goto(url('/preview?screen=admin-users')); await ready(page);
                assertAligned(await settled(page), '1024');
                await page.screenshot({ path: path.join(dir, 'nav-reach-admin-1024.png'), clip: { x: 0, y: 0, width: 1024, height: 110 } });
                await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
                assert.equal(await page.locator('header[data-canvas-reach]').count(), 0, 'no reach below 900 px');
                const size = await overflow(page); assert(size.scroll <= size.client);
            });
            await check('the reach is a real opening: the canvas shows through it seamlessly, and content scrolling under the bar shows through too', async () => {
                await page.setViewportSize({ width: 1280, height: 900 }); await page.goto(url('/preview?screen=my-courses')); await ready(page);
                const g = await settled(page); assertAligned(g, 'My courses');
                const cx = g.reachCentre, bottom = g.headerBottom;
                const [crest, above, shoulder, edge, below, seamLeft, seamRight] = await pixels(page, [[cx, bottom - 3], [cx, bottom - 18], [cx - 60, bottom - 3], [cx, bottom - 1], [cx, bottom + 1], [cx - 30, bottom - 0.5], [cx + 30, bottom - 0.5]]);
                const canvas = '246,246,247', ink = '10,11,15';
                assert.equal(crest, canvas, 'inside the bell: the canvas'); assert.equal(above, ink, 'above the crest: the bar');
                assert.equal(shoulder, ink, 'beside the bell: the bar'); assert.equal(edge, canvas, 'no seam where the opening meets the bar edge');
                assert.equal(below, canvas, 'below the bar: the same canvas'); assert.equal(seamLeft, seamRight, 'symmetric at the base');
                // Scroll so a white tile passes under the sticky bar: the opening now shows the tile, not a fixed colour.
                // (The catalogue is long enough to scroll a tile under the bar; the reach sits under "Catalogue".)
                await page.goto(url('/courses')); await ready(page); await page.locator('main article').first().waitFor();
                const cat = await settled(page); assertAligned(cat, 'Catalogue');
                const tileTop = await page.evaluate((x) => { const t = [...document.querySelectorAll('main article')].find((el) => { const r = el.getBoundingClientRect(); return r.left < x && r.right > x; }); return t ? t.getBoundingClientRect().top + scrollY : null; }, cat.reachCentre);
                assert(tileTop, 'a tile lies under the reach');
                await page.evaluate((y) => scrollTo(0, y), tileTop - cat.headerBottom + 44); await page.waitForTimeout(300);
                const g2 = await geometry(page);
                const [through] = await pixels(page, [[g2.reachCentre, g2.headerBottom - 3]]);
                assert.equal(through, '255,255,255', `the scrolled tile shows through the opening (${through})`);
                await page.screenshot({ path: path.join(dir, 'nav-reach-scrolled-1280.png'), clip: { x: Math.max(0, g2.reachCentre - 160), y: 0, width: 320, height: 120 } });
                await page.evaluate(() => scrollTo(0, 0));
            });
            await context.close();
        }

        // ── Brand lockup, preview notice and course marks (7 November 2026) ─
        {
            const lockup = (page) => page.evaluate(() => {
                const header = document.querySelector('header'), img = header.querySelector('img'), mark = header.querySelector('[data-wordmark]');
                const brand = img.closest('a') || img.parentElement, b = brand.getBoundingClientRect();
                // Every other control to the right of the lockup (the mobile menu button sits to its left).
                const after = [...header.querySelectorAll('a, button')].filter((el) => !brand.contains(el) && !el.contains(brand))
                    .map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.left >= b.left);
                return { bar: header.getBoundingClientRect().height, img: img.getBoundingClientRect().height, natural: img.naturalWidth,
                    text: parseFloat(getComputedStyle(mark).fontSize), brandRight: b.right, nextLeft: Math.min(...after.map((r) => r.left)) };
            });
            const { context, page } = await newPage({ viewport: { width: 1280, height: 900 } });
            await check('the header lockup is larger and proportional (40 px mark, 25 px wordmark; fixed 36 px and 32 px steps on phones, no viewport units) and never crowds the navigation', async () => {
                for (const [width, mark, bar] of [[1280, 40, 80], [1024, 40, 80], [600, 40, 80], [599, 36, 64], [390, 36, 64], [389, 32, 64], [375, 32, 64], [360, 32, 64]]) {
                    await page.setViewportSize({ width, height: 844 });
                    for (const route of ['/courses', '/preview?screen=learner-home', '/']) {
                        await page.goto(url(route)); await ready(page);
                        const l = await lockup(page);
                        assert.equal(l.img, mark, `${width} ${route}: mark ${JSON.stringify(l)}`); assert(l.natural > 0, `${route}: mark decoded`);
                        assert.equal(l.text, mark * 0.625, `${width} ${route}: wordmark ${JSON.stringify(l)}`);
                        assert.equal(l.bar, bar, `${width} ${route}: bar height unchanged`);
                        assert(l.brandRight + 8 <= l.nextLeft, `${width} ${route}: brand clear of the next control ${JSON.stringify(l)}`);
                        const size = await overflow(page); assert(size.scroll <= size.client, `${width} ${route}: no page overflow`);
                    }
                    await page.goto(url('/courses')); await ready(page);
                    await page.screenshot({ path: path.join(dir, `brand-lockup-${width}.png`), clip: { x: 0, y: 0, width, height: bar + 24 } });
                }
                await page.setViewportSize({ width: 1280, height: 900 });
            });
            await check('preview screens carry no preview chrome (no notice, switcher, index or reset button)', async () => {
                for (const screen of ['overview', 'my-courses', 'admin-overview', 'sign-in', 'forgot-password', 'quiz-attempt']) {
                    await page.goto(url(`/preview?screen=${screen}`)); await ready(page);
                    assert.equal(await page.locator('[aria-label="Design preview notice"], [aria-label="Preview workspace"]').count(), 0, `${screen}: no notice or switcher`);
                    for (const name of ['Reset sample data', 'Preview index', 'Simulate time running out']) assert.equal(await page.getByRole('button', { name, exact: true }).count(), 0, `${screen}: ${name}`);
                    assert.equal(await page.getByText('Design preview · Sample data.').count(), 0, `${screen}: no sample-data line`);
                    assert.equal(await page.locator('header svg[data-reach], header [data-canvas-reach] > svg').count(), 0, `${screen}: no painted reach shape`);
                }
                await page.goto(url('/preview?screen=my-courses')); await ready(page);
                await page.screenshot({ path: path.join(dir, 'preview-top-1280.png'), clip: { x: 0, y: 0, width: 1280, height: 260 } });
            });
            await check('the signed-in account avatar uses the shared deterministic pastel identity (D15-2)', async () => {
                await page.goto(url('/preview?screen=learner-home')); await ready(page);
                const avatar = await page.locator('header [data-monogram]').evaluate((el) => { const st = getComputedStyle(el); return { tone: el.dataset.monogram, bg: st.backgroundColor, image: st.backgroundImage, color: st.color, text: el.textContent }; });
                assert(['blue', 'aqua', 'green', 'sand', 'violet', 'coral'].includes(avatar.tone)); assert.equal(avatar.image, 'none'); assert.equal(avatar.color, 'rgb(21, 23, 28)'); assert(contrast(avatar.color.match(/[\d.]+/g).slice(0, 3).map(Number), avatar.bg.match(/[\d.]+/g).slice(0, 3).map(Number)) >= 4.5); assert.equal(avatar.text, 'L');
            });
            await check('course marks: one neutral container; selected artwork optically sized, otherwise a Deep Logo Blue code glyph; no per-course initials or gradient fallback', async () => {
                const marks = () => page.evaluate(() => [...document.querySelectorAll('[data-course-mark]')].map((el) => {
                    const c = el.getBoundingClientRect(), img = el.querySelector('img'), s = getComputedStyle(el);
                    return { kind: el.dataset.courseMark, bg: s.backgroundColor, image: s.backgroundImage, color: s.color, text: el.textContent, radius: s.borderRadius, w: c.width, h: c.height,
                        img: img ? { loaded: img.complete && img.naturalWidth > 0, w: img.getBoundingClientRect().width, h: img.getBoundingClientRect().height,
                            inside: img.getBoundingClientRect().bottom <= c.bottom + 0.5 && img.getBoundingClientRect().top >= c.top - 0.5 } : null };
                }));
                await page.goto(url('/preview?screen=overview')); await ready(page);
                const sample = await marks();
                assert.deepEqual(new Set(sample.map((m) => m.kind)), new Set(['c', 'cpp', 'csharp', 'generic', 'python', 'typescript']));
                const neutral = (m) => m.bg === 'rgb(246, 246, 247)' && m.image === 'none';
                const generic = (m) => m.kind === 'generic' && neutral(m) && m.color === 'rgb(6, 82, 196)' && m.text === '';
                for (const m of sample) {
                    assert(m.kind === 'generic' ? generic(m) : neutral(m), JSON.stringify(m)); assert.equal(m.w, m.h);
                    if (m.img) { assert(m.img.loaded, `${m.kind} decoded`); assert(m.img.inside, `${m.kind} stays inside its container`); }
                }
                // Colour is kept: render the 48 px marks and find both official Python hues and TypeScript blue.
                const hues = await page.evaluate(async () => {
                    const out = {};
                    for (const el of document.querySelectorAll('[data-course-mark="python"] img, [data-course-mark="typescript"] img')) {
                        const img = new Image(); img.src = el.src; await img.decode();
                        const c = document.createElement('canvas'); c.width = 96; c.height = 96; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 96, 96 * img.naturalHeight / img.naturalWidth);
                        const d = x.getImageData(0, 0, 96, 96).data; let blue = 0, yellow = 0;
                        for (let i = 0; i < d.length; i += 4) { const [r, g, b, a] = [d[i], d[i + 1], d[i + 2], d[i + 3]]; if (a < 200) continue; if (b > 150 && r < 90) blue++; if (r > 220 && g > 190 && b < 120) yellow++; }
                        out[el.closest('[data-course-mark]').dataset.courseMark] = { blue, yellow };
                    }
                    return out;
                });
                assert(hues.python.blue > 50 && hues.python.yellow > 50, `python colours ${JSON.stringify(hues)}`); assert(hues.typescript.blue > 1000, `typescript colour ${JSON.stringify(hues)}`);
                await page.locator('[aria-label="Course mark samples"]').screenshot({ path: path.join(dir, 'course-marks-1280.png') });
                // Catalogue doubles name no language, so no logo is guessed. The sample "Introduction to Programming"
                // (Python) shows the same mark in the Learner and Instructor workspaces; Learner home rows reuse it at 32 px.
                for (const [route, label, kinds, size] of [['/courses', 'catalogue', null, 48], ['/preview?screen=my-courses', 'my courses (sample)', ['python', 'generic', 'generic'], 48],
                    ['/preview?screen=teaching', 'teaching (sample)', ['python', 'generic'], 48], ['/preview?screen=learner-home', 'learner home rows (sample)', ['python', 'generic'], 32]]) {
                    await page.goto(url(route)); await ready(page);
                    const live = await marks(); assert(live.length > 0, `${label}: course marks shown`);
                    for (const m of live) { assert(neutral(m), `${label}: neutral container ${JSON.stringify(m)}`); assert.equal(m.w, size, label); }
                    if (kinds) assert.deepEqual(live.map((m) => m.kind), kinds, label);
                    else assert(live.every(generic), `${label}: ${JSON.stringify(live.map((m) => m.kind))}`);
                }
                await page.goto(url('/preview?screen=teaching')); await ready(page);
                await page.screenshot({ path: path.join(dir, 'course-marks-teaching-1280.png'), clip: { x: 0, y: 0, width: 1280, height: 600 } });
                await page.setViewportSize({ width: 390, height: 844 }); await page.goto(url('/courses')); await ready(page);
                const mobile = await marks(); assert(mobile.length > 0 && mobile.every((m) => m.w === 48 && generic(m)));
                await page.screenshot({ path: path.join(dir, 'course-marks-catalogue-390.png') });
            });
            await check('button hierarchy: graphite primary, outlined secondary, blue tertiary, red destructive, with hover, focus and disabled states', async () => {
                await page.setViewportSize({ width: 1280, height: 900 });
                await page.goto(url('/preview?screen=overview')); await ready(page);
                const style = (name) => page.getByRole('button', { name, exact: true }).first().evaluate((el) => { const s = getComputedStyle(el); return { bg: s.backgroundColor, color: s.color, border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`, outline: `${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor}` }; });
                const rest = { primary: await style('Primary action'), secondary: await style('Secondary'), tertiary: await style('Text link action'), danger: await style('Delete'), disabled: await style('Disabled') };
                assert.equal(rest.primary.bg, 'rgb(28, 30, 36)'); assert.equal(rest.primary.color, 'rgb(255, 255, 255)');
                assert.equal(rest.secondary.bg, 'rgb(255, 255, 255)'); assert.equal(rest.secondary.border, '1px solid rgb(228, 228, 231)'); assert.equal(rest.secondary.color, 'rgb(21, 23, 28)');
                assert.equal(rest.tertiary.bg, 'rgba(0, 0, 0, 0)'); assert.equal(rest.tertiary.color, 'rgb(8, 102, 242)');
                assert.equal(rest.danger.bg, 'rgb(180, 35, 24)'); assert.equal(rest.disabled.bg, 'rgb(238, 238, 240)');
                await page.getByRole('button', { name: 'Primary action', exact: true }).hover(); await page.waitForTimeout(200);
                assert.equal((await style('Primary action')).bg, 'rgb(42, 45, 53)', 'primary hover lightens to chrome-hover');
                await page.getByRole('button', { name: 'Secondary', exact: true }).hover(); await page.waitForTimeout(200);
                assert.equal((await style('Secondary')).bg, 'rgb(238, 238, 240)', 'secondary hover fills fill-150');
                await page.mouse.move(0, 0);
                await page.getByRole('button', { name: 'Secondary', exact: true }).focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
                assert.match((await style('Secondary')).outline, /^2px solid rgb\(8, 102, 242\)$/, 'keyboard focus keeps the 2 px Logo Blue ring');
                await page.locator('main').getByText('Primary action').scrollIntoViewIfNeeded();
                await page.locator('main').getByText('Primary action').locator('xpath=ancestor::*[contains(@class,"MuiPaper-root") or self::div][1]').screenshot({ path: path.join(dir, 'buttons-1280.png') }).catch(() => undefined);
            });
            await check('consistency fixes: flat map nodes, 4/6 dashes, one instructor mention, current bell, 240 px outline', async () => {
                await page.setViewportSize({ width: 1280, height: 900 });
                await page.goto(url('/preview?screen=mastery')); await ready(page); await page.locator('.react-flow__node').first().waitFor();
                const graph = await page.evaluate(() => ({
                    nodes: [...document.querySelectorAll('.react-flow__node button')].map((node) => getComputedStyle(node).boxShadow),
                    dashes: [...new Set([...document.querySelectorAll('.react-flow__edge-path')].map((edge) => getComputedStyle(edge).strokeDasharray))],
                }));
                assert(graph.nodes.some((shadow) => /inset/.test(shadow)) && !graph.nodes.some((shadow) => /0px 1px 2px/.test(shadow)), `resting nodes are flat with a hairline: ${JSON.stringify(graph.nodes)}`);
                assert(graph.dashes.includes('4px, 6px'), `edge dashes ${JSON.stringify(graph.dashes)}`);
                await page.goto(url('/preview?screen=course')); await ready(page);
                const spine = await page.locator('[data-path-line="dashed"]').first().evaluate((el) => getComputedStyle(el).backgroundImage);
                assert.match(spine, /4px.*10px/, `path line dash ${spine}`);
                await page.goto(url(`/courses/${primaryId}`)); await ready(page);
                assert.equal(await page.getByText('Instructor Demo', { exact: false }).count(), 1, 'instructor named once');
                await page.goto(url('/preview?screen=notifications')); await ready(page);
                assert.equal(await page.locator('header [aria-label^="Notifications"]').getAttribute('aria-current'), 'page');
                await page.setViewportSize({ width: 1536, height: 900 }); await page.goto(url('/preview?screen=lesson')); await ready(page);
                // The reading grid's first column is the outline: presentationTokens.outlineWidth (240 px).
                const grid = await page.evaluate(() => [...document.querySelectorAll('main div')].map((el) => getComputedStyle(el)).filter((st) => st.display === 'grid').map((st) => st.gridTemplateColumns).find((cols) => /^\d+px \d/.test(cols) && parseFloat(cols) < 500) ?? null);
                assert.match(String(grid), /^240px /, `lesson outline column ${grid}`);
                await page.setViewportSize({ width: 1280, height: 900 });
            });
            await context.close();
        }

        // ── Accessibility snapshots for review ──────────────────────────────
        {
            const { context, page } = await newPage();
            for (const [name, route] of [['catalogue', '/courses'], ['detail', `/courses/${primaryId}`], ['login', '/login'], ['register', '/register'], ['mastery', '/preview?screen=mastery'], ['quiz-attempt', '/preview?screen=quiz-attempt'], ['admin-users', '/preview?screen=admin-users']]) {
                await page.goto(url(route)); await ready(page);
                fs.writeFileSync(path.join(dir, `${name}.aria.yml`), await page.locator('body').ariaSnapshot());
            }
            await context.close();
        }
        await check('no uncaught page errors', async () => assert.deepEqual(errors, []));
        await check('no unexpected console errors', async () => assert.deepEqual(unexpectedConsole.slice(0, 20), []));
    } finally {
        await browser.close();
    }
    return result;
}


/** Build the actual shell with synthetic route descriptors outside tracked source. */
function createFE32Fixture(dist) {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'codemastery-fe32-fixture-'));
    try {
        fs.symlinkSync(path.join(frontendRoot, 'node_modules'), path.join(temp, 'node_modules'), 'dir');
        const source = String.raw`import React, { useState, useEffect, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, CssBaseline, Button, MenuItem } from '@mui/material';
import { BrowserRouter, useLocation, useNavigate } from 'react-router';
import { DashboardLayout, Page } from '__FRONTEND__/src/layouts/DashboardLayout';
import { AccountMenu, HeaderIconButton } from '__FRONTEND__/src/shared/components/AppHeader';
import { PresentationIcon } from '__FRONTEND__/src/shared/components/PresentationIcon';
import { roleNavigation, currentSection, notificationsAvailable } from '__FRONTEND__/src/routes/routePaths';
import { appTheme, ThemePreferenceContext, readStoredThemePreference, readSystemScheme, applyThemeScheme, resolveThemeScheme, writeStoredThemePreference } from '__FRONTEND__/src/app/theme/theme';
const paths:any = {
 Learner:['/home','/my-courses','/courses/:courseId/learn'],
 Instructor:['/teach','/teach/grading','/teach/grading/:submissionId','/teach/learners','/teach/courses/:courseId/learners'],
 Administrator:['/admin','/admin/users','/admin/courses','/admin/reports','/admin/audit']
};
const routes:any = [{path:'/courses'},{path:'/courses/:courseId'},...Object.entries(paths).map(([role,ps]:any)=>({handle:{roles:[role]},children:ps.map((path:string)=>({path}))})),{path:'/notifications',handle:{roles:['Learner','Instructor']}}];
function Shell(){
 const location=useLocation(),navigate=useNavigate();const query=new URLSearchParams(location.search);const role:any=query.get('role')||'Administrator';
 const long=query.get('name')!=='short';const name=long?'Alexandria Nguyễn Montgomery':'Alex Nguyen';
 const selected=currentSection(location.pathname,role,routes);
 const navItems=query.get('navigation')==='none'?[]:roleNavigation(role,routes).map(item=>({...item,icon:<PresentationIcon name={item.icon}/>}));
 const go=(path:string)=>navigate(path+location.search);
 return <DashboardLayout navItems={navItems} selectedNavId={selected} onNavSelect={go} brandHref={'/courses'+location.search} onBrandSelect={()=>go('/courses')}
  headerUtilities={notificationsAvailable(role,routes)?<HeaderIconButton label="Notifications" icon="bell" href={'/notifications'+location.search} current={selected==='/notifications'} onClick={(e:any)=>{e?.preventDefault();go('/notifications')}}/>:undefined}
  headerActions={<AccountMenu displayName={name} role={role} renderItems={close=><><MenuItem onClick={close}>Profile</MenuItem><MenuItem onClick={close}>Sign out</MenuItem></>}/>}
 ><Page><h1>Future-capacity fixture: {role}</h1><p>Actual reviewed shell; synthetic delivered-route descriptors and content. No production activation.</p><Button onClick={()=>go('/unmatched')}>Unmatched fixture route</Button></Page></DashboardLayout>
}
function Fixture(){
 const [preference,setPref]=useState(readStoredThemePreference),[systemScheme,setSystem]=useState(readSystemScheme);
 const scheme=resolveThemeScheme(preference,systemScheme);
 useLayoutEffect(()=>applyThemeScheme(scheme),[scheme]);
 useEffect(()=>{let m=matchMedia('(prefers-color-scheme: dark)');let h=()=>setSystem(readSystemScheme());m.addEventListener('change',h);return()=>m.removeEventListener('change',h)},[]);
 return <ThemePreferenceContext.Provider value={{preference,systemScheme,setPreference:(v:any)=>{setPref(v);writeStoredThemePreference(v)},previewPreference:null,setPreviewPreference:()=>{}}}><ThemeProvider theme={appTheme} defaultMode="light" storageManager={null} colorSchemeNode={null}><CssBaseline/><BrowserRouter><Shell/></BrowserRouter></ThemeProvider></ThemePreferenceContext.Provider>
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
`.replaceAll('__FRONTEND__', frontendRoot);
        fs.writeFileSync(path.join(temp, 'fixture.tsx'), source);
        fs.writeFileSync(path.join(temp, 'index.html'), fs.readFileSync(path.join(frontendRoot, 'index.html'), 'utf8').replace('/src/main.tsx', '/fixture.tsx'));
        const config = `import { defineConfig } from ${JSON.stringify(path.join(frontendRoot, 'node_modules/vite/dist/node/index.js'))};
import react from ${JSON.stringify(path.join(frontendRoot, 'node_modules/@vitejs/plugin-react/dist/index.js'))};
export default defineConfig({root:${JSON.stringify(temp)},plugins:[react()],publicDir:${JSON.stringify(path.join(frontendRoot, 'public'))},build:{outDir:${JSON.stringify(dist)},emptyOutDir:true}});`;
        fs.writeFileSync(path.join(temp, 'vite.config.mjs'), config);
        execFileSync(process.execPath, [path.join(frontendRoot, 'node_modules/vite/bin/vite.js'), 'build', '--config', path.join(temp, 'vite.config.mjs')], { cwd: frontendRoot, stdio: 'inherit' });
    } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}

/** B1-F01/F03: assert real rectangles and hit regions, not only document overflow. */
async function workspaceGeometry(page) {
    return page.evaluate(() => {
        const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
        const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
        const header = document.querySelector('header');
        const items = [...header.querySelectorAll('[data-nav-item]')].filter(visible);
        const brand = header.querySelector('[aria-label="CodeMastery home"]');
        const utilities = [...header.querySelectorAll('[aria-label^="Notifications"], [data-theme-control="button"], [data-account-menu]')].filter(visible);
        const controls = [brand, ...items, ...utilities].filter((e) => e && visible(e));
        const overlaps = [];
        for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
            const a = box(controls[i]), b = box(controls[j]);
            const width = Math.min(a.right, b.right) - Math.max(a.x, b.x), height = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
            if (width > .5 && height > .5) overlaps.push({ first: controls[i].getAttribute('aria-label') || controls[i].textContent, second: controls[j].getAttribute('aria-label') || controls[j].textContent, width, height });
        }
        const active = items.find((e) => e.getAttribute('aria-current') === 'page');
        const reach = header.dataset.reachX === undefined ? null : Number(header.dataset.reachX);
        const account = header.querySelector('[data-account-menu]');
        return {
            scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth,
            effectiveScheme: document.documentElement.dataset.colorScheme,
            frame: getComputedStyle(header).backgroundColor, fontsLoaded: document.fonts.check('16px "Google Sans Flex"'),
            overlaps, reachError: active && reach !== null ? reach + 44 - (box(active).x - box(header).x + box(active).width / 2) : null,
            reach, brand: brand && box(brand), utilities: utilities.map((e) => ({ name: e.getAttribute('aria-label'), box: box(e) })),
            account: account && { box: box(account), role: account.children[1]?.lastElementChild?.textContent,
                roleFits: account.children[1]?.lastElementChild?.scrollWidth <= account.children[1]?.lastElementChild?.clientWidth + 1 },
            items: items.map((e) => {
                const r = box(e);
                const points = [[r.x + 1, r.y + r.height / 2], [r.x + r.width / 2, r.y + r.height / 2], [r.right - 1, r.y + r.height / 2], [r.x + r.width / 2, r.y + 1], [r.x + r.width / 2, r.bottom - 1]];
                return { label: e.textContent.trim(), box: r, current: e.getAttribute('aria-current'), iconOnly: !!e.querySelector('.cm-visually-hidden'),
                    clipped: e.scrollWidth > e.clientWidth + 1, hits: points.map(([x, y]) => { const hit = document.elementFromPoint(x, y); return hit === e || e.contains(hit); }) };
            }),
        };
    });
}
function assertWorkspaceGeometry(measured, width) {
    assert(measured.scrollWidth <= measured.clientWidth + 1, 'horizontal document overflow');
    assert.equal(measured.frame, 'rgb(10, 11, 15)');
    assert(measured.fontsLoaded, 'font not loaded');
    assert.deepEqual(measured.overlaps, [], 'overlapping shell controls');
    if (width < 900) { assert.equal(measured.items.length, 0); assert.equal(measured.reach, null); return; }
    for (const item of measured.items) {
        assert(item.box.width >= 44 && item.box.height >= 44, `${item.label}: target below44x44`);
        assert(Math.abs(item.box.height - 44) <= .5, `${item.label}: pill height`);
        assert(item.hits.every(Boolean), `${item.label}: obstructed center/edge hit`);
        assert(!item.clipped, `${item.label}: clipped`);
        assert.equal(item.iconOnly, width < 1200 && item.current !== 'page', `${item.label}: responsive label`);
    }
    assert.equal(measured.items.filter((item) => item.current === 'page').length, 1);
    assert(measured.reachError !== null && Math.abs(measured.reachError) <= 1, 'reach alignment');
    if (measured.account) assert(measured.account.roleFits, 'account role clipped');
}

/** Focused FE32 regression mode; controlled APIs, actual production shell and a temporary full-capacity fixture. */
async function runFE32Engine(playwright, engine, baseUrl, fixtureUrl, selection = 'all') {
    const result = { engine, selection, version: null, passed: [], failed: [], notExercised: [], measurements: [] };
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); }
    catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version();
    const check = async (name, run) => {
        try { await run(); result.passed.push(name); console.log(`PASS [${engine}] ${name}`); }
        catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${String(error)}`); }
    };
    const ready = async (page) => { await page.locator('header').first().waitFor(); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300); };
    const longName = 'Alexandria Nguyễn Montgomery';
    try {
        for (const track of selection === 'focus' ? [] : ['production', 'future-fixture']) for (const role of track === 'production' ? ['Anonymous', 'Learner', 'Instructor', 'Administrator'] : ['Learner', 'Instructor', 'Administrator']) {
            for (const width of [360, 899, 900, 1199, 1200, 1440]) for (const preference of ['light', 'dark', 'system']) {
                const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: preference === 'system' ? 'dark' : 'light' });
                await context.addInitScript((value) => localStorage.setItem('codemastery.theme', value), preference);
                const api = createApi(); Object.assign(api.state, { role, displayName: longName, restore: role !== 'Anonymous' });
                await context.route('**/api/**', api.handle);
                const page = await context.newPage();
                const route = track === 'production' ? '/courses' : (role === 'Learner' ? '/home' : role === 'Instructor' ? '/teach' : '/admin');
                const name = `FE32 ${track} ${role} ${width} ${preference}`;
                await check(name, async () => {
                    await page.goto(new URL(route + (track === 'future-fixture' ? `?role=${role}` : ''), track === 'production' ? baseUrl : fixtureUrl).href);
                    await ready(page);
                    const measured = await workspaceGeometry(page);
                    result.measurements.push({ name, track, role, width, height: 900, preference, route, measured });
                    fs.writeFileSync(path.join(dir, `${track}-${role}-${width}-${preference}.json`), JSON.stringify(measured, null, 2));
                    if ([360, 900, 1200, 1440].includes(width) && preference === 'light') await page.screenshot({ path: path.join(dir, `${track}-${role}-${width}.png`) });
                    assertWorkspaceGeometry(measured, width);
                    assert.equal(measured.effectiveScheme, preference === 'light' ? 'light' : 'dark');
                    if (width < 900) {
                        await page.getByRole('button', { name: 'Toggle navigation' }).click();
                        await page.getByRole('radio', { name: 'Dark', exact: true }).scrollIntoViewIfNeeded();
                        assert(await page.getByRole('radio', { name: 'Dark', exact: true }).isVisible());
                        assert.equal(await page.locator('.MuiDrawer-paper [aria-current="page"]').count(), 1);
                        await page.keyboard.press('Escape');
                    }
                });
                await context.close();
            }
        }
        // Every possible active full-menu item, with both short and long names, at the capacity boundaries.
        for (const role of selection === 'focus' ? [] : ['Instructor', 'Administrator']) for (const width of [900, 1200]) for (const displayName of ['short', 'long']) {
            const context = await browser.newContext({ viewport: { width, height: 900 } }), page = await context.newPage();
            try {
                await page.goto(new URL(`${role === 'Instructor' ? '/teach' : '/admin'}?role=${role}&name=${displayName}`, fixtureUrl).href); await ready(page);
                const labels = await page.locator('header nav a').allTextContents();
                for (const label of labels) await check(`FE32 active capacity ${role} ${width} ${displayName} ${label}`, async () => {
                    const link = page.locator('header nav').getByRole('link', { name: label, exact: true });
                    await link.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
                    const measured = await workspaceGeometry(page); assertWorkspaceGeometry(measured, width);
                    result.measurements.push({ name: `active ${role} ${width} ${displayName} ${label}`, track: 'future-fixture', role, width, displayName, measured });
                });
            } finally { await context.close(); }
        }
        // The actual owned-Course route, with a held GET; a fixture heading cannot satisfy these checks.
        for (const scenario of ['delayed', 'user-focus', 'user-input', 'navigation-away', 'session-replacement', 'background-refresh']) {
            await check(`FE32 route focus ${scenario}`, async () => {
                const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
                const api = createApi(); Object.assign(api.state, { role: 'Instructor', displayName: longName, restore: true });
                await context.route('**/api/**', api.handle);
                let hold = true, acknowledgeRead;
                let readStarted = new Promise((done) => { acknowledgeRead = done; });
                const heldReads = new Set();
                const release = () => { hold = false; for (const done of heldReads) done(); heldReads.clear(); };
                const armRead = () => { hold = true; readStarted = new Promise((done) => { acknowledgeRead = done; }); };
                const waitForRead = async () => {
                    let timeout;
                    try {
                        await Promise.race([readStarted, new Promise((_, reject) => {
                            timeout = setTimeout(() => reject(new Error('owned Course GET did not start')), 7000);
                        })]);
                    } finally { clearTimeout(timeout); }
                };
                let course = { id: primaryId, title: 'Delayed owned Course', description: 'Synthetic Course for focus regression.', publicationStatus: 'hidden', prerequisiteDescription: null, chapters: [] };
                await context.route('**/api/instructor/courses**', async (route) => {
                    const p = new URL(route.request().url()).pathname;
                    if (p === '/api/instructor/courses') return route.fulfill(ok({ content: [{ id: primaryId, title: course.title, description: course.description, publicationStatus: 'hidden' }], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
                    if (p.endsWith('/skill-graph')) return route.fulfill(ok({ courseId: primaryId, skills: [], prerequisites: [], mappings: [] }));
                    if (p === `/api/instructor/courses/${primaryId}`) {
                        if (route.request().method() === 'PUT') { course = { ...course, ...route.request().postDataJSON() }; return route.fulfill(ok(course)); }
                        if (hold) await new Promise((done) => { heldReads.add(done); acknowledgeRead(); });
                        return route.fulfill(ok(course)).catch(() => undefined);
                    }
                    return route.fallback();
                });
                const page = await context.newPage(); page.setDefaultTimeout(7000);
                try {
                    await page.goto(new URL('/teach', baseUrl).href); await page.getByRole('link', { name: new RegExp(course.title) }).click();
                    // The route handler acknowledges its held request; no polling or timing guess.
                    await waitForRead();
                    const account = page.getByRole('button', { name: /^Account menu/ });
                    if (scenario === 'user-focus' || scenario === 'user-input') {
                        await account.focus();
                        if (scenario === 'user-input') await page.keyboard.press('ArrowDown');
                    }
                    if (scenario === 'navigation-away') { await page.locator('header nav').getByRole('link', { name: 'Catalogue', exact: true }).click(); await ready(page); }
                    if (scenario === 'session-replacement') {
                        api.state.role = 'Learner'; api.state.sessionId = '00000000-0000-4000-8000-000000000099';
                        // BroadcastChannel does not deliver to its sender, so send from a second document.
                        const peer = await context.newPage(); await peer.goto(new URL('/preview', baseUrl).href);
                        await peer.evaluate(() => { const channel = new BroadcastChannel('codemastery-auth'); channel.postMessage({ type: 'signed-in' }); channel.close(); }); await peer.close();
                        await page.getByRole('heading', { name: "You don't have access to this page" }).waitFor();
                    }
                    release();
                    if (scenario === 'navigation-away' || scenario === 'session-replacement') {
                        await page.waitForTimeout(100); assert.equal(await page.getByRole('heading', { name: course.title, exact: true }).count(), 0);
                    } else {
                        const heading = page.getByRole('heading', { name: course.title, exact: true }); await heading.waitFor();
                        const focused = await heading.evaluate((e) => e === document.activeElement);
                        assert.equal(focused, scenario === 'delayed' || scenario === 'background-refresh');
                        if (scenario === 'background-refresh') {
                            await page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Settings', exact: true }).click();
                            const description = page.getByLabel('Description');
                            await description.fill('Acknowledged description');
                            armRead();
                            await page.getByRole('button', { name: 'Save changes', exact: true }).click();
                            await page.getByText('Settings saved. Refreshing course…', { exact: true }).waitFor();
                            await waitForRead();
                            await description.fill('Ongoing unsaved input');
                            release();
                            await page.waitForTimeout(150);
                            assert(await description.evaluate((e) => e === document.activeElement), 'background GET stole input focus');
                            assert.equal(await description.inputValue(), 'Ongoing unsaved input');
                        }
                    }
                    await page.screenshot({ path: path.join(dir, `focus-${scenario}.png`) });
                } finally { release(); await context.close(); }
            });
        }
    } finally { await browser.close(); }
    return result;
}

/** FE28: production notifications only, controlled REST doubles; backend evidence is separate. */
async function runFE28Engine(playwright, engine, baseUrl) {
    const result = { engine, version: null, passed: [], failed: [], measurements: [], notExercised: ['Real browser-to-backend delivery', 'VoiceOver/NVDA and physical devices'] };
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); }
    catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version();
    const check = async (name, run) => {
        try { await run(); result.passed.push(name); console.log(`PASS [${engine}] ${name}`); }
        catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${String(error)}`); }
    };
    const fixtures = () => Array.from({ length: 23 }, (_, index) => {
        const date = new Date(); date.setDate(date.getDate() - (index < 2 ? 0 : index < 4 ? 1 : 7));
        return { id: `00000000-0000-3000-8000-${String(index + 1).padStart(12, '0')}`, read: false, createdAt: date.toISOString(),
            message: index === 0 ? `<b>Plain text</b>\n${'W'.repeat(180)} in "Course".` : `Notification ${index + 1} in "Programming".` };
    });
    const open = async (preference = 'light', width = 1280, role = 'Learner') => {
        const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: 'dark' });
        await context.addInitScript((value) => localStorage.setItem('codemastery.theme', value), preference);
        const page = await context.newPage(), api = createApi(); api.state.role = role; api.state.notifications = fixtures();
        await page.route('**/api/**', api.handle);
        await page.goto(new URL('/login', baseUrl).href);
        await page.locator('input[name="email"]').fill('synthetic@example.com'); await page.locator('input[name="password"]').fill('synthetic-password');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await page.waitForURL((url) => url.pathname !== '/login');
        return { context, page, api };
    };
    const ready = async (page) => { await page.locator('#notification-results').waitFor(); await page.waitForFunction(() => document.querySelector('#notification-results')?.getAttribute('aria-busy') === 'false'); await page.evaluate(() => document.fonts.ready); };
    try {
        await check('production journey: count-only shell, explicit reads, pagination, Unread and concurrent mark-all', async () => {
            const { context, page, api } = await open();
            try {
                await page.getByRole('link', { name: 'Notifications, 23 unread', exact: true }).waitFor();
                assert(!api.state.requests.some((value) => /GET \/api\/me\/notifications\?/.test(value)), 'Bell mounted without fetching a list');
                await page.getByRole('link', { name: 'Notifications, 23 unread', exact: true }).click(); await ready(page);
                assert.equal(await page.locator('h1').textContent(), 'Notifications');
                assert.equal(await page.locator('header [aria-current="page"]').getAttribute('href'), '/notifications');
                assert.equal(api.state.requests.filter((value) => value.startsWith('PUT ')).length, 0);
                assert.equal(await page.locator('#notification-results li').count(), 20);
                assert.equal(await page.locator('#notification-results a, #notification-results b').count(), 0);
                assert.equal(await page.locator('#notification-results li p').first().evaluate((node) => getComputedStyle(node).fontSize), '18px');
                await page.getByRole('button', { name: 'Go to page 2', exact: true }).click(); await ready(page);
                assert.equal(await page.locator('#notification-results li').count(), 3);
                await page.getByRole('button', { name: 'Unread', exact: true }).click(); await ready(page);
                assert(api.state.requests.some((value) => value.includes('unreadOnly=true&page=0&size=20')));
                await page.getByRole('button', { name: 'Mark as read', exact: true }).first().click();
                await page.getByRole('link', { name: 'Notifications, 22 unread', exact: true }).waitFor(); await ready(page);
                api.state.newAfterMarkAll = { id: '00000000-0000-3000-8000-999999999999', read: false, message: 'Concurrent new notification', createdAt: new Date().toISOString() };
                await page.getByRole('button', { name: 'Mark all as read', exact: true }).click();
                await page.getByText('Marked 22 notifications as read.', { exact: true }).waitFor();
                await page.getByRole('link', { name: 'Notifications, 1 unread', exact: true }).waitFor(); await ready(page);
                assert.equal(await page.locator('#notification-results li').count(), 1);
                await page.getByRole('button', { name: 'All', exact: true }).click(); await ready(page);
                assert.equal(await page.locator('#notification-results li p').nth(1).evaluate((node) => getComputedStyle(node).fontSize), '16px');
                api.state.fail.set('/me/notifications/unread-count', 500);
                await page.locator('header a[href="/courses"]').click();
                await page.getByRole('link', { name: 'Notifications', exact: true }).waitFor();
                assert.equal(await page.locator('header [aria-label*="unread"]').count(), 0);
                assert.equal(await page.locator('[role="alert"]').count(), 0);
            } finally { await context.close(); }
        });
        for (const preference of ['light', 'dark', 'system']) for (const width of [360, 768, 1024, 1280, 1440]) {
            await check(`${preference} ${width}px: reflow, grouping, roles, keyboard and visible focus`, async () => {
                const { context, page } = await open(preference, width);
                try {
                    await page.locator('header a[href="/notifications"]').click(); await ready(page);
                    const overflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: innerWidth, scheme: document.documentElement.dataset.colorScheme }));
                    assert(overflow.scroll <= width + 1, JSON.stringify(overflow));
                    assert.equal(overflow.scheme, preference === 'system' ? 'dark' : preference);
                    assert.deepEqual(await page.locator('#notification-results h2').allTextContents(), ['Today', 'Yesterday', new Date(Date.now() - 7 * 86400000).toLocaleDateString('en-US', { dateStyle: 'medium' })]);
                    const button = page.getByRole('button', { name: 'Unread', exact: true });
                    await page.getByRole('button', { name: 'All', exact: true }).focus(); await page.keyboard.press('ArrowRight');
                    await ready(page); assert.equal(await button.getAttribute('aria-pressed'), 'true');
                    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Unread');
                    const focus = await button.evaluate((node) => ({ outline: getComputedStyle(node).outlineStyle, width: getComputedStyle(node).outlineWidth, focus: node.matches(':focus-visible') }));
                    assert(focus.focus && focus.outline !== 'none' && parseFloat(focus.width) >= 2, JSON.stringify(focus));
                    const targets = await page.locator('#notification-results button').first().boundingBox(); assert(targets && targets.width >= 44 && targets.height >= 44);
                    const colors = await page.evaluate(sampleText); const low = colors.filter((item) => contrast(item.color, item.bg) < (item.large ? 3 : 4.5)); assert.equal(low.length, 0, JSON.stringify(low));
                    if (width >= 1024) {
                        const order = await page.locator('header :is(a,button)[aria-label]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')).filter((value) => /^(Notifications|Theme|Account menu)/.test(value)));
                        assert(/^Theme/.test(order[0]) && /^Notifications/.test(order[1]) && /^Account menu/.test(order[2]), JSON.stringify(order));
                    }
                    await page.screenshot({ path: path.join(dir, `notifications-${preference}-${width}.png`), fullPage: true });
                    result.measurements.push({ preference, width, overflow, focus });
                } finally { await context.close(); }
            });
        }
        await check('320px, System OS change, error/retry, zero-count disabling and preview isolation', async () => {
            const { context, page, api } = await open('system', 320);
            try {
                await page.locator('header a[href="/notifications"]').click(); await ready(page);
                await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'light');
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
                api.state.fail.set('/me/notifications', 500); await page.getByRole('button', { name: 'Unread', exact: true }).click();
                await page.getByRole('heading', { name: "Couldn't load notifications" }).waitFor(); api.state.fail.delete('/me/notifications');
                await page.getByRole('button', { name: 'Try again', exact: true }).click(); await ready(page);
                await page.getByRole('button', { name: 'Mark all as read', exact: true }).click(); await page.getByText('Marked 23 notifications as read.', { exact: true }).waitFor();
                assert(await page.getByRole('button', { name: 'Mark all as read', exact: true }).isDisabled());
                api.state.requests.length = 0;
                await page.goto(new URL('/preview?screen=notifications', baseUrl).href); await page.locator('h1').filter({ hasText: 'Notifications' }).waitFor();
                assert.equal(api.state.requests.length, 0); assert.equal(await page.locator('#notification-results a').count(), 0);
            } finally { await context.close(); }
        });
        for (const role of ['Instructor', 'Administrator']) await check(`${role} production role boundary`, async () => {
            const { context, page, api } = await open('light', 1280, role);
            try {
                if (role === 'Instructor') { await page.locator('header a[href="/notifications"]').click(); await ready(page); assert.equal(await page.locator('h1').textContent(), 'Notifications'); }
                else { assert.equal(await page.locator('header a[href="/notifications"]').count(), 0); api.state.restore = true; api.state.requests.length = 0; await page.goto(new URL('/notifications', baseUrl).href); await page.getByRole('heading', { name: "You don't have access to this page" }).waitFor(); assert(!api.state.requests.some((value) => value.includes('/me/notifications'))); }
            } finally { await context.close(); }
        });
    } finally { await browser.close(); }
    return result;
}

/** Targeted FE28 independent-finding regressions, production build and controlled REST doubles. */
async function runFE28RemediationEngine(playwright, engine, baseUrl) {
    const result = { engine, version: null, passed: [], failed: [], measurements: [], focus: [], console: [], pageErrors: [], notExercised: ['Real backend (unchanged transport)', 'Screen readers, native zoom and physical devices'] };
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); }
    catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version();
    const baseline = args.includes('--reproduce');
    const notice = (n) => ({ id: `00000000-0000-3000-8000-${String(n).padStart(12, '0')}`, message: `Remediation notification ${n}`, read: false, createdAt: new Date().toISOString() });
    let serial = 0;
    const check = async (name, run) => {
        if (flag('case', '') && !name.includes(flag('case', ''))) { (result.skipped ??= []).push(name); return; }
        try { await run(); result.passed.push(name); console.log(`PASS [${engine}] ${name}`); }
        catch (error) { result.failed.push({ name, error: String(error), stack: error.stack }); console.log(`FAIL [${engine}] ${name}: ${error}`); }
    };
    const fresh = async ({ width = 1280, preference = 'light', role = 'Learner', count = undefined, size = 23 } = {}) => {
        const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: 'dark' });
        // A native modified click first opens an opaque about:blank document.
        await context.addInitScript((value) => { if (location.protocol === 'http:' || location.protocol === 'https:') localStorage.setItem('codemastery.theme', value); }, preference);
        await context.tracing.start({ screenshots: true, snapshots: true });
        const api = createApi(); api.state.role = role; api.state.notifications = Array.from({ length: size }, (_, i) => notice(i + 1));
        const page = await context.newPage(); page.setDefaultTimeout(7000);
        const diagnostics = (tab) => {
            tab.on('pageerror', (error) => result.pageErrors.push(String(error)));
            tab.on('console', (message) => { if (message.type() === 'error') result.console.push(message.text()); });
            tab.on('response', (response) => { if (response.status() >= 400) (result.httpErrors ??= []).push({ status: response.status(), path: new URL(response.url()).pathname }); });
        };
        diagnostics(page); context.on('page', diagnostics);
        await context.route('**/api/**', api.handle);
        const countState = { value: count };
        await page.route('**/api/me/notifications/unread-count', (route) => countState.value === undefined ? route.fallback()
            : countState.value === null ? route.fulfill(problem(500, 'Synthetic count failure', '/api/me/notifications/unread-count')) : route.fulfill(ok({ unreadCount: countState.value })));
        await page.route(/\/api\/instructor\/courses(?:\?.*)?$/, (route) => route.fulfill(ok({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })));
        await page.goto(new URL('/login', baseUrl).href);
        await page.locator('input[name="email"]').fill('synthetic@example.com'); await page.locator('input[name="password"]').fill('synthetic-password');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click(); await page.waitForURL((url) => url.pathname !== '/login');
        // Successful ADR014 sign-in also installs a refresh-cookie session in a real browser.
        api.state.restore = true;
        await page.evaluate(() => document.fonts.ready);
        return { context, page, api, countState, close: async (label) => { await context.tracing.stop({ path: path.join(dir, `${++serial}-${label}.zip`) }); await context.close(); } };
    };
    const ready = async (page) => { await page.locator('#notification-results').waitFor(); await page.waitForFunction(() => document.querySelector('#notification-results')?.getAttribute('aria-busy') === 'false'); };
    const open = async (page) => { await page.locator('header a[href="/notifications"]').click(); await ready(page); };
    const shot = (page, label) => page.screenshot({ path: path.join(dir, `${label}.png`), fullPage: true });
    const focused = (page) => page.evaluate(() => { const el = document.activeElement, style = getComputedStyle(el); return { tag: el.tagName, id: el.id, label: el.getAttribute('aria-label'), text: el.textContent.slice(0, 100), visible: el.matches(':focus-visible'), outline: style.outlineStyle, outlineWidth: style.outlineWidth }; });
    // Holds the next authoritative list read; release before closing the context even on assertion failure.
    const holdList = async (page) => {
        let release, started; const wait = new Promise((resolve) => { release = resolve; }), hit = new Promise((resolve) => { started = resolve; });
        const handler = async (route) => { started(); await wait; await route.fallback().catch(() => undefined); };
        await page.route('**/api/me/notifications?*', handler, { times: 1 });
        return { release, hit };
    };
    const holdCount = async (page) => {
        let release;
        const wait = new Promise((resolve) => { release = resolve; });
        const hit = page.waitForRequest('**/api/me/notifications/unread-count');
        await page.route('**/api/me/notifications/unread-count', async (route) => { await wait; await route.fallback().catch(() => undefined); }, { times: 1 });
        return { release, hit };
    };
    const keyboardFocus = async (page, target) => {
        await target.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
        assert(await target.evaluate((node) => node === document.activeElement), 'keyboard traversal reaches the intended control');
    };
    try {
        if (!baseline) await check('IR-FE28-D01 focused bell survives delayed count transitions and reconciliation', async () => {
            const x = await fresh({ width: 360, size: 999 }); const { page, api } = x; let hold;
            const verify = async (original, count, flow) => {
                await page.getByRole('link', { name: count ? `Notifications, ${count} unread` : 'Notifications', exact: true }).waitFor();
                const bell = page.locator('header a[href="/notifications"]');
                const same = await bell.evaluate((node, old) => node === old && old.isConnected, original), focus = await focused(page);
                result.focus.push({ scenario: 'IR-FE28-D01', flow, count, same, ...focus });
                assert(same && focus.tag === 'A' && focus.label === (count ? `Notifications, ${count} unread` : 'Notifications'), JSON.stringify(focus));
                assert(focus.visible && focus.outline !== 'none', 'asynchronous count updates preserve the visible bell focus');
                assert.equal(await bell.getAttribute('aria-current'), new URL(page.url()).pathname === '/notifications' ? 'page' : null);
                await page.keyboard.press('Tab'); assert.match((await focused(page)).label, /^Account menu,/, 'Tab continues to the next utility, without repeating the bell');
                await original.dispose();
            };
            try {
                // Settle bootstrap before installing a one-shot hold for the next supported refresh.
                await page.getByRole('link', { name: 'Notifications, 999 unread', exact: true }).waitFor();
                for (const count of [1000, 999, 1000, 0, 1000, null, 1000, 1001, 1100]) {
                    if (count === null) api.state.fail.set('/me/notifications/unread-count', 500);
                    else api.state.notifications = Array.from({ length: count }, (_, i) => notice(i + 1));
                    hold = await holdCount(page);
                    await page.locator(new URL(page.url()).pathname === '/notifications' ? 'header a[aria-label="CodeMastery home"]' : 'header a[href="/notifications"]').click();
                    await hold.hit; await page.waitForFunction(() => document.activeElement?.tagName === 'H1');
                    const bell = page.locator('header a[href="/notifications"]'); await keyboardFocus(page, bell);
                    const original = await bell.elementHandle(); hold.release(); await verify(original, count, 'route refresh');
                    api.state.fail.delete('/me/notifications/unread-count');
                }
                await ready(page); hold = await holdCount(page);
                await keyboardFocus(page, page.getByRole('button', { name: 'Mark all as read', exact: true })); await page.keyboard.press('Space');
                await hold.hit; await ready(page);
                const bell = page.locator('header a[href="/notifications"]'); await keyboardFocus(page, bell);
                const original = await bell.elementHandle(); hold.release(); await verify(original, 0, 'mark-all reconciliation');
                assert.equal(api.state.requests.filter((request) => request.startsWith('PUT ')).length, 1, 'one explicit mutation, no replay');
                await shot(page, 'D01-after-count-reconciliation');
            } finally { hold?.release(); await x.close('D01-count-focus'); }
        });
        if (!baseline) await check('IR-FE28-D02 compact Home has a 44px target and operable edges', async () => {
            for (const role of ['Learner', 'Instructor']) for (const preference of ['light', 'dark']) {
                const x = await fresh({ width: 360, role, preference, count: 1000 });
                try {
                    await x.page.getByRole('link', { name: 'Notifications, 1000 unread', exact: true }).waitFor();
                    for (const width of [320, 360, 389, 390, 400]) {
                        await x.page.setViewportSize({ width, height: 900 }); await open(x.page);
                        const geometry = await x.page.getByRole('link', { name: 'CodeMastery home', exact: true }).evaluate((home) => {
                            const r = home.getBoundingClientRect(), point = { x: r.x + r.width / 2, y: r.y + 1 };
                            return { x: r.x, y: r.y, width: r.width, height: r.height, point, hit: document.elementFromPoint(point.x, point.y)?.closest('a') === home };
                        });
                        result.measurements.push({ track: 'home-target', role, preference, width, count: 1000, home: geometry });
                        assert(geometry.width >= 44 && geometry.height >= 44 && geometry.hit, JSON.stringify(geometry));
                        await x.page.mouse.click(geometry.point.x, geometry.point.y);
                        await x.page.waitForURL((url) => url.pathname === (role === 'Learner' ? '/home' : '/teach'));
                        if (width === 360) await x.page.locator('header').first().screenshot({ path: path.join(dir, `D02-${role}-${preference}-360.png`) });
                    }
                } finally { await x.close(`D02-home-${role}-${preference}`); }
            }
        });
        const themes = baseline ? ['light'] : ['light', 'dark', 'system'];
        for (const role of baseline ? ['Learner'] : ['Learner', 'Instructor']) for (const preference of themes) {
            await check(`IR-FE28-01 ${role} ${preference}: count geometry, hit testing and native navigation`, async () => {
                const x = await fresh({ width: 360, preference, role, count: 100000 }); const { page, countState } = x;
                const problems = [];
                try {
                    const counts = baseline ? [100000] : [0, 1, 9, 99, 999, 99999, 100000, 123456789, 2147483647, Number.MAX_SAFE_INTEGER, null];
                    for (const width of baseline ? [360] : [320, 360, 390, 400, 599, 600, 768, 899, 900, 901, 1024, 1199, 1200, 1201, 1280, 1440]) {
                        await page.setViewportSize({ width, height: 900 });
                        // Full count matrix on narrow screens; breakpoint and desktop stress/zero/unknown fixtures.
                        for (const count of counts.filter((n) => width <= 400 || [0, 100000, Number.MAX_SAFE_INTEGER, null].includes(n))) {
                            countState.value = count;
                            await page.getByRole('link', { name: 'CodeMastery home', exact: true }).click();
                            const bell = page.locator('header a[href="/notifications"]');
                            await page.getByRole('link', { name: count ? `Notifications, ${count} unread` : 'Notifications', exact: true }).waitFor();
                            await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                            const measurement = await bell.evaluate((el) => {
                                const rect = (node) => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
                                const b = el.querySelector('span[aria-hidden]') || el.closest('[data-wide-header-badge]')?.querySelector(':scope > span[aria-hidden]'), badge = b && rect(b), target = rect(el), home = document.querySelector('header a[aria-label="CodeMastery home"]');
                                const neighbors = [...el.closest('header').querySelectorAll('a,button')].filter((n) => n !== el && n.getBoundingClientRect().width > 0).map((n) => ({ name: n.getAttribute('aria-label') || n.textContent, rect: rect(n) }));
                                const collisions = badge ? neighbors.filter(({ rect: r }) => Math.min(r.right, badge.right) - Math.max(r.x, badge.x) > .5 && Math.min(r.bottom, badge.bottom) - Math.max(r.y, badge.y) > .5) : [];
                                const collision = collisions[0], point = collision && { x: (Math.max(collision.rect.x, badge.x) + Math.min(collision.rect.right, badge.right)) / 2, y: (Math.max(collision.rect.y, badge.y) + Math.min(collision.rect.bottom, badge.bottom)) / 2 };
                                const text = b && document.createRange(); if (text) text.selectNodeContents(b);
                                return { target, badge, badgeText: b?.textContent, textWidth: text?.getBoundingClientRect().width, home: rect(home), collisions, point, hit: point && document.elementFromPoint(point.x, point.y)?.closest('a')?.getAttribute('href'), scroll: document.documentElement.scrollWidth, width: innerWidth, scheme: document.documentElement.dataset.colorScheme,
                                    order: [...el.closest('header').querySelectorAll(':is(a,button)[aria-label]')].map((n) => n.getAttribute('aria-label')).filter((name) => /^(Notifications|Theme|Account menu)/.test(name)) };
                            });
                            const receipt = { role, preference, count, width, ...measurement }; result.measurements.push(receipt);
                            assert(measurement.target.width >= 44 && measurement.target.height >= 44, '44px bell target');
                            assert(/^Account menu/.test(measurement.order.at(-1)), 'account remains last');
                            if (width >= 900) assert(/^Theme/.test(measurement.order[0]) && /^Notifications/.test(measurement.order[1]), 'Theme precedes bell and account');
                            else assert(/^Notifications/.test(measurement.order[0]), 'mobile keeps Theme in the drawer');
                            assert.equal(measurement.scheme, preference === 'system' ? 'dark' : preference);
                            assert.equal(measurement.badgeText ?? null, count ? String(count) : null, 'exact visible count; zero/unknown hidden');
                            if (measurement.badge) {
                                assert(measurement.badge.x >= 0 && measurement.badge.right <= width + .5, 'badge inside viewport');
                                assert(measurement.textWidth <= measurement.badge.width, 'digits not clipped');
                            }
                            assert(measurement.scroll <= width + 1, 'no horizontal overflow');
                            if (measurement.collisions.length) {
                                await shot(page, `before-collision-${width}-${count}`);
                                await page.mouse.click(measurement.point.x, measurement.point.y);
                                await page.waitForURL('**/notifications'); receipt.collisionClickPath = new URL(page.url()).pathname;
                                problems.push(receipt); continue;
                            }
                            // Click the historical collision side of Home, not just its centre.
                            const home = measurement.home;
                            await page.mouse.click(home.right - 3, home.y + Math.min(11, home.height / 2));
                            await page.waitForURL((url) => url.pathname === (role === 'Learner' ? '/home' : '/teach'));
                            receipt.homeClickPath = new URL(page.url()).pathname;
                            await bell.click(); await ready(page); receipt.bellClickPath = new URL(page.url()).pathname;
                            assert.equal(await bell.getAttribute('aria-current'), 'page');
                            if ([320, 360, 1280].includes(width) && count === 100000) await shot(page, `header-${role}-${preference}-${width}`);
                        }
                    }
                    assert.equal(problems.length, 0, JSON.stringify(problems));
                    if (preference === 'system' && !baseline) { await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'light'); }
                } finally { await x.close(`header-${role}-${preference}`); }
            });
        }
        if (!baseline) await check('supplemental header containment and glyph at breakpoint boundaries', async () => {
            for (const role of ['Learner', 'Instructor']) for (const preference of ['light', 'dark']) {
                const x = await fresh({ role, preference, width: 320, count: Number.MAX_SAFE_INTEGER });
                try {
                    await x.page.getByRole('link', { name: `Notifications, ${Number.MAX_SAFE_INTEGER} unread`, exact: true }).waitFor();
                    for (const width of [320, 360, 390, 400, 599, 600, 899, 900, 901, 1199, 1200, 1201, 1280, 1440]) {
                        await x.page.setViewportSize({ width, height: 900 });
                        await x.page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                        const geometry = await x.page.locator('header a[href="/notifications"]').evaluate((button) => {
                            const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
                            const intersects = (a,b) => Math.min(a.right,b.right)-Math.max(a.x,b.x) > .5 && Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y) > .5;
                            const wrapper = button.closest('[data-wide-header-badge]'), badge = wrapper.querySelector(':scope > span[aria-hidden]'), b = rect(badge), target = rect(button), glyph = rect(button.querySelector('svg'));
                            const neighbors = [...button.closest('header').querySelectorAll('a,button')].filter((n) => n !== button && n.getBoundingClientRect().width > 0).map((n) => ({ name: n.getAttribute('aria-label') || n.textContent, rect: rect(n) }));
                            const points = [b.x+1,b.right-1].map((x) => ({ x, y: (b.y+b.bottom)/2 }));
                            return { badge: b, target, glyph, wrapper: rect(wrapper), neighbors, collisions: neighbors.filter((n) => intersects(n.rect,b) || intersects(n.rect,target)), glyphCollision: intersects(b,glyph), hitEdges: points.map((p) => document.elementFromPoint(p.x,p.y)?.closest('a,button')?.getAttribute('aria-label') ?? null), scroll: document.documentElement.scrollWidth, width: innerWidth, glyphVisibility: getComputedStyle(button.querySelector('svg')).visibility };
                        });
                        result.measurements.push({ track: 'containment', role, preference, width, count: Number.MAX_SAFE_INTEGER, ...geometry });
                        assert.equal(geometry.collisions.length, 0, JSON.stringify(geometry));
                        assert(!geometry.glyphCollision && geometry.glyphVisibility === 'visible', 'full count cannot cover the bell glyph');
                        assert(geometry.badge.x >= geometry.wrapper.x && geometry.badge.right <= geometry.wrapper.right+.5 && geometry.badge.y >= 0, 'badge contained in reserved space and header');
                        assert(geometry.wrapper.right <= width+.5 && geometry.scroll <= width+1, 'reserved utility fits the viewport');
                        assert(geometry.hitEdges.every((name) => name === null || name.startsWith('Notifications')), 'badge edges do not hit a neighbour');
                        for (const neighbor of geometry.neighbors) assert(neighbor.rect.x >= -.5 && neighbor.rect.right <= width+.5, JSON.stringify(neighbor));
                        if ([320,360,1280].includes(width)) await x.page.locator('header').first().screenshot({ path: path.join(dir, `header-stress-${role}-${preference}-${width}.png`) });
                    }
                } finally { await x.close(`containment-${role}-${preference}`); }
            }
        });
        if (!baseline) await check('supplemental Instructor native modified click and dirty-editor interception', async () => {
            const x = await fresh({ role: 'Instructor', width: 360, count: 100000 });
            try {
                await x.page.locator('main header').getByRole('link', { name: 'Create course', exact: true }).click();
                await x.page.getByRole('textbox', { name: /Course title/ }).fill('Synthetic unsaved notification regression');
                x.api.state.restore = true;
                const bell = x.page.locator('header a[href="/notifications"]'), popup = x.context.waitForEvent('page');
                await bell.click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] });
                const other = await popup; await other.waitForURL('**/notifications'); await ready(other);
                assert.equal(new URL(x.page.url()).pathname, '/teach/courses/new');
                assert.equal(await x.page.getByRole('textbox', { name: /Course title/ }).inputValue(), 'Synthetic unsaved notification regression');
                await other.close();
                await bell.click(); await x.page.getByRole('dialog', { name: 'Leave without saving?', exact: true }).waitFor();
                await x.page.getByRole('button', { name: 'Stay', exact: true }).click();
                assert.equal(new URL(x.page.url()).pathname, '/teach/courses/new');
                await bell.click(); await x.page.getByRole('button', { name: 'Leave', exact: true }).click(); await ready(x.page);
                assert.equal(new URL(x.page.url()).pathname, '/notifications');
            } finally { await x.close('native-and-guarded-navigation'); }
        });
        const scenarios = baseline ? ['single-all', 'mark-all-zero', 'pagination'] : ['single-all', 'single-unread', 'last-unread', 'mark-all-zero', 'mark-all-concurrent', 'pagination', 'shrink-page', 'mutation-failure', 'list-failure', 'move-focus', 'pointer-focus', 'navigate-away', 'logout', 'session-replacement', 'account-replacement', 'role-loss'];
        for (const scenario of scenarios) await check(`FE28-R01 keyboard ${scenario}`, async () => {
            const x = await fresh({ size: scenario === 'last-unread' ? 1 : ['pagination', 'shrink-page', 'mark-all-concurrent'].includes(scenario) ? 23 : 3, preference: scenario === 'pagination' ? 'dark' : 'light' });
            const { page, api } = x; let hold, mutationRelease;
            try {
                await open(page);
                if (['single-unread', 'last-unread', 'shrink-page'].includes(scenario)) { await page.getByRole('button', { name: 'All', exact: true }).focus(); await page.keyboard.press('ArrowRight'); await ready(page); }
                if (scenario === 'shrink-page') { await page.getByRole('button', { name: 'Go to page 2', exact: true }).click(); await ready(page); api.state.notifications.slice(0, 3).forEach((n) => { n.read = true; }); }
                if (scenario === 'mark-all-concurrent') api.state.newAfterMarkAll = notice(999);
                if (scenario === 'mutation-failure') api.state.fail.set(`/me/notifications/${notice(1).id}/read`, 500);
                const pagination = scenario === 'pagination', all = scenario.startsWith('mark-all');
                const button = pagination ? page.getByRole('button', { name: 'Go to page 2', exact: true }) : all ? page.getByRole('button', { name: 'Mark all as read', exact: true }) : page.getByRole('button', { name: 'Mark as read', exact: true }).first();
                await button.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); assert(await button.evaluate((n) => n === document.activeElement), 'keyboard order returns to action');
                hold = await holdList(page);
                if (scenario === 'list-failure') api.state.fail.set('/me/notifications', 500);
                if (['single-all', 'mark-all-zero'].includes(scenario) && !baseline) {
                    let begin; const hit = new Promise((resolve) => { begin = resolve; }), wait = new Promise((resolve) => { mutationRelease = resolve; });
                    await page.route(all ? '**/api/me/notifications/read-all' : '**/api/me/notifications/*/read', async (route) => { begin(); await wait; await route.fallback().catch(() => undefined); }, { times: 1 });
                    await page.keyboard.press(all ? 'Space' : 'Enter'); await Promise.race([hit, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('mutation hold did not start')), 7000); timer.unref(); })]);
                    assert.equal((await focused(page)).id, 'notification-updates', 'focus survives mutation pending before reconciliation');
                    assert.equal(await page.locator('#notification-results').getAttribute('aria-busy'), 'true');
                    await shot(page, `after-focus-${scenario}-pending`); mutationRelease();
                } else await page.keyboard.press(all ? 'Space' : 'Enter'); await Promise.race([hold.hit, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('list hold did not start')), 7000); timer.unref(); })]);
                result.focus.push({ scenario, phase: 'loading', ...(await focused(page)) });
                await shot(page, `${baseline ? 'before' : 'after'}-focus-${scenario}-loading`);
                if (scenario === 'move-focus' || scenario === 'pointer-focus') {
                    const other = page.getByRole('button', { name: 'Unread', exact: true });
                    // Deliberate input elsewhere while the response is still pending.
                    if (scenario === 'pointer-focus') await other.click();
                    else { await page.keyboard.press('Shift+Tab'); assert.equal((await focused(page)).text, 'All'); }
                } else if (scenario === 'navigate-away') { await page.getByRole('link', { name: 'CodeMastery home', exact: true }).click(); await page.waitForURL('**/home'); await page.locator('#notification-results').waitFor({state:'detached'}); }
                else if (['logout', 'session-replacement', 'account-replacement', 'role-loss'].includes(scenario)) {
                    api.state.sessionId = notice(700).id;
                    api.state.restore = scenario !== 'logout'; api.state.role = scenario === 'role-loss' ? 'Administrator' : 'Learner';
                    if (scenario === 'account-replacement') await page.route('**/api/auth/refresh', (route) => {
                        const response = loginBody('Learner', 'Replacement learner', api.state.sessionId), id = notice(901).id;
                        const parts = response.accessToken.split('.'), payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
                        response.accessToken = `${parts[0]}.${encode({ ...payload, sub: id })}.${parts[2]}`; response.user.id = id;
                        return route.fulfill(ok(response));
                    });
                    api.state.notifications = [notice(800)];
                    await page.evaluate((type) => { const c = new BroadcastChannel('codemastery-auth'); c.postMessage({ type }); c.close(); }, scenario === 'logout' ? 'signed-out' : 'signed-in');
                    if (scenario === 'logout') await page.waitForURL((url) => url.pathname !== '/notifications');
                    else if (scenario === 'role-loss') { await page.getByRole('heading', { name: "You don't have access to this page" }).waitFor(); await page.getByRole('link', { name: 'Go to catalogue', exact: true }).focus(); }
                    else { await page.getByText('Remediation notification 800', { exact: true }).waitFor(); await page.getByRole('button', { name: 'All', exact: true }).focus(); }
                } else if (!baseline) {
                    const focus = await focused(page); assert.equal(focus.id, 'notification-updates', 'stable named results region owns keyboard focus while loading');
                    assert(focus.visible && focus.outline !== 'none' && parseFloat(focus.outlineWidth) >= 2, 'visible focus ring');
                }
                const beforeRelease = await focused(page); hold.release(); if (!['navigate-away', 'logout', 'role-loss'].includes(scenario)) await ready(page);
                if (['navigate-away', 'logout', 'role-loss'].includes(scenario)) {
                    if (scenario !== 'role-loss') assert.notEqual(new URL(page.url()).pathname, '/notifications'); assert.notEqual((await focused(page)).id, 'notification-updates');
                    assert.equal(await page.locator('#notification-results').count(), 0, 'old page owner unmounted');
                } else if (['session-replacement', 'account-replacement'].includes(scenario)) {
                    assert.equal((await focused(page)).text, 'All', 'old operation cannot move focus in replacement session');
                    assert.equal(await page.locator('#notification-results li').count(), 1);
                    assert.equal(await page.getByText('Marked notification as read.', { exact: true }).count(), 0);
                } else if (scenario === 'move-focus') { assert.equal((await focused(page)).text, 'All', 'late response must not steal focus'); }
                else if (scenario === 'pointer-focus') { assert.equal((await focused(page)).text, 'Unread', 'late response respects pointer intent'); }
                else {
                    const focus = await focused(page); result.focus.push({ scenario, phase: 'settled', ...focus }); await shot(page, `${baseline ? 'before' : 'after'}-focus-${scenario}-settled`);
                    assert.equal(focus.id, 'notification-updates', JSON.stringify(focus));
                    assert.equal(await page.getByRole('region', { name: 'Notifications', exact: true }).count(), 1);
                    if (scenario === 'last-unread' || scenario === 'mark-all-zero') { assert(await page.getByRole('button', { name: 'Mark all as read', exact: true }).isDisabled()); }
                    if (scenario === 'mark-all-concurrent') { assert.equal(await page.locator('#notification-results li').count(), 20); await page.getByRole('link', { name: 'Notifications, 1 unread', exact: true }).waitFor(); }
                    if (scenario === 'shrink-page') assert(api.state.requests.at(-1).includes('unreadOnly=true&page=0&size=20'), 'shrunk last page recovers to current page zero');
                    if (scenario === 'pagination') assert.equal(await page.locator('#notification-results li').count(), 3);
                    if (scenario === 'list-failure') { api.state.fail.delete('/me/notifications'); await page.keyboard.press('Tab'); assert.equal((await focused(page)).text, 'Try again'); await page.keyboard.press('Enter'); await ready(page); assert.equal((await focused(page)).id, 'notification-updates'); }
                    await page.keyboard.press('Tab');
                    const next = await focused(page); assert(['BUTTON', 'A'].includes(next.tag), JSON.stringify(next));
                    if (scenario === 'single-all' || scenario === 'single-unread') assert.equal(next.text, 'Mark as read');
                    if (scenario === 'mutation-failure') { api.state.fail.clear(); assert.equal(next.text, 'Mark as read'); await page.keyboard.press('Space'); await ready(page); await page.getByText('Marked notification as read.', { exact: true }).waitFor(); assert.equal((await focused(page)).id, 'notification-updates'); }
                    assert.equal(api.state.requests.filter((r) => r.startsWith('PUT ')).length, pagination ? 0 : scenario === 'mutation-failure' ? 2 : 1, 'no mutation replay');
                }
                result.focus.push({ scenario, phase: 'release-owner', ...beforeRelease });
            } finally { mutationRelease?.(); hold?.release(); await x.close(`focus-${scenario}`); }
        });
        // Diagnostics are unconditional and never count as substantive browser scenarios.
        if (result.pageErrors.length || result.console.some(message => /Uncaught|TypeError|ReferenceError|SyntaxError/.test(message)))
            result.failed.push({ name: 'supplemental no uncaught page errors', error: JSON.stringify({ pageErrors: result.pageErrors, console: result.console }) });
    } finally { await browser.close(); }
    return result;
}

// Lifecycle helpers are exported for presentation.browser.test.ts; the harness runs only when executed directly.
module.exports = { assertExploratoryScenarios, publicRoutePaths, createExploratoryApi, routeRegistryData, exploratoryRoutes, focusPaint, buildMarker, markBuild, waitForUrl, createFE32Fixture, workspaceGeometry, assertWorkspaceGeometry, runFE32Engine, waitForAcknowledgement };
if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });


/** FE17 production workflows with controlled HTTP. Never represents real backend/storage integration. */
async function runFE17Engine(playwright, engine, baseUrl) {
    const result = { engine, version: null, passed: [], failed: [], measurements: [], notExercised: ['Real backend/storage integration', 'VoiceOver/NVDA and physical devices'] };
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); }
    catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version();
    const check = async (name, run) => { if (flag('case') && !name.includes(flag('case'))) return; try { await run(); result.passed.push(name); console.log(`PASS [${engine}] ${name}`); } catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${error}`); } };
    const c = primaryId, a = '00000000-0000-4000-8003-000000000001', id = '00000000-0000-4000-8003-000000000002';
    const query = `?courseId=${c}&assignmentId=${a}`, listPath = '/teach/grading' + query, gradePath = `/teach/grading/${id}` + query;
    const open = async (width = 1280, preference = 'light', role = 'Instructor') => {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: 'dark', acceptDownloads: true });
        await context.addInitScript(v => localStorage.setItem('codemastery.theme',v), preference);
        const page = await context.newPage(), api = createApi(); page.setDefaultTimeout(7000); api.state.role = role; api.state.restore = true;
        const state = { writes: [], reads: [], manyCourses: false, manyAssignments: false, long: false, ownerReads: [], conflict: false, unknown: false, empty: false, fail: null, hold: null,
            row: { id, assignmentId: a, learnerId: instructorId, learnerDisplayName: 'Synthetic learner', originalFilename: 'submission.zip', submittedAt: '2026-11-20T09:15:02.123456Z', graded: false, gradePercentage: null, feedback: null, gradedAt: null } };
        const assignment = () => ({ id:a, courseId:c, lessonId:null, title:state.long?'W'.repeat(201):'Programming lab', instructions:'Submit a ZIP.', deadlineAt:'2026-12-01T12:00:00Z', publicationStatus:'published', submissionCount:1, gradedCount:state.row.graded?1:0 });
        const paged = (content,url) => { const page = +(url.searchParams.get('page') || 0), size = +(url.searchParams.get('size') || 20); return {content:content.slice(page*size,(page+1)*size),page,size,totalElements:content.length,totalPages:Math.ceil(content.length/size)}; };
        await page.route('**/api/**', async route => {
            const req=route.request(), url=new URL(req.url()), p=url.pathname;
            if (p === '/api/instructor/courses') return route.fulfill(ok(paged([...(state.manyCourses ? Array.from({length:20},(_,i)=>({id:`00000000-0000-4000-8004-${String(i).padStart(12,'0')}`,title:`Other course ${i}`,description:'Programming',publicationStatus:'published'})) : []),{id:c,title:'Synthetic course',description:'Programming',publicationStatus:'published'}],url)));
            if (p === `/api/instructor/courses/${c}`) { state.ownerReads.push(p); return route.fulfill(ok({id:c,title:'Synthetic course',description:'Programming',publicationStatus:'published',prerequisiteDescription:null,chapters:[]})); }
            if (p.endsWith('/skill-graph')) return route.fulfill(ok({courseId:c,skills:[],prerequisites:[],mappings:[]}));
            if (p === `/api/courses/${c}/owned-assignments`) return route.fulfill(ok(paged([...(state.manyAssignments?Array.from({length:20},(_,i)=>({...assignment(),id:`00000000-0000-4000-8005-${String(i).padStart(12,'0')}`,title:`Other assignment ${i}`})):[]),assignment()],url)));
            if (p === `/api/courses/${c}/owned-assignments/${a}`) { state.ownerReads.push(p); return route.fulfill(ok(assignment())); }
            if (p.includes('/submissions')) {
                assert(req.headers().authorization?.startsWith('Bearer '), 'authenticated transport');
                if (p.endsWith('/grade')) {
                    state.writes.push(req.postDataJSON());
                    if (state.hold) await state.hold;
                    if (state.conflict) { state.row.submittedAt='2026-11-20T09:15:02.123457Z'; state.row.originalFilename='replacement.zip'; return route.fulfill({status:409,contentType:'application/problem+json',body:JSON.stringify({type:'about:blank',title:'Conflict',status:409,detail:'Changed',instance:p})}); }
                    if (state.unknown) return route.abort();
                    Object.assign(state.row,req.postDataJSON(),{graded:true,gradedAt:'2026-11-20T10:00:00Z'}); return route.fulfill(ok(state.row));
                }
                if (p.endsWith('/file')) return route.fulfill({status:200,headers:{'Content-Type':'application/zip','Content-Disposition':"attachment; filename=\"submission.zip\"; filename*=UTF-8''submission.zip"},body:Buffer.from([80,75,3,4])});
                state.reads.push(url.search);
                if (state.fail) return route.fulfill(problem(state.fail,'Failed',p));
                return route.fulfill(ok(paged(state.empty?[]:[state.row],url)));
            }
            return api.handle(route);
        });
        return {context,page,state};
    };
    const goto = (page,path) => page.goto(new URL(path,baseUrl).href);
    const fill = async page => { await page.getByLabel('Grade (0–100)').fill('82.25'); await page.getByRole('textbox',{name:/^Feedback/}).fill('  Good work.\nReview loops. '); };
    const save = async page => { await page.getByRole('button',{name:'Save grade',exact:true}).click(); await page.getByRole('dialog',{name:'Save grade?'}).getByRole('button',{name:'Save grade',exact:true}).click(); };
    const geometry = async page => {
        await page.evaluate(() => document.fonts.ready);
        const bad=await page.locator('main button, main input, main textarea, main h1').evaluateAll(nodes => nodes.filter(n => n.getClientRects().length).map(n=>({text:n.textContent?.slice(0,40),x:n.getBoundingClientRect().x,right:n.getBoundingClientRect().right})).filter(r=>r.x < -1 || r.right > innerWidth+1));
        assert.deepEqual(bad,[],'no clipped controls/headings');
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1),'no horizontal page scroll');
    };
    try {
        await check('production course/assignment selection, API order, counts, protected ZIP and grading/regrading', async () => {
            const x=await open(); const {page,state}=x;
            try {
                await goto(page,'/teach/grading'); await page.getByRole('combobox',{name:'Course'}).click(); await page.getByRole('option',{name:'Synthetic course',exact:true}).click(); await page.getByRole('button',{name:'View submissions: Programming lab'}).click();
                await page.getByRole('link',{name:"Grade Synthetic learner's submission"}).click();
                await page.getByLabel('Grade (0–100)').waitFor(); assert.equal(state.reads.length,1,'same-document row avoids scan');
                const download=page.waitForEvent('download'); await page.getByRole('button',{name:'Download',exact:true}).click(); assert.equal((await download).suggestedFilename(),'submission.zip');
                await fill(page); await save(page); await page.getByRole('status').filter({hasText:'Grade saved.'}).waitFor();
                assert.equal(state.writes[0].submittedAt,'2026-11-20T09:15:02.123456Z'); assert.equal(state.writes[0].feedback,'  Good work.\nReview loops. ');
                await page.getByRole('button',{name:'Update grade',exact:true}).waitFor();
                await page.getByLabel('Grade (0–100)').fill('100'); await page.getByRole('button',{name:'Update grade',exact:true}).click(); await page.getByRole('dialog').getByRole('button',{name:'Update grade'}).click();
                await page.getByText('Current grade: 100 / 100',{exact:false}).waitFor(); assert.equal(state.writes.length,2);
                await page.getByRole('link',{name:'Back to submissions'}).click(); await page.getByText('100 / 100',{exact:true}).waitFor();
            } finally {await x.context.close();}
        });
        for(const width of [360,768,1024,1280,1440]) for(const preference of ['light','dark','system']) await check(`S21 list/form/dialog ${width}px ${preference}`,async()=>{
            const x=await open(width,preference); const {page}=x;
            try {
                await goto(page,listPath); await page.getByRole('link',{name:"Grade Synthetic learner's submission"}).waitFor(); await geometry(page);
                if(width>=900) assert.equal(await page.locator('header nav a[aria-current="page"][href="/teach/grading"]').count(),1);
                await page.screenshot({path:path.join(dir,`list-${width}-${preference}.png`),fullPage:true});
                await page.getByRole('link',{name:"Grade Synthetic learner's submission"}).click(); await page.getByLabel('Grade (0–100)').waitFor(); await geometry(page);
                await page.getByLabel('Grade (0–100)').focus(); await page.keyboard.press('Tab'); assert.equal(await page.getByRole('textbox',{name:/^Feedback/}).evaluate(n=>n===document.activeElement),true);
                await fill(page); await page.getByRole('button',{name:'Save grade',exact:true}).click(); await page.getByRole('dialog').waitFor(); await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({state:'hidden'});
                if(preference==='system') {await page.emulateMedia({colorScheme:'light'}); await page.waitForFunction(()=>document.documentElement.dataset.colorScheme==='light');}
                await page.evaluate(()=>window.scrollTo(0,0)); await page.waitForFunction(()=>window.scrollY===0);
                await page.screenshot({path:path.join(dir,`form-${width}-${preference}.png`),fullPage:true});
                result.measurements.push({width,preference,scheme:await page.evaluate(()=>document.documentElement.dataset.colorScheme)});
            } finally {await x.context.close();}
        });

        const actionGeometry = async (page, label, viewport, preference, stateName) => {
            await page.locator('.MuiDialog-root').waitFor({state:'detached'});
            await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0,0); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); });
            const button=page.locator('button[type=submit][form]');
            assert.equal(await button.count(),1,'one coherent submit action');
            const bounds=await button.evaluate(b=>{
                const r=b.getBoundingClientRect(),clips=[];
                for(let n=b.parentElement;n;n=n.parentElement){const style=getComputedStyle(n),a=n.getBoundingClientRect();if(/hidden|clip|auto|scroll/.test(style.overflowY)&& (r.top<a.top-1||r.bottom>a.bottom+1))clips.push(n.tagName);}
                return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom,scrollY:window.scrollY,clips,associated:!!b.form};
            });
            assert.equal(bounds.scrollY,0); assert(bounds.y>=0&&bounds.bottom<=viewport.height&&bounds.x>=0&&bounds.right<=viewport.width,JSON.stringify(bounds));
            assert.deepEqual(bounds.clips,[]); assert(bounds.associated,'native form association');
            if(await button.isEnabled()) {const clear=await button.evaluate(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});assert(clear,'action not obscured');}
            result.measurements.push({kind:'primary-action',viewport,preference,state:stateName,...bounds});
            if(label) await page.screenshot({path:path.join(dir,`action-${viewport.width}-${preference}-${label}.png`)});
        };
        for(const viewport of [{width:1280,height:720},{width:390,height:844}]) for(const preference of ['light','dark','system']) await check(`IR03 initial viewport ${viewport.width}x${viewport.height} ${preference}: initial/draft/busy/recovery/regrade/long`,async()=>{
            const x=await open(viewport.width,preference);const {page,state}=x;let release;
            try {
                await page.setViewportSize(viewport);await goto(page,gradePath);await page.getByLabel('Grade (0–100)').waitFor();
                await actionGeometry(page,'initial',viewport,preference,'initial');
                // The external button remains an accessible keyboard-operated native submitter.
                await page.getByRole('button',{name:'Save grade',exact:true}).focus();await page.keyboard.press('Enter');
                await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-invalid')==='true');
                await fill(page);await actionGeometry(page,null,viewport,preference,'populated-draft');
                state.hold=new Promise(r=>{release=r;});await save(page);await page.getByRole('button',{name:'Saving grade…',exact:true}).waitFor();
                await actionGeometry(page,null,viewport,preference,'busy');state.unknown=true;release();state.hold=null;
                await page.getByRole('button',{name:'I have reviewed the current result'}).waitFor();await actionGeometry(page,'recovery',viewport,preference,'unknown-recovery');
                state.unknown=false;await page.getByRole('button',{name:'I have reviewed the current result'}).click();await save(page);
                await page.getByRole('button',{name:'Update grade',exact:true}).waitFor();await actionGeometry(page,null,viewport,preference,'regrading');
                state.long=true;state.row.learnerDisplayName='Learner '.repeat(12);state.row.originalFilename='f'.repeat(250)+'.zip';
                state.row.feedback='Long feedback with plain text.\n'.repeat(30);
                await page.reload();await page.getByRole('heading',{level:1,name:'W'.repeat(201)}).waitFor();
                await actionGeometry(page,'long',viewport,preference,'long-content');await geometry(page);
                if(preference==='system'){await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.colorScheme==='light');await actionGeometry(page,null,viewport,preference,'system-os-change');}
            } finally {release?.();await x.context.close();}
        });
        await check('IR02 later-page selected labels survive pagination, S19 handoff, refresh, new tab and Back/Forward',async()=>{
            const x=await open();const {page,state}=x;
            try {
                state.manyCourses=true;state.manyAssignments=true;
                await goto(page,`/teach/courses/${c}/assignments/${a}`);await page.getByRole('link',{name:'Open grading',exact:true}).click();
                const selected=async p=>{await p.getByRole('heading',{level:2,name:'Programming lab',exact:true}).waitFor();assert.equal(await p.getByRole('combobox',{name:'Course'}).innerText(),'Synthetic course');};
                await selected(page);assert.equal(state.ownerReads.filter(p=>p===`/api/instructor/courses/${c}`).length,2,'editor + selected Course reads');
                const count=state.ownerReads.length;
                await page.getByRole('button',{name:'Go to page 2',exact:true}).nth(0).click();await selected(page);
                await page.getByRole('button',{name:'Go to page 2',exact:true}).last().click();await selected(page);
                await page.getByRole('button',{name:'Go to page 1',exact:true}).nth(0).click();await selected(page);
                await page.getByRole('button',{name:'Go to page 1',exact:true}).last().click();await selected(page);
                assert.equal(state.ownerReads.length,count,'paging never repeats selected-summary reads');
                await page.reload();await selected(page);
                await goto(page,'/teach/grading');await page.goBack();await selected(page);await page.goForward();await page.goBack();await selected(page);
                // A fresh document/context resolves labels independently through the same production route.
                const y=await open();try{y.state.manyCourses=true;y.state.manyAssignments=true;await goto(y.page,listPath);await selected(y.page);}finally{await y.context.close();}
                assert(state.reads.every(q=>q.includes('size=20')));await page.screenshot({path:path.join(dir,'selection-later-page.png')});
            }finally{await x.context.close();}
        });
        for(const sameName of [true,false]) await check(`IR01 unknown plus ${sameName?'same':'different'} filename replacement cannot grade before review`,async()=>{
            const x=await open();const {page,state}=x;
            try{
                await goto(page,gradePath);await fill(page);state.unknown=true;await save(page);await page.getByRole('button',{name:'I have reviewed the current result'}).waitFor();
                // A further read observes the replacement while unknown outcome remains unresolved.
                state.row.submittedAt='2026-11-20T09:15:02.123457Z';if(!sameName)state.row.originalFilename='new.zip';state.fail=500;
                // Trigger the recovery read while the mutation is still unknown, then retry the failed read.
                await page.getByRole('button',{name:'I have reviewed the current result'}).click();await save(page);
                await page.getByText("Submission couldn't be loaded.",{exact:true}).waitFor();state.fail=null;await page.getByRole('button',{name:'Try again',exact:true}).click();
                const review=page.getByRole('button',{name:'I have reviewed the new file'});await review.waitFor();assert.equal(await review.isDisabled(),true);
                assert.equal(await page.getByRole('button',{name:'Save grade',exact:true}).isDisabled(),true);assert.equal(state.writes.length,2);
                await page.locator('form').evaluate(f=>f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));assert.equal(state.writes.length,2);
                const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download',exact:true}).click();await download;
                assert.equal(await page.getByRole('button',{name:'Save grade',exact:true}).isDisabled(),true);await review.click();state.unknown=false;await save(page);
                await page.getByRole('status').filter({hasText:'Grade saved.'}).waitFor();assert.equal(state.writes[2].submittedAt,state.row.submittedAt);
            }finally{await x.context.close();}
        });
        await check('409 refresh retains draft and requires new file review; no mutation replay',async()=>{
            const x=await open();const {page,state}=x;
            try {await goto(page,gradePath);await fill(page);state.conflict=true;await save(page);
                await page.getByText('The learner replaced the file after you opened it. Review the new file before grading.',{exact:true}).waitFor();assert.equal(await page.getByLabel('Grade (0–100)').inputValue(),'82.25');
                assert.equal(await page.getByRole('button',{name:'I have reviewed the new file'}).isDisabled(),true);
                const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download',exact:true}).click();await download;await page.getByRole('button',{name:'I have reviewed the new file'}).click();assert.equal(state.writes.length,1);
                state.conflict=false;await save(page);await page.getByRole('status').filter({hasText:'Grade saved.'}).waitFor();assert.equal(state.writes[1].submittedAt,'2026-11-20T09:15:02.123457Z');
            }finally{await x.context.close();}
        });
        await check('unknown mutation outcome remains unconfirmed and is never replayed',async()=>{
            const x=await open();try{await goto(x.page,gradePath);await fill(x.page);x.state.unknown=true;await save(x.page);await x.page.getByText(/We couldn't confirm whether your grade was saved/).waitFor();assert.equal(x.state.writes.length,1);assert.equal(await x.page.locator('button[type=submit][form]').isDisabled(),true);await x.page.getByRole('button',{name:'I have reviewed the current result'}).click();assert.equal(x.state.writes.length,1);}finally{await x.context.close();}
        });
        await check('reload rejects retained document state; direct scan size 100; unknown lookup and explicit retry',async()=>{
            const x=await open();try{await goto(x.page,listPath);await x.page.getByRole('link',{name:"Grade Synthetic learner's submission"}).click();await x.page.getByLabel('Grade (0–100)').waitFor();await x.page.reload();await x.page.getByLabel('Grade (0–100)').waitFor();assert(x.state.reads.some(q=>q.includes('size=100')));x.state.empty=true;await goto(x.page,gradePath);await x.page.getByText(/We couldn't find this submission in the current list/).waitFor();assert.equal(await x.page.getByRole('button',{name:'Save grade',exact:true}).count(),0);x.state.empty=false;await x.page.getByRole('button',{name:'Try again',exact:true}).click();await x.page.getByLabel('Grade (0–100)').waitFor();}finally{await x.context.close();}
        });
        await check('owned-course pagination keeps a course chosen beyond the first page selected',async()=>{const x=await open();try{x.state.manyCourses=true;await goto(x.page,'/teach/grading');await x.page.getByRole('button',{name:'Go to page 2',exact:true}).click();await x.page.getByRole('combobox',{name:'Course'}).click();await x.page.getByRole('option',{name:'Synthetic course',exact:true}).click();await x.page.getByRole('button',{name:'View submissions: Programming lab'}).waitFor();assert.equal(await x.page.getByRole('combobox',{name:'Course'}).innerText(),'Synthetic course');}finally{await x.context.close();}});
        await check('S19 Grade and Open grading handoffs preserve Course/Assignment identities',async()=>{
            const x=await open();try{await goto(x.page,`/teach/courses/${c}/assessments?view=assignments`);const grade=x.page.getByRole('link',{name:'Grade: Programming lab',exact:true});await grade.waitFor();assert.equal(await grade.getAttribute('href'),listPath);await x.page.getByRole('link',{name:'Open assignment: Programming lab',exact:true}).click();await x.page.getByRole('link',{name:'Open grading',exact:true}).waitFor();assert.equal(await x.page.getByRole('link',{name:'Open grading',exact:true}).getAttribute('href'),listPath);}finally{await x.context.close();}
        });
        for (const role of ['Learner','Administrator']) await check(`role isolation ${role}`,async()=>{const x=await open(1280,'light',role);try{await goto(x.page,gradePath);await x.page.getByRole('heading',{name:"You don't have access to this page"}).waitFor();assert.equal(x.state.reads.length,0);}finally{await x.context.close();}});
        await check('invalid link offers Back to grading without a submission request',async()=>{const x=await open();try{await goto(x.page,`/teach/grading/${id}`);await x.page.getByRole('heading',{name:"We can't open this submission from this link."}).waitFor();assert.equal(x.state.reads.length,0);}finally{await x.context.close();}});
    } finally {await browser.close();}
    return result;
}

/**
 * Width policy and spatial balance (DESIGN.md › Layout › Width policy), measured from rendered rectangles:
 * the Reader column is centred in its track and the stacked aside shares its edges; the lesson action bar
 * settles inside the reader and never covers the stacked aside; stacked rows keep their content height on a
 * short page; a form page's header and form share edges and are centred; the landing sections share the hero's
 * content edges and columns. Preview screens and static production routes only, with controlled responses.
 */
async function runLayoutEngine(playwright, engine, baseUrl) {
    const result = { engine, passed: [], failed: [], measurements: [], pageErrors: [], notExercised: ['Real backend (see e2e/)', 'Physical devices', 'Screen readers'] };
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); } catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version();
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    const near = (a, b, label, tolerance = 1) => assert(Math.abs(a - b) <= tolerance, `${label}: ${a} vs ${b}`);
    const run = async (name, viewport, scheme, body, { restore = true } = {}) => {
        if (flag('case') && !name.includes(flag('case'))) return;
        const context = await browser.newContext({ viewport, colorScheme: scheme, reducedMotion: 'reduce' });
        try {
            const api = createApi(); api.state.restore = restore;
            await context.route((u) => new URL(u).pathname.startsWith('/api/'), api.handle);
            const page = await context.newPage(); page.setDefaultTimeout(8000);
            page.on('pageerror', (error) => result.pageErrors.push({ name, error: String(error) }));
            const measured = await body(page, api);
            await page.screenshot({ path: path.join(dir, `layout-${name.replace(/[^a-z0-9]+/gi, '-')}.png`), fullPage: true });
            result.measurements.push({ name, measured }); result.passed.push(name); console.log(`PASS [${engine}] ${name}`);
        } catch (error) { result.failed.push({ name, error: String(error.message || error).slice(0, 1500) }); console.log(`FAIL [${engine}] ${name}: ${String(error.message || error).split('\n')[0]}`);
            await context.pages()[0]?.screenshot({ path: path.join(dir, `FAILED-${name.replace(/[^a-z0-9]+/gi, '-')}.png`) }).catch(() => {}); }
        finally { await context.close(); }
    };
    const open = async (page, route) => { await page.goto(new URL(route, baseUrl).href); await page.locator('main h1').first().waitFor(); await page.evaluate(() => document.fonts.ready); };
    const owns44pxTarget = locator => locator.evaluate(el => {
        const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
        return [[-21.5, 0], [21.5, 0], [0, -21.5], [0, 21.5]].every(([dx, dy]) => el.contains(document.elementFromPoint(x + dx, y + dy)));
    });
    for (const width of [360, 1280]) {
        await run(`production error announcement and small targets ${width}px`, { width, height: 844 }, width === 360 ? 'dark' : 'light', async (page, api) => {
            api.state.restore = false;
            api.state.fail.set('/courses', 500);
            await open(page, '/courses');
            const error = page.getByRole('alert'); await error.waitFor();
            assert.equal(await error.count(), 1, 'one blocking-error announcement');
            assert((await error.innerText()).includes("Couldn't load the catalogue"));
            const retry = error.getByRole('button', { name: 'Try again', exact: true });
            await retry.scrollIntoViewIfNeeded();
            assert(await owns44pxTarget(retry), '40px retry shape owns its complete 44px hit target');
            const signIn = page.locator('header').first().getByRole('link', { name: 'Sign in', exact: true });
            await signIn.scrollIntoViewIfNeeded();
            assert(await owns44pxTarget(signIn), 'small header action owns its complete 44px hit target');
        });
    }
    // Render the production reader, Markdown and Interaction controls with contract-shaped synthetic reads.
    // Mutation/recovery state is deliberately controlled; real transport/authorization belongs to FE08 E2E.
    const openLesson = async (page, api, { long = false } = {}) => {
        const ids = [1, 2, 3].map(n => `00000000-0000-4000-8003-${String(n).padStart(12, '0')}`);
        const state = { completed: false, failRead: false, completionPuts: 0, discussionReads: 0, holdProgress: false, releaseProgress: null };
        const progress = () => ({ courseId: primaryId, title: 'Introduction to Programming', membershipStatus: 'active', completedLessons: state.completed ? 1 : 0,
            totalLessons: 3, progressPercentage: state.completed ? 33 : 0, isComplete: false, nextLessonId: ids[state.completed ? 1 : 0],
            lessons: ids.map((lessonId, i) => ({ lessonId, completed: state.completed && i === 0, masterySkipped: false })) });
        const markdown = '# Reading\n\n' + (long ? 'A paragraph of reading content.\n\n'.repeat(40) : 'A short lesson.');
        // The nested material section, unlike top-level Markdown with minWidth:0, exercises grid min-content sizing.
        const materials = [{ id: '00000000-0000-4000-8004-000000000001', title: 'Code material', publicationStatus: 'published', materialType: 'text',
            textContent: '```js\nconst longLine = "' + 'sample'.repeat(100) + '";\n```\n\nFinal reachable layout paragraph.' }];
        await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true,
            value: { writeText: async text => { window.__layoutCopiedText = text; } } }));
        await page.route('**/api/**', async route => {
            const request = route.request(), p = new URL(request.url()).pathname, c = `/api/courses/${primaryId}`;
            if (p === `${c}/progress`) {
                if (state.holdProgress) await new Promise(resolve => { state.releaseProgress = resolve; });
                return route.fulfill(state.failRead ? problem(503, 'Synthetic reconciliation outage', p) : ok(progress()));
            }
            if (p === `${c}/resume`) return route.fulfill(ok({ courseId: primaryId, resumeLessonId: ids[0], nextLessonId: ids[state.completed ? 1 : 0] }));
            if (p === `${c}/lessons/${ids[0]}`) return route.fulfill(ok({ id: ids[0], courseId: primaryId, chapterId: '00000000-0000-4000-8002-000000000001',
                title: 'What a Program Is', contentMarkdown: markdown, materials }));
            if (p === `${c}/lessons/${ids[0]}/completion` && request.method() === 'PUT') {
                state.completed = true; state.failRead = true; state.completionPuts++;
                return route.fulfill(ok(progress()));
            }
            if (p === `${c}/mastery-map`) return route.fulfill(ok({ courseId: primaryId, learnerId: instructorId, adaptiveEnabled: false, skills: [] }));
            if (p === `${c}/adaptive-guidance`) return route.fulfill(ok({ courseId: primaryId, adaptiveEnabled: false, placementOffered: false,
                placementQuizId: null, currentRecommendation: null, lessons: ids.map(lessonId => ({ lessonId, unmasteredPrerequisiteSkillIds: [] })) }));
            if (p === `/api/lessons/${ids[0]}/discussion`) {
                state.discussionReads++;
                return route.fulfill(ok({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
            }
            return route.fallback();
        });
        api.state.restore = true;
        await open(page, `/courses/${primaryId}/lessons/${ids[0]}`);
        await page.getByText('No questions yet', { exact: true }).waitFor();
        return state;
    };
    for (const width of [390, 1280]) await run(`production discussion identity projection ${width}px`, { width, height: 900 }, width === 390 ? 'dark' : 'light', async (page, api) => {
        await openLesson(page, api);
        const lessonId = '00000000-0000-4000-8003-000000000001';
        const post = { id: '00000000-0000-4000-8010-000000000001', authorId: instructorId, authorDisplayName: 'Harness Learner', authorRole: 'Learner', mine: true,
            content: 'Identity mapping from production discussion', createdAt: '2026-12-03T00:00:00Z',
            replies: [{ id: '00000000-0000-4000-8010-000000000002', parentPostId: '00000000-0000-4000-8010-000000000001', authorId: instructorId, authorDisplayName: null, authorRole: 'Learner', mine: true, content: 'Name unavailable', createdAt: '2026-12-03T00:01:00Z' }] };
        await page.route(`**/api/lessons/${lessonId}/discussion*`, route => route.fulfill(ok({ content: [post], page: 0, size: 20, totalElements: 1, totalPages: 1 })));
        await page.reload(); await page.getByText(post.content, { exact: true }).waitFor();
        const avatars = await page.locator('[data-monogram]').evaluateAll(nodes => nodes.map(el => ({ slot: el.dataset.monogram, background: getComputedStyle(el).backgroundColor, text: el.textContent })));
        assert.equal(avatars.length, 3, 'session, post and reply share the real production adapter');
        assert.notEqual(avatars[0].slot, 'fallback', 'a trusted fixture UUID must resolve to a seeded identity slot');
        assert.equal(new Set(avatars.map(a => a.slot)).size, 1); assert.equal(new Set(avatars.map(a => a.background)).size, 1);
        assert.deepEqual(avatars.map(a => a.text), ['H', 'H', '?']);
        assert(!(await page.locator('main').innerHTML()).includes(instructorId), 'author identity is not exposed in markup');
        return { avatars };
    });
    const reachable = locator => locator.evaluate(el => {
        const r = el.getBoundingClientRect(), header = document.querySelector('header').getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom,
            visible: r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= header.bottom && r.bottom <= innerHeight,
            hit: el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };
    });
    for (const width of [320, 360, 390, 768, 1024, 1280, 1440]) {
        await run(`production code scroll and report alignment ${width}px`, { width, height: width === 1280 ? 720 : 844 }, width % 3 ? 'light' : 'dark', async (page, api) => {
            await openLesson(page, api);
            const code = page.locator('main article pre'), copy = page.getByRole('button', { name: 'Copy code', exact: true });
            await code.evaluate(el => el.scrollIntoView({ block: 'center' }));
            const m = await code.evaluate(el => {
                const p = el.getBoundingClientRect(), a = el.closest('article').getBoundingClientRect();
                el.scrollLeft = el.scrollWidth;
                return { left: p.left, right: p.right, articleLeft: a.left, articleRight: a.right, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, scrollLeft: el.scrollLeft };
            });
            assert(m.left >= m.articleLeft - 0.5 && m.right <= m.articleRight + 0.5, 'code stays inside the reader');
            assert(m.scrollWidth > m.clientWidth && m.scrollLeft > 0, 'long code scrolls internally');
            const button = await reachable(copy); assert(button.visible && button.hit, `copy remains reachable: ${JSON.stringify(button)}`);
            assert(await owns44pxTarget(copy), '40px copy shape owns its complete 44px hit target');
            await code.focus(); await page.keyboard.press('Tab'); assert(await copy.evaluate(el => el === document.activeElement), 'copy is the next keyboard stop');
            await page.keyboard.press('Enter'); await page.getByRole('button', { name: 'Code copied', exact: true }).waitFor();
            assert((await page.evaluate(() => window.__layoutCopiedText)).includes('sample'.repeat(100)), 'copy receives the complete unclipped code');
            const report = page.getByRole('button', { name: 'Report lesson', exact: true });
            await report.scrollIntoViewIfNeeded();
            const edges = await report.evaluate(el => {
                const a = el.closest('aside'), r = el.getBoundingClientRect(), s = getComputedStyle(a), b = a.getBoundingClientRect();
                return { left: r.left, right: r.right, contentLeft: b.left + Number.parseFloat(s.paddingLeft), contentRight: b.right - Number.parseFloat(s.paddingRight) };
            });
            near(edges.left, edges.contentLeft, 'report action starts on the aside content edge');
            assert(edges.right < edges.contentRight - 8, 'report keeps its intrinsic width');
            await report.click(); await page.getByRole('dialog', { name: 'Report lesson', exact: true }).waitFor();
            await page.getByRole('button', { name: 'Cancel', exact: true }).click();
            return { code: m, copy: button, report: edges };
        });
    }
    for (const long of [false, true]) {
        await run(`production action reachability ${long ? 'long' : 'short'} lesson`, { width: 1280, height: 720 }, 'light', async (page, api) => {
            const state = await openLesson(page, api, { long });
            const actions = page.getByRole('region', { name: 'Lesson actions' });
            const mark = actions.getByRole('button', { name: 'Mark as complete', exact: true });
            const samples = [];
            for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 1199, height: 720 }, { width: 1200, height: 720 }, { width: 1536, height: 900 }]) {
                await page.setViewportSize(viewport);
                await page.waitForFunction(() => {
                    const a = document.querySelector('[aria-label="Lesson actions"]'), r = a?.getBoundingClientRect();
                    return r && r.width > 0 && r.left >= 0 && r.right <= innerWidth;
                });
                for (const fraction of [0, 0.5]) {
                    await page.evaluate(f => window.scrollTo(0, (document.querySelector('article').offsetHeight - innerHeight) * f), fraction);
                    // ResizeObserver updates the shell's clipping path after layout; hit-test the painted frame.
                    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                    const m = await reachable(mark); assert(m.visible && m.hit, `primary action reachable ${JSON.stringify({ viewport, fraction, m })}`);
                    samples.push({ viewport, fraction, action: m });
                }
            }
            await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => scrollTo(0, 0));
            await mark.focus(); await page.keyboard.press('Enter');
            await actions.getByRole('alert').filter({ hasText: 'Completion saved.' }).waitFor();
            const status = actions.getByRole('status'), refresh = actions.getByRole('button', { name: 'Refresh progress' });
            assert(await status.evaluate(el => el === document.activeElement), 'completion focus moves to the acknowledged status');
            const recovery = await reachable(refresh); assert(recovery.visible && recovery.hit, 'expanded recovery remains reachable');
            const final = page.getByText('Final reachable layout paragraph.', { exact: true });
            await final.evaluate(el => el.scrollIntoView({ block: 'center' }));
            const clearance = await final.evaluate(el => ({ text: el.getBoundingClientRect().bottom, bar: document.querySelector('[aria-label="Lesson actions"]').getBoundingClientRect().top }));
            assert(clearance.text <= clearance.bar, 'final reading is clear of the expanded bar');
            state.failRead = false; const reads = state.discussionReads;
            const remount = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/discussion'));
            await refresh.focus(); await page.keyboard.press('Enter'); await remount;
            await page.waitForFunction(() => document.querySelector('[aria-label="Lesson actions"] [role="alert"]') === null);
            await actions.getByRole('status').filter({ hasText: 'Lesson completed' }).waitFor();
            await page.getByText('No questions yet', { exact: true }).waitFor();
            assert(state.discussionReads > reads, 'legitimate recovery remount settled');
            // The remount removed the activated Refresh progress button; keyboard focus returns to the acknowledged status.
            await page.waitForFunction(() => document.activeElement?.closest('[aria-label="Lesson actions"]') && document.activeElement.getAttribute('role') === 'status', null, { timeout: 2000 })
                .catch(() => undefined);
            assert(await actions.getByRole('status').evaluate(el => el === document.activeElement), 'recovery returns focus to the completion status');
            assert.equal(state.completionPuts, 1, 'recovery does not replay completion');
            await actions.scrollIntoViewIfNeeded(); const recovered = await reachable(actions);
            assert(recovered.visible && recovered.hit, 'settled recovery bar is reachable');
            return { samples, recovery, clearance, recovered, completionPuts: state.completionPuts };
        });
    }
    /** Reader, its track (the grid column it sits in), the aside, the action bar and the aside's controls. */
    const reader = (page) => page.evaluate(() => {
        const box = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top + scrollY, bottom: r.bottom + scrollY, height: r.height, width: r.width }; };
        const article = document.querySelector('main article'), grid = article.parentElement, aside = document.querySelector('main aside');
        const style = getComputedStyle(grid), columns = style.gridTemplateColumns.split(' ').map(Number.parseFloat), g = grid.getBoundingClientRect();
        const trackLeft = columns.length > 1 ? g.left + columns[0] + Number.parseFloat(style.columnGap) : g.left;
        const asideStyle = getComputedStyle(aside), last = aside.lastElementChild.getBoundingClientRect();
        return { article: box(article), track: { left: trackLeft, right: g.right }, aside: box(aside), asideContentBottom: last.bottom + scrollY + Number.parseFloat(asideStyle.paddingBottom) };
    });
    for (const [width, scheme] of [[360, 'light'], [768, 'dark'], [1024, 'light'], [1199, 'dark'], [1200, 'light'], [1440, 'dark'], [1535, 'light'], [1536, 'light']]) {
        await run(`reader column and aside ${width}px ${scheme}`, { width, height: 800 }, scheme, async (page) => {
            await open(page, '/preview?screen=lesson');
            const m = await reader(page);
            near(m.article.width, Math.min(1120, m.track.right - m.track.left), 'reader fills its available track up to 1120px');
            near(m.article.left - m.track.left, m.track.right - m.article.right, 'reader centred in its track');
            if (width < 1200) { near(m.aside.left, m.article.left, 'stacked aside left edge'); near(m.aside.right, m.article.right, 'stacked aside right edge'); assert(m.aside.top > m.article.bottom, 'aside stacks after the reader'); }
            else assert(m.aside.left >= m.article.right, 'aside is a right column');
            // At the end of the document the bar has settled inside the reader and covers nothing in the aside.
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
            const end = await page.evaluate(() => {
                const bar = document.querySelector('[aria-label="Lesson actions"]'), b = bar.getBoundingClientRect(), a = document.querySelector('main article').getBoundingClientRect(), s = document.querySelector('main aside').getBoundingClientRect();
                const covered = [...document.querySelectorAll('main aside a, main aside button')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.top >= 0 && r.bottom <= innerHeight)
                    .filter((r) => bar.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))).length;
                return { inside: b.top >= a.top - 0.5 && b.bottom <= a.bottom + 0.5, overAside: b.bottom > s.top + 0.5 && b.right > s.left && b.left < s.right && b.top < s.bottom, covered };
            });
            assert(end.inside, 'the action bar settles inside the reader'); assert(!end.overAside, 'the action bar does not overlap the aside'); assert.equal(end.covered, 0, 'aside controls covered by the bar');
            return { ...m, end };
        });
    }
    for (const width of [768, 1024]) {
        await run(`stacked rows keep content height ${width}px`, { width, height: 4200 }, 'light', async (page) => {
            await open(page, '/preview?screen=lesson');
            const m = await reader(page);
            // Short page on a tall viewport: the aside follows the reader by the page's bottom padding, and the aside
            // ends at its own content instead of stretching to the canvas.
            assert(m.aside.top - m.article.bottom <= 64, `gap above the stacked aside ${m.aside.top - m.article.bottom}`);
            near(m.aside.bottom, m.asideContentBottom, 'stacked aside height follows its content');
            return m;
        });
    }
    for (const [width, route] of [[900, '/preview?screen=quiz'], [1024, '/preview?screen=quiz'], [1440, '/preview?screen=quiz'], [1024, '/profile'], [1440, '/profile']]) {
        await run(`form column ${route} ${width}px`, { width, height: 900 }, 'light', async (page) => {
            await open(page, route);
            const m = await page.evaluate(() => {
                const header = document.querySelector('main header'), form = header.nextElementSibling, main = document.querySelector('main');
                const h = header.getBoundingClientRect(), f = form.getBoundingClientRect(), c = main.getBoundingClientRect();
                return { header: { left: h.left, right: h.right }, form: { left: f.left, right: f.right }, main: { left: c.left, right: c.right } };
            });
            near(m.form.right - m.form.left, 720, 'form column width');
            near(m.header.left, m.form.left, 'header and form left edges'); near(m.header.right, m.form.right, 'header and form right edges');
            near(m.header.left - m.main.left, m.main.right - m.header.right, 'form column centred in the canvas');
            return m;
        });
    }
    for (const width of [1024, 1440]) {
        await run(`landing sections share hero edges ${width}px`, { width, height: 900 }, 'light', async (page) => {
            await page.goto(new URL('/', baseUrl).href); await page.locator('h1').waitFor(); await page.evaluate(() => document.fonts.ready);
            const m = await page.evaluate(() => {
                const r = (el) => el.getBoundingClientRect();
                const hero = r(document.getElementById('landing-title')), steps = r([...document.querySelectorAll('h2')].find((h) => h.textContent === 'How a course works'));
                const instructors = r(document.getElementById('landing-instructors')), map = r(document.querySelector('[aria-labelledby="landing-title"]').children[1]);
                return { hero: hero.left, steps: steps.left, stepsTop: steps.top, instructors: instructors.left, instructorsTop: instructors.top, map: map.left };
            });
            near(m.steps, m.hero, 'steps heading shares the hero headline edge');
            if (width >= 1200) { near(m.instructors, m.map, 'For instructors shares the example map edge'); near(m.instructorsTop, m.stepsTop, 'section headings share a baseline row', 2); }
            else { near(m.instructors, m.hero, 'For instructors stacks on the same edge'); assert(m.instructorsTop > m.stepsTop, 'For instructors follows the steps'); }
            return m;
        }, { restore: false });
    }
    // Production Form editors (S18, S19) and the Lesson reader (S8): a sticky bar's range starts at the page header,
    // so its primary action is on the first viewport whatever the title's height; the header owns its 32 px; at the
    // end the bar settles above the page padding; keyboard focus is scrolled clear of the bar (WCAG 2.4.11).
    const ownedCourse = '00000000-0000-4000-8000-000000000002', ownedChapter = '00000000-0000-4000-8002-000000000001';
    const ownedLesson = '00000000-0000-4000-8003-000000000001', ownedQuiz = '00000000-0000-4000-8006-000000000001';
    const ownedAssignment = '00000000-0000-4000-8005-000000000001', ownedSkill = '00000000-0000-4000-8007-000000000001';
    const editors = {
        quiz: { path: `/teach/courses/${ownedCourse}/quizzes/${ownedQuiz}`, bar: 'Save quiz', field: 'Quiz title' },
        assignment: { path: `/teach/courses/${ownedCourse}/assignments/${ownedAssignment}`, bar: 'Save assignment', field: 'Assignment title' },
        lesson: { path: `/teach/courses/${ownedCourse}/lessons/${ownedLesson}`, bar: 'Save lesson', field: 'Lesson title' },
    };
    const openEditor = async (page, api, name, title) => {
        api.state.role = 'Instructor';
        const lesson = { id: ownedLesson, chapterId: ownedChapter, title, contentMarkdown: '# Variables\n\n' + 'Lesson paragraph.\n\n'.repeat(30), position: 1, publicationStatus: 'hidden',
            materials: [{ id: '00000000-0000-4000-8004-000000000001', title: 'Notes', publicationStatus: 'hidden', materialType: 'text', textContent: 'Notes.' }] };
        const questions = Array.from({ length: 6 }, (_, i) => ({ position: i + 1, question: { id: `00000000-0000-4000-8008-${String(i + 1).padStart(12, '0')}`, skillId: ownedSkill,
            prompt: `Question ${i + 1}: what does this loop print?`, kind: 'single_choice', difficulty: 'easy', options: ['A', 'B'], correctOptions: [true, false] } }));
        const reads = {
            [`/api/instructor/courses/${ownedCourse}`]: { id: ownedCourse, title: 'Introduction to Programming', description: 'Programming', publicationStatus: 'hidden', prerequisiteDescription: null,
                chapters: [{ id: ownedChapter, title: 'Getting Started', position: 1, lessons: [lesson] }] },
            [`/api/instructor/courses/${ownedCourse}/skill-graph`]: { courseId: ownedCourse, skills: [{ id: ownedSkill, name: 'Loops', description: null }], prerequisites: [], mappings: [] },
            [`/api/courses/${ownedCourse}/quizzes/${ownedQuiz}`]: { id: ownedQuiz, courseId: ownedCourse, title, kind: 'practice', timeLimitSeconds: 300, published: false, questionCount: 6, questions },
            [`/api/courses/${ownedCourse}/owned-assignments/${ownedAssignment}`]: { id: ownedAssignment, courseId: ownedCourse, lessonId: null, title, instructions: 'Line\n'.repeat(30),
                deadlineAt: '2026-12-15T11:00:00Z', publicationStatus: 'hidden', submissionCount: 0, gradedCount: 0 },
        };
        const writes = [];
        await page.route('**/api/**', route => {
            const request = route.request(), p = new URL(request.url()).pathname;
            if (request.method() !== 'GET' && !p.startsWith('/api/auth/')) { writes.push(`${request.method()} ${p}`); return route.fulfill(problem(500, 'No writes in layout checks', p)); }
            return reads[p] ? route.fulfill(ok(reads[p])) : route.fallback();
        });
        api.state.restore = true;
        await open(page, editors[name].path);
        await page.getByRole('region', { name: editors[name].bar, exact: true }).waitFor();
        return writes;
    };
    /** Tab from `start` until focus enters the bar or leaves main; every focused control outside the bar is clear of it. */
    const tabClearance = async (page, start, barLabel) => {
        await start.focus(); const seen = [];
        for (let i = 0; i < 30; i++) {
            await page.keyboard.press('Tab');
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const m = await page.evaluate(label => {
                const active = document.activeElement, bar = document.querySelector(`[aria-label="${label}"]`);
                if (!active || !document.querySelector('main').contains(active) || bar.contains(active)) return null;
                const r = (active.closest('.MuiInputBase-root') ?? active).getBoundingClientRect(), b = bar.getBoundingClientRect();
                const top = document.querySelector('header').getBoundingClientRect().bottom;
                return { name: active.getAttribute('aria-label') || active.textContent.slice(0, 40) || active.tagName, top: r.top, bottom: r.bottom, barTop: b.top, headerBottom: top,
                    // Fits above the bar: fully clear. Taller than the room: its top is in view and it fills the room.
                    clear: r.bottom <= b.top + 0.5 || (r.height > b.top - top && r.top >= top - 0.5 && r.top <= top + 16.5) };
            }, barLabel);
            if (!m) break;
            seen.push(m); assert(m.clear, `focused control clear of the sticky bar ${JSON.stringify(m)}`);
        }
        assert(seen.length > 0, 'keyboard reached controls before the bar');
        return seen;
    };
    const long = 'Long assignment instructions and evaluation requirements '.repeat(12).trim();
    for (const [name, viewport, title] of [['quiz', { width: 360, height: 600 }, long], ['quiz', { width: 844, height: 390 }, 'Variables check'], ['assignment', { width: 1280, height: 720 }, long],
        ['assignment', { width: 844, height: 390 }, 'Lab 1'], ['lesson', { width: 390, height: 844 }, long], ['lesson', { width: 844, height: 390 }, 'Intro to Variables']]) {
        await run(`production ${name} editor sticky save ${viewport.width}x${viewport.height}${title === long ? ' long title' : ''}`, viewport, viewport.width % 3 ? 'light' : 'dark', async (page, api) => {
            const writes = await openEditor(page, api, name, title);
            const { bar, field } = editors[name];
            await page.evaluate(() => scrollTo(0, 0)); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const initial = await page.evaluate(label => {
                const header = document.querySelector('main header'), h = header.getBoundingClientRect(), region = document.querySelector(`[aria-label="${label}"]`), r = region.getBoundingClientRect();
                let next = header.nextElementSibling; while (next && next.getBoundingClientRect().height === 0) next = next.nextElementSibling;
                const button = region.querySelector('button'), b = button.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
                return { headerHeight: h.height, gap: next.getBoundingClientRect().top - h.bottom, bar: { top: r.top, bottom: r.bottom }, viewport: innerHeight,
                    // A disabled MUI button has pointer-events:none; its bar receives the hit.
                    hit: button.contains(hit) || (button.disabled && region.contains(hit)) };
            }, bar);
            near(initial.gap, 32, 'header owns its 32 px separation');
            assert(initial.bar.top >= 0 && initial.bar.bottom <= initial.viewport && initial.hit, `save action on the first viewport ${JSON.stringify(initial)}`);
            await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
            const end = await page.evaluate(label => { const r = document.querySelector(`[aria-label="${label}"]`).getBoundingClientRect(), m = document.querySelector('main').getBoundingClientRect();
                return { visible: r.top >= 0 && r.bottom <= innerHeight, below: m.bottom - r.bottom }; }, bar);
            assert(end.visible && end.below <= 48.5, `bar settles above the page padding only ${JSON.stringify(end)}`);
            await page.evaluate(() => scrollTo(0, 0));
            const focus = await tabClearance(page, page.getByRole('textbox', { name: field }), bar);
            // Backwards from the end: the sticky top bar never hides the focused control (document scroll padding).
            await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
            await page.evaluate(label => { const bar = document.querySelector(`[aria-label="${label}"]`);
                [...document.querySelectorAll('main button:not([disabled]), main input:not([disabled]), main textarea:not([disabled]), main a[href]')].filter(el => !bar.contains(el)).at(-1).focus(); }, bar);
            const reverse = [];
            for (let i = 0; i < 30; i++) {
                await page.keyboard.press('Shift+Tab');
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                const m = await page.evaluate(() => {
                    const active = document.activeElement; if (!active || !document.querySelector('main').contains(active)) return null;
                    const r = (active.closest('.MuiInputBase-root') ?? active).getBoundingClientRect(), top = document.querySelector('header').getBoundingClientRect().bottom;
                    const shown = Math.min(r.bottom, innerHeight) - Math.max(r.top, top);
                    return { name: active.getAttribute('aria-label') || active.textContent.slice(0, 40) || active.tagName, top: r.top, bottom: r.bottom, headerBottom: top, shown, height: r.height };
                });
                if (!m) break;
                reverse.push(m); assert(m.shown >= Math.min(44, m.height / 2), `reverse focus not hidden under the top bar ${JSON.stringify(m)}`);
            }
            assert.deepEqual(writes, [], 'layout checks never write');
            return { initial, end, focus: focus.length, reverse: reverse.length };
        });
    }
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
        await run(`production lesson Q&A focus clear of the action bar ${viewport.width}x${viewport.height}`, viewport, 'light', async (page, api) => {
            await openLesson(page, api);
            const focus = await tabClearance(page, page.getByRole('button', { name: 'Copy code', exact: true }), 'Lesson actions');
            assert(focus.some(m => m.name === 'TEXTAREA' || /question/i.test(m.name)), `Q&A controls reached ${JSON.stringify(focus.map(m => m.name))}`);
            return { focus };
        });
    }
    for (const scenario of ['success', 'pointer activation', 'interim focus', 'pointer interruption', 'keyboard interruption', 'blur', 'visibility', 'failed refresh']) await run(`lesson refresh focus ${scenario}`, { width: 390, height: 844 }, 'light', async (page, api) => {
        const state = await openLesson(page, api);
        await page.getByRole('button', { name: 'Mark as complete', exact: true }).click();
        await page.getByRole('alert').filter({ hasText: 'Completion saved.' }).waitFor();
        state.holdProgress = true; state.failRead = scenario === 'failed refresh';
        const refresh = page.getByRole('button', { name: 'Refresh progress', exact: true });
        if (scenario === 'pointer activation') await refresh.click();
        else { await refresh.focus(); await page.keyboard.press('Enter'); }
        await page.getByText('Loading lesson…', { exact: true }).waitFor();
        await page.waitForFunction(() => document.activeElement === document.body);
        if (scenario === 'interim focus') {
            const shellControl = page.locator('header button:visible').first(); await shellControl.focus(); await shellControl.evaluate(el => el.blur());
        }
        if (scenario === 'pointer interruption') await page.mouse.click(2, 2); // Non-focusable header background.
        if (scenario === 'keyboard interruption') await page.keyboard.press('ArrowDown');
        if (scenario === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        if (scenario === 'visibility') await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        assert(state.releaseProgress, 'the canonical recovery read is held');
        state.holdProgress = false; state.releaseProgress();
        if (scenario === 'failed refresh') {
            await page.getByText("Couldn't load lesson", { exact: true }).waitFor(); state.failRead = false;
            await page.getByRole('button', { name: 'Try again', exact: true }).focus(); await page.keyboard.press('Enter');
        }
        const status = page.getByRole('status').filter({ hasText: 'Lesson completed' }); await status.waitFor();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const focused = await status.evaluate(el => el === document.activeElement);
        assert.equal(focused, scenario === 'success' || scenario === 'pointer activation', 'only the still-owned successful refresh restores completion focus');
        assert.equal(state.completionPuts, 1, 'recovery never replays completion');
        return { scenario, focused, completionPuts: state.completionPuts };
    });
    for (const content of ['lines', 'wrapped']) await run(`tall-field active caret ${content}`, { width: 844, height: 390 }, 'light', async (page, api) => {
        await openEditor(page, api, 'assignment', 'Instructions caret');
        const field = page.getByRole('textbox', { name: 'Instructions', exact: true });
        const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        if (content === 'wrapped') { await field.fill('A naturally wrapping sentence with words and spaces. '.repeat(120)); await settle(); }
        await field.evaluate(el => { el.blur(); const r = el.closest('.MuiInputBase-root').getBoundingClientRect(); scrollTo(0, scrollY + r.top + 400); });
        await settle();
        const measure = () => field.evaluate(el => ({ scroll: scrollY, start: el.selectionStart, end: el.selectionEnd, internal: el.scrollTop,
            top: el.getBoundingClientRect().top, caretTopAtZero: el.getBoundingClientRect().top + el.clientTop + Number.parseFloat(getComputedStyle(el).paddingTop) - el.scrollTop, lineHeight: Number.parseFloat(getComputedStyle(el).lineHeight),
            line: el.value.slice(0, el.selectionEnd).split('\n').length - 1,
            header: document.querySelector('[data-sticky-header]').getBoundingClientRect().bottom,
            bar: document.querySelector('[aria-label="Save assignment"]').getBoundingClientRect().top, focused: el === document.activeElement }));
        const box = await field.boundingBox(), before = await measure();
        assert(await field.evaluate(el => document.elementFromPoint(el.getBoundingClientRect().left + 30, 200) === el), 'click reaches visible text');
        await page.mouse.click(box.x + 30, 200); await settle(); const selected = await measure();
        assert(selected.focused && selected.end > 0, 'native click selects text beyond initial entry');
        near(selected.scroll, before.scroll, 'visible caret never jumps to the field top');
        if (content === 'lines') {
            const caret = selected.top + selected.line * selected.lineHeight - selected.internal;
            assert(caret > selected.header && caret + selected.lineHeight < selected.bar, 'selected caret remains between sticky surfaces');
        }
        await page.getByRole('region', { name: 'Save assignment', exact: true }).evaluate(el => { el.style.paddingBottom = '24px'; });
        await settle(); await page.setViewportSize({ width: 844, height: 370 }); await settle();
        const retained = await measure(); near(retained.scroll, selected.scroll, 'retained accessible caret survives bar growth and resize');
        assert.equal(retained.end, selected.end, 'selection is preserved'); assert(retained.focused, 'focus is preserved');
        // A collapsed selection at zero is still a caret, not an instruction to align the entire tall field.
        await field.evaluate(el => { el.setSelectionRange(0, 0); el.dispatchEvent(new Event('select', { bubbles: true })); });
        await settle();
        await field.evaluate(el => {
            const top = document.querySelector('[data-sticky-header]').getBoundingClientRect().bottom;
            scrollTo(0, scrollY + el.getBoundingClientRect().top - top - 80);
        });
        await settle(); const zeroBefore = await measure();
        assert(zeroBefore.top > zeroBefore.header + 60 && zeroBefore.top + zeroBefore.lineHeight < zeroBefore.bar - 8, 'beginning caret is already clear');
        await page.keyboard.press('Shift'); await settle(); const zeroAfter = await measure();
        near(zeroAfter.scroll, zeroBefore.scroll, 'an already visible zero-position caret never jumps');
        assert.equal(zeroAfter.start, 0); assert.equal(zeroAfter.end, 0);
        await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await settle();
        near((await measure()).scroll, zeroAfter.scroll, 'layout changes retain the visible zero-position editing caret');
        await field.evaluate(el => {
            const header = document.querySelector('[data-sticky-header]').getBoundingClientRect().bottom;
            scrollTo(0, scrollY + el.getBoundingClientRect().top - header + 20);
        });
        await settle(); const zeroObscured = await measure();
        assert(zeroObscured.caretTopAtZero < zeroObscured.header, `zero-position caret starts behind the header clearance: ${JSON.stringify(zeroObscured)}`);
        await page.keyboard.press('Shift'); await settle(); const zeroRevealed = await measure();
        assert(zeroRevealed.caretTopAtZero >= zeroRevealed.header && zeroRevealed.caretTopAtZero + zeroRevealed.lineHeight <= zeroRevealed.bar, `the next clearance check reveals the zero-position caret: ${JSON.stringify(zeroRevealed)}`);
        assert.equal(zeroRevealed.start, 0); assert.equal(zeroRevealed.end, 0); assert(zeroRevealed.focused);
        return { content, before, selected, retained, zeroBefore, zeroAfter, zeroObscured, zeroRevealed };
    });
    // CR-03: real production textarea boxes, native focus and deferred resize handling.
    for (const viewport of [{ width: 320, height: 600 }, { width: 390, height: 844 }, { width: 599, height: 600 },
        { width: 600, height: 600 }, { width: 640, height: 360 }, { width: 844, height: 390 }, { width: 1280, height: 720 }]) {
        await run(`tall-field focus clearance ${viewport.width}x${viewport.height}`, viewport, viewport.width % 2 ? 'dark' : 'light', async (page, api) => {
            await page.addInitScript(() => {
                window.__clearanceRegistrations = { observers: 0, resize: 0 };
                const Observer = window.ResizeObserver;
                window.ResizeObserver = class extends Observer { constructor(callback) { super(callback); window.__clearanceRegistrations.observers++; } };
                const add = window.addEventListener.bind(window);
                window.addEventListener = (type, ...args) => { if (type === 'resize') window.__clearanceRegistrations.resize++; return add(type, ...args); };
            });
            await openEditor(page, api, 'assignment', 'Tall instructions');
            const field = page.getByRole('textbox', { name: 'Instructions', exact: true });
            await field.evaluate(el => { const box = el.closest('.MuiInputBase-root'); box.style.height = '900px'; el.style.height = '860px'; });
            const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const place = async top => {
                await field.evaluate((el, top) => { el.focus({ preventScroll: true }); const r = el.closest('.MuiInputBase-root').getBoundingClientRect(); scrollTo(0, scrollY + r.top - top); }, top);
                await settle();
            };
            const measure = () => field.evaluate(el => ({ top: el.closest('.MuiInputBase-root').getBoundingClientRect().top,
                clearance: document.querySelector('header').getBoundingClientRect().bottom + 8, scroll: scrollY,
                focused: el === document.activeElement, caret: el.selectionStart, internal: el.scrollTop,
                caretTop: el.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(el).paddingTop)
                    + (el.value.slice(0, el.selectionEnd).split('\n').length - 1) * Number.parseFloat(getComputedStyle(el).lineHeight) - el.scrollTop,
                lineHeight: Number.parseFloat(getComputedStyle(el).lineHeight),
                barTop: document.querySelector('[aria-label="Save assignment"]').getBoundingClientRect().top }));
            await field.focus(); await settle(); await settle();
            await place(50); const before = await measure();
            assert(before.scroll > 50 && before.top < before.clearance, `negative-scroll precondition is attainable ${JSON.stringify(before)}`);
            await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await settle();
            const negative = await measure(); near(negative.top, negative.clearance, 'CR-03 restores tall field top'); assert(negative.scroll < before.scroll, `negative adjustment actually occurred ${JSON.stringify({ before, negative })}`);
            await page.screenshot({ path: path.join(dir, `tall-field-${viewport.width}x${viewport.height}.png`) });
            await place(200); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await settle();
            const positive = await measure(); near(positive.top, positive.clearance, 'positive correction maximizes the visible field');
            await page.evaluate(() => { for (let n = 0; n < 5; n++) window.dispatchEvent(new Event('resize')); }); await settle();
            const stable = await measure(); near(stable.scroll, positive.scroll, 'boundary causes no repeated jump');
            await field.press('x'); await settle(); await settle(); // Dirty-state layout and bar wrapping settle first.
            const registrations = await page.evaluate(() => ({ ...window.__clearanceRegistrations }));
            await page.evaluate(() => { window.__clearanceScrollCalls = []; const scroll = window.scrollBy.bind(window); window.scrollBy = (...args) => { window.__clearanceScrollCalls.push(args); return scroll(...args); }; });
            await field.press('ArrowDown'); await field.pressSequentially('more text'); await settle();
            const typed = await measure();
            assert.equal(await page.evaluate(() => window.__clearanceScrollCalls.length), 0, 'typing schedules no helper scroll (native caret scrolling remains available)');
            assert(typed.focused, 'typing retains focus');
            assert.deepEqual(await page.evaluate(() => window.__clearanceRegistrations), registrations, 'ordinary typing adds no observers or resize listeners');
            // A wrapping/growing bar uses its actual geometry, and resize retains the same input.
            await page.getByRole('region', { name: 'Save assignment', exact: true }).evaluate(el => { el.style.paddingBottom = '100px'; }); await settle();
            assert((await measure()).focused, 'bar growth preserves focus');
            await page.setViewportSize({ width: viewport.width, height: Math.max(300, viewport.height - 40) }); await settle();
            const resized = await measure();
            assert(resized.caretTop >= resized.clearance - 1 && resized.caretTop + resized.lineHeight <= resized.barTop - 8 + 1,
                `resize keeps the edited caret clear, rather than repositioning the field top ${JSON.stringify(resized)}`);
            return { before, negative, positive, stable, typed, resized };
        });
    }
    for (const [route, focus] of [['/login', false], ['/register', false], ['/forgot-password', false], ['/', false], ['/courses', false], ['/preview?screen=quiz-attempt', true]]) {
        for (const width of [390, 599, 600, 1280]) await run(`shell scroll padding ${route} ${width}px`, { width, height: 600 }, width % 2 ? 'dark' : 'light', async (page) => {
            await page.goto(new URL(route, baseUrl).href);
            if (focus) await page.getByRole('button', { name: 'Submit quiz', exact: true }).waitFor();
            else await page.locator('main h1').first().waitFor();
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const m = await page.evaluate(() => {
                const header = [...document.querySelectorAll('header')].find(el => getComputedStyle(el).position === 'sticky');
                return { padding: Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0,
                    expected: header ? header.getBoundingClientRect().height + 8 : 0 };
            });
            near(m.padding, m.expected, 'document reserves exactly the mounted sticky header');
            // Exercise native focus, scrollIntoView and both Tab directions against actual painted geometry.
            const targets = await page.locator('main input, main textarea, main button, main a[href]').evaluateAll(nodes => nodes
                .filter(el => !el.disabled && el.tabIndex >= 0 && el.getBoundingClientRect().width > 0).length);
            const focusSamples = [];
            if (targets) {
                await page.locator('main').evaluate(main => {
                    const targets = [...main.querySelectorAll('input, textarea, button, a[href]')].filter(el => !el.disabled && el.tabIndex >= 0 && el.getBoundingClientRect().width > 0);
                    const target = targets.at(-1); target.focus(); target.scrollIntoView({ block: 'start' });
                });
                for (const key of [null, 'Shift+Tab', 'Tab']) {
                    if (key) await page.keyboard.press(key);
                    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                    const visible = await page.evaluate(() => {
                        const el = document.activeElement; if (!document.querySelector('main').contains(el)) return null;
                        const r = el.getBoundingClientRect(), header = document.querySelector('[data-sticky-header]')?.getBoundingClientRect();
                        return { top: r.top, bottom: r.bottom, shown: Math.min(innerHeight, r.bottom) - Math.max(r.top, header?.bottom ?? 0), height: r.height };
                    });
                    if (visible) { assert(visible.shown >= Math.min(44, visible.height) - 1, `native shell focus remains visible ${JSON.stringify(visible)}`); focusSamples.push(visible); }
                }
            }
            return { ...m, focusSamples };
        }, { restore: false });
    }
    for (const width of [320, 1280]) {
        await run(`interactive skill chip targets and containment ${width}px`, { width, height: 844 }, width === 320 ? 'light' : 'dark', async (page, api) => {
            await open(page, '/preview?screen=lesson-editor&item=l7');
            const icon = page.locator('.MuiChip-deleteIcon').first(); await icon.waitFor();
            const field = page.locator('.MuiAutocomplete-root').first();
            await field.getByRole('combobox').focus();
            await page.keyboard.press('Escape');
            await icon.evaluate(el => el.scrollIntoView({ block: 'center' }));
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            assert(await owns44pxTarget(icon), 'the entire 44px delete target belongs to the chip');
            const utilities = field.locator('.MuiAutocomplete-endAdornment button:visible');
            assert.equal(await utilities.count(), 2, 'clear and popup utilities are both exercised');
            for (const utility of await utilities.all()) {
                assert(await owns44pxTarget(utility), `${await utility.getAttribute('aria-label')} owns its entire 44px target`);
            }
            assert.equal(await field.locator('.MuiInputBase-root').evaluate(el => getComputedStyle(el).paddingRight), '9px', 'normal-flow utilities have no positioned-adornment padding');
            const geometry = await icon.evaluate(el => {
                const r = el.getBoundingClientRect(), utility = el.closest('.MuiInputBase-root').querySelector('.MuiAutocomplete-endAdornment').getBoundingClientRect();
                return { width: r.width, height: r.height, clear: r.right <= utility.left || utility.right <= r.left || r.bottom <= utility.top || utility.bottom <= r.top,
                    pageFits: document.documentElement.scrollWidth <= innerWidth + 1,
                    materialsFit: [...document.querySelectorAll('main li')].every(li => li.getBoundingClientRect().right <= innerWidth + 1) };
            });
            assert(geometry.width >= 44 && geometry.height >= 44 && geometry.clear && geometry.pageFits && geometry.materialsFit, JSON.stringify(geometry));
            const count = await page.locator('.MuiChip-deleteIcon').count(); await icon.click();
            assert.equal(await page.locator('.MuiChip-deleteIcon').count(), count - 1, 'delete changes only the sample selection');
            await field.getByRole('combobox').focus();
            await page.keyboard.press('ArrowDown');
            await page.getByRole('option', { selected: false }).first().click();
            await page.keyboard.press('Escape');
            await field.getByRole('combobox').focus();
            const clear = field.getByRole('button', { name: 'Clear', exact: true });
            await clear.scrollIntoViewIfNeeded();
            const target = await clear.boundingBox();
            await clear.click({ position: { x: target.width - .5, y: target.height / 2 } });
            assert.equal(await field.locator('.MuiChip-root').count(), 0, 'the clear target edge clears selections instead of opening the popup');
            assert.equal(await page.getByRole('listbox').count(), 0);
            assert.equal(api.state.requests.length, 0, 'preview controls never call the API');
            return geometry;
        }, { restore: false });
    }
    await browser.close();
    return result;
}

// FE22-IR-04/05: real text geometry and hit targets in the production shell.
async function runFE22TargetedEngine(playwright, engine, baseUrl) {
    const result = { engine, passed: [], failed: [], measurements: [], pageErrors: [], notExercised: ['Native browser zoom', 'Physical devices', 'Screen readers', 'Real backend'] };
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); } catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version();
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    try {
        for (const width of [390, 1024]) {
            const name = `report details keyboard scroll ${width}px`;
            if (flag('case') && !name.includes(flag('case'))) continue;
            const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
            try {
                const api = createApi(); api.state.role = 'Administrator'; api.state.restore = true;
                const page = await context.newPage(); page.setDefaultTimeout(6000);
                page.on('pageerror', error => result.pageErrors.push({ name, error: String(error) }));
                const report = { reportId: instructorId, status: 'open', reason: 'Report reason\n'.repeat(50), createdAt: '2026-11-29T01:00:00Z', resolvedAt: null,
                    reporterId: instructorId, reporterDisplayName: 'Synthetic reporter', targetType: 'discussion_post', postId: instructorId,
                    postContent: 'Full reported content\n'.repeat(100) + 'REPORT CONTENT END', postAuthorId: instructorId, postAuthorDisplayName: 'Synthetic author', postHidden: true,
                    lessonId: instructorId, lessonTitle: 'Lesson context', lessonPublicationStatus: 'published', courseId: instructorId, courseTitle: 'Course context' };
                const requests = [];
                await page.route('**/api/**', route => {
                    requests.push(route.request().method() + ' ' + new URL(route.request().url()).pathname);
                    return new URL(route.request().url()).pathname === '/api/admin/content-reports'
                        ? route.fulfill(ok({ content: [report], page: 0, size: 20, totalElements: 1, totalPages: 1 })) : api.handle(route);
                });
                await page.goto(new URL('/admin/reports', baseUrl).href);
                const trigger = page.getByRole('button', { name: /^Review report/ }); await trigger.click();
                const sheet = page.getByRole('dialog', { name: 'Report details', exact: true }), close = sheet.getByRole('button', { name: 'Close report details' });
                const region = sheet.getByRole('region', { name: 'Report content and context', exact: true });
                await close.focus(); await page.keyboard.press('Tab');
                assert(await region.evaluate(n => n === document.activeElement), 'real Tab navigation reaches the actual scroll region');
                const before = await region.evaluate(n => ({ top: n.scrollTop, height: n.clientHeight, total: n.scrollHeight, box: n.getBoundingClientRect().toJSON() }));
                assert(before.total > before.height * 2 && before.top === 0, 'content genuinely exceeds the initial viewport');
                const text = region.getByText(report.postContent, { exact: true });
                const bottomBefore = await text.boundingBox(); assert(bottomBefore.y + bottomBefore.height > before.box.bottom, 'end of reported content is initially inaccessible without scrolling');
                await page.keyboard.press('End');
                await page.waitForFunction(() => document.querySelector('[role="region"][aria-label="Report content and context"]').scrollTop > 0);
                // Native scrolling can animate even under reduced motion. Wait for its actual endpoint.
                await page.waitForFunction(() => { const n = document.querySelector('[role="region"][aria-label="Report content and context"]'); return n.scrollTop + n.clientHeight >= n.scrollHeight - 1; });
                const after = await region.evaluate(n => ({ top: n.scrollTop, box: n.getBoundingClientRect().toJSON(), focus: n === document.activeElement,
                    outline: getComputedStyle(n).outlineStyle, offset: getComputedStyle(n).outlineOffset }));
                const bottomAfter = await text.boundingBox();
                assert(after.focus && after.top > before.top && bottomAfter.y + bottomAfter.height <= after.box.bottom + 1 && bottomAfter.y + bottomAfter.height >= after.box.y, 'keyboard reveals the complete end of reported content');
                assert.equal(after.outline, 'solid'); assert.equal(after.offset, '-2px');
                await page.screenshot({ path: path.join(dir, `report-scroll-${width}.png`), animations: 'disabled' });
                await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Hide content');
                const sheetNode = await sheet.elementHandle();
                await page.keyboard.press('Enter');
                const confirmation = page.getByRole('dialog', { name: 'Hide this content?', exact: true }); await confirmation.waitFor();
                const confirmationNode = await confirmation.elementHandle();
                assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cancel');
                await page.keyboard.press('Escape');
                // Role queries exclude aria-hidden retiring modals before their transition ends.
                // Wait for physical removal before sending Escape to the underlying Drawer.
                await page.waitForFunction(n => !n.isConnected, confirmationNode);
                await page.waitForFunction(() => document.activeElement?.textContent === 'Hide content');
                await page.keyboard.press('Escape'); await page.waitForFunction(n => !n.isConnected, sheetNode);
                await page.waitForFunction(() => document.querySelector('button[aria-label^="Review report"]') === document.activeElement);
                assert(await trigger.evaluate(n => n === document.activeElement), 'Escape restores the original Review trigger');
                assert(!requests.some(r => r.startsWith('PUT ')), 'reading and cancellation never admit a write');
                result.measurements.push({ name, before, after }); result.passed.push(name); console.log(`PASS [${engine}] ${name}`);
            } catch (error) { result.failed.push({ name, error: String(error), stack: error.stack }); console.log(`FAIL [${engine}] ${name}: ${error}`); }
            finally { await context.close(); }
        }
        if (flag('fixture-url')) for (const [width, scale] of [[390, 1], [599, 1], [1280, 1], [390, 2]]) {
            const name = `header no-navigation ${width}px ${scale * 100}%`;
            if (flag('case') && !name.includes(flag('case'))) continue;
            const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
            try {
                const page = await context.newPage(); page.setDefaultTimeout(6000);
                page.on('pageerror', error => result.pageErrors.push({ name, error: String(error) }));
                await page.goto(new URL('/courses?role=Administrator&name=short&navigation=none', flag('fixture-url')).href);
                const home = page.getByRole('link', { name: 'CodeMastery home', exact: true }); await home.waitFor();
                await page.evaluate(() => document.fonts.ready);
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                await page.evaluate(scale => { document.documentElement.style.fontSize = `${16 * scale}px`; }, scale);
                await page.evaluate(() => document.fonts.ready);
                await page.waitForFunction(({ width, scale }) => Math.abs(Number.parseFloat(getComputedStyle(document.querySelector('[data-wordmark]')).fontSize) - (width < 600 ? 22.5 : 25) * scale) < .1, { width, scale });
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                const data = await page.locator('header').evaluate(header => {
                    const slot = header.querySelector('[data-brand-slot]'), word = header.querySelector('[data-wordmark]'), brand = header.querySelector('[aria-label="CodeMastery home"]');
                    const r = n => n.getBoundingClientRect().toJSON(), style = getComputedStyle(word);
                    const range = document.createRange(); range.selectNodeContents(word);
                    const ink = range.getBoundingClientRect();
                    return { slot: r(slot), brand: r(brand), word: r(word), ink: ink.toJSON(), compact: style.clip !== 'auto' || style.clipPath !== 'none',
                        docWidth: document.documentElement.scrollWidth, viewport: innerWidth, nav: header.querySelectorAll('[data-nav-item]').length };
                });
                if (width >= 900) {
                    await page.locator('[data-brand-slot]').evaluate(slot => {
                        const actions = slot.parentElement.lastElementChild;
                        actions.dataset.wordmarkRecovery = ''; actions.style.width = '1200px'; actions.style.flexShrink = '0';
                    });
                    await page.waitForFunction(() => document.querySelector('header [data-wordmark]').getBoundingClientRect().width <= 1);
                    await page.locator('[data-wordmark-recovery]').evaluate(actions => { actions.style.removeProperty('width'); actions.style.removeProperty('flex-shrink'); });
                    await page.waitForFunction(() => document.querySelector('header [data-wordmark]').getBoundingClientRect().width > 100);
                    // Keep viewport and action dimensions fixed; only the intrinsic text size may wake recovery.
                    await page.locator('[data-brand-slot]').evaluate(slot => {
                        const host = slot.parentElement, actions = host.lastElementChild, style = getComputedStyle(host);
                        const word = host.querySelector('[data-wordmark]'), home = host.querySelector('[aria-label="CodeMastery home"]');
                        const available = home.getBoundingClientRect().width + word.getBoundingClientRect().width / 2;
                        actions.style.width = `${host.getBoundingClientRect().width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight) - Number.parseFloat(style.columnGap) * (host.children.length - 1) - available}px`;
                        actions.style.height = `${actions.getBoundingClientRect().height}px`; actions.style.overflow = 'hidden'; actions.dataset.textRecovery = '';
                    });
                    await page.waitForFunction(() => document.querySelector('header [data-wordmark]').getBoundingClientRect().width > 100);
                    const actionWidth = await page.locator('[data-text-recovery]').evaluate(el => el.getBoundingClientRect().width);
                    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
                    await page.waitForFunction(() => document.querySelector('header [data-wordmark]').getBoundingClientRect().width <= 1);
                    await page.evaluate(() => { document.documentElement.style.fontSize = '16px'; });
                    await page.waitForFunction(() => document.querySelector('header [data-wordmark]').getBoundingClientRect().width > 100);
                    assert.equal(await page.locator('[data-text-recovery]').evaluate(el => el.getBoundingClientRect().width), actionWidth);
                    await page.locator('[data-text-recovery]').evaluate(el => { el.style.removeProperty('width'); el.style.removeProperty('height'); el.style.removeProperty('overflow'); });
                }
                assert.equal(data.nav, 0); assert.equal(data.compact, scale === 2, 'wordmark compacts only when it genuinely cannot fit');
                if (width === 390 && scale === 1) assert(data.slot.width >= data.brand.width - 1 && data.brand.width > data.slot.width / 2, 'brand fits all remaining space but cannot fit half of it');
                assert(data.docWidth <= data.viewport + 1, 'no-navigation header remains contained');
                await page.locator('header').screenshot({ path: path.join(dir, `header-empty-${width}-${scale}.png`) });
                result.measurements.push({ name, ...data }); result.passed.push(name); console.log(`PASS [${engine}] ${name}`);
            } catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${error}`); }
            finally { await context.close(); }
        }
        for (const preference of ['light', 'dark']) for (const forcedColors of engine === 'chromium' ? [false, true] : [false]) {
            for (const caller of ['Course editor', 'Skills', 'wrapped Skills']) {
                const name = `segmented focus ${caller} ${preference}${forcedColors ? ' forced colours' : ''}`;
                if (flag('case') && !name.includes(flag('case'))) continue;
                const wrapped = caller === 'wrapped Skills', routeCaller = caller === 'Course editor';
                const context = await browser.newContext({ viewport: { width: wrapped ? 768 : 390, height: 1000 }, reducedMotion: 'reduce', forcedColors: forcedColors ? 'active' : 'none' });
                try {
                    await context.addInitScript(p => localStorage.setItem('codemastery.theme', p), preference);
                    const page = await context.newPage(); page.setDefaultTimeout(6000);
                    page.on('pageerror', error => result.pageErrors.push({ name, error: String(error) }));
                    await page.goto(new URL('/preview?screen=course-editor', baseUrl).href);
                    if (caller !== 'Course editor') {
                        await page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Skills', exact: true }).click();
                        await page.waitForFunction(() => document.querySelector('[aria-label="Course editor sections"] a[aria-current="page"]')?.textContent === 'Skills');
                    }
                    const group = page.getByRole(routeCaller ? 'navigation' : 'group', { name: routeCaller ? 'Course editor sections' : 'Skill editor sections', exact: true });
                    await group.waitFor();
                    const buttons = group.getByRole(routeCaller ? 'link' : 'button'), labels = await buttons.allTextContents();
                    if (wrapped) {
                        await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
                        await page.waitForFunction(() => Number.parseFloat(getComputedStyle(document.querySelector('[aria-label="Skill editor sections"] button')).fontSize) === 30);
                    }
                    await page.waitForFunction(p => document.documentElement.dataset.colorScheme === p, preference);
                    await page.evaluate(() => document.fonts.ready);
                    if (routeCaller) assert(await group.evaluate(n => {
                        return getComputedStyle(n).flexWrap === 'nowrap' && n.scrollWidth > n.clientWidth;
                    }), 'Course Editor pill destinations scroll within their navigation region below 600px');
                    else assert(await group.evaluate((n, wrapped) => wrapped ? n.clientHeight > 44 : n.scrollWidth > n.clientWidth, wrapped), 'the intended wrapped or scrolling layout is exercised');
                    await buttons.first().focus(); if (!routeCaller) { await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft'); }
                    for (let i = 0; i < labels.length; i++) {
                        if (i) await page.keyboard.press(routeCaller ? 'Tab' : 'ArrowRight');
                        assert.equal(await page.evaluate(() => document.activeElement.textContent), labels[i], 'keyboard focus belongs to the intended segment');
                        const focus = await focusPaint(page, path.join(dir, `${name}-${i}.png`));
                        const target = await buttons.nth(i).evaluate((n, routeCaller) => {
                            const r = n.getBoundingClientRect(), g = n.parentElement.getBoundingClientRect();
                            return { label: n.textContent, box: r.toJSON(), port: g.toJSON(), scroll: n.parentElement.scrollLeft,
                                contained: routeCaller ? r.left - 4 >= g.left - 1 && r.right + 4 <= g.right + 1 && r.height >= 44 && r.width >= 44
                                    : r.left - 4 >= g.left - 1 && r.right + 4 <= g.right + 1,
                                edges: [[r.x + r.width / 2, r.y + 1], [r.x + r.width / 2, r.bottom - 1], [r.x + 1, r.y + r.height / 2], [r.right - 1, r.y + r.height / 2]]
                                    .map(([x, y]) => ({ owned: n.contains(document.elementFromPoint(x, y)), owner: document.elementFromPoint(x, y)?.textContent })) };
                        }, routeCaller);
                        assert(target.contained && target.edges.every(edge => edge.owned), `the focused target and visible focus clearance retain cardinal-edge hit ownership: ${JSON.stringify(target)}`);
                        result.measurements.push({ name, phase: i, focus });
                    }
                    await page.keyboard.press('Enter');
                    if (routeCaller) {
                        await page.waitForURL(url => url.searchParams.get('tab') === 'settings');
                        await buttons.last().and(page.locator('[aria-current="page"]')).waitFor();
                        assert.equal(await buttons.last().getAttribute('aria-current'), 'page');
                        assert.equal(await group.locator('[aria-pressed]').count(), 0);
                        await buttons.first().focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
                        result.measurements.push({ name, phase: 'native Tab recovery', focus: await focusPaint(page, path.join(dir, `${name}-home.png`)) });
                    } else {
                        await page.waitForFunction(label => [...document.querySelectorAll('[aria-label$="editor sections"] button')].some(n => n.textContent === label && n.getAttribute('aria-pressed') === 'true'), labels.at(-1));
                        // A caller may focus its newly selected region; re-enter the group by keyboard.
                        await buttons.last().focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowRight');
                        result.measurements.push({ name, phase: 'last selected', focus: await focusPaint(page, path.join(dir, `${name}-selected.png`)) });
                        assert.equal(await group.locator('button[aria-pressed="true"]').count(), 1, 'selection stays exclusive');
                        await page.keyboard.press('Home');
                        assert.equal(await page.evaluate(() => document.activeElement.textContent), labels[0]);
                        result.measurements.push({ name, phase: 'Home recovery', focus: await focusPaint(page, path.join(dir, `${name}-home.png`)) });
                        if (!wrapped) {
                            const before = await group.evaluate(n => n.scrollLeft), label = await group.getAttribute('aria-label');
                            await group.hover(); await page.mouse.wheel(120, 0);
                            await page.waitForFunction(({ label, before }) => document.querySelector(`[aria-label="${label}"]`).scrollLeft > before, { label, before });
                            await page.keyboard.press('End'); await page.keyboard.press('Home');
                            result.measurements.push({ name, phase: 'keyboard recovery after wheel', focus: await focusPaint(page, path.join(dir, `${name}-wheel-recovery.png`)) });
                            await buttons.first().click();
                            await page.waitForFunction(label => [...document.querySelectorAll('[aria-label$="editor sections"] button')].some(n => n.textContent === label && n.getAttribute('aria-pressed') === 'true'), labels[0]);
                        }
                    }
                    const boxes = await buttons.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().toJSON()));
                    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert(boxes[i].right <= boxes[j].x || boxes[j].right <= boxes[i].x || boxes[i].bottom <= boxes[j].y || boxes[j].bottom <= boxes[i].y, 'targets do not overlap');
                    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'scrolling stays contained');
                    result.passed.push(name); console.log(`PASS [${engine}] ${name}`);
                } catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${error}`); }
                finally { await context.close(); }
            }
        }
        // FE22-IR-06: each key starts from its own retained-focus reflow. A navigation
        // correction must never mask a broken activation-only path.
        const retainedCases = [
            ...['light', 'dark'].flatMap(preference => ['End', 'Enter', 'Space'].map(key => ({ key, preference, geometry: 'resize' }))),
            { key: 'Control+Space', preference: 'light', geometry: 'resize' },
            { key: 'End', preference: 'light', geometry: 'wrapped-to-scroll' },
            { key: 'Home', preference: 'light', geometry: 'deliberate-scroll' },
            { key: 'Space', preference: 'light', geometry: 'pointer-to-keyboard' },
        ];
        for (const { key, preference, geometry } of retainedCases) {
            const name = `segmented retained focus ${geometry} ${key} ${preference}`;
            if (flag('case') && !name.includes(flag('case'))) continue;
            const context = await browser.newContext({ viewport: { width: 768, height: 1000 }, reducedMotion: 'reduce' });
            try {
                await context.addInitScript(p => localStorage.setItem('codemastery.theme', p), preference);
                const page = await context.newPage(); page.setDefaultTimeout(6000);
                page.on('pageerror', error => result.pageErrors.push({ name, error: String(error) }));
                const requests = [];
                await page.route('**/api/**', route => { requests.push(route.request().url()); return route.abort(); });
                await page.goto(new URL('/preview?screen=course-editor', baseUrl).href);
                await page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Skills', exact: true }).click();
                const group = page.getByRole('group', { name: 'Skill editor sections', exact: true });
                await group.waitFor();
                await page.waitForFunction(p => document.documentElement.dataset.colorScheme === p, preference);
                await page.evaluate(() => document.fonts.ready);
                const buttons = group.getByRole('button');
                if (geometry === 'wrapped-to-scroll') {
                    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
                    await page.waitForFunction(() => document.querySelector('[aria-label="Skill editor sections"]').clientHeight > 44);
                }
                // Tab into the real roving group; no programmatic refocus after reflow.
                await buttons.first().click(); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
                assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Skill graph');
                await page.keyboard.press('End');
                if (key === 'Home') await page.keyboard.press('Home');
                const retained = await page.evaluateHandle(() => document.activeElement);
                const snapshot = () => group.evaluate(track => {
                    const n = track.ownerDocument.activeElement, r = n.getBoundingClientRect(), port = track.getBoundingClientRect();
                    return { label: n.textContent, pressed: n.getAttribute('aria-pressed'), box: r.toJSON(), port: port.toJSON(),
                        scroll: track.scrollLeft, wrapped: track.clientHeight > r.height + 1, scrolling: track.scrollWidth > track.clientWidth,
                        pageX: scrollX, pageY: scrollY, pageWidth: document.documentElement.scrollWidth, viewport: innerWidth };
                });
                result.measurements.push({ name, phase: 'wide', ...(await snapshot()) });
                await page.setViewportSize({ width: 390, height: 1000 });
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                assert(await retained.evaluate(n => n === document.activeElement && n.isConnected), 'resize retains the exact focused DOM element');
                const narrowed = await snapshot();
                assert(narrowed.scrolling && !narrowed.wrapped, 'actual narrowed single-row scrolling layout');
                result.measurements.push({ name, phase: 'retained after resize', ...narrowed });
                if (geometry === 'resize') {
                    assert(narrowed.box.left - 4 >= narrowed.port.left - 1 && narrowed.box.right + 4 <= narrowed.port.right + 1,
                        'reflow immediately exposes retained keyboard focus with its paint clearance');
                    // D32-1 reveals retained keyboard focus during reflow. Deliberately
                    // scroll it out again to exercise the separate key-recovery path;
                    // requiring resize itself to leave focus hidden is now obsolete.
                    await group.evaluate(track => { track.scrollLeft = 0; });
                    assert(await retained.evaluate(node => node === document.activeElement), 'native track scrolling retains exact keyboard focus');
                }
                if (geometry === 'deliberate-scroll') {
                    await group.hover(); await page.mouse.wheel(120, 0);
                    await page.waitForFunction(() => document.querySelector('[aria-label="Skill editor sections"]').scrollLeft > 0);
                }
                if (geometry === 'pointer-to-keyboard') {
                    // Adaptive mode is partly visible; press its exposed area without locator auto-scrolling.
                    await buttons.first().click();
                    const b = await buttons.last().boundingBox(), port = await group.boundingBox();
                    assert(b.x < port.x + port.width && b.x + b.width > port.x + port.width, 'pointer target really is partially visible');
                    await group.evaluate(track => {
                        window.__segmentEvents = [];
                        for (const type of ['pointerdown', 'pointerup', 'click']) track.addEventListener(type, event => {
                            window.__segmentEvents.push({ type, label: event.target.closest('button')?.textContent, scroll: track.scrollLeft });
                        });
                    });
                    const before = await group.evaluate(n => n.scrollLeft);
                    await page.mouse.move(Math.min(port.x + port.width - 6, b.x + b.width / 2), b.y + b.height / 2);
                    await page.mouse.down();
                    const down = await group.evaluate(n => n.scrollLeft);
                    await page.mouse.up();
                    const events = await page.evaluate(() => window.__segmentEvents);
                    assert.equal(down, before, 'pointer-down does not reposition the target');
                    assert.deepEqual(events.map(e => [e.type, e.label, e.scroll]), ['pointerdown', 'pointerup', 'click'].map(type => [type, 'Adaptive mode', before]), 'pointer event ownership and geometry stay stable');
                    assert.equal(await buttons.last().getAttribute('aria-pressed'), 'true');
                    result.measurements.push({ name, phase: 'pointer activation', events });
                }
                await group.evaluate(track => {
                    window.__segmentFocusEvents = 0; window.__segmentClicks = 0;
                    track.addEventListener('focusin', () => window.__segmentFocusEvents++);
                    track.addEventListener('click', () => window.__segmentClicks++);
                });
                const beforeKey = await snapshot();
                if (geometry === 'resize') assert(
                    beforeKey.box.x - 4 < beforeKey.port.x - 1 || beforeKey.box.right + 4 > beforeKey.port.right + 1,
                    'pre-key retained target lacks the same 4px clearance required after recovery');
                result.measurements.push({ name, phase: 'before key', ...beforeKey });
                const owner = await page.evaluateHandle(() => document.activeElement);
                await page.keyboard.press(key);
                assert(await owner.evaluate(n => n === document.activeElement), 'same-item interaction retains exact focus ownership');
                const after = await snapshot();
                result.measurements.push({ name, phase: `after ${key}`, ...after });
                result.measurements.push({ name, phase: 'paint', focus: await focusPaint(page, path.join(dir, `${name}.png`)) });
                assert(after.box.left - 4 >= after.port.left - 1 && after.box.right + 4 <= after.port.right + 1,
                    `retained focus interaction exposes complete target and 4px clearance: ${JSON.stringify(after)}`);
                assert.equal(after.pageX, beforeKey.pageX, 'no horizontal document scrolling');
                assert.equal(after.pageY, beforeKey.pageY, 'no vertical document scrolling');
                assert(after.pageWidth <= after.viewport + 1, 'no document overflow');
                if (key === 'End') await page.keyboard.press('Space'); // Original End -> Space reproduction.
                const expected = key === 'Home' ? 'Skill graph' : 'Adaptive mode';
                if (key !== 'Home') await page.waitForFunction(() => document.querySelector('[aria-label="Skill editor sections"] button:last-child').getAttribute('aria-pressed') === 'true');
                assert.equal(await group.locator('button[aria-pressed="true"]').count(), 1, 'exclusive selection');
                assert.equal(await group.locator('button[aria-pressed="true"]').textContent(), expected);
                assert(await owner.evaluate(n => n === document.activeElement), 'activation does not manufacture another focus event');
                assert.equal(await page.evaluate(() => window.__segmentFocusEvents), 0, 'no blur/refocus workaround');
                assert.equal(await page.evaluate(() => window.__segmentClicks), key === 'Home' ? 0 : 1, 'native activation dispatches exactly one click');
                if (geometry === 'pointer-to-keyboard') {
                    // A deliberate wheel away stays put until the next relevant key.
                    await group.hover(); await page.mouse.wheel(-120, 0);
                    await page.waitForFunction(() => document.querySelector('[aria-label="Skill editor sections"]').scrollLeft === 0);
                    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                    assert.equal(await group.evaluate(n => n.scrollLeft), 0, 'no forced snap-back after deliberate scroll');
                    assert(await owner.evaluate(n => n === document.activeElement), 'wheel does not change focus');
                    await page.keyboard.press('End');
                    result.measurements.push({ name, phase: 'same-item recovery after wheel', focus: await focusPaint(page, path.join(dir, `${name}-wheel.png`)) });
                    await page.keyboard.press('ArrowLeft');
                    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Lesson mapping');
                    await page.keyboard.press('ArrowRight');
                    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Adaptive mode');
                    result.measurements.push({ name, phase: 'focus-changing navigation', focus: await focusPaint(page, path.join(dir, `${name}-arrows.png`)) });
                    assert.equal(await buttons.last().getAttribute('aria-pressed'), 'true', 'navigation does not select');
                    await page.setViewportSize({ width: 768, height: 1000 });
                    assert(await owner.evaluate(n => n === document.activeElement), 'narrow-to-wide retains focus');
                    await page.keyboard.press('End');
                    result.measurements.push({ name, phase: 'wide recovery', focus: await focusPaint(page, path.join(dir, `${name}-wide.png`)) });
                }
                assert.equal(requests.length, 0, 'preview remains isolated; exposure sends no API requests');
                await owner.dispose(); await retained.dispose();
                result.passed.push(name); console.log(`PASS [${engine}] ${name}`);
            } catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${error}`); }
            finally { await context.close(); }
        }
        for (const caller of ['FE21 filters', 'FE22 filters', 'horizontal ViewRail']) {
            const name = `segmented shared caller ${caller}`;
            if (flag('case') && !name.includes(flag('case'))) continue;
            const context = await browser.newContext({ viewport: { width: 390, height: 1000 }, reducedMotion: 'reduce' });
            try {
                const api = createApi(); api.state.role = 'Administrator'; api.state.restore = true;
                const page = await context.newPage(); page.setDefaultTimeout(6000);
                page.on('pageerror', error => result.pageErrors.push({ name, error: String(error) }));
                const reads = [], writes = [], previewRequests = [], rail = caller === 'horizontal ViewRail';
                const endpoint = caller === 'FE21 filters' ? '/api/admin/courses' : '/api/admin/content-reports';
                await page.route('**/api/**', route => {
                    const req = route.request(), url = new URL(req.url());
                    if (rail) previewRequests.push(req.method() + ' ' + url.pathname);
                    if (req.method() !== 'GET' && !url.pathname.startsWith('/api/auth/')) writes.push(req.method() + ' ' + url.pathname);
                    if (url.pathname !== endpoint || rail) return api.handle(route);
                    assert.equal(req.method(), 'GET'); reads.push(url.search);
                    return route.fulfill(ok({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
                });
                const initial = rail ? null : page.waitForResponse(r => new URL(r.url()).pathname === endpoint);
                await page.goto(new URL(rail ? '/preview?screen=mastery' : caller === 'FE21 filters' ? '/admin/courses' : '/admin/reports', baseUrl).href);
                if (initial) await initial;
                const group = page.getByRole('group', { name: rail ? 'Map view' : caller === 'FE21 filters' ? 'Publication' : 'Report status', exact: true });
                await group.waitFor(); await page.evaluate(() => document.fonts.ready);
                const buttons = group.getByRole('button'), labels = await buttons.allTextContents();
                const initialSelected = await group.locator('button[aria-pressed="true"]').textContent();
                await buttons.first().focus(); await page.keyboard.press('End'); await page.keyboard.press('Home');
                const selected = () => group.locator('button[aria-pressed="true"]').textContent();
                assert.equal(await selected(), initialSelected);
                const baselineReads = reads.length;
                for (const [index, key] of [[rail ? 0 : 1, 'Enter'], [rail ? 1 : 2, 'Space']]) {
                    const before = reads.length;
                    await page.keyboard.press(index === 0 ? 'Home' : index === 2 ? 'End' : rail ? 'End' : 'ArrowRight');
                    assert.equal(await page.evaluate(() => document.activeElement.textContent), labels[index]);
                    assert.equal(reads.length, before, 'focus navigation never sends a filter request');
                    const response = rail ? null : page.waitForResponse(r => new URL(r.url()).pathname === endpoint);
                    await page.keyboard.press(key);
                    if (response) await response;
                    await page.waitForFunction(({ label, text }) => document.querySelector(`[aria-label="${label}"] button[aria-pressed="true"]`)?.textContent === text,
                        { label: await group.getAttribute('aria-label'), text: labels[index] });
                    if (!rail) {
                        const status = caller === 'FE21 filters' ? ['all', 'published', 'hidden'][index] : ['open', 'resolved', 'dismissed'][index];
                        assert.equal(reads.length, before + 1, 'one native activation sends exactly one authoritative filter request');
                        assert.equal(new URLSearchParams(reads.at(-1)).get(caller === 'FE21 filters' ? 'publicationStatus' : 'status'), status);
                    }
                    await page.keyboard.press(key);
                    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                    assert.equal(reads.length, before + (rail ? 0 : 1), 'repeated activation retains exclusive selection without a duplicate request');
                    assert.equal(await group.locator('button[aria-pressed="true"]').count(), 1);
                    result.measurements.push({ name, phase: `${labels[index]} ${key}`, focus: await focusPaint(page, path.join(dir, `${name}-${index}.png`)) });
                }
                assert.equal(baselineReads, rail ? 0 : 1, 'actual production initial request or network-free preview');
                if (rail) assert.deepEqual(previewRequests, [], 'complete preview journey makes no API request');
                assert.deepEqual(writes, [], 'keyboard exposure does not mutate data');
                const boxes = await buttons.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().toJSON()));
                assert(boxes.every(b => b.width >= 44 && b.height >= 44), 'shared caller targets remain at least 44x44');
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'caller overflow stays contained');
                result.measurements.push({ name, reads, boxes });
                result.passed.push(name); console.log(`PASS [${engine}] ${name}`);
            } catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${error}`); }
            finally { await context.close(); }
        }
        for (const role of [null, 'Administrator', 'Learner', 'Instructor']) for (const width of [359, 360, 389, 390, 599, 600]) {
            for (const scale of width === 360 ? [1, 2] : [1]) for (const count of role === 'Learner' && width === 360 ? [0, 100000] : [0]) {
                const name = `header ${role || 'anonymous'} ${width}px ${scale * 100}% count=${count}`;
                if (flag('case') && !name.includes(flag('case'))) continue;
                const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
                try {
                    const api = createApi(); api.state.role = role; api.state.restore = !!role;
                    const page = await context.newPage();
                    page.on('pageerror', error => result.pageErrors.push({ name, error: String(error) }));
                    await page.route('**/api/**', route => new URL(route.request().url()).pathname === '/api/me/notifications/unread-count'
                        ? route.fulfill(ok({ unreadCount: count })) : api.handle(route));
                    await page.goto(new URL('/courses', baseUrl).href);
                    if (role) await page.locator('[data-account-menu]').waitFor(); else await page.locator('header').first().getByText('Sign in', { exact: true }).waitFor();
                    await page.evaluate(scale => { document.documentElement.style.fontSize = `${16 * scale}px`; }, scale);
                    // Initial React/theme insertion can follow the first visible action. Verify the text actually scaled.
                    await page.waitForFunction(({ size, scale }) => Math.abs(Number.parseFloat(getComputedStyle(document.querySelector('header [data-wordmark]')).fontSize) - size * scale) < .1,
                        { size: width < 390 ? 20 : width < 600 ? 22.5 : 25, scale });
                    await page.evaluate(() => document.fonts.ready);
                    // ResizeObserver/layout and the asynchronous badge settle before the geometry oracle.
                    if (count) await page.locator('[data-wide-header-badge]').waitFor();
                    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                    const data = await page.locator('header').first().evaluate(header => {
                        const rect = n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
                        const word = header.querySelector('[data-wordmark]'), style = getComputedStyle(word), w = rect(word);
                        const range = document.createRange(); range.selectNodeContents(word); const ink = range.getBoundingClientRect();
                        const visible = w.width > 1 && w.height > 1 && style.clip === 'auto' && style.clipPath === 'none' && ink.width <= w.width + 1 && word.contains(document.elementFromPoint(ink.x + ink.width / 2, ink.y + ink.height / 2));
                        const controls = [...header.querySelectorAll('a,button')].filter(n => n.getClientRects().length && n.getBoundingClientRect().width > 0).map(n => ({ name: n.getAttribute('aria-label') || n.textContent, ...rect(n) }));
                        const badge = header.querySelector('[data-wide-header-badge] > span[aria-hidden]');
                        return { viewport: innerWidth, document: document.documentElement.scrollWidth, header: rect(header), headerScroll: header.scrollWidth, wordmark: { visible, ...w }, controls, badge: badge ? rect(badge) : null };
                    });
                    result.measurements.push({ name, ...data });
                    assert(data.document <= width + 1 && data.headerScroll <= width + 1, 'document/header contained');
                    assert.equal(await page.getByRole('link', { name: 'CodeMastery home', exact: true }).count(), 1);
                    for (const c of data.controls) {
                        if (c.name !== 'Sign in') assert(c.width >= 44 && c.height >= 44, `${c.name} target >=44`);
                        assert(c.x >= -0.5 && c.right <= width + 0.5 && c.y >= 0 && c.bottom <= data.header.bottom + 0.5, `${c.name} fully contained`);
                        if (c.name.startsWith('Account menu')) assert(c.width >= 52 && c.height >= 52, 'mobile account >=52');
                    }
                    if (scale === 1 && !count && (width >= 390 || !role && width >= 360)) assert(data.wordmark.visible, 'required wordmark actually visible');
                    if (!role && width === 360 && scale === 2) assert(!data.wordmark.visible, 'large anonymous text compacts only when the complete lockup cannot fit');
                    if (width < 360 || count) assert(!data.wordmark.visible, 'existing compact lockup retained');
                    if (args.includes('--fe18-composed') && role && role !== 'Administrator' && width < 390) assert(!data.wordmark.visible, 'FE18 bounded utility amendment retained');
                    if (data.badge) { assert(data.badge.x >= 0 && data.badge.right <= width && data.badge.y >= 0, 'wide badge contained');
                        for (const c of data.controls.filter(c => !c.name.startsWith('Notifications'))) assert(data.badge.right <= c.x || data.badge.x >= c.right || data.badge.bottom <= c.y || data.badge.y >= c.bottom, 'badge avoids neighboring targets'); }
                    if ([360, 390, 599].includes(width) && role === 'Administrator') await page.locator('header').first().screenshot({ path: path.join(dir, `header-${width}-${scale}.png`) });
                    if ((!role || role === 'Administrator') && width === 360 && scale === 2) {
                        await page.evaluate(() => { document.documentElement.style.fontSize = '16px'; });
                        await page.setViewportSize({ width: 390, height: 844 });
                        await page.waitForFunction(() => { const n = document.querySelector('header [data-wordmark]'), s = getComputedStyle(n); return s.clip === 'auto' && s.clipPath === 'none' && n.getBoundingClientRect().width > 44; });
                        result.measurements.push({ name: 'same-instance wordmark restored after text/viewport recovery', width: 390, scale: 1 });
                    }
                    result.passed.push(name); console.log(`PASS [${engine}] ${name}`);
                } catch (error) { result.failed.push({ name, error: String(error) }); console.log(`FAIL [${engine}] ${name}: ${error}`); }
                finally { await context.close(); }
            }
        }
        const callerName = 'shared scrolling segments retain distinct caller hit areas';
        if (!flag('case') || callerName.includes(flag('case'))) {
            const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
            try {
                const page = await context.newPage();
                page.on('pageerror', error => result.pageErrors.push({ name: callerName, error: String(error) }));
                await page.goto(new URL('/preview?screen=course-editor', baseUrl).href);
                const skills = page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Skills', exact: true });
                await skills.click();
                await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="Course editor sections"] a')].some(n => n.textContent === 'Skills' && n.getAttribute('aria-current') === 'page'));
                assert.equal(await skills.getAttribute('aria-current'), 'page', 'Skills never dispatches the neighboring Assessments action');
                for (const label of ['Skill graph', 'Lesson mapping', 'Adaptive mode']) {
                    const button = page.getByRole('button', { name: label, exact: true });
                    await button.click();
                    await page.waitForFunction(label => [...document.querySelectorAll('[aria-label="Skill editor sections"] button')].some(n => n.textContent === label && n.getAttribute('aria-pressed') === 'true'), label);
                    assert.equal(await button.getAttribute('aria-pressed'), 'true', `${label} selects itself`);
                    const data = await button.evaluate(n => { const r = n.getBoundingClientRect(); const range = document.createRange(); range.selectNodeContents(n); const text = range.getBoundingClientRect(); return { width: r.width, height: r.height, textInside: text.left >= r.left && text.right <= r.right, centerOwned: n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)), pageWidth: document.documentElement.scrollWidth, viewport: innerWidth }; });
                    assert(data.width >= 44 && data.height >= 44 && data.textInside && data.centerOwned && data.pageWidth <= data.viewport + 1, 'intrinsic segment width and contained track scrolling');
                    result.measurements.push({ name: callerName, label, ...data });
                }
                result.passed.push(callerName); console.log(`PASS [${engine}] ${callerName}`);
            } catch (error) { result.failed.push({ name: callerName, error: String(error) }); console.log(`FAIL [${engine}] ${callerName}: ${error}`); }
            finally { await context.close(); }
        }
    } finally { await browser.close(); }
    return result;
}

// R15 regressions reuse the owned build and closed synthetic transport above.
// PR #345 navigation regressions: back-link semantics, in-app navigation, history restoration, canvas outline and
// canvas reach motion (DESIGN.md › Navigation semantics, Top bar › Canvas reach motion), on the owned build with
// the closed synthetic transport above.
async function runNavigationEngine(playwright, engine, baseUrl) {
    const result = { engine, passed: [], failed: [], measurements: [], pageErrors: [], notExercised: ['Real backend persistence/authorization (see lifecycle-managed e2e/)', 'Screen readers', 'Physical devices', 'Web-font swap timing (fonts are local and load before measurement)'] };
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); } catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version();
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    const c = `/courses/${primaryId}`, title = 'Introduction to Programming';
    const run = async (name, { role = 'Learner', viewport = { width: 1280, height: 900 }, colorScheme = 'light', reducedMotion = 'no-preference', delay = null, options = {} }, body) => {
        if (flag('case') && !name.includes(flag('case'))) return;
        const context = await browser.newContext({ viewport, colorScheme, reducedMotion });
        try {
            const api = createExploratoryApi(role, options);
            // A delayed transport (`delay.test(path)` held for `delay.ms`) exercises restoration behind loading states.
            await context.route(u => new URL(u).pathname.startsWith('/api/'), async route => {
                if (delay?.active && delay.test.test(new URL(route.request().url()).pathname)) await new Promise(r => setTimeout(r, delay.ms));
                return api.handle(route);
            });
            context.on('page', tab => tab.on('pageerror', error => result.pageErrors.push({ name, error: String(error) })));
            const page = await context.newPage(); page.setDefaultTimeout(8000);
            const measured = await body(page, { api, context, delay });
            assert.deepEqual(api.unexpected, [], `${name}: no unexpected requests`);
            result.measurements.push({ name, measured }); result.passed.push(name); console.log(`PASS [${engine}] ${name}`);
        } catch (error) { result.failed.push({ name, error: String(error.message || error).slice(0, 2000) }); console.log(`FAIL [${engine}] ${name}: ${String(error.message || error).split('\n')[0]}`); }
        finally { await context.close(); }
    };
    const settle = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const open = async (page, route) => { await page.goto(new URL(route, baseUrl).href); await page.locator('main h1').first().waitFor(); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(350); };
    const heading = (page, name) => page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
    // A per-run document marker (a counter, not a random value): it survives in-app navigation, never a document load.
    let documents = 0;
    const mark = page => page.evaluate(value => { window.__cmDocument = value; return value; }, ++documents);
    const sameDocument = (page, value) => page.evaluate(v => window.__cmDocument === v, value);
    const length = page => page.evaluate(() => history.length);
    const routePath = page => new URL(page.url()).pathname;
    const back = page => page.locator('main header a').first();
    const backState = async page => ({ label: (await back(page).innerText()).trim(), href: await back(page).getAttribute('href') });
    const applyHistoryTextScale = async (page, scale) => {
        if (scale === 2) await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
        // A reload creates a new document; verify the requested size before sampling its layout.
        await page.waitForFunction(size => getComputedStyle(document.documentElement).fontSize === `${size}px`, 16 * scale);
        await page.evaluate(() => document.fonts.ready);
        return page.locator('html').evaluate(node => getComputedStyle(node).fontSize);
    };
    const pressed = (page, name) => page.getByRole('button', { name, exact: true }).getAttribute('aria-pressed');
    const scrollY = page => page.evaluate(() => Math.round(window.scrollY));
    // PR #366: controlled production journeys; data, history and focus keep their existing owners.
    for (const width of [320, 360, 768, 1024, 1280, 1440]) for (const preference of ['light', 'dark', 'system']) {
        await run(`PR366 Instructor selection ${width}px ${preference}`, { role: 'Instructor', viewport: { width, height: 1000 }, colorScheme: 'dark', reducedMotion: 'reduce' }, async (page, { api, context }) => {
            await context.addInitScript(value => localStorage.setItem('codemastery.theme', value), preference);
            const measurements = [];
            const longTitle = 'Introduction to programming and structured problem solving '.repeat(10);
            api.course.title = longTitle;
            for (const destination of ['/teach/grading', '/teach/learners']) {
                const requestStart = api.requests.length;
                await page.goto(new URL(destination, baseUrl).href);
                const chooser = page.getByRole('combobox', { name: 'Course', exact: true });
                await page.getByRole('heading', { name: 'Start with a course', exact: true }).waitFor();
                assert.equal((await chooser.innerText()).trim(), 'Choose a course');
                const bounds = await chooser.evaluate(element => {
                    const box = element.closest('.MuiTextField-root').getBoundingClientRect();
                    return { width: box.width, left: box.left, right: box.right, viewport: innerWidth,
                        labelled: element.getAttribute('aria-labelledby').split(' ').some(id => document.getElementById(id)?.textContent === 'Course'),
                        overflow: document.documentElement.scrollWidth > innerWidth + 1 };
                });
                assert(bounds.labelled && bounds.width <= 561 && bounds.left >= 0 && bounds.right <= bounds.viewport + 1 && !bounds.overflow, JSON.stringify(bounds));
                assert(!api.requests.slice(requestStart).some(request => /\/learners(?:\/|$)|\/owned-assignments/.test(request.path)), 'no eager learner/assignment reads before selection');
                await chooser.focus(); await chooser.press('ArrowDown');
                const option = page.getByRole('option', { name: longTitle, exact: true }); await option.waitFor();
                assert.equal(await page.getByRole('option', { name: 'Choose a course', exact: true }).getAttribute('aria-disabled'), 'true');
                const menu = await option.evaluate(element => { const box = element.closest('[role="listbox"]').getBoundingClientRect(); return { left: box.left, right: box.right, viewport: innerWidth, wrapped: getComputedStyle(element).whiteSpace !== 'nowrap', overflow: element.scrollWidth > element.clientWidth + 1 }; });
                assert(menu.wrapped && !menu.overflow && menu.left >= 0 && menu.right <= menu.viewport + 1, JSON.stringify(menu));
                await page.keyboard.press('Escape');
                assert(await chooser.evaluate(element => element === document.activeElement), 'menu returns focus to Course');
                if ([360, 1280].includes(width) && preference !== 'system') await page.screenshot({ path: path.join(dir, `pr366-${destination.endsWith('grading') ? 'grading' : 'learners'}-${width}-${preference}.png`) });
                await chooser.press('ArrowDown'); await option.press('Enter');
                if (destination.endsWith('learners')) await page.getByRole('heading', { name: 'Enrolled learners', exact: true }).waitFor();
                else await page.getByRole('button', { name: `View submissions: ${api.assignment.title}`, exact: true }).waitFor();
                const selectedBounds = await chooser.evaluate(element => ({ textFits: element.scrollWidth <= element.clientWidth + 1,
                    overflow: document.documentElement.scrollWidth > innerWidth + 1, wrapped: getComputedStyle(element).whiteSpace !== 'nowrap' }));
                assert.equal((await chooser.innerText()).trim(), longTitle.trim());
                assert(selectedBounds.textFits && selectedBounds.wrapped && !selectedBounds.overflow, JSON.stringify(selectedBounds));
                if (preference === 'system') {
                    await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'light');
                    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'dark');
                    assert.equal((await chooser.innerText()).trim(), longTitle.trim());
                }
                measurements.push({ destination, bounds, menu, selectedBounds });
            }
            return measurements;
        });
    }
    const assertNoAuthoringGraphReads = api => assert(!api.requests.some(request => request.path.endsWith('/skill-graph')), 'global inspection has no authoring graph reads');
    for (const scale of [1, 2]) await run(`PR366 uppercase-origin native history ${scale * 100}%`,
        { role: 'Instructor', reducedMotion: 'reduce', options: { courseId: 'aabbccdd-1234-4def-8abc-1234567890ab' } }, async (page, { api }) => {
            const origin = `/teach/learners/${api.ids.course.toUpperCase()}`, detail = `/teach/learners/${api.ids.course}/${api.ids.learner}`;
            await page.goto(new URL(origin, baseUrl).href);
            await page.getByRole('heading', { name: 'Enrolled learners', exact: true }).waitFor();
            await applyHistoryTextScale(page, scale);
            const documentId = await mark(page), originState = await page.evaluate(() => ({ key: history.state.key, index: history.state.idx }));
            await page.getByRole('link', { name: `Open ${api.learner.displayName}`, exact: true }).click(); await heading(page, api.learner.displayName);
            const entries = await length(page); assert.equal((await backState(page)).href, origin);
            await back(page).click(); await page.getByRole('heading', { name: 'Enrolled learners', exact: true }).waitFor();
            assert.equal(routePath(page), origin); assert.equal(await length(page), entries, 'contextual return adds no history entry');
            assert.deepEqual(await page.evaluate(() => ({ key: history.state.key, index: history.state.idx })), originState, 'the original native entry is reused');
            await page.goForward(); await heading(page, api.learner.displayName); assert.equal(routePath(page), detail);
            await page.goBack(); await page.getByRole('heading', { name: 'Enrolled learners', exact: true }).waitFor(); assert.equal(routePath(page), origin);
            assert(await sameDocument(page, documentId)); assertNoAuthoringGraphReads(api);
            return { origin, detail, originState, entries };
        });
    await run('PR366 graph-read oracle negative control', { role: 'Instructor', reducedMotion: 'reduce' }, async (page, { api }) => {
        await page.goto(new URL(`/teach/learners/${api.ids.course}/${api.ids.learner}`, baseUrl).href); await heading(page, api.learner.displayName);
        // Detail loads its evidence eagerly; wait for the view's actual rendered completion.
        await page.getByRole('button', { name: 'Mastery Map', exact: true }).click();
        await page.getByRole('group', { name: 'Mastery Map views', exact: true }).waitFor();
        assert(api.requests.some(request => request.path === `/api/instructor/courses/${api.ids.course}/learners/${api.ids.learner}/mastery-map`), 'legitimate learner read occurred');
        assertNoAuthoringGraphReads(api);
        const endpoint = `/api/courses/${api.ids.course}/skill-graph`;
        await page.evaluate(async endpoint => { const response = await fetch(endpoint); if (!response.ok) throw new Error('Negative-control graph read was not fulfilled'); await response.json(); }, endpoint);
        assert(api.requests.some(request => request.path === endpoint), 'the supported fixture really received the injected graph read');
        assert.throws(() => assertNoAuthoringGraphReads(api), /global inspection has no authoring graph reads/);
        return { endpoint, permitted: api.requests.filter(request => request.path.endsWith('/mastery-map')), rejected: api.requests.filter(request => request.path === endpoint) };
    });
    for (const scale of [1, 2]) await run(`PR366 global Learners history and native links ${scale * 100}%`, { role: 'Instructor', reducedMotion: 'reduce' }, async (page, { api, context }) => {
        const list = `/teach/learners/${api.ids.course}`, detail = `${list}/${api.ids.learner}`;
        let courseReads = 0;
        page.on('request', request => { if (request.method() === 'GET' && new URL(request.url()).pathname === `/api/instructor/courses/${api.ids.course}`) courseReads++; });
        await page.goto(new URL('/teach/learners', baseUrl).href);
        const initialRootFont = await applyHistoryTextScale(page, scale);
        const chooser = page.getByRole('combobox', { name: 'Course', exact: true });
        await chooser.waitFor(); const documentId = await mark(page);
        await chooser.click(); await page.getByRole('option', { name: title, exact: true }).click();
        await page.getByRole('heading', { name: 'Enrolled learners', exact: true }).waitFor();
        assert.equal(routePath(page), list); assert(await sameDocument(page, documentId));
        assert.equal((await chooser.innerText()).trim(), title);
        assert.equal(await page.getByRole('navigation', { name: 'Course editor sections', exact: true }).count(), 0);
        await page.waitForFunction(() => document.activeElement === document.querySelector('main h1'));
        assert.equal(await page.locator('header a[aria-current="page"][href="/teach/learners"]').count(), 1);
        const learner = page.getByRole('link', { name: `Open ${api.learner.displayName}`, exact: true });
        assert.equal(await learner.getAttribute('href'), detail);
        const native = context.waitForEvent('page'); await learner.click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] });
        const tab = await native; try { await tab.getByRole('heading', { level: 1, name: api.learner.displayName, exact: true }).waitFor(); assert.equal(routePath(tab), detail); } finally { await tab.close(); }
        await learner.click(); await heading(page, api.learner.displayName);
        assert(await sameDocument(page, documentId)); assert.equal(routePath(page), detail);
        const lengthBefore = await length(page); assert.equal((await backState(page)).href, list);
        await back(page).click(); await page.getByRole('heading', { name: 'Enrolled learners', exact: true }).waitFor();
        assert.equal(routePath(page), list); assert.equal(await length(page), lengthBefore);
        await page.goForward(); await heading(page, api.learner.displayName); assert.equal(routePath(page), detail);
        assert.equal(courseReads, 1, 'one shared Course read in the originating document before reload');
        await page.reload(); await heading(page, api.learner.displayName);
        const reloadedRootFont = await applyHistoryTextScale(page, scale);
        assert.equal((await backState(page)).href, list);
        await back(page).click(); await page.getByRole('heading', { name: 'Enrolled learners', exact: true }).waitFor();
        const restoredFonts = await chooser.evaluate(node => ({ root: getComputedStyle(document.documentElement).fontSize, course: getComputedStyle(node).fontSize }));
        assert.equal(restoredFonts.root, `${16 * scale}px`, 'history after reload measures the requested root text size');
        assert.equal(restoredFonts.course, `${16 * scale}px`, 'the Course chooser actually uses the requested text size');
        await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
        assert.equal(routePath(page), list); assert.equal((await chooser.innerText()).trim(), title);
        assertNoAuthoringGraphReads(api);
        return { list, detail, scale, courseReads, initialRootFont, reloadedRootFont, restoredFonts };
    });
    // rAF samples of the header mask; each frame records the bell's x, height and its offset below the bar edge.
    const reachSampler = page => page.evaluate(() => {
        window.__frames = []; window.__sampling = true;
        const read = () => {
            const h = document.querySelector('header[data-sticky-header]'), s = getComputedStyle(h);
            const size = (s.maskSize || s.webkitMaskSize || ''), position = (s.maskPosition || s.webkitMaskPosition || '');
            const layer = position.split(',')[1]?.trim() ?? '', height = Number.parseFloat(size.split(',')[1]?.trim().split(' ')[1] ?? 'NaN');
            const offset = /calc\(100% \+ ([\d.e-]+)px\)/.exec(layer)?.[1] ?? (/^\S+ 100%$/.test(layer) ? '0' : null);
            return { x: Number.parseFloat(layer), height, offset: offset === null ? null : Number(offset), layer, masked: (s.maskImage || s.webkitMaskImage || 'none') !== 'none' };
        };
        const tick = () => { if (!window.__sampling) return; window.__frames.push(read()); requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
    });
    const reachFrames = async page => { await page.waitForTimeout(450); return page.evaluate(() => { window.__sampling = false; return window.__frames; }); };
    const distinct = frames => frames.filter((f, i) => i === 0 || JSON.stringify(f) !== JSON.stringify(frames[i - 1]));
    const assertAttached = (frames, label) => {
        // The bell keeps its 1 px overlap in proportion to its height (15 px tall: 1 px), so its shoulders stay on the bar edge.
        for (const f of frames.filter(f => f.masked && f.height > 0)) assert(f.offset !== null && Math.abs(f.offset - f.height / 15) < 0.06, `${label}: bell attached to the edge ${JSON.stringify(f)}`);
    };
    const navLink = (page, name) => page.locator('header nav').getByRole('link', { name, exact: true });

    const routeCases = ['light', 'dark', 'system'].flatMap(preference => [320, 390, 900, 1440].map(width => ({ preference, width, scale: 1 })));
    routeCases.push({ preference: 'dark', width: 320, scale: 2 }, { preference: 'light', width: 1440, scale: 2 });
    for (const { preference, width, scale } of routeCases) await run(`PR359 navigation Learner ${width}px ${preference}${scale === 2 ? ' 200%' : ''}`,
        { viewport: { width, height: 1000 }, colorScheme: preference === 'system' ? 'dark' : 'light', reducedMotion: 'reduce' }, async (page, { context }) => {
            await context.addInitScript(value => { if (/^https?:$/.test(location.protocol)) localStorage.setItem('codemastery.theme', value); }, preference);
            await page.goto(new URL(`${c}/learn`, baseUrl).href); await heading(page, title); await page.evaluate(() => document.fonts.ready);
            if (scale === 2) await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
            assert.equal(await page.evaluate(() => document.documentElement.dataset.colorScheme), preference === 'light' ? 'light' : 'dark');
            const doc = await mark(page), measurements = [];
            const navigation = page.getByRole('navigation', { name: 'Course sections', exact: true });
            await navigation.waitFor();
            const destinations = [['Mastery Map', `${c}/mastery`], ['Assessments', `${c}/assessments`]];
            assert.deepEqual(await navigation.getByRole('link').allTextContents(), destinations.map(row => row[0]));
            assert.deepEqual(await navigation.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href'))), destinations.map(row => row[1]));
            assert.equal(await navigation.locator('[aria-current], [aria-pressed], [role="tab"], button').count(), 0, 'hub has no self destination or toggle semantics');
            assert.deepEqual(await navigation.getByRole('link').evaluateAll(links => links.map(link => link.querySelectorAll('svg').length)), [1, 0], 'main icon policy: Map only');
            for (const [index, [label, href]] of destinations.entries()) {
                const destination = navigation.getByRole('link', { name: label, exact: true });
                const metrics = await destination.evaluate(link => {
                    const box = link.getBoundingClientRect(), track = link.parentElement.getBoundingClientRect(), css = getComputedStyle(link);
                    return { height: box.height, width: box.width, minHeight: css.minHeight, left: box.left, right: box.right, trackLeft: track.left, trackRight: track.right,
                        outlined: link.classList.contains('MuiButton-outlined'), border: css.borderTopStyle, borderWidth: css.borderTopWidth, weight: css.fontWeight,
                        gap: getComputedStyle(link.parentElement).gap, trackBackground: getComputedStyle(link.parentElement).backgroundColor };
                });
                assert(metrics.height >= 48 && metrics.width >= 44 && Number.parseFloat(metrics.minHeight) >= 48, JSON.stringify(metrics));
                assert(metrics.outlined && metrics.border === 'solid' && metrics.borderWidth === '1px' && metrics.weight === '600', 'standard outlined destination');
                assert.equal(metrics.gap, '12px'); assert.equal(metrics.trackBackground, 'rgba(0, 0, 0, 0)', 'no segmented track');
                await page.keyboard.press('Tab'); await destination.focus();
                assert(await destination.evaluate(link => { const r = link.getBoundingClientRect(), css = getComputedStyle(link); return link === document.activeElement && r.left >= 0 && r.right <= innerWidth + 1 && css.outlineStyle !== 'none' && Number.parseFloat(css.outlineWidth) >= 2; }), 'keyboard focus remains visible');
                if (engine === 'chromium' && width === 390 && preference === 'system') {
                    await page.emulateMedia({ forcedColors: 'active' });
                    assert(await destination.evaluate(link => { const css = getComputedStyle(link); return css.outlineStyle !== 'none' && Number.parseFloat(css.outlineWidth) >= 2 && css.borderStyle === 'solid'; }), 'forced-colours outline and focus');
                }
                await navigation.screenshot({ path: path.join(dir, `pr359-navigation-${width}-${preference}-${scale}-${index}.png`) });
                const entries = await length(page); await page.keyboard.press('Enter'); await page.waitForURL(new URL(href, baseUrl).href);
                await heading(page, label);
                assert.equal(await page.getByRole('navigation', { name: 'Course sections', exact: true }).count(), 0, 'spoke has no sibling group');
                assert(await sameDocument(page, doc), 'destination stays in the application document');
                assert.equal(await length(page), index === 0 ? entries + 1 : entries, 'a new destination pushes; contextual return reuses forward history');
                if (label === 'Mastery Map') assert(await page.getByRole('group', { name: 'Map view', exact: true }).count() === 1, 'Graph/List remains local');
                else assert.equal(await page.getByRole('button', { name: 'Assignments', exact: true }).getAttribute('aria-pressed'), 'true');
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'spoke layout reflows');
                await page.screenshot({ path: path.join(dir, `pr359-spoke-${width}-${preference}-${scale}-${index}.png`), fullPage: true });
                await back(page).click(); await heading(page, title); assert(await sameDocument(page, doc));
                measurements.push({ label, href, ...metrics });
            }
            if (preference === 'system' && width === 390) {
                await page.emulateMedia({ colorScheme: 'light', forcedColors: 'none' });
                await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'light');
                await page.emulateMedia({ colorScheme: 'dark' });
                await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'dark');
            }
            return measurements;
        });

    for (const preference of ['light', 'dark', 'system']) for (const width of [390, 1440]) await run(`PR359 preview navigation ${width}px ${preference}`,
        { viewport: { width, height: 1000 }, colorScheme: preference === 'system' ? 'dark' : 'light', reducedMotion: 'reduce' }, async (page, { context }) => {
            await context.addInitScript(value => { if (/^https?:$/.test(location.protocol)) localStorage.setItem('codemastery.theme', value); }, preference);
            await page.goto(new URL('/preview?screen=course', baseUrl).href);
            await page.locator('[data-preview-screen="course"] main h1').waitFor();
            assert.equal(await page.evaluate(() => document.documentElement.dataset.colorScheme), preference === 'light' ? 'light' : 'dark');
            const doc = await mark(page), nav = page.getByRole('navigation', { name: 'Course sections', exact: true });
            assert.deepEqual(await nav.getByRole('link').allTextContents(), ['Mastery Map', 'Assessments']);
            assert(await nav.getByRole('link').evaluateAll(links => links.every(link => link.classList.contains('MuiButton-outlined'))));
            await nav.getByRole('link', { name: 'Mastery Map', exact: true }).click(); await heading(page, 'Mastery Map');
            assert.equal(await nav.count(), 0); assert(await sameDocument(page, doc));
            await back(page).click(); await page.locator('[data-preview-screen="course"]').waitFor();
            await nav.getByRole('link', { name: 'Assessments', exact: true }).click(); await heading(page, 'Assessments');
            assert.equal(await nav.count(), 0); assert(await sameDocument(page, doc));
            assert.equal(await page.getByRole('group', { name: 'Assessment type', exact: true }).count(), 1);
            await page.screenshot({ path: path.join(dir, `pr359-preview-assessments-${width}-${preference}.png`), fullPage: true });
            await page.locator('header a[aria-label^="Notifications"]').click(); await heading(page, 'Notifications');
            assert(await sameDocument(page, doc), 'preview notification entry never reloads the document');
            await page.goto(new URL('/preview?screen=course-editor', baseUrl).href);
            await page.locator('[data-preview-screen="course-editor"] main h1').waitFor();
            const editor = page.getByRole('navigation', { name: 'Course editor sections', exact: true });
            assert.deepEqual(await editor.getByRole('link').allTextContents(), ['Content', 'Skills', 'Assessments', 'Learners', 'Q&A', 'Settings']);
            assert.equal(await editor.getAttribute('data-route-presentation'), 'pill-track');
            assert(await editor.getByRole('link').evaluateAll(links => links.every(link => link.getAttribute('href').startsWith('/preview?'))));
            assert.equal(await editor.locator('[aria-current="page"]').innerText(), 'Content');
            await page.screenshot({ path: path.join(dir, `pr359-preview-editor-${width}-${preference}.png`), fullPage: true });
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        });

    await run('PR359 navigation history and native destinations', { reducedMotion: 'reduce' }, async (page, { context }) => {
        await page.goto(new URL(`${c}/learn`, baseUrl).href); await heading(page, title); const doc = await mark(page);
        await page.getByRole('button', { name: 'Outline', exact: true }).click();
        const entries = await length(page);
        const hub = page.getByRole('navigation', { name: 'Course sections' });
        await hub.getByRole('link', { name: 'Mastery Map', exact: true }).click(); await heading(page, 'Mastery Map');
        await page.getByRole('button', { name: 'List view', exact: true }).click();
        assert.equal(await length(page), entries + 1, 'local Graph/List adds no route entry');
        await back(page).click(); await heading(page, title); assert.equal(await pressed(page, 'Outline'), 'true');
        await page.goForward(); await heading(page, 'Mastery Map'); assert.equal(await pressed(page, 'List view'), 'true');
        await page.goBack(); await heading(page, title);
        const link = hub.getByRole('link', { name: 'Assessments', exact: true });
        assert(await link.evaluate(link => {
            const modified = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
            let allowed = false;
            document.addEventListener('click', event => { allowed = !event.defaultPrevented; event.preventDefault(); }, { once: true });
            link.dispatchEvent(modified);
            const cancelled = new MouseEvent('click', { bubbles: true, cancelable: true }); cancelled.preventDefault(); link.dispatchEvent(cancelled);
            return allowed;
        }), 'modified and cancelled destination activations are not intercepted');
        assert.equal(routePath(page), `${c}/learn`);
        if (engine === 'chromium') {
            const opened = context.waitForEvent('page'); await link.click({ button: 'middle' }); const tab = await opened;
            await heading(tab, 'Assessments'); assert.equal(new URL(tab.url()).pathname, `${c}/assessments`); await tab.close();
            assert.equal(routePath(page), `${c}/learn`);
        }
        await link.click(); await heading(page, 'Assessments');
        const beforeFilter = await length(page); await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
        assert.equal(await length(page), beforeFilter, 'assessment type remains a local control');
        await page.goBack(); await heading(page, title); assert.equal(await pressed(page, 'Outline'), 'true');
        await page.goForward(); await heading(page, 'Assessments'); assert.equal(await pressed(page, 'Quizzes'), 'true');
        assert(await sameDocument(page, doc));
        return { entries, final: routePath(page) };
    });

    for (const { preference, width, scale } of routeCases) await run(`PR359 navigation Instructor ${width}px ${preference}${scale === 2 ? ' 200%' : ''}`,
        { role: 'Instructor', viewport: { width, height: 1000 }, colorScheme: preference === 'system' ? 'dark' : 'light', reducedMotion: 'reduce' }, async (page, { context }) => {
            await context.addInitScript(value => { if (/^https?:$/.test(location.protocol)) localStorage.setItem('codemastery.theme', value); }, preference);
            const root = `/teach/courses/${primaryId}`;
            await page.goto(new URL(`${root}/settings`, baseUrl).href); await page.getByRole('textbox', { name: 'Course title' }).waitFor();
            await page.evaluate(() => document.fonts.ready);
            if (scale === 2) await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
            const nav = page.getByRole('navigation', { name: 'Course editor sections', exact: true });
            const current = nav.locator('[aria-current="page"]'); assert.equal(await current.innerText(), 'Settings');
            assert(await current.evaluate(link => { const css = getComputedStyle(link, '::before'); return css.backgroundColor !== 'rgba(0, 0, 0, 0)' && css.boxShadow !== 'none'; }), 'current destination has the restored raised pill');
            const entries = await length(page); await current.click(); assert.equal(await length(page), entries, 'current route adds no entry');
            await page.keyboard.press('Tab'); await current.focus();
            const metrics = [];
            for (const link of await nav.getByRole('link').all()) {
                await link.focus();
                const data = await link.evaluate(link => { const r = link.getBoundingClientRect(), t = link.parentElement.getBoundingClientRect(), css = getComputedStyle(link, '::before'); return { name: link.textContent, height: r.height, left: r.left, right: r.right, trackLeft: t.left, trackRight: t.right, focus: css.outlineStyle, focusWidth: css.outlineWidth }; });
                assert(data.height >= 44 && data.left >= data.trackLeft + 3 && data.right <= data.trackRight - 3 && data.focus !== 'none' && Number.parseFloat(data.focusWidth) >= 2, JSON.stringify(data));
                metrics.push(data);
            }
            await current.focus();
            if (engine === 'chromium' && preference === 'system' && width === 390) {
                await page.emulateMedia({ forcedColors: 'active' });
                assert(await current.evaluate(link => { const css = getComputedStyle(link, '::before'); return css.outlineStyle !== 'none' && css.borderStyle === 'solid'; }));
            }
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Instructor reflow');
            await nav.screenshot({ path: path.join(dir, `pr359-instructor-${width}-${preference}-${scale}.png`) });
            return metrics;
        });

    await run('PR359 navigation Instructor guarded route links', { role: 'Instructor', viewport: { width: 390, height: 1000 }, reducedMotion: 'reduce' }, async (page) => {
        const root = `/teach/courses/${primaryId}`;
        await page.goto(new URL(root, baseUrl).href); await heading(page, title);
        const navigation = page.getByRole('navigation', { name: 'Course editor sections', exact: true });
        assert.deepEqual(await navigation.getByRole('link').allTextContents(), ['Content', 'Skills', 'Assessments', 'Learners', 'Q&A', 'Settings']);
        assert.deepEqual(await navigation.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href'))), [root, ...['skills', 'assessments', 'learners', 'qa', 'settings'].map(section => `${root}/${section}`)]);
        await navigation.getByRole('link', { name: 'Settings', exact: true }).click(); await page.getByRole('textbox', { name: 'Course title' }).fill('Unsaved navigation guard');
        await navigation.getByRole('link', { name: 'Skills', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Leave without saving?', exact: true }); await dialog.waitFor();
        await dialog.getByRole('button', { name: 'Stay', exact: true }).click(); assert.equal(routePath(page), `${root}/settings`);
        assert.equal(await page.getByRole('textbox', { name: 'Course title' }).inputValue(), 'Unsaved navigation guard');
        await navigation.getByRole('link', { name: 'Skills', exact: true }).click(); await dialog.waitFor(); await dialog.getByRole('button', { name: 'Leave', exact: true }).click();
        await page.waitForURL(new URL(`${root}/skills`, baseUrl).href);
        await navigation.locator('a[aria-current="page"]').filter({ hasText: /^Skills$/ }).waitFor();
        assert.equal(await navigation.locator('[aria-current="page"]').innerText(), 'Skills');
        assert.equal(await page.getByRole('group', { name: 'Skill editor sections', exact: true }).getByRole('button', { name: 'Skill graph', exact: true }).getAttribute('aria-pressed'), 'true');
        return { final: routePath(page) };
    });

    await run('PR359 navigation restores Instructor local views and pagination', { role: 'Instructor', reducedMotion: 'reduce', options: { pagedQuizzes: true } }, async (page, { api }) => {
        const root = `/teach/courses/${primaryId}`;
        await page.goto(new URL(`${root}/skills`, baseUrl).href);
        const sections = page.getByRole('navigation', { name: 'Course editor sections', exact: true });
        const local = page.getByRole('group', { name: 'Skill editor sections', exact: true });
        await local.getByRole('button', { name: 'Lesson mapping', exact: true }).click();
        await sections.getByRole('link', { name: 'Settings', exact: true }).click(); await page.getByRole('textbox', { name: 'Course title' }).waitFor();
        await page.goBack(); await local.getByRole('button', { name: 'Lesson mapping', exact: true }).waitFor();
        assert.equal(await local.getByRole('button', { name: 'Lesson mapping', exact: true }).getAttribute('aria-pressed'), 'true');
        await sections.getByRole('link', { name: 'Assessments', exact: true }).click();
        await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
        await page.getByRole('button', { name: 'Go to next page', exact: true }).click();
        const quizLink = page.getByRole('link', { name: `Open quiz: ${api.quiz.title}`, exact: true }); await quizLink.waitFor();
        await quizLink.click(); await page.getByRole('textbox', { name: 'Quiz title' }).waitFor();
        await page.goBack(); await quizLink.waitFor();
        assert.equal(await page.getByRole('button', { name: 'page 2', exact: true }).getAttribute('aria-current'), 'page');
        assert(api.requests.filter(request => request.path.endsWith('/owned-quizzes') && request.query.page === '1').length >= 2, 'Back re-reads the restored page');
        await sections.getByRole('link', { name: 'Learners', exact: true }).click();
        await page.getByRole('link', { name: `Open ${api.learner.displayName}`, exact: true }).click();
        await page.getByRole('button', { name: 'Mastery Map', exact: true }).click();
        await page.getByRole('button', { name: 'List', exact: true }).click();
        await navLink(page, 'Teaching').click(); await heading(page, 'Teaching');
        await page.goBack(); await heading(page, api.learner.displayName);
        assert.equal(await page.getByRole('button', { name: 'Mastery Map', exact: true }).getAttribute('aria-pressed'), 'true');
        assert.equal(await page.getByRole('button', { name: 'List', exact: true }).getAttribute('aria-pressed'), 'true');
        return { final: routePath(page) };
    });

    await run('workspace links remain active after native fragment navigation', {}, async (page, { api }) => {
        api.lesson.contentMarkdown = `[Next lesson](${c}/lessons/${api.ids.lesson}?next=true)\n\n[Section](#section)\n\n## Section`;
        await open(page, `${c}/lessons/${api.ids.lesson}`); const doc = await mark(page);
        await page.getByRole('link', { name: 'Skip to main content', exact: true }).focus();
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content', 'the skip link focuses without native history navigation');
        await page.getByRole('link', { name: 'Next lesson', exact: true }).click();
        await page.waitForURL('**?next=true'); assert(await sameDocument(page, doc), 'explicit workspace navigation stays in the document');
        await page.getByRole('link', { name: 'Section', exact: true }).click(); await page.waitForURL('**#section'); await settle(page);
        assert.equal(await page.evaluate(() => history.state?.idx), undefined, 'the native fragment entry has no router index');
        await page.getByRole('link', { name: 'Next lesson', exact: true }).click(); await page.waitForURL('**?next=true');
        assert(await sameDocument(page, doc), 'Markdown fragment navigation leaves workspace links usable');
    });
    await run('a repeated return after native traversal and before React commit adds no fallback entry', {}, async page => {
        // Register before BrowserRouter's listener, so this probes the native position before React is notified.
        await page.addInitScript(() => window.addEventListener('popstate', () => window.__repeatPending?.(), { capture: true }));
        await open(page, `${c}/learn`);
        await page.getByRole('navigation', { name: 'Course sections', exact: true }).getByRole('link', { name: 'Assessments', exact: true }).click(); await heading(page, 'Assessments');
        assert.equal((await backState(page)).label, 'Course path'); const before = await length(page);
        await page.evaluate(() => {
            const link = document.querySelector('main header a');
            window.__repeatPending = () => {
                window.__repeatPending = null;
                window.__repeatWindow = { native: location.pathname, painted: document.querySelector('main h1')?.textContent };
                link.click();
            };
            link.click();
        });
        await page.waitForFunction(() => window.__repeatWindow); await settle(page);
        const windowState = await page.evaluate(() => window.__repeatWindow);
        assert.deepEqual(windowState, { native: `${c}/learn`, painted: 'Assessments' }, `the repeat executes in the real native/React timing window: ${JSON.stringify(windowState)}`);
        assert.equal(routePath(page), `${c}/learn`, 'a pending repeat keeps the original contextual destination');
        assert.equal(await length(page), before, 'the repeat cannot PUSH a canonical fallback');
        await page.goForward(); await heading(page, 'Assessments');
        await back(page).click(); await heading(page, title);
    });
    await run('native fragment entries cannot inherit a previously verified default index', {}, async (page, { api }) => {
        api.lesson.contentMarkdown = `[Section](#section)\n\n[Other section](#other)\n\n[Course details](${c})`;
        await open(page, `${c}/lessons/${api.ids.lesson}`); const doc = await mark(page);
        await page.getByRole('link', { name: 'Section', exact: true }).click(); await page.waitForURL('**#section'); await settle(page);
        await page.getByRole('link', { name: 'Other section', exact: true }).click(); await page.waitForURL('**#other'); await settle(page);
        assert.equal(await page.evaluate(() => history.state?.idx), undefined, 'the fragment origin has no verified index');
        await page.getByRole('link', { name: 'Course details', exact: true }).click(); await heading(page, title);
        assert.deepEqual(await backState(page), { label: 'Catalogue', href: '/courses' }, 'an unverifiable origin uses the canonical destination');
        await back(page).click(); await heading(page, 'Course catalogue');
        assert(await sameDocument(page, doc), 'the explicit fallback stays in the application');
    });
    await run('a back link returns to the page it came from with a history step, without a document load or a new entry', {}, async page => {
        await open(page, `${c}/learn`); const doc = await mark(page), before = await length(page);
        await page.locator('main').getByRole('link', { name: 'Assessments', exact: true }).click(); await heading(page, 'Assessments');
        const link = await backState(page);
        assert.equal(link.label, 'Course path'); assert.equal(link.href, `${c}/learn`);
        await back(page).click(); await heading(page, title);
        assert.equal(routePath(page), `${c}/learn`); assert(await sameDocument(page, doc), 'no document load');
        assert.equal(await length(page), before + 1, 'Back stepped through history instead of adding an entry');
        await page.goForward(); await heading(page, 'Assessments'); assert(await sameDocument(page, doc), 'Forward stays in the document');
        return { link };
    });
    await run('repeated Back activation issues one native history step', {}, async page => {
        await open(page, '/my-courses'); await navLink(page, 'Home').click(); await page.waitForURL('**/home');
        await navLink(page, 'Catalogue').click(); await heading(page, 'Course catalogue');
        await page.locator('main [data-tile-link]', { hasText: title }).click(); await heading(page, title);
        const before = await length(page);
        await back(page).evaluate(link => { link.click(); link.click(); }); await heading(page, 'Course catalogue'); await page.waitForTimeout(300);
        assert.equal(routePath(page), '/courses'); assert.equal(await length(page), before);
        await page.goForward(); await heading(page, title);
    });
    await run('contextual returns across Mastery Map, Assessments and the workspace restore each view', {}, async page => {
        await open(page, `${c}/learn`); const doc = await mark(page), before = await length(page);
        await page.getByRole('button', { name: 'Outline', exact: true }).click();
        await page.locator('main').getByRole('link', { name: 'Mastery Map', exact: true }).click(); await heading(page, 'Mastery Map');
        assert.equal((await backState(page)).label, title);
        await page.getByRole('button', { name: 'List view', exact: true }).click();
        await back(page).click(); await heading(page, title); assert.equal(await pressed(page, 'Outline'), 'true');
        await page.goForward(); await heading(page, 'Mastery Map'); assert.equal(await pressed(page, 'List view'), 'true');
        await back(page).click(); await heading(page, title);
        await page.getByRole('navigation', { name: 'Course sections', exact: true }).getByRole('link', { name: 'Assessments', exact: true }).click(); await heading(page, 'Assessments');
        const fromHub = await backState(page);
        assert.deepEqual(fromHub, { label: 'Course path', href: `${c}/learn` });
        await back(page).click(); await heading(page, title); assert.equal(await pressed(page, 'Outline'), 'true');
        assert(await sameDocument(page, doc)); assert.equal(await length(page), before + 1, 'spoke returns reuse history');
        return { fromHub };
    });
    await run('direct entry and reload use the canonical parent; an upward step never loops back', {}, async (page, { api }) => {
        await open(page, `${c}/assessments`); const doc = await mark(page), before = await length(page);
        assert.deepEqual(await backState(page), { label: 'Course path', href: `${c}/learn` });
        await back(page).click(); await heading(page, title);
        assert.equal(await length(page), before + 1, 'the canonical parent is a new entry');
        assert.deepEqual(await backState(page), { label: 'My courses', href: '/my-courses' }, 'an upward step records no origin, so it cannot loop');
        await back(page).click(); await heading(page, 'My courses'); assert(await sameDocument(page, doc));
        await page.goBack(); await heading(page, title); await page.goBack(); await heading(page, 'Assessments');
        assert(await sameDocument(page, doc), 'browser Back stays in the document');
        api.lesson.contentMarkdown = `[Mastery Map](${c}/mastery)`;
        await open(page, `${c}/lessons/${api.ids.lesson}`);
        await page.getByRole('link', { name: 'Mastery Map', exact: true }).click(); await heading(page, 'Mastery Map');
        assert.equal((await backState(page)).href, `${c}/lessons/${api.ids.lesson}`);
        await page.reload(); await heading(page, 'Mastery Map');
        assert.deepEqual(await backState(page), { label: title, href: `${c}/learn` }, 'after a reload the origin is unknown');
    });
    await run('Assessments keeps its tab when a quiz returns to it', {}, async page => {
        await open(page, `${c}/assessments`); const before = await length(page);
        await page.getByRole('button', { name: 'Quizzes', exact: true }).click(); assert.equal(await pressed(page, 'Quizzes'), 'true');
        await page.locator('main').getByRole('link', { name: 'Open', exact: true }).first().click(); await heading(page, 'Checkpoint: variables and decisions');
        assert.deepEqual(await backState(page), { label: 'Assessments', href: `${c}/assessments` });
        await back(page).click(); await heading(page, 'Assessments');
        assert.equal(await pressed(page, 'Quizzes'), 'true', 'the tab is restored'); assert.equal(await length(page), before + 1);
    });
    for (const delayed of [false, true]) await run(`catalogue scroll, page and search return with Back${delayed ? ' behind a delayed read' : ''}; a new page starts at the top`, { viewport: { width: 1280, height: 700 }, delay: { active: false, test: /^\/api\/courses$/, ms: 900 } }, async (page, { delay: hold }) => {
        await open(page, '/courses'); const doc = await mark(page), tile = page.locator('main [data-tile-link]', { hasText: title });
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(150);
        const saved = await scrollY(page); assert(saved > 50, `the catalogue scrolled (${saved})`);
        await tile.click(); await heading(page, title);
        await settle(page); assert.equal(await scrollY(page), 0, 'a new page starts at the top');
        assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'H1', 'route focus is on the heading');
        hold.active = delayed;
        await page.goBack(); await heading(page, 'Course catalogue'); await tile.waitFor(); await page.waitForTimeout(delayed ? 400 : 200);
        hold.active = false;
        const restored = await scrollY(page);
        assert(Math.abs(restored - saved) <= 2, `Back restores the scroll position (${restored} vs ${saved})`);
        await page.getByRole('button', { name: 'Go to page 2' }).click(); await page.getByText(/Showing 21 of 21/).waitFor();
        await navLink(page, 'My courses').click(); await heading(page, 'My courses');
        hold.active = delayed; await page.goBack(); await heading(page, 'Course catalogue'); await page.getByText(/Showing 21 of 21/).waitFor(); hold.active = false;
        await page.getByRole('searchbox', { name: 'Search courses' }).fill('Intro'); await page.getByRole('button', { name: 'Search', exact: true }).click();
        await page.getByText('1 course', { exact: true }).waitFor();
        await tile.click(); await heading(page, title);
        assert.deepEqual(await backState(page), { label: 'Catalogue', href: '/courses' });
        await back(page).click(); await heading(page, 'Course catalogue'); await page.getByText('1 course', { exact: true }).waitFor();
        assert.equal(await page.getByRole('searchbox', { name: 'Search courses' }).inputValue(), 'Intro', 'the submitted search is restored');
        assert(await sameDocument(page, doc), 'no document load');
        return { saved, restored };
    });
    for (const kind of ['PUSH', 'REPLACE']) await run(`same-path ${kind} keeps visible scroll without a new scroll event`, { viewport: { width: 1280, height: 700 } }, async (page, { api }) => {
        let next;
        if (kind === 'PUSH') {
            next = `${c}/lessons/${api.ids.lesson}?entry=query`;
            api.lesson.contentMarkdown = `[Query entry](${next})\n\n` + 'A long lesson paragraph for the scroll restoration case.\n\n'.repeat(100);
            await open(page, `${c}/lessons/${api.ids.lesson}`);
        } else {
            for (const course of courses) api.base.state.memberships.set(course.id, 'active');
            await open(page, '/my-courses');
        }
        await page.evaluate(() => window.scrollTo(0, 200)); await page.waitForTimeout(150);
        assert.equal(await scrollY(page), 200);
        await page.evaluate(kind => {
            const control = kind === 'PUSH' ? [...document.querySelectorAll('main a')].find(a => a.textContent === 'Query entry')
                : [...document.querySelectorAll('main button')].find(b => b.textContent === 'All');
            control.click();
        }, kind);
        await page.waitForURL(kind === 'PUSH' ? `**${next}` : '**/my-courses?status=all');
        // Production reads can temporarily shorten the page; include content and the 600 ms restoration settlement.
        if (kind === 'PUSH') await heading(page, api.lesson.title);
        else await page.getByRole('list', { name: 'Your courses', exact: true }).waitFor();
        await page.waitForTimeout(800);
        assert.equal(await scrollY(page), 200, 'the query change retains the position after loading');
        const query = page.url();
        // Avoid pointer focus/Playwright auto-scrolling the sticky header: this case requires no new scroll event.
        await navLink(page, 'Catalogue').evaluate(link => link.click()); await heading(page, 'Course catalogue');
        await page.goBack(); await page.waitForURL(query); await page.waitForTimeout(800);
        assert.equal(await scrollY(page), 200, 'Back restores the query entry');
        await page.goForward(); await heading(page, 'Course catalogue');
        await page.goBack(); await page.waitForURL(query); await page.waitForTimeout(800);
        assert.equal(await scrollY(page), 200, 'Forward/Back keeps the saved position');
    });
    await run('actual Lesson Editor guards Markdown and Back with Stay and Leave', { role: 'Instructor' }, async (page, { api }) => {
        api.lesson.contentMarkdown = '[Open catalogue](/courses)';
        const editor = `/teach/courses/${api.ids.course}/lessons/${api.ids.lesson}`;
        await open(page, editor);
        await page.getByRole('textbox', { name: 'Lesson title', exact: true }).fill('Unsaved lesson title');
        await page.getByRole('button', { name: 'Preview', exact: true }).click();
        await page.getByRole('link', { name: 'Open catalogue', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Leave without saving?', exact: true });
        assert.equal(await dialog.count(), 1); await dialog.getByRole('button', { name: 'Keep editing', exact: true }).click();
        assert.equal(routePath(page), editor); assert.equal(await page.getByRole('textbox', { name: 'Lesson title', exact: true }).inputValue(), 'Unsaved lesson title');
        await back(page).click(); await dialog.waitFor(); assert.equal(await dialog.count(), 1);
        await dialog.getByRole('button', { name: 'Keep editing', exact: true }).click();
        await page.getByRole('link', { name: 'Open catalogue', exact: true }).click();
        await dialog.getByRole('button', { name: 'Leave', exact: true }).click(); await heading(page, 'Course catalogue');
        assert.equal(api.requests.filter(r => r.method !== 'GET' && !r.path.startsWith('/api/auth/')).length, 0, 'navigation never submits the draft');
    });
    await run('back links keep modified clicks, keyboard activation and native Back', {}, async (page, { context }) => {
        await open(page, `${c}/learn`); await page.locator('main').getByRole('link', { name: 'Assessments', exact: true }).click(); await heading(page, 'Assessments');
        const opened = context.waitForEvent('page', { timeout: 5000 }).catch(() => null);
        await back(page).click({ modifiers: ['ControlOrMeta'] });
        const tab = await opened; assert(tab, 'a modified click opens the destination in a new tab');
        await tab.waitForLoadState(); assert.equal(new URL(tab.url()).pathname, `${c}/learn`); await tab.close();
        assert.equal(routePath(page), `${c}/assessments`, 'the current tab did not navigate');
        await back(page).focus(); await page.keyboard.press('Enter'); await heading(page, title);
        await page.goForward(); await heading(page, 'Assessments');
        await page.goBack(); await heading(page, title);
    });
    await run('the canvas outline follows the page height in the same frame', {}, async page => {
        await open(page, '/home');
        // Observers run in creation order: this one runs after the shell's, so it sees what is painted.
        await page.evaluate(() => {
            const main = document.querySelector('main'); window.__outline = [];
            new ResizeObserver(() => { const all = [...getComputedStyle(main).clipPath.matchAll(/V\s*(\d+(?:\.\d+)?)/g)].map(x => +x[1]); window.__outline.push({ height: main.offsetHeight, bottom: Math.max(...all) }); }).observe(main);
        });
        await navLink(page, 'Catalogue').click(); await heading(page, 'Course catalogue'); await page.waitForTimeout(300);
        await navLink(page, 'Home').click(); await page.waitForTimeout(500);
        const rows = await page.evaluate(() => window.__outline);
        assert(rows.length >= 3, 'the page height changed');
        for (const row of rows) assert.equal(row.bottom, row.height - 32, `outline matches the painted height ${JSON.stringify(row)}`);
        return rows;
    });
    await run('canvas reach rises in place, sinks in place and slides between items', {}, async page => {
        await open(page, '/profile');
        await reachSampler(page); await navLink(page, 'Home').click(); const rise = distinct(await reachFrames(page));
        const shown = rise.filter(f => f.masked && f.height > 0), final = shown.at(-1);
        assert.equal(final.height, 15); assert(shown.every(f => f.x === final.x), `rises at the target, never from the side ${JSON.stringify(shown.slice(0, 3))}`);
        assert(shown.filter(f => f.height > 0 && f.height < 15).length >= 3, 'the rise animates');
        assert(shown.every((f, i) => i === 0 || f.height >= shown[i - 1].height), 'the rise grows monotonically'); assertAttached(rise, 'rise');
        await reachSampler(page); await navLink(page, 'Catalogue').click(); const slide = distinct(await reachFrames(page));
        assert(slide.every(f => f.height === 15), 'a slide keeps the full bell'); const xs = slide.map(f => f.x);
        assert(xs.at(-1) > xs[0] && xs.every((x, i) => i === 0 || x >= xs[i - 1]) && new Set(xs).size >= 4, `slides horizontally ${xs.join(',')}`);
        await page.locator('main [data-tile-link]', { hasText: title }).click(); await heading(page, title);
        await reachSampler(page); await page.goBack(); await heading(page, 'Course catalogue'); const same = distinct(await reachFrames(page));
        assert.equal(same.length, 1, 'the same destination never restarts the reach');
        await reachSampler(page); await page.getByRole('button', { name: /Account menu/ }).click(); await page.getByRole('menuitem', { name: 'Profile' }).click(); await heading(page, 'Profile');
        const sink = distinct(await reachFrames(page)), sinking = sink.filter(f => f.masked);
        assert(sinking.every(f => f.x === sinking[0].x), 'sinks in place'); assert(sinking.every((f, i) => i === 0 || f.height <= sinking[i - 1].height), 'sinks monotonically');
        assert(sinking.filter(f => f.height > 0 && f.height < 15).length >= 3, 'the sink animates'); assert.equal(sinking.at(-1).height, 0); assertAttached(sink, 'sink');
        assert.equal(await page.locator('header[data-canvas-reach]').count(), 0);
        await reachSampler(page); await navLink(page, 'Home').click(); await page.waitForTimeout(60); await navLink(page, 'My courses').click(); const rapid = distinct(await reachFrames(page));
        const settledX = await page.locator('header[data-sticky-header]').getAttribute('data-reach-x');
        assert.equal(rapid.at(-1).x, Number(settledX), 'an interrupted rise settles on the latest item'); assertAttached(rapid, 'interrupted');
        return { rise: rise.length, slide: xs, sink: sinking.length, rapid: rapid.length };
    });
    await run('an interrupted slide sinks where it is painted, without moving sideways', {}, async page => {
        await open(page, '/profile'); await navLink(page, 'Home').click(); await page.locator('header[data-canvas-reach][data-reach-x]').waitFor(); await page.waitForTimeout(400);
        const from = Number(await page.locator('header[data-sticky-header]').getAttribute('data-reach-x'));
        const to = await navLink(page, 'Catalogue').evaluate(a => { const r = a.getBoundingClientRect(), h = document.querySelector('header[data-sticky-header]').getBoundingClientRect(); return Math.round(r.left - h.left + r.width / 2 - 44); });
        await reachSampler(page);
        // Mid-slide (Home to Catalogue), jump two entries back to Profile, where no item is active.
        await page.evaluate(() => { document.querySelector('header nav a[href="/courses"]').click(); setTimeout(() => history.go(-2), 90); });
        await heading(page, 'Profile'); const frames = distinct(await reachFrames(page));
        const sinking = frames.filter(f => f.masked && f.height < 15);
        assert(sinking.length >= 3, `the sink animates ${JSON.stringify(frames.slice(0, 4))}`);
        const x = sinking[0].x;
        assert(x > from + 1 && x < to - 1, `the slide was interrupted between Home (${from}) and Catalogue (${to}) at ${x}`);
        assert(sinking.every(f => Math.abs(f.x - x) < 0.5), `sinks in place ${sinking.map(f => f.x).join(',')}`);
        assert(sinking.every((f, i) => i === 0 || f.height <= sinking[i - 1].height), 'sinks monotonically'); assertAttached(frames, 'interrupted sink');
        assert.equal(await page.locator('header[data-canvas-reach]').count(), 0);
        return { from, to, x, frames: sinking.length };
    });
    for (const colorScheme of ['light', 'dark']) await run(`a mid-rise frame stays one opening connected to the canvas (${colorScheme})`, { colorScheme }, async page => {
        await open(page, '/profile'); await page.evaluate(() => {
            const poll = () => { const h = document.querySelector('header[data-canvas-reach]'), running = h?.getAnimations() ?? [];
                if (!running.length) { requestAnimationFrame(poll); return; } for (const a of running) { a.pause(); a.currentTime = 90; } window.__paused = running.length; };
            requestAnimationFrame(poll);
        });
        await navLink(page, 'Home').click(); await page.waitForFunction(() => window.__paused > 0); await settle(page);
        const g = await page.evaluate(() => {
            const h = document.querySelector('header[data-sticky-header]'), s = getComputedStyle(h), r = h.getBoundingClientRect();
            return { x: r.left + Number(h.dataset.reachX) + 44, bottom: r.bottom, height: Number.parseFloat((s.maskSize || s.webkitMaskSize).split(',')[1].trim().split(' ')[1]) };
        });
        assert(g.height > 3 && g.height < 14, `paused mid-rise (${g.height})`);
        const png = (await page.screenshot()).toString('base64');
        const [inside, crestBelow, above, shoulderL, shoulderR] = await page.evaluate(async ({ png, g }) => {
            const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
            const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; const x = cv.getContext('2d'); x.drawImage(img, 0, 0);
            const k = img.naturalWidth / innerWidth, at = (px, py) => [...x.getImageData(Math.round(px * k), Math.round(py * k), 1, 1).data].slice(0, 3).join(',');
            return [at(g.x, g.bottom - 1), at(g.x, g.bottom - (g.height - 1) * 0.6), at(g.x, g.bottom - g.height - 3), at(g.x - 40, g.bottom - 2), at(g.x + 40, g.bottom - 2)];
        }, { png, g });
        const canvas = await page.evaluate(() => getComputedStyle(document.querySelector('main')).backgroundColor.match(/\d+/g).slice(0, 3).join(','));
        const frame = await page.evaluate(() => getComputedStyle(document.querySelector('header[data-sticky-header]')).backgroundColor.match(/\d+/g).slice(0, 3).join(','));
        const near = (a, b) => a.split(',').every((v, i) => Math.abs(+v - +b.split(',')[i]) <= 12);
        assert(!near(canvas, frame), `the canvas and the bar are distinguishable (${canvas} / ${frame})`);
        assert(near(inside, canvas) && near(crestBelow, canvas), `the opening shows the canvas, joined to it (${inside}, ${crestBelow} vs ${canvas})`);
        assert(near(above, frame), `above the bell is the bar (${above} vs ${frame})`);
        assert(near(shoulderL, frame) && near(shoulderR, frame), `the shoulders meet the bar edge tangentially, no detached gap (${shoulderL}, ${shoulderR})`);
        return { g, inside, crestBelow, above };
    });
    await run('canvas reach jumps without motion on first paint, resize and breakpoints', {}, async page => {
        await page.addInitScript(() => {
            window.__first = [];
            const tick = () => { const h = document.querySelector('header[data-sticky-header]'); if (h) { const s = getComputedStyle(h); window.__first.push(s.maskSize || s.webkitMaskSize); } if (window.__first.length < 150) requestAnimationFrame(tick); };
            requestAnimationFrame(tick);
        });
        await open(page, '/home');
        const first = (await page.evaluate(() => window.__first)).filter(size => /,/.test(size));
        assert(first.length > 0 && first.every(size => /88px 15px$/.test(size)), `first paint shows the settled bell ${first.slice(0, 3).join(' | ')}`);
        await reachSampler(page); await page.setViewportSize({ width: 1100, height: 900 }); const resized = distinct(await reachFrames(page));
        assert(new Set(resized.map(f => f.x)).size <= 2 && resized.every(f => f.height === 15), `a re-centre jumps ${JSON.stringify(resized.map(f => [f.x, f.height]))}`);
        await page.setViewportSize({ width: 800, height: 900 }); await page.waitForTimeout(200);
        assert.equal(await page.locator('header[data-canvas-reach]').count(), 0, 'no reach below 900 px');
        await reachSampler(page); await page.setViewportSize({ width: 1280, height: 900 }); const restored = distinct(await reachFrames(page)).filter(f => f.masked);
        assert(restored.every(f => f.height === 15 || f.height === 0) && restored.at(-1).height === 15, `crossing the breakpoint shows the bell without a rise ${JSON.stringify(restored.map(f => f.height))}`);
    });
    await run('canvas reach survives interrupted rises, reversed sinks and rapid A B C changes', {}, async page => {
        await open(page, '/profile');
        const pause = async () => page.evaluate(() => {
            const animations = document.querySelector('header[data-sticky-header]').getAnimations().filter(a => /mask/.test(a.transitionProperty || ''));
            for (const a of animations) { a.pause(); a.currentTime = 120; }
            const s = getComputedStyle(document.querySelector('header[data-sticky-header]'));
            return { x: Number.parseFloat((s.maskPosition || s.webkitMaskPosition).split(',')[1]), height: Number.parseFloat((s.maskSize || s.webkitMaskSize).split(',')[1].trim().split(' ')[1]) };
        });
        await navLink(page, 'Home').click(); await settle(page); const middle = await pause();
        assert(middle.height > 0 && middle.height < 15, 'rise is interrupted at an intermediate frame');
        await reachSampler(page);
        // The profile link has no active primary destination.
        await page.getByRole('button', { name: /Account menu/ }).click(); await page.getByRole('menuitem', { name: 'Profile', exact: true }).click();
        const sink = distinct(await reachFrames(page));
        assert(sink.filter(f => f.height > 0).every(f => Math.abs(f.x - middle.x) < .6), 'rise to sink stays at the same x'); assert.equal(sink.at(-1).height, 0);
        await navLink(page, 'Home').click(); await page.waitForTimeout(300);
        await page.getByRole('button', { name: /Account menu/ }).click(); await page.getByRole('menuitem', { name: 'Profile', exact: true }).click();
        await settle(page); await pause();
        await reachSampler(page);
        await navLink(page, 'Home').click(); const reversed = distinct(await reachFrames(page));
        assert.equal(reversed.at(-1).height, 15, 'reversed sink rises fully'); assert(reversed.filter(f => f.height > 0).every(f => Math.abs(f.x - middle.x) < .6));
        await reachSampler(page); await navLink(page, 'Catalogue').click(); await settle(page); await pause();
        await navLink(page, 'My courses').click(); const rapid = distinct(await reachFrames(page));
        const target = await page.locator('header[data-sticky-header]').getAttribute('data-reach-x');
        assert.equal(rapid.at(-1).height, 15, `rapid slide keeps full height: ${JSON.stringify(rapid)}`); assert(Math.abs(rapid.at(-1).x - Number(target)) < .6, 'latest active item owns the final x');
        await navLink(page, 'Home').click(); await settle(page); await page.emulateMedia({ reducedMotion: 'reduce' }); await settle(page);
        const paused = await page.locator('header[data-sticky-header]').evaluate(h => h.getAnimations().filter(a => /mask/.test(a.transitionProperty || '') && a.playState === 'paused').length);
        assert.equal(paused, 0, 'replacement and reduced motion leave no paused mask animation');
        assertAttached(sink, 'interrupted rise/sink'); assertAttached(reversed, 'reversed sink');
        return { middle, sink, reversed, rapid, paused };
    });
    await run('canvas reach is instant with reduced motion', { reducedMotion: 'reduce' }, async page => {
        await open(page, '/profile'); await reachSampler(page); await navLink(page, 'Home').click(); const rise = distinct(await reachFrames(page)).filter(f => f.masked);
        assert(rise.every(f => f.height === 0 || f.height === 15), `no intermediate frames ${JSON.stringify(rise.map(f => f.height))}`);
        await reachSampler(page); await navLink(page, 'Catalogue').click(); const slide = distinct(await reachFrames(page));
        assert(new Set(slide.map(f => f.x)).size <= 2, 'no sliding frames');
    });
    await browser.close();
    return result;
}

async function runRefinementEngine(playwright, engine, baseUrl) {
    const result = { engine, passed: [], failed: [], measurements: [], pageErrors: [], notExercised: ['Real backend persistence/authorization', 'Screen readers', 'Physical devices'] };
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); } catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version();
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    const run = async (name, viewport, preference, body, { role = 'Learner', restore = true, reducedMotion = 'reduce', touch = false } = {}) => {
        if (!exploratoryCaseMatches(name)) return;
        const context = await browser.newContext({ viewport, colorScheme: 'dark', reducedMotion, hasTouch: touch });
        const api = createApi(); api.state.restore = restore; api.state.role = role;
        await context.addInitScript(value => localStorage.setItem('codemastery.theme', value), preference);
        await context.route(u => new URL(u).pathname.startsWith('/api/'), api.handle);
        const page = await context.newPage(); page.setDefaultTimeout(7000);
        page.on('pageerror', error => result.pageErrors.push({ name, error: String(error) }));
        try {
            const measured = await body(page, api);
            await page.evaluate(() => scrollTo(0, 0));
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            await page.screenshot({ path: path.join(dir, `refinement-${name.replace(/[^a-z0-9]+/gi, '-')}.png`) });
            result.measurements.push({ name, measured }); result.passed.push(name); console.log(`PASS [${engine}] ${name}`);
        } catch (error) {
            result.failed.push({ name, error: String(error.stack || error).slice(0, 2000) }); console.log(`FAIL [${engine}] ${name}: ${String(error.message || error).split('\n')[0]}`);
            await page.screenshot({ path: path.join(dir, `FAILED-${name.replace(/[^a-z0-9]+/gi, '-')}.png`) }).catch(() => {});
        } finally { await context.close(); }
    };
    const goto = async (page, route) => { await page.goto(new URL(route, baseUrl).href); await page.locator('main h1').first().waitFor(); await page.evaluate(() => document.fonts.ready); };
    const noOverflow = async page => {
        // ResizeObserver and React commit measured budgets after text or viewport changes.
        // Poll the actual invariants and read document/header geometry in the same frame.
        const until = Date.now() + 7000; let measured;
        do {
            const header = await headerInteractionGeometry(page);
            measured = { width: header.width, scroll: header.scroll, overflow: header.overflow, header };
            if (measured.scroll <= measured.width + 1 && header.overlaps.length + header.unreachable.length === 0) return measured;
        } while (Date.now() < until);
        assert(measured.scroll <= measured.width + 1, JSON.stringify(measured));
        assert.equal(measured.header.overlaps.length + measured.header.unreachable.length, 0, JSON.stringify(measured.header));
        return measured;
    };
    try {
        for (const preference of ['light', 'dark']) {
            await run(`CR landing tab sequence through Browse courses ${preference}`, { width: 1440, height: 1000 }, preference, async page => {
                await goto(page, '/'); await page.getByRole('heading', { name: 'Mastery Map', exact: true }).waitFor();
                await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); document.body.removeAttribute('tabindex'); });
                const key = engine === 'webkit' ? 'Alt+Tab' : 'Tab', names = [];
                for (let i = 0; i < 5; i++) {
                    await page.keyboard.press(key);
                    names.push(await page.evaluate(() => { const n = document.activeElement; return n.getAttribute('aria-label')?.startsWith('Theme:') ? 'Theme' : n.getAttribute('aria-label') || n.textContent.trim(); }));
                }
                assert.deepEqual(names, ['Skip to main content', 'Theme', 'Sign in', 'Create account', 'Browse courses']);
                return { names };
            }, { restore: false });
            for (const width of [390, 1280]) for (const reducedMotion of ['no-preference', 'reduce']) {
                await run(`CR membership keyboard cancellation ${width}px ${preference} ${reducedMotion}`, { width, height: 900 }, preference, async (page, api) => {
                    await goto(page, `/courses/${primaryId}`);
                    const trigger = page.getByRole('button', { name: 'Course actions', exact: true }); await trigger.waitFor();
                    const open = async () => {
                        await trigger.focus(); await page.keyboard.press('Enter');
                        await page.getByRole('menuitem', { name: 'Assessments', exact: true }).waitFor();
                        await page.keyboard.press('End');
                        assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Leave course');
                        await page.keyboard.press('Enter');
                        const dialog = page.getByRole('dialog', { name: 'Leave course?', exact: true }); await dialog.waitFor();
                        await page.waitForFunction(() => document.activeElement?.textContent === 'Cancel');
                        return dialog;
                    };
                    for (const dismissal of ['Cancel', 'Escape']) {
                        const dialog = await open(), node = await dialog.elementHandle();
                        await page.keyboard.press(dismissal === 'Cancel' ? 'Enter' : 'Escape');
                        await page.waitForFunction(el => !el.isConnected, node);
                        await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Course actions');
                    }
                    if (reducedMotion === 'no-preference') {
                        const dialog = await open(), node = await dialog.elementHandle();
                        await page.keyboard.press('Escape');
                        const other = page.getByRole('link', { name: 'My courses', exact: true }).last(); await other.focus();
                        await page.waitForFunction(el => !el.isConnected, node);
                        assert(await other.evaluate(el => el === document.activeElement), 'dialog exit preserves later deliberate focus');
                    }
                    assert.equal(api.state.requests.filter(r => r.startsWith('DELETE ')).length, 0);
                    return { restored: true, deletes: 0 };
                }, { reducedMotion });
            }
        }

        for (const preference of ['light', 'dark', 'system']) {
            for (const width of [320, 600, 900, 1440]) await run(`landing grouping ${width}px ${preference}`, { width, height: 900 }, preference, async page => {
                await goto(page, '/');
                await page.getByRole('heading', { name: 'Mastery Map', exact: true }).waitFor();
                assert.equal(await page.locator('header nav').count(), 0);
                const controls = page.locator('header :is(a,button):visible');
                const names = await controls.evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label')?.startsWith('Theme:') ? 'Theme' : n.textContent.trim()));
                assert.deepEqual(names, width >= 600 ? ['Theme', 'Sign in', 'Create account'] : ['Theme', 'Sign in']);
                assert.equal(await page.getByRole('link', { name: 'Browse courses', exact: true }).getAttribute('href'), '/courses');
                await page.locator('header button[aria-label^="Theme:"]').focus(); await page.keyboard.press('Enter');
                const system = page.getByRole('menuitemradio', { name: 'System', exact: true }); await system.waitFor();
                assert.equal(await system.textContent(), 'System');
                const description = await system.getAttribute('aria-describedby');
                assert.equal(await page.locator(`[id="${description}"]`).textContent(), 'Follows your device. Currently Dark.');
                assert(!(await page.locator('body').innerText()).includes('Matches your device'));
                await page.keyboard.press('Escape');
                assert(await page.locator('header button[aria-label^="Theme:"]').evaluate(el => el === document.activeElement), 'Theme restores focus');
                if (width === 900 || width === 320) { await page.addStyleTag({ content: 'html{font-size:200%}' }); await noOverflow(page); }
                return { names, ...await noOverflow(page) };
            }, { restore: false });
            for (const width of [390, 1280]) await run(`membership hierarchy recovery ${width}px ${preference}`, { width, height: 900 }, preference, async (page, api) => {
                await goto(page, `/courses/${primaryId}`);
                await page.getByRole('link', { name: 'Open course', exact: true }).waitFor();
                assert.equal(await page.locator('main header .MuiButton-contained').count(), 1, 'one primary');
                assert.equal(await page.getByRole('link', { name: 'My courses', exact: true }).last().getAttribute('href'), '/my-courses');
                const trigger = page.getByRole('button', { name: 'Course actions', exact: true });
                await trigger.focus(); await page.keyboard.press('Enter');
                assert.equal(await page.getByRole('menuitem', { name: 'Assessments', exact: true }).getAttribute('href'), `/courses/${primaryId}/assessments`);
                await page.keyboard.press('Escape'); assert(await trigger.evaluate(el => el === document.activeElement));
                await trigger.click(); await page.getByRole('menuitem', { name: 'Leave course', exact: true }).click();
                const dialog = page.getByRole('dialog', { name: 'Leave course?', exact: true }); await dialog.waitFor();
                await page.waitForFunction(() => document.activeElement?.textContent === 'Cancel');
                assert.equal(api.state.requests.filter(r => r.startsWith('DELETE ')).length, 0);
                await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
                await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Course actions');
                await page.keyboard.press('Enter'); await page.getByRole('menuitem', { name: 'Leave course', exact: true }).click();
                await dialog.getByRole('button', { name: 'Leave course', exact: true }).click();
                await page.getByRole('button', { name: 'Re-enroll', exact: true }).waitFor();
                await page.waitForFunction(() => document.activeElement?.textContent === 'Re-enroll');
                assert.equal(api.state.requests.filter(r => r.startsWith('DELETE ')).length, 1);
                await page.getByRole('button', { name: 'Re-enroll', exact: true }).click();
                await page.getByRole('link', { name: 'Open course', exact: true }).waitFor();
                assert.equal(api.state.requests.filter(r => r.startsWith('PUT ')).length, 1);
                api.state.memberships.set(primaryId, 'completed'); await page.reload();
                await page.getByRole('status').filter({ hasText: 'Membership: Completed' }).waitFor();
                assert.equal(await page.locator('main header .MuiButton-contained').count(), 1);
                if (width === 390) { await page.addStyleTag({ content: 'html{font-size:200%}' }); await noOverflow(page); }
                return await noOverflow(page);
            });
            await run(`identity across profile reload ${preference}`, { width: 1280, height: 900 }, preference, async (page, api) => {
                await goto(page, '/profile');
                const colors = () => page.locator('[data-monogram]').evaluateAll(nodes => nodes.map(el => ({ slot: el.dataset.monogram, background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color, text: el.textContent })));
                const first = await colors(); assert.equal(first.length, 2); assert.equal(first[0].slot, first[1].slot); assert.equal(first[0].background, first[1].background);
                assert(contrast(first[0].color.match(/[\d.]+/g).slice(0, 3).map(Number), first[0].background.match(/[\d.]+/g).slice(0, 3).map(Number)) >= 4.5);
                api.state.displayName = 'Đặng'; await page.reload(); await page.getByRole('heading', { name: 'Profile', exact: true }).waitFor();
                const next = await colors(); assert.equal(next[0].text, 'Đ'); assert.equal(next[0].slot, first[0].slot);
                assert(!(await page.locator('header').first().innerHTML()).includes(instructorId), 'the identity seed is absent from header markup');
                if (preference === 'system') { await page.emulateMedia({ colorScheme: 'light' }); assert.deepEqual((await colors()).map(c => c.background), next.map(c => c.background)); }
                return { first, next };
            });
        }
        await run('membership mutation failure preserves focus and read-only recovery', { width: 390, height: 844 }, 'dark', async (page, api) => {
            await goto(page, `/courses/${primaryId}`); await page.getByRole('link', { name: 'Open course', exact: true }).waitFor();
            await page.getByRole('button', { name: 'Course actions', exact: true }).click(); await page.getByRole('menuitem', { name: 'Leave course', exact: true }).click();
            api.state.fail.set(`/courses/${primaryId}/membership`, 500);
            await page.getByRole('dialog', { name: 'Leave course?', exact: true }).getByRole('button', { name: 'Leave course', exact: true }).click();
            const retry = page.getByRole('button', { name: 'Try again', exact: true }); await retry.waitFor();
            // A refused leave keeps the existing menu trigger mounted: restore there, as Cancel does.
            try { await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Course actions'); }
            catch (error) { throw new Error(`${error.message}; focus=${JSON.stringify(await page.evaluate(() => ({ tag: document.activeElement?.tagName, label: document.activeElement?.getAttribute('aria-label'), text: document.activeElement?.textContent?.slice(0, 80) })))}`); }
            assert.equal(api.state.requests.filter(r => r.startsWith('DELETE ')).length, 1);
            api.state.fail.clear(); await retry.click(); await retry.waitFor({ state: 'hidden' });
            await page.waitForFunction(() => document.activeElement?.textContent === 'Open course');
            assert.equal(api.state.requests.filter(r => r.startsWith('DELETE ')).length, 1, 'recovery reads status without replaying the failed mutation');
            assert.equal(await page.getByRole('status').filter({ hasText: 'Membership: Active' }).count(), 1);
            return await noOverflow(page);
        });
        for (const role of ['Instructor', 'Administrator']) await run(`role shell ${role}`, { width: 1280, height: 900 }, 'dark', async (page, api) => {
            await goto(page, `/courses/${primaryId}`);
            await page.getByRole('button', { name: new RegExp(`^Account menu.*${role}`) }).waitFor();
            const expected = role === 'Instructor' ? ['Theme', 'Notifications', 'Account menu'] : ['Theme', 'Account menu'];
            const order = await page.locator('header :is(a,button)[aria-label]').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label')).filter(n => /^(Theme|Notifications|Account menu)/.test(n)).map(n => n.replace(/^(Theme|Notifications|Account menu).*/, '$1')));
            assert.deepEqual(order, expected);
            assert.equal(await page.getByRole('button', { name: 'Course actions' }).count(), 0);
            assert(!(await page.locator('main').innerText()).includes('Course membership is available'));
            assert(!api.state.requests.some(r => r.includes('/membership')));
            const reflow = [];
            for (const width of [899, 900, 901, 1200, 1440]) for (const scale of [2, 1]) {
                await page.setViewportSize({ width, height: 900 });
                await page.evaluate(value => { document.documentElement.style.fontSize = `${16 * value}px`; }, scale);
                await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
                const geometry = await noOverflow(page);
                assert(geometry.header.controls.every(control => control.right - control.left >= 44 - .5), 'header preserves its interactive target widths');
                reflow.push({ width, scale, ...geometry });
                if (width === 900 && scale === 2) await page.screenshot({ path: path.join(dir, `refinement-role-shell-${role}-900-text-200.png`) });
            }
            // Geometry can already be valid while the measured wordmark restoration is committing.
            await page.waitForFunction(() => getComputedStyle(document.querySelector('header [data-wordmark]')).clip === 'auto');
            const compact = await page.locator('header [data-wordmark]').evaluate(n => getComputedStyle(n).clipPath !== 'none' || getComputedStyle(n).clip !== 'auto');
            assert(!compact, 'the full wordmark returns when its measured budget fits');
            await goto(page, '/profile');
            await page.setViewportSize({ width: 1200, height: 900 });
            await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
            await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
            await noOverflow(page);
            await page.evaluate(() => { document.documentElement.style.fontSize = '16px'; });
            await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
            await noOverflow(page);
            await page.waitForFunction(() => !document.querySelector('header [data-nav-icon-only="true"]'));
            assert.equal(await page.locator('header [data-nav-icon-only="true"]').count(), 0, 'full navigation labels return after text shrinks even without an active top-nav item');
            await page.setViewportSize({ width: 900, height: 900 });
            await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
            await noOverflow(page);
            await page.waitForFunction(() => getComputedStyle(document.querySelector('header [data-wordmark]')).clip !== 'auto');
            await page.evaluate(() => { document.documentElement.style.fontSize = '16px'; });
            await noOverflow(page);
            await page.waitForFunction(() => getComputedStyle(document.querySelector('header [data-wordmark]')).clip === 'auto');
            return { order, reflow, profileTextRestored: true, compactBrandTextRestored: true, ...await noOverflow(page) };
        }, { role });
        await run('navigation focus survives measured compaction', { width: 1440, height: 900 }, 'light', async page => {
            await goto(page, '/admin');
            const link = page.locator('header nav').getByRole('link', { name: 'Catalogue', exact: true });
            await link.focus();
            for (const scale of [2, 1, 2, 1]) {
                await page.evaluate(value => { document.documentElement.style.fontSize = `${16 * value}px`; }, scale);
                await page.waitForFunction(compact => !!document.querySelector('header [data-nav-icon-only="true"]') === compact, scale === 2);
                await noOverflow(page);
                assert(await link.evaluate(node => document.activeElement === node), 'measurement retains the focused navigation link');
            }
            return { focusRetained: true };
        }, { role: 'Administrator' });
        await run('drawer System description and identity forced colours', { width: 320, height: 844 }, 'system', async page => {
            await goto(page, '/profile'); await page.getByRole('button', { name: 'Toggle navigation' }).click();
            const group = page.getByRole('radiogroup', { name: 'Theme' }); await group.waitFor();
            const system = group.getByRole('radio', { name: 'System', exact: true });
            const id = await system.getAttribute('aria-describedby'); assert((await page.locator(`[id="${id}"]`).textContent()).includes('Currently Dark'));
            await system.focus(); await page.keyboard.press('ArrowRight'); assert.equal(await group.getByRole('radio', { name: 'Light', exact: true }).getAttribute('aria-checked'), 'true');
            await page.keyboard.press('Escape');
            if (engine === 'chromium') {
                await page.emulateMedia({ forcedColors: 'active' });
                const border = await page.locator('main [data-monogram]').evaluate(el => getComputedStyle(el).borderTopStyle); assert.notEqual(border, 'none');
            } else result.notExercised.push('Forced colours emulation unavailable in WebKit');
            return await noOverflow(page);
        });
        // PR340 follow-up: hover paint owns the same rounded region as the native action.
        const hoverPaint = async locator => locator.evaluate(el => {
            const css = getComputedStyle(el), rect = el.getBoundingClientRect();
            let parent = el.parentElement;
            while (parent && getComputedStyle(parent).backgroundColor === 'rgba(0, 0, 0, 0)') parent = parent.parentElement;
            return { background: css.backgroundColor, parentBackground: parent && getComputedStyle(parent).backgroundColor,
                colour: css.color, decoration: css.textDecorationLine, radius: css.borderRadius, transform: css.transform,
                width: rect.width, height: rect.height, x: rect.x, y: rect.y, transition: css.transitionDuration,
                href: el.getAttribute('href'), focus: css.outlineStyle, focusWidth: css.outlineWidth };
        });
        const checkHoverTiming = (paint, reducedMotion) => {
            const durations = paint.transition.split(',').map(value => Number.parseFloat(value));
            assert(durations.every(value => reducedMotion === 'reduce' ? value <= .001 : Math.abs(value - .12) <= Number.EPSILON), 'shared hover timing follows Fast and reduced motion');
        };
        const hoverSettled = async locator => {
            await locator.hover();
            await locator.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))));
        };
        for (const preference of ['light', 'dark']) for (const width of [390, 1536]) for (const reducedMotion of ['no-preference', 'reduce']) {
            await run(`hover refinement home ${preference} ${width}px ${reducedMotion}`, { width, height: 1000 }, preference, async (page, api) => {
                api.state.memberships.set(courses[1].id, 'active');
                await goto(page, '/home');
                const list = page.getByRole('list', { name: 'Your active courses' }), rows = list.locator(':scope > li');
                await rows.nth(1).waitFor();
                const results = [];
                for (const row of [rows.first(), rows.last()]) {
                    // Below lg the stacked Up next groups can push a row below the fold; hovering would scroll it.
                    await row.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1);
                    const before = await hoverPaint(row); await hoverSettled(row);
                    const hover = await hoverPaint(row); checkHoverTiming(hover, reducedMotion);
                    await page.screenshot({ path: path.join(dir, `home-hover-${preference}-${width}-${reducedMotion}-${results.length}.png`) });
                    const tokens = await row.evaluate(el => {
                        const css = getComputedStyle(el), root = getComputedStyle(document.documentElement);
                        return { hover: root.getPropertyValue('--mui-palette-roles-bg-hover').trim(), canvas: root.getPropertyValue('--mui-palette-roles-bg-canvas').trim(),
                            firstRadius: css.borderTopLeftRadius, lastRadius: css.borderBottomLeftRadius, clip: getComputedStyle(el.parentElement).overflow };
                    });
                    assert.notEqual(hover.background, before.background, 'course row has visible feedback');
                    const canvas = await page.evaluate(() => { const probe = document.createElement('div'); probe.style.backgroundColor = 'var(--mui-palette-roles-bg-canvas)'; document.body.append(probe); const value = getComputedStyle(probe).backgroundColor; probe.remove(); return value; });
                    assert.notEqual(hover.background.replace(/\s/g, ''), canvas.replace(/\s/g, ''), 'hover must not erase the surface against the canvas');
                    assert.equal(tokens.clip, 'hidden');
                    assert.equal(results.length ? tokens.lastRadius : tokens.firstRadius, '24px', 'first/last row keeps its containing endcap');
                    assert.deepEqual([hover.x, hover.y, hover.width, hover.height], [before.x, before.y, before.width, before.height]);
                    assert.equal(hover.transform, 'none');
                    const link = row.locator('[data-tile-link]');
                    await page.keyboard.press('Tab'); await link.focus();
                    assert.equal(await row.evaluate(el => getComputedStyle(el).outlineStyle), 'solid', 'row owns a visible inset keyboard ring');
                    results.push({ before, hover, tokens });
                }
                // The secondary action remains an independent link, never swallowed by the stretched title.
                assert.equal(await list.getByRole('link', { name: /^Next lesson in/ }).count(), 2);
                assert.equal(api.state.requests.filter(r => /^(POST|PUT|DELETE) /.test(r) && !r.includes('/api/auth/refresh')).length, 0, 'hover performs no domain writes');
                return { results, ...await noOverflow(page) };
            }, { reducedMotion });
            await run(`hover refinement notifications ${preference} ${width}px ${reducedMotion}`, { width, height: 1000 }, preference, async (page, api) => {
                const message = 'Your practice quiz result in "Python Fundamentals" is ready (attempt 2).';
                const longMessage = 'New review recommendation: '.repeat(12) + 'Variables and assignment.';
                api.state.notifications = [message, longMessage, 'Legacy notification remains readable.'].map((message, i) => ({
                    id: `00000000-0000-4000-8077-${String(i + 1).padStart(12, '0')}`, message, read: i === 1, createdAt: new Date().toISOString(),
                    ...(i < 2 ? { destination: { kind: 'LESSON', courseId: primaryId, resourceId: '00000000-0000-4000-8003-000000000001' } } : {}),
                }));
                await goto(page, '/notifications');
                const link = page.getByRole('link', { name: `Open lesson: ${message}`, exact: true }); await link.waitFor();
                const results = [];
                for (const name of [message, longMessage]) {
                    const target = page.getByRole('link', { name: `Open lesson: ${name}`, exact: true }); await target.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1);
                    const before = await hoverPaint(target); await hoverSettled(target); const hover = await hoverPaint(target); checkHoverTiming(hover, reducedMotion);
                    await page.screenshot({ path: path.join(dir, `notification-hover-${preference}-${width}-${reducedMotion}-${results.length}.png`) });
                    assert.equal(before.decoration, 'none', 'long messages are not a blue underlined paragraph');
                    assert.equal(hover.decoration, 'underline');
                    assert.equal(hover.radius, '8px'); assert.equal(hover.transform, 'none');
                    assert.deepEqual([hover.x, hover.y, hover.width, hover.height], [before.x, before.y, before.width, before.height]);
                    assert(hover.height >= 44); assert.equal(hover.href, before.href);
                    assert.equal(await target.locator('xpath=ancestor::li').locator('time').count(), 1, 'timestamp accompanies the complete message and separate action');
                    assert.equal(await target.locator('xpath=ancestor::li').locator('[data-notification-message]').textContent(), name);
                    const read = page.getByRole('button', { name: 'Mark as read', exact: true }).first();
                    const overlap = await target.evaluate((el, other) => { const a = el.getBoundingClientRect(), b = other.getBoundingClientRect(); return Math.min(a.right,b.right) > Math.max(a.left,b.left) && Math.min(a.bottom,b.bottom) > Math.max(a.top,b.top); }, await read.elementHandle());
                    assert.equal(overlap, false, 'read control has no overlap with the destination link');
                    await page.keyboard.press('Tab'); await target.focus(); const focus = await hoverPaint(target);
                    assert.equal(focus.focus, 'solid'); assert.equal(focus.focusWidth, '2px');
                    results.push({ before, hover, focus });
                }
                const writesBefore = api.state.requests.filter(r => r.startsWith('PUT ')).length;
                const [newTab] = await Promise.all([page.context().waitForEvent('page'), link.click({ modifiers: ['ControlOrMeta'] })]);
                await newTab.waitForURL(`**/courses/${primaryId}/lessons/00000000-0000-4000-8003-000000000001`);
                await newTab.close();
                assert.equal(new URL(page.url()).pathname, '/notifications', 'modified activation opens the canonical destination in a separate tab');
                await page.getByRole('button', { name: 'Mark as read', exact: true }).first().click();
                await page.getByText('Marked notification as read.', { exact: true }).waitFor();
                assert.equal(new URL(page.url()).pathname, '/notifications');
                assert.equal(api.state.requests.filter(r => r.startsWith('PUT ')).length, writesBefore + 1);
                assert.equal(await page.getByRole('link', { name: 'Legacy notification remains readable.', exact: true }).count(), 0);
                const samples = (await page.evaluate(sampleText)).filter(s => /practice quiz result|review recommendation|Dec/.test(s.text));
                samples.forEach(s => { s.ratio = contrast(s.color, s.bg); s.required = s.large ? 3 : 4.5; });
                assert(samples.length >= 2); assert(samples.every(s => s.ratio >= s.required), JSON.stringify(samples));
                return { results, contrast: samples, ...await noOverflow(page) };
            }, { reducedMotion });
        }

        for (const preference of ['light', 'dark']) for (const width of [390, 1536]) for (const reducedMotion of ['no-preference', 'reduce']) {
            await run(`hover refinement controls ${preference} ${width}px ${reducedMotion}`, { width, height: 1000 }, preference, async page => {
                await goto(page, '/preview?screen=overview');
                const actions = page.getByRole('region', { name: 'Actions and inputs', exact: true }), samples = [];
                for (const name of ['Primary action', 'Secondary', 'Text link action', 'Open', 'Edit', 'More actions']) {
                    const button = actions.getByRole('button', { name, exact: true }); await button.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1);
                    const before = await hoverPaint(button); await hoverSettled(button); const hover = await hoverPaint(button); checkHoverTiming(hover, reducedMotion);
                    assert(before.background !== hover.background || before.colour !== hover.colour || before.decoration !== hover.decoration, `${name} has visible feedback`);
                    assert.deepEqual([hover.x, hover.y, hover.width, hover.height], [before.x, before.y, before.width, before.height]);
                    assert.equal(hover.transform, 'none');
                    const active = await button.boundingBox(); await page.mouse.move(active.x + active.width / 2, active.y + active.height / 2); await page.mouse.down();
                    const pressed = await hoverPaint(button); await page.mouse.up();
                    if (reducedMotion === 'reduce') assert.equal(pressed.transform, 'none', 'reduced motion suppresses button press scaling');
                    samples.push({ name, before, hover, pressed });
                }
                const disabled = actions.getByRole('button', { name: 'Disabled', exact: true });
                await disabled.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1); const disabledBefore = await hoverPaint(disabled);
                const disabledBox = await disabled.boundingBox(); await page.mouse.move(disabledBox.x + disabledBox.width / 2, disabledBox.y + disabledBox.height / 2);
                const disabledHover = await hoverPaint(disabled);
                assert.equal(disabledHover.background, disabledBefore.background); assert.equal(disabledHover.colour, disabledBefore.colour); assert.equal(disabledHover.transform, 'none');
                const segments = actions.getByRole('group', { name: 'Segmented control' }), selected = segments.locator('[aria-pressed="true"]'), other = segments.getByRole('button', { name: 'All', exact: true });
                await selected.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1);
                const pseudo = locator => locator.evaluate(el => ({ bg: getComputedStyle(el, '::before').backgroundColor, pressed: el.getAttribute('aria-pressed') }));
                const selectedBefore = await pseudo(selected), otherBefore = await pseudo(other); await hoverSettled(other);
                assert.notEqual((await pseudo(other)).bg, otherBefore.bg); assert.deepEqual(await pseudo(selected), selectedBefore);
                await page.keyboard.press('Tab'); await other.focus();
                assert.equal(await other.evaluate(el => getComputedStyle(el, '::before').outlineStyle), 'solid');
                const select = actions.getByRole('combobox', { name: 'Select', exact: true }); await select.click();
                const selectedOption = page.getByRole('option', { name: 'Option B', exact: true }), option = page.getByRole('option', { name: 'Option A', exact: true });
                const selectedOptionBefore = await hoverPaint(selectedOption); await page.mouse.move(1, 1); const optionBefore = await hoverPaint(option); await hoverSettled(option);
                assert.notEqual((await hoverPaint(option)).background, optionBefore.background);
                assert.equal(await selectedOption.getAttribute('aria-selected'), 'true'); assert.equal((await hoverPaint(selectedOption)).background, selectedOptionBefore.background);
                await page.keyboard.press('Escape');
                const tableRow = width < 600 ? page.getByRole('list', { name: 'Sample table' }).locator(':scope > li').first() : page.getByRole('table', { name: 'Sample table' }).locator('tbody tr').first();
                await tableRow.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1); const rowBefore = await hoverPaint(tableRow); await hoverSettled(tableRow); const rowHover = await hoverPaint(tableRow);
                assert.notEqual(rowHover.background, rowBefore.background); assert.equal(rowHover.transform, 'none');
                if (width >= 600) {
                    // WebKit propagates the animated inherited value to sticky cells on its next style frame.
                    await page.waitForFunction(el => getComputedStyle(el.querySelector('th')).backgroundColor === getComputedStyle(el).backgroundColor, await tableRow.elementHandle());
                    assert.equal(await tableRow.locator('th').evaluate(el => getComputedStyle(el).backgroundColor), rowHover.background, 'sticky first cell has continuous settled row paint');
                }
                await goto(page, '/preview?screen=mastery');
                await page.getByRole('button', { name: 'List view', exact: true }).click();
                const selectedRow = page.locator(width < 600 ? 'main li[aria-current="true"]' : 'main tbody tr.Mui-selected');
                await selectedRow.waitFor(); await selectedRow.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1); const selectedRowBefore = await hoverPaint(selectedRow); await hoverSettled(selectedRow);
                assert.equal((await hoverPaint(selectedRow)).background, selectedRowBefore.background, 'hover never replaces the selected row wash');
                await goto(page, '/home');
                if (width < 900) await page.getByRole('button', { name: 'Toggle navigation', exact: true }).click();
                const nav = page.getByRole('navigation', { name: 'Main navigation', exact: true }), catalogue = nav.getByRole('link', { name: 'Catalogue', exact: true });
                await page.mouse.move(1, 1); const navBefore = await hoverPaint(catalogue); await hoverSettled(catalogue); const navHover = await hoverPaint(catalogue);
                assert(navBefore.background !== navHover.background || navBefore.colour !== navHover.colour); assert.equal(navHover.transform, 'none');
                assert.equal(await nav.getByRole('link', { name: 'Home', exact: true }).getAttribute('aria-current'), 'page');
                if (width < 900) await page.keyboard.press('Escape');
                return { samples, disabledBefore, disabledHover, rowBefore, rowHover, navBefore, navHover, ...await noOverflow(page) };
            }, { reducedMotion });
        }
        for (const preference of ['light', 'dark']) for (const width of [390, 800]) await run(`hover refinement touch ${preference} ${width}px`, { width, height: 844 }, preference, async (page, api) => {
            await goto(page, '/home');
            assert.equal(await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches), false);
            const row = page.getByRole('list', { name: 'Your active courses' }).locator(':scope > li').first();
            const before = await hoverPaint(row); await row.hover(); const hover = await hoverPaint(row);
            assert.equal(hover.background, before.background); assert.equal(hover.transform, 'none');
            api.state.notifications = [{ id: instructorId, message: 'A touch-accessible lesson update.', read: true, createdAt: new Date().toISOString(), destination: { kind: 'LESSON', courseId: primaryId, resourceId: '00000000-0000-4000-8003-000000000001' } }];
            await goto(page, '/notifications');
            const link = page.getByRole('link', { name: 'Open lesson: A touch-accessible lesson update.', exact: true }); await link.waitFor();
            const linkBefore = await hoverPaint(link); await link.hover(); const linkHover = await hoverPaint(link);
            assert.equal(linkHover.background, linkBefore.background); assert.equal(linkHover.transform, 'none');
            // Shared rows must not retain a mouse-only wash on a coarse-pointer device.
            const notificationUrl = page.url();
            await goto(page, '/preview?screen=overview');
            const tableRow = width < 600 ? page.getByRole('list', { name: 'Sample table' }).locator(':scope > li').first() : page.getByRole('table', { name: 'Sample table' }).locator('tbody tr').first();
            await tableRow.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1); const tableBefore = await hoverPaint(tableRow); await tableRow.hover();
            assert.equal((await hoverPaint(tableRow)).background, tableBefore.background);
            await page.goto(notificationUrl); await link.waitFor();
            await link.tap(); await page.waitForURL(`**/courses/${primaryId}/lessons/00000000-0000-4000-8003-000000000001`);
            return { before, hover, linkBefore, linkHover };
        }, { touch: true });

        for (const preference of ['light', 'dark']) for (const reducedMotion of ['no-preference', 'reduce']) {
            await run(`hover refinement graph and quiz ${preference} ${reducedMotion}`, { width: 1536, height: 1000 }, preference, async page => {
                const graphs = [];
                for (const route of ['/preview?screen=mastery', '/preview?screen=course-editor&tab=skills']) {
                    await goto(page, route);
                    const node = page.locator('main .react-flow__node button').first(); await node.waitFor(); await node.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1);
                    const before = await hoverPaint(node), shadow = await node.evaluate(el => getComputedStyle(el).boxShadow);
                    await hoverSettled(node); const hover = await hoverPaint(node);
                    if (route.includes('course-editor')) checkHoverTiming(hover, reducedMotion);
                    assert(before.background !== hover.background || await node.evaluate(el => getComputedStyle(el).boxShadow) !== shadow);
                    assert.deepEqual([hover.x, hover.y, hover.width, hover.height], [before.x, before.y, before.width, before.height]); assert.equal(hover.transform, 'none');
                    await node.click(); assert.equal(await node.getAttribute('aria-pressed'), 'true'); await page.mouse.move(1, 1);
                    await node.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished.catch(() => {}))));
                    const selectedShadow = await node.evaluate(el => getComputedStyle(el).boxShadow); await hoverSettled(node);
                    assert.equal(await node.evaluate(el => getComputedStyle(el).boxShadow), selectedShadow, 'selection ring/elevation survives node hover');
                    graphs.push({ route, before, hover, selectedShadow });
                }
                const api = createExploratoryApi('Learner', { attempt: true }); await page.route(u => u.pathname.startsWith('/api/'), api.handle);
                const quizzes = [];
                for (const route of ['/preview?screen=quiz-attempt', `/courses/${api.ids.course}/quizzes/${api.ids.quiz}/attempt?attemptId=${api.ids.attempt}`]) {
                    await goto(page, route);
                    const question = page.locator('aside[aria-label="Question navigator"] button[aria-label^="Question "]').first();
                    await question.waitFor(); await question.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1);
                    const before = await hoverPaint(question), current = await question.getAttribute('aria-current'), ring = await question.evaluate(el => getComputedStyle(el).boxShadow);
                    await hoverSettled(question); const hover = await hoverPaint(question); checkHoverTiming(hover, reducedMotion);
                    assert.notEqual(hover.background, before.background); assert.equal(hover.transform, 'none');
                    assert.deepEqual([hover.x, hover.y, hover.width, hover.height], [before.x, before.y, before.width, before.height]);
                    assert.equal(await question.getAttribute('aria-current'), current); assert.equal(await question.evaluate(el => getComputedStyle(el).boxShadow), ring);
                    quizzes.push({ route, before, hover });
                }
                assert.equal(api.unexpected.length, 0, JSON.stringify(api.unexpected));
                return { graphs, quizzes };
            }, { reducedMotion });
        }

        for (const preference of ['light', 'dark']) for (const reducedMotion of ['no-preference', 'reduce']) {
            await run(`PR340 guidance action hover ${preference} ${reducedMotion}`, { width: 1536, height: 1000 }, preference, async page => {
                const api = createExploratoryApi('Learner', { recommendedPractice: true });
                await page.route(u => u.pathname.startsWith('/api/'), api.handle);
                await goto(page, `/courses/${api.ids.course}/learn`);
                const link = page.getByRole('link', { name: 'Open lesson', exact: true }); await link.waitFor();
                const measure = () => link.evaluate(el => {
                    const css = getComputedStyle(el), arrow = getComputedStyle(el.querySelector('svg'));
                    const matrix = transform => transform === 'none' ? { x: 0, y: 0 } : { x: new DOMMatrixReadOnly(transform).m41, y: new DOMMatrixReadOnly(transform).m42 };
                    const box = el.getBoundingClientRect(), card = el.closest('[data-guidance-tone]');
                    return { background: css.backgroundColor, card: getComputedStyle(card).backgroundColor,
                        body: getComputedStyle(card.querySelector('[data-guidance-body]')).backgroundColor,
                        button: matrix(css.transform), arrow: matrix(arrow.transform), transition: css.transitionDuration,
                        colour: css.color, cssHeight: css.height, cssWidth: css.width, height: box.height, width: box.width, href: el.getAttribute('href') };
                });
                const before = await measure(); await link.hover();
                await page.waitForFunction(({ reducedMotion }) => {
                    const link = [...document.querySelectorAll('[data-guidance-action]')].find(el => el.textContent.includes('Open lesson'));
                    const css = getComputedStyle(link), arrow = getComputedStyle(link.querySelector('svg'));
                    if (reducedMotion === 'reduce') return css.transform === 'none' && css.transitionProperty === 'none' && arrow.transitionProperty === 'none';
                    return css.transform !== 'none' && new DOMMatrixReadOnly(css.transform).m42 === -1
                        && arrow.transform !== 'none' && new DOMMatrixReadOnly(arrow.transform).m41 === 2;
                }, { reducedMotion });
                const hover = await measure();
                assert.notEqual(hover.background, before.background, 'hover has visible neutral fill feedback');
                assert.notEqual(hover.background, hover.card, 'hover never blends into its outer card');
                assert.notEqual(hover.background, hover.body, 'hover stays distinct from the inner layer');
                assert.equal(hover.cssHeight, before.cssHeight); assert.equal(hover.cssWidth, before.cssWidth);
                assert(Math.abs(hover.height - before.height) < .01 && Math.abs(hover.width - before.width) < .01, 'transformed rectangles differ only by sub-centipixel engine rounding');
                assert(Math.round(hover.height * 100) / 100 >= 44); assert.equal(hover.href, before.href, 'hover changes no destination');
                assert.equal(hover.button.y, reducedMotion === 'reduce' ? 0 : -1);
                assert.equal(hover.arrow.x, reducedMotion === 'reduce' ? 0 : 2);
                return { before, hover };
            }, { reducedMotion });
        }
        for (const preference of ['light', 'dark']) for (const reducedMotion of ['no-preference', 'reduce']) {
            await run(`PR340 shared card hover ${preference} ${reducedMotion}`, { width: 1536, height: 1000 }, preference, async page => {
                const api = createExploratoryApi('Learner', { recommendedPractice: true });
                await page.route(u => u.pathname.startsWith('/api/'), api.handle);
                await goto(page, `/courses/${api.ids.course}/learn`);
                await page.getByText('Recommended practice', { exact: true }).waitFor();
                const samples = [];
                for (const kind of ['guidance-action', 'stat', 'interactive', 'static']) {
                    if (kind === 'static') await goto(page, '/preview?screen=course-editor&tab=settings');
                    const card = page.locator(`[data-card="${kind}"]`).first(); await card.waitFor();
                    await card.scrollIntoViewIfNeeded(); await page.mouse.move(1, 1);
                    const measure = () => card.evaluate(el => {
                        const css = getComputedStyle(el), rect = el.getBoundingClientRect();
                        return { shadow: css.boxShadow, y: css.transform === 'none' ? 0 : new DOMMatrixReadOnly(css.transform).m42,
                            background: css.backgroundColor, cursor: css.cursor, cssHeight: css.height, cssWidth: css.width, width: rect.width, height: rect.height,
                            links: [...el.querySelectorAll('a')].map(a => a.getAttribute('href')), buttons: el.querySelectorAll('button').length };
                    });
                    const before = await measure(), element = await card.elementHandle(); await card.hover();
                    const lift = ['guidance-action', 'interactive'].includes(kind) && reducedMotion !== 'reduce';
                    await page.waitForFunction(({ el, lift, oldShadow }) => {
                        const css = getComputedStyle(el), y = css.transform === 'none' ? 0 : new DOMMatrixReadOnly(css.transform).m42;
                        return y === (lift ? -2 : 0) && css.boxShadow !== 'none' && css.boxShadow !== oldShadow
                            && !el.getAnimations().some(animation => animation.playState === 'running');
                    }, { el: element, lift, oldShadow: before.shadow });
                    const hover = await measure();
                    assert.equal(hover.y, lift ? -2 : 0); assert.equal(hover.background, before.background);
                    assert.equal(hover.cursor, before.cursor, 'visual feedback does not invent a pointer cursor');
                    assert.equal(hover.cssHeight, before.cssHeight); assert.equal(hover.cssWidth, before.cssWidth);
                assert(Math.abs(hover.height - before.height) < .01 && Math.abs(hover.width - before.width) < .01, 'transformed rectangles differ only by sub-centipixel engine rounding');
                    assert.deepEqual(hover.links, before.links); assert.equal(hover.buttons, before.buttons);
                    samples.push({ kind, before, hover });
                }
                return samples;
            }, { reducedMotion });
        }
        for (const preference of ['light', 'dark']) for (const width of [390, 1536]) await run(`PR340 adjacent recommendation and practice ${preference} ${width}px`, { width, height: 1000 }, preference, async page => {
            const api = createExploratoryApi('Learner', { recommendedPractice: true });
            await page.route(u => u.pathname.startsWith('/api/'), api.handle);
            await goto(page, `/courses/${api.ids.course}/learn`);
            await page.getByText('Recommended practice', { exact: true }).waitFor();
            const cards = page.locator('main [data-guidance-tone="lilac"]');
            assert.equal(await cards.count(), 2);
            const surfaces = await cards.evaluateAll(nodes => nodes.map(n => ({ family: n.dataset.guidanceSurface, intensity: n.dataset.guidanceIntensity, background: getComputedStyle(n).backgroundColor, body: getComputedStyle(n.querySelector('[data-guidance-body]')).backgroundColor })));
            assert.deepEqual(surfaces.map(n => n.family), ['lilac', 'lilac']);
            assert.deepEqual(surfaces.map(n => n.intensity), ['tint', 'tint']);
            assert.equal(surfaces[0].background, surfaces[1].background, 'the Leader explicitly selected matching Lilac recommendation cards');
            assert.equal(surfaces[0].body, surfaces[1].body);
            for (const surface of surfaces) assert.notEqual(surface.background, surface.body);
            assert.equal(api.unexpected.length, 0, JSON.stringify(api.unexpected));
            const contrast = await cards.evaluateAll(cards => {
                const rgb = color => (color.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
                const luminance = value => rgb(value).map(x => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }).reduce((sum, x, index) => sum + x * [.2126, .7152, .0722][index], 0);
                const ratio = (a, b) => { const [lo, hi] = [luminance(a), luminance(b)].sort((a, b) => a - b); return (hi + .05) / (lo + .05); };
                const samples = [];
                for (const card of cards) {
                    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
                    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                        if (!node.textContent.trim() || !node.parentElement.checkVisibility() || node.parentElement.closest('svg')) continue;
                        let parent = node.parentElement, background;
                        while (parent) { const color = getComputedStyle(parent).backgroundColor; if (color.startsWith('rgb(') || /, 1\)$/.test(color)) { background = color; break; } parent = parent.parentElement; }
                        if (background) samples.push({ text: node.textContent.slice(0, 40), ratio: ratio(getComputedStyle(node.parentElement).color, background), required: 4.5 });
                    }
                    const glyph = card.querySelector('svg');
                    samples.push({ text: 'Semantic glyph', ratio: ratio(getComputedStyle(glyph).color, getComputedStyle(card).backgroundColor), required: 3 });
                }
                return samples;
            });
            assert(contrast.length > 4); assert(contrast.every(sample => sample.ratio + .01 >= sample.required), JSON.stringify(contrast));
            return { surfaces, contrast, ...await noOverflow(page) };
        });
        for (const preference of ['light', 'dark']) for (const screen of ['course', 'lesson', 'learner-home', 'mastery']) {
            await run(`PR340 guidance layering ${screen} ${preference}`, { width: 1536, height: 1000 }, preference, async page => {
                await goto(page, `/preview?screen=${screen}`);
                const cards = page.locator('[data-guidance-tone]');
                assert(await cards.count() > 0, 'the affected screen renders guidance');
                const samples = await cards.evaluateAll(nodes => nodes.map(node => {
                    const body = node.querySelector('[data-guidance-body]');
                    const outer = getComputedStyle(node), inner = getComputedStyle(body);
                    const family = node.dataset.guidanceSurface, intensity = node.dataset.guidanceIntensity;
                    const tokens = getComputedStyle(document.documentElement);
                    const token = tokens.getPropertyValue(`--cm-tone-${family}-${intensity}`).trim();
                    return { family, intensity, outer: outer.backgroundColor, inner: inner.backgroundColor, token,
                        glyph: getComputedStyle(node.querySelector('svg')).color, text: getComputedStyle(body).color };
                }));
                for (const sample of samples) assert.notEqual(sample.outer, sample.inner, 'original layered treatment remains visible');
                for (let i = 1; i < samples.length; i++) if (samples[i].family === samples[i - 1].family) {
                    assert.equal(samples[i].outer, samples[i - 1].outer, 'adjacent same-family cards retain main intensity');
                }
                assert(!(await page.locator('main').innerText()).includes('Nothing else needs your attention'));
                return { samples, ...await noOverflow(page) };
            }, { restore: false });
        }
        await run('shared Q&A identity and restrained guidance', { width: 1536, height: 900 }, 'light', async page => {
            await goto(page, '/preview?screen=lesson');
            const own = page.locator('[data-monogram]').filter({ hasText: /^L$/ });
            const slots = await own.evaluateAll(nodes => nodes.map(el => el.dataset.monogram)); assert(slots.length >= 2); assert.equal(new Set(slots).size, 1);
            assert(!(await page.locator('main aside').innerText()).includes('Nothing else needs your attention'));
            return { slots, ...await noOverflow(page) };
        }, { restore: false });
        for (const width of [320, 900]) for (const route of ['/', '/home']) for (const preference of ['light', 'dark']) {
            await run(`skip link enlarged text ${route === '/' ? 'landing' : 'workspace'} ${width}px ${preference}`, { width, height: 900 }, preference, async page => {
                await goto(page, route);
                if (route === '/') await page.getByRole('heading', { name: 'Mastery Map', exact: true }).waitFor();
                await page.addStyleTag({ content: 'html{font-size:200%}' });
                await noOverflow(page);
                const skip = page.getByRole('link', { name: 'Skip to main content', exact: true });
                const rest = await skip.evaluate(n => { const r = n.getBoundingClientRect(), style = getComputedStyle(n); return { width: r.width, height: r.height, clip: style.clip, hit: n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
                assert(rest.width <= 1 && rest.height <= 1 && !rest.hit, `resting skip link cannot paint over header: ${JSON.stringify(rest)}`);
                await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); document.body.removeAttribute('tabindex'); });
                await page.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab');
                await page.waitForFunction(() => document.activeElement?.classList.contains('cm-skip-link'));
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                assert(await skip.evaluate(n => n === document.activeElement), 'Keyboard reaches the skip link first');
                await page.waitForFunction(() => { const n = document.querySelector('.cm-skip-link:focus'); return !!n && n.getBoundingClientRect().top >= 0; });
                const focused = await skip.evaluate(n => { const r = n.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, hit: n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
                assert(focused.left >= 0 && focused.right <= width + 1 && focused.top >= 0 && focused.height >= 44 && focused.hit, `focused skip link is visibly reachable: ${JSON.stringify(focused)}`);
                await page.screenshot({ path: path.join(dir, `refinement-skip-focused-${route === '/' ? 'landing' : 'workspace'}-${width}-${preference}.png`) });
                await page.keyboard.press('Enter');
                await page.waitForFunction(() => document.activeElement?.id === 'main-content');
                return { rest, focused, mainFocused: true };
            }, { restore: route !== '/' });
        }
    } finally { await browser.close(); }
    return result;
}

// Inspect actual visible header controls after layout observers settle; scroll width alone misses collisions.
async function headerInteractionGeometry(page) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return page.evaluate(() => {
        const header = document.querySelector('header');
        if (!header) return { controls: [], overlaps: [], unreachable: [] };
        const nodes = [...header.querySelectorAll('a,button')].filter(node => {
            const r = node.getBoundingClientRect(), style = getComputedStyle(node);
            return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' && !node.closest('[aria-hidden="true"], [inert]');
        });
        const controls = nodes.map(node => {
            const r = node.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
            return { label: node.getAttribute('aria-label') || node.textContent.trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom,
                hit: node.contains(document.elementFromPoint(x, y)), disabled: node.matches(':disabled') };
        });
        const overlaps = [];
        for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) {
            if (nodes[a].contains(nodes[b]) || nodes[b].contains(nodes[a])) continue;
            const x = controls[a], y = controls[b];
            if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) overlaps.push([x.label, y.label]);
        }
        const slot = header.querySelector('[data-brand-slot]'), bar = slot?.parentElement, nav = bar?.querySelector('nav');
        const budgets = bar ? { bar: bar.getBoundingClientRect().width, padding: [getComputedStyle(bar).paddingLeft, getComputedStyle(bar).paddingRight], gap: getComputedStyle(bar).columnGap,
            slotMin: slot && getComputedStyle(slot).minWidth, nav: nav?.getBoundingClientRect().width, list: nav?.querySelector('ul')?.getBoundingClientRect().width,
            siblings: [...bar.children].map(n => ({ tag: n.tagName, width: n.getBoundingClientRect().width })),
            labels: [...bar.querySelectorAll('[data-nav-item]')].map(n => { const label = n.querySelector('[data-nav-label]'), range = document.createRange(); if (label) range.selectNodeContents(label); const style = getComputedStyle(n); return { label: label?.textContent, text: label ? range.getBoundingClientRect().width : null, padding: [style.paddingLeft, style.paddingRight], gap: style.columnGap, icon: n.querySelector('svg')?.getBoundingClientRect().width, compact: n.getAttribute('data-nav-icon-only') }; }) } : null;
        return { width: innerWidth, scroll: document.documentElement.scrollWidth, overflow: [...document.querySelectorAll('body *')].filter(n => { const r = n.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1; }).slice(0, 8).map(n => ({ tag: n.tagName, text: n.textContent.slice(0, 70), right: n.getBoundingClientRect().right })), controls, budgets, overlaps, unreachable: controls.filter(c => !c.disabled && (!c.hit || c.left < -1 || c.right > innerWidth + 1)) };
    });
}

// Whole-product discovery uses production routes and contract-shaped REST doubles only.
// Every captured route has a populated-content assertion; preview remains a separate supplement.
function exploratoryCaseMatches(name) { const selection = flag('case'); return !selection || selection.split(',').map(part => part.trim()).filter(Boolean).some(part => name.includes(part)); }

/** Read only literal route data; imports, calls, getters and other executable expressions are rejected. */
function routeRegistryData(source) {
    const parsed = require('vite').parseSync('routePaths.ts', source, { lang: 'ts' });
    assert.equal(parsed.errors.length, 0, 'The route registry must parse');
    const declarations = parsed.program.body.flatMap(node => node.type === 'ExportNamedDeclaration'
        && node.declaration?.type === 'VariableDeclaration' ? node.declaration.declarations : []);
    const initializer = name => {
        const declaration = declarations.find(node => node.id.type === 'Identifier' && node.id.name === name);
        assert(declaration?.init, `Missing route registry ${name}`);
        return declaration.init;
    };
    const read = (node, paths) => {
        if (node.type === 'TSAsExpression') return read(node.expression, paths);
        if (node.type === 'Literal' && (typeof node.value === 'string' || typeof node.value === 'boolean')) return node.value;
        if (node.type === 'ArrayExpression') return node.elements.map(item => read(item, paths));
        if (node.type === 'ObjectExpression') return Object.fromEntries(node.properties.map(property => {
            assert(property.type === 'Property' && property.kind === 'init' && !property.method && !property.computed && !property.shorthand,
                'Only literal route properties are supported');
            assert(property.key.type === 'Identifier' || property.key.type === 'Literal' && typeof property.key.value === 'string', 'Literal route key required');
            return [property.key.name ?? property.key.value, read(property.value, paths)];
        }));
        if (node.type === 'MemberExpression' && !node.computed && node.object.type === 'Identifier' && node.object.name === 'ROUTE_PATHS'
            && node.property.type === 'Identifier' && paths && Object.hasOwn(paths, node.property.name)) return paths[node.property.name];
        throw new Error(`Unsupported executable route expression: ${node?.type}`);
    };
    const paths = read(initializer('ROUTE_PATHS'));
    return read(initializer('WORKSPACE_ROUTES'), paths);
}
function publicRoutePaths(source) {
    const parsed = require('vite').parseSync('index.tsx', source, { lang: 'tsx' });
    assert.equal(parsed.errors.length, 0, 'The public router must parse');
    const roots = [];
    const visit = node => {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'JSXElement' && node.openingElement.name.type === 'JSXIdentifier' && node.openingElement.name.name === 'Routes') { roots.push(node); return; }
        for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(visit); else visit(value);
    };
    visit(parsed.program); assert.equal(roots.length, 1, 'One explicit public Routes root is required');
    return roots[0].children.filter(node => {
        if (node.type === 'JSXText' && node.value.trim() === '') return false;
        if (node.type === 'JSXExpressionContainer' && node.expression.type === 'JSXEmptyExpression') return false;
        assert.equal(node.type, 'JSXElement', 'Unsupported public route child');
        return true;
    }).flatMap(node => {
        const opening = node.openingElement;
        assert.equal(opening.name.name, 'Route', 'Only explicit Route declarations are supported');
        assert(opening.attributes.every(attribute => attribute.type === 'JSXAttribute'), 'Spread route declarations are unsupported');
        const path = opening.attributes.find(attribute => attribute.name.name === 'path');
        const element = opening.attributes.find(attribute => attribute.name.name === 'element')?.value?.expression;
        if (!path && element?.type === 'JSXElement' && element.openingElement.name.name === 'Workspace') return [];
        const value = path?.value;
        if (value?.type === 'JSXExpressionContainer' && value.expression?.type === 'Identifier' && value.expression.name === 'PREVIEW_PATH') return [];
        const literal = value?.type === 'JSXExpressionContainer' ? value.expression : value;
        assert(literal?.type === 'Literal' && typeof literal.value === 'string', 'Unsupported executable public route path');
        return ['*', '/preview'].includes(literal.value) ? [] : [literal.value];
    });
}
function exploratoryRoutes() {
    const source = fs.readFileSync(path.join(frontendRoot, 'src/routes/routePaths.ts'), 'utf8');
    const workspaceRoutes = routeRegistryData(source);
    const leaves = [];
    function visit(nodes, parent) { for (const node of nodes) { const route = node.path ?? parent; if (node.children) visit(node.children, route); else leaves.push({ id: node.id, path: route }); } }
    visit(workspaceRoutes);
    const router = fs.readFileSync(path.join(frontendRoot, 'src/routes/index.tsx'), 'utf8');
    const publicPaths = publicRoutePaths(router);
    assert.deepEqual(publicPaths.sort((a, b) => a.localeCompare(b)), ['/', '/forgot-password', '/login', '/register', '/reset-password'].sort((a, b) => a.localeCompare(b)), 'public route additions need an explicit exploratory scenario');
    return [...publicPaths.map(route => ({ id: `public:${route}`, path: route })), ...leaves];
}
/** IDs and concrete pathnames must agree; query/fragment setup never substitutes for a route. */
function assertExploratoryScenarios(routes, scenarios) {
    const { matchRoutes } = require('react-router');
    assert.deepEqual(scenarios.map(s => s[0]).sort((a, b) => a.localeCompare(b)), routes.map(r => r.id).sort((a, b) => a.localeCompare(b)), 'Every production leaf and public route needs a scenario');
    for (const [id, url] of scenarios) {
        const matches = matchRoutes(routes, new URL(url, 'http://localhost').pathname);
        assert.equal(matches?.at(-1)?.route.id, id, `Scenario ${id} must resolve to its discovered route pattern: ${url}`);
    }
}
function createExploratoryApi(role, options = {}) {
    const base = createApi(); Object.assign(base.state, { restore: !!role, role: role || 'Learner', displayName: `Synthetic ${role || 'visitor'}` });
    const id = n => `00000000-0000-4000-8011-${String(n).padStart(12, '0')}`;
    const ids = { course: options.courseId ?? primaryId, chapter: '00000000-0000-4000-8002-000000000001', lesson: '00000000-0000-4000-8003-000000000001', learner: id(9), skill: id(5), question: id(6), quiz: id(7), assignment: id(8), attempt: id(10), submission: id(11) };
    const title = 'Introduction to Programming';
    const lesson = { id: ids.lesson, chapterId: ids.chapter, title: 'What a Program Is', contentMarkdown: '# Reading a program\n\nTrace each step before predicting the output.\n\n```js\nconst ready = true;\n```', position: 1, publicationStatus: 'published', materials: [{ id: id(21), title: 'Worked examples', publicationStatus: 'published', materialType: 'text', textContent: '## Worked example\n\nTrace the program step by step.' }] };
    const course = { id: ids.course, title, description: 'Build confidence writing small programs through examples, practice and feedback.', publicationStatus: 'hidden', prerequisiteDescription: 'Comfortable with basic arithmetic.', chapters: [{ id: ids.chapter, title: 'Getting Started', position: 1, lessons: [lesson] }] };
    const skill = { id: ids.skill, name: 'Reasoning about variables and decisions', description: 'Trace the current state of a program.' };
    if (options.longMapping) { lesson.title = 'Bài học Unicode ' + 'LongLesson'.repeat(16); skill.name = 'Kỹ năng Unicode ' + 'LongSkill'.repeat(18); }
    const extraSkill = { ...skill, id: id(55), name: 'Available skill ' + (options.longMapping ? 'LongAvailableSkill'.repeat(15) : 'Branch conditions') };
    const question = { id: ids.question, skillId: ids.skill, prompt: options.quizPrompt ?? 'Which value is printed after the condition evaluates?', kind: 'single_choice', difficulty: 'easy', options: ['The initial value', 'The updated value'], correctOptions: [false, true] };
    const quiz = { id: ids.quiz, courseId: ids.course, title: 'Checkpoint: variables and decisions', kind: 'practice', timeLimitSeconds: 300, published: false, questionCount: 1, questions: [{ position: 1, question }] };
    const assignment = { id: ids.assignment, courseId: ids.course, lessonId: ids.lesson, title: 'Build a small decision program', instructions: '# Your task\n\nWrite a program that makes a decision.\n\n1. Explain the input.\n2. Add a condition.\n3. Test your solution.', deadlineAt: '2027-01-15T11:00:00.123456Z', publicationStatus: 'hidden', submissionCount: 1, gradedCount: 0 };
    const learner = { learnerId: ids.learner, displayName: 'Synthetic learner with a realistic full name', membershipStatus: 'active', completedLessons: 0, totalLessons: 1, progressPercentage: 0, masteryCounts: { unknown: 0, learning: 1, mastered: 0, weak: 0 }, currentRecommendation: { type: 'continue', recommendedAt: '2026-12-03T08:00:00Z' } };
    const submission = { id: ids.submission, assignmentId: ids.assignment, learnerId: ids.learner, learnerDisplayName: learner.displayName, originalFilename: 'decision-program-submission.zip', submittedAt: '2026-12-03T07:15:02.123456Z', graded: false, gradePercentage: null, feedback: null, gradedAt: null };
    const metric = { courseId: ids.course, title, publicationStatus: 'hidden', activeEnrollments: 3, completedEnrollments: 1, leftEnrollments: 1, joinedLearners: 4, completedLearners: 1, completionRatePercent: 25, scoredLearnerQuizPairs: 4, averageQuizScore: 81.25 };
    const report = { reportId: id(30), status: 'open', reason: 'This explanation contains a misleading instruction. Please review the complete context.', createdAt: '2026-12-02T09:00:00Z', resolvedAt: null, reporterId: ids.learner, reporterDisplayName: learner.displayName, targetType: 'discussion_post', postId: id(31), postContent: 'The shared discussion text is preserved as plain text. <script>not markup</script>\nPlease check the example carefully.', postAuthorId: id(32), postAuthorDisplayName: 'Synthetic participant', postHidden: false, lessonId: ids.lesson, lessonTitle: lesson.title, lessonPublicationStatus: 'published', courseId: ids.course, courseTitle: title };
    const now = Date.now(), startedAt = new Date(now - 60000).toISOString(), expiresAt = new Date(now + 240000).toISOString(), submittedAt = new Date(now - 30000).toISOString();
    const attemptQuestion = { questionId: ids.question, position: 1, prompt: question.prompt, kind: question.kind, options: question.options, selectedOptions: [false, false] };
    const attempt = { courseId: ids.course, quizId: ids.quiz, attemptId: ids.attempt, attemptNumber: 1, startedAt, expiresAt, status: 'active', questions: [attemptQuestion] };
    const result = { courseId: ids.course, quizId: ids.quiz, attemptId: ids.attempt, attemptNumber: 1, startedAt, expiresAt, status: 'submitted', submittedAt, scorePercentage: 100, answers: [{ ...attemptQuestion, selectedOptions: [false, true], correct: true }] };
    const progress = { courseId: ids.course, title, membershipStatus: 'active', completedLessons: 1, totalLessons: 3, progressPercentage: 33, isComplete: false, nextLessonId: '00000000-0000-4000-8003-000000000002', lessons: [1, 2, 3].map(n => ({ lessonId: `00000000-0000-4000-8003-${String(n).padStart(12, '0')}`, completed: n === 1, masterySkipped: false })) };
    const masterySkills = [{ ...skill, state: options.placement ? 'unknown' : 'learning', prerequisiteSkillIds: [], relatedLessonIds: [ids.lesson], latestScore: options.placement ? null : 50, latestAssessedAt: options.placement ? null : '2026-12-03T08:00:00Z' }];
    const guidance = { courseId: ids.course, adaptiveEnabled: true, placementOffered: !!options.placement, placementQuizId: options.placement ? ids.quiz : null, currentRecommendation: options.placement ? null : { type: 'remedial', targetLessonId: ids.lesson, reason: 'Review the example and trace its condition before continuing.', recommendedAt: '2026-12-03T08:05:00Z', targetCompleted: true }, lessons: progress.lessons.map(({ lessonId }) => ({ lessonId, unmasteredPrerequisiteSkillIds: [] })) };
    const state = { ids, role, requests: [], unexpected: [], base, course, lesson, skill, quiz, assignment, learner, submission };
    state.handle = async route => {
        const request = route.request(), url = new URL(request.url()), p = url.pathname, method = request.method();
        state.requests.push({ method, path: p, query: Object.fromEntries(url.searchParams) });
        const c = `/api/courses/${ids.course}`, o = `/api/instructor/courses/${ids.course}`, l = `${o}/learners/${ids.learner}`;
        const paged = rows => { const page = +(url.searchParams.get('page') || 0), size = +(url.searchParams.get('size') || 20); return { content: rows.slice(page * size, (page + 1) * size), page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size) }; };
        let value;
        if (method === 'POST' && p === '/api/auth/password-reset-requests') return route.fulfill({ ...ok({ message: 'If an account matches, a password reset link will be sent.' }), status: 202 });
        if (method === 'POST' && p === '/api/auth/password-resets') return route.fulfill(ok({ message: 'Password reset. Sign in with your new password.' }));
        const unsupported = () => { state.unexpected.push({ method, path: p }); return route.fulfill(problem(405, 'Unsupported exploratory method/path pair.', p)); };
        if (['/api/auth/login', '/api/auth/refresh'].includes(p)) return method === 'POST' ? base.handle(route) : unsupported();
        if (p === `${c}/membership`) return ['GET', 'PUT', 'DELETE'].includes(method) ? base.handle(route) : unsupported();
        if (p === `${c}/resume` && method === 'PUT') return route.fulfill(ok({ courseId: ids.course, resumeLessonId: ids.lesson, nextLessonId: progress.nextLessonId }));
        if (method !== 'GET') return unsupported();
        if (p === '/api/instructor/courses') value = paged([(({ chapters, prerequisiteDescription, ...rest }) => rest)(course)]);
        else if (p === o) value = course;
        else if (p === `${c}/skill-graph`) value = { courseId: ids.course, skills: options.emptySkills ? [] : options.longMapping ? [skill, extraSkill] : [skill], prerequisites: [], mappings: options.emptySkills ? [] : [{ lessonId: ids.lesson, skillId: ids.skill }] };
        else if (p === `${c}/adaptive-settings`) return route.fulfill({ ...ok({ courseId: ids.course, adaptiveEnabled: false, policy: { weak: { numerator: 1, denominator: 2 }, mastered: { numerator: 4, denominator: 5 }, minimumQuestionsPerSkill: 3 } }), headers: { etag: '"exploratory-v1"' } });
        else if (p === `${c}/questions`) value = paged([question]);
        else if (p === `${c}/questions/${ids.question}`) value = question;
        else if (p === `${c}/owned-quizzes`) value = paged(options.pagedQuizzes ? [...Array.from({ length: 20 }, (_, index) => ({ ...quiz, id: id(100 + index), title: `Other quiz ${index + 1}` })), quiz] : [quiz]);
        else if (p === `${c}/quizzes/${ids.quiz}`) value = quiz;
        else if (p === `${c}/owned-assignments`) value = paged([assignment]);
        else if (p === `${c}/owned-assignments/${ids.assignment}`) value = assignment;
        else if (p === `${o}/learners`) value = paged([learner]);
        else if (p === l) value = learner;
        else if (p === `${l}/mastery-map`) value = { courseId: ids.course, learnerId: ids.learner, adaptiveEnabled: false, skills: masterySkills };
        else if (p === `${l}/attempts`) value = paged([{ attemptId: ids.attempt, quizId: ids.quiz, quizTitle: quiz.title, quizKind: 'practice', attemptNumber: 1, submittedAt, scorePercentage: 100 }]);
        else if (p === `${l}/recommendations`) value = paged([{ id: id(35), type: 'continue', targetLessonId: ids.lesson, reason: 'Continue with the next published lesson after reviewing the previous examples.', recommendedAt: '2026-12-03T08:05:00Z' }]);
        else if (p === `${c}/quizzes/${ids.quiz}/owned-attempts/${ids.attempt}/result`) value = result;
        else if (p === `${c}/owned-assignments/${ids.assignment}/submissions`) value = paged([submission]);
        else if (p.endsWith(`/submissions/${ids.submission}/file`)) return route.fulfill({ status: 200, contentType: 'application/zip', headers: { 'content-disposition': 'attachment; filename="decision-program-submission.zip"' }, body: Buffer.from([80, 75, 3, 4]) });
        else if (p === '/api/admin/users') value = paged([{ userId: ids.learner, displayName: learner.displayName, email: 'synthetic.learner@example.test', role: 'Learner', accountStatus: 'active' }, { userId: instructorId, displayName: 'Synthetic Administrator', email: 'admin@example.test', role: 'Administrator', accountStatus: 'active' }]);
        else if (p === '/api/admin/courses') value = paged([{ courseId: ids.course, title, instructorId, instructorDisplayName: 'Synthetic instructor', publicationStatus: 'published' }]);
        else if (p === '/api/admin/content-reports') value = paged([report]);
        else if (p === '/api/admin/metrics/courses') value = paged([metric]);
        else if (p === `/api/admin/metrics/courses/${ids.course}`) value = { ...metric, masteryDistribution: [{ skillId: ids.skill, skillName: skill.name, unknown: 1, learning: 1, mastered: 1, weak: 1 }] };
        else if (p === '/api/admin/audit-logs') value = paged([{ id: id(44), actorId: instructorId, actorDisplayName: 'Synthetic Administrator', action: 'course_hidden', targetType: 'course', targetReference: ids.course, occurredAt: '2026-12-03T08:00:00.123456Z' }]);
        else if (p === `${c}/progress`) value = progress;
        else if (p === `${c}/resume`) value = { courseId: ids.course, resumeLessonId: ids.lesson, nextLessonId: progress.nextLessonId };
        else if (p === `${c}/mastery-map`) value = { courseId: ids.course, learnerId: instructorId, adaptiveEnabled: true, skills: masterySkills };
        else if (p === `${c}/adaptive-guidance`) value = guidance;
        else if (p === `${c}/lessons/${ids.lesson}`) value = { id: ids.lesson, courseId: ids.course, chapterId: ids.chapter, title: lesson.title, contentMarkdown: lesson.contentMarkdown, materials: lesson.materials };
        else if (/\/lessons\/[^/]+\/practice-recommendation$/.test(p)) value = { courseId: ids.course, lessonId: p.split('/').at(-2), adaptiveEnabled: true, recommendation: options.recommendedPractice ? { quizId: ids.quiz, quizTitle: quiz.title, difficulty: 'medium', targetDifficulty: 'medium', fallback: false, skillId: ids.skill, skillName: skill.name, skillState: 'learning', reason: 'Practice this skill with a medium quiz.' } : null };
        else if (p === `/api/lessons/${ids.lesson}/discussion`) value = paged([{ id: id(40), authorId: ids.learner, authorDisplayName: learner.displayName, authorRole: 'Learner', mine: false, content: 'Why does the value change after this condition?', createdAt: '2026-12-03T08:00:00Z', replies: [{ id: id(41), parentPostId: id(40), authorId: instructorId, authorDisplayName: 'Synthetic Instructor', authorRole: 'Instructor', mine: role === 'Instructor', content: 'Trace the condition one step at a time.', createdAt: '2026-12-03T08:01:00Z' }] }]);
        else if (p === `${c}/quizzes`) value = paged([{ id: ids.quiz, courseId: ids.course, title: quiz.title, published: true, timeLimitSeconds: 300, questionCount: 1, kind: options.placement ? 'diagnostic' : 'practice' }]);
        else if (p === `${c}/quizzes/${ids.quiz}/attempts`) value = paged(options.placement ? [] : [{ courseId: ids.course, quizId: ids.quiz, attemptId: ids.attempt, attemptNumber: 1, startedAt, expiresAt, status: options.attempt ? 'active' : 'submitted', submittedAt: options.attempt ? null : submittedAt, scorePercentage: options.attempt ? null : 100 }]);
        else if (p === `${c}/quizzes/${ids.quiz}/attempts/${ids.attempt}`) value = attempt;
        else if (p === `${c}/quizzes/${ids.quiz}/attempts/${ids.attempt}/result`) value = result;
        else if (p === `${c}/assignments/${ids.assignment}`) value = { id: ids.assignment, courseId: ids.course, lessonId: ids.lesson, title: assignment.title, instructions: assignment.instructions, deadlineAt: assignment.deadlineAt, open: true, submission: null };
        else if (p === `${c}/assignments`) value = paged([{ id: ids.assignment, courseId: ids.course, lessonId: ids.lesson, title: assignment.title, deadlineAt: assignment.deadlineAt, open: true, submissionStatus: 'none' }]);
        else if (['/api/me/up-next/deadlines', '/api/me/up-next/results', '/api/me/up-next/replies', '/api/me/notifications/activity', '/api/me/teaching/grading', '/api/me/teaching/questions', '/api/me/teaching/readiness', '/api/me/notifications/unread-count', '/api/me/notifications', '/api/me/resume', '/api/me/course-progress', '/api/me/recommendations', '/api/me/courses', '/api/courses'].includes(p) || p === c) return base.handle(route);
        else { state.unexpected.push({ method, path: p }); return route.fulfill(problem(404, 'Unhandled exploratory fixture request.', p)); }
        return route.fulfill(ok(value));
    };
    base.state.notifications = [{ id: id(80), message: 'Your assignment feedback is ready to review.', createdAt: '2026-12-03T08:00:00Z', read: false }];
    return state;
}
async function runExploratoryEngine(playwright, engine, baseUrl) {
    const result = { engine, passed: [], failed: [], measurements: [], pageErrors: [], notExercised: ['Real backend (see lifecycle-managed e2e/)', 'Screen readers', 'Physical devices', 'Native browser zoom'] };
    const routes = exploratoryRoutes(); result.inventory = routes;
    const probe = createExploratoryApi('Learner'), i = probe.ids, c = `/courses/${i.course}`, t = `/teach/courses/${i.course}`;
    const scenarios = [
        ['public:/', '/', null, 'Learn programming at the pace of what you actually know.'], ['public:/login', '/login', null, 'Sign in'], ['public:/register', '/register', null, 'Create account'],
        ['public:/forgot-password', '/forgot-password', null, 'Forgot password'], ['public:/reset-password', `/reset-password#token=${'A'.repeat(43)}`, null, 'Reset password'],
        ['catalogue-index', '/courses', null, 'Introduction to Programming'], ['course-detail', c, null, 'Getting Started'],
        ['learner-home', '/home', 'Learner', 'Introduction to Programming'], ['my-courses', '/my-courses', 'Learner', 'Introduction to Programming'],
        ['learner-course', `${c}/learn`, 'Learner', 'What a Program Is'], ['learner-lesson', `${c}/lessons/${i.lesson}`, 'Learner', 'Worked example'],
        ['learner-diagnostic', `${c}/diagnostic`, 'Learner', 'Answer a short quiz so CodeMastery can mark', { placement: true }],
        ['learner-mastery', `${c}/mastery`, 'Learner', 'Reasoning about variables and decisions'], ['learner-assessments', `${c}/assessments`, 'Learner', 'Build a small decision program'],
        ['learner-quiz', `${c}/quizzes/${i.quiz}`, 'Learner', 'Checkpoint: variables and decisions'], ['learner-quiz-attempt', `${c}/quizzes/${i.quiz}/attempt?attemptId=${i.attempt}`, 'Learner', 'Which value is printed after the condition evaluates?', { attempt: true }],
        ['learner-quiz-history', `${c}/quizzes/${i.quiz}/history`, 'Learner', '100%'], ['learner-quiz-result', `${c}/attempts/${i.attempt}?quizId=${i.quiz}`, 'Learner', 'Question review'],
        ['learner-assignment', `${c}/assignments/${i.assignment}`, 'Learner', 'Build a small decision program'],
        ['notifications', '/notifications', 'Learner', 'Your assignment feedback is ready to review.'], ['profile', '/profile', 'Learner', 'Synthetic Learner'],
        ['teaching', '/teach', 'Instructor', 'Introduction to Programming'], ['grading', `/teach/grading?courseId=${i.course}&assignmentId=${i.assignment}`, 'Instructor', 'decision-program-submission.zip'],
        ['insight-entry', '/teach/learners', 'Instructor', 'Choose a course'],
        ['insight-course', `/teach/learners/${i.course}`, 'Instructor', 'Synthetic learner with a realistic full name'],
        ['insight-learner', `/teach/learners/${i.course}/${i.learner}`, 'Instructor', 'Synthetic learner with a realistic full name'], ['grade-submission', `/teach/grading/${i.submission}?courseId=${i.course}&assignmentId=${i.assignment}`, 'Instructor', 'decision-program-submission.zip'],
        ['create-course', '/teach/courses/new', 'Instructor', 'Course title'], ['course-content-index', t, 'Instructor', 'Getting Started'], ['course-content', `${t}/content`, 'Instructor', 'Getting Started'],
        ['course-skills', `${t}/skills`, 'Instructor', 'Reasoning about variables and decisions'], ['course-qa', `${t}/qa`, 'Instructor', 'Why does the value change after this condition?'],
        ['course-learners', `${t}/learners`, 'Instructor', 'Synthetic learner with a realistic full name'], ['course-assessments', `${t}/assessments`, 'Instructor', 'Which value is printed after the condition evaluates?'],
        ['course-settings', `${t}/settings`, 'Instructor', 'Course title'], ['course-learner', `${t}/learners/${i.learner}`, 'Instructor', 'Synthetic learner with a realistic full name'],
        ['course-lesson', `${t}/lessons/${i.lesson}`, 'Instructor', 'Lesson title'], ['course-quiz', `${t}/quizzes/${i.quiz}`, 'Instructor', 'Quiz title'], ['course-assignment', `${t}/assignments/${i.assignment}`, 'Instructor', 'Assignment title'],
        ['admin-overview', '/admin', 'Administrator', '81.25%'], ['admin-users', '/admin/users', 'Administrator', 'Synthetic learner with a realistic full name'],
        ['admin-courses', '/admin/courses', 'Administrator', 'Introduction to Programming'], ['admin-reports', '/admin/reports', 'Administrator', 'The shared discussion text'], ['admin-audit', '/admin/audit', 'Administrator', 'Course hidden'],
    ];
    assertExploratoryScenarios(routes, scenarios);
    scenarios.push(['course-detail-learner', c, 'Learner', 'Getting Started'], ['course-lesson-create', t, 'Instructor', 'Getting Started', { createLesson: true }], ['course-quiz-new', `${t}/quizzes/new`, 'Instructor', 'Quiz title'], ['course-assignment-new', `${t}/assignments/new`, 'Instructor', 'Assignment title'],
        ['mapping-adversarial', `${t}/skills`, 'Instructor', 'Kỹ năng Unicode', { longMapping: true }],
        ['wrong-role', '/admin', 'Learner', "You don't have access to this page"], ['not-found', '/unavailable-exploratory-route', null, 'Page not found']);
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); } catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version(); const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    try {
        for (const width of [1440, 390]) for (const scheme of ['light', 'dark']) for (const [id, route, role, expected, options = {}] of scenarios) {
            const name = `${id} ${width}px ${scheme}`; if (!exploratoryCaseMatches(name)) continue;
            const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 960 }, colorScheme: scheme, reducedMotion: 'reduce', hasTouch: width === 390, ...(engine !== 'firefox' ? { isMobile: width === 390 } : {}) });
            const api = createExploratoryApi(role, options), page = await context.newPage(), consoleErrors = [], requestsFailed = [], pageErrors = [];
            page.setDefaultTimeout(8000); page.on('pageerror', error => { pageErrors.push(String(error)); result.pageErrors.push({ name, error: String(error) }); }); page.on('console', entry => { if (entry.type() === 'error') consoleErrors.push({ text: entry.text(), url: entry.location().url }); }); page.on('requestfailed', request => requestsFailed.push({ url: request.url(), error: request.failure()?.errorText }));
            await context.addInitScript(value => localStorage.setItem('codemastery.theme', value), scheme);
            await context.route(url => url.pathname.startsWith('/api/'), api.handle);
            const stem = `exploratory-${name.replace(/[^a-z0-9]+/gi, '-')}`;
            const measurement = { name, id, route, role, scheme, width, controlledRest: true, requests: api.requests, unhandled: api.unexpected, consoleErrors, requestsFailed, pageErrors };
            try {
                await page.goto(new URL(route, baseUrl).href); await page.locator('main h1').first().waitFor();
                await page.locator('main').getByText(expected, { exact: false }).first().waitFor();
                if (id === 'public:/') {
                    await page.getByRole('heading', { name: 'Mastery Map', exact: true }).waitFor();
                    if (width < 600) { assert.equal(await page.getByRole('list', { name: 'Example skills (illustration, not learner data)', exact: true }).getByRole('listitem').count(), 6); }
                    else await page.waitForFunction(() => document.querySelector('main [aria-label="Example skill map (illustration, not learner data)"]')?.getAttribute('data-ready') === 'true' && document.querySelectorAll('main .react-flow__node').length === 6 && [...document.querySelectorAll('main .react-flow__node')].every(n => getComputedStyle(n).visibility === 'visible' && Number(getComputedStyle(n).opacity) === 1));
                }
                if (id === 'public:/reset-password') {
                    await page.locator('input[name="password"]').fill('Synthetic-password-340!');
                    await page.locator('input[name="confirmPassword"]').fill('Synthetic-password-340!');
                    await page.getByRole('button', { name: 'Reset password', exact: true }).click();
                    await page.getByText('Password reset. Sign in with your new password.', { exact: true }).waitFor();
                    assert.equal(api.requests.filter(request => request.method === 'POST' && request.path === '/api/auth/password-resets').length, 1);
                }
                if (id === 'learner-lesson') await page.getByText('Why does the value change after this condition?', { exact: true }).waitFor();
                // Independent reads may commit after the page title or first data row. Capture their settled state.
                await page.waitForFunction(() => ![...document.querySelectorAll('main .MuiSkeleton-root, main [aria-busy="true"]')].some(n => n.getBoundingClientRect().width > 0)
                    && ![...document.querySelectorAll('main [role="status"]')].some(n => n.getBoundingClientRect().width > 0 && /^(?:Loading|Restoring|Refreshing)\b/.test(n.textContent.trim())));
                if (await page.locator('main .react-flow').count()) await page.waitForFunction(() => [...document.querySelectorAll('main [data-ready]')].every(n => n.getAttribute('data-ready') === 'true')
                    && [...document.querySelectorAll('main .react-flow__node')].every(n => getComputedStyle(n).visibility === 'visible' && Number(getComputedStyle(n).opacity) === 1));
                if (id === 'admin-audit') {
                    const timestamp = page.locator('time').first();
                    assert.equal(await timestamp.textContent(), '2026-12-03T08:00:00.123456Z');
                    assert.equal(await timestamp.getAttribute('datetime'), '2026-12-03T08:00:00.123456Z');
                    measurement.auditTime = await timestamp.evaluate(el => [...el.children].map(part => ({ text: part.textContent,
                        whiteSpace: getComputedStyle(part).whiteSpace, clientWidth: part.clientWidth, scrollWidth: part.scrollWidth })));
                    assert.deepEqual(measurement.auditTime.map(part => part.text), ['2026-12-03', 'T08:00:00.123456Z']);
                    assert(measurement.auditTime.every(part => part.whiteSpace === 'nowrap' && part.scrollWidth <= part.clientWidth + 1), 'date and exact time are readable logical units');
                    await page.getByText('Showing 1 of 1 entry', { exact: true }).waitFor();
                    assert(!(await page.locator('main').innerText()).includes('1 entries'));
                }
                if (id === 'grade-submission') {
                    const save = page.getByRole('button', { name: 'Save grade', exact: true });
                    await page.evaluate(() => scrollTo(0, 0));
                    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                    measurement.gradeBar = await save.evaluate(button => { const r = button.getBoundingClientRect();
                        return { top: r.top, bottom: r.bottom, viewport: innerHeight, hit: button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)),
                            nativeForm: button.form === document.querySelector('main form'), count: document.querySelectorAll('main button[type="submit"]').length }; });
                    assert(measurement.gradeBar.top >= 0 && measurement.gradeBar.bottom <= measurement.gradeBar.viewport && measurement.gradeBar.hit, 'single grade action is usable on the first viewport');
                    assert(measurement.gradeBar.nativeForm && measurement.gradeBar.count === 1, 'one native submit owns the grading form');
                    const feedback = page.getByRole('textbox', { name: 'Feedback', exact: true });
                    await page.getByRole('textbox', { name: 'Grade (0–100)', exact: true }).fill('85.25');
                    await feedback.fill('Review the boundary and explain the next step.\n'.repeat(35));
                    await feedback.focus(); await page.keyboard.press('Control+End'); await page.keyboard.type('Final feedback.');
                    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                    measurement.gradeCaret = await page.evaluate(() => {
                        const field = document.querySelector('main textarea'), css = getComputedStyle(field), mirror = document.createElement('div'), marker = document.createElement('span');
                        Object.assign(mirror.style, { position: 'fixed', top: '0', left: '0', visibility: 'hidden', boxSizing: 'border-box', width: `${field.clientWidth}px`, whiteSpace: 'pre-wrap', overflowWrap: 'break-word' });
                        for (const property of ['font', 'letterSpacing', 'wordSpacing', 'textIndent', 'textAlign', 'textTransform', 'direction', 'tabSize', 'wordBreak', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']) mirror.style[property] = css[property];
                        mirror.textContent = field.value.slice(0, field.selectionEnd); marker.textContent = '.'; mirror.append(marker); document.body.append(mirror);
                        const line = marker.getClientRects()[0], top = field.getBoundingClientRect().top + field.clientTop + line.top - mirror.getBoundingClientRect().top - field.scrollTop;
                        mirror.remove(); const bar = document.querySelector('[role="region"][aria-label="Save grade"]').getBoundingClientRect(), header = document.querySelector('header').getBoundingClientRect();
                        return { top, bottom: top + Math.max(line.height, Number.parseFloat(css.lineHeight) || 0), barTop: bar.top, headerBottom: header.bottom };
                    });
                    assert(measurement.gradeCaret.top >= measurement.gradeCaret.headerBottom + 6 && measurement.gradeCaret.bottom <= measurement.gradeCaret.barTop - 6, `editing caret stays above the save bar: ${JSON.stringify(measurement.gradeCaret)}`);
                    await save.click(); const confirmation = page.getByRole('dialog', { name: 'Save grade?', exact: true }); await confirmation.waitFor();
                    assert(!api.requests.some(req => req.method === 'POST' && req.path.includes('/submissions/')), 'opening confirmation never grades');
                    await confirmation.getByRole('button', { name: 'Keep editing', exact: true }).click();
                    assert((await feedback.inputValue()).includes('Final feedback.'));
                    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
                    const atEnd = await save.boundingBox(); assert(atEnd.y >= 0 && atEnd.y + atEnd.height <= (width === 390 ? 844 : 960), 'grade action remains visible at the end');
                }
                if (id === 'course-detail-learner') await page.getByRole('button', { name: 'Course actions', exact: true }).waitFor();
                if (options.createLesson) { await page.getByRole('button', { name: 'Add lesson', exact: true }).first().click(); await page.getByRole('dialog', { name: 'Add lesson', exact: true }).waitFor(); await page.getByRole('textbox', { name: 'Lesson title', exact: true }).fill('New lesson draft with Unicode Δ'); }
                if (options.longMapping) {
                    await page.getByRole('button', { name: 'Lesson mapping', exact: true }).click();
                    await page.getByText(api.lesson.title, { exact: true }).waitFor();
                    const add = page.getByRole('button', { name: 'Add skill', exact: true });
                    measurement.mappingContent = await page.getByText(api.lesson.title, { exact: true }).evaluate(n => { const row = n.closest('li').getBoundingClientRect(), r = n.getBoundingClientRect(); return { titleRight: r.right, rowRight: row.right, titleWidth: r.width, scrollWidth: n.scrollWidth, clientWidth: n.clientWidth }; });
                    measurement.mappingTrigger = await add.evaluate(n => ({ label: n.getAttribute('aria-label'), expanded: n.getAttribute('aria-expanded'), hasPopup: n.getAttribute('aria-haspopup'), controls: n.getAttribute('aria-controls'), description: (n.getAttribute('aria-describedby') || '').split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ') }));
                    await page.screenshot({ path: path.join(dir, `${stem}-mapping.png`), fullPage: true });
                    await add.click(); await page.getByRole('menu').waitFor();
                    measurement.mappingTrigger.expanded = await page.locator('[data-mapping-add]').getAttribute('aria-expanded');
                    measurement.mappingTrigger.controls = await page.locator('[data-mapping-add]').getAttribute('aria-controls');
                    measurement.mappingMenu = await page.getByRole('menu').evaluate(n => ({ id: n.id, label: n.getAttribute('aria-label'), labelledBy: n.getAttribute('aria-labelledby'), labelExists: !!document.getElementById(n.getAttribute('aria-labelledby') || ''), scrollWidth: n.scrollWidth, clientWidth: n.clientWidth }));
                }
                await page.evaluate(() => document.fonts.ready); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                measurement.geometry = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, scheme: document.documentElement.dataset.colorScheme, headings: [...document.querySelectorAll('main h1,main h2,main h3')].map(n => n.textContent), alerts: [...document.querySelectorAll('[role="alert"]')].map(n => n.textContent), pending: [...document.querySelectorAll('[aria-busy="true"]')].map(n => n.getAttribute('aria-label')) }));
                measurement.geometry.header = await headerInteractionGeometry(page);
                measurement.content = (await page.locator('main').innerText()).slice(0, 12000);
                assert(!/could not be verified|Something went wrong/.test(measurement.content), 'populated response passed runtime admission');
                assert.equal(api.unexpected.length, 0, `Unhandled API ${JSON.stringify(api.unexpected)}`);
                await page.screenshot({ path: path.join(dir, `${stem}.png`), fullPage: true, animations: 'disabled' });
                await page.screenshot({ path: path.join(dir, `${stem}-viewport.png`), animations: 'disabled' });
                fs.writeFileSync(path.join(dir, `${stem}.aria.yml`), await page.locator('body').ariaSnapshot());
                measurement.screenshot = `${stem}.png`; measurement.viewportScreenshot = `${stem}-viewport.png`;
                measurement.expectedConsoleErrors = consoleErrors.filter(entry => !role && /401/.test(entry.text) && /\/api\/auth\/refresh(?:$|\?)/.test(entry.url));
                measurement.unexpectedConsoleErrors = consoleErrors.filter(entry => !measurement.expectedConsoleErrors.includes(entry));
                assert.equal(pageErrors.length, 0, JSON.stringify(pageErrors));
                assert.equal(measurement.unexpectedConsoleErrors.length, 0, JSON.stringify(measurement.unexpectedConsoleErrors));
                if (options.longMapping) { assert(measurement.mappingContent.scrollWidth <= measurement.mappingContent.clientWidth + 1 && measurement.mappingContent.titleRight <= measurement.mappingContent.rowRight + 1, 'Long lesson title wraps inside its mapping row'); assert(measurement.mappingMenu.scrollWidth <= measurement.mappingMenu.clientWidth + 1, 'Available skill labels wrap inside their menu'); assert.equal(measurement.mappingTrigger.hasPopup, 'menu'); assert.equal(measurement.mappingTrigger.expanded, 'true'); assert.equal(measurement.mappingTrigger.controls, measurement.mappingMenu.id, 'the trigger controls the displayed menu'); assert(measurement.mappingMenu.labelExists, 'menu aria-labelledby resolves to its trigger'); assert(measurement.mappingTrigger.description.includes(api.lesson.title), 'Mapping trigger describes its exact lesson'); await page.keyboard.press('Escape'); await page.waitForFunction(() => document.activeElement?.hasAttribute('data-mapping-add')); measurement.mappingFocusReturned = true; }
                assert.equal(measurement.geometry.header.overlaps.length + measurement.geometry.header.unreachable.length, 0, JSON.stringify(measurement.geometry.header));
                assert(measurement.geometry.scrollWidth <= width + 1, `Page overflow ${measurement.geometry.scrollWidth} > ${width}`);
                result.passed.push(name); console.log(`PASS [${engine}] ${name}`);
            } catch (error) { measurement.error = String(error.stack || error); result.failed.push({ name, error: String(error.message || error).slice(0, 1600) }); console.log(`FAIL [${engine}] ${name}: ${String(error.message || error).split('\n')[0]}`); await page.screenshot({ path: path.join(dir, `FAILED-${stem}.png`), fullPage: true }).catch(() => {}); }
            finally { result.measurements.push(measurement); await context.close(); fs.writeFileSync(path.join(dir, 'exploratory-ledger.json'), JSON.stringify(result, null, 2)); }
        }
        for (const width of [390, 1280]) for (const scheme of ['light', 'dark']) for (const kind of ['clipboard recovery', 'dirty question departure']) {
            const name = `interaction ${kind} ${width}px ${scheme}`;
            if (!exploratoryCaseMatches(name)) continue;
            const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' });
            const api = createExploratoryApi(kind === 'clipboard recovery' ? 'Learner' : 'Instructor', { emptySkills: kind === 'dirty question departure' });
            const page = await context.newPage(); page.setDefaultTimeout(8000);
            page.on('pageerror', error => result.pageErrors.push({ name, error: String(error) }));
            await context.addInitScript(value => localStorage.setItem('codemastery.theme', value), scheme);
            await context.route(url => url.pathname.startsWith('/api/'), api.handle);
            const stem = `exploratory-${name.replace(/[^a-z0-9]+/gi, '-')}`;
            try {
                if (kind === 'clipboard recovery') {
                    await context.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('Permission denied')) } }));
                    await page.goto(new URL(`${c}/lessons/${i.lesson}`, baseUrl).href);
                    const copy = page.getByRole('button', { name: 'Copy code', exact: true }).first(); await copy.click();
                    await page.getByRole('status').filter({ hasText: "Couldn't copy the code. Select it and copy it manually, or try again." }).waitFor();
                    await page.screenshot({ path: path.join(dir, `${stem}-refused.png`), fullPage: true });
                    const sample = page.locator('figure pre').first(), select = page.getByRole('button', { name: 'Select code', exact: true });
                    await select.focus(); await page.keyboard.press('Enter');
                    assert(await sample.evaluate(node => document.activeElement === node), 'manual recovery focuses the selectable code');
                    assert.equal(await page.evaluate(() => getSelection()?.toString()), await sample.textContent(), 'native Copy receives only this sample');
                    await page.screenshot({ path: path.join(dir, `${stem}-selected.png`), fullPage: true });
                    await page.evaluate(() => { window.exploratoryCopyCalls = 0; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => { window.exploratoryCopyCalls++; return new Promise(resolve => { window.completeExploratoryCopy = resolve; }); } } }); });
                    await copy.click(); await copy.click(); assert.equal(await page.evaluate(() => window.exploratoryCopyCalls), 1, 'repeated activation does not start another pending copy');
                    await page.getByRole('button', { name: 'Reply', exact: true }).first().focus();
                    await page.evaluate(() => window.completeExploratoryCopy());
                    await page.getByRole('status').filter({ hasText: 'Code copied to clipboard.' }).waitFor();
                    assert.equal(await page.getByRole('button', { name: 'Code copied', exact: true }).count(), 0, 'late clipboard success after blur does not restore the temporary copied indicator');
                } else {
                    await page.goto(new URL(`${t}/assessments`, baseUrl).href);
                    await page.getByRole('button', { name: 'New question', exact: true }).click();
                    const questionInput = page.getByRole('textbox', { name: 'Question', exact: true });
                    await questionInput.fill('Keep this carefully authored draft');
                    const unload = await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; });
                    assert(unload, 'dirty question registers reload/close protection');
                    const warning = page.getByRole('alert').filter({ hasText: 'Add a skill' });
                    const warningWidth = await warning.locator('.MuiAlert-message').evaluate(n => n.getBoundingClientRect().width);
                    assert(warningWidth >= 150, `empty-skill guidance keeps readable width: ${warningWidth}`);
                    await page.screenshot({ path: path.join(dir, `${stem}-draft.png`), fullPage: true });
                    await page.getByRole('link', { name: 'Go to Skills', exact: true }).click();
                    const confirmation = page.getByRole('dialog', { name: 'Discard your changes?', exact: true }); await confirmation.waitFor();
                    await confirmation.getByRole('button', { name: 'Keep editing', exact: true }).click();
                    assert.equal(await questionInput.inputValue(), 'Keep this carefully authored draft', 'cancelling departure preserves the draft');
                    await page.getByRole('link', { name: 'Go to Skills', exact: true }).click();
                    await confirmation.getByRole('button', { name: 'Discard', exact: true }).click(); await page.waitForURL('**/skills');
                    await page.getByText('No skills yet', { exact: true }).waitFor();
                }
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                await page.screenshot({ path: path.join(dir, `${stem}.png`), fullPage: true });
                assert.equal(api.unexpected.length, 0, JSON.stringify(api.unexpected));
                result.passed.push(name); result.measurements.push({ name, requests: api.requests, unhandled: api.unexpected }); console.log(`PASS [${engine}] ${name}`);
            } catch (error) { result.failed.push({ name, error: String(error.stack || error).slice(0, 1600) }); console.log(`FAIL [${engine}] ${name}: ${String(error.message || error).split('\n')[0]}`); await page.screenshot({ path: path.join(dir, `FAILED-${stem}.png`), fullPage: true }).catch(() => {}); }
            finally { await context.close(); fs.writeFileSync(path.join(dir, 'exploratory-ledger.json'), JSON.stringify(result, null, 2)); }
        }
    } finally { await browser.close(); }
    return result;
}

/** A missing request must fail the scenario and reach browser/resource cleanup. */
async function waitForAcknowledgement(acknowledged, ms = 7000) {
    let timer;
    try {
        await Promise.race([acknowledged, new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Pagination request was not acknowledged')), ms);
        })]);
    } finally { clearTimeout(timer); }
}

/** PR340 completion: actual production composition, controlled owner APIs; backend evidence is separate. */
async function runCompletionEngine(playwright, engine, baseUrl) {
    if (flag('case')) throw new Error('--completion requires the complete matrix; --case is unsupported.');
    const assert = require('node:assert/strict');
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); }
    catch (error) { return { engine, passed: [], failed: [], measurements: [], pageErrors: [], launchError: String(error) }; }
    const dir = path.join(out, engine, 'completion'); fs.mkdirSync(dir, { recursive: true });
    const results = [], failures = [], allPageErrors = [];
    try {
        for (const scheme of ['light', 'dark']) for (const width of [1440, 390]) for (const role of ['Learner', 'Instructor']) {
            const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' });
            await context.addInitScript(scheme => localStorage.setItem('codemastery.theme', scheme), scheme);
            await context.addInitScript(() => {
                // Harness-only: distinguish a delivered response from decoded/cache-settled reads.
                const state = window.__completionReplies = { reads: [], releaseDecode: null };
                const fetch = window.fetch.bind(window);
                window.fetch = async (...args) => {
                    const input = args[0], url = new URL(input instanceof Request ? input.url : input, location.href);
                    if (url.pathname !== '/api/me/up-next/replies') return fetch(...args);
                    const signal = args[1]?.signal ?? (input instanceof Request ? input.signal : undefined);
                    const read = { page: Number(url.searchParams.get('page')), phase: 'fetch', cancelled: signal?.aborted ?? false };
                    const abort = () => { read.cancelled = true; };
                    signal?.addEventListener('abort', abort, { once: true });
                    state.reads.push(read);
                    let response;
                    try { response = await fetch(...args); }
                    catch (error) { signal?.removeEventListener('abort', abort); read.phase = 'failed'; throw error; }
                    const json = response.json.bind(response);
                    response.json = async () => {
                        try {
                            const value = await json();
                            if (read.page === 1 && state.reads.filter(item => item.page === 1).length === 1) {
                                await new Promise(resolve => { state.releaseDecode = resolve; read.phase = 'decode-held'; });
                            }
                            return value;
                        } finally {
                            // A task runs after the JSON consumer's entire promise/microtask chain,
                            // including synchronous DTO decoding, cache.set and task cleanup. No timed delay.
                            const channel = new MessageChannel();
                            channel.port1.onmessage = () => {
                                signal?.removeEventListener('abort', abort);
                                read.phase = 'settled'; channel.port1.close(); channel.port2.close();
                            };
                            channel.port2.postMessage(null);
                        }
                    };
                    return response;
                };
            });
            const api = createExploratoryApi(role, { recommendedPractice: true }), page = await context.newPage();
            api.base.state.notifications = [];
            const requests = [], errors = []; page.on('pageerror', error => errors.push(error.message));
            const { course, lesson, assignment, quiz, attempt } = api.ids;
            const rows = [
                { type: 'DEADLINE', destination: { kind: 'ASSIGNMENT', courseId: course, resourceId: assignment }, message: 'Deadline reminder: review the assignment instructions before submitting.' },
                { type: 'RESULT', destination: { kind: 'QUIZ_RESULT', courseId: course, resourceId: attempt, quizId: quiz }, message: 'Your quiz result is available. This historical notice does not start another attempt.' },
                { type: 'REPLY', destination: { kind: 'DISCUSSION', courseId: course, resourceId: lesson }, message: 'A new reply answers your question. Long learner text '.repeat(3) },
                { type: 'CONTENT', destination: { kind: 'QUIZ', courseId: course, resourceId: quiz }, message: 'New quiz published.' },
                { type: 'CONTENT', destination: { kind: 'ASSIGNMENT', courseId: course, resourceId: assignment }, message: 'New assignment published.' },
                { type: 'REPLY', destination: { kind: 'DISCUSSION', courseId: course, resourceId: lesson }, message: 'Second page reply.' },
            ].map((row, index) => ({ id: `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, ...row, createdAt: '2026-12-03T08:00:00.123456Z', read: false }));
            const resourceRow = { id: assignment, courseId: course, courseTitle: api.course.title, resourceId: assignment, quizId: null, kind: 'DEADLINE', title: 'Existing deadline', occurredAt: '2027-01-15T11:00:00Z', scorePercentage: null, body: null };
            const resourceRows = {
                deadlines: [resourceRow],
                results: [{ ...resourceRow, id: attempt, resourceId: attempt, quizId: quiz, kind: 'QUIZ_RESULT', title: 'Existing result', scorePercentage: 80 }],
                replies: Array.from({ length: 6 }, (_, n) => ({ ...resourceRow, id: `30000000-0000-4000-8000-${String(n+1).padStart(12,'0')}`, resourceId: lesson, kind: 'REPLY', title: 'Existing discussion', body: `Reply number ${n+1}` })),
            };
            let holdPage, releasePage, holdPrevious, releasePrevious, failActivity = false, failReplyPage = false;
            await context.route('**/api/**', async route => {
                const request = route.request(), url = new URL(request.url()), p = url.pathname;
                requests.push({ method: request.method(), path: p, query: Object.fromEntries(url.searchParams) });
                if (/^\/api\/me\/up-next\/(deadlines|results|replies)$/.test(p)) {
                    assert.equal(request.method(),'GET');
                    const group=p.split('/').at(-1), pageIndex = Number(url.searchParams.get('page') ?? 0), size = Number(url.searchParams.get('size') ?? 3);
                    if (holdPage && group==='replies' && pageIndex===1) { holdPage(); await new Promise(resolve=>{releasePage=resolve;}); }
                    if (holdPrevious && group==='replies' && pageIndex===0) { holdPrevious(); await new Promise(resolve=>{releasePrevious=resolve;}); }
                    if (failReplyPage && group==='replies' && pageIndex===1) return route.fulfill(problem(500,'Synthetic reply page failure',p));
                    if (failActivity && group==='results') return route.fulfill(problem(500,'Synthetic result failure',p));
                    const data=resourceRows[group];
                    await route.fulfill(ok({content:data.slice(pageIndex*size,(pageIndex+1)*size),page:pageIndex,size,totalElements:data.length,totalPages:Math.ceil(data.length/size)}));
                    return;
                }
                if (p === '/api/me/notifications/activity') {
                    assert.equal(request.method(), 'GET');
                    if (holdPage && url.searchParams.get('page') === '1') { holdPage(); await new Promise(resolve => { releasePage = resolve; }); }
                    if (failActivity) return route.fulfill(problem(500, 'Synthetic activity failure', p));
                    const pageIndex = Number(url.searchParams.get('page') ?? 0), size = Number(url.searchParams.get('size') ?? 5);
                    const content = role === 'Learner' ? rows : [{ ...rows[0], type: 'GRADING', destination: { kind: 'GRADING', courseId: course, resourceId: assignment }, message: 'A submission was received.' }];
                    return route.fulfill(ok({ content: content.slice(pageIndex * size, (pageIndex + 1) * size), page: pageIndex, size, totalElements: content.length, totalPages: Math.ceil(content.length / size) }));
                }
                if (/^\/api\/me\/teaching\/(grading|questions|readiness)$/.test(p)) {
                    assert.equal(request.method(), 'GET');
                    const readiness = p.endsWith('/readiness');
                    return route.fulfill(ok({ content: [{ courseId: course, courseTitle: api.course.title, ...(readiness ? { problems: ['One published lesson has no skill mapping.'] } : { count: 3 }) }], page: 0, size: 5, totalElements: 1, totalPages: 1 }));
                }
                return api.handle(route);
            });
            const goto = async target => { await page.goto(new URL(target, baseUrl).href); await page.locator('h1').first().waitFor(); };
            const waitForReplyReads = () => page.waitForFunction(() => {
                const reads = window.__completionReplies.reads;
                return reads.length > 0 && reads.every(read => read.cancelled || read.phase === 'settled');
            }, null, { timeout: 7000 });
            const waitForHeldDecode = () => page.waitForFunction(() => window.__completionReplies.reads.some(read => read.phase === 'decode-held'), null, { timeout: 7000 });
            const releaseDecode = () => page.evaluate(() => window.__completionReplies.releaseDecode?.());
            const completeReplyPrefetch = async () => {
                await waitForHeldDecode(); await releaseDecode(); await waitForReplyReads();
            };
            try {
                if (role === 'Learner') {
                    for (const target of ['/home', `/courses/${course}/learn`, `/courses/${course}/lessons/${lesson}`]) {
                        const replyReadStart = requests.filter(row => row.path === '/api/me/up-next/replies').length;
                        await goto(target);
                        const resultsRegion=page.getByRole('region',{name:'Results',exact:true}), repliesRegion=page.getByRole('region',{name:'Replies',exact:true});
                        await resultsRegion.locator('[data-guidance-tone="mint"]').waitFor();
                        await page.getByRole('region',{name:'Deadlines',exact:true}).locator('[data-guidance-tone="butter"]').waitFor();
                        await repliesRegion.locator('[data-guidance-tone="sky"]').first().waitFor();
                        assert.equal(await page.getByRole('region',{name:'Recent activity',exact:true}).count(),0,'Learner resources are inside Up next, not a notification feed');
                        assert.equal(await resultsRegion.getByRole('link',{name:'View result',exact:true}).getAttribute('href'),`/courses/${course}/attempts/${attempt}?quizId=${quiz}`);
                        const colours=await repliesRegion.locator('[data-guidance-tone]').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).backgroundColor));
                        assert.equal(new Set(colours).size,1,'Adjacent replies match main intensity');
                        const finishFirstReplyPage = async () => {
                            for (const n of [2, 3]) {
                                await repliesRegion.getByRole('button', { name: 'Next entry', exact: true }).click();
                                await repliesRegion.getByText(`Reply number ${n}`, { exact: true }).waitFor();
                            }
                            await completeReplyPrefetch();
                        };
                        // A response has arrived, but its JSON promise is deliberately still pending.
                        await waitForHeldDecode();
                        for (const n of [2, 3]) {
                            await repliesRegion.getByRole('button', { name: 'Next entry', exact: true }).click();
                            await repliesRegion.getByText(`Reply number ${n}`, { exact: true }).waitFor();
                        }
                        const pendingNext = repliesRegion.getByRole('button', { name: 'Next entry', exact: true });
                        const prefetchReads = requests.filter(row => row.path === '/api/me/up-next/replies').slice(replyReadStart);
                        assert.deepEqual(prefetchReads.map(row => row.query.page), ['0', '1']);
                        await pendingNext.focus(); await pendingNext.click();
                        await repliesRegion.locator('[aria-busy="true"]').waitFor();
                        assert.equal(await pendingNext.getAttribute('aria-disabled'), 'true');
                        assert(await pendingNext.evaluate(node => document.activeElement === node));
                        await releaseDecode(); await waitForReplyReads();
                        await repliesRegion.getByText('Reply number 4', { exact: true }).waitFor();
                        assert.equal(requests.filter(row => row.path === '/api/me/up-next/replies').length - replyReadStart, prefetchReads.length, 'boundary reuses the pending prefetch without another read');
                        // A fresh document now exercises a completed speculative prefetch, not reuse.
                        await goto(target);
                        await finishFirstReplyPage();
                        const next=repliesRegion.getByRole('navigation',{name:'Replies entries'}).getByRole('button',{name:'Next entry',exact:true});
                        let requested;const started=new Promise(resolve=>{requested=resolve;});holdPage=requested;
                        await next.focus();await next.click();await waitForAcknowledgement(started);
                        await repliesRegion.getByText('Reply number 4',{exact:true}).waitFor();
                        assert(await next.evaluate(node=>document.activeElement===node));assert.equal(await next.getAttribute('aria-disabled'),'false');
                        const readsBeforeLocal = requests.filter(row=>row.path==='/api/me/up-next/replies').length;
                        await next.click(); await repliesRegion.getByText('Reply number 5',{exact:true}).waitFor();
                        await repliesRegion.getByRole('button',{name:'Previous entry',exact:true}).click();
                        await repliesRegion.getByText('Reply number 4',{exact:true}).waitFor();
                        assert.equal(requests.filter(row=>row.path==='/api/me/up-next/replies').length,readsBeforeLocal,'cached refresh permits local navigation without another read');
                        await next.focus();
                        releasePage();holdPage=undefined;
                        await waitForReplyReads();
                        await repliesRegion.getByText('Reply number 4',{exact:true}).waitFor();
                        assert(await next.evaluate(node=>document.activeElement===node));
                        let previousRequested;
                        const previousStarted = new Promise(resolve => { previousRequested = resolve; });
                        holdPrevious = previousRequested;
                        await repliesRegion.getByRole('button',{name:'Previous entry',exact:true}).click();await repliesRegion.getByText('Reply number 3',{exact:true}).waitFor();
                        await waitForAcknowledgement(previousStarted); holdPrevious = null;
                        const previousRead = await page.evaluate(() => window.__completionReplies.reads.findLastIndex(read => read.page === 0));
                        assert(await page.evaluate(index => {
                            const read = window.__completionReplies.reads[index];
                            return read.phase === 'fetch' && !read.cancelled;
                        }, previousRead), 'Previous revalidation is still awaiting response headers');
                        failReplyPage=true;await next.focus();await next.click();
                        await repliesRegion.getByRole('alert').waitFor();
                        assert(await next.evaluate(node=>document.activeElement===node),'Pager focus survives page failure');
                        assert.equal(await next.getAttribute('aria-disabled'),'true');
                        assert(await page.evaluate(index => window.__completionReplies.reads[index].cancelled, previousRead), 'Next cancels the held Previous revalidation before retry settlement');
                        releasePrevious(); releasePrevious = null;
                        failReplyPage=false;
                        const retry = repliesRegion.getByRole('button',{name:'Try again',exact:true});
                        await retry.focus(); await retry.press('Enter');
                        await waitForReplyReads();
                        await repliesRegion.getByRole('alert').waitFor({ state: 'detached' });
                        await repliesRegion.getByText('Reply number 4',{exact:true}).waitFor();
                        assert(await repliesRegion.getByRole('heading',{name:'Replies',exact:true}).evaluate(node=>document.activeElement===node),'retry keeps keyboard focus in the group after its control disappears');
                        await repliesRegion.getByRole('button',{name:'Previous entry',exact:true}).click();await repliesRegion.getByText('Reply number 3',{exact:true}).waitFor();
                        if(target!=='/home') assert(requests.filter(row=>row.path==='/api/me/up-next/results').at(-1).query.courseId===course);
                        const last=repliesRegion.getByRole('link',{name:'Open discussion',exact:true}).last();await last.scrollIntoViewIfNeeded();
                        await page.waitForFunction(()=>{const nodes=document.querySelectorAll('section[aria-label="Replies"] [data-guidance-action]'),node=nodes[nodes.length-1];if(!node)return false;const r=node.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!hit&&(hit===node||node.contains(hit));});
                        await page.evaluate(()=>scrollTo(0,0));await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
                        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); assert(!overflow, 'No viewport overflow');
                        await page.screenshot({ path: path.join(dir, `${scheme}-${width}-${target === '/home' ? 'home' : target.endsWith('/learn') ? 'course' : 'lesson'}.png`), fullPage: true });
                        const originalReplies = resourceRows.replies;
                        resourceRows.replies = originalReplies.slice(0, width === 390 ? 0 : 1);
                        await next.focus(); await next.click();
                        await repliesRegion.getByRole('navigation').waitFor({ state: 'detached' });
                        assert(await repliesRegion.getByRole('heading', { name: 'Replies', exact: true }).evaluate(node => document.activeElement === node), 'a disappearing pager returns its focus to the group heading');
                        resourceRows.replies = originalReplies;
                        await goto(target);
                        await finishFirstReplyPage();
                        const nextAgain = repliesRegion.getByRole('button', { name: 'Next entry', exact: true });
                        let acknowledge;
                        const observed = new Promise(resolve => { acknowledge = resolve; });
                        holdPage = acknowledge;
                        try {
                            await nextAgain.focus(); await nextAgain.click(); await waitForAcknowledgement(observed);
                            await resultsRegion.getByText('Existing result', { exact: true }).click();
                            resourceRows.replies = originalReplies.slice(0, 1);
                            releasePage?.(); holdPage = null;
                            await repliesRegion.getByRole('navigation').waitFor({ state: 'detached' });
                            assert(!await repliesRegion.getByRole('heading', { name: 'Replies', exact: true }).evaluate(node => document.activeElement === node),
                                'pointer intent on unrelated non-focusable content cancels focus recovery');
                        } finally {
                            releasePage?.(); holdPage = null; resourceRows.replies = originalReplies;
                        }
                        for (const intent of ['explicit blur', 'Tab']) {
                            await goto(target);
                            await finishFirstReplyPage();
                            const pendingNext = repliesRegion.getByRole('button', { name: 'Next entry', exact: true });
                            let acknowledgeIntent, departedFocus;
                            const observedIntent = new Promise(resolve => { acknowledgeIntent = resolve; });
                            holdPage = acknowledgeIntent;
                            try {
                                await pendingNext.focus(); await pendingNext.click(); await waitForAcknowledgement(observedIntent);
                                assert(await pendingNext.evaluate(node => node.isConnected && document.activeElement === node), 'the pending pager still owns focus before departure');
                                if (intent === 'explicit blur') await pendingNext.evaluate(node => node.blur());
                                else await pendingNext.press('Tab');
                                departedFocus = await page.evaluateHandle(() => document.activeElement);
                                const documentFocused = await page.evaluate(() => document.hasFocus());
                                if (intent === 'explicit blur') assert(await departedFocus.evaluate(node => node === document.body), 'explicit blur leaves focus at the document body');
                                if (intent === 'Tab' && engine === 'chromium' && target === '/home' && width === 1440) {
                                    assert(!documentFocused && await departedFocus.evaluate(node => node === document.body), 'desktop Home exercises Tab out of the document, not merely another control');
                                }
                                resourceRows.replies = originalReplies.slice(0, 1);
                                releasePage?.(); holdPage = null;
                                await repliesRegion.getByRole('navigation').waitFor({ state: 'detached' });
                                assert(await departedFocus.evaluate(node => document.activeElement === node), `${intent} relinquishes recovery without moving the departed focus`);
                                if (!documentFocused) assert(!await page.evaluate(() => document.hasFocus()), 'committed removal never pulls focus back into the document');
                            } finally {
                                await departedFocus?.dispose();
                                releasePage?.(); holdPage = null; resourceRows.replies = originalReplies;
                            }
                        }
                        results.push({ scheme, width, role, target, passed: true });
                    }
                    failActivity = true; await goto('/home');
                    await page.getByRole('alert').filter({ hasText: "Couldn't load results." }).waitFor();
                    await page.getByRole('heading', { name: 'Your courses', exact: true }).waitFor();
                    failActivity = false; await page.getByRole('alert').filter({ hasText: "Couldn't load results." }).getByRole('button', { name: 'Try again' }).click();
                    await page.getByRole('region', { name: 'Results', exact: true }).locator('[data-guidance-tone="mint"]').waitFor();
                } else {
                    await goto('/teach');
                    await page.getByRole('region', { name: 'Ungraded submissions', exact: true }).getByText('3 waiting', { exact: true }).waitFor();
                    await page.getByRole('region', { name: 'Unanswered questions', exact: true }).getByText('3 awaiting your reply', { exact: true }).waitFor();
                    await page.getByRole('region', { name: 'Adaptive readiness', exact: true }).getByText('One published lesson has no skill mapping.', { exact: true }).waitFor();
                    await page.getByRole('region', { name: 'Task updates', exact: true }).getByRole('link', { name: 'Open grading', exact: true }).waitFor();
                    assert(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1));
                    await page.screenshot({ path: path.join(dir, `${scheme}-${width}-teaching.png`), fullPage: true });
                    results.push({ scheme, width, role, target: '/teach', passed: true });
                }
                assert(!requests.some(row => row.method !== 'GET' && row.path !== '/api/auth/refresh' && !(row.method === 'PUT' && row.path === `/api/courses/${course}/resume`)), 'Opening surfaces never writes read state or domain data');
                assert.deepEqual(api.unexpected, []); assert.deepEqual(errors, []);
            } catch (error) {
                failures.push({ name: `${role} ${scheme} ${width}`, error: error.stack || String(error) });
            } finally {
                allPageErrors.push(...errors.map(error => `${role} ${scheme} ${width}: ${error}`));
                await releaseDecode().catch(() => {});
                releasePage?.(); releasePrevious?.(); await context.close();
            }
        }
    } finally { await browser.close(); }
    // Report every collected failure; main's existing failed/pageErrors gates remain authoritative.
    return { engine, passed: results.map(row => `${row.role} ${row.target} ${row.scheme} ${row.width}`),
        failed: failures, measurements: results, pageErrors: allPageErrors };
}
