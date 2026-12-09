import { createHash, randomUUID } from 'node:crypto';
import { request as playwrightRequest } from '@playwright/test';
import { expect, expectNoPageOverflow, signIn, signOut, target, test } from '../fixtures/auth-fixture';

/** CT30 real HTTP + PostgreSQL + production UI; no route interception or fabricated receipt. */
test('FE13 learner and Instructor Q&A, reports, hidden Lesson ownership and reply notification', { tag: '@catalogue-writer' }, async ({ page, request, learner, catalogue }, info) => {
    test.skip(!target.fixture, 'Creates resources only in this run’s disposable stack.'); test.setTimeout(240000);
    const url = (path: string) => new URL('/api' + path, target.api).href;
    const login = async (account: { email: string; password: string }) => {
        const client = await playwrightRequest.newContext();
        try { const response = await client.post(url('/auth/login'), { data: { email: account.email, password: account.password } }); expect(response.status()).toBe(200); return { Authorization: `Bearer ${(await response.json()).accessToken}` }; }
        finally { await client.dispose(); }
    };
    const teacher = await login(target.instructor!), member = await login(learner);
    const create = await request.post(url('/instructor/courses'), { headers: teacher, data: { title: `FE13 ${randomUUID()}`, description: 'Discussion integration', prerequisiteDescription: null } });
    expect(create.status()).toBe(201); const course = await create.json(); catalogue.track(course.id, teacher); const base = `/instructor/courses/${course.id}`;
    const ch = await request.post(url(`${base}/chapters`), { headers: teacher, data: { title: 'Canonical chapter' } }); expect(ch.status()).toBe(201); const chapter = await ch.json();
    const lessons = [];
    for (const title of ['Discussion lesson', 'Hidden lesson']) {
        const response = await request.post(url(`${base}/chapters/${chapter.id}/lessons`), { headers: teacher, data: { title, contentMarkdown: '## Real Lesson content\n\nRead this before asking a question.' } });
        expect(response.status()).toBe(201); lessons.push(await response.json());
    }
    const [lesson, hidden] = lessons;
    expect((await request.put(url(`${base}/lessons/${lesson.id}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200);
    expect((await request.put(url(`${base}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200); await catalogue.recordPopulation();
    expect((await request.put(url(`/courses/${course.id}/membership`), { headers: member })).status()).toBe(200);
    const discussion = `/lessons/${lesson.id}/discussion`;
    const hiddenDiscussion = `/lessons/${hidden.id}/discussion`;
    expect((await request.get(url(hiddenDiscussion), { headers: member })).status()).toBe(404);
    expect((await request.get(url(hiddenDiscussion), { headers: teacher })).status()).toBe(200);
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    await signIn(page, learner); await page.goto(`/courses/${course.id}/lessons/${lesson.id}`);
    await expect(page.getByRole('heading', { level: 2, name: 'Questions', exact: true })).toBeVisible();
    await expect(page.getByText('Ask the first question about this lesson.', { exact: true })).toBeVisible();
    await expect(page.locator('aside').getByRole('button', { name: 'Report lesson', exact: true })).toHaveCount(1);
    const content = '  Exact question\n<script>window.fe13Injected = true</script>\nhttps://example.test/no-link  ';
    await page.getByRole('textbox', { name: 'Ask a question' }).fill(content);
    const posted = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api' + discussion);
    await page.getByRole('button', { name: 'Post question', exact: true }).focus(); await page.keyboard.press('Enter');
    const postResponse = await posted; expect(postResponse.status()).toBe(201); const question = await postResponse.json(); expect(question.content).toBe(content);
    await expect(page.getByRole('textbox', { name: 'Ask a question' })).toHaveValue('');
    const section = page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: 'Questions', exact: true }) });
    await expect(section.getByText(content.trim(), { exact: false })).toBeVisible();
    expect(await section.locator('script,a[href="https://example.test/no-link"]').count()).toBe(0);
    expect(await page.evaluate(() => (window as Window & { fe13Injected?: boolean }).fe13Injected)).toBeUndefined();
    await section.getByRole('button', { name: /More actions/ }).first().click(); await page.getByRole('menuitem', { name: 'Report post', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Report post' }); await expect(dialog.getByRole('textbox', { name: 'Reason' })).toBeFocused();
    await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
    await expect(section.getByRole('button', {name: /More actions/}).first()).toBeFocused();
    await page.keyboard.press('Enter'); await page.getByRole('menuitem', {name: 'Report post', exact: true}).click();
    await dialog.getByRole('button', { name: 'Report', exact: true }).click(); await expect(dialog.getByText('Please enter a reason for reporting this content.', { exact: true })).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Reason' }).fill('  Verbatim post report\nreason  ');
    const reportResponse = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith(`/discussion/${question.id}/reports`));
    await dialog.getByRole('button', { name: 'Report', exact: true }).click(); expect((await reportResponse).status()).toBe(201);
    await expect(page.getByRole('status').filter({ hasText: 'Thanks. An administrator will review this report.' })).toBeVisible();
    await page.getByRole('button', { name: 'Report lesson', exact: true }).click();
    await page.getByRole('dialog', { name: 'Report lesson' }).getByRole('textbox', { name: 'Reason' }).fill('Lesson report');
    const lessonReport = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === `/api/lessons/${lesson.id}/reports`);
    await page.getByRole('dialog').getByRole('button', { name: 'Report', exact: true }).click(); expect((await lessonReport).status()).toBe(201);
    // Pagination is rebuilt from page zero after a local question; no duplicate from an optimistic prepend.
    for (let n = 0; n < 21; n++) expect((await request.post(url(discussion), { headers: member, data: { content: `Seed question ${n}` } })).status()).toBe(201);
    await page.getByRole('button', { name: 'Refresh questions', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Show more questions' })).toBeVisible();
    await page.getByRole('button', { name: 'Show more questions' }).click(); await expect(section.getByText(content.trim(), { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show more questions' })).toHaveCount(0);
    // A real authoritative GET must not discard an unsent reply on a still-visible question.
    await questionDraftRefresh();
    async function questionDraftRefresh() {
        const questionItem = section.locator('li').filter({ hasText: '<script>window.fe13Injected = true</script>' }).first();
        await questionItem.getByRole('button', { name: 'Reply', exact: true }).click();
        await questionItem.getByRole('textbox', { name: 'Your reply' }).fill('  retained browser draft\n  ');
        await page.getByRole('button', { name: 'Refresh questions', exact: true }).click();
        await page.getByRole('button', { name: 'Show more questions' }).click();
        await expect(questionItem.getByRole('textbox', { name: 'Your reply' })).toHaveValue('  retained browser draft\n  ');
        await questionItem.getByRole('button', { name: 'Cancel', exact: true }).click();
    }
    await signOut(page, learner); await signIn(page, target.instructor!, 'teach');
    const ownerReads: string[] = []; page.on('request', request => { if (request.method() === 'GET' && new URL(request.url()).pathname === '/api' + base) ownerReads.push(request.url()); });
    await page.goto(`/teach/courses/${course.id}/qa?lessonId=${lesson.id}`);
    await expect(page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Q&A', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Questions', exact: true })).toBeVisible(); expect(ownerReads).toHaveLength(1);
    await page.getByRole('button', { name: 'Show more questions' }).click();
    const questionItem = section.locator('li').filter({ hasText: '<script>window.fe13Injected = true</script>' }).first();
    await questionItem.getByRole('button', { name: 'Reply', exact: true }).click(); await questionItem.getByRole('textbox', { name: 'Your reply' }).fill('Instructor answer\nplain text');
    const replyResponse = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api' + discussion);
    await questionItem.getByRole('button', { name: 'Post reply' }).click();
    const replyHttp = await replyResponse; expect(replyHttp.status()).toBe(201); const reply = await replyHttp.json();
    await page.getByRole('button', { name: 'Show more questions' }).click(); await expect(section.getByText('Instructor answer plain text', { exact: false })).toBeVisible();
    const notifications = await request.get(url('/me/notifications?unreadOnly=false&page=0&size=100'), { headers: member }); expect(notifications.status()).toBe(200);
    // Java UUID.nameUUIDFromBytes uses MD5 plus the version/variant bits; bind the oracle to this reply.
    const digest = createHash('md5').update(`codemastery/notification/discussion-reply/${reply.id}`).digest();
    digest[6] = (digest[6] & 15) | 48; digest[8] = (digest[8] & 63) | 128;
    const hex = digest.toString('hex'), notificationId = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
    expect((await notifications.json()).content.filter((row: { id: string }) => row.id === notificationId))
        .toEqual([expect.objectContaining({ id: notificationId, message: 'New reply to your question in "Discussion lesson".' })]);
    await page.getByRole('combobox', { name: 'Lesson', exact: true }).click(); await page.getByRole('option', { name: 'Hidden lesson (hidden)', exact: true }).click();
    await expect(page.getByText('No questions on this lesson yet.', { exact: true })).toBeVisible(); expect(ownerReads).toHaveLength(1);
    await page.reload(); await expect(page.getByRole('combobox', { name: 'Lesson', exact: true })).toContainText('Hidden lesson (hidden)');
    await page.goto(`/teach/courses/${course.id}/qa?lessonId=${randomUUID()}`);
    await expect(page.getByText("This lesson isn't available in this course. Choose a lesson above.")).toBeVisible();
    await page.goto(`/teach/courses/${course.id}/qa?lessonId=${lesson.id}`);
    // FEFF is nonblank for the actual Java producer. The current UI and decoder must accept it verbatim.
    await page.getByRole('textbox', { name: 'Ask a question' }).fill('\uFEFF');
    const unicodePost = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api' + discussion);
    await page.getByRole('button', { name: 'Post question', exact: true }).click();
    const unicodeResponse = await unicodePost; expect(unicodeResponse.status()).toBe(201); expect((await unicodeResponse.json()).content).toBe('\uFEFF');
    await expect(page.getByRole('textbox', { name: 'Ask a question' })).toHaveValue('');
    await expect(page.getByRole('heading', { name: "Couldn't load questions" })).toHaveCount(0);
    for (const preference of ['Light', 'Dark', 'System']) {
        await page.setViewportSize({ width: 1440, height: 900 }); await page.getByRole('button', { name: /^Theme:/ }).click(); await page.getByRole('menuitemradio', { name: new RegExp(`^${preference}`) }).click();
        await page.emulateMedia({ colorScheme: 'dark' }); await expect(page.locator('html')).toHaveAttribute('data-color-scheme', preference === 'Light' ? 'light' : 'dark');
        for (const width of [360, 768, 1024, 1280, 1440]) { await page.setViewportSize({ width, height: 900 }); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            await expect.poll(async () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0); await expectNoPageOverflow(page);
            const targets = await section.locator('button').evaluateAll(buttons => buttons.filter(button => button.getBoundingClientRect().height > 0).map(button => ({name: button.textContent || button.getAttribute('aria-label'), height: button.getBoundingClientRect().height})));
            expect(targets.filter(target => target.height < 44), JSON.stringify(targets)).toEqual([]); if (width === 360 || width === 1440) await page.screenshot({ path: info.outputPath(`fe13-${preference}-${width}.png`), fullPage: true }); }
        if (preference === 'System') { await page.emulateMedia({ colorScheme: 'light' }); await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'light'); }
    }
    expect(errors).toEqual([]);
});
