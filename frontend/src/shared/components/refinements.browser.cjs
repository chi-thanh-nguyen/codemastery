'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
/** Contract-shaped responses exercise real production consumers. Native Safari and backend remain separate. */
module.exports = async ({ playwright, engine, baseUrl, out, createExploratoryApi, caseFilter }) => {
    const result = { engine, passed: [], failed: [], measurements: [], pageErrors: [], notExercised: ['Native Safari Password AutoFill/generation', 'Real backend', 'Screen readers', 'Physical devices'] };
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); } catch (error) { result.launchError = String(error); return result; }
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    const near = (a, b, label) => assert(Math.abs(a - b) < 1.5, `${label}: ${a} vs ${b}`);
    const run = async (name, width, preference, role, body) => {
        if (caseFilter && !name.includes(caseFilter)) return;
        const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: 'dark', reducedMotion: 'reduce' });
        const api = createExploratoryApi(role, { recommendedPractice: true }), requests = [], external = [];
        await context.addInitScript(value => {
            localStorage.setItem('codemastery.theme', value);
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async code => { window.__copiedCode = code; } } });
        }, preference);
        await context.route('**/api/**', api.handle);
        context.on('request', request => { const u = new URL(request.url()); if (u.pathname.startsWith('/api/')) requests.push(u.pathname + u.search); if (u.origin !== new URL(baseUrl).origin) external.push(request.url()); });
        const page = await context.newPage(); page.setDefaultTimeout(8000);
        page.on('pageerror', error => result.pageErrors.push({ name, error: String(error) }));
        const open = async route => { await page.goto(new URL(route, baseUrl).href); await page.locator('main h1').first().waitFor(); await page.evaluate(() => document.fonts.ready); };
        try {
            const measured = await body({ page, api, requests, open });
            assert.deepEqual(external, [], 'no third-party syntax/image/video requests'); assert.deepEqual(api.unexpected, [], 'all fixture consumers supported');
            result.passed.push(name); result.measurements.push({ name, measured }); console.log(`PASS [${engine}] ${name}`);
        } catch (error) {
            result.failed.push({ name, error: String(error.stack || error).slice(0, 2500) }); console.log(`FAIL [${engine}] ${name}: ${error.message}`);
            await page.screenshot({ path: path.join(dir, `FAILED-${name.replace(/\W+/g, '-')}.png`), fullPage: true }).catch(() => {});
        } finally { await context.close(); }
    };
    const noOverflow = async page => {
        const m = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth,
            clipped: [...document.querySelectorAll('main pre, footer a, input, [data-guidance-surface]')].filter(el => {
                const r = el.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1);
            }).map(el => el.tagName) }));
        assert(m.scroll <= m.width + 1, JSON.stringify(m)); assert.deepEqual(m.clipped, [], 'no clipped controls'); return m;
    };
    try {
        for (const [width, preference] of [[320, 'light'], [390, 'dark'], [768, 'system'], [1024, 'light'], [1199, 'dark'], [1200, 'system'], [1440, 'light'], [1535, 'dark'], [1536, 'system'], [1920, 'light']]) {
            await run(`public password ${width} ${preference}`, width, preference, null, async ({ page, open }) => {
                await open('/'); await page.getByRole('heading', { name: 'Example map', exact: true }).waitFor(); const footer = page.getByRole('contentinfo'); await footer.scrollIntoViewIfNeeded();
                assert.equal(await footer.count(), 1); assert.equal(await footer.getByRole('link').count(), 6);
                await noOverflow(page); await page.screenshot({ path: path.join(dir, `footer-${width}-${preference}.png`), fullPage: true });
                for (const route of [390, 1440].includes(width) ? ['/login', '/register', '/reset-password#token=' + 'A'.repeat(43)] : ['/login']) {
                    await open(route); assert.equal(await page.getByRole('contentinfo').count(), 0);
                    const fields = page.locator('input[autocomplete$="password"]'); assert.equal(await fields.count(), route === '/login' ? 1 : 2);
                    for (const field of await fields.all()) {
                        await field.fill('A valid long password 42'); await field.focus(); const toggle = field.locator('..').getByRole('button');
                        const m = await field.evaluate(el => { const r = el.getBoundingClientRect(), b = el.parentElement.querySelector('button').getBoundingClientRect();
                            return { right: r.right, left: b.left, w: b.width, h: b.height, padding: getComputedStyle(el).paddingRight }; });
                        near(m.left, m.right, 'no excess adornment gap'); assert(m.w >= 44 && m.h >= 44); assert.equal(m.padding, '4px');
                        await toggle.click(); assert.equal(await field.getAttribute('type'), 'text'); assert(await field.evaluate(el => el === document.activeElement));
                        await toggle.focus(); await toggle.press('Enter'); assert.equal(await field.getAttribute('type'), 'password'); assert(await toggle.evaluate(el => el === document.activeElement));
                    }
                    await noOverflow(page);
                }
                return { width, preference };
            });
            await run(`lesson guidance ${width} ${preference}`, width, preference, 'Learner', async ({ page, api, requests, open }) => {
                const { ids } = api, code = 'const message = "' + 'source '.repeat(70) + '";\n// preserved comment\n\tconsole.log(message);';
                api.lesson.contentMarkdown = '# Reading\n\n' + 'A prose paragraph about programming. '.repeat(35) + '\n\n```js\n' + code + '\n```\n\n| Name | Detail |\n| --- | --- |\n| long | ' + 'table-content-'.repeat(100) + ' |\n\n' + 'A final reading paragraph.\n\n'.repeat(40);
                api.lesson.materials.push({ id: '00000000-0000-4000-8011-000000000099', title: 'Video material', publicationStatus: 'published', materialType: 'external_video', externalVideoUrl: 'https://www.youtube-nocookie.com/embed/abc123' });
                await open(`/courses/${ids.course}/lessons/${ids.lesson}`);
                const article = page.locator('main article'), pre = article.locator('pre').first(); await pre.waitFor();
                assert.equal(await pre.locator('code').textContent(), code); assert(await pre.locator('.hljs-keyword').count() > 0);
                assert.equal(await pre.locator('.hljs-keyword').first().evaluate(el => getComputedStyle(el).color), 'rgb(86, 156, 214)');
                assert.equal(await pre.locator('.hljs-comment').first().evaluate(el => getComputedStyle(el).color), 'rgb(106, 153, 85)');
                const m = await article.evaluate(el => {
                    const r = el.getBoundingClientRect(), grid = el.parentElement, g = grid.getBoundingClientRect(), s = getComputedStyle(grid), columns = s.gridTemplateColumns.split(' ').map(Number.parseFloat);
                    const left = columns.length > 1 ? g.left + columns[0] + Number.parseFloat(s.columnGap) : g.left, p = el.querySelector('p').getBoundingClientRect(), b = el.querySelector('[aria-label="Lesson actions"]').getBoundingClientRect();
                    return { width: r.width, track: g.right - left, left: r.left, right: r.right, prose: p.width, barLeft: b.left, barRight: b.right };
                });
                near(m.width, Math.min(1120, m.track), 'reader uses available width'); near(m.barLeft, m.left, 'bar left'); near(m.barRight, m.right, 'bar right');
                if (width === 1440) assert(m.width > 1000 && m.prose < m.width, 'wide rich content, measured prose');
                assert(await pre.evaluate(el => el.scrollWidth > el.clientWidth));
                await pre.scrollIntoViewIfNeeded(); await page.getByRole('button', { name: 'Copy code', exact: true }).first().click(); assert.equal(await page.evaluate(() => window.__copiedCode), code);
                assert.equal(await pre.evaluate(el => getComputedStyle(el.parentElement).backgroundColor), 'rgb(31, 31, 31)');
                const nav = page.getByRole('navigation', { name: 'Recommendations entries' }); await nav.scrollIntoViewIfNeeded();
                const before = requests.length, next = nav.getByRole('button', { name: 'Next entry' }); await next.focus(); await next.press('Enter');
                await page.getByText('Recommended practice', { exact: true }).waitFor(); assert.equal(requests.length, before, 'no local navigation request'); assert(await next.evaluate(el => el === document.activeElement));
                assert.equal(await page.getByRole('link', { name: 'Start practice', exact: true }).getAttribute('href'), `/courses/${ids.course}/quizzes/${ids.quiz}`);
                await noOverflow(page); await page.evaluate(() => scrollTo(0, 0)); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); await page.screenshot({ path: path.join(dir, `lesson-${width}-${preference}.png`), fullPage: true }); return m;
            });
        }
        for (const preference of ['light', 'dark', 'system']) await run(`teaching groups ${preference}`, 1440, preference, 'Instructor', async ({ page, open, requests }) => {
            await page.route('**/api/me/teaching/grading*', route => {
                const rows = [1, 2, 3].map(n => ({ courseId: `00000000-0000-4000-8099-${String(n).padStart(12, '0')}`, courseTitle: `Course ${n}`, count: n }));
                return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: rows, page: 0, size: 5, totalPages: 1, totalElements: 3 }) });
            });
            await open('/teach'); const section = page.getByRole('region', { name: 'Ungraded submissions', exact: true });
            await section.getByText('Course 1', { exact: true }).waitFor(); assert.equal(await section.locator('[data-guidance-surface]').count(), 1);
            const before = requests.length; await section.getByRole('button', { name: 'Next entry' }).click(); await section.getByText('Course 2', { exact: true }).waitFor(); assert.equal(requests.length, before);
            assert((await section.getByRole('link', { name: 'Open grading' }).getAttribute('href')).includes('000000000002')); assert.equal(await page.getByRole('contentinfo').count(), 0); return noOverflow(page);
        });
    } finally { await browser.close(); }
    return result;
};
