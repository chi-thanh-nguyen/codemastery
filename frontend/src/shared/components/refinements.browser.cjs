'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
/** Contract-shaped responses exercise real production consumers. Native Safari and backend remain separate. */
module.exports = async ({ playwright, engine, baseUrl, out, createExploratoryApi, waitForAcknowledgement, caseFilter }) => {
    const caseTerms = caseFilter?.split('|').map(term => term.trim()).filter(Boolean);
    if (caseTerms && !caseTerms.length) throw new Error('The browser case filter must contain a non-empty term.');
    const result = { engine, passed: [], failed: [], measurements: [], pageErrors: [], notExercised: ['Native Safari Password AutoFill/generation', 'Real backend', 'Screen readers', 'Physical devices'] };
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); } catch (error) { result.launchError = String(error); return result; }
    const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    const near = (a, b, label) => assert(Math.abs(a - b) < 1.5, `${label}: ${a} vs ${b}`);
    const run = async (name, width, preference, role, body, fixtureOptions = {}) => {
        if (caseTerms && !caseTerms.some(term => name.includes(term))) return;
        const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width <= 390, colorScheme: 'dark', reducedMotion: 'reduce' });
        const api = createExploratoryApi(role, { recommendedPractice: true, ...fixtureOptions }), requests = [], external = [], assets = [];
        await context.addInitScript(value => {
            localStorage.setItem('codemastery.theme', value);
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async code => { window.__copiedCode = code; } } });
        }, preference);
        await context.route('**/api/**', api.handle);
        await context.route('https://www.youtube-nocookie.com/embed/*', route => route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Controlled provider response</title>'}));
        context.on('request', request => { const u = new URL(request.url()); if(u.pathname.startsWith('/assets/'))assets.push(u.pathname); if (u.pathname.startsWith('/api/')) requests.push(u.pathname + u.search); if (u.origin !== new URL(baseUrl).origin) external.push(request.url()); });
        const page = await context.newPage(); page.setDefaultTimeout(8000);
        page.on('pageerror', error => result.pageErrors.push({ name, error: String(error) }));
        const open = async route => { await page.goto(new URL(route, baseUrl).href); await page.locator('main h1').first().waitFor(); await page.evaluate(() => document.fonts.ready); };
        try {
            const measured = await body({ page, api, requests, open, assets });
            assert(external.every(value=>/^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]+$/.test(value)), 'only canonical approved provider frames may request before playback'); assert.deepEqual(api.unexpected, [], 'all fixture consumers supported');
            result.passed.push(name); result.measurements.push({ name, measured }); console.log(`PASS [${engine}] ${name}`);
        } catch (error) {
            result.failed.push({ name, error: String(error.stack || error).slice(0, 2500) }); console.log(`FAIL [${engine}] ${name}: ${error.message}`);
            await page.screenshot({ path: path.join(dir, `FAILED-${name.replace(/\W+/g, '-')}.png`), fullPage: true }).catch(() => {});
        } finally { await context.close(); }
    };
    const noOverflow = async page => {
        const m = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth,
            clipped: [...document.querySelectorAll('main pre, footer a, input, [data-guidance-surface], [data-contextual-scroll]')].filter(el => {
                const r = el.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1 || el.matches('[data-guidance-surface], [data-contextual-scroll]') && el.scrollWidth > el.clientWidth + 1);
            }).map(el => el.tagName) }));
        assert(m.scroll <= m.width + 1, JSON.stringify(m)); assert.deepEqual(m.clipped, [], 'no clipped controls'); return m;
    };
    const applyTextScale = async (page, scale, samples) => {
        if (scale === 2) await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
        // Chromium can acknowledge the stylesheet before the requested root size takes effect.
        await page.waitForFunction(({ scale, samples }) => getComputedStyle(document.documentElement).fontSize === `${16 * scale}px`
            && samples.every(([selector, size]) => {
                const node = document.querySelector(selector);
                return node && getComputedStyle(node).fontSize === `${size * scale}px`;
            }), { scale, samples });
    };
    const checkCodeFocus = async (page, index) => {
        // Wait for the native selection and the rendered caret, including WebKit's outline transition.
        await page.waitForFunction(expected => {
            const field = document.querySelector('[data-verification-code]');
            const slots = [...field.querySelector('[aria-hidden="true"]').children];
            return slots.length === 6 && slots.every((slot, i) => {
                const css = getComputedStyle(slot);
                return i === expected
                    ? css.outlineStyle === 'solid' && css.outlineWidth === '2px' && css.outlineOffset === '2px'
                        && slot.querySelector('[data-verification-caret]')
                    : css.outlineStyle === 'none' && !slot.querySelector('[data-verification-caret]');
            });
        }, index);
        const focus = await page.locator('#register-code').evaluate(input => {
            const field = input.closest('[data-verification-code]');
            const group = [field, field.firstElementChild].flatMap(node =>
                [null, '::before', '::after'].map(pseudo => getComputedStyle(node, pseudo).outlineStyle));
            return { native: input === document.activeElement, group };
        });
        assert.equal(focus.native, index !== -1);
        assert(focus.group.every(style => style === 'none'), 'no focus outline around the six positions');
    };
    try {
        await run('UI audit: long chapter keeps Add chapter reachable', 390, 'light', 'Instructor', async ({ page, api, open }) => {
            const title = 'Chapter ' + 'W'.repeat(92);
            api.course.chapters[0].title = title;
            await open(`/teach/courses/${api.ids.course}/content`);
            const chapter = page.getByRole('heading', { name: `Chapter ${api.course.chapters[0].position}: ${title}`, exact: true });
            await chapter.waitFor();
            assert(await chapter.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
            const add = page.getByRole('button', { name: 'Add chapter' });
            await add.click({ trial: true });
            await add.press('Enter');
            await page.getByRole('dialog').waitFor();
            await page.keyboard.press('Escape');
            await page.getByRole('dialog').waitFor({ state: 'detached' });
            assert(await add.evaluate(el => el === document.activeElement));
            return noOverflow(page);
        });
        await run('UI audit: learner names and last action share a bounded scroller', 600, 'dark', 'Instructor', async ({ page, api, open }) => {
            await open(`/teach/courses/${api.ids.course}/learners`);
            const name = 'Synthetic learner with a realistic full name';
            const label = page.getByText(name, { exact: true });
            await label.waitFor();
            const rows = await label.evaluate(el => el.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(el).lineHeight));
            assert(rows <= 4, 'the name fits on word boundaries');
            const table = page.getByRole('table', { name: 'Learners' });
            for (const scale of [1, 2]) {
                await applyTextScale(page, scale, []);
                assert(await table.evaluate(el => {
                    const viewport = el.parentElement;
                    viewport.scrollLeft = viewport.scrollWidth;
                    return viewport.getBoundingClientRect().right <= innerWidth;
                }));
                await page.getByLabel('Open ' + name).click({ trial: true });
            }
            return { rows };
        });
        for (const width of [320, 768]) await run(`UI audit: recommended lesson title and tag at ${width}px`, width, 'dark', 'Learner', async ({ page, api, open }) => {
            const title = 'Tracing decisions in a program with nested conditions and repeated input';
            await page.route(url => url.pathname === `/api/courses/${api.ids.course}`, route => api.handle({
                request: () => route.request(), fulfill: response => {
                    const course = JSON.parse(response.body);
                    course.syllabus[0].lessons[0].title = title;
                    return route.fulfill({ ...response, body: JSON.stringify(course) });
                },
            }));
            await open(`/courses/${api.ids.course}/mastery`);
            const list = page.getByRole('button', { name: 'List view', exact: true });
            if (await list.count()) await list.click();
            const cell = page.locator('dd,td').filter({ hasText: title });
            const lesson = cell.getByText(title, { exact: true });
            const tag = cell.getByText('Recommended', { exact: true });
            await tag.waitFor();
            await lesson.scrollIntoViewIfNeeded();
            const bounds = await cell.boundingBox(), label = await lesson.boundingBox(), badge = await tag.boundingBox();
            assert(label.y + label.height < badge.y, 'the title wraps above its recommendation');
            for (const box of [label, badge]) {
                assert(box.x >= bounds.x - 1 && box.x + box.width <= bounds.x + bounds.width + 1);
            }
            assert(await lesson.evaluate(el => el.scrollWidth <= el.clientWidth + 1
                && el.clientHeight <= 8 * Number.parseFloat(getComputedStyle(el).lineHeight)), 'title retains readable line lengths');
            return noOverflow(page);
        });
        await run('UI audit: long grading subtitle and locked recovery focus', 320, 'light', 'Instructor', async ({ page, api, open }) => {
            const { course, assignment, submission } = api.ids;
            const name = 'W'.repeat(100);
            api.submission.learnerDisplayName = name;
            api.assignment.publicationStatus = 'published';
            let writes = 0;
            await page.route(`**/submissions/${submission}/grade`, route => {
                assert.equal(route.request().method(), 'PUT');
                writes++;
                api.submission.submittedAt = '2026-12-03T07:15:02.123457Z';
                return route.fulfill({ status: 409, contentType: 'application/problem+json', body: JSON.stringify({
                    type: 'about:blank', title: 'Conflict', status: 409, detail: 'Submission replaced.', instance: new URL(route.request().url()).pathname,
                }) });
            });
            await open(`/teach/grading/${submission}?courseId=${course}&assignmentId=${assignment}`);
            const text = page.locator('main h1 + p').filter({ hasText: name });
            await text.waitFor();
            assert(await text.evaluate(node => {
                const box = node.getBoundingClientRect();
                return node.scrollWidth <= node.clientWidth + 1 && box.left >= 0 && box.right <= innerWidth;
            }), 'the entire unbroken learner name stays within the header');
            await page.getByLabel('Grade (0–100)').fill('82.25');
            await page.getByRole('textbox', { name: /^Feedback/ }).fill('Review loops.');
            const save = page.getByRole('button', { name: 'Save grade', exact: true });
            await save.press('Enter');
            await page.getByRole('dialog').getByRole('button', { name: 'Save grade', exact: true }).press('Enter');
            await page.getByRole('dialog').waitFor({ state: 'detached' });
            const review = page.getByRole('button', { name: 'I have reviewed the new file' });
            await review.waitFor();
            await page.waitForFunction(button => document.activeElement !== document.body && document.activeElement.contains(button), await review.elementHandle());
            assert(await review.isDisabled() && await save.isDisabled());
            await page.keyboard.press('Tab');
            assert(await page.getByRole('button', { name: 'Download', exact: true }).evaluate(node => node === document.activeElement));
            assert.equal(writes, 1);
            return noOverflow(page);
        });
        await run('UI audit: table shadows track overflow and resizing', 600, 'system', 'Administrator', async ({ page, open }) => {
            await open('/admin/users');
            await page.getByText('Synthetic learner with a realistic full name', { exact: true }).waitFor();
            const edges = (left, right) => page.waitForFunction(([l, r]) => {
                const table = document.querySelector('main table');
                const painted = el => getComputedStyle(el, '::after').boxShadow !== 'none';
                return painted(table.querySelector('th')) === l && painted(table.parentElement.parentElement) === r;
            }, [left, right]);
            await edges(false, true);
            await page.locator('main table').evaluate(el => { el.parentElement.scrollLeft = el.scrollWidth; });
            await edges(true, false);
            await page.setViewportSize({ width: 1280, height: 900 });
            await edges(false, false);
            return noOverflow(page);
        });
        await run('UI audit: enlarged Auth headline stays inside the brand panel', 900, 'system', null, async ({ page, open }) => {
            await open('/login');
            const headline = page.getByText('Learn programming at the pace of what you actually know.', { exact: true });
            await headline.waitFor();
            await applyTextScale(page, 2, []);
            await page.waitForFunction(node => getComputedStyle(node).fontSize === '80px', await headline.elementHandle());
            const lines = await headline.evaluate(async node => {
                await document.fonts.ready;
                const range = document.createRange();
                range.selectNodeContents(node);
                const box = node.getBoundingClientRect();
                const rects = [...range.getClientRects()];
                return { font: getComputedStyle(node).fontSize, count: rects.length,
                    overhang: Math.max(...rects.map(rect => Math.max(box.left - rect.left, rect.right - box.right))) };
            });
            assert.equal(lines.font, '80px');
            assert(lines.count > 1 && lines.overhang <= 1, JSON.stringify(lines));
            await noOverflow(page);
            return lines;
        });
        await run('UI audit: text resizing preserves Auth links and Theme', 320, 'light', null, async ({ page, open }) => {
            await open('/login');
            for (const link of await page.locator('main a').all()) {
                assert(await link.evaluate(el => {
                    el.scrollIntoView({ block: 'center', behavior: 'instant' });
                    const b = el.getBoundingClientRect();
                    return b.width >= 44 && [-21, 21].every(d => el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2 + d)));
                }), 'link has a usable vertical hit area');
            }
            await applyTextScale(page, 2, []);
            await page.waitForFunction(() => document.querySelector('[data-wordmark]').getBoundingClientRect().width <= 1);
            await page.getByRole('button', { name: /^Theme/ }).click();
            await page.keyboard.press('Escape');
            return noOverflow(page);
        });
        await run('UI audit: Lesson code scrolls clear of Copy', 360, 'dark', 'Learner', async ({ page, api, open }) => {
            const line = 'const values = [' + '1, '.repeat(80) + '2];';
            api.lesson.contentMarkdown = ['~~~js', line, '~~~'].join('\n');
            await open(`/courses/${api.ids.course}/lessons/${api.ids.lesson}`);
            const sample = page.locator('main [data-markdown] pre');
            await sample.locator('.hljs-keyword').first().waitFor();
            assert(await sample.evaluate(el => {
                el.scrollLeft = el.scrollWidth;
                return el.scrollLeft > 0 && el.getBoundingClientRect().right <= el.parentElement.querySelector('button').getBoundingClientRect().left - 2;
            }));
            await page.getByRole('button', { name: 'Copy code' }).click();
            assert.equal(await page.evaluate(() => window.__copiedCode), line);
            return noOverflow(page);
        });
        const code = 'int values[4] = {5, 6};';
        const long = '    ' + 'x'.repeat(240) + ' <img src="/unwanted">';
        const quizPrompt = ['What is values[2]?', '```c', code, '```', 'Compare:', '```unknown', long, '```'].join('\n');
        const checkQuizCode = async samples => {
            await samples.first().locator('[class*="hljs-"]').first().waitFor();
            assert.deepEqual(await samples.allTextContents(), [code, long]);
            assert(await samples.last().evaluate(el => el.scrollWidth > el.clientWidth));
            assert(await samples.evaluateAll(nodes => nodes.every(el =>
                el.getBoundingClientRect().right <= el.parentElement.querySelector('button').getBoundingClientRect().left - 2
            )), 'scrolling code stays clear of the Copy button');
        };
        for (const [width, preference] of [[320, 'system'], [360, 'light'], [768, 'dark'], [1024, 'system'], [1280, 'light'], [1440, 'dark']]) {
            await run(`PR369 quiz code ${width}px ${preference}`, width, preference, 'Learner', async ({ page, api, open }) => {
                const { course, quiz, attempt, question } = api.ids;
                const attemptPath = `/courses/${course}/quizzes/${quiz}/attempts/${attempt}`;
                const read = page.waitForResponse(response => new URL(response.url()).pathname === '/api' + attemptPath);
                await open(`/courses/${course}/quizzes/${quiz}/attempt?attemptId=${attempt}`);
                const captured = await (await read).json();
                const group = page.getByRole('group', { name: /What is values\[2\]\?/ });
                const samples = group.locator('pre');
                await checkQuizCode(samples);
                assert.equal(await page.locator('html').getAttribute('data-color-scheme'), preference === 'system' ? 'dark' : preference);
                assert.equal(await group.locator('img, a, legend button').count(), 0);
                await noOverflow(page);
                await samples.first().focus();
                await page.keyboard.press('Tab');
                assert.equal(await page.locator(':focus').getAttribute('aria-label'), 'Copy code');
                await page.keyboard.press('Enter');
                await page.waitForFunction(source => window.__copiedCode === source, code);
                await page.screenshot({ path: path.join(dir, `quiz-${width}-attempt.png`), fullPage: true });
                const savePath = `**/api${attemptPath}/answers`;
                await page.route(savePath, route => route.fulfill({ json: {
                    ...captured, questions: [{ ...captured.questions[0], selectedOptions: [false, true] }],
                } }));
                const [saved] = await Promise.all([page.waitForResponse(savePath), group.getByRole('radio').first().press('ArrowDown')]);
                await group.locator('input:checked').waitFor({ state: 'attached' });
                await page.getByText('All answers saved', { exact: true }).first().waitFor();
                assert.equal(saved.request().method(), 'PUT');
                assert.deepEqual(saved.request().postDataJSON(), { answers: [{ questionId: question, selectedOptions: [false, true] }] });
                await open(`/courses/${course}/attempts/${attempt}?quizId=${quiz}`);
                await checkQuizCode(page.locator('main li pre'));
                assert.doesNotMatch(await page.locator('main').textContent(), /```|Correct answer:|The initial value/);
                assert.match(await page.locator('main').textContent(), /Your answer: The updated value/);
                await page.screenshot({ path: path.join(dir, `quiz-${width}-review.png`), fullPage: true });
                return noOverflow(page);
            }, { attempt: true, quizPrompt });
        }
        await run('PR369 picker and ordered questions 320px', 320, 'dark', 'Instructor', async ({ page, api, open }) => {
            const { course, quiz } = api.ids;
            const programs = ['if ready:\n    print("yes")', 'if ready:\n    print("no")'];
            const content = programs.map((program, index) => ({
                ...api.quiz.questions[0].question, id: `00000000-0000-4000-8000-00000000001${index}`,
                prompt: ['What will the following program print when this function runs?', '```python', program, '```'].join('\n'),
            }));
            await page.route(`**/api/courses/${course}/questions?*`, route => route.fulfill({
                json: { content, page: 0, size: 20, totalElements: content.length, totalPages: 1 },
            }));
            await open(`/teach/courses/${course}/quizzes/${quiz}`);
            await page.getByRole('button', { name: 'Add questions' }).click();
            const picker = page.getByRole('dialog', { name: 'Add questions' });
            const samples = picker.locator('label code');
            await samples.last().waitFor();
            assert.deepEqual(await samples.allTextContents(), programs);
            assert(await samples.evaluateAll(nodes => nodes.every(el => getComputedStyle(el).whiteSpace === 'pre-wrap'
                && el.clientWidth > 0 && el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)));
            assert(await picker.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
            await picker.getByRole('checkbox').last().press('Space');
            await picker.getByRole('button', { name: 'Add questions' }).click();
            await picker.waitFor({ state: 'hidden' });
            assert.equal(await page.locator('main ol li code').last().textContent(), programs[1]);
            return noOverflow(page);
        });
        await run('PR369 instructor review and authoring 360px', 360, 'light', 'Instructor', async ({ page, api, open }) => {
            const { course, learner } = api.ids;
            const selected = 'The updated value\n    ' + 'x'.repeat(420);
            api.quiz.questions[0].question.options[1] = selected;
            await open(`/teach/learners/${course}/${learner}`);
            await page.getByText('Results', { exact: true }).click();
            await page.getByRole('button', { name: /View result for/ }).click();
            const sheet = page.getByRole('dialog', { name: 'Attempt result' });
            await checkQuizCode(sheet.locator('pre'));
            assert.match(await sheet.textContent(), /Learner selected: The updated value/);
            assert.equal(await sheet.locator('li strong').textContent(), selected);
            assert.equal(await sheet.locator('li strong').evaluate(el => getComputedStyle(el).whiteSpace), 'pre-wrap');
            assert.doesNotMatch(await sheet.textContent(), /```|The initial value|Correct answer:/);
            assert(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
            await page.screenshot({ path: path.join(dir, 'quiz-instructor.png') });
            await open(`/teach/courses/${course}/assessments`);
            const edit = page.getByRole('button', { name: /Edit question: What is values/ });
            await edit.waitFor();
            assert.doesNotMatch(await page.locator('main').textContent(), /```/);
            await edit.click();
            const prompt = page.getByRole('textbox', { name: /^Question/ });
            await prompt.waitFor();
            assert.equal(await prompt.inputValue(), quizPrompt);
            const option = page.getByRole('textbox', { name: 'Option 1' });
            await option.fill('first\n  second');
            assert.equal(await option.inputValue(), 'first\n  second');
            await page.screenshot({ path: path.join(dir, 'quiz-authoring.png') });
            return noOverflow(page);
        }, { quizPrompt });
        // PR366 F05/F06: production components, controlled sessions, actual text and state geometry.
        for (const role of ['Learner', 'Instructor', 'Administrator']) for (const preference of ['light', 'dark', 'system']) {
            for (const [width, scale] of [[320, 1], [899, 1], [900, 1], [1200, 1], [1440, 1], [900, 2], [1200, 2]]) {
                await run(`PR366 Account grouping ${role} ${width}px ${preference} ${scale * 100}%`, width, preference, role, async ({ page, api, open }) => {
                    const names = width === 1440 ? ['Li', 'Alex Nguyen', 'Alexandria Nguyễn Montgomery', 'W'.repeat(100)] : ['Alexandria Nguyễn Montgomery'];
                    const measured = [];
                    for (const name of names) {
                        api.base.state.displayName = name;
                        await open(role === 'Learner' ? '/home' : role === 'Instructor' ? '/teach' : '/admin');
                        await applyTextScale(page, scale, [
                            ['[data-account-menu] > :nth-child(2) > :first-child', 15],
                            ['[data-account-menu] > :nth-child(2) > :last-child', 13],
                        ]);
                        const account = page.getByRole('button', { name: `Account menu, ${name}, ${role}`, exact: true });
                        const geometry = await account.evaluate(button => {
                            const [avatar, identity, chevron] = button.children, [name, role] = identity.children;
                            const rect = n => n.getBoundingClientRect().toJSON();
                            const textWidth = n => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().width; };
                            const visible = rect(identity).width > 0;
                            const controls = [...document.querySelectorAll('header a, header button')].filter(n => n.getBoundingClientRect().width && n.getBoundingClientRect().height);
                            const collisions = [];
                            for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
                                const a = rect(controls[i]), b = rect(controls[j]);
                                if (Math.min(a.right,b.right)-Math.max(a.left,b.left) > .5 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top) > .5) collisions.push([controls[i].getAttribute('aria-label'),controls[j].getAttribute('aria-label')]);
                            }
                            return { button: rect(button), avatar: rect(avatar), identity: rect(identity), chevron: rect(chevron), role: rect(role), roleText: textWidth(role), nameText: textWidth(name), visible,
                                rootFont: getComputedStyle(document.documentElement).fontSize, nameFont: getComputedStyle(name).fontSize, roleFont: getComputedStyle(role).fontSize,
                                nameOverflow: getComputedStyle(name).textOverflow, nameScroll: name.scrollWidth, nameClient: name.clientWidth,
                                chevronSize: getComputedStyle(chevron).fontSize, chevronColor: getComputedStyle(chevron).color, roleColor: getComputedStyle(role).color,
                                collisions, pageWidth: document.documentElement.scrollWidth, expanded: button.getAttribute('aria-expanded') };
                        });
                        assert.equal(geometry.rootFont, `${16 * scale}px`, 'requested text scale is applied before header geometry is sampled');
                        assert.equal(geometry.nameFont, `${15 * scale}px`, 'the actual Account name is enlarged');
                        assert.equal(geometry.roleFont, `${13 * scale}px`, 'the actual Account role is enlarged');
                        assert.equal(geometry.expanded, 'false');
                        assert(geometry.button.width >= 52 && geometry.button.height >= 52 && geometry.avatar.width === 40, 'unified account target and avatar retained');
                        assert(geometry.button.left >= 0 && geometry.button.right <= width + 1 && geometry.pageWidth <= width + 1, 'header contained');
                        assert.deepEqual(geometry.collisions, [], 'header controls never overlap');
                        assert.equal(geometry.visible, width >= 900, 'mobile avatar-only identity');
                        if (geometry.visible) {
                            assert(geometry.role.width + 1 >= geometry.roleText, 'role remains readable');
                            const expected = Math.max(Math.min(geometry.nameText, 180), geometry.roleText);
                            assert(geometry.identity.width <= expected + 1, `identity follows content instead of reserving unused space: ${JSON.stringify(geometry)}`);
                            assert(geometry.identity.width <= 180.5, 'bounded identity');
                            assert(geometry.chevron.left - geometry.identity.right >= 8 && geometry.chevron.left - geometry.identity.right <= 12, 'disclosure stays grouped');
                            assert.equal(geometry.chevronSize, '16px'); assert.equal(geometry.chevronColor, geometry.roleColor, 'secondary disclosure foreground');
                            assert.equal(geometry.nameOverflow, 'ellipsis');
                            if (geometry.nameText > geometry.identity.width + 1) assert(geometry.nameScroll > geometry.nameClient, 'long name really truncates');
                        }
                        measured.push({ nameLength: name.length, ...geometry });
                        if (width === 1440) await page.locator('header[data-sticky-header]').screenshot({ path: path.join(dir, `pr366-identity-${role}-${preference}-${name.length}.png`) });
                    }
                    const account = page.locator('[data-account-menu]');
                    await page.keyboard.press('Tab'); await account.focus();
                    assert(await account.evaluate(n => { const css = getComputedStyle(n); return css.outlineStyle !== 'none' && Number.parseFloat(css.outlineWidth) >= 2; }), 'account keyboard focus');
                    await page.keyboard.press('Enter');
                    const menu = page.getByRole('menu'); await menu.waitFor();
                    assert.equal(await account.getAttribute('aria-expanded'), 'true');
                    assert.equal(await menu.getByRole('menuitem').count(), 2);
                    await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' });
                    assert(await account.evaluate(n => n === document.activeElement), 'Escape restores account focus');
                    assert.equal(await account.getAttribute('aria-expanded'), 'false');
                    if (width === 1440) {
                        await account.hover();
                        const hover = await account.evaluate(n => {
                            const probe = document.createElement('span'); probe.style.backgroundColor = 'var(--mui-palette-roles-chrome-raised)'; n.append(probe);
                            const expected = getComputedStyle(probe).backgroundColor; probe.remove(); return expected;
                        });
                        await page.waitForFunction(color => getComputedStyle(document.querySelector('[data-account-menu]')).backgroundColor === color, hover);
                        await page.mouse.move(0, 800); await page.emulateMedia({ reducedMotion: 'no-preference' });
                        await page.keyboard.press('Space'); await menu.waitFor();
                        await page.waitForFunction(color => getComputedStyle(document.querySelector('[data-account-menu]')).backgroundColor === color, hover);
                        assert.equal(await account.getAttribute('aria-expanded'), 'true', 'open state remains raised without hover');
                        await page.locator('header[data-sticky-header]').screenshot({ path: path.join(dir, `pr366-account-${role}-${preference}.png`) });
                        await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' });
                        if (engine === 'chromium' && preference === 'system') {
                            await page.emulateMedia({ forcedColors: 'active' });
                            await page.keyboard.press('Enter'); await menu.waitFor();
                            assert(await menu.evaluate(n => { const css = getComputedStyle(n.closest('.MuiPaper-root')); return css.outlineStyle !== 'none'; }), 'forced-colours menu edge');
                            await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' });
                            assert(await account.evaluate(n => n === document.activeElement), 'forced-colours focus restoration');
                            await page.emulateMedia({ forcedColors: 'none' });
                        }
                    }
                    if (preference === 'system' && width === 1440) {
                        await page.emulateMedia({ colorScheme: 'light' });
                        await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'light');
                        assert.equal(await account.getAttribute('aria-expanded'), 'false');
                    }
                    return measured;
                });
            }
        }
        for (const consumer of ['production', 'preview']) await run(`PR366 Course editor live reflow ${consumer}`, 320, 'light', 'Instructor', async ({ page, api, open }) => {
            await open(consumer === 'preview' ? '/preview?screen=course-editor&tab=settings' : `/teach/courses/${api.ids.course}/settings`);
            const nav = page.getByRole('navigation', { name: 'Course editor sections', exact: true });
            // A real observer delivery establishes initial layout without a guessed frame count.
            await nav.evaluate(node => new Promise(resolve => { const observer = new ResizeObserver(() => { observer.disconnect(); resolve(); }); observer.observe(node); }));
            await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
            await page.waitForFunction(() => {
                const nav = document.querySelector('[data-route-presentation="pill-track"]'), current = nav.querySelector('[aria-current="page"]');
                const r = current.getBoundingClientRect(), t = nav.getBoundingClientRect();
                return getComputedStyle(current).fontSize === '30px' && r.left >= t.left + 3 && r.right <= t.right - 3;
            });
            await page.keyboard.press('Tab'); await nav.getByRole('link', { name: 'Content', exact: true }).focus();
            await page.addStyleTag({ content: 'html { font-size: 100% !important; }' });
            await page.waitForFunction(() => {
                const current = document.activeElement, nav = current.closest('[data-route-presentation="pill-track"]');
                const r = current.getBoundingClientRect(), t = nav.getBoundingClientRect();
                return getComputedStyle(current).fontSize === '15px' && r.left >= t.left + 3 && r.right <= t.right - 3;
            });
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
            return { consumer, currentRevealedAfterTextGrowth: true, keyboardFocusRetainedOnTextRecovery: true };
        });
        // The reference SegmentedControl JSX/styles are unchanged from b029ace3.
        for (const consumer of ['production', 'preview']) for (const preference of ['light', 'dark', 'system']) for (const [width, scale] of [[320, 1], [600, 1], [900, 1], [1440, 1], [320, 2], [900, 2]]) {
            await run(`PR366 Route selection ${consumer} ${width}px ${preference} ${scale * 100}%`, width, preference, 'Instructor', async ({ page, api, open }) => {
                const preview = consumer === 'preview';
                await open(preview ? '/preview?screen=course-editor&tab=settings' : `/teach/courses/${api.ids.course}/settings`);
                await applyTextScale(page, scale, [['[data-route-presentation="pill-track"] a', 15]]);
                const nav = page.getByRole('navigation', { name: 'Course editor sections', exact: true });
                assert.equal(await nav.getAttribute('data-route-presentation'), 'pill-track');
                assert.deepEqual(await nav.getByRole('link').allTextContents(), ['Content', 'Skills', 'Assessments', 'Learners', 'Q&A', 'Settings']);
                const current = nav.getByRole('link', { name: 'Settings', exact: true }), other = nav.getByRole('link', { name: 'Content', exact: true });
                assert.equal(await current.getAttribute('aria-current'), 'page');
                assert.equal(await nav.locator('[aria-pressed], [role="tab"], button').count(), 0);
                const hrefs = await nav.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href')));
                if (preview) {
                    const values = hrefs.map(href => new URL(href, page.url()));
                    assert(values.every(url => url.pathname === '/preview' && url.searchParams.get('screen') === 'course-editor'));
                    assert.deepEqual(values.map(url => url.searchParams.get('tab')), ['content', 'skills', 'assessments', 'learners', 'qa', 'settings']);
                } else {
                    const root = `/teach/courses/${api.ids.course}`;
                    assert.deepEqual(hrefs, [root, ...['skills', 'assessments', 'learners', 'qa', 'settings'].map(section => `${root}/${section}`)]);
                }
                if (width === 1440 && preference === 'light' && scale === 1) {
                    const origin = page.url(), popup = page.context().waitForEvent('page');
                    await other.click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] });
                    const tab = await popup;
                    try { await tab.getByRole('navigation', { name: 'Course editor sections', exact: true }).waitFor(); assert.equal(tab.url(), new URL(hrefs[0], origin).href); }
                    finally { await tab.close(); }
                    assert.equal(page.url(), origin, 'modified click leaves the original editor in place');
                }
                const metrics = n => n.evaluate(link => {
                    const css = getComputedStyle(link), pill = getComputedStyle(link, '::before'), r = link.getBoundingClientRect();
                    return { border: pill.borderTopWidth, background: pill.backgroundColor, text: css.color, shadow: pill.boxShadow, underline: css.textDecorationLine,
                        height: r.height, pillHeight: Number.parseFloat(pill.height), left: r.left, right: r.right, outline: pill.outlineStyle, outlineWidth: pill.outlineWidth };
                });
                const selected = await metrics(current), idle = await metrics(other);
                assert.equal(selected.underline, 'none'); assert.equal(selected.border, '0px');
                assert.equal(selected.height, 44); assert.equal(selected.pillHeight, 36);
                assert.notEqual(selected.background, idle.background); assert.notEqual(selected.shadow, 'none'); assert.equal(idle.shadow, 'none');
                const luminance = color => color.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
                const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);
                assert(contrast(selected.text, selected.background) >= 4.5, 'current pill text contrast');
                await other.hover(); const hovered = await metrics(other);
                assert.notEqual(selected.background, hovered.background, 'current differs from hover'); assert.equal(hovered.shadow, 'none');
                await current.hover(); assert.equal((await metrics(current)).background, selected.background);
                await page.mouse.down(); assert.equal((await metrics(current)).background, selected.background, 'press preserves the current pill'); await page.mouse.up();
                await page.keyboard.press('Tab');
                for (const link of await nav.getByRole('link').all()) {
                    await link.focus();
                    assert(await link.evaluate(n => { const r = n.getBoundingClientRect(), t = n.parentElement.getBoundingClientRect(), css = getComputedStyle(n, '::before');
                        return r.width >= 44 && r.height >= 44 && r.left >= t.left + 3 && r.right <= t.right - 3 && css.outlineStyle !== 'none' && Number.parseFloat(css.outlineWidth) >= 2
                            && n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }), 'every link and its focus ring can be exposed and activated inside the track');
                }
                await current.focus(); const focused = await metrics(current);
                await nav.screenshot({ path: path.join(dir, `pr366-pill-${consumer}-${width}-${preference}-${scale}.png`) });
                if (engine === 'chromium' && preference === 'system') {
                    await page.emulateMedia({ forcedColors: 'active' });
                    const forced = await metrics(current), normal = await metrics(other);
                    assert.equal(forced.border, '2px'); assert.equal(normal.border, '0px');
                    assert(forced.outline !== 'none' && Number.parseFloat(forced.outlineWidth) >= 2, 'forced-colours focus remains separate from the current-pill border');
                    await nav.screenshot({ path: path.join(dir, `pr366-pill-forced-${consumer}-${width}-${scale}.png`) });
                    await page.emulateMedia({ forcedColors: 'none' });
                }
                if (preference === 'system') {
                    await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'light');
                    const switched = await metrics(current); assert.notEqual(switched.background, selected.background); assert(contrast(switched.text, switched.background) >= 4.5);
                }
                assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal overflow stays in the track');
                const length = await page.evaluate(() => history.length); await current.click(); assert.equal(await page.evaluate(() => history.length), length);
                if (!preview) {
                    await page.getByRole('textbox', { name: 'Course title', exact: true }).fill('Keep this unsaved draft');
                    await nav.getByRole('link', { name: 'Assessments', exact: true }).click();
                    const dialog = page.getByRole('dialog', { name: 'Leave without saving?', exact: true }); await dialog.waitFor();
                    await dialog.getByRole('button', { name: 'Stay', exact: true }).click();
                    assert.equal(await page.getByRole('textbox', { name: 'Course title', exact: true }).inputValue(), 'Keep this unsaved draft');
                    await nav.getByRole('link', { name: 'Assessments', exact: true }).click(); await dialog.waitFor(); await dialog.getByRole('button', { name: 'Leave', exact: true }).click();
                } else await nav.getByRole('link', { name: 'Assessments', exact: true }).click();
                const local = page.getByRole('group', { name: preview ? 'Assessment authoring' : 'Assessment views', exact: true }); await local.waitFor();
                assert.equal(await local.locator('a').count(), 0); assert.equal(await local.locator('[aria-pressed="true"]').count(), 1);
                const visual = n => n.evaluate(async node => {
                    const snapshot = () => {
                        const css = getComputedStyle(node), pill = getComputedStyle(node, '::before'), track = getComputedStyle(node.parentElement);
                        return { height: node.getBoundingClientRect().height, font: css.fontFamily, fontSize: css.fontSize, weight: css.fontWeight, lineHeight: css.lineHeight,
                            letterSpacing: css.letterSpacing, padding: css.padding, color: css.color, pill: { top: pill.top, bottom: pill.bottom, height: pill.height, background: pill.backgroundColor, shadow: pill.boxShadow, radius: pill.borderRadius },
                            track: { background: track.backgroundColor, padding: track.padding, gap: track.gap, wrap: track.flexWrap, radius: track.borderRadius } };
                    };
                    // Reading a full snapshot flushes styles before taking the actual transition inventory.
                    snapshot();
                    await Promise.allSettled(node.getAnimations({ subtree: true }).map(animation => animation.finished));
                    return snapshot();
                });
                const currentLink = nav.locator('[aria-current="page"]'), reference = await visual(local.locator('[aria-pressed="true"]'));
                // Theme/route commits can schedule paint after the animation inventory was read.
                // Await the reference's final foreground and pill surface, then compare every visual property.
                await page.waitForFunction(({ element, reference }) => {
                    const css = getComputedStyle(element), pill = getComputedStyle(element, '::before');
                    return css.color === reference.color && pill.backgroundColor === reference.pill.background && pill.boxShadow === reference.pill.shadow;
                }, { element: await currentLink.elementHandle(), reference });
                const actual = await visual(currentLink);
                assert.deepEqual(actual, reference, 'native-link presentation matches the unchanged pre-PR359 shared segmented pill track');
                return { selected, idle, hovered, focused, actual, reference };
            });
        }
        const panelCases = ['light', 'dark', 'system'].flatMap(preference => [320, 390, 900, 1200, 1440].map(width => ({ preference, width, scale: 1 })));
        panelCases.push({ preference: 'dark', width: 320, scale: 2 }, { preference: 'light', width: 1200, scale: 2 });
        for (const { preference, width, scale } of panelCases) {
            await run(`PR359 Selected skill ${width}px ${preference}${scale === 2 ? ' 200%' : ''}`, width, preference, 'Learner', async ({ page, api, open, requests }) => {
                const ids = ['00000000-0000-4000-8098-000000000001', api.ids.skill, '00000000-0000-4000-8098-000000000003'];
                const names = ['Foundations', 'Reasoning about loops and program state', 'Combining functions'];
                const lessons = ['Tracing program state', 'Choosing a loop for repeated work', 'AdvancedLoopPatterns'.repeat(5)];
                let lessonIds;
                await page.route(url => url.pathname === `/api/courses/${api.ids.course}`, route => api.handle({ request: () => route.request(), fulfill: response => {
                    const value = JSON.parse(response.body), all = value.syllabus.flatMap(chapter => chapter.lessons);
                    lessonIds = all.map(lesson => lesson.id); assert.equal(lessonIds.length, 3);
                    all.forEach((lesson, index) => { lesson.title = lessons[index]; });
                    return route.fulfill({ ...response, body: JSON.stringify(value) });
                } }));
                await page.route('**/mastery-map', route => api.handle({ request: () => route.request(), fulfill: response => {
                    const value = JSON.parse(response.body), sample = value.skills[0];
                    value.skills = names.map((name, index) => ({ ...sample, id: ids[index], name,
                        description: index === 1 ? 'Trace each iteration and explain how the program state changes.' : null,
                        prerequisiteSkillIds: index ? [ids[index - 1]] : [], relatedLessonIds: index === 1 ? [1, 2, 3].map(n => `00000000-0000-4000-8003-${String(n).padStart(12, '0')}`) : [],
                        state: index === 0 ? 'mastered' : index === 1 ? 'weak' : 'unknown', latestScore: index === 1 ? 0 : null,
                        latestAssessedAt: index === 1 ? '2026-12-03T08:00:00Z' : null }));
                    return route.fulfill({ ...response, body: JSON.stringify(value) });
                } }));
                await page.route('**/progress', route => api.handle({ request: () => route.request(), fulfill: response => {
                    const value = JSON.parse(response.body); value.lessons[2].completed = true; value.lessons[2].masterySkipped = true;
                    value.completedLessons = 2; value.progressPercentage = 66;
                    return route.fulfill({ ...response, body: JSON.stringify(value) });
                } }));
                await page.route('**/adaptive-guidance', route => api.handle({ request: () => route.request(), fulfill: response => {
                    const value = JSON.parse(response.body); value.currentRecommendation.targetLessonId = '00000000-0000-4000-8003-000000000002';
                    value.currentRecommendation.targetCompleted = false;
                    return route.fulfill({ ...response, body: JSON.stringify(value) });
                } }));
                await open(`/courses/${api.ids.course}/mastery?skill=${ids[1]}`);
                if (scale === 2) await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
                const panel = page.locator(`section[aria-labelledby="skill-${ids[1]}-title"]`);
                await panel.getByRole('heading', { name: names[1], exact: true }).waitFor();
                await panel.screenshot({ path: path.join(dir, `selected-skill-${width}-${preference}-${scale * 100}pct.png`) });
                const beforeRequests = requests.length, measurements = [];
                for (const view of ['Graph view', 'List view']) {
                    await page.getByRole('button', { name: view, exact: true }).click();
                    if (view === 'Graph view') await page.locator('main [data-ready="true"]').waitFor();
                    assert.equal(await panel.getByText('Selected skill', { exact: true }).count(), 0, 'skill heading replaces the redundant caption');
                    assert.equal(await panel.getByRole('heading', { name: names[1], exact: true }).evaluate(node => getComputedStyle(node).fontSize), `${18 * scale}px`);
                    // Compare resolved roles once explicit labels and the inherited title agree;
                    // an incorrect foreground or family still fails this bounded readiness check.
                    await page.waitForFunction(node => {
                        const title = getComputedStyle(node.querySelector('h2'));
                        const labels = [...node.querySelectorAll(':scope > dl > div > dt')];
                        return labels.length === 2 && labels.every(term => {
                            const css = getComputedStyle(term);
                            return css.color === title.color && css.fontFamily === title.fontFamily;
                        });
                    }, await panel.elementHandle(), { timeout: 8000 });
                    const hierarchy = await panel.evaluate(node => {
                        const facts = node.querySelector(':scope > dl'), primary = getComputedStyle(node.querySelector('h2'));
                        const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number);
                        const luminance = value => rgb(value).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
                            .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
                        const background = luminance(getComputedStyle(node).backgroundColor), metadata = getComputedStyle(node.querySelector('details dt'));
                        const labels = [...facts.querySelectorAll(':scope > div > dt')].map(term => {
                            const css = getComputedStyle(term), foreground = luminance(css.color);
                            return { text: term.textContent, size: css.fontSize, weight: css.fontWeight, lineHeight: css.lineHeight,
                                color: css.color, headingColor: primary.color, family: css.fontFamily, headingFamily: primary.fontFamily,
                                primary: css.color === primary.color && css.fontFamily === primary.fontFamily,
                                distinctFromMetadata: css.color !== metadata.color && Number.parseFloat(css.fontSize) > Number.parseFloat(metadata.fontSize),
                                contrast: (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05) };
                        });
                        return { labels, sectionGap: getComputedStyle(facts).rowGap, lessonGap: getComputedStyle(facts.lastElementChild).rowGap };
                    });
                    assert.deepEqual(hierarchy.labels.map(label => label.text), ['Latest score', 'Related lessons']);
                    for (const label of hierarchy.labels) {
                        assert.deepEqual([label.size, label.weight, label.lineHeight], [`${15 * scale}px`, '600', `${18 * scale}px`], `${label.text} uses the compact Label role`);
                        assert(label.primary && label.distinctFromMetadata && label.contrast >= 4.5, JSON.stringify(label));
                    }
                    assert.deepEqual([hierarchy.sectionGap, hierarchy.lessonGap], ['16px', '8px'], 'compact section and content spacing is preserved');
                    measurements.push({ view, hierarchy });
                    assert.match(await panel.innerText(), /Trace each iteration/); assert.match(await panel.innerText(), /0%/);
                    assert((await panel.innerText()).includes(await page.evaluate(value => new Date(value).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }), '2026-12-03T08:00:00Z')), 'assessment date follows the browser timezone'); assert.match(await panel.innerText(), /Quiz evidence shows a gap to review/);
                    const connections = panel.locator('details'), summary = connections.locator('summary');
                    assert(await summary.evaluate(node => node.getBoundingClientRect().height >= 44), 'disclosure retains a 44 px target');
                    assert.equal(await connections.getAttribute('open'), null, 'secondary relationship lists are collapsed initially');
                    await summary.focus(); await page.keyboard.press('Enter');
                    assert.equal(await connections.evaluate(node => node.open), true);
                    assert.equal(await connections.getByRole('button', { name: 'Foundations, Mastered. Select skill', exact: true }).count(), 1);
                    assert.equal(await connections.getByRole('button', { name: 'Combining functions, Unknown. Select skill', exact: true }).count(), 1);
                    await connections.getByRole('button', { name: 'Foundations, Mastered. Select skill', exact: true }).click();
                    const rootPanel = page.locator(`section[aria-labelledby="skill-${ids[0]}-title"]`);
                    assert.match(await rootPanel.innerText(), /None — this skill starts a path/);
                    await rootPanel.getByRole('button', { name: `${names[1]}, Weak. Select skill`, exact: true }).click();
                    const wasOpen = await connections.evaluate(node => node.open);
                    assert.equal(wasOpen, true, 'relationship navigation preserves the open disclosure');
                    await panel.locator('summary').focus(); await page.keyboard.press('Space');
                    await page.waitForFunction(({ node, open }) => node.open === open, { node: await connections.elementHandle(), open: !wasOpen });
                    const groups = panel.getByRole('list', { name: 'Related lessons', exact: true }).getByRole('listitem');
                    assert.equal(await groups.count(), 3);
                    const expected = [['Completed'], ['Recommended', 'Not started'], ['Mastered · Counted as complete']];
                    for (let i = 0; i < 3; i++) {
                        const group = groups.nth(i), link = group.getByRole('link');
                        assert.equal(await link.getAttribute('href'), `/courses/${api.ids.course}/lessons/${lessonIds[i]}`);
                        assert.deepEqual(await group.locator('[data-lesson-status] > [data-tone]').allTextContents(), expected[i]);
                        await link.focus();
                        const layout = await link.evaluate(node => {
                            const title = node.querySelector('[data-lesson-title]'), tags = node.querySelector('[data-lesson-status]');
                            const r = node.getBoundingClientRect(), t = title.getBoundingClientRect(), s = tags.getBoundingClientRect();
                            const previous = node.closest('li').previousElementSibling?.getBoundingClientRect();
                            return { height: r.height, left: r.left, titleLeft: t.left, tagsLeft: s.left, gap: s.top - t.bottom,
                                clipped: [...node.querySelectorAll('*')].some(child => child.scrollWidth > child.clientWidth + 1),
                                focus: getComputedStyle(node).outlineStyle, previousBottom: previous?.bottom, bottom: r.bottom, top: r.top };
                        });
                        assert(layout.height >= 44 && Math.abs(layout.titleLeft - layout.tagsLeft) < 1 && Math.abs(layout.titleLeft - layout.left) < 1 && layout.gap >= 5 && layout.gap <= 9 && !layout.clipped, JSON.stringify(layout));
                        assert.notEqual(layout.focus, 'none', 'each lesson retains a visible keyboard focus indicator');
                        if (i) assert(layout.top - layout.previousBottom >= 15, 'consecutive lessons remain clearly separated');
                        measurements.push(layout);
                    }
                    await panel.screenshot({ path: path.join(dir, `selected-skill-${view.split(' ')[0]}-${width}-${preference}-${scale * 100}pct.png`) });
                }
                if (engine === 'chromium' && width === 390 && preference === 'system') {
                    await page.emulateMedia({ forcedColors: 'active' });
                    for (const target of [panel.locator('summary'), panel.getByRole('link').first()]) {
                        await target.focus();
                        assert(await target.evaluate(node => { const css = getComputedStyle(node); return css.outlineStyle !== 'none' && Number.parseFloat(css.outlineWidth) >= 2; }), 'native forced-colour focus remains visible');
                    }
                    await panel.screenshot({ path: path.join(dir, 'selected-skill-forced-colours.png') });
                }
                assert.equal(requests.length, beforeRequests, 'selection, disclosure and view changes make no API requests');
                await noOverflow(page); return measurements;
            });
        }
        for (const preference of ['light', 'dark', 'system']) {
            await run('PR359 menu alignment ' + preference, 1440, preference, 'Learner', async ({ page, open, requests }) => {
                await open('/home');
                const metrics = locator => locator.evaluate(node => {
                    const label = node.querySelector(':scope > span:not(.MuiListItemIcon-root) > span') ?? node;
                    const text = getComputedStyle(label), icon = getComputedStyle(node.querySelector('.MuiListItemIcon-root svg') ?? node.querySelector('svg'));
                    const rgb = value => value.match(/[\d.]+/g).map(Number), foreground = rgb(icon.color);
                    let surface = node;
                    while (surface && getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') surface = surface.parentElement;
                    const background = rgb(getComputedStyle(surface).backgroundColor), alpha = foreground[3] ?? 1;
                    const luminance = channels => channels.slice(0, 3).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
                    const fg = luminance(foreground.slice(0, 3).map((v, i) => v * alpha + background[i] * (1 - alpha))), bg = luminance(background);
                    return { family: text.fontFamily, size: text.fontSize, weight: text.fontWeight, lineHeight: text.lineHeight, icon: icon.color, iconSize: icon.fontSize,
                        contrast: (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05) };
                });
                const account = page.getByRole('button', { name: /^Account menu,/ });
                await account.click();
                const profile = await metrics(page.getByRole('menuitem', { name: 'Profile', exact: true }));
                await page.keyboard.press('Escape');
                const before = requests.length, trigger = page.getByRole('button', { name: /^Theme:/ });
                await trigger.click();
                const menu = page.getByRole('menu', { name: 'Theme', exact: true }), items = menu.getByRole('menuitemradio');
                const measured = [];
                for (const item of await items.all()) {
                    const value = await metrics(item), selected = await item.getAttribute('aria-checked') === 'true';
                    for (const key of ['family', 'size', 'lineHeight', 'icon', 'iconSize']) assert.equal(value[key], profile[key], key + ': Theme matches Profile');
                    assert.equal(value.weight, selected ? '600' : profile.weight);
                    assert(value.contrast >= 3, JSON.stringify(value));
                    assert.equal(await item.locator(':scope > svg').count(), selected ? 1 : 0, 'only selection owns a trailing check');
                    measured.push(value);
                }
                assert.equal(await menu.locator('hr').count(), 1);
                await page.keyboard.press('End'); await page.keyboard.press('Home');
                assert.equal(await page.evaluate(() => document.activeElement.textContent), 'System');
                await page.keyboard.press('ArrowDown');
                assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Light', 'keyboard navigation skips the separator');
                await page.keyboard.press('Enter');
                assert.equal(await menu.isVisible(), true); assert.equal(await menu.getByRole('menuitemradio', { name: 'Light', exact: true }).getAttribute('aria-checked'), 'true');
                assert.equal(await menu.locator('[aria-checked="true"] > svg').count(), 1);
                assert.equal(requests.length, before, 'preference changes make no requests');
                await page.screenshot({ path: path.join(dir, `menu-alignment-${preference}.png`) });
                await page.keyboard.press('Escape'); assert(await trigger.evaluate(node => node === document.activeElement));
                const forced = [];
                if (engine === 'chromium') {
                    await page.emulateMedia({ forcedColors: 'active' });
                    assert(await page.evaluate(() => matchMedia('(forced-colors: active)').matches));
                    await account.click(); const reference = await metrics(page.getByRole('menuitem', { name: 'Profile', exact: true }));
                    await page.keyboard.press('Escape'); await trigger.click();
                    const systemForeground = await page.evaluate(() => {
                        const probe = document.createElement('span'); probe.style.color = 'CanvasText'; document.body.append(probe);
                        const color = getComputedStyle(probe).color; probe.remove(); return color;
                    });
                    for (const item of await items.all()) {
                        const value = await metrics(item); assert.equal(value.icon, systemForeground); assert(value.contrast >= 3);
                        forced.push({ ...value, profileLink: reference.icon, systemForeground });
                    }
                    await page.keyboard.press('Escape'); await page.emulateMedia({ forcedColors: 'none' });
                }
                return { profile, theme: measured, forced };
            });
            for (const width of [900, 1440]) await run(`PR359 original map paint ${width}px ${preference}`, width, preference, 'Learner', async ({ page, api, open }) => {
                const ids = ['a', 'b', 'c', 'd', 'e'].map((_, i) => `00000000-0000-4000-8027-${String(i + 1).padStart(12, '0')}`);
                const names = ['Variables', 'Branch alpha', 'Branch beta', 'Decisions', 'End'];
                // The long first-to-last edge reproduces intermediate grey arrowheads
                // sitting on the selected node's blue through-path (reported screenshot).
                const prerequisites = [[], [0], [0], [0, 1, 2], [0, 1, 3]];
                await page.route('**/mastery-map', route => api.handle({ request: () => route.request(), fulfill: response => {
                    const value = JSON.parse(response.body);
                    value.skills = ids.map((id, i) => ({ id, name: names[i], description: null, state: 'learning', prerequisiteSkillIds: prerequisites[i].map(index => ids[index]),
                        relatedLessonIds: [api.ids.lesson], latestScore: 50, latestAssessedAt: '2026-12-09T00:00:00Z' }));
                    return route.fulfill({ ...response, body: JSON.stringify(value) });
                } }));
                await page.route('**/adaptive-guidance', route => api.handle({ request: () => route.request(), fulfill: response => {
                    const value = JSON.parse(response.body); value.currentRecommendation = null;
                    return route.fulfill({ ...response, body: JSON.stringify(value) });
                } }));
                await open(`/courses/${api.ids.course}/mastery`);
                const graph = page.locator('main [data-ready="true"]');
                await page.waitForFunction(() => document.querySelectorAll('main .react-flow__edge-path').length === 8);
                const initialNodes = await graph.locator('.react-flow__node').evaluateAll(nodes => nodes.map(node => ({ id: node.dataset.id, transform: node.style.transform })));
                assert.deepEqual(initialNodes.map(node => node.transform.match(/[-\d.]+/g).map(Number)), [[0, 0], [276, 0], [276, 100], [552, 0], [828, 0]]);
                const viewport = await graph.locator('.react-flow__viewport').getAttribute('style');
                const sample = () => graph.evaluate(root => {
                    const edges = [...root.querySelectorAll('.react-flow__edge')].map(edge => {
                        const base = edge.querySelector('.react-flow__edge-path'), [source, target] = edge.dataset.id.split('->');
                        const inverse = base.getScreenCTM().inverse();
                        const port = (id, side) => {
                            const node = root.querySelector(`.react-flow__node[data-id="${id}"]`), handles = node.querySelectorAll(`.react-flow__handle.${side}`);
                            if (handles.length !== 1) throw new Error('Original central handles must remain');
                            const rect = handles[0].getBoundingClientRect(), box = node.getBoundingClientRect();
                            if (Math.abs((rect.top + rect.bottom) / 2 - (box.top + box.bottom) / 2) > .01) throw new Error('Handle moved away from node centre');
                            const point = new DOMPoint(side === 'source' ? rect.right : rect.left, (rect.top + rect.bottom) / 2).matrixTransform(inverse);
                            return { x: point.x, y: point.y };
                        };
                        const painted = [...edge.querySelectorAll('.cm-prerequisite-stroke')];
                        if (!painted.length && getComputedStyle(base).stroke !== 'none') painted.push(base); // previous-commit negative control
                        const fragments = painted.map(path => {
                            const css = getComputedStyle(path);
                            const visible = css.visibility !== 'hidden' && css.display !== 'none' && css.stroke !== 'none' && Number.parseFloat(css.strokeWidth) > 0 && Number(css.opacity) > 0 && Number(css.strokeOpacity) > 0;
                            const length = path.getTotalLength(), points = [], offset = Number.parseFloat(getComputedStyle(path).strokeDashoffset) || 0;
                            for (let s = 0; s <= length; s += 1) { const p = path.getPointAtLength(s); points.push({ x: p.x, y: p.y }); }
                            const start = path.getPointAtLength(0), reference = base.getPointAtLength(offset);
                            return { path: path.getAttribute('d'), visible, offset, phaseError: Math.hypot(start.x - reference.x, start.y - reference.y), points };
                        });
                        const marker = base.getAttribute('marker-end'), markerId = marker.slice(marker.indexOf('#') + 1).replace(/['"]?\)$/, '');
                        const definition = document.getElementById(markerId), symbol = definition.querySelector('polyline');
                        const length = base.getTotalLength(), terminal = [1, 2, 3, 4].map(offset => {
                            const point = base.getPointAtLength(Math.max(0, length - offset)); return { x: point.x, y: point.y };
                        });
                        return { id: edge.dataset.id, active: getComputedStyle(base).strokeDasharray === 'none', path: base.getAttribute('d'), marker,
                            arrow: { ink: getComputedStyle(symbol).fill, points: symbol.getAttribute('points'),
                                geometry: ['markerWidth', 'markerHeight', 'viewBox', 'markerUnits', 'orient', 'refX', 'refY'].map(name => definition.getAttribute(name)) },
                            source: port(source, 'source'), target: port(target, 'target'), fragments, terminal,
                            uniqueProbe: { x: base.getPointAtLength(2).x, y: base.getPointAtLength(2).y } };
                    });
                    const overlaps = [];
                    for (const active of edges.filter(edge => edge.active)) for (const inactive of edges.filter(edge => !edge.active)) {
                        let shared = 0;
                        const highlighted = active.fragments.flatMap(part => part.points);
                        for (const p of inactive.fragments.flatMap(part => part.points)) if (highlighted.some(q => Math.hypot(p.x - q.x, p.y - q.y) < .3)) shared++;
                        if (shared > 8) overlaps.push({ active: active.id, inactive: inactive.id, shared });
                    }
                    const arrowConflicts = [];
                    for (const inactive of edges.filter(edge => !edge.active)) for (const active of edges.filter(edge => edge.active)) {
                        const highlighted = active.fragments.flatMap(part => part.points);
                        if (inactive.terminal.every(p => highlighted.some(q => Math.hypot(p.x - q.x, p.y - q.y) < .6)) && inactive.arrow.ink !== active.arrow.ink)
                            arrowConflicts.push({ inactive: inactive.id, active: active.id, actual: inactive.arrow.ink, expected: active.arrow.ink });
                    }
                    const reference = document.createElement('span'); reference.style.color = 'var(--mui-palette-roles-accent-link)'; root.append(reference);
                    const highlight = getComputedStyle(reference).color; reference.remove();
                    const preserved = edges.filter(edge => !edge.active).map(edge => ({ id: edge.id,
                        probePainted: edge.fragments.some(part => part.visible && part.points.some(point => Math.hypot(point.x - edge.uniqueProbe.x, point.y - edge.uniqueProbe.y) < .6)) }));
                    return { edges: edges.map(edge => ({ ...edge, fragments: edge.fragments.map(({ points, ...part }) => part) })), overlaps, arrowConflicts, highlight, preserved };
                });
                const { getSmoothStepPath, getViewportForBounds } = require('@xyflow/react');
                const tokens = path => path.match(/[MLQ]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi).map(token => Number.isNaN(Number(token)) ? token : Math.round(Number(token) * 1e6) / 1e6);
                const before = await sample(), measurements = [];
                for (const edge of before.edges) {
                    // Use exact path endpoints for the generator oracle; DOM inverse
                    // matrices carry engine-specific roundoff at subpixel precision.
                    const coordinates = edge.path.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi).map(Number);
                    const [sourceX, sourceY] = coordinates, [targetX, targetY] = coordinates.slice(-2);
                    assert(Math.hypot(sourceX - edge.source.x, sourceY - edge.source.y) < .001);
                    assert(Math.hypot(targetX - edge.target.x, targetY - edge.target.y) < .001);
                    const original = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition: 'right', targetPosition: 'left' })[0];
                    assert.deepEqual(tokens(edge.path), tokens(original), 'retain the exact original smoothstep geometry');
                }
                for (const index of [1, 0, 3, 4]) {
                    const button = graph.getByRole('button', { name: new RegExp('^' + names[index] + ',') });
                    await button.focus(); await page.keyboard.press('Enter');
                    await page.waitForFunction(id => [...document.querySelectorAll('main .react-flow__edge')].every(edge =>
                        (getComputedStyle(edge.querySelector('.react-flow__edge-path')).strokeDasharray === 'none') === edge.dataset.id.split('->').includes(id)), ids[index]);
                    await page.waitForFunction(() => [...document.querySelectorAll('main .cm-prerequisite-stroke')].every(path => Math.abs((Number.parseFloat(getComputedStyle(path).strokeDashoffset) || 0) - (Number.parseFloat(path.style.strokeDashoffset) || 0)) < .001));
                    const after = await sample();
                    assert.deepEqual(after.overlaps, [], 'no inactive paint is superimposed on a highlighted run');
                    assert.deepEqual(after.arrowConflicts, [], 'arrowheads on highlighted runs retain the highlighted ink, including different targets');
                    const active = after.edges.filter(edge => edge.active);
                    assert(active.length > 0 && active.every(edge => edge.arrow.ink === after.highlight), 'highlighted arrowheads use the independently resolved accent.link role');
                    if (index === 1) assert.equal(after.preserved.find(edge => edge.id === `${ids[2]}->${ids[3]}`)?.probePainted, true, 'Branch beta retains its noncoincident inactive stroke while Branch alpha is selected');
                    assert.deepEqual(after.edges.map(edge => [edge.id, edge.path]), before.edges.map(edge => [edge.id, edge.path]), 'selection changes paint only');
                    assert(after.edges.every(edge => edge.marker?.includes('arrowclosed')), 'retain all closed arrowheads');
                    assert.deepEqual(after.edges.map(edge => [edge.id, edge.arrow.points, edge.arrow.geometry]), before.edges.map(edge => [edge.id, edge.arrow.points, edge.arrow.geometry]), 'retain original arrowhead shape and dimensions');
                    const highlightedMarkers = new Map(after.edges.filter(edge => edge.active).map(edge => [edge.id.split('->')[1], edge.arrow.ink]));
                    for (const edge of after.edges) {
                        const owner = highlightedMarkers.get(edge.id.split('->')[1]);
                        if (owner) assert.equal(edge.arrow.ink, owner, 'a coincident arrowhead retains the highlighted foreground');
                    }
                    assert(after.edges.flatMap(edge => edge.fragments).every(part => part.phaseError < .05), 'retain original dash phase through rounded bends: ' + JSON.stringify(after.edges.flatMap(edge => edge.fragments.filter(part => part.phaseError >= .05).map(part => ({ id: edge.id, ...part })))));
                    assert.equal(await graph.locator('.react-flow__viewport').getAttribute('style'), viewport, 'selection preserves the original viewport');
                    measurements.push(after);
                    if (index === 4) await graph.screenshot({ path: path.join(dir, `through-arrowheads-${width}-${preference}.png`) });
                    await page.keyboard.press('Escape');
                }
                const cleared = await sample();
                assert(cleared.edges.every(edge => edge.fragments.length === 1 && edge.fragments[0].path === edge.path), 'clearing selection restores every complete original stroke');
                assert.deepEqual(cleared.edges.map(edge => [edge.id, edge.marker]), before.edges.map(edge => [edge.id, edge.marker]), 'clearing selection restores original arrowheads');
                assert.deepEqual(await graph.locator('.react-flow__node').evaluateAll(nodes => nodes.map(node => ({ id: node.dataset.id, transform: node.style.transform }))), initialNodes);
                const selected = graph.getByRole('button', { name: /^Branch alpha,/ });
                await selected.focus(); await page.keyboard.press('Enter');
                const hitArea = graph.locator(`[data-id="${ids[0]}->${ids[1]}"] .react-flow__edge-interaction`);
                assert.equal(await hitArea.count(), 1, 'retain the original default edge interaction geometry');
                const point = await hitArea.evaluate(path => {
                    const middle = path.getTotalLength() / 2, a = path.getPointAtLength(middle), b = path.getPointAtLength(middle + 1);
                    const length = Math.hypot(b.x - a.x, b.y - a.y);
                    const point = new DOMPoint(a.x - (b.y - a.y) / length * 4, a.y + (b.x - a.x) / length * 4).matrixTransform(path.getScreenCTM());
                    return { x: point.x, y: point.y };
                });
                await page.mouse.click(point.x, point.y);
                assert.equal(await selected.getAttribute('aria-pressed'), 'false', 'read-only edge/pane activation retains selection clearing');
                await selected.focus(); await page.keyboard.press('Enter');
                const canvas = await graph.locator('.react-flow').evaluate(node => ({ width: node.clientWidth, height: node.clientHeight }));
                const fitted = getViewportForBounds({ x: 0, y: 0, width: 1048, height: 172 }, canvas.width, canvas.height, .4, 1.6, .12);
                await page.getByRole('button', { name: 'Fit map to screen', exact: true }).click();
                await page.waitForFunction(expected => {
                    const transform = new DOMMatrix(getComputedStyle(document.querySelector('main .react-flow__viewport')).transform);
                    return Math.abs(transform.m41 - expected.x) < .01 && Math.abs(transform.m42 - expected.y) < .01 && Math.abs(transform.m11 - expected.zoom) < .00001;
                }, fitted);
                await noOverflow(page);
                await page.screenshot({ path: path.join(dir, `original-map-paint-${width}-${preference}.png`), fullPage: true });
                return { edges: 8, originalGeometry: true, measurements };
            });
        }
        // Icon-only delta: retain before/after control paint in the local measurements,
        // independent of assertions about the noninteractive foregrounds below.
        for (const preference of ['light', 'dark', 'system']) for (const width of [390, 1440]) {
            await run(`PR359 icon controls ${width}px ${preference}`, width, preference, 'Learner', async ({ page, open }) => {
                const paint = async locator => locator.evaluate(node => {
                    const properties = ['color', 'backgroundColor', 'borderColor', 'borderWidth', 'borderRadius', 'width', 'height', 'padding', 'gap', 'opacity', 'outline', 'outlineOffset', 'boxShadow', 'transform', 'transition'];
                    const style = element => Object.fromEntries(properties.map(key => [key, getComputedStyle(element)[key]]));
                    return { text: node.textContent.trim(), disabled: node.matches(':disabled'), style: style(node),
                        icons: [...node.querySelectorAll('svg')].map(icon => ({ style: style(icon), paths: icon.innerHTML, stroke: getComputedStyle(icon).stroke, fill: getComputedStyle(icon).fill })) };
                });
                const measured = {};
                await open('/preview?screen=overview');
                for (const label of ['Primary action', 'Secondary', 'Text link action', 'Delete', 'Disabled', 'Open', 'Edit', 'More actions']) {
                    const control = page.getByRole('button', { name: label, exact: true });
                    assert.equal(await control.count(), 1, label);
                    await page.mouse.move(0, 0); await control.evaluate(node => node.blur());
                    const states = { rest: await paint(control) };
                    if (await control.isEnabled()) {
                        await control.hover(); states.hover = await paint(control);
                        await page.mouse.move(0, 0); await page.keyboard.press('Tab'); await control.focus(); states.focus = await paint(control);
                        await control.hover(); await page.mouse.down(); states.pressed = await paint(control);
                        await page.mouse.move(0, 0); await page.mouse.up();
                    }
                    measured[label] = states;
                }
                // Controls inside the refined components must retain their own foregrounds.
                for (const screen of ['course', 'assignment']) {
                    await open('/preview?screen=' + screen);
                    const names = screen === 'course' ? ['Start diagnostic', 'Skip and start from the beginning'] : ['Choose a file'];
                    for (const name of names) measured[screen + ':' + name] = await paint(page.getByRole(name === 'Start diagnostic' ? 'link' : 'button', { name, exact: true }));
                }
                if (width < 900) {
                    await page.getByRole('button', { name: 'Toggle navigation', exact: true }).click();
                    measured.themeSelection = await paint(page.getByRole('radiogroup', { name: 'Theme', exact: true }).locator('[aria-checked="true"]'));
                } else {
                    await page.getByRole('button', { name: /^Theme:/ }).click();
                    measured.themeSelection = await paint(page.locator('[role="menuitemradio"][aria-checked="true"]'));
                }
                await page.keyboard.press('Escape');
                return measured;
            });
            await run(`PR359 icon policy ${width}px ${preference}`, width, preference, 'Learner', async ({ page, api, open }) => {
                const measured = [];
                const check = async (locator, textSelector, role, name) => {
                    assert.equal(await locator.count(), 1, name);
                    for (const forced of engine === 'chromium' ? [false, true] : [false]) {
                        await page.emulateMedia({ forcedColors: forced ? 'active' : 'none' });
                        const foreground = forced ? 'CanvasText' : `var(--mui-palette-roles-${role})`;
                        // Observe scheme/inherited-style completion, rather than sampling a transition
                        // between the route's first heading and its final theme paint.
                        await page.waitForFunction(({ node, textSelector, foreground }) => {
                            const probe = document.createElement('span'); probe.style.color = foreground; document.body.append(probe);
                            const expected = getComputedStyle(probe).color; probe.remove();
                            return getComputedStyle(node.querySelector(':scope > svg')).color === expected
                                && getComputedStyle(node.querySelector(textSelector)).color === expected;
                        }, { node: await locator.elementHandle(), textSelector, foreground });
                        const value = await locator.evaluate((node, { textSelector, foreground, name, forced }) => {
                            const icon = node.querySelector(':scope > svg'), text = node.querySelector(textSelector);
                            if (!icon || !text) throw new Error(name + ': expected icon and associated text');
                            const probe = document.createElement('span'); probe.style.color = foreground; document.body.append(probe);
                            const expected = getComputedStyle(probe).color; probe.remove();
                            const luminance = color => {
                                const c = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
                                return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
                            };
                            let ground = node;
                            while (ground && getComputedStyle(ground).backgroundColor === 'rgba(0, 0, 0, 0)') ground = ground.parentElement;
                            const fg = luminance(getComputedStyle(icon).color), bg = luminance(getComputedStyle(ground).backgroundColor);
                            return { name, forced, icon: getComputedStyle(icon).color, text: getComputedStyle(text).color, expected,
                                contrast: (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05), stroke: getComputedStyle(icon).stroke };
                        }, { textSelector, foreground, name, forced });
                        assert.equal(value.icon, value.text, name + ': associated foreground ' + JSON.stringify(value));
                        assert.equal(value.icon, value.expected, name + ': owned role');
                        assert.equal(value.stroke, value.icon, name + ': currentColor stroke');
                        assert(value.contrast >= 4.5, JSON.stringify(value)); measured.push(value);
                    }
                    await page.emulateMedia({ forcedColors: 'none' });
                };
                const capture = async family => {
                    if (width === 1440 && preference !== 'system') await page.screenshot({ path: path.join(dir, `icon-${family}-${preference}.png`), fullPage: true });
                };
                await open(`/courses/${api.ids.course}/learn`);
                await page.getByRole('heading', { name: 'Take a short placement diagnostic' }).waitFor();
                await check(page.locator('section[aria-labelledby="placement-title"]'), 'h2', 'text-primary', 'Production placement');
                await capture('placement');
                await open('/preview?screen=course');
                await check(page.locator('section[aria-labelledby="placement-title"]'), 'h2', 'text-primary', 'Preview placement');
                await open('/preview?screen=lesson&item=l7');
                const note = page.locator('main article p').filter({ hasText: 'This is called an off-by-one mistake.' }).locator('..');
                await check(note, ':scope > p', 'text-primary', 'Lesson note');
                await capture('lesson-note');
                await open('/preview?screen=assignment');
                await check(page.locator('main [role="note"]').first(), 'p', 'text-strongSecondary', 'Contract note');
                await page.locator('input[type="file"]').setInputFiles({ name: 'icon-policy.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nsynthetic') });
                const accepted = page.getByRole('status').filter({ hasText: 'icon-policy.pdf' });
                await accepted.getByText('Sample: not uploaded.').waitFor();
                await check(accepted.locator(':scope > div'), 'p', 'text-primary', 'Accepted upload');
                await capture('accepted');
                await open(`/courses/${api.ids.course}/assignments/${api.ids.assignment}`);
                await page.locator('input[type="file"]').setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('synthetic') });
                const rejected = page.getByRole('status').filter({ hasText: 'Choose a non-empty PDF or ZIP file.' });
                await rejected.waitFor();
                await check(rejected.locator(':scope > div'), 'p', 'text-primary', 'Rejected upload');
                if (preference === 'system') {
                    for (const colorScheme of ['light', 'dark']) {
                        await page.emulateMedia({ colorScheme });
                        await page.waitForFunction(scheme => document.documentElement.dataset.colorScheme === scheme, colorScheme);
                        await check(rejected.locator(':scope > div'), 'p', 'text-primary', 'System follows ' + colorScheme);
                    }
                }
                assert(!api.requests.some(request => request.method === 'POST' && request.path.includes('submissions')), 'invalid selection never uploads');
                await noOverflow(page);
                await page.screenshot({ path: path.join(dir, `icon-policy-${width}-${preference}.png`), fullPage: true });
                return measured;
            }, { placement: true, recommendedPractice: false });
        }
        // Supplementary F16–F26 cases. A "|" separated filter selects related deltas without the full historical run.
        for (const preference of ['light', 'dark', 'system']) await run('PR359 delta quoted links ' + preference, 900, preference, 'Learner', async ({ page, api, open }) => {
            api.lesson.contentMarkdown = '[Ordinary link](/courses)\n\n> [Quoted link](/courses)\n>\n> > [Nested quote link](/courses)';
            await open(`/courses/${api.ids.course}/lessons/${api.ids.lesson}`);
            const markdown = page.locator('main article [data-markdown="lesson"]').first();
            await markdown.getByRole('link', { name: 'Nested quote link', exact: true }).waitFor();
            const paint = await markdown.evaluate(node => {
                const role = value => {
                    const probe = document.createElement('span'); probe.style.color = value; document.body.append(probe);
                    const color = getComputedStyle(probe).color; probe.remove(); return color;
                };
                const ordinary = role('var(--mui-palette-roles-accent-link)'), tinted = role('var(--mui-palette-roles-accent-linkOnTint)');
                const luminance = value => {
                    const channels = value.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
                    return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
                };
                return [...node.querySelectorAll('a')].map(link => {
                    const color = getComputedStyle(link).color, quote = link.closest('blockquote');
                    const fg = luminance(color), bg = quote ? luminance(getComputedStyle(quote).backgroundColor) : null;
                    return { text: link.textContent, color, expected: quote ? tinted : ordinary, contrast: bg === null ? null : (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05) };
                });
            });
            assert.equal(paint.length, 3);
            for (const link of paint) { assert.equal(link.color, link.expected, JSON.stringify(link)); if (link.contrast !== null) assert(link.contrast >= 4.5, JSON.stringify(link)); }
            await noOverflow(page); await page.screenshot({ path: path.join(dir, 'delta-quoted-links-' + preference + '.png'), fullPage: true }); return paint;
        });
        for (const preference of ['light','dark','system']) await run('PR359 supplementary table links ' + preference,1440,preference,'Administrator',async({page,open})=>{
            await open('/admin'); const link=page.getByRole('button',{name:'Introduction to Programming',exact:true});
            await link.waitFor(); const row=page.locator('tr').filter({has:link}); await row.hover({position:{x:500,y:20}});
            await page.waitForFunction(()=>{
                const row=[...document.querySelectorAll('tbody tr')].find(n=>n.textContent.includes('Introduction to Programming'));
                if(!row)return false; const probe=document.createElement('span');probe.style.backgroundColor='var(--mui-palette-roles-bg-rowHover)';document.body.append(probe);
                const expected=getComputedStyle(probe).backgroundColor;probe.remove();return getComputedStyle(row).backgroundColor===expected;
            });
            const paint=await link.evaluate(node=>{
                const probe=document.createElement('span');probe.style.color='var(--mui-palette-roles-accent-linkOnTint)';document.body.append(probe);
                const expected=getComputedStyle(probe).color;probe.remove();
                return {actual:getComputedStyle(node).color,expected,ground:getComputedStyle(node.closest('tr')).backgroundColor};
            });
            assert.equal(paint.actual,paint.expected,'table-row hover supplies the same readable link role as selected/tinted grounds');
            return paint;
        });
        // Real shared consumers with controlled, decoded responses; never change the sample datasets.
        const courseKinds = ['python', 'typescript', 'c', 'cpp', 'csharp', 'java', 'javascript', 'sql'];
        const courseTitles = ['Python Fundamentals', 'TypeScript Basics', 'C Programming', 'C++ Fundamentals', 'C# Fundamentals', 'Java Fundamentals', 'JavaScript Fundamentals', 'SQL Fundamentals'];
        const inspectCourseMarks = async (locator, expected, size) => {
            assert.deepEqual(await locator.evaluateAll(nodes => nodes.map(node => node.dataset.courseMark)), expected);
            await locator.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
            const measurements = await locator.evaluateAll(async nodes => Promise.all(nodes.map(async node => {
                const image = node.querySelector('img'), box = node.getBoundingClientRect(), rendered = image.getBoundingClientRect();
                const source = new DOMParser().parseFromString(await (await fetch(image.src)).text(), 'image/svg+xml').documentElement;
                source.style.cssText = 'position:absolute;opacity:0;pointer-events:none'; document.body.append(source);
                const art = source.getBBox(), view = source.viewBox.baseVal;
                const visible = { x: rendered.x - box.x + (art.x - view.x) / view.width * rendered.width,
                    y: rendered.y - box.y + (art.y - view.y) / view.height * rendered.height,
                    width: art.width / view.width * rendered.width, height: art.height / view.height * rendered.height };
                const aspect = view.width / view.height; source.remove();
                return { kind: node.dataset.courseMark, size: box.width, height: box.height, visible, aspect,
                    imageAspect: rendered.width / rendered.height, background: getComputedStyle(node).backgroundColor,
                    radius: getComputedStyle(node).borderRadius, filter: getComputedStyle(image).filter,
                    hidden: node.getAttribute('aria-hidden'), alt: image.getAttribute('alt') };
            })));
            assert.equal(new Set(measurements.map(mark => mark.background)).size, 1, 'one shared neutral container');
            for (const mark of measurements) {
                near(mark.size, size, 'container width'); near(mark.height, size, 'container height');
                assert.equal(mark.hidden, 'true'); assert.equal(mark.alt, ''); assert.equal(mark.filter, 'none');
                assert(Math.abs(mark.imageAspect - mark.aspect) < .001, 'original artwork proportions');
                // Python's existing registry deliberately excludes its soft shadow from optical bounds.
                if (mark.kind === 'python') continue;
                const art = mark.visible, scale = ['typescript', 'javascript'].includes(mark.kind) ? .56 : .66;
                assert(Math.abs(art.x + art.width / 2 - size / 2) < .05, `${mark.kind}: visible horizontal centring`);
                assert(Math.abs(art.y + art.height / 2 - size / 2) < .05, `${mark.kind}: visible vertical centring`);
                assert(Math.abs(Math.max(art.width, art.height) - size * scale) < .05, `${mark.kind}: optical size`);
                assert(art.x >= 0 && art.y >= 0 && art.x + art.width <= size && art.y + art.height <= size, 'visible artwork stays unclipped');
            }
            return measurements;
        };
        for (const preference of ['light', 'dark', 'system']) for (const width of [320, 1440]) for (const role of [null, 'Learner', 'Instructor']) {
            await run(`PR366 CourseMark consumers ${role ?? 'public'} ${width}px ${preference}`, width, preference, role, async ({ page, api, open }) => {
                let detailTitle = courseTitles[0];
                await page.route(url => ['/api/courses', '/api/me/courses', '/api/instructor/courses', '/api/courses/' + api.ids.course].includes(url.pathname), route => api.handle({
                    request: () => route.request(), fulfill: response => {
                        const value = JSON.parse(response.body);
                        if (Array.isArray(value.content)) {
                            const template = value.content[0]; assert(template, 'fixture must supply the real response shape');
                            value.content = courseTitles.map((title, index) => ({ ...template, title, description: 'Programming practice.',
                                id: index === 0 ? api.ids.course : '00000000-0000-4000-8097-' + String(index).padStart(12, '0') }));
                            value.totalElements = courseTitles.length; value.totalPages = 1;
                        } else value.title = detailTitle;
                        return route.fulfill({ ...response, body: JSON.stringify(value) });
                    },
                }));
                const measurements = [];
                await open(role === 'Instructor' ? '/teach' : role === 'Learner' ? '/my-courses' : '/courses');
                await page.locator('main [data-course-mark="sql"]').waitFor();
                measurements.push(await inspectCourseMarks(page.locator('main [data-course-mark]'), courseKinds, 48));
                if (role === 'Learner') {
                    await open('/home'); await page.locator('[aria-label="Your active courses"] [data-course-mark="sql"]').waitFor();
                    measurements.push(await inspectCourseMarks(page.locator('[aria-label="Your active courses"] [data-course-mark]'), courseKinds, 32));
                } else if (role === null) {
                    for (const kind of ['csharp', 'java', 'javascript', 'sql']) {
                        detailTitle = courseTitles[courseKinds.indexOf(kind)]; await open('/courses/' + api.ids.course);
                        await page.locator(`main [data-course-mark="${kind}"]`).waitFor();
                        measurements.push(await inspectCourseMarks(page.locator('main [data-course-mark]'), [kind], 32));
                    }
                }
                await noOverflow(page);
                await page.screenshot({ path: path.join(dir, `pr366-coursemark-${role ?? 'public'}-${width}-${preference}.png`), fullPage: true });
                return measurements;
            });
        }
        for (const preference of ['light', 'dark', 'system']) await run(`PR366 CourseMark preview ${preference}`, 1440, preference, null, async ({ page, open }) => {
            await open('/preview'); const samples = page.locator('[aria-label="Course mark samples"]'); await samples.waitFor();
            for (const [index, size] of [[0, 48], [1, 32]]) {
                const selector = `li > [data-course-mark]:nth-child(${index + 1}):has(img)`;
                await inspectCourseMarks(samples.locator(selector), ['python', 'typescript', 'c', 'cpp', 'csharp'], size);
            }
            await samples.screenshot({ path: path.join(dir, `pr366-coursemark-preview-${preference}.png`) });
            return noOverflow(page);
        });
        for (const preference of ['light', 'dark', 'system']) await run('PR359 supplementary Course Marks ' + preference, 1440, preference, null, async ({ page, api, open }) => {
            const titles = ['Python Fundamentals','TypeScript Basics','C Pointers and Memory Management','C++ Fundamentals','C# Fundamentals','Algorithms',
                'Go Web Development','Python and Go Web Development','Go HTTP APIs','Python on the go','Python and go deeper into loops','C++17 Fundamentals',
                'Java/SQL Fundamentals','SQL/Java Fundamentals','PL SQL Programming','PL / SQL','PL/ SQL','PL /SQL'];
            await page.route(url => url.pathname === '/api/courses', route => api.handle({
                request: () => route.request(), fulfill: response => {
                    const value = JSON.parse(response.body), template = value.content[0];
                    value.content = titles.map((title, index) => ({ ...template, title, ...(index >= 6 ? { description: 'Python examples.' } : {}), id: '00000000-0000-4000-8000-' + String(index + 1).padStart(12, '0') }));
                    value.totalElements = titles.length; value.totalPages = 1;
                    return route.fulfill({ ...response, body: JSON.stringify(value) });
                },
            }));
            await open('/courses'); await page.locator('[data-course-mark="cpp"]').waitFor();
            assert.deepEqual(await page.locator('[data-course-mark]').evaluateAll(nodes => nodes.map(node => node.dataset.courseMark)), ['python','typescript','c','cpp','csharp','generic',
                'generic','generic','generic','python','python','generic','generic','generic','generic','generic','generic','generic']);
            await page.waitForFunction(() => [...document.querySelectorAll('[data-course-mark] img')].every(img => img.complete && img.naturalWidth > 0));
            const optical = await page.locator('[data-course-mark]').evaluateAll(nodes => nodes.map(node => {
                const r = node.getBoundingClientRect(), img = node.querySelector('img'), art = img?.getBoundingClientRect();
                return { size: r.width, height: r.height, background: getComputedStyle(node).backgroundColor,
                    radius: getComputedStyle(node).borderRadius, loaded: !img || img.complete && img.naturalWidth > 0,
                    art: art && { x: art.x-r.x, y: art.y-r.y, width: art.width, height: art.height } };
            }));
            assert(optical.every(mark => mark.size === 48 && mark.height === 48 && mark.radius === '16px' && mark.loaded));
            assert.equal(new Set(optical.map(mark => mark.background)).size, 1);
            const cBounds = await page.locator('[data-course-mark="c"] img').evaluate(async img => {
                const documentSvg = new DOMParser().parseFromString(await (await fetch(img.src)).text(), 'image/svg+xml').documentElement;
                documentSvg.style.cssText = 'position:absolute;opacity:0;pointer-events:none'; document.body.append(documentSvg);
                const bounds = documentSvg.getBBox();
                const value = { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, paths: documentSvg.querySelectorAll('path').length };
                documentSvg.remove(); return value;
            });
            assert.equal(cBounds.paths, 3, 'the pinned C asset has two blue hexagon faces and a white C');
            const c = optical[2].art, cpp = optical[3].art;
            const visibleC = { x: c.x + cBounds.x / 128 * c.width, y: c.y + cBounds.y / 128 * c.height,
                width: cBounds.width / 128 * c.width, height: cBounds.height / 128 * c.height };
            near(visibleC.x + visibleC.width / 2, 24, 'C artwork horizontal centre');
            near(visibleC.y + visibleC.height / 2, 24, 'C artwork vertical centre');
            near(visibleC.height, cpp.height, 'C and C++ have the same visible optical height');
            await page.screenshot({ path: path.join(dir, 'supplementary-course-marks-' + preference + '.png'), fullPage: true });
            let detailTitle = 'C++ Fundamentals';
            await page.route(url => url.pathname === '/api/courses/' + api.ids.course, route => api.handle({
                request: () => route.request(), fulfill: response => {
                    const value = JSON.parse(response.body); value.title = detailTitle;
                    return route.fulfill({ ...response, body: JSON.stringify(value) });
                },
            }));
            await open('/courses/' + api.ids.course);
            const compact = page.locator('[data-course-mark="cpp"]'); await compact.waitFor();
            assert.equal(await compact.evaluate(node => node.getBoundingClientRect().width), 32);
            detailTitle = 'C Pointers and Memory Management';
            await open('/courses/' + api.ids.course);
            const compactC = page.locator('[data-course-mark="c"]'); await compactC.waitFor();
            assert.equal(await compactC.evaluate(node => node.getBoundingClientRect().width), 32);
            await noOverflow(page); return optical;
        });
        for (const [role, route, preference] of [[null,'/courses','light'], ['Learner','/home','dark'], ['Instructor','/teach','light'], ['Administrator','/admin','system']]) {
            await run('PR359 supplementary foreground ' + (role || 'Public'), 1440, preference, role, async ({ page, open }) => {
                await open(route);
                await page.getByText(role === 'Administrator' ? 'Joined learners by course' : 'Introduction to Programming', { exact: true }).first().waitFor();
                const inventory = await page.evaluate(() => {
                    const rgb = value => value.match(/[\d.]+/g)?.map(Number) ?? [], luminance = values => {
                        const c = values.slice(0,3).map(v => v/255).map(v => v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
                        return .2126*c[0]+.7152*c[1]+.0722*c[2];
                    };
                    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), failures = []; let checked = 0, node;
                    while (node = walker.nextNode()) {
                        if (!node.textContent.trim()) continue;
                        const element = node.parentElement;
                        if (!element || element.closest('script,style,svg,pre,code,.cm-visually-hidden,.cm-skip-link,[aria-hidden="true"],.Mui-disabled,[aria-disabled="true"]')) continue;
                        const css = getComputedStyle(element), range = document.createRange(); range.selectNodeContents(node);
                        if (!range.getBoundingClientRect().width || css.visibility !== 'visible') continue;
                        let ancestor=element, ground;
                        while (ancestor) { const value=rgb(getComputedStyle(ancestor).backgroundColor); if (value.length === 3 || value[3] === 1) { ground=value; break; } ancestor=ancestor.parentElement; }
                        if (!ground) continue;
                        const fg=luminance(rgb(css.color)), bg=luminance(ground), ratio=(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
                        const large=Number.parseFloat(css.fontSize)>=24 || Number.parseFloat(css.fontSize)>=18.66 && Number(css.fontWeight)>=700;
                        checked++; if (ratio < (large?3:4.5)) failures.push({ text:node.textContent.trim().slice(0,90), color:css.color, ratio });
                    }
                    return { checked, failures };
                });
                assert(inventory.checked > 10, JSON.stringify(inventory)); assert.deepEqual(inventory.failures, [], 'painted normal text uses readable roles');
                await page.screenshot({ path: path.join(dir, 'supplementary-foreground-' + (role || 'public') + '.png'), fullPage: true });
                return inventory;
            });
        }
        for (const preference of ['light', 'dark', 'system']) await run('PR359 supplementary Theme ' + preference, 320, preference, null, async ({ page, open }) => {
            await open('/login');
            const trigger = page.getByRole('button', { name: /^Theme:/ });
            await trigger.focus(); await trigger.press('Enter');
            const items = page.getByRole('menuitemradio'), selected = page.locator('[role="menuitemradio"][aria-checked="true"]');
            assert.equal(await items.count(), 3);
            assert.equal(await page.locator('[role="menu"] hr').count(), 1);
            await page.keyboard.press('ArrowDown'); await page.keyboard.press('End'); await page.keyboard.press('Home');
            await page.keyboard.press('d'); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Dark');
            await page.keyboard.press('Enter'); assert.equal(await selected.textContent(), 'Dark');
            // Remove keyboard-focus paint to measure the resting selection separately.
            await trigger.focus();
            await page.waitForFunction(() => getComputedStyle(document.querySelector('[role="menuitemradio"][aria-checked="true"]')).backgroundColor === 'rgba(0, 0, 0, 0)');
            const rest = await selected.evaluate(node => ({ background: getComputedStyle(node).backgroundColor, weight: getComputedStyle(node).fontWeight,
                color: getComputedStyle(node).color, leading: getComputedStyle(node.querySelector('.MuiListItemIcon-root svg')).color,
                expectedLeading: getComputedStyle(node.querySelector('.MuiListItemIcon-root')).color, trailing: getComputedStyle(node.querySelector(':scope > svg')).color }));
            assert.equal(rest.background, 'rgba(0, 0, 0, 0)'); assert.equal(rest.weight, '600');
            assert.equal(rest.leading, rest.expectedLeading, 'leading icon follows the shared Account/Profile slot');
            assert.equal(rest.trailing, rest.color, 'selected check retains label foreground');
            await selected.hover();
            await page.waitForFunction(() => getComputedStyle(document.querySelector('[role="menuitemradio"][aria-checked="true"]')).backgroundColor !== 'rgba(0, 0, 0, 0)');
            const menu = await page.getByRole('menu', { name: 'Theme', exact: true }).boundingBox();
            assert(menu.x >= 8 && menu.x + menu.width <= 312, JSON.stringify(menu));
            await page.screenshot({ path: path.join(dir, 'supplementary-theme-' + preference + '.png') });
            await selected.focus(); await page.keyboard.press('Escape'); assert(await trigger.evaluate(node => node === document.activeElement));
            return rest;
        });
        for (const preference of ['light', 'dark', 'system']) await run('PR359 supplementary inbox ' + preference, 390, preference, 'Learner', async ({ page, api, open }) => {
            api.base.state.notifications = [
                { id: api.ids.skill, type: 'CONTENT', destination: { kind: 'COURSE', courseId: api.ids.course, resourceId: null }, message: 'New content is available.', createdAt: '2026-12-03T08:00:00Z', read: false },
                { id: api.ids.quiz, type: 'RESULT', destination: { kind: 'QUIZ_RESULT', courseId: api.ids.course, resourceId: api.ids.attempt, quizId: api.ids.quiz }, message: 'Your quiz result is ready.', createdAt: '2026-12-03T07:00:00Z', read: true },
            ];
            await open('/notifications');
            const unread = page.locator('[data-notification-read="false"]'), read = page.locator('[data-notification-read="true"]');
            await unread.waitFor(); await read.waitFor();
            assert.equal(await unread.locator('[data-notification-unread]').count(), 1); assert.equal(await read.locator('[data-notification-unread]').count(), 0);
            assert((await unread.locator('h3').ariaSnapshot()).includes('Unread')); assert((await read.locator('h3').ariaSnapshot()).includes('Read'));
            assert.equal(await unread.getByRole('button', { name: 'Mark as read', exact: true }).count(), 1);
            const before = api.base.state.notifications.map(row => row.read);
            await unread.locator('h3').click(); assert.deepEqual(api.base.state.notifications.map(row => row.read), before, 'category is not a read mutation');
            if (engine === 'chromium') {
                await page.emulateMedia({ forcedColors: 'active' });
                const forced = await unread.locator('[data-notification-unread]').evaluate(node => ({ width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height,
                    background: getComputedStyle(node).backgroundColor, border: getComputedStyle(node).borderTopWidth }));
                assert.equal(forced.width, 8); assert.equal(forced.height, 8); assert.notEqual(forced.background, 'rgba(0, 0, 0, 0)');
                assert(Number.parseFloat(forced.border) > 0, 'forced colours retain a real boundary');
            }
            await noOverflow(page); await page.screenshot({ path: path.join(dir, 'supplementary-inbox-' + preference + '.png'), fullPage: true });
            return { state: before };
        });
        for (const [width, preference, long] of [[1920, 'light', false], [390, 'dark', true], [900, 'system', false]]) {
            await run('PR359 supplementary Lesson Alert ' + width + ' ' + preference, width, preference, 'Learner', async ({ page, api, open }) => {
                for (const endpoint of ['adaptive-guidance', 'mastery-map', 'practice-recommendation']) await page.route('**/' + endpoint, route => api.handle({
                    request: () => route.request(), fulfill: response => {
                        const value = JSON.parse(response.body);
                        if (endpoint === 'adaptive-guidance') value.lessons.forEach(lesson => { lesson.unmasteredPrerequisiteSkillIds = [api.ids.skill]; });
                        else if (endpoint === 'mastery-map') value.skills[0].name = long ? 'UnderstandingVariableScopeAndLifetime'.repeat(3) : 'Variables';
                        else if (value.recommendation) value.recommendation.skillName = long ? 'UnderstandingVariableScopeAndLifetime'.repeat(3) : 'Variables';
                        return route.fulfill({ ...response, body: JSON.stringify(value) });
                    },
                }));
                await open('/courses/' + api.ids.course + '/lessons/' + api.ids.lesson);
                const warning = page.getByRole('alert').filter({ hasText: "You haven't mastered" }); await warning.waitFor();
                const aside = page.getByRole('complementary', { name: 'Lesson details', exact: true });
                await aside.getByText('Mastery states reflect the latest submitted quiz evidence for each skill.', { exact: true }).waitFor();
                assert((await aside.textContent()).includes('Mastery states reflect the latest submitted quiz evidence for each skill.'));
                const headings = [];
                for (const title of ['Skills in this lesson', 'Up next']) {
                    const heading = aside.getByRole('heading', { name: title, level: 2, exact: true });
                    assert.equal(await heading.count(), 1, title + ' is a semantic peer heading');
                    const size = await heading.evaluate(node => getComputedStyle(node).fontSize);
                    assert.equal(size, '18px'); headings.push({ title, size });
                }
                const geometry = await warning.evaluate(node => {
                    const message = node.querySelector('.MuiAlert-message'), icon = node.querySelector('.MuiAlert-icon svg'), close = node.querySelector('.cm-alert-dismiss');
                    const firstText = document.createTreeWalker(message, NodeFilter.SHOW_TEXT).nextNode(), range = document.createRange();
                    range.selectNodeContents(firstText); const text = range.getClientRects()[0], glyph = icon.getBoundingClientRect(), dismiss = close.getBoundingClientRect();
                    return { firstLine: text.y + text.height / 2, icon: glyph.y + glyph.height / 2, dismiss: dismiss.y + dismiss.height / 2,
                        closeWidth: dismiss.width, closeHeight: dismiss.height, foreground: getComputedStyle(icon).color, textColor: getComputedStyle(node).color,
                        lines: message.getBoundingClientRect().height, lineHeight: getComputedStyle(message).lineHeight };
                });
                assert(Math.abs(geometry.icon - geometry.firstLine) < 4, JSON.stringify(geometry));
                if (!long && width === 1920) assert(Math.abs(geometry.dismiss - geometry.firstLine) < 4, JSON.stringify(geometry));
                assert.equal(geometry.foreground, geometry.textColor); assert(geometry.closeWidth >= 44 && geometry.closeHeight >= 44);
                const close = warning.getByRole('button', { name: 'Close', exact: true }); await close.hover();
                assert.equal(await close.evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)');
                await page.mouse.down();
                assert.equal(await close.evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)', 'pressed dismiss stays transparent');
                await page.mouse.move(0,0); await page.mouse.up();
                await close.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
                assert(await close.evaluate(node => node === document.activeElement));
                assert.notEqual(await close.evaluate(node => getComputedStyle(node).outlineStyle), 'none');
                if (engine === 'chromium') {
                    await page.emulateMedia({ forcedColors: 'active' });
                    const focus = await close.evaluate(node => ({ width:getComputedStyle(node).outlineWidth, style:getComputedStyle(node).outlineStyle }));
                    assert(Number.parseFloat(focus.width) >= 2 && focus.style !== 'none');
                }
                await noOverflow(page);
                assert((await aside.locator('a').first().getAttribute('href')).includes('/mastery?skill=' + api.ids.skill));
                await page.screenshot({ path: path.join(dir, 'supplementary-lesson-' + width + '.png'), fullPage: true });
                await close.press('Enter'); await warning.waitFor({ state: 'detached' });
                assert(await page.locator('#lesson-title').evaluate(node => node === document.activeElement), 'dismiss returns focused action to the reader heading');
                await noOverflow(page); return { geometry, headings };
            });
        }
        for (const [width, preference, scale] of [[900,'light',1],[390,'dark',2]]) await run('PR359 supplementary titled feedback ' + width, width, preference, null, async ({ page }) => {
            await page.goto(new URL('/preview',baseUrl).href);
            const alert=page.locator('.MuiAlert-root').filter({has:page.getByText('Information with a title',{exact:true})});
            await alert.waitFor(); await page.evaluate(scale => { document.documentElement.style.fontSize = String(scale*100)+'%'; }, scale);
            await alert.scrollIntoViewIfNeeded();
            const geometry=await alert.evaluate(node=>{
                const title=node.querySelector('.MuiAlertTitle-root'),range=document.createRange();range.selectNodeContents(title);
                const first=range.getClientRects()[0],icon=node.querySelector('.MuiAlert-icon svg').getBoundingClientRect();
                return {firstLine:first.y+first.height/2,icon:icon.y+icon.height/2,message:node.querySelector('.MuiAlert-message').getBoundingClientRect().height,font:Number.parseFloat(getComputedStyle(title).fontSize)};
            });
            assert(Math.abs(geometry.firstLine-geometry.icon)<geometry.font*.2,JSON.stringify(geometry)); // Scales with title ink metrics; never the whole message centre.
            const simple=page.getByRole('alert').filter({hasText:'Information alert.'});
            const line=await simple.evaluate(node=>{
                const message=node.querySelector('.MuiAlert-message'),range=document.createRange();range.selectNodeContents(message);
                const first=range.getClientRects()[0],icon=node.querySelector('.MuiAlert-icon svg').getBoundingClientRect();
                return {firstLine:first.y+first.height/2,icon:icon.y+icon.height/2,font:Number.parseFloat(getComputedStyle(message).fontSize)};
            });
            assert(Math.abs(line.firstLine-line.icon)<line.font*.2,JSON.stringify(line));
            await noOverflow(page); await page.screenshot({path:path.join(dir,'supplementary-titled-'+width+'.png'),fullPage:true});
            return {geometry,line,scale};
        });
        for (const preference of ['light', 'dark', 'system']) for (const width of [390, 1440]) await run('PR359 supplementary illustrative process ' + width + ' ' + preference, width, preference, null, async ({ page, open, requests }) => {
            await open('/');
            const steps = page.getByRole('list', { name: 'How a course works', exact: true });
            await page.getByText('An example learning journey.', { exact: true }).waitFor();
            assert.deepEqual(await steps.locator('[data-node]').evaluateAll(nodes => nodes.map(node => node.dataset.node)), ['done','current','todo']);
            assert.equal(await steps.locator('button, a, input, [aria-current], [role="progressbar"]').count(), 0);
            assert.equal(await steps.locator('svg').count(), 1);
            assert.equal(await steps.locator('[data-path-line="solid"]').count(), 2);
            assert.equal(await steps.locator('[data-path-line="dashed"]').count(), 2);
            assert((await steps.textContent()).includes('eligible')); assert((await steps.textContent()).includes('adaptive-enabled'));
            await steps.scrollIntoViewIfNeeded(); await noOverflow(page);
            const edges = await steps.evaluate(node => {
                const items = [...node.querySelectorAll('li')];
                return items.slice(0, -1).map((item, index) => {
                    const outgoing = item.querySelector('[data-path-segment="outgoing"]'), incoming = items[index + 1].querySelector('[data-path-segment="incoming"]');
                    const a = outgoing.getBoundingClientRect(), b = incoming.getBoundingClientRect();
                    return { gap: b.top - a.bottom, alignment: b.x - a.x, outgoing: getComputedStyle(outgoing).background, incoming: getComputedStyle(incoming).background };
                });
            });
            for (const edge of edges) { near(edge.gap, 0, 'illustrative connector continuity'); near(edge.alignment, 0, 'illustrative connector alignment'); assert.equal(edge.outgoing, edge.incoming); }
            assert.deepEqual(requests, ['/api/auth/refresh'], 'the process illustration reads no learner progress');
            await page.getByRole('heading', { name: 'How a course works', exact: true }).locator('..').screenshot({ path: path.join(dir, 'supplementary-process-' + width + '-' + preference + '.png') });
            return { items: 3, illustrative: true, edges };
        });
        for (const preference of ['light', 'dark']) await run('PR359 supplementary AutoFill styling ' + preference, 900, preference, null, async ({ page, open }) => {
            await open('/login'); const input = page.locator('#login-password'); await input.fill('Synthetic password only 42');
            await page.getByRole('button', { name: 'Show password', exact: true }).click(); assert.equal(await input.getAttribute('type'), 'text');
            await page.getByRole('button', { name: 'Hide password', exact: true }).click(); assert.equal(await input.getAttribute('type'), 'password');
            assert.equal(await input.getAttribute('autocomplete'), 'current-password');
            if (engine !== 'chromium') return { nativeAutoFill: 'UNVERIFIED', interaction: 'manual synthetic editing only' };
            const cdp = await page.context().newCDPSession(page); await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
            const { root } = await cdp.send('DOM.getDocument'), { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#login-password' });
            await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['autofill'] });
            await page.waitForFunction(() => { const node = document.getElementById('login-password'); return getComputedStyle(node).boxShadow.includes(getComputedStyle(node.closest('.MuiOutlinedInput-root')).backgroundColor); });
            const paint = await input.evaluate(node => ({ input: getComputedStyle(node).boxShadow, foreground: getComputedStyle(node).webkitTextFillColor,
                frame: getComputedStyle(node.closest('.MuiOutlinedInput-root')).backgroundColor, expected: getComputedStyle(node.closest('main')).color }));
            assert(paint.input.includes(paint.frame), JSON.stringify(paint));
            assert.equal(paint.foreground, paint.expected);
            await page.screenshot({ path: path.join(dir, 'supplementary-autofill-simulated-' + preference + '.png') });
            await cdp.detach(); return { paint, nativeAutoFill: 'UNVERIFIED', evidence: 'Chromium forced pseudo-state only' };
        });
        if (engine === 'chromium') await run('PR359 audit delta OTP forced colours', 390, 'light', null, async ({ page, open }) => {
            await page.emulateMedia({ forcedColors: 'active' });
            await page.route('**/api/auth/registration-email-*', route => route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({
                message: 'If registration is available, a verification code will be sent. Check your inbox.', challenge: 'A'.repeat(43), retryAfterSeconds: 60 }) }));
            await open('/register');
            await page.locator('#register-displayName').fill('Synthetic learner'); await page.locator('#register-email').fill('synthetic@example.test');
            await page.locator('#register-password').fill('synthetic-password-123'); await page.locator('#register-confirm').fill('synthetic-password-123');
            await page.getByRole('button', { name: 'Send verification code', exact: true }).click();
            const code = page.locator('#register-code'); await code.fill('001234'); await code.press('ControlOrMeta+A');
            await page.waitForFunction(() => {
                const probe = document.createElement('span'); probe.style.cssText = 'background:Highlight;color:HighlightText;forced-color-adjust:none'; document.body.append(probe);
                const expected = getComputedStyle(probe), background = expected.backgroundColor, color = expected.color; probe.remove();
                const digits = [...document.querySelectorAll('[data-verification-digit]')];
                return digits.length === 6 && digits.map(node => node.textContent).join('') === '001234' && digits.every(node => getComputedStyle(node).visibility === 'visible' && Number(getComputedStyle(node).opacity) > 0 && node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0 && getComputedStyle(node).backgroundColor === background && getComputedStyle(node).color === color);
            });
            const selection = await page.locator('[data-verification-digit]').evaluateAll(nodes => {
                const probe = document.createElement('span'); probe.style.cssText = 'background:Highlight;color:HighlightText;forced-color-adjust:none'; document.body.append(probe);
                const expected = { background: getComputedStyle(probe).backgroundColor, color: getComputedStyle(probe).color }; probe.remove();
                return { active: matchMedia('(forced-colors: active)').matches, expected, digits: nodes.map(node => ({ text: node.textContent, visible: getComputedStyle(node).visibility === 'visible' && Number(getComputedStyle(node).opacity) > 0 && node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0, background: getComputedStyle(node).backgroundColor, color: getComputedStyle(node).color })) };
            });
            assert(selection.active); assert.equal(selection.digits.length, 6); assert.equal(selection.digits.map(digit => digit.text).join(''), '001234'); assert(selection.digits.every(digit => digit.visible && digit.background === selection.expected.background && digit.color === selection.expected.color), JSON.stringify(selection));
            await code.press('ArrowRight'); assert.equal(await code.evaluate(node => node.selectionStart), 6);
            assert.equal(await page.locator('[data-verification-caret]').count(), 1);
            await checkCodeFocus(page, 5);
            await page.screenshot({ path: path.join(dir, 'PR359-audit-OTP-forced-colours.png'), fullPage: true });
            return selection;
        });
        for (const preference of ['light', 'dark', 'system']) await run(`PR359 audit delta Lesson feedback ${preference}`, 1440, preference, 'Learner', async ({ page, api, open }) => {
            await open(`/courses/${api.ids.course}/lessons/${api.ids.lesson}`);
            const alert = page.getByRole('alert').filter({ hasText: 'Recommended review.' }); await alert.waitFor();
            const foreground = await alert.evaluate(node => ({ icon: getComputedStyle(node.querySelector('.MuiAlert-icon')).color, text: getComputedStyle(node).color }));
            assert.equal(foreground.icon, foreground.text, 'custom Lesson feedback shares the common Alert foreground');
            return foreground;
        });
        await run('PR359 Theme document scroll stability', 1440, 'system', 'Learner', async ({ page, api, open }) => {
            api.lesson.contentMarkdown += '\n\n' + 'Read each step and explain the result.\n\n'.repeat(180);
            await open(`/courses/${api.ids.course}/lessons/${api.ids.lesson}`);
            const trigger = page.getByRole('button', { name: /^Theme:/ });
            await trigger.click();
            await page.getByRole('menu', { name: 'Theme', exact: true }).waitFor();
            await page.waitForFunction(() => {
                const menu = document.querySelector('[role="menu"][aria-label="Theme"]'), button = document.querySelector('[data-theme-control="button"]');
                return menu && button && Math.abs(menu.parentElement.parentElement.getBoundingClientRect().top - button.getBoundingClientRect().bottom - 8) < 2;
            });
            await page.evaluate(() => {
                window.__themeScroll = { done: false, samples: [] };
                const tick = () => {
                    const menu = document.querySelector('[role="menu"][aria-label="Theme"]'), button = document.querySelector('[data-theme-control="button"]');
                    const popup = menu.parentElement.parentElement.getBoundingClientRect(), anchor = button.getBoundingClientRect();
                    window.__themeScroll.samples.push({ y: scrollY, gap: popup.top - anchor.bottom, right: popup.right - anchor.right });
                    if (!window.__themeScroll.done) requestAnimationFrame(tick);
                };
                window.addEventListener('scrollend', () => { window.__themeScroll.done = true; }, { once: true });
                requestAnimationFrame(tick);
            });
            await page.mouse.move(700, 500); await page.mouse.wheel(0, 1000);
            await page.waitForFunction(() => window.__themeScroll.done && scrollY > 500);
            const samples = await page.evaluate(() => window.__themeScroll.samples);
            assert(samples.some(s => s.y > 0), 'sampled an actual document scroll');
            const deviation = Math.max(...samples.map(s => Math.abs(s.gap - 8)));
            assert(deviation < 2, `Theme popup follows its sticky trigger at every painted sample: ${JSON.stringify(samples)}`);
            assert(Math.max(...samples.map(s=>Math.abs(s.right)))<2,'workspace menu end-aligns to its trigger');
            await page.getByRole('menuitemradio', { name: 'Dark', exact: true }).click();
            assert.equal(await page.locator('html').getAttribute('data-color-scheme'), 'dark');
            await page.keyboard.press('Escape'); assert(await trigger.evaluate(node => node === document.activeElement));
            return { samples: samples.length, maximumAnchorDeviation: deviation };
        });
        for (const shell of ['auth','landing','focus']) for (const width of [320,900,1440]) {
            await run(`PR359 Theme ${shell} ${width}px`,width,'light',shell==='focus'?'Learner':null,async ({page,api,open,requests})=>{
                if(shell==='focus') {
                    await page.route(`**/api/courses/${api.ids.course}/quizzes/${api.ids.quiz}/attempts/${api.ids.attempt}`,route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
                        courseId:api.ids.course,quizId:api.ids.quiz,attemptId:api.ids.attempt,attemptNumber:1,startedAt:new Date(Date.now()-30000).toISOString(),expiresAt:new Date(Date.now()+270000).toISOString(),status:'active',
                        questions:[{questionId:api.ids.question,position:1,prompt:api.quiz.questions[0].question.prompt,kind:'single_choice',options:['The initial value','The updated value'],selectedOptions:[true,false]}]})}));
                }
                await open(shell==='auth'?'/login':shell==='landing'?'/':`/courses/${api.ids.course}/quizzes/${api.ids.quiz}/attempt?attemptId=${api.ids.attempt}`);
                if(shell==='focus') await page.locator('input[type="radio"]:checked').waitFor({state:'attached'});
                const before=requests.length,trigger=page.getByRole('button',{name:/^Theme:/});
                await trigger.click();const menu=page.getByRole('menu',{name:'Theme',exact:true});await menu.waitFor();
                await page.waitForFunction(()=>{
                    const m=document.querySelector('[role="menu"][aria-label="Theme"]'),b=document.querySelector('[data-theme-control="button"]');
                    if(!m||!b)return false;const popup=m.parentElement.parentElement,p=popup.getBoundingClientRect(),a=b.getBoundingClientRect();
                    const placement=popup.getAttribute('data-popper-placement')||'';
                    const left=Math.max(8,Math.min(placement.endsWith('-start')?a.left:a.right-p.width,innerWidth-p.width-8));
                    const top=placement.startsWith('top')?a.top-p.height-8:a.bottom+8;
                    return Math.abs(p.left-left)<2 && Math.abs(p.top-top)<2;
                });
                await page.getByRole('menuitemradio',{name:'Dark',exact:true}).click();
                assert.equal(await page.locator('html').getAttribute('data-color-scheme'),'dark');
                assert.equal(await trigger.getAttribute('aria-expanded'),'true','a choice keeps the non-modal menu open');
                await page.keyboard.press('Escape');assert(await trigger.evaluate(node=>node===document.activeElement));
                if(shell==='focus') assert.equal(await page.locator('input[type="radio"]:checked').count(),1,'theme selection retains the saved answer');
                assert.equal(requests.length,before,'Theme causes no API read or mutation');return noOverflow(page);
            });
        }
        for (const preference of ['light', 'dark', 'system']) for (const width of [320, 390, 900, 1440]) {
            await run(`PR359 verification ${width}px ${preference}`, width, preference, null, async ({ page, open }) => {
                await page.clock.install();
                const challenge='A'.repeat(43), message='If registration is available, a verification code will be sent. Check your inbox.';
                const proofFailure='Verification code is invalid or expired. Request a new code if needed.';
                let creates=0;
                await page.route('**/api/auth/registration-email-*', route => route.fulfill({status:202,contentType:'application/json',body:JSON.stringify({message,challenge,retryAfterSeconds:60})}));
                await page.route('**/api/auth/register', route => { creates++;return route.fulfill({status:400,contentType:'application/problem+json',body:JSON.stringify({type:'about:blank',title:'Bad Request',status:400,detail:proofFailure,instance:'/api/auth/register'})}); });
                await open('/register');
                await page.locator('#register-displayName').fill('Synthetic learner'); await page.locator('#register-email').fill('synthetic@example.test');
                await page.locator('#register-password').fill('synthetic-password-123'); await page.locator('#register-confirm').fill('synthetic-password-123');
                await page.getByRole('button',{name:'Send verification code',exact:true}).click();
                const code=page.locator('#register-code'); await code.waitFor();
                await page.getByRole('heading',{name:'Verify your email',exact:true}).waitFor();
                assert.equal(await page.locator('[data-verification-code] input').count(),1);
                await code.focus();
                await checkCodeFocus(page, 0);
                await code.press('Tab');
                await checkCodeFocus(page, -1);
                await page.keyboard.press('Shift+Tab');
                await checkCodeFocus(page, 0);
                assert.equal(await code.getAttribute('autocomplete'),'one-time-code'); assert.equal(await code.getAttribute('inputmode'),'numeric');
                await code.press('ControlOrMeta+A'); await page.keyboard.insertText('001234');
                assert.equal(await code.inputValue(),'001234'); assert.equal(creates,0,'six digits never submit automatically');
                await code.press('ArrowLeft'); assert.equal(await code.evaluate(node=>node.selectionStart),5,'native caret movement');
                await checkCodeFocus(page, 5);
                await code.press('ArrowLeft'); await checkCodeFocus(page, 4);
                await code.evaluate(node=>node.setSelectionRange(2,4)); await code.press('Backspace');
                assert.equal(await code.inputValue(),'0034'); await page.keyboard.insertText('12'); assert.equal(await code.inputValue(),'001234');
                const geometry=await code.evaluate(input=>{
                    const css=getComputedStyle(input), cell=input.closest('[data-verification-code]').querySelector('[aria-hidden="true"] > div').getBoundingClientRect();
                    return {scroll:input.scrollLeft,width:input.clientWidth,slot:cell.width,font:css.fontSize,spacing:css.letterSpacing,padding:css.paddingLeft};
                });
                assert.deepEqual(await page.locator('[data-verification-digit]').allTextContents(),'001234'.split(''),'all six rendered digits reflect the native value');
                await page.getByRole('button',{name:'Verify and create account',exact:true}).click();
                await page.getByRole('alert').waitFor(); assert.equal((await page.getByRole('alert').textContent()).trim(),proofFailure);
                await code.fill('000042'); assert.equal(await page.getByRole('alert').count(),0,'editing clears only code feedback');
                await page.clock.fastForward(60000);const resend=page.getByRole('button',{name:'Resend code',exact:true});await resend.focus();await resend.press('Enter');
                const acknowledgement = page.getByRole('status').filter({ hasText: "Request received. Delivery isn't confirmed." });
                await acknowledgement.waitFor(); assert.equal(await acknowledgement.count(), 1);
                assert.match(await acknowledgement.innerText(), /A new code may already have replaced this one\. Incorrect codes count toward the attempt limit\./);
                assert.equal(await acknowledgement.evaluate(node => Boolean(node.closest('.MuiAlert-root') || node.querySelector('.MuiAlert-root'))), false, 'resend acknowledgement is plain polite text');
                assert.equal(await code.inputValue(),'000042','generic acknowledgement preserves the current code');
                assert(await page.getByRole('button',{name:/^Resend code in/}).evaluate(node=>node===document.activeElement),'keyboard resend retains focus during its delay');
                assert.equal(await page.getByRole('link',{name:'reset your password',exact:true}).getAttribute('href'),'/forgot-password');
                await noOverflow(page); await page.screenshot({path:path.join(dir,`PR359-verification-${width}-${preference}.png`),fullPage:true});
                if([320,1440].includes(width)) {
                    await page.evaluate(async()=>{document.documentElement.style.fontSize='200%';await document.fonts.ready;});
                    await page.waitForFunction(()=>getComputedStyle(document.getElementById('register-code')).fontSize==='48px');
                    await noOverflow(page);
                    await code.focus(); await code.press('End');
                    const enlarged=await code.evaluate(node=>({scroll:node.scrollLeft,root:document.documentElement.scrollWidth,viewport:innerWidth,
                        field:node.clientWidth,container:node.closest('[data-verification-code]').clientWidth,font:getComputedStyle(node).fontSize,
                        spacing:getComputedStyle(node).letterSpacing,padding:getComputedStyle(node).paddingLeft,full:node.scrollWidth}));
                    assert.equal(enlarged.field,enlarged.container,'the sole native hit area fills its positions');
                    // Check the rendered positions, not the transparent native control's trailing tracking.
                    const positions=await page.locator('[data-verification-digit]').evaluateAll(nodes=>nodes.map(node=>{
                        const glyph=node.getBoundingClientRect(),slot=node.parentElement.getBoundingClientRect();
                        return {text:node.textContent,left:glyph.left,right:glyph.right,slotLeft:slot.left,slotRight:slot.right};
                    }));
                    assert.equal(positions.map(p=>p.text).join(''),'000042');
                    assert(positions.every(p=>p.left>=p.slotLeft && p.right<=p.slotRight),`all enlarged digits stay inside their slots: ${JSON.stringify(positions)}`);
                    assert.equal(await code.evaluate(node=>node.selectionStart),6,'End preserves the native caret range');
                    await code.scrollIntoViewIfNeeded();
                    const third=await page.locator('[data-verification-digit]').nth(2).locator('..').boundingBox();
                    await page.mouse.click(third.x+2,third.y+third.height/2);
                    assert.equal(await code.evaluate(node=>node.selectionStart),2,'pointer editing agrees with the visible positions');
                    await code.press('End');
                    const form=await page.locator('main > div').boundingBox();
                    assert(form.x>=0 && form.x+form.width<=width+1,'enlarged verification stays within its panel');
                    await page.screenshot({path:path.join(dir,`PR359-verification-zoom-${width}-${preference}.png`),fullPage:true});
                }
                assert.equal(creates,1); return geometry;
            });
        }
        for (const preference of ['light','dark','system']) for (const width of [320,900,1440]) {
            await run(`PR359 Guidance and notifications ${width}px ${preference}`,width,preference,'Learner',async ({page,api,open,requests})=>{
                const stamp='2026-12-08T08:00:00Z';
                await page.route('**/api/me/up-next/*',route=>{
                    const group=new URL(route.request().url()).pathname.split('/').at(-1);
                    const row={id:api.ids.assignment,courseId:api.ids.course,courseTitle:api.course.title,resourceId:group==='replies'?api.ids.lesson:api.ids.assignment,
                        quizId:null,kind:group==='deadlines'?'DEADLINE':group==='results'?'ASSIGNMENT_RESULT':'REPLY',title:group==='deadlines'?api.course.title:`Exact ${group} resource`,
                        occurredAt:stamp,scorePercentage:group==='results'?88.5:null,body:group==='replies'?'Your instructor explains the next step.':null};
                    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({content:[row],page:0,size:3,totalPages:1,totalElements:1})});
                });
                await open(`/courses/${api.ids.course}/learn`);
                for(const category of ['Deadlines','Results','Replies']) {
                    const region=page.getByRole('region',{name:category,exact:true}); await region.locator('[data-guidance-title]').waitFor();
                    assert.equal(await region.locator('[data-guidance-header] time').getAttribute('datetime'),stamp);
                    assert.equal(await region.locator('[data-guidance-body] time').count(),0);
                    const styles=await region.locator('[data-guidance-header]').evaluate(header=>({icon:getComputedStyle(header.querySelector('svg')).color,label:getComputedStyle(header.querySelector('span')).color}));
                    assert.equal(styles.icon,styles.label,'the event glyph shares the label foreground');
                }
                const deadline=page.getByRole('region',{name:'Deadlines',exact:true});
                assert.equal(await deadline.locator('[data-guidance-body]').getByText(api.course.title,{exact:true}).count(),1,'only duplicate context is omitted');
                assert((await deadline.locator('[data-guidance-header] time').textContent()).startsWith('Due '));
                assert.equal(await page.getByRole('region',{name:'Results',exact:true}).getByText('Score: 88.5%',{exact:true}).count(),1);
                await noOverflow(page); await page.screenshot({path:path.join(dir,`PR359-guidance-${width}-${preference}.png`),fullPage:true});
                api.base.state.notifications=[false,true].map((read,index)=>({id:`00000000-0000-4000-8088-${String(index+1).padStart(12,'0')}`,type:'RESULT',
                    destination:{kind:'ASSIGNMENT',courseId:api.ids.course,resourceId:api.ids.assignment},message:`Readable ${read?'read':'unread'} notification`,read,createdAt:stamp}));
                await open('/notifications');
                const unread=page.locator('[data-notification-read="false"]'),read=page.locator('[data-notification-read="true"]');
                await read.waitFor(); const appearance=await page.locator('[data-notification-read]').evaluateAll(rows=>rows.map(row=>({background:getComputedStyle(row).backgroundColor,heading:getComputedStyle(row.querySelector('h3')).fontWeight,message:getComputedStyle(row.querySelector('[data-notification-message]')).fontWeight,icon:getComputedStyle(row.querySelector('[data-notification-icon]')).backgroundColor})));
                assert.notEqual(appearance[0].background,appearance[1].background);assert(Number(appearance[0].heading)>Number(appearance[1].heading));
                assert.equal(appearance[0].message,appearance[1].message);assert.equal(appearance[0].icon,appearance[1].icon);
                assert.equal(await unread.locator('[data-notification-unread]').count(),1); assert.equal(await read.locator('[data-notification-unread]').count(),0);
                assert.equal(await unread.locator('h3 .cm-visually-hidden').textContent(),', Unread'); assert.equal(await read.locator('h3 .cm-visually-hidden').textContent(),', Read');
                assert.equal(await page.locator('[data-notification-read][aria-selected]').count(),0);
                assert(!requests.some(url=>url.includes('/read')),'reading and navigation do not acknowledge notifications');
                await noOverflow(page);await page.screenshot({path:path.join(dir,`PR359-notifications-${width}-${preference}.png`),fullPage:true});
                api.base.state.fail.set('/me/notifications',500);await open('/notifications');await page.getByRole('alert').waitFor();
                const error=await page.getByRole('alert').evaluate(alert=>({icon:getComputedStyle(alert.querySelector('svg')).color,text:getComputedStyle(alert.querySelector('h2')).color}));
                assert.equal(error.icon,error.text,'ErrorView glyph shares its heading foreground');
                return appearance;
            });
        }
        for(const preference of ['light','dark','system']) for(const width of [320,1440]) {
            await run(`PR359 Teaching attention ${width}px ${preference}`,width,preference,'Instructor',async ({page,api,open})=>{
                await page.route('**/api/me/teaching/*',route=>{
                    const readiness=new URL(route.request().url()).pathname.endsWith('/readiness');
                    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({content:[{courseId:api.ids.course,courseTitle:api.course.title,...(readiness?{problems:['One published lesson has no skill mapping.', 'Some skills need more questions.']}:{count:3})}],page:0,size:5,totalElements:1,totalPages:1})});
                });
                await open('/teach');
                for(const name of ['Ungraded submissions','Unanswered questions','Adaptive readiness']) {
                    const region=page.getByRole('region',{name,exact:true});await region.locator('[data-guidance-title]').waitFor();
                    assert.equal(await region.locator('[data-guidance-title]').textContent(),api.course.title);
                    assert.equal(await region.locator('time').count(),0,'attention DTOs provide no event timestamp');
                    const foreground=await region.locator('[data-guidance-header]').evaluate(header=>({icon:getComputedStyle(header.querySelector('svg')).color,text:getComputedStyle(header.querySelector('span')).color}));
                    assert.equal(foreground.icon,foreground.text);
                }
                const problems = page.getByRole('region', { name: 'Adaptive readiness', exact: true }).locator('[data-guidance-body] p:not([data-guidance-title])');
                const hierarchy = await problems.evaluateAll(nodes => ({ sizes: nodes.map(node => getComputedStyle(node).fontSize), gap: nodes[1].getBoundingClientRect().top - nodes[0].getBoundingClientRect().bottom }));
                assert.deepEqual(hierarchy.sizes, ['15px', '15px']); near(hierarchy.gap, 8, 'readiness problems use the common supporting-text gap');
                await noOverflow(page);await page.screenshot({path:path.join(dir,`PR359-attention-${width}-${preference}.png`),fullPage:true});
            });
        }
        for (const preference of ['light', 'dark', 'system']) for (const width of [320, 900, 1440]) {
            await run(`PR360 auth navigation ${width}px ${preference}`, width, preference, null, async ({ page, open }) => {
                for (const route of ['/login', '/register', '/forgot-password', '/reset-password']) {
                    await open(route);
                    assert.equal(await page.getByRole('link', { name: 'Browse courses', exact: true }).count(), 0);
                    assert.equal(await page.getByRole('link', { name: 'CodeMastery home', exact: true }).getAttribute('href'), '/');
                    assert(await page.getByRole('button', { name: /^Theme:/ }).isVisible());
                    await noOverflow(page);
                    if (route !== '/login') continue;
                    const form = page.getByRole('form', { name: 'Sign in', exact: true });
                    assert.deepEqual(await form.locator('a').evaluateAll(nodes => nodes.map(n => [n.textContent, n.getAttribute('href')])),
                        [['Forgot password?', '/forgot-password'], ['Create an account', '/register']]);
                    const spacing = await form.evaluate(node => ({ gap: getComputedStyle(node).rowGap,
                        bottom: node.getBoundingClientRect().bottom, footer: node.lastElementChild.getBoundingClientRect().bottom }));
                    assert.equal(spacing.gap, '20px'); near(spacing.bottom, spacing.footer, 'no empty trailing row');
                    const center = await page.locator('main > div').evaluate(node => ({
                        form: node.getBoundingClientRect().y + node.getBoundingClientRect().height / 2,
                        panel: node.parentElement.getBoundingClientRect().y + node.parentElement.getBoundingClientRect().height / 2 }));
                    near(center.form, center.panel, 'auth column remains centered');
                    await page.screenshot({ path: path.join(dir, `auth-navigation-${width}-${preference}.png`), fullPage: true });
                }
                return { width, preference, authPages: 4 };
            });
        }
        for (const preference of ['light', 'dark', 'system']) {
            await run(`PR343 auth feedback ${preference}`, 390, preference, null, async ({ page, open }) => {
                await page.route('**/api/auth/login', route => route.fulfill({ status: 401, contentType: 'application/problem+json', body: JSON.stringify({
                    type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'PRIVATE DIAGNOSTIC', instance: '/api/auth/login',
                }) }));
                await open('/login');
                await page.locator('#login-email').fill('synthetic@example.test');
                await page.locator('#login-password').fill('short');
                await page.locator('#login-password').press('Enter');
                const alert = page.getByRole('alert'); await alert.waitFor();
                assert(await alert.evaluate(node => node === document.activeElement), 'owned failure focuses the summary');
                const outline = await alert.evaluate(node => getComputedStyle(node).outlineStyle);
                assert.equal(outline, 'none', 'static error summary has semantic styling without a brand focus ring');
                assert.equal((await alert.textContent()).trim(), 'Incorrect email address or password. Please try again.');
                await page.locator('#login-password').focus();
                await page.keyboard.press('Tab');
                assert(await page.evaluate(() => document.activeElement?.matches('button:focus-visible') && getComputedStyle(document.activeElement).outlineStyle !== 'none'), 'interactive keyboard focus remains visible');
                await noOverflow(page);
                await page.screenshot({ path: path.join(dir, `auth-feedback-${preference}.png`), fullPage: true });
            });
        }
        for (const form of ['login', 'register', 'forgot-password', 'reset-password']) for (const focusChange of ['outside', 'blur']) {
            await run(`PR343 auth focus ownership ${form} ${focusChange}`, 1440, 'dark', null, async ({ page, open, requests }) => {
                const endpoint = form === 'login' || form === 'register' ? `/api/auth/${form}`
                    : form === 'forgot-password' ? '/api/auth/password-reset-requests' : '/api/auth/password-resets';
                let release;
                const pending = new Promise(resolve => { release = resolve; });
                await page.route(`**${endpoint}`, async route => {
                    await pending;
                    return route.fulfill({ status: 500, contentType: 'application/problem+json', body: JSON.stringify({
                        type: 'about:blank', title: 'Internal Server Error', status: 500, detail: 'PRIVATE DIAGNOSTIC', instance: endpoint,
                    }) });
                });
                await open(`/${form}${form === 'reset-password' ? '#token=' + 'A'.repeat(43) : ''}`);
                for (const field of await page.locator('input').all()) {
                    const name = await field.getAttribute('name');
                    await field.fill(name === 'email' ? 'synthetic@example.test' : name === 'displayName' ? 'Synthetic learner' : 'A valid long password 42');
                }
                await page.locator('form button[type="submit"]').click();
                await page.locator('form[aria-busy="true"]').waitFor();
                await page.locator('form').evaluate(node => { node.requestSubmit(); node.requestSubmit(); });
                if (focusChange === 'outside') await page.getByRole('button', { name: /^Theme:/ }).focus();
                await page.evaluate(() => document.activeElement.blur());
                release();
                const alert = page.getByRole('alert'); await alert.waitFor();
                assert(await page.evaluate(() => document.activeElement === document.body), 'a late failure cannot reclaim deliberately relinquished focus');
                assert.equal(requests.filter(value => value === endpoint).length, 1, 'pending submissions are not replayed');
                assert(!(await alert.textContent()).includes('PRIVATE DIAGNOSTIC'));
            });
        }
        for (const form of ['forgot-password', 'reset-password']) for (const submit of ['button', 'input', 'blur']) {
            await run(`PR343 recovery success ${form} ${submit}`, 1440, 'light', null, async ({ page, open }) => {
                const forgot = form === 'forgot-password', endpoint = forgot ? '/api/auth/password-reset-requests' : '/api/auth/password-resets';
                const message = forgot ? 'If an account matches, a password reset link will be sent.' : 'Password reset. Sign in with your new password.';
                let release; const pending = new Promise(resolve => { release = resolve; });
                await page.route(`**${endpoint}`, async route => { await pending; return route.fulfill({ status: forgot ? 202 : 200, contentType: 'application/json', body: JSON.stringify({ message }) }); });
                await open(`/${form}${forgot ? '' : '#token=' + 'A'.repeat(43)}`);
                for (const field of await page.locator('input').all()) await field.fill(forgot ? 'synthetic@example.test' : 'A valid long password 42');
                if (submit === 'input') await page.locator('input').last().press('Enter'); else await page.locator('form button[type="submit"]').click();
                await page.locator('form[aria-busy="true"]').waitFor();
                if (submit === 'blur') await page.evaluate(() => document.activeElement.blur());
                release();
                await page.getByText(message, { exact: true }).waitFor();
                assert(await page.evaluate(({ forgot, blurred }) => blurred ? document.activeElement === document.body
                    : forgot ? document.activeElement?.getAttribute('role') === 'status' : document.activeElement?.tagName === 'H1', { forgot, blurred: submit === 'blur' }), 'success recovers owned focus after removal and respects an earlier deliberate blur');
            });
        }
        for (const [width, preference] of [[320, 'light'], [390, 'dark'], [768, 'system'], [1024, 'light'], [1199, 'dark'], [1200, 'system'], [1440, 'light'], [1535, 'dark'], [1536, 'system'], [1920, 'light']]) {
            await run(`public password ${width} ${preference}`, width, preference, null, async ({ page, open, assets }) => {
                await open('/'); await page.getByRole('heading', { name: 'Mastery Map', exact: true }).waitFor(); const footer = page.getByRole('contentinfo'); await footer.scrollIntoViewIfNeeded();
                assert.equal(await footer.count(), 1); assert.equal(await footer.getByRole('link').count(), 6);
                const targets=await footer.getByRole('link').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return{label:el.textContent,width:r.width,height:r.height};}));
                assert(targets.every(target=>target.width>=44&&target.height>=44),`footer targets: ${JSON.stringify(targets)}`);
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
                assert(!assets.some(value=>value.includes('/codeHighlight')),'public and auth surfaces do not load syntax adapters or grammar workers');
                return { width, preference };
            });
            await run(`lesson guidance ${width} ${preference}`, width, preference, 'Learner', async ({ page, api, requests, open }) => {
                const { ids } = api, code = 'const message = "' + 'source '.repeat(70) + '";\n// preserved comment\n\tconsole.log(message);';
                api.lesson.contentMarkdown = '# Reading\n\n' + 'A prose paragraph about programming. '.repeat(35) + '\n\n- ' + 'A list item about program structure. '.repeat(25) + '\n\n```js\n' + code + '\n```\n\n| Name | Detail |\n| --- | --- |\n| long | ' + 'table-content-'.repeat(100) + ' |\n\n' + '> A quoted explanation.\n\n' + 'unbroken'.repeat(80) + '\n\n' + 'A final reading paragraph.\n\n'.repeat(40);
                api.lesson.materials.push({ id: '00000000-0000-4000-8011-000000000099', title: 'Video material', publicationStatus: 'published', materialType: 'external_video', externalVideoUrl: 'https://www.youtube-nocookie.com/embed/abc123' });
                await open(`/courses/${ids.course}/lessons/${ids.lesson}`);
                const article = page.locator('main article'), pre = article.locator('pre').first(); await pre.waitFor(); await pre.locator('.hljs-keyword').first().waitFor();
                assert.equal(await pre.locator('code').textContent(), code); assert(await pre.locator('.hljs-keyword').count() > 0);
                assert.equal(await pre.locator('.hljs-keyword').first().evaluate(el => getComputedStyle(el).color), 'rgb(86, 156, 214)');
                assert.equal(await pre.locator('.hljs-comment').first().evaluate(el => getComputedStyle(el).color), 'rgb(106, 153, 85)');
                const m = await article.evaluate(el => {
                    const r = el.getBoundingClientRect(), grid = el.parentElement, g = grid.getBoundingClientRect(), s = getComputedStyle(grid), columns = s.gridTemplateColumns.split(' ').map(Number.parseFloat);
                    const left = columns.length > 1 ? g.left + columns[0] + Number.parseFloat(s.columnGap) : g.left;
                    const paragraph=el.querySelector('[data-markdown="lesson"] > p'),p=paragraph.getBoundingClientRect(),b=el.querySelector('[aria-label="Lesson actions"]').getBoundingClientRect();
                    const probe=document.createElement('i');probe.style.cssText='position:absolute;width:80ch;height:0';paragraph.append(probe);const cap=probe.getBoundingClientRect().width;probe.remove();
                    const material=el.querySelector('section[aria-label="Worked examples"] [data-markdown="lesson"] > p').getBoundingClientRect();
                    return { width: r.width, track: g.right - left, left: r.left, right: r.right, prose: p.width,proseLeft:p.left,proseCap:cap,materialProse:material.width,rich:el.querySelector('pre').getBoundingClientRect().width, barLeft: b.left, barRight: b.right };
                });
                near(m.width, Math.min(1120, m.track), 'reader uses available width'); near(m.barLeft, m.left, 'bar left'); near(m.barRight, m.right, 'bar right');
                near(m.prose,Math.min(m.width,m.proseCap),'actual Lesson prose uses bounded 80ch');near(m.materialProse,m.prose,'text-material prose shares the Lesson measure');
                near(m.proseLeft,m.left,'prose and rich content keep their left edge');near(m.rich,m.width,'code retains full rich-content width');
                if (width === 1440) assert(m.width > 1000 && m.prose < m.width, 'wide rich content, measured prose');
                assert(await pre.evaluate(el => el.scrollWidth > el.clientWidth));
                const cell=await article.locator('td > div').last().evaluate(el=>({width:el.getBoundingClientRect().width,max:Number.parseFloat(getComputedStyle(el).maxWidth)}));
                assert(cell.width<=cell.max+1,'table content obeys its 70ch maximum');
                const quote=await article.locator('blockquote').evaluate(el=>{
                    const probe=document.createElement('i');probe.style.backgroundColor='var(--mui-palette-roles-bg-fill)';el.append(probe);
                    const style=getComputedStyle(el),expected=getComputedStyle(probe).backgroundColor;probe.remove();
                    return{background:style.backgroundColor,expected,border:Number.parseFloat(style.borderLeftWidth),radius:Number.parseFloat(style.borderRadius)};
                });
                assert.equal(quote.background,quote.expected);assert.equal(quote.border,0);assert(quote.radius>0,'Markdown quote follows the filled rounded design surface');
                await pre.scrollIntoViewIfNeeded(); await page.getByRole('button', { name: 'Copy code', exact: true }).first().click(); await page.waitForFunction(value=>window.__copiedCode===value,code); assert.equal(await page.evaluate(() => window.__copiedCode), code);
                assert.equal(await pre.evaluate(el => getComputedStyle(el.parentElement).backgroundColor), 'rgb(31, 31, 31)');
                const nav = page.getByRole('navigation', { name: 'Recommendations entries' }); await nav.scrollIntoViewIfNeeded();
                const before = requests.length, next = nav.getByRole('button', { name: 'Next entry' }); await next.focus(); await next.press('Enter');
                await page.getByText('Recommended practice', { exact: true }).waitFor(); assert.equal(requests.length, before, 'no local navigation request'); assert(await next.evaluate(el => el === document.activeElement));
                assert.equal(await page.getByRole('link', { name: 'Start practice', exact: true }).getAttribute('href'), `/courses/${ids.course}/quizzes/${ids.quiz}`);
                if([320,1440].includes(width)){
                    await page.evaluate(()=>document.documentElement.style.fontSize='200%');
                    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await noOverflow(page);
                    const escaped=await article.evaluate(el=>{const r=el.getBoundingClientRect();return[...el.querySelectorAll('[data-markdown="lesson"] p,[data-markdown="lesson"] > ul,[data-markdown="lesson"] > blockquote')].filter(node=>{const b=node.getBoundingClientRect();return b.left<r.left-1||b.right>r.right+1;}).length;});
                    assert.equal(escaped,0,'enlarged Lesson prose remains inside the reader');
                    await page.evaluate(()=>document.documentElement.style.fontSize='');
                }
                await noOverflow(page); await page.evaluate(() => scrollTo(0, 0)); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); await page.screenshot({ path: path.join(dir, `lesson-${width}-${preference}.png`), fullPage: true }); return m;
            });
        }
        for(const role of ['Learner','Instructor'])await run(`prose isolation ${role}`,1440,'light',role,async({page,api,open})=>{
            if(role==='Learner')await open(`/courses/${api.ids.course}/assignments/${api.ids.assignment}`);
            else{
                await open(`/teach/courses/${api.ids.course}/lessons/${api.ids.lesson}`);
                await page.getByRole('button',{name:'Preview',exact:true}).click();
            }
            const markdown=page.locator('main [data-markdown="standard"]').first();await markdown.waitFor();
            assert.equal(await page.locator('main [data-markdown="lesson"]').count(),0,'non-Reader consumers do not opt into the Lesson measure');
            const measure=await markdown.evaluate(el=>{
                const p=el.querySelector('p'),probe=document.createElement('i');probe.style.cssText='position:absolute;width:70ch;height:0';p.append(probe);
                const result={width:p.getBoundingClientRect().width,available:el.getBoundingClientRect().width,cap:probe.getBoundingClientRect().width};probe.remove();return result;
            });
            near(measure.width,Math.min(measure.available,measure.cap),'shared Markdown stays at bounded 70ch');
            return{...measure,...await noOverflow(page)};
        });
        for(const [width,preference] of [[320,'light'],[390,'dark'],[768,'system'],[1024,'light'],[1200,'dark'],[1440,'system']]) {
            await run(`FJ surfaces ${width} ${preference}`,width,preference,'Learner',async({page,api,open,requests})=>{
                api.base.state.restore=false;
                await open('/'); await page.getByRole('heading',{name:'Mastery Map',exact:true}).waitFor();
                const steps=page.getByRole('list',{name:'How a course works'});
                assert.equal(await steps.locator('li').count(),3);assert.equal(await steps.locator('svg').count(),1);assert.deepEqual(await steps.locator('[data-node]').evaluateAll(nodes=>nodes.map(n=>n.dataset.node)),['done','current','todo']);
                await page.getByRole('heading',{name:'Follow learner progress',exact:true}).waitFor();await noOverflow(page);
                await page.screenshot({path:path.join(dir,`FJ-landing-${width}-${preference}.png`),fullPage:true});
                api.base.state.restore=true;
                const {ids}=api,c=`/api/courses/${ids.course}`;
                let done=false,skipped=false,finish;
                const heldCompletion=new Promise(resolve=>{finish=resolve;});
                try {
                const lessonIds=[1,2,3].map(n=>`00000000-0000-4000-8003-${String(n).padStart(12,'0')}`);
                const progress=()=>({courseId:ids.course,title:'Introduction to Programming',membershipStatus:'active',completedLessons:done||skipped?1:0,totalLessons:3,progressPercentage:done||skipped?33:0,isComplete:false,nextLessonId:lessonIds[done||skipped?1:0],lessons:lessonIds.map((lessonId,i)=>({lessonId,completed:i===0&&(done||skipped),masterySkipped:i===0&&skipped}))});
                await page.route('**/api/**',async route=>{
                    const p=new URL(route.request().url()).pathname;
                    if(p.startsWith('/api/me/notifications/')&&route.request().method()==='PUT')return api.base.handle(route);
                    if(p===`${c}/progress`)return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(progress())});
                    if(p===`${c}/adaptive-guidance`)return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({courseId:ids.course,adaptiveEnabled:true,placementOffered:false,placementQuizId:null,currentRecommendation:{type:'remedial',targetLessonId:ids.lesson,reason:'Review this example.',recommendedAt:'2026-12-06T08:00:00Z',targetCompleted:done||skipped},lessons:lessonIds.map(lessonId=>({lessonId,unmasteredPrerequisiteSkillIds:[]}))})});
                    if(p===`${c}/lessons/${ids.lesson}/completion`){await heldCompletion;done=true;return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(progress())});}
                    return route.fallback();
                });
                api.lesson.materials.push({id:'00000000-0000-4000-8011-000000000099',title:'Video material',publicationStatus:'published',materialType:'external_video',externalVideoUrl:'https://www.youtube-nocookie.com/embed/abc123'});
                const lessonRoute=`/courses/${ids.course}/lessons/${ids.lesson}`;
                await open(lessonRoute);
                const bar=page.getByRole('region',{name:'Lesson actions'});
                const center=async()=>bar.evaluate(el=>{const r=el.getBoundingClientRect(),value=el.querySelector('[data-lesson-completion]').firstElementChild.getBoundingClientRect();return{x:(r.left+r.right)/2,value:(value.left+value.right)/2};});
                const initial=await center();near(initial.x,initial.value,'Mark completion at full-bar center');
                await bar.getByRole('button',{name:'Mark as complete',exact:true}).click();await bar.getByRole('button',{name:'Saving…',exact:true}).waitFor();
                const saving=await center();near(saving.x,saving.value,'Saving at full-bar center');finish();
                await bar.getByText('Lesson completed',{exact:true}).waitFor();const completed=await center();near(completed.x,completed.value,'Completed at full-bar center');
                const iframe=page.locator('iframe[title="Video material"]');await iframe.scrollIntoViewIfNeeded();
                assert.equal(await iframe.getAttribute('loading'),'lazy');assert.equal(await iframe.getAttribute('src'),'https://www.youtube-nocookie.com/embed/abc123');
                assert.equal(await page.getByRole('button',{name:'Load external video (YouTube)'}).count(),0);
                const frame=await iframe.boundingBox();assert(frame.width>=200&&frame.height>=200);
                skipped=true;done=false;await open(lessonRoute);await bar.getByText('Counted as complete',{exact:true}).waitFor();const counted=await center();near(counted.x,counted.value,'Mastery skip at full-bar center');
                if([320,1440].includes(width)){await page.evaluate(()=>document.documentElement.style.fontSize='200%');const enlarged=await center();near(enlarged.x,enlarged.value,'Enlarged completion at full-bar center');await noOverflow(page);const regions=await bar.locator('[data-lesson-action-grid] > div').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,scroll:el.scrollWidth,width:el.clientWidth};}));assert(regions.every(region=>region.scroll<=region.width+1),`enlarged completion stays in its track: ${JSON.stringify(regions)}`);await page.evaluate(()=>document.documentElement.style.fontSize='');}
                await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(dir,`FJ-lesson-${width}-${preference}.png`),fullPage:true});
                await open(`/courses/${ids.course}/learn`);
                const edges=await page.locator('[data-path-segment="outgoing"]').evaluateAll(nodes=>nodes.map(el=>{const next=el.parentElement.nextElementSibling.querySelector('[data-path-segment="incoming"]'),a=el.getBoundingClientRect(),b=next.getBoundingClientRect(),style=getComputedStyle(el),other=getComputedStyle(next);return {node:el.parentElement.dataset.node,a:{left:a.left,bottom:a.bottom},b:{left:b.left,top:b.top},color:style.backgroundColor,image:style.backgroundImage,otherColor:other.backgroundColor,otherImage:other.backgroundImage};}));
                const expected=await page.evaluate(()=>{const el=document.createElement('i');document.body.append(el);el.style.color='var(--mui-palette-roles-tone-mint-strong)';const mint=getComputedStyle(el).color;el.style.color='var(--mui-palette-roles-accent-path)';const path=getComputedStyle(el).color;el.remove();return {mint,path};});
                assert(edges.length>0);for(const edge of edges){near(edge.a.bottom,edge.b.top,'edge halves meet');near(edge.a.left,edge.b.left,'edge alignment');assert.equal(edge.color,edge.otherColor);assert.equal(edge.image,edge.otherImage);if(edge.node==='done'){assert.equal(edge.image,'none');assert.equal(edge.color,expected.mint);}else{assert(edge.image.includes(expected.path),'unfinished connector uses semantic blue dash');}}
                for(const list of await page.locator('ol[aria-label^="Lessons in"]').all()){assert.equal(await list.locator('li').first().locator('[data-path-segment="incoming"]').count(),0);assert.equal(await list.locator('li').last().locator('[data-path-segment="outgoing"]').count(),0);}
                const types=['CONTENT','DEADLINE','RESULT','REPLY','RECOMMENDATION','GRADING',undefined];
                api.base.state.notifications=types.map((type,i)=>({id:`00000000-0000-4000-8088-${String(i).padStart(12,'0')}`,message:`Message ${i}. `+'Full notification text. '.repeat(i===1?30:2),createdAt:'2026-12-06T08:00:00Z',read:i===2,...(type?{type,destination:{kind:['LESSON','ASSIGNMENT','QUIZ_RESULT','DISCUSSION','LESSON','GRADING'][i],courseId:ids.course,resourceId:i===2?ids.attempt:ids.lesson,...(i===2?{quizId:ids.quiz}:{})}}:{})}));
                await open('/notifications');await page.locator('[data-notification-type="legacy"]').waitFor();
                assert.equal(await page.locator('[data-notification-type]').count(),7);
                const rows=await page.locator('[data-notification-type]').evaluateAll(nodes=>nodes.map(el=>({type:el.dataset.notificationType,weight:getComputedStyle(el.querySelector('[data-notification-message]')).fontWeight,iconColor:getComputedStyle(el.querySelector('[data-notification-icon]')).color,message:el.querySelector('[data-notification-message]').textContent})));
                assert(rows.every(row=>row.weight==='400'));assert(new Set(rows.map(row=>row.iconColor)).size>=4);
                assert((await page.getByRole('link',{name:/Open lesson: Message 0/}).getAttribute('href')).endsWith(`/lessons/${ids.lesson}`));
                assert.equal(requests.filter(request=>request.includes('/read')).length,0,'opening/navigating has not acknowledged notifications');
                await noOverflow(page);await page.screenshot({path:path.join(dir,`FJ-inbox-${width}-${preference}.png`),fullPage:true});
                if(width===1440){await page.evaluate(()=>document.documentElement.style.fontSize='200%');await noOverflow(page);}
                const mark=page.getByRole('button',{name:'Mark as read',exact:true}).first();await mark.focus();await mark.press('Enter');
                await page.locator('[data-notification-type="CONTENT"][data-notification-read="true"]').waitFor();
                assert(await page.locator('#notification-updates').evaluate(el=>el===document.activeElement),'keyboard read keeps stable results focus');
                return {initial,saving,completed,counted,edges,rows};
                } finally { finish(); }
            });
        }
        await run('password touch and shared visibility',390,'dark',null,async({page,open})=>{
            for(const route of ['/login','/register','/reset-password#token='+'A'.repeat(43)]){
                await open(route);
                const fields=page.locator('input[autocomplete$="password"]');
                for(const field of await fields.all()){
                    await field.fill('A valid long password 42');await field.focus();
                    const toggle=field.locator('..').getByRole('button');
                    await toggle.tap();assert(await field.evaluate(el=>el===document.activeElement),'touch toggle retains input focus');
                    assert.deepEqual(await fields.evaluateAll(nodes=>nodes.map(el=>el.type)),Array(await fields.count()).fill('text'));
                    await toggle.tap();assert.equal(await field.getAttribute('type'),'password');
                }
            }
            return noOverflow(page);
        });
        for(const [width,preference] of [[390,'dark'],[1440,'light']])await run(`Path Spine all-completed and non-contiguous ${width}`,width,preference,'Learner',async({page,api,open})=>{
            const lessons=[1,2,3].map(n=>`00000000-0000-4000-8003-${String(n).padStart(12,'0')}`);
            let mask=[true,true,true];
            await page.route('**/api/courses/*/progress',route=>{
                const count=mask.filter(Boolean).length;
                return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({courseId:api.ids.course,title:'Introduction to Programming',membershipStatus:'active',completedLessons:count,totalLessons:3,progressPercentage:Math.floor(count/3*100),isComplete:count===3,nextLessonId:lessons.find((_,i)=>!mask[i])??null,lessons:lessons.map((lessonId,i)=>({lessonId,completed:mask[i],masterySkipped:false}))})});
            });
            const captures=[];
            for(const completed of [[true,true,true],[true,false,true],[false,true,false]]){
                mask=completed;await open(`/courses/${api.ids.course}/learn`);await page.locator('[data-path-segment]').first().waitFor();
                const measure=await page.locator('ol[aria-label^="Lessons in"]').evaluateAll(lists=>{
                    const token=document.createElement('i'),pathToken=document.createElement('i');token.style.color='var(--mui-palette-roles-tone-mint-strong)';pathToken.style.color='var(--mui-palette-roles-accent-path)';lists[0].append(token,pathToken);const mint=getComputedStyle(token).color,blue=getComputedStyle(pathToken).color;token.remove();pathToken.remove();
                    return{mint,blue,chapters:lists.map(list=>[...list.children].map(row=>{const dot=row.children[row.children.length-2].firstElementChild.getBoundingClientRect();return{node:row.dataset.node,center:dot.x+dot.width/2,segments:[...row.querySelectorAll('[data-path-segment]')].map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return{side:el.dataset.pathSegment,left:r.x,right:r.right,top:r.y,bottom:r.bottom,color:s.backgroundColor,image:s.backgroundImage};})};}))};
                });
                assert.equal(measure.chapters.flat().length,3);
                let ordinal=0;
                for(const rows of measure.chapters)for(let i=0;i<rows.length;i++,ordinal++){
                    const row=rows[i];assert.equal(row.node==='done',completed[ordinal],'node completion comes from the authoritative progress mask');
                    assert.equal(row.segments.length,Number(i>0)+Number(i<rows.length-1),'no stray segment crosses a chapter boundary');
                    for(const segment of row.segments){const start=segment.side==='incoming'?ordinal-1:ordinal;near((segment.left+segment.right)/2,row.center,'connector is centred on node');
                        if(completed[start]){assert.equal(segment.image,'none');assert.equal(segment.color,measure.mint);}else assert(segment.image.includes(measure.blue),`unfinished edge uses blue dash: ${JSON.stringify({segment,blue:measure.blue,completed,start})}`);}
                    if(i<rows.length-1){const outgoing=row.segments.find(s=>s.side==='outgoing'),incoming=rows[i+1].segments.find(s=>s.side==='incoming');near(outgoing.bottom,incoming.top,'completed/dashed halves are continuous');near(outgoing.left,incoming.left,'incoming/outgoing align');}
                }
                captures.push(measure);
            }
            return captures;
        });
        for (const width of [390, 1440]) await run(`guidance shrink recovery ${width}`, width, 'system', 'Learner', async ({ page, api, open, requests }) => {
            const endpoint = '/api/me/up-next/deadlines';
            let shrink = false, release, warmed, recovering;
            const hold = new Promise(resolve => { release = resolve; }), warm = new Promise(resolve => { warmed = resolve; }), recovery = new Promise(resolve => { recovering = resolve; });
            await page.route(`**${endpoint}*`, async route => {
                const index = Number(new URL(route.request().url()).searchParams.get('page'));
                if (shrink && index === 0) { recovering(); await hold; }
                const content = (shrink ? index ? [] : [1, 2] : index ? [4] : [1, 2, 3]).map(n => {
                    const id = `00000000-0000-4000-8099-${String(n).padStart(12, '0')}`;
                    return { id, courseId: api.ids.course, courseTitle: 'Programming', resourceId: id, quizId: null, kind: 'DEADLINE', title: `${shrink ? 'Fresh ' : ''}Deadline ${n}`, occurredAt: '2026-12-06T08:00:00Z', scorePercentage: null, body: null };
                });
                await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content, page: index, size: 3, totalPages: shrink ? 1 : 2, totalElements: shrink ? 2 : 4 }) });
                if (!shrink && index === 1) warmed();
            });
            try {
                await open('/home'); await waitForAcknowledgement(warm);
                const section = page.getByRole('region', { name: 'Deadlines', exact: true }), pager = section.getByRole('navigation');
                await pager.getByText('1 of 4', { exact: true }).waitFor();
                const next = pager.getByRole('button', { name: 'Next entry' });
                await next.click(); await next.click(); await pager.getByText('3 of 4', { exact: true }).waitFor();
                shrink = true; await next.click(); await waitForAcknowledgement(recovery);
                await pager.getByText('Loading entries…', { exact: true }).waitFor();
                assert.equal(await section.getByText('Deadline 4', { exact: true }).count(), 1, 'retain the last displayed card during recovery');
                assert.equal(await section.locator('[aria-busy="true"]').count(), 1);
                const count = requests.filter(value => value.startsWith(endpoint)).length, previous = pager.getByRole('button', { name: 'Previous entry' });
                assert.equal(await previous.getAttribute('aria-disabled'), 'true'); assert.equal(await next.getAttribute('aria-disabled'), 'true');
                await previous.press('Enter'); assert.equal(requests.filter(value => value.startsWith(endpoint)).length, count, 'removed page cannot be resumed');
                release(); await pager.getByText('1 of 2', { exact: true }).waitFor(); await section.getByText('Fresh Deadline 1', { exact: true }).waitFor();
                return { reads: requests.filter(value => value.startsWith(endpoint)).length };
            } finally { release(); }
        });
        for (const [width, preference] of [[320, 'light'], [390, 'dark'], [1440, 'system']]) for (const consumer of ['home', 'course', 'lesson', 'teaching', 'deadlines', 'replies', 'questions']) {
            await run(`guidance navigation ${consumer} ${width} ${preference}`, width, preference, consumer === 'teaching' || consumer === 'questions' ? 'Instructor' : 'Learner', async ({ page, api, open, requests }) => {
                const teaching = consumer === 'teaching' || consumer === 'questions', title = teaching ? consumer === 'questions' ? 'Unanswered questions' : 'Ungraded submissions'
                    : consumer === 'deadlines' ? 'Deadlines' : consumer === 'replies' ? 'Replies' : 'Results', size = teaching ? 5 : 3;
                const endpoint = teaching ? `/api/me/teaching/${consumer === 'questions' ? 'questions' : 'grading'}` : `/api/me/up-next/${consumer === 'deadlines' || consumer === 'replies' ? consumer : 'results'}`;
                const entryTitle = n => `${teaching ? 'Course' : 'Result'} ${n}${n === 1 ? ': Review expressions, decisions and the reasoning behind each programming step' : ''}`;
                let reads = 0, warmed, releaseRefresh, refreshStarted;
                const warm = new Promise(resolve => { warmed = resolve; });
                const refresh = new Promise(resolve => { releaseRefresh = resolve; });
                const started = new Promise(resolve => { refreshStarted = resolve; });
                await page.route(`**${endpoint}*`, async route => {
                    const url = new URL(route.request().url()), current = +(url.searchParams.get('page') || 0);
                    const ordinal = current === 1 ? ++reads : 0;
                    if (ordinal === 2) { refreshStarted(); await refresh; }
                    const rows = (current ? [size + 1] : Array.from({ length: size }, (_, index) => index + 1)).map(n => {
                        const id = `00000000-0000-4000-8099-${String(n).padStart(12, '0')}`;
                        return teaching ? { courseId: id, courseTitle: entryTitle(n), count: n }
                            : { id, courseId: api.ids.course, courseTitle: 'Introduction to Programming', resourceId: id, quizId: title === 'Results' ? api.ids.quiz : null,
                                kind: title === 'Results' ? 'QUIZ_RESULT' : title === 'Deadlines' ? 'DEADLINE' : 'REPLY', title: entryTitle(n), occurredAt: '2026-12-06T08:00:00Z', scorePercentage: title === 'Results' ? 70 + n : null, body: title === 'Replies' ? 'A reply to your question.' : null };
                    });
                    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: rows, page: current, size, totalPages: 2, totalElements: size + 1 }) });
                    if (ordinal === 1) warmed();
                });
                const target = teaching ? '/teach' : ['home', 'deadlines', 'replies'].includes(consumer) ? '/home' : `/courses/${api.ids.course}/${consumer === 'course' ? 'learn' : `lessons/${api.ids.lesson}`}`;
                try {
                await open(target);
                const section = page.getByRole('region', { name: title, exact: true });
                const local = section.getByRole('navigation', { name: `${title} entries`, exact: true });
                await local.waitFor();
                assert.equal(await section.getByRole('navigation').count(), 1, 'one navigation mechanism');
                await local.getByText(`1 of ${size + 1}`, { exact: true }).waitFor();
                await waitForAcknowledgement(warm);
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                const before = requests.filter(value => value.startsWith(endpoint)).length;
                assert.equal(before, 2, 'only the current page and one adjacent page are read');
                const next = local.getByRole('button', { name: 'Next entry', exact: true });
                await next.focus();
                await page.evaluate(() => document.fonts.ready);
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                const firstPagerTop = await local.evaluate(node => node.getBoundingClientRect().top);
                await next.press('Enter');
                await section.getByText(entryTitle(2), { exact: true }).waitFor();
                assert.equal(requests.filter(value => value.startsWith(endpoint)).length, before, 'local entry selection never reads a page');
                assert(await next.evaluate(node => node === document.activeElement));
                const geometry = await section.evaluate(el => {
                    const card = el.querySelector('[data-guidance-surface]'), nav = el.querySelector('nav'), cr = card.getBoundingClientRect(), nr = nav.getBoundingClientRect();
                    return { cardBottom: cr.bottom, pagerTop: nr.top, cardWidth: cr.width, pagerWidth: nr.width, cardCenter: cr.x + cr.width / 2, pagerCenter: nr.x + nr.width / 2,
                        targets: [...el.querySelectorAll('nav button')].map(node => { const r = node.getBoundingClientRect(); return { width: r.width, height: r.height }; }) };
                });
                assert(geometry.pagerTop >= geometry.cardBottom, 'the unified navigation stays below the card');
                near(geometry.pagerCenter, geometry.cardCenter, 'the compact navigation cluster is centred');
                assert(geometry.pagerWidth < geometry.cardWidth, 'navigation does not stretch across its card');
                near(geometry.pagerTop, firstPagerTop, 'switching from the taller entry retains footer position');
                const palette = await next.evaluate(node => {
                    const token = document.createElement('span'); token.style.backgroundColor = 'var(--mui-palette-roles-control-secondary-background)'; token.style.borderColor = 'var(--mui-palette-roles-control-secondary-border)'; node.append(token);
                    const style = getComputedStyle(node), expected = getComputedStyle(token);
                    const result = { background: style.backgroundColor, expectedBackground: expected.backgroundColor, border: style.borderColor, expectedBorder: expected.borderColor, borderWidth: style.borderWidth, radius: style.borderRadius }; token.remove(); return result;
                });
                assert.equal(palette.background, palette.expectedBackground); assert.equal(palette.border, palette.expectedBorder); assert.equal(palette.borderWidth, '1px');
                assert(Number.parseFloat(palette.radius) >= 22 || palette.radius === '50%', JSON.stringify(palette));
                assert(geometry.targets.every(value => value.width >= 44 && value.height >= 44), JSON.stringify(geometry));
                for (let index = 3; index <= size; index++) {
                    await next.press('Enter'); await section.getByText(entryTitle(index), { exact: true }).waitFor();
                }
                await section.evaluate(el => {
                    const samples = [], record = () => samples.push({ card: !!el.querySelector('[data-guidance-surface]'), busy: !!el.querySelector('[aria-busy="true"]'), skeleton: !!el.querySelector('.MuiSkeleton-root'), top: el.querySelector('nav').getBoundingClientRect().top });
                    const observer = new MutationObserver(record); observer.observe(el, { subtree: true, childList: true, attributes: true }); record();
                    window.__guidanceTransition = { samples, observer };
                });
                await next.press('Enter');
                await section.getByText(entryTitle(size + 1), { exact: true }).waitFor();
                await waitForAcknowledgement(started);
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                const samples = await page.evaluate(() => { const value = window.__guidanceTransition; value.observer.disconnect(); return value.samples; });
                assert(samples.length > 1 && samples.every(sample => sample.card && !sample.busy && !sample.skeleton), JSON.stringify(samples));
                for (const sample of samples) near(sample.top, firstPagerTop, 'cached boundary keeps footer position');
                const response = page.waitForResponse(value => new URL(value.url()).pathname === endpoint && new URL(value.url()).searchParams.get('page') === '1');
                releaseRefresh(); await waitForAcknowledgement((await response).finished());
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                assert.equal(await local.getByRole('status').textContent(), `${size + 1} of ${size + 1}`);
                assert.equal(await section.getByRole('navigation').count(), 1, 'singleton server pages retain boundary navigation');
                assert.equal(requests.filter(value => value.startsWith(endpoint)).length, before + 1);
                assert(await next.evaluate(node => node === document.activeElement), 'the same control retains focus across page reads');
                assert.equal(await next.getAttribute('aria-disabled'), 'true');
                await next.press('Enter');
                assert.equal(requests.filter(value => value.startsWith(endpoint)).length, before + 1, 'last item is guarded');
                const previous = local.getByRole('button', { name: 'Previous entry', exact: true });
                await previous.press('Enter');
                await section.getByText(entryTitle(size), { exact: true }).waitFor();
                assert.equal(requests.filter(value => value.startsWith(endpoint)).length, before + 2);
                for (let index = size - 1; index >= 1; index--) {
                    await previous.press('Enter'); await section.getByText(entryTitle(index), { exact: true }).waitFor();
                }
                assert.equal(await previous.getAttribute('aria-disabled'), 'true');
                assert.equal(requests.filter(value => value.startsWith(endpoint)).length, before + 2, 'backward local selection never reads');
                if (width === 320 || width === 1440) {
                    await page.evaluate(() => document.documentElement.style.fontSize = '200%');
                    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
                    // ResizeObserver-driven header/column measurements settle after the font change.
                    // Keep the same strict viewport oracle; persistent clipping still fails this wait.
                    await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1 &&
                        [...document.querySelectorAll('main pre, footer a, input, [data-guidance-surface]')].every(node => {
                            const rect = node.getBoundingClientRect(); return !rect.width || rect.left >= -1 && rect.right <= innerWidth + 1;
                        }));
                    await noOverflow(page);
                    await page.evaluate(() => document.documentElement.style.fontSize = '');
                    await page.waitForFunction(label => {
                        const region = [...document.querySelectorAll('section[aria-label]')].find(node => node.getAttribute('aria-label') === label);
                        const card = region.querySelector('[data-guidance-surface]').getBoundingClientRect(), nav = region.querySelector('nav').getBoundingClientRect();
                        return Math.abs(nav.top - card.bottom - 12) < 1.5;
                    }, title);
                }
                if (width === 1440) {
                    for (const arrow of [previous, next]) {
                        await arrow.hover();
                        // Observe beyond the former Tooltip's hover delay, including the disabled boundary.
                        await page.waitForTimeout(500);
                        assert.equal(await page.getByRole('tooltip').count(), 0, 'Guidance arrows retain accessible names without hover labels');
                        assert.equal(await arrow.getAttribute('title'), null);
                    }
                }
                await section.scrollIntoViewIfNeeded();
                await page.screenshot({ path: path.join(dir, `guidance-${consumer}-${width}-${preference}.png`), fullPage: true });
                return { ...geometry, ...await noOverflow(page) };
                } finally { releaseRefresh(); }
            });
        }
        for (const [width, preference] of [[320, 'light'], [600, 'dark'], [900, 'system'], [1199, 'light'], [1200, 'dark'], [1440, 'light'], [1920, 'system']]) {
            await run(`PR343 landing ${width} ${preference}`, width, preference, null, async ({ page, open, requests, assets }) => {
                await open('/');
                const hero = page.getByRole('region', { name: 'Learn programming at the pace of what you actually know.', exact: true });
                assert.equal(await page.locator('h1').textContent(), 'Learn programming at the pace of what you actually know.');
                assert.equal(await page.locator('header nav').count(), 0, 'the Hero CTA supplies Catalogue access without duplicate header navigation');
                assert.equal(await hero.getByRole('link', { name: 'Browse courses', exact: true }).count(), 1);
                assert.equal(await hero.getByRole('link', { name: 'Browse courses', exact: true }).getAttribute('href'), '/courses');
                assert.equal(await hero.getByRole('link', { name: 'Create account', exact: true }).isVisible(), width < 600);
                assert.equal(await page.locator('header').getByRole('link', { name: 'Create account', exact: true }).isVisible(), width >= 600);
                await page.getByRole('heading', { name: 'Mastery Map', exact: true }).waitFor();
                assert.equal(await page.getByText('Illustration · not learner data', { exact: true }).count(), 0);
                assert.equal(await hero.getByText('Mastery follows submitted quiz evidence, not lesson completion.', { exact: true }).count(), 0);
                assert.equal(await hero.getByText(/^Illustrative quiz journey · \d+ of \d+$/).count(), 0);
                const graph = page.getByRole('group', { name: 'Example skill map (illustration, not learner data)', exact: true });
                const mapHeading = hero.getByRole('heading', { name: 'Mastery Map', exact: true });
                const geometry = await hero.evaluate(node => {
                    const title = node.querySelector('h1').getBoundingClientRect(), map = node.children[1].getBoundingClientRect();
                    const copy = node.firstElementChild.getBoundingClientRect();
                    return { title: { x: title.x, bottom: title.bottom }, map: { x: map.x, top: map.top }, copy: { right: copy.right, bottom: copy.bottom } };
                });
                if (width >= 1200) assert(geometry.map.x > geometry.copy.right, `the restored hero puts the map to the right: ${JSON.stringify(geometry)}`);
                else assert(geometry.map.top >= geometry.copy.bottom, 'the original responsive order stacks the map after the copy');
                assert.equal(await hero.getByRole('status').count(), 0, 'the original illustration has no selected-skill detail panel');
                if (width >= 600) {
                    await page.waitForFunction(() => { const glyphs = document.querySelectorAll('.react-flow__node button svg'); return glyphs.length === 6 && [...glyphs].every(node => getComputedStyle(node).visibility === 'visible'); });
                    const buttons = graph.locator('.react-flow__node button');
                    assert.equal(await buttons.count(), 6);
                    assert.deepEqual(await buttons.first().evaluate(node => [node.offsetWidth, node.offsetHeight]), [220, 72], 'public nodes use the original application geometry');
                    assert.equal(await graph.getByRole('button', { pressed: true }).count(), 0, 'the original map starts without a selected skill');
                    const functions = graph.getByRole('button', { name: /^Functions, Unknown/ });
                    await functions.focus(); await page.keyboard.press('Enter');
                    await graph.getByRole('button', { name: /^Functions, Unknown/, pressed: true }).waitFor();
                    assert.equal(await functions.getAttribute('aria-pressed'), 'true');
                    await page.waitForFunction(() => { const path = document.querySelector('[data-id="output->functions"] path.react-flow__edge-path'); return path && getComputedStyle(path).strokeDasharray === 'none'; });
                    await page.keyboard.press('Escape');
                    await graph.getByRole('button', { name: /^Functions, Unknown/, pressed: false }).waitFor();
                    assert.equal(await functions.getAttribute('aria-pressed'), 'false');
                    await hero.getByRole('button', { name: 'Show list', exact: true }).click();
                }
                const list = hero.getByRole('list', { name: 'Example skills (illustration, not learner data)', exact: true });
                assert.equal(await list.getByRole('listitem').count(), 6);
                assert.equal(await list.getByRole('button').count(), 0, 'the list restores the original read-only rows');
                for (const name of ['Variables', 'Expressions', 'Output', 'Conditionals', 'Loops', 'Functions']) await list.getByText(name, { exact: true }).waitFor();
                assert.equal(await list.getByText('Builds on Expressions', { exact: true }).count(), 2);
                if (width >= 600) {
                    await hero.getByRole('button', { name: 'Show map', exact: true }).click();
                    await graph.getByRole('button', { name: /^Loops, Weak/ }).click();
                    assert.equal(await graph.getByRole('button', { name: /^Loops, Weak/ }).getAttribute('aria-pressed'), 'true');
                    await hero.getByRole('button', { name: 'Show list', exact: true }).click();
                    await hero.getByRole('button', { name: 'Show map', exact: true }).click();
                    assert.equal(await graph.getByRole('button', { name: /^Loops, Weak/ }).getAttribute('aria-pressed'), 'true', 'Show list does not change the original graph selection');
                }
                assert.deepEqual(requests, ['/api/auth/refresh'], 'only the public shell restores its session; the illustration reads no learner data');
                assert(assets.some(value => /ExampleMasteryMap-/.test(value)), 'the illustration remains a lazy chunk');
                assert(!assets.some(value => /Preview|MasteryMapPage|SkillGraphEditor/.test(value)), 'public showcase does not load private screens');
                assert.equal(await page.getByRole('link', { name: 'Already an instructor? Sign in', exact: true }).getAttribute('href'), '/login');
                const instructorLink = page.getByRole('link', { name: 'Already an instructor? Sign in', exact: true });
                await page.keyboard.press('Tab'); await instructorLink.focus();
                const focus = await instructorLink.evaluate(node => { const sample = document.createElement('span'); sample.style.color = 'var(--mui-palette-roles-focus-ring)'; node.append(sample); const expected = getComputedStyle(sample).color; sample.remove(); return { color: getComputedStyle(node).outlineColor, expected }; });
                assert.equal(focus.color, focus.expected, 'canvas links use the canvas focus role');

                await noOverflow(page);
                await page.locator('main').focus();
                await page.screenshot({ path: path.join(dir, `PR343-landing-${width}-${preference}.png`), fullPage: true });
                const count = requests.length;
                if (preference === 'system') {
                    await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'light');
                    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'dark');
                    assert.equal(requests.length, count, 'theme changes do not refetch illustration data');
                }
                if ([320, 1440].includes(width)) {
                    if (width >= 600) await hero.getByRole('button', { name: 'Show list', exact: true }).click();
                    await page.evaluate(() => document.documentElement.style.fontSize = '200%'); await noOverflow(page);
                    const cta = hero.getByRole('link', { name: 'Browse courses', exact: true }); await page.keyboard.press('Tab'); await cta.focus();
                    assert(await cta.evaluate(node => node.matches(':focus-visible')), 'the course CTA remains keyboard reachable with enlarged text');
                }
                return { width, preference };
            });
        }
        for (const [consumer, width, height, preference] of [['lesson', 1440, 900, 'light'], ['lesson', 1440, 500, 'dark'], ['lesson', 1199, 700, 'system'], ['home', 1440, 700, 'system'], ['course', 1440, 700, 'dark']]) {
            await run(`PR343 aside ${consumer} ${width}x${height} ${preference}`, width, preference, 'Learner', async ({ page, api, open }) => {
                await page.setViewportSize({ width, height });
                api.lesson.contentMarkdown = '# Introduction\n\n' + 'Reader prose remains in normal document flow.\n\n'.repeat(100);
                await page.route('**/api/me/up-next/replies*', route => {
                    const url = new URL(route.request().url()), index = +(url.searchParams.get('page') || 0);
                    const content = [1, 2, 3].map(n => ({ id: `00000000-0000-4000-8098-${String(n).padStart(12, '0')}`, courseId: api.ids.course, courseTitle: 'Introduction to Programming', resourceId: api.ids.lesson, quizId: null, kind: 'REPLY', title: `Reply ${n}`, occurredAt: '2026-12-06T08:00:00Z', scorePercentage: null, body: 'A reply from your instructor. ' .repeat(12) }));
                    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content, page: index, size: 3, totalPages: 1, totalElements: 3 }) });
                });
                const target = consumer === 'home' ? '/home' : `/courses/${api.ids.course}/${consumer === 'course' ? 'learn' : `lessons/${api.ids.lesson}`}`;
                await open(target); await page.getByRole('region', { name: 'Replies', exact: true }).waitFor();
                const aside = page.locator('aside [data-contextual-scroll]');
                if (width < 1200) {
                    assert.equal(await aside.evaluate(node => getComputedStyle(node).overflowY), 'visible');
                    assert.equal(await aside.getAttribute('tabindex'), null);
                    const before = await page.evaluate(() => scrollY);
                    await aside.hover(); await page.mouse.wheel(0, 500);
                    await page.waitForFunction(value => scrollY > value + 20, before);
                } else {
                    await page.waitForFunction(() => { const node = document.querySelector('[data-contextual-scroll]'); return node && node.scrollHeight > node.clientHeight + 50 && node.tabIndex === 0; });
                    const initial = await aside.evaluate(node => ({ scroll: node.scrollTop, height: node.clientHeight, full: node.scrollHeight, document: scrollY, background: getComputedStyle(node.closest('aside')).backgroundColor, top: node.getBoundingClientRect().top, header: document.querySelector('[data-sticky-header]').getBoundingClientRect().bottom }));
                    assert(initial.top >= initial.header, 'the scroll region clears the actual sticky header');
                    near(initial.top,initial.header,'the scrolling viewport reaches the header boundary');
                    const inset=await aside.evaluate(node=>({bottom:node.getBoundingClientRect().bottom,viewport:innerHeight,padding:getComputedStyle(node).paddingTop,outer:getComputedStyle(node.closest('aside')).paddingTop}));
                    near(inset.bottom,inset.viewport-8,'the viewport uses the available height');assert.equal(inset.padding,'40px');assert.equal(inset.outer,'0px','vertical padding scrolls inside the viewport');
                    await aside.hover(); await page.mouse.wheel(0, 350);
                    await page.waitForFunction(() => document.querySelector('[data-contextual-scroll]').scrollTop > 20);
                    assert.equal(await page.evaluate(() => scrollY), initial.document, 'wheel over overflow stays in the aside');
                    await aside.focus(); await page.keyboard.press('End');
                    await page.waitForFunction(() => { const el = document.querySelector('[data-contextual-scroll]'); return el.scrollTop >= el.scrollHeight - el.clientHeight - 2; });
                    await page.waitForTimeout(250);
                    await aside.hover();
                    const atBottom = await page.evaluate(() => scrollY); await page.mouse.wheel(0, 500);
                    await page.waitForTimeout(100); assert.equal(await page.evaluate(() => scrollY), atBottom, 'overscroll does not chain to the Reader');
                    await page.screenshot({ path: path.join(dir, `PR343-aside-${consumer}-${height}-${preference}.png`), fullPage: true });
                    if (consumer === 'lesson' && height === 900) {
                        const offset = await aside.evaluate(node => node.scrollTop);
                        for (const viewport of [{ width: 1199, height: 900 }, { width: 1440, height: 180 }]) {
                            await page.setViewportSize(viewport);
                            await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-contextual-scroll]')).overflowY === 'visible');
                            await page.setViewportSize({ width, height });
                            await page.waitForFunction(value => Math.abs(document.querySelector('[data-contextual-scroll]').scrollTop - value) < 3, offset);
                        }
                        await page.locator('article').hover(); await page.mouse.wheel(0, 400);
                        await page.waitForFunction(value => scrollY > value + 20, atBottom);
                        const discussion = page.getByRole('link', { name: 'Open discussion', exact: true }).first();
                        await discussion.focus(); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                        const asideTop = await aside.evaluate(node => node.scrollTop);
                        await discussion.press('Enter');
                        await page.locator('h1').first().waitFor();
                        await page.goBack(); await page.getByRole('region', { name: 'Replies', exact: true }).waitFor();
                        // Content may return through loading; its own history store waits for a usable height.
                        await page.waitForFunction(value => Math.abs(document.querySelector('[data-contextual-scroll]').scrollTop - value) < 3, asideTop).catch(async error => { throw new Error(`${error.message}; expected ${asideTop}, returned ${JSON.stringify(await aside.evaluate(node => ({ top: node.scrollTop, height: node.clientHeight, full: node.scrollHeight, document: scrollY })))}`); });
                    }
                }
                return noOverflow(page);
            });
        }
        await run('PR343 review responsive map toggle focus', 1440, 'light', null, async ({ page, open }) => {
            await open('/');
            const toggle = page.getByRole('button', { name: 'Show list', exact: true });
            await toggle.focus(); await page.keyboard.press('Enter');
            assert(await page.getByRole('button', { name: 'Show map', exact: true }).evaluate(node => node === document.activeElement));
            await page.setViewportSize({ width: 599, height: 900 });
            await page.waitForFunction(() => document.activeElement?.textContent === 'Mastery Map');
            await page.setViewportSize({ width: 1440, height: 900 });
            const heading = page.getByRole('heading', { name: 'Mastery Map', exact: true });
            await heading.focus(); await page.setViewportSize({ width: 599, height: 900 });
            assert(await heading.evaluate(node => node === document.activeElement), 'the surviving heading keeps focus');
            await page.setViewportSize({ width: 1440, height: 900 });
            const outside = page.locator('header').getByRole('link', { name: 'Sign in', exact: true });
            await outside.focus(); await page.setViewportSize({ width: 599, height: 900 });
            assert(await outside.evaluate(node => node === document.activeElement), 'removing an unfocused toggle does not steal outside focus');
        });
        await run('PR343 original graph and application defaults', 1440, 'light', 'Learner', async ({ page, api, open }) => {
            api.base.state.restore = false; await open('/');
            const node = page.getByRole('button', { name: /^Loops, Weak/ }); await node.waitFor(); await node.focus();
            const example = page.getByRole('group', { name: 'Example skill map (illustration, not learner data)', exact: true });
            assert.deepEqual(await node.evaluate(element => [element.offsetWidth, element.offsetHeight]), [220, 72]);
            await page.waitForFunction(() => document.querySelector('[aria-label="Example skill map (illustration, not learner data)"]').dataset.ready === 'true');
            const original = await example.locator('.react-flow__viewport').getAttribute('style');
            await page.setViewportSize({ width: 1200, height: 900 });
            assert.equal(await example.locator('.react-flow__viewport').getAttribute('style'), original, 'the original graph does not refit on resize');
            assert(await node.evaluate(element => element === document.activeElement));
            await page.setViewportSize({ width: 599, height: 900 });
            await page.getByRole('list', { name: 'Example skills (illustration, not learner data)', exact: true }).waitFor();
            assert(await page.getByRole('heading', { name: 'Mastery Map', exact: true }).evaluate(element => element === document.activeElement));
            await page.setViewportSize({ width: 1440, height: 900 });
            api.base.state.restore = true; await open(`/courses/${api.ids.course}/mastery`);
            const production = page.locator('.react-flow__node button').first(); await production.waitFor();
            assert.deepEqual(await production.evaluate(node => ({ width: node.offsetWidth, height: node.offsetHeight })), { width: 220, height: 72 });
            const canvas = page.getByRole('group', { name: 'Skill map for Introduction to Programming', exact: true });
            const box = await canvas.boundingBox();
            const transform = () => canvas.locator('.react-flow__viewport').getAttribute('style');
            const initial = await transform();
            await page.mouse.move(box.x + box.width - 40, box.y + box.height - 40); await page.mouse.down();
            await page.mouse.move(box.x + box.width - 120, box.y + box.height - 40, { steps: 5 }); await page.mouse.up();
            const panned = await transform(); assert.notEqual(panned, initial);
            await page.setViewportSize({ width: 1200, height: 900 });
            assert.equal(await transform(), panned, 'application resize preserves the user viewport');
            return noOverflow(page);
        });
        for (const width of [320, 1440]) {
            await run(`PR343 mastery animation ${width}`, width, width === 320 ? 'dark' : 'light', null, async ({ page, open, requests }) => {
                // Start static so no unrecorded autoplay phase elapses before the clock is paused.
                await page.clock.install();
                await open('/');
                const example = page.locator('[data-mastery-example]'); await example.waitFor();
                if (width >= 600) {
                    await example.locator('[data-ready="true"]').waitFor();
                    await page.waitForFunction(() => document.querySelectorAll('[aria-label="Example skill map (illustration, not learner data)"] .react-flow__edge-path').length === 5);
                }
                await example.scrollIntoViewIfNeeded();
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
                await example.getByRole('button', { name: 'Play illustration', exact: true }).click();
                await example.getByRole('button', { name: 'Pause illustration', exact: true }).click();
                await page.emulateMedia({ reducedMotion: 'no-preference' });
                // Flush React Flow's pending measurement after fast-forwarding the clock.
                await page.clock.runFor(32);
                if (width >= 600) await page.waitForFunction(() => document.querySelectorAll('[aria-label="Example skill map (illustration, not learner data)"] .react-flow__edge-path').length === 5);
                const initialExample = Number(await example.getAttribute('data-mastery-example'));
                const graph = example.getByRole('group', { name: 'Example skill map (illustration, not learner data)', exact: true });
                const viewport = width >= 600 ? await graph.locator('.react-flow__viewport').getAttribute('style') : null;
                const geometry = () => graph.evaluate(node => ({
                    nodes: [...node.querySelectorAll('.react-flow__node')].map(item => [item.dataset.id, item.style.transform]),
                    // React Flow's DOM measurement has subpixel floating-point noise.
                    edges: [...node.querySelectorAll('.react-flow__edge')].map(item => [item.dataset.id, item.querySelector('path.react-flow__edge-path').getAttribute('d').replace(/-?\d+(?:\.\d+)?/g, value => String(Math.round(Number(value) * 1000) / 1000))]),
                }));
                const originalGeometry = width >= 600 ? await geometry() : null;
                const exampleHeight = (await example.boundingBox()).height;
                const journey = example.getByRole('group', { name: 'Illustrative quiz journey', exact: true });
                const currentCaption = journey.locator('[data-current="true"]');
                const expected = [
                    ['Weak', 'Learning', 'Unknown', 'Loops'],
                    ['Learning', 'Learning', 'Unknown', 'Loops'],
                    ['Mastered', 'Learning', 'Unknown', 'Loops'],
                    ['Mastered', 'Mastered', 'Unknown', 'Conditionals'],
                    ['Mastered', 'Mastered', 'Unknown', 'Functions'],
                    ['Mastered', 'Mastered', 'Learning', 'Functions'],
                    ['Mastered', 'Mastered', 'Mastered', 'Functions'],
                ];
                await example.getByRole('button', { name: 'Play illustration', exact: true }).click();
                for (let step = 1; step <= 7; step++) {
                    const index = (initialExample + step) % 7;
                    await page.clock.runFor(5000);
                    // React Flow propagates controlled node data on the following frame.
                    await page.clock.runFor(32);
                    assert.equal(await example.getAttribute('data-mastery-example'), String(index));
                    near((await example.boundingBox()).height, exampleHeight, 'cycling states keeps the illustration height');
                    const [loops, conditionals, functions, focused] = expected[index];
                    const states = { Variables: 'Mastered', Expressions: 'Mastered', Output: 'Mastered', Loops: loops, Conditionals: conditionals, Functions: functions };
                    for (const [name, state] of Object.entries(states)) {
                        const skill = width >= 600 ? graph.getByRole('button', { name: new RegExp(`^${name}, ${state},`) })
                            : example.locator(`li[data-skill="${name.toLowerCase()}"]`).getByText(state, { exact: true });
                        await skill.waitFor({ state: 'attached' });
                    }
                    await currentCaption.getByRole('heading', { name: focused, exact: true }).waitFor();
                    await currentCaption.getByText(states[focused], { exact: true }).waitFor();
                    if (index === 1) {
                        const animated = await example.locator('.react-flow__node button > [aria-hidden="true"], li svg').evaluateAll(nodes => nodes.filter(node => getComputedStyle(node).animationName !== 'none').map(node => node.closest('[data-skill], .react-flow__node').getAttribute('data-skill') || node.closest('.react-flow__node').getAttribute('data-id')));
                        assert.deepEqual(animated, ['loops'], 'only the newly assessed skill receives state motion');
                    }
                    assert((await currentCaption.textContent()).includes('Builds on ' + (focused === 'Functions' ? 'Output' : 'Expressions')));
                    assert.equal(await currentCaption.getAttribute('data-mastery-caption'), String(index));
                    assert.equal(await journey.getByText(/^Illustrative quiz journey · \d+ of \d+$/).count(), 0);
                    assert.equal(await journey.getByText('Mastery follows submitted quiz evidence, not lesson completion.', { exact: true }).count(), 0);
                    if (index === 0) assert((await currentCaption.textContent()).includes('Replay: '), 'the first caption identifies a replay without a footer counter');
                    if (width >= 600) {
                        assert.equal(await graph.locator('.react-flow__viewport').getAttribute('style'), viewport, 'state examples never refit the graph');
                        assert.deepEqual(await geometry(), originalGeometry, 'state transitions preserve every node position and prerequisite path');
                    }
                    else {
                        const rows = await example.getByRole('list', { name: 'Example skills (illustration, not learner data)', exact: true }).getByRole('listitem').evaluateAll(items => items.map(item => {
                            const [name, tag] = [...item.children].map(node => node.getBoundingClientRect());
                            return { overlap: name.right > tag.left + 1, right: tag.right, limit: item.getBoundingClientRect().right };
                        }));
                        assert(rows.every(row => !row.overlap && row.right <= row.limit + 1), JSON.stringify(rows));
                    }
                }
                // Seek the authored CSS effect to its middle to verify direction and pause,
                // independently of the JS clock controlling the five-second quiz steps.
                const departingCaption = journey.locator(`[data-mastery-caption="${(initialExample + 6) % 7}"]`);
                const transforms = await journey.evaluate(node => {
                    const slides = [...node.querySelectorAll('[data-mastery-caption]')];
                    for (const slide of slides) for (const animation of slide.getAnimations()) animation.currentTime = 200;
                    return slides.filter(slide => slide.getAnimations().length).map(slide => ({ current: slide.dataset.current, x: new DOMMatrixReadOnly(getComputedStyle(slide).transform).m41 }));
                });
                assert(transforms.some(slide => slide.current === 'true' && slide.x > 0), JSON.stringify(transforms));
                assert(transforms.some(slide => slide.current === 'false' && slide.x < 0), JSON.stringify(transforms));
                await example.getByRole('button', { name: 'Pause illustration', exact: true }).click();
                for (const slide of [currentCaption, departingCaption]) assert.equal(await slide.evaluate(node => getComputedStyle(node).animationPlayState), 'paused');
                const paused = await currentCaption.evaluate(async node => { const animation = node.getAnimations()[0]; await animation.ready; return animation.currentTime; });
                await page.clock.runFor(12000);
                near(await currentCaption.evaluate(node => node.getAnimations()[0].currentTime), paused, 'Pause freezes the sliding caption');
                assert.equal(await example.getAttribute('data-mastery-example'), String(initialExample), 'Pause stops automatic changes');
                // A fresh static mount starts a known full dwell; frame flushing in the journey above must not
                // become an assumed timer phase for this independent remaining-time oracle.
                await page.emulateMedia({ reducedMotion: 'reduce' });
                await page.clock.resume(); // let bootstrap/Suspense mount before freezing this new static instance
                await page.reload(); await example.waitFor(); await example.scrollIntoViewIfNeeded();
                await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
                await page.clock.runFor(32);
                assert.equal(await example.getAttribute('data-mastery-example'), '0');
                await example.getByRole('button', { name: 'Play illustration', exact: true }).click();
                await page.clock.runFor(1600);
                await example.getByRole('button', { name: 'Pause illustration', exact: true }).click();
                await page.clock.runFor(12000);
                assert.equal(await example.getAttribute('data-mastery-example'), '0');
                await example.getByRole('button', { name: 'Play illustration', exact: true }).click();
                await page.clock.runFor(3399);
                assert.equal(await example.getAttribute('data-mastery-example'), '0', 'resume preserves the 3400ms remaining dwell');
                await page.clock.runFor(1);
                await page.clock.runFor(32); // commit the timer's React/graph update
                const next = 1;
                assert.equal(await example.getAttribute('data-mastery-example'), String(next));
                await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
                await page.waitForFunction(() => document.querySelector('[data-mastery-example]').dataset.examplePlaying === 'false');
                await page.clock.runFor(12000);
                assert.equal(await example.getAttribute('data-mastery-example'), String(next), 'hidden documents do not advance examples');
                await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
                await page.waitForFunction(() => document.querySelector('[data-mastery-example]').dataset.examplePlaying === 'true');
                await page.clock.runFor(5000);
                assert.equal(await example.getAttribute('data-mastery-example'), String((next + 1) % 7));
                await page.getByRole('contentinfo').scrollIntoViewIfNeeded();
                await page.clock.runFor(32);
                await page.waitForFunction(() => document.querySelector('[data-mastery-example]').dataset.examplePlaying === 'false');
                const offscreen = await example.getAttribute('data-mastery-example');
                await page.clock.runFor(12000);
                assert.equal(await example.getAttribute('data-mastery-example'), offscreen, 'offscreen examples stop advancing');
                await example.scrollIntoViewIfNeeded();
                await page.clock.runFor(32);
                await page.waitForFunction(() => document.querySelector('[data-mastery-example]').dataset.examplePlaying === 'true');
                await page.clock.runFor(5000);
                assert.equal(await example.getAttribute('data-mastery-example'), String((Number(offscreen) + 1) % 7));
                assert.deepEqual(requests, ['/api/auth/refresh', '/api/auth/refresh'], 'each mount only checks the public session; illustration reads no learner data');
                await page.screenshot({ path: path.join(dir, `PR343-mastery-animation-${width}.png`), fullPage: true, animations: 'disabled' });
                return noOverflow(page);
            });
            await run(`PR343 mastery reduced motion ${width}`, width, 'light', null, async ({ page, open }) => {
                await page.clock.install(); await open('/');
                const example = page.locator('[data-mastery-example]'); await example.waitFor();
                if (width >= 600) {
                    await example.locator('[data-ready="true"]').waitFor();
                    await page.waitForFunction(() => document.querySelectorAll('[aria-label="Example skill map (illustration, not learner data)"] .react-flow__edge-path').length === 5);
                }
                await example.scrollIntoViewIfNeeded();
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
                assert.equal(await example.getAttribute('data-example-playing'), 'false');
                await page.clock.runFor(20000);
                assert.equal(await example.getAttribute('data-mastery-example'), '0', 'reduced motion starts static');
                await example.getByRole('button', { name: 'Play illustration', exact: true }).click();
                await page.clock.runFor(5000);
                await page.clock.runFor(32);
                assert.equal(await example.getAttribute('data-mastery-example'), '1', 'explicit Play can advance the quiz journey');
                const caption = example.locator('[data-current="true"]');
                assert.equal(await caption.evaluate(node => getComputedStyle(node).animationName), 'none');
                const glyph = example.locator('.react-flow__node[data-id="loops"] button > [aria-hidden="true"], li[data-skill="loops"] svg').first();
                assert.equal(await glyph.evaluate(node => getComputedStyle(node).animationName), 'none', 'reduced motion keeps transitions instant');
                await example.getByRole('button', { name: 'Pause illustration', exact: true }).click();
                await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.clock.runFor(12000);
                assert.equal(await example.getAttribute('data-mastery-example'), '1', 'explicit Pause survives a preference change');
                return noOverflow(page);
            });
        }
        for (const preference of ['light', 'dark', 'system']) {
            await run(`PR343 semantic links ${preference}`, 1440, preference, 'Learner', async ({ page, api, open }) => {
                await open(`/courses/${api.ids.course}/lessons/${api.ids.lesson}`);
                const link = page.locator('aside a.MuiLink-root').filter({ hasText: api.skill.name }).first();
                await link.waitFor();
                const initial = await link.evaluate(node => {
                    const sample = document.createElement('span'); sample.style.color = 'var(--mui-palette-roles-accent-linkOnTint)'; node.append(sample); const expected = getComputedStyle(sample).color; sample.remove();
                    return { color: getComputedStyle(node).color, expected, href: node.getAttribute('href'), height: node.getBoundingClientRect().height };
                });
                assert.equal(initial.color, initial.expected); assert(initial.href.includes('/mastery?skill='), initial.href); assert(initial.height >= 44);
                await link.hover();
                await page.waitForFunction(() => { const node = document.querySelector('aside a.MuiLink-root'); const sample = document.createElement('span'); sample.style.color = 'var(--mui-palette-roles-accent-linkHover)'; node.append(sample); const expected = getComputedStyle(sample).color; sample.remove(); return node.matches(':hover') && getComputedStyle(node).color === expected; });
                const hover = await link.evaluate(node => { const sample = document.createElement('span'); sample.style.color = 'var(--mui-palette-roles-accent-linkHover)'; node.append(sample); const expected = getComputedStyle(sample).color; sample.remove(); return { color: getComputedStyle(node).color, expected, line: getComputedStyle(node).textDecorationLine }; });
                assert.equal(hover.color, hover.expected); assert(hover.line.includes('underline'));
                await page.keyboard.press('Tab'); await link.focus();
                assert(await link.evaluate(node => node.matches(':focus-visible') && getComputedStyle(node).outlineStyle !== 'none'));
                await link.press('Enter'); await page.getByRole('heading', { name: 'Mastery Map', exact: true }).waitFor();
                assert(new URL(page.url()).searchParams.get('skill'), 'native route destination keeps the skill query');
                return { initial, hover };
            });
        }
        await run('PR343 filtered readiness and typed task pages', 1440, 'light', 'Instructor', async ({ page, api, open, requests }) => {
            const ids = Array.from({ length: 6 }, (_, index) => `00000000-0000-4000-8097-${String(index + 1).padStart(12, '0')}`);
            await page.route('**/api/me/teaching/readiness*', route => {
                const index = +(new URL(route.request().url()).searchParams.get('page') || 0);
                const content = (index ? [5] : [0, 1, 2, 3, 4]).map(n => ({ courseId: ids[n], courseTitle: `Readiness ${n}`, problems: index ? ['A published lesson needs a skill mapping.'] : [] }));
                return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content, page: index, size: 5, totalPages: 2, totalElements: 6 }) });
            });
            const notices = ids.map((id, index) => ({ id, type: index % 2 ? 'REPLY' : 'GRADING', destination: { kind: index % 2 ? 'DISCUSSION' : 'GRADING', courseId: api.ids.course, resourceId: index % 2 ? api.ids.lesson : api.ids.assignment }, message: `Task ${index + 1}`, read: false, createdAt: `2026-12-06T08:0${5 - index}:00Z` }));
            await page.route('**/api/me/notifications/activity*', route => {
                const index = +(new URL(route.request().url()).searchParams.get('page') || 0);
                return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: notices.slice(index * 5, index * 5 + 5), page: index, size: 5, totalPages: 2, totalElements: 6 }) });
            });
            const adjacentRead = page.waitForResponse(response => {
                const url = new URL(response.url());
                return url.pathname === '/api/me/teaching/readiness' && url.searchParams.get('page') === '1';
            });
            await open('/teach');
            const readiness = page.getByRole('region', { name: 'Adaptive readiness', exact: true }), tasks = page.getByRole('region', { name: 'Task updates', exact: true });
            await readiness.getByText('No eligible items here. Keep browsing.', { exact: true }).waitFor();
            await tasks.getByText('Task 1', { exact: true }).waitFor();
            await waitForAcknowledgement((await adjacentRead).finished());
            assert.equal(requests.filter(value => value.startsWith('/api/me/teaching/readiness')).length, 2, 'only the current page and its immediate neighbour are read');
            await readiness.getByRole('button', { name: 'Next entry', exact: true }).click(); await readiness.getByText('Readiness 5', { exact: true }).waitFor();
            for (let index = 1; index <= 6; index++) {
                if (index > 1) await tasks.getByRole('button', { name: 'Next entry', exact: true }).click();
                await tasks.getByText(`Task ${index}`, { exact: true }).waitFor();
                const timestamp = tasks.locator('time');
                assert.equal(await timestamp.count(), 1);
                assert.equal(await timestamp.getAttribute('datetime'), notices[index - 1].createdAt);
                assert.equal(await timestamp.textContent(), await page.evaluate(value => new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }), notices[index - 1].createdAt));
                assert.equal(await tasks.locator('[data-guidance-tone]').getAttribute('data-guidance-tone'), index % 2 ? 'butter' : 'sky');
            }
            assert.equal(await tasks.getByRole('button', { name: 'Next entry', exact: true }).getAttribute('aria-disabled'), 'true');
            const taskRevalidation = page.waitForResponse(response => {
                const url = new URL(response.url());
                return url.pathname === '/api/me/notifications/activity' && url.searchParams.get('page') === '0';
            });
            await tasks.getByRole('button', { name: 'Previous entry', exact: true }).click(); await tasks.getByText('Task 5', { exact: true }).waitFor();
            await waitForAcknowledgement((await taskRevalidation).finished());
            assert.equal(requests.filter(value => value.startsWith('/api/me/notifications/activity')).length, 4, 'task prefetch and activation revalidation stay independent of readiness');
            assert(requests.filter(value => value.startsWith('/api/me/notifications')).every(value => !value.includes('/read')), 'opening activity performs no acknowledgement');
            return noOverflow(page);
        });
        await run('syntax worker responsiveness and cancellation',390,'dark','Learner',async({page,api,open})=>{
            await page.addInitScript(()=>{
                const NativeWorker=Worker;
                window.__syntaxWork={started:0,active:0,maxActive:0,gap:0,holdNext:false,held:false,cancelledHeld:false};
                window.Worker=class extends NativeWorker {
                    stopped=false;
                    constructor(...args){super(...args);const s=window.__syntaxWork;s.started++;s.active++;s.maxActive=Math.max(s.maxActive,s.active);}
                    postMessage(message){
                        const s=window.__syntaxWork;
                        if(s.holdNext){
                            s.holdNext=false;s.held=true;this.heldAt=performance.now();
                            // Keep this job pending without a natural completion; navigate before its one-second timeout.
                            queueMicrotask(()=>document.querySelector('main a[href$="/learn"]').click());
                        } else super.postMessage(message);
                    }
                    terminate(){if(!this.stopped){this.stopped=true;const s=window.__syntaxWork;s.active--;if(this.heldAt!==undefined){s.cancelledHeld=true;s.cancelAfter=performance.now()-this.heldAt;}}super.terminate();}
                };
                let prior=performance.now();setInterval(()=>{const now=performance.now();if(window.__syntaxWork.active)window.__syntaxWork.gap=Math.max(window.__syntaxWork.gap,now-prior);prior=now;},20);
            });
            const source='a'.repeat(49_000);
            api.lesson.contentMarkdown=['ts','csharp','cpp','c'].map(language=>'```'+language+'\n'+source+'\n```').join('\n\n')+'\n\n```js\nconst ready = 1;\n```';
            await open(`/courses/${api.ids.course}/lessons/${api.ids.lesson}`);
            await page.waitForFunction(()=>window.__syntaxWork.started>0);
            await page.getByRole('button',{name:'Course outline',exact:true}).click({timeout:1000});
            await page.getByRole('button',{name:'Close course outline',exact:true}).waitFor({timeout:1000});await page.keyboard.press('Escape');
            await page.locator('pre .hljs-keyword').waitFor({timeout:15_000});
            await page.waitForFunction(()=>window.__syntaxWork.started>0&&window.__syntaxWork.active===0);
            assert.deepEqual(await page.locator('main pre code').allTextContents(),[source,source,source,source,'const ready = 1;']);
            const work=await page.evaluate(()=>window.__syntaxWork);
            assert.equal(work.maxActive,1,'grammar jobs share a single active worker');
            assert(work.gap<1000,`UI thread stayed responsive: ${JSON.stringify(work)}`);
            await page.getByRole('button',{name:'Copy code',exact:true}).first().click();assert.equal(await page.evaluate(()=>window.__copiedCode),source);
            await page.getByRole('link',{name:'Introduction to Programming',exact:true}).click();
            await page.evaluate(()=>{window.__syntaxWork.holdNext=true;});
            await page.locator(`main a[href="/courses/${api.ids.course}/lessons/${api.ids.lesson}"]`).first().click();
            await page.waitForFunction(()=>window.__syntaxWork.cancelledHeld&&window.__syntaxWork.active===0);
            assert.equal(new URL(page.url()).pathname,`/courses/${api.ids.course}/learn`);
            const cancellation=await page.evaluate(()=>window.__syntaxWork);
            assert(cancellation.held&&cancellation.cancelAfter<1000,`owned unmount cancels pending work before timeout: ${JSON.stringify(cancellation)}`);
            return {work,cancellation};
        });
        await run('syntax worker load failure',390,'dark','Learner',async({page,api,open})=>{
            const source='const intact = "worker unavailable";';api.lesson.contentMarkdown='```js\n'+source+'\n```';
            const failed=page.waitForEvent('requestfailed',request=>request.url().includes('/codeHighlight.worker-'));
            await page.route('**/codeHighlight.worker-*.js',route=>route.abort());
            await open(`/courses/${api.ids.course}/lessons/${api.ids.lesson}`);await failed;
            assert.equal(await page.locator('main pre code').textContent(),source);
            await page.getByRole('button',{name:'Copy code',exact:true}).click();assert.equal(await page.evaluate(()=>window.__copiedCode),source);
            return noOverflow(page);
        });
        await run('syntax import failure',390,'dark','Learner',async({page,api,open})=>{
            const source='const intact = "<script>plain source</script>";';
            api.lesson.contentMarkdown='```js\n'+source+'\n```';
            const failed=page.waitForEvent('requestfailed',request=>request.url().includes('/codeHighlight-'));
            await page.route('**/codeHighlight-*.js',route=>route.abort());
            await open(`/courses/${api.ids.course}/lessons/${api.ids.lesson}`);
            await failed;const code=page.locator('main pre code').first();await code.waitFor();
            assert.equal(await code.textContent(),source);
            await page.getByRole('button',{name:'Copy code',exact:true}).first().click();
            assert.equal(await page.evaluate(()=>window.__copiedCode),source);
            return noOverflow(page);
        });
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
