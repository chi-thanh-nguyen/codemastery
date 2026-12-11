import { spawnSync } from 'node:child_process';
import { admittedWorkerRecord } from '../fixtures/host-identity.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { admitDisposableTarget } from '../fixtures/stack-recovery.mjs';
import type { MasteryMapResponse, MasteryStateCode, AdaptiveGuidanceResponse } from '../../frontend/src/features/mastery/types/masteryTypes';
import type { CourseProgress, PracticeRecommendationResponse } from '../../frontend/src/features/learning/types/learningTypes';
import type { APIRequestContext, Page, TestInfo, Locator, Frame, Response, Request } from '@playwright/test';
import { request as playwrightRequest } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { test, expect, target, registerThroughApi, newAccount, signIn, signOut, journeyTitle, expectNoPageOverflow, type Account } from '../fixtures/auth-fixture';

test.use({ actionTimeout: 15_000, navigationTimeout: 20_000 });

/** Keep the 44px CSS contract and tolerate only sub-centipixel engine rounding.
 * Poll the live locator because responsive replacement can detach an earlier node. */
async function expectLearningTarget(link:Locator, checkWidth=false) {
    await expect(link).toBeVisible();
    await expect.poll(()=>link.evaluate(el=>Number.parseFloat(getComputedStyle(el).minHeight)),{message:'Learning target CSS minimum is at least 44px'}).toBeGreaterThanOrEqual(44);
    await expect.poll(async()=>{const box=await link.boundingBox();return !!box && Math.round(box.height*100)/100>=44 && (!checkWidth || Math.round(box.width*100)/100>=44);},{message:'Learning target is visible and at least 44px'}).toBe(true);
}

/** Require rendered bounds/text and read alignment in one snapshot. scrollWidth alone
 * cannot detect the fixed bar painting beneath the shell's clipped aside. */
async function lessonTextLayout(article: Locator) {
    return article.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        const actions = element.querySelector<HTMLElement>('[role="region"][aria-label="Lesson actions"]');
        const bar = actions?.getBoundingClientRect();
        const visible = (node: Element) => node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
        const rendered = visible(element) && !!actions && visible(actions)
            && bounds.width > 0 && bounds.height > 0 && !!bar && bar.width > 0 && bar.height > 0;
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT), spills: string[] = [];
        let node: Node | null, textLines = 0, actionLines = 0;
        while ((node = walker.nextNode())) {
            if (!node.textContent?.trim() || !node.parentElement || !visible(node.parentElement)) continue;
            const range = document.createRange(); range.selectNodeContents(node);
            for (const rect of range.getClientRects()) {
                if (!rect.width || !rect.height) continue;
                textLines++; if (actions?.contains(node)) actionLines++;
                if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1) {
                    spills.push(node.textContent.slice(0, 60)); break;
                }
            }
        }
        const aligned = rendered && textLines > 0 && actionLines > 0
            && Math.abs(bar!.left - bounds.left) <= 1 && Math.abs(bar!.width - bounds.width) <= 1;
        return { aligned, spills };
    });
}

/** Observe before the action: headers alone do not settle a body, and Playwright 1.63's
 * response.finished() can remain pending after requestfailed. Keep exact Request identities
 * until every expected read/write finishes, including events before the caller awaits. */
function observeCompletedResponses(page: Page, matches: ((request: Request) => boolean)[], timeoutMs = 20_000) {
    const slots: { request?: Request; response?: Response; finished?: boolean }[] = matches.map(() => ({}));
    let settled = false;
    let resolve: (responses: Response[]) => void, reject: (error: Error) => void;
    const completed = new Promise<Response[]>((done, fail) => { resolve = done; reject = fail; });
    // An action can fail before the caller awaits completion; disposal still settles this promise.
    void completed.catch(() => {});
    const cleanup = () => {
        clearTimeout(timer);
        page.off('request', onRequest); page.off('response', onResponse);
        page.off('requestfinished', onFinished); page.off('requestfailed', onFailed); page.off('close', onClose);
    };
    const fail = (message: string) => {
        if (settled) return;
        settled = true; cleanup(); reject(new Error(message));
    };
    const check = () => {
        if (!settled && slots.every(slot => slot.response && slot.finished)) {
            settled = true; cleanup(); resolve(slots.map(slot => slot.response!));
        }
    };
    const onRequest = (request: Request) => {
        try {
            matches.forEach((match, i) => { if (!slots[i].request && match(request)) slots[i].request = request; });
        } catch { fail('Invalid request evidence while observing response settlement'); }
    };
    const onResponse = (response: Response) => {
        for (const slot of slots) if (slot.request === response.request()) slot.response = response;
        check();
    };
    const onFinished = (request: Request) => {
        for (const slot of slots) if (slot.request === request) slot.finished = true;
        check();
    };
    const onFailed = (request: Request) => {
        if (slots.some(slot => slot.request === request)) {
            fail(`Request failed before body completion: ${request.method()} ${new URL(request.url()).pathname}`);
        }
    };
    const onClose = () => fail('Page closed before response settlement');
    const timer = setTimeout(() => fail(`Response settlement timed out after ${timeoutMs}ms (completed ${slots.filter(slot => slot.response && slot.finished).length}/${slots.length})`), timeoutMs);
    page.on('request', onRequest); page.on('response', onResponse);
    page.on('requestfinished', onFinished); page.on('requestfailed', onFailed); page.on('close', onClose);
    return { completed, dispose: () => fail('Response settlement observation disposed') };
}

/** A local presentation step, independent of API paging and the server's selected quiz. */
async function revealRecommendedPractice(page: import('@playwright/test').Page) {
    const practice = page.getByRole('link', { name:'Start practice', exact:true });
    const navigation = page.getByRole('navigation', { name:'Recommendations entries', exact:true });
    await expect(practice.or(navigation).first()).toBeVisible();
    await expect(async()=>{
        if (!await practice.isVisible()) await navigation.getByRole('button', { name:'Next entry', exact:true }).click({timeout:500});
        await expect(practice).toBeVisible({timeout:500});
    }).toPass({timeout:10000});
}

/** Traverse the unified, owner-read Guidance sequence without assuming page sizes or global counts. */
async function revealGuidanceDestination(page: Page, title: string, href: string) {
    const region = page.getByRole('region', { name: title, exact: true });
    const content = region.locator('[aria-busy]').first();
    const destination = region.locator(`a[href="${href}"]`);
    for (;;) {
        await expect(content).toHaveAttribute('aria-busy', 'false');
        await expect(region.locator('[aria-busy="true"]')).toHaveCount(0);
        await expect(region.getByRole('list', { name: 'Guidance', exact: true })).toBeVisible();
        if (await destination.count()) { await expect(destination).toBeVisible(); return destination; }
        const navigation = region.getByRole('navigation', { name: `${title} entries`, exact: true });
        const next = navigation.getByRole('button', { name: 'Next entry', exact: true });
        if (!await navigation.count() || !await next.isEnabled()) {
            throw new Error(`${title}: destination ${href} missing after all entries and pages`);
        }
        // Singleton or filtered-empty pages can have identical visible counts.
        const before = await content.evaluate(node => [node.dataset.guidancePage, node.dataset.guidanceSelected]);
        await next.click();
        await expect(async () => {
            await expect(content).toHaveAttribute('aria-busy', 'false');
            expect(await content.evaluate(node => [node.dataset.guidancePage, node.dataset.guidanceSelected])).not.toEqual(before);
        }).toPass();
    }
}

/** Real CT33/CT25/Assessment transaction witness, entirely inside the lifecycle-owned disposable stack. */
test('FE12 diagnostic, practice, mastery refresh and native navigation', { tag: '@catalogue-writer' }, async ({ page, request, catalogue }, info) => {
    test.skip(!target.fixture, 'Requires this run’s disposable backend and synthetic data.');
    test.setTimeout(240_000);
    const originalViewport = page.viewportSize()!;
    const url = (path: string) => new URL(`/api${path}`, target.api).href;
    const login = async (account: { email: string; password: string }) => {
        const context = await playwrightRequest.newContext();
        try { const response = await context.post(url('/auth/login'), { data: {email:account.email,password:account.password} }); expect(response.status()).toBe(200); return { Authorization: `Bearer ${(await response.json()).accessToken}` }; }
        finally { await context.dispose(); }
    };
    const teacher = await login(target.instructor!), learner = newAccount('FE12');
    await registerThroughApi(request, learner); const own = await login(learner);
    const courseTitle = `FE12 ${randomUUID()}`;
    const createdCourse = await request.post(url('/instructor/courses'), { headers: teacher, data: { title: courseTitle, description: 'Disposable adaptive journey.', prerequisiteDescription: null } });
    expect(createdCourse.status()).toBe(201); const courseId = (await createdCourse.json()).id; catalogue.track(courseId, teacher);
    const course = `/courses/${courseId}`, ownerCourse = `/instructor/courses/${courseId}`, mapPath = `${course}/mastery`;
    const chapterResponse = await request.post(url(`${ownerCourse}/chapters`), { headers: teacher, data: { title: 'Canonical chapter' } });
    expect(chapterResponse.status()).toBe(201); const chapter = await chapterResponse.json();
    const lessonIds: string[] = [];
    for (const title of ['What a Program Is', 'If Statements']) {
        const response = await request.post(url(`${ownerCourse}/chapters/${chapter.id}/lessons`), { headers: teacher, data: { title, contentMarkdown: '# Learn' } });
        expect(response.status()).toBe(201); const lesson = await response.json(); lessonIds.push(lesson.id);
        expect((await request.put(url(`${ownerCourse}/lessons/${lesson.id}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200);
    }
    expect((await request.put(url(`${ownerCourse}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200);
    await catalogue.recordPopulation();
    expect((await request.put(url(`${course}/membership`), { headers: own })).status()).toBe(200);
    const skillIds: string[] = [], questionIds: string[] = [];
    for (const [i, name] of ['Values', 'Loops'].entries()) {
        const skill = await request.post(url(`${course}/skills`), { headers: teacher, data: { name, description: `FE12 ${name}` } });
        expect(skill.status()).toBe(201); const id = (await skill.json()).id; skillIds.push(id);
        expect((await request.put(url(`${course}/lessons/${lessonIds[i]}/skills/${id}`), { headers: teacher })).status()).toBe(204);
        const q = await request.post(url(`${course}/questions`), { headers: teacher, data: { skillId: id, prompt: `${name}?`, kind: 'single_choice', difficulty: 'easy', options: ['A', 'B'], correctOptions: [true, false] } });
        expect(q.status()).toBe(201); questionIds.push((await q.json()).id);
    }
    expect((await request.put(url(`${course}/skills/${skillIds[1]}/prerequisites/${skillIds[0]}`), { headers: teacher })).status()).toBe(204);
    const createQuiz = async (kind: string, selectedQuestions=questionIds) => {
        const r = await request.post(url(`${course}/quizzes`), { headers: teacher, data: { title: `FE12 ${kind} ${randomUUID()}`, kind, timeLimitSeconds: 600, questionIds:selectedQuestions } });
        expect(r.status()).toBe(201); const quiz = await r.json();
        expect((await request.put(url(`${course}/quizzes/${quiz.id}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200); return quiz;
    };
    const diagnostic = await createQuiz('diagnostic'), practice = await createQuiz('practice');
    const lessonPractices=[];for(const questionId of questionIds)lessonPractices.push(await createQuiz('practice',[questionId]));
    const settings = await request.get(url(`${course}/adaptive-settings`), { headers: teacher }); expect(settings.status()).toBe(200);
    // Explicit synthetic test policy, never a product default or production configuration.
    const enabled = await request.put(url(`${course}/adaptive-settings`), { headers: { ...teacher, 'If-Match': settings.headers().etag }, data: { adaptiveEnabled: true, policy: { weak: { numerator: 1, denominator: 2 }, mastered: { numerator: 4, denominator: 5 }, minimumQuestionsPerSkill: 1 } } });
    expect(enabled.status(), await enabled.text()).toBe(200);
    const errors: string[] = [], mutations: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (['POST','PUT','DELETE'].includes(r.method()) && new URL(r.url()).pathname.startsWith('/api/courses/')) mutations.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    const mapRead = async () => { const r = await request.get(url(`${course}/mastery-map`), { headers: own }); expect(r.status()).toBe(200); return r.json(); };
    expect((await mapRead()).skills.map((s: { state: string }) => s.state)).toEqual(['unknown','unknown']);
    const signInAndWaitForHomeProgress = async (currentPage: Page, account: Account) => {
        await signIn(currentPage, account);
        // Home starts progress after memberships arrive. Consume this Course's
        // decoded progress before a hard navigation can replace its document.
        await expect(currentPage.getByRole('list', { name: 'Your active courses', exact: true })
            .getByRole('listitem').filter({ has: currentPage.locator(`a[href="${course}"]`) })
            .getByRole('progressbar')).toBeVisible();
    };
    await signInAndWaitForHomeProgress(page, learner);
    await page.goto(new URL(mapPath, target.base).href);
    await expect(page.getByRole('heading', { name: 'Mastery Map', exact: true })).toBeVisible();
    const beforeSkip = mutations.length;
    await page.getByRole('link', { name: 'Skip and start from the beginning', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${course}/learn$`)); expect(mutations.length).toBe(beforeSkip);
    // FE09 S7 offer follows canonical progress, while ordinary Resume remains the stored visit.
    await expect(page.getByRole('heading',{name:'Take a short placement diagnostic',exact:true})).toBeVisible();
    const initialProgress=await (await request.get(url(`${course}/progress`),{headers:own})).json();
    const courseSkip=page.getByRole('link',{name:'Skip and start from the beginning',exact:true});
    await expect(courseSkip).toHaveAttribute('href',`${course}/lessons/${initialProgress.nextLessonId}`);
    // Finish the real Lesson visit before the next cold navigation. URL settlement
    // alone can cancel these reads and produce WebKit access-control page errors.
    const skipReads = observeCompletedResponses(page, [
        ['GET', `${course}/mastery-map`], ['GET', `${course}/adaptive-guidance`],
        ['GET', `/lessons/${initialProgress.nextLessonId}/discussion`], ['PUT', `${course}/resume`],
    ].map(([method, path]) => r => r.method() === method && new URL(r.url()).origin === target.browserApi
        && new URL(r.url()).pathname === `/api${path}`
        && (method !== 'PUT' || r.postDataJSON()?.lessonId === initialProgress.nextLessonId)));
    try {
        await courseSkip.click(); await expect(page).toHaveURL(new RegExp(`/lessons/${initialProgress.nextLessonId}$`));
        for (const response of await skipReads.completed) expect(response.status()).toBe(200);
    } finally { skipReads.dispose(); }
    // Verify the Skip destination has consumed its canonical advice before replacing
    // its document. A URL alone can precede the Lesson's passive read effects.
    await expect(page.getByRole('heading', { name: 'What a Program Is', exact: true })).toBeVisible();
    await revealRecommendedPractice(page);
    await expect(page.getByRole('link', { name: 'Start practice', exact: true })).toHaveAttribute('href', `${course}/quizzes/${lessonPractices[0].id}`);

    await page.goto(new URL(`${course}/learn`,target.base).href);
    await expect(page.getByRole('heading',{name:'Take a short placement diagnostic',exact:true})).toBeVisible();
    await page.getByRole('link', { name: 'Mastery Map', exact: true }).click();
    await page.getByRole('link', { name: 'Start diagnostic', exact: true }).click();
    await expect(page.getByRole('button',{name:'Start diagnostic',exact:true})).toBeVisible();
    await page.screenshot({path:info.outputPath('fe09-s9-eligible.png'),fullPage:true});
    const diagnosticUrl = page.url();
    const navigation: object[] = [], reads: object[] = [];
    const transition = (frame: Frame) => {
        if (frame !== page.mainFrame()) return;
        const location = new URL(frame.url());
        navigation.push({ path: location.pathname, attemptId: location.searchParams.get('attemptId') });
    };
    const canonicalRead = (response: Response) => {
        const path = new URL(response.url()).pathname;
        if (response.request().method() === 'GET' && path.startsWith(`/api${course}/`)
            && (path.endsWith('/adaptive-guidance') || path.includes(`/quizzes/${diagnostic.id}/attempts`))) {
            reads.push({ path, status: response.status() });
        }
    };
    page.on('framenavigated', transition); page.on('response', canonicalRead);
    try {
        await page.getByRole('button', { name: 'Start diagnostic', exact: true }).click();
        await page.waitForURL('**/attempt?attemptId=*');
        const attemptUrl = page.url();
        // BrowserRouter pushes the URL before its concurrent React commit. Traverse
        // from the rendered, canonically loaded attempt, not only its new address.
        await expect(page.getByRole('radio', { name: 'A', exact: true })).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL(diagnosticUrl);
        await expect(page.getByRole('link', {name:'Resume diagnostic',exact:true})).toBeVisible();
        await page.goForward();
        await expect(page).toHaveURL(attemptUrl);
        await expect(page.getByRole('radio', { name: 'A', exact: true })).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL(diagnosticUrl);
        await expect(page.getByRole('link', {name:'Resume diagnostic',exact:true})).toBeVisible();
        await page.screenshot({path:info.outputPath('fe09-s9-resume.png'),fullPage:true});
        await page.getByRole('link', { name: 'Resume diagnostic', exact: true }).click();
        await expect(page).toHaveURL(attemptUrl);
        expect(mutations.filter(m => m.endsWith(`/quizzes/${diagnostic.id}/attempts`))).toHaveLength(1);
    } finally {
        page.off('framenavigated', transition); page.off('response', canonicalRead);
        await info.attach('diagnostic-native-navigation', {
            body: JSON.stringify({ navigation, reads,
                attemptPosts: mutations.filter(m => m.endsWith(`/quizzes/${diagnostic.id}/attempts`)).length }),
            contentType: 'application/json',
        }).catch(() => { /* Diagnostic-only evidence must not replace a navigation assertion failure. */ });
    }
    const answerAndSubmit = async (answer: string) => {
        for (let i = 0; i < 2; i++) {
            await page.getByRole('radio', { name: answer, exact: true }).check();
            await page.getByText('All answers saved', { exact: true }).first().waitFor();
            if (i === 0) await page.getByRole('button', { name: 'Next', exact: true }).click();
        }
        await page.getByRole('button', { name: 'Submit quiz', exact: true }).first().click();
        await page.getByRole('dialog').getByRole('button', { name: 'Submit quiz', exact: true }).click();
        await page.waitForURL('**/attempts/*?quizId=*');
        await expect(page.getByRole('heading', { name: 'Question review', exact: true })).toBeVisible();
    };
    console.log('FE12: diagnostic resumed and saved; submitting');
    await answerAndSubmit('B');
    const diagnosticResultUrl = page.url();
    console.log('FE12: diagnostic submitted');
    expect((await mapRead()).skills.every((s: { state: string }) => s.state === 'weak')).toBe(true);
    expect((await request.post(url(`${course}/quizzes/${diagnostic.id}/attempts`),{headers:own})).status()).toBe(409);
    await page.getByRole('link', { name: 'See your Mastery Map', exact: true }).click();
    // DESIGN S14: List view is the default below 900 px (mobile projects); the Graph stays available.
    const touch = !!info.project.use.hasTouch, narrow = page.viewportSize()!.width < 900;
    const graphView = page.getByRole('button', { name: 'Graph view', exact: true }), listView = page.getByRole('button', { name: 'List view', exact: true });
    // The list view is a table from 600 px and a card list below it (shared DataTable).
    const skillList = page.getByRole('table', { name: /^Skills in / }).or(page.getByRole('list', { name: /^Skills in / }));
    await expect(page.getByRole('heading', { name: 'Mastery Map', exact: true })).toBeVisible();
    if (narrow) {
        await expect(listView).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('.react-flow')).toHaveCount(0);
        await expect(skillList.getByText('Updated', { exact: true })).toHaveCount(2);
        await graphView.click();
    }
    await expect(graphView).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('.react-flow')).toBeVisible();
    await expect(page.locator('.react-flow__node button').filter({ hasText: 'Updated' })).toHaveCount(2);
    await listView.click();
    const loopsControl = skillList.getByRole('button', { name: 'Loops', exact: true });
    await expectLearningTarget(loopsControl, true); await loopsControl.click();
    const skillDetails = page.getByRole('region', { name: 'Loops', exact: true });
    const connections = skillDetails.locator('details'), summary = connections.locator('summary');
    await expect(connections).not.toHaveAttribute('open');
    await expectLearningTarget(summary, true);
    await summary.focus(); await page.keyboard.press('Space');
    await expect(connections).toHaveAttribute('open', '');
    const valuesControl = connections.getByRole('button', { name: 'Values, Weak. Select skill', exact: true });
    await expect(valuesControl).toHaveCSS('min-width', '44px');
    await expectLearningTarget(valuesControl, true);
    const relatedLesson = skillDetails.getByRole('link', { name: 'If Statements Not started', exact: true });
    await expect(relatedLesson).toHaveAttribute('href', `/courses/${courseId}/lessons/${lessonIds[1]}`);
    await expectLearningTarget(relatedLesson, true);
    await valuesControl.click();
    const valuesDetails = page.getByRole('region', { name: 'Values', exact: true });
    await expect(valuesDetails.locator('details')).toHaveAttribute('open', '');
    const buildsToward = valuesDetails.getByRole('button', { name: 'Loops, Weak. Select skill', exact: true });
    await expect(buildsToward).toHaveCSS('min-width', '44px');
    await expectLearningTarget(buildsToward, true); await buildsToward.click();
    await expect(skillDetails.getByRole('heading', { name: 'Loops', exact: true })).toBeVisible();
    await loopsControl.click(); // Restore the unselected state for the graph-interaction journey below.
    await graphView.click();
    const weakGuidance = await (await request.get(url(`${course}/adaptive-guidance`), { headers: own })).json();
    const weakProgress = await (await request.get(url(`${course}/progress`), { headers: own })).json();
    expect(weakGuidance.currentRecommendation).not.toBeNull();
    expect(weakGuidance.currentRecommendation.targetCompleted).toBe(weakProgress.lessons.find((l: {lessonId: string})=>l.lessonId===weakGuidance.currentRecommendation.targetLessonId).completed);
    await expect(page.locator('aside')).toContainText(weakGuidance.currentRecommendation.reason);
    const canvas = page.locator('.react-flow'), node = canvas.getByRole('button', { name: /Loops, Weak/ }), firstNode = canvas.getByRole('button', { name: /Values, Weak/ });
    // Real pointer (desktop) or touch (mobile) input must reach the node through the React Flow wrappers.
    if (touch) await node.tap(); else await node.click();
    await expect(node).toHaveAttribute('aria-pressed', 'true');
    // Updated (2 px) and selection (4 px) rings coexist; an unselected Updated node keeps only its ring.
    const bothRings = /0px 0px 0px 2px.*0px 0px 0px 4px/;
    await expect(node).toHaveCSS('box-shadow', bothRings);
    await expect(firstNode).toHaveCSS('box-shadow', /0px 0px 0px 2px/); await expect(firstNode).not.toHaveCSS('box-shadow', /0px 0px 0px 4px/);
    if (!touch) { await node.hover(); await expect(node).toHaveCSS('box-shadow', bothRings); }
    await node.focus(); await expect(node).toHaveCSS('box-shadow', bothRings);
    await page.screenshot({ path: info.outputPath('updated-weak-selected.png'), fullPage: true });
    await page.keyboard.press('Escape'); await expect(node).toHaveAttribute('aria-pressed', 'false');
    await firstNode.focus(); await page.keyboard.press('Tab'); await expect(node).toBeFocused();
    await expect(node).toHaveCSS('outline-style', 'solid'); await expect(node).toHaveCSS('outline-offset', '3px');
    await page.keyboard.press('Enter'); await expect(node).toHaveAttribute('aria-pressed', 'true');
    await expect(node).toHaveCSS('box-shadow', bothRings); await expect(node).toHaveCSS('outline-offset', '5px');
    console.log('FE12: Updated graph rings verified');
    await listView.click();
    await expect(listView).toHaveAttribute('aria-pressed', 'true'); await expect(skillList).toBeVisible();
    await expect(page.locator('aside')).toContainText('FE12 Loops');
    await page.getByRole('region', { name: 'Loops', exact: true }).getByRole('link', { name: 'If Statements Not started', exact: true }).click();
    await page.getByRole('link', { name: 'Values', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`mastery\\?skill=${skillIds[0]}`));
    await expect(page.locator('aside')).toContainText('FE12 Values');
    console.log('FE12: prerequisite deep link verified');
    // FE09: use real guidance/progress/practice reads in both production learning screens.
    const canonical=await (await request.get(url(`${course}/progress`),{headers:own})).json();
    const targetLesson=weakGuidance.currentRecommendation.targetLessonId??canonical.nextLessonId;
    const practiceRead=await request.get(url(`${course}/lessons/${targetLesson}/practice-recommendation`),{headers:own});expect(practiceRead.status()).toBe(200);
    const chosen=(await practiceRead.json()).recommendation;expect(chosen).not.toBeNull();expect(chosen.quizId).toBe(lessonPractices[lessonIds.indexOf(targetLesson)].id);
    const guidanceContrast:{scheme:string;ratio:number}[]=[];
    const checkGuidance=async()=>{
        const previous=page.getByRole('navigation',{name:'Recommendations entries',exact:true}).getByRole('button',{name:'Previous entry',exact:true});
        await expect(async()=>{
            const reason=page.getByText(weakGuidance.currentRecommendation.reason,{exact:true}).first();
            if(!await reason.isVisible())await previous.click({timeout:500});
            await expect(reason).toBeVisible({timeout:500});
        }).toPass({timeout:10000});
        await revealRecommendedPractice(page);
        const start=page.getByRole('link',{name:'Start practice',exact:true});await expect(start).toHaveAttribute('href',`${course}/quizzes/${chosen.quizId}`);
        await expect(page.getByText(chosen.reason,{exact:true})).toBeVisible();
        await expect(page.getByText('Mastery states reflect the latest submitted quiz evidence for each skill.',{exact:true}).first()).toBeVisible();
        await expect(page.locator('main#main-content')).toHaveCount(1);await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
        await expectLearningTarget(start,true);await expectLearningTarget(page.locator('main header a').first());
        // Responsive relocation can replace guidance after the locator resolves. Poll
        // the current node under the existing expect budget; detached samples cannot pass.
        let ratio=0;
        await expect.poll(async()=>ratio=await page.getByText(chosen.reason,{exact:true}).evaluate(el=>{
            if(!el.isConnected)return 0;
            const luminance=(color:string)=>{const rgb=color.match(/[\d.]+/g)!.slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
            let ground:Element|null=el;while(ground&&['transparent','rgba(0, 0, 0, 0)'].includes(getComputedStyle(ground).backgroundColor))ground=ground.parentElement;
            if(!ground)return 0;
            const a=luminance(getComputedStyle(el).color),b=luminance(getComputedStyle(ground!).backgroundColor);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        }),{message:'FE09 current guidance text contrast is at least 4.5'}).toBeGreaterThanOrEqual(4.5);
        guidanceContrast.push({scheme:await page.locator('html').getAttribute('data-color-scheme')??'',ratio});
    };
    for(const [name,path] of [['course',`${course}/learn`],['lesson',`${course}/lessons/${targetLesson}`]]){
        await page.goto(new URL(path,target.base).href);await checkGuidance();
        if(name==='lesson')await expect(page.getByText('Recommended review.',{exact:true})).toBeVisible();
        for(const [theme,scheme] of [['Light','dark'],['Dark','light'],['System','light'],['System','dark']] as const){
            await page.setViewportSize({width:1280,height:900});await page.getByRole('button',{name:/^Theme:/}).click();await page.getByRole('menuitemradio',{name:new RegExp(`^${theme}`)}).click();
            await page.emulateMedia({colorScheme:scheme});await expect(page.locator('html')).toHaveAttribute('data-color-scheme',theme==='System'?scheme:theme.toLowerCase());
            for(const width of [360,768,1024,1280,1440]){
                await page.setViewportSize({width,height:900});
                await expect.poll(async()=>page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth})),{message:`FE09 ${name}/${theme}/${width} reflow`}).toEqual({scroll:width,width});
                await checkGuidance();await page.screenshot({path:info.outputPath(`fe09-${name}-${theme}-${scheme}-${width}.png`),fullPage:true});
            }
        }
    }
    // Restore the device viewport before the inherited mobile drawer/Map oracles.
    await page.setViewportSize(originalViewport);
    const attemptsBeforePractice=mutations.filter(m=>m.endsWith(`/quizzes/${chosen.quizId}/attempts`)).length;
    if(!touch){
        const link=page.getByRole('link',{name:'Start practice',exact:true}),before=page.url();
        await link.evaluate(el=>el.addEventListener('click',e=>e.preventDefault(),{capture:true,once:true}));
        await link.click();await expect(page).toHaveURL(before);
        // Chromium is the native background-tab witness. This WebKit driver handles
        // middle-click as same-tab navigation; shared component tests still forbid
        // interception of modified/auxiliary events on every real href.
        if(info.project.name==='chromium-desktop'){
            const opened=page.context().waitForEvent('page');await link.click({button:'middle'});const tab=await opened;
            await expect(tab.getByRole('button',{name:'Start quiz',exact:true})).toBeVisible();await tab.close();await expect(page).toHaveURL(before);
        }
    }
    const practiceLink=page.getByRole('link',{name:'Start practice',exact:true});await practiceLink.focus();await page.keyboard.press('Enter');
    await expect(page.getByRole('button',{name:'Start quiz',exact:true})).toBeVisible();
    expect(mutations.filter(m=>m.endsWith(`/quizzes/${chosen.quizId}/attempts`))).toHaveLength(attemptsBeforePractice);
    await page.goto(new URL(mapPath,target.base).href);

    await expect(page.getByRole('heading', { name: 'Mastery Map', exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Course sections', exact: true })).toHaveCount(0);
    const documentToken = randomUUID();
    await page.evaluate(token => Reflect.set(window, '__fe12NavigationDocument', token), documentToken);
    // This is a cold entry, so no in-memory origin survives: use the canonical
    // Course Path return, labelled with this Course's title (D16 / D33-1).
    const mapReturn = page.locator('main header').getByRole('link', { name: courseTitle, exact: true });
    await expect(mapReturn).toHaveAttribute('href', `${course}/learn`);
    await mapReturn.click();
    await expect(page).toHaveURL(new URL(`${course}/learn`, target.base).href);
    await expect(page.getByRole('heading', { name: courseTitle, exact: true })).toBeVisible();
    const courseSections = page.getByRole('navigation', { name: 'Course sections', exact: true });
    await expect(courseSections.getByRole('link')).toHaveCount(2);
    await expect(courseSections.getByRole('link', { name: 'Mastery Map', exact: true })).toHaveAttribute('href', mapPath);
    const assessments = courseSections.getByRole('link', { name: 'Assessments', exact: true });
    await expect(assessments).toHaveAttribute('href', `${course}/assessments`);
    await assessments.click();
    await expect(page).toHaveURL(new URL(`${course}/assessments`, target.base).href);
    await expect(page.getByRole('heading', { name: 'Assessments', exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Course sections', exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => Reflect.get(window, '__fe12NavigationDocument'))).toBe(documentToken);
    await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Quizzes', exact: true })).toHaveAttribute('aria-pressed', 'true');
    // Table row from 600 px, card list item below it (as in the FE10 journey).
    const practiceRow = page.getByRole('row').filter({ hasText: practice.title }).or(page.getByRole('listitem').filter({ hasText: practice.title }));
    const targetPractice = practiceRow.getByRole('link', { name: 'Open', exact: true });
    await expect(targetPractice).toHaveAttribute('href', `${course}/quizzes/${practice.id}`);
    await targetPractice.click();
    await page.getByRole('button', { name: 'Start quiz', exact: true }).click();
    await page.waitForURL('**/attempt?attemptId=*'); await answerAndSubmit('A');
    console.log('FE12: practice submitted');
    const authoritative = await mapRead(); expect(authoritative.skills.every((s: { state: string }) => s.state === 'mastered')).toBe(true);
    await page.getByRole('link', { name: 'Open Mastery Map', exact: true }).click();
    await expect(page.getByText('Updated', { exact: false }).first()).toBeVisible();
    const progress = await (await request.get(url(`${course}/progress`), { headers: own })).json();
    expect(progress.lessons.filter((l: { masterySkipped: boolean }) => l.masterySkipped)).toHaveLength(2);
    const guidance = await (await request.get(url(`${course}/adaptive-guidance`), { headers: own })).json();
    expect(guidance.currentRecommendation).toBeNull(); expect(guidance.placementOffered).toBe(false);
    console.log('FE12: committed mastery/progress/guidance verified');
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
    // Desktop projects emulate the documented widths; mobile projects check their own device viewport,
    // where this fresh page mount (no explicit view choice) must open in List view.
    const widths = narrow ? [page.viewportSize()!.width] : [360,768,899,900,1024,1280,1440];
    const contrast: { theme: string; ratio: number }[] = [];
    for (const theme of ['Light', 'Dark', 'System']) {
        if (narrow) { // Below the desktop header the Theme control lives in the navigation drawer.
            await page.getByRole('button', { name: 'Toggle navigation', exact: true }).click();
            const radio = page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: new RegExp(`^${theme}`) });
            await radio.click(); await expect(radio).toHaveAttribute('aria-checked', 'true'); await page.keyboard.press('Escape');
            await expect(page.getByRole('radiogroup', { name: 'Theme' })).toHaveCount(0);
        } else {
            await page.getByRole('button', { name: /Theme/ }).first().click();
            await page.getByRole('menuitemradio', { name: new RegExp(`^${theme}`) }).click(); await page.keyboard.press('Escape');
        }
        await expect(page.locator('html')).toHaveAttribute('data-color-scheme', theme === 'Light' ? 'light' : 'dark');
        for (const width of widths) {
            if (!narrow) await page.setViewportSize({ width, height: 900 });
            if (width === 899 || narrow) { await expect(skillList).toBeVisible(); await expect(page.locator('.react-flow')).toHaveCount(0); }
            if (width === 900) {
                await expect(page.locator('.react-flow')).toBeVisible();
                const node = page.locator('.react-flow__node button').first();
                expect(parseFloat(await node.evaluate(el=>getComputedStyle(el).transitionDuration))).toBeLessThanOrEqual(.001);
                const ratio = await node.evaluate(el => {
                    const luminance = (color: string) => { const rgb = color.match(/[\d.]+/g)!.slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}); return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722; };
                    const a=luminance(getComputedStyle(el.querySelector('.MuiTypography-root')!).color), b=luminance(getComputedStyle(el).backgroundColor);
                    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
                });
                expect(ratio).toBeGreaterThanOrEqual(4.5); contrast.push({ theme, ratio });
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
            if (narrow || [360,900,1440].includes(width)) await page.screenshot({ path: info.outputPath(`map-${theme}-${width}.png`), fullPage: true });
        }
    }
    await page.reload(); await expect(page.getByRole('heading', { name: 'Mastery Map', exact: true })).toBeVisible();
    await expect(page.getByText('Updated', { exact: true })).toHaveCount(0);
    const currentSettings=await request.get(url(`${course}/adaptive-settings`),{headers:teacher});expect(currentSettings.status()).toBe(200);
    expect((await request.put(url(`${course}/adaptive-settings`),{headers:{...teacher,'If-Match':currentSettings.headers().etag},data:{adaptiveEnabled:false,policy:(await currentSettings.json()).policy}})).status()).toBe(200);
    for(const path of [`${course}/learn`,`${course}/lessons/${lessonIds[0]}`]){
        await page.goto(new URL(path,target.base).href);
        await expect(page.getByText('Adaptive guidance is off for this course. Follow the lessons in order.',{exact:true})).toBeVisible();
        await expect(page.getByRole('link',{name:'Start practice',exact:true})).toHaveCount(0);
        await expect(page.getByText('Mastered · Counted as complete',{exact:true}).first()).toBeVisible();
    }

    // CR08: routing delays dispatch, never replaces a response. Separate synthetic
    // learners commit real mastery changes without disturbing the inherited FE12 oracles.
    for (const surface of ['course','lesson']) {
        const concurrent=newAccount(`CR08-${surface}`);await registerThroughApi(request,concurrent);const headers=await login(concurrent);
        expect((await request.put(url(`${course}/membership`),{headers})).status()).toBe(200);
        const submit=async(quizId:string,correct:boolean)=>{
            const started=await request.post(url(`${course}/quizzes/${quizId}/attempts`),{headers});expect(started.status()).toBe(201);const attempt=await started.json();
            const submitted=await request.post(url(`${course}/quizzes/${quizId}/attempts/${attempt.attemptId}/submission`),{headers,data:{answers:attempt.questions.map((q:{questionId:string})=>({questionId:q.questionId,selectedOptions:correct?[true,false]:[false,true]}))}});
            expect(submitted.status()).toBe(200);
        };
        // The primary journey has switched adaptation off; restore the synthetic policy.
        const settings=await request.get(url(`${course}/adaptive-settings`),{headers:teacher});
        expect((await request.put(url(`${course}/adaptive-settings`),{headers:{...teacher,'If-Match':settings.headers().etag},data:{adaptiveEnabled:true,policy:(await settings.json()).policy}})).status()).toBe(200);
        await submit(diagnostic.id,false);
        expect((await request.put(url(`${course}/lessons/${lessonIds[0]}/completion`),{headers,data:{completed:true}})).status()).toBe(200);
        const before=await (await request.get(url(`${course}/adaptive-guidance`),{headers})).json();
        expect(before.currentRecommendation).toMatchObject({type:'remedial',targetLessonId:lessonIds[0],targetCompleted:true});
        const context=await page.context().browser()!.newContext({viewport:originalViewport});const race=await context.newPage();
        const reads:string[]=[],writes:string[]=[];race.on('pageerror',e=>errors.push(e.message));
        race.on('request',r=>{const path=new URL(r.url()).pathname;if(path.startsWith(`/api${course}/`)){if(r.method()==='GET')reads.push(path);else writes.push(`${r.method()} ${path}`);}});
        let release!:()=>void,started!:()=>void;const held=new Promise<void>(yes=>release=yes),seen=new Promise<void>(yes=>started=yes);
        let hold=true;
        await race.route(`**/api${course}/lessons/${lessonIds[0]}/practice-recommendation`,async route=>{if(hold){hold=false;started();await held;}await route.continue();});
        try {
            await signInAndWaitForHomeProgress(race,concurrent);
            await race.goto(new URL(`${course}/lessons/${lessonIds[1]}`,target.base).href);
            const warning=race.getByRole('alert').filter({hasText:"You haven't mastered Values"});await expect(warning).toBeVisible();
            await expect(warning.getByRole('link',{name:'Values',exact:true})).toHaveAttribute('href',`${mapPath}?skill=${skillIds[0]}`);
            await warning.getByRole('button',{name:'Close',exact:true}).focus();await race.keyboard.press('Enter');await expect(warning).toBeHidden();await expect(race.getByRole('heading',{name:'If Statements',exact:true})).toBeFocused();
            const visited=writes.length;
            await race.goto(new URL(surface==='course'?`${course}/learn`:`${course}/lessons/${lessonIds[0]}`,target.base).href);
            await seen;
            await expect(race.getByText("You've completed this lesson. Reviewing it again is still recommended.",{exact:true}).first()).toBeVisible();
            await race.screenshot({path:info.outputPath(`fe09-${surface}-completed-remedial.png`),fullPage:true});
            await submit(lessonPractices[0].id,true);release();
            await expect(race.getByRole('button',{name:'Retry practice',exact:true})).toBeVisible();
            await expect(race.getByText(before.currentRecommendation.reason,{exact:true})).toHaveCount(0);
            await expect(race.getByRole('link',{name:'Start practice',exact:true})).toHaveCount(0);
            const beforeRetry=writes.length,progressReads=reads.filter(p=>p.endsWith('/progress')).length;
            const lessonArticle=surface==='lesson'?await race.locator('article').elementHandle():null;
            await race.getByRole('button',{name:'Retry practice',exact:true}).focus();await race.keyboard.press('Enter');
            const freshProgress=await (await request.get(url(`${course}/progress`),{headers})).json();
            const freshTarget=surface==='course'?freshProgress.nextLessonId:lessonIds[0];
            const fresh=await (await request.get(url(`${course}/lessons/${freshTarget}/practice-recommendation`),{headers})).json();
            await revealRecommendedPractice(race);
            await expect(race.getByText(fresh.recommendation.reason,{exact:true})).toBeVisible();
            await expect(race.getByRole('link',{name:'Start practice',exact:true})).toHaveAttribute('href',`${course}/quizzes/${fresh.recommendation.quizId}`);
            await expect(race.getByRole('button',{name:'Retry practice',exact:true})).toHaveCount(0);
            expect(reads.filter(p=>p.endsWith('/progress')).length).toBe(progressReads+1);
            expect(writes.length).toBe(beforeRetry);expect(writes.slice(visited).every(w=>w===`PUT /api${course}/resume`)).toBe(true);
            if(lessonArticle)expect(await lessonArticle.evaluate(el=>el.isConnected)).toBe(true);
            await race.screenshot({path:info.outputPath(`fe09-${surface}-recovered.png`),fullPage:true});
            await info.attach(`cr08-${surface}-producer-recovery`,{body:JSON.stringify({before,freshProgress,fresh,reads,writes}),contentType:'application/json'});
            if(info.project.name==='chromium-desktop' && surface==='lesson') {
                // Controlled transport cases are separate from the producer-backed race above.
                const practiceUrl=`**/api${course}/lessons/${lessonIds[0]}/practice-recommendation`;
                await race.unroute(practiceUrl);
                await race.route(practiceUrl,route=>route.fulfill({json:{...fresh,recommendation:null}}));
                await race.reload();await expect(race.getByRole('heading',{name:'What a Program Is',exact:true})).toBeVisible();
                await expect(race.getByRole('link',{name:'Start practice',exact:true})).toHaveCount(0);
                await expect(race.getByRole('button',{name:'Retry practice',exact:true})).toHaveCount(0);
                await race.screenshot({path:info.outputPath('fixture-practice-null.png'),fullPage:true});
                for(const failure of ['transient','malformed']){
                    await race.unroute(practiceUrl);
                    await race.route(practiceUrl,route=>failure==='transient'?route.fulfill({status:503,json:{}}):route.fulfill({json:{...fresh,extra:true}}));
                    await race.reload();await expect(race.getByRole('button',{name:'Retry practice',exact:true})).toBeVisible();
                    const canonicalReads=reads.filter(p=>p.endsWith('/progress')).length;
                    await race.screenshot({path:info.outputPath(`fixture-practice-${failure}.png`),fullPage:true});
                    await race.unroute(practiceUrl);await race.getByRole('button',{name:'Retry practice',exact:true}).click();
                    await revealRecommendedPractice(race);
                    await expect(race.getByText(fresh.recommendation.reason,{exact:true})).toBeVisible();
                    expect(reads.filter(p=>p.endsWith('/progress')).length).toBe(canonicalReads);
                }
                const guidanceUrl=`**/api${course}/adaptive-guidance`;
                await race.route(guidanceUrl,route=>route.fulfill({status:503,json:{}}));
                await race.reload();await expect(race.getByText('Learn',{exact:true})).toBeVisible();
                await expect(race.getByRole('button',{name:'Try again',exact:true})).toBeVisible();
                await race.unroute(guidanceUrl);await race.getByRole('button',{name:'Try again',exact:true}).click();
                await revealRecommendedPractice(race);
                await expect(race.getByText(fresh.recommendation.reason,{exact:true})).toBeVisible();

                // Long-content fixtures retain real identities and state; only presentation
                // strings change. They are not evidence of live producer wording.
                const longName='A very long skill name with an unbroken suffix '+('Skill'.repeat(22));
                const longTitle='A long learning title for responsive verification '+('Lesson'.repeat(22));
                const longReason=('A multiline backend reason that must wrap without clipping.\n').repeat(6);
                const courseUrl=`**/api${course}`,lessonUrl=`**/api${course}/lessons/${lessonIds[0]}`,mapUrl=`**/api${course}/mastery-map`;
                await race.route(courseUrl,async route=>{const response=await route.fetch(),body=await response.json();await route.fulfill({json:{...body,title:longTitle,syllabus:body.syllabus.map((ch:{lessons:object[]})=>({...ch,lessons:ch.lessons.map(l=>({...l,title:longTitle}))}))}});});
                await race.route(lessonUrl,async route=>{const response=await route.fetch();await route.fulfill({json:{...await response.json(),title:longTitle}});});
                await race.route(mapUrl,async route=>{const response=await route.fetch(),body=await response.json();await route.fulfill({json:{...body,skills:body.skills.map((s:object)=>({...s,name:longName}))}});});
                await race.route(guidanceUrl,async route=>{const response=await route.fetch(),body=await response.json();await route.fulfill({json:{...body,currentRecommendation:body.currentRecommendation?{...body.currentRecommendation,reason:longReason}:null}});});
                await race.route(`**/api${course}/lessons/*/practice-recommendation`,async route=>{const response=await route.fetch(),body=await response.json();await route.fulfill({json:{...body,recommendation:body.recommendation?{...body.recommendation,skillName:longName,quizTitle:longTitle,reason:longReason}:null}});});
                for(const screen of ['course','lesson']){
                    await race.goto(new URL(screen==='course'?`${course}/learn`:`${course}/lessons/${lessonIds[0]}`,target.base).href);
                    await revealRecommendedPractice(race);
                    for(const theme of ['Light','Dark']){
                        await race.setViewportSize({width:1280,height:900});await race.getByRole('button',{name:/^Theme:/}).click();await race.getByRole('menuitemradio',{name:theme,exact:true}).click();await race.keyboard.press('Escape');
                        for(const width of [360,768,1024,1280,1440]){
                            await race.setViewportSize({width,height:900});await expect.poll(()=>race.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
                            if(screen==='lesson'){
                                // ResizeObserver and the responsive React commit may follow
                                // setViewportSize. Wait for aligned bounds and inspect text
                                // lines: scrollWidth misses content beneath the clipped aside.
                                await expect.poll(() => lessonTextLayout(race.locator('article')),
                                    { message: 'Lesson actions align with the reader and no text spills' })
                                    .toEqual({ aligned: true, spills: [] });
                            }
                            await race.screenshot({path:info.outputPath(`fixture-long-${screen}-${theme}-${width}.png`),fullPage:true});
                        }
                    }
                }
                // Missing rendered bounds/text must never satisfy the aligned oracle.
                const article = race.locator('article'), actions = article.locator('[role="region"][aria-label="Lesson actions"]');
                for (const [element, property, value] of [
                    [article, 'display', 'none'], [article, 'visibility', 'hidden'],
                    [article, 'display', 'contents'], [actions, 'display', 'none'],
                    [actions, 'visibility', 'hidden'], [actions, 'transform', 'translateX(4px)'],
                ] as const) {
                    const style = await element.getAttribute('style');
                    try {
                        await element.evaluate((node, change) => node.style.setProperty(...change), [property, value] as [string, string]);
                        expect((await lessonTextLayout(article)).aligned).toBe(false);
                    } finally {
                        await element.evaluate((node, original) => {
                            if (original === null) node.removeAttribute('style'); else node.setAttribute('style', original);
                        }, style);
                    }
                    await expect.poll(() => lessonTextLayout(article)).toEqual({ aligned: true, spills: [] });
                }
                // A clipped glyph must still fail even when the action bar is aligned.
                const completed = race.getByRole('region', { name: 'Lesson actions' }).getByRole('status');
                const originalStyle = await completed.getAttribute('style');
                try {
                    await completed.evaluate(element => { element.style.transform = 'translateX(100vw)'; });
                    const broken = await lessonTextLayout(race.locator('article'));
                    expect(broken.aligned).toBe(true);
                    expect(broken.spills).toContain('Lesson completed');
                } finally {
                    await completed.evaluate((element, style) => {
                        if (style === null) element.removeAttribute('style'); else element.setAttribute('style', style);
                    }, originalStyle);
                }
                await expect.poll(() => lessonTextLayout(race.locator('article')))
                    .toEqual({ aligned: true, spills: [] });
                for(const match of [courseUrl,lessonUrl,mapUrl,guidanceUrl,`**/api${course}/lessons/*/practice-recommendation`])await race.unroute(match);

                // A held stale offer can legitimately meet newer history. All following S9
                // bodies are labelled fixtures; they do not establish one-time backend admission.
                const historyUrl=`**/api${course}/quizzes/${diagnostic.id}/attempts*`;
                const realHistory=await (await request.get(url(`${course}/quizzes/${diagnostic.id}/attempts?page=0&size=1`),{headers})).json();
                const summary=realHistory.content[0];expect(summary.status).toBe('submitted');
                const guidance={...before,placementOffered:true,placementQuizId:diagnostic.id};
                await race.route(guidanceUrl,route=>route.fulfill({json:guidance}));
                for(const state of ['empty','overdue','submitted','history-failure']) {
                    await race.route(historyUrl,route=>{
                        if(route.request().method()!=='GET')return route.continue();
                        if(state==='history-failure')return route.fulfill({status:503,json:{}});
                        const row=state==='overdue'?{...summary,status:'overdue',submittedAt:null,scorePercentage:null}:summary;
                        return route.fulfill({json:{...realHistory,content:state==='empty'?[]:[row],totalElements:state==='empty'?0:1,totalPages:state==='empty'?0:1}});
                    });
                    const beforeState=writes.length;
                    await race.goto(new URL(`${course}/diagnostic`,target.base).href);
                    if(state==='overdue'){await expect(race.getByText('Your diagnostic is being submitted because time ran out.',{exact:true})).toBeVisible();await expect(race.getByRole('button',{name:'Check again',exact:true})).toBeVisible();}
                    else if(state==='submitted')await expect(race.getByRole('link',{name:'View diagnostic result',exact:true})).toBeVisible();
                    else await expect(race.getByRole('button',{name:'Start diagnostic',exact:true})).toBeVisible();
                    if(state==='empty'){
                        for(const [theme,scheme] of [['Light','dark'],['Dark','light'],['System','light'],['System','dark']] as const){
                            await race.setViewportSize({width:1280,height:900});await race.getByRole('button',{name:/^Theme:/}).click();await race.getByRole('menuitemradio',{name:new RegExp(`^${theme}`)}).click();await race.keyboard.press('Escape');
                            await race.emulateMedia({colorScheme:scheme});await expect(race.locator('html')).toHaveAttribute('data-color-scheme',theme==='System'?scheme:theme.toLowerCase());
                            for(const width of [360,768,1024,1280,1440]){await race.setViewportSize({width,height:900});await expect(race.getByRole('button',{name:'Start diagnostic',exact:true})).toBeVisible();await race.screenshot({path:info.outputPath(`fixture-s9-${theme}-${scheme}-${width}.png`),fullPage:true});}
                        }
                    } else await race.screenshot({path:info.outputPath(`fixture-s9-${state}.png`),fullPage:true});
                    expect(writes.length).toBe(beforeState);await race.unroute(historyUrl);
                }
                for(const failure of [404,409,'unknown'] as const){
                    await race.route(historyUrl,route=>{
                        if(route.request().method()==='GET')return route.fulfill({json:{...realHistory,content:[],totalElements:0,totalPages:0}});
                        return failure==='unknown'?route.abort('failed'):route.fulfill({status:failure,json:{}});
                    });
                    await race.goto(new URL(`${course}/diagnostic`,target.base).href);
                    await expect(race.getByRole('button',{name:'Start diagnostic',exact:true})).toBeEnabled();
                    const beforeStart=writes.length;
                    await race.getByRole('button',{name:'Start diagnostic',exact:true}).click();
                    if(failure==='unknown')await expect(race.getByRole('button',{name:'Start diagnostic',exact:true})).toBeEnabled();
                    else {await expect(race.getByText('The placement diagnostic is no longer available.',{exact:true})).toBeVisible();await expect(race.getByRole('button',{name:'Start diagnostic',exact:true})).toHaveCount(0);}
                    expect(writes.length).toBe(beforeStart+1);
                    await race.screenshot({path:info.outputPath(`fixture-s9-start-${failure}.png`),fullPage:true});
                    expect(writes.length).toBe(beforeStart+1);await race.unroute(historyUrl);
                }
                await race.unroute(guidanceUrl);
                await race.goto(new URL(`${course}/diagnostic`,target.base).href);
                await expect(race.getByRole('heading',{name:"The placement diagnostic isn't available for you in this course.",exact:true})).toBeVisible();
                await race.screenshot({path:info.outputPath('fe09-s9-unavailable-real.png'),fullPage:true});
                await info.attach('controlled-browser-scope',{body:JSON.stringify({cases:['null practice','transient practice recovery','malformed practice recovery','guidance recovery','stale offered S9: empty/overdue/submitted/failed history'],responseBodies:'explicit transport fixtures; not real integration evidence'}),contentType:'application/json'});
            }
        } finally {release();await context.close();}
    }

    // DESIGN S12 starts no list lookup: a cold (new document) diagnostic result keeps the generic Map handoff.
    const lookups: string[] = [];
    page.on('request', r => { if (r.method() === 'GET' && new URL(r.url()).pathname === `/api/courses/${courseId}/quizzes`) lookups.push(r.url()); });
    for (const load of [() => page.goto(diagnosticResultUrl), () => page.reload()]) {
        await load();
        await expect(page.getByRole('heading', { name: 'Question review', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Open Mastery Map', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'See your Mastery Map', exact: true })).toHaveCount(0);
    }
    expect(lookups).toEqual([]);
    const other = newAccount('Other'); await registerThroughApi(request, other);
    expect((await request.get(url(`${course}/mastery-map`), { headers: await login(other) })).status()).toBe(403);
    expect((await request.get(url(`${course}/mastery-map`), { headers: teacher })).status()).toBe(403);
    expect(errors).toEqual([]);
    await info.attach('committed-adaptive-state', { body: JSON.stringify({ authoritative, progress, guidance, contrast, guidanceContrast }), contentType: 'application/json' });
});

/** Canonical responses below are real; only contradictory advice and a 503 outage
 * are controlled transport fixtures. No mastery/Quiz integration claim is made. */
test('FE09 closure canonical recovery admission and responsive targets',{tag:'@catalogue-writer'},async({page,request,catalogue},info)=>{
    test.skip(!target.fixture,'Requires this run’s disposable backend.');test.setTimeout(120000);
    const url=(path:string)=>new URL('/api'+path,target.api).href;
    const login=async(account:{email:string;password:string})=>{const client=await playwrightRequest.newContext();try{const r=await client.post(url('/auth/login'),{data:{email:account.email,password:account.password}});expect(r.status()).toBe(200);return{Authorization:`Bearer ${(await r.json()).accessToken}`};}finally{await client.dispose();}};
    const teacher=await login(target.instructor!),learner=newAccount('FE09Closure');await registerThroughApi(request,learner);const own=await login(learner);
    const created=await request.post(url('/instructor/courses'),{headers:teacher,data:{title:`FE09 closure ${randomUUID()}`,description:'Disposable closure.',prerequisiteDescription:null}});expect(created.status()).toBe(201);const course=await created.json();catalogue.track(course.id,teacher);
    const base=`/instructor/courses/${course.id}`,learn=`/courses/${course.id}`;
    const chapter=await request.post(url(`${base}/chapters`),{headers:teacher,data:{title:'Chapter'}});expect(chapter.status()).toBe(201);
    const createdLesson=await request.post(url(`${base}/chapters/${(await chapter.json()).id}/lessons`),{headers:teacher,data:{title:'Closure reading',contentMarkdown:'Canonical content remains available only while admitted.'}});expect(createdLesson.status()).toBe(201);const lesson=await createdLesson.json();
    expect((await request.put(url(`${base}/lessons/${lesson.id}/publication`),{headers:teacher,data:{publicationStatus:'published'}})).status()).toBe(200);
    expect((await request.put(url(`${base}/publication`),{headers:teacher,data:{publicationStatus:'published'}})).status()).toBe(200);await catalogue.recordPopulation();
    expect((await request.put(url(`${learn}/membership`),{headers:own})).status()).toBe(200);
    const writes:string[]=[];page.on('request',r=>{if(r.method()!=='GET'&&new URL(r.url()).pathname.startsWith(`/api${learn}/`))writes.push(`${r.method()} ${new URL(r.url()).pathname}`);});
    let conflict=true,offline=false;
    await page.route(`**/api${learn}/adaptive-guidance`,async route=>{const response=await route.fetch();if(response.status()!==200){await route.fulfill({response});return;}const body=await response.json();await route.fulfill({json:conflict?{...body,lessons:[]}:body});});
    await page.route(`**/api${learn}/progress`,route=>offline?route.fulfill({status:503,json:{}}):route.continue());
    await signIn(page,learner);await page.goto(new URL(`${learn}/lessons/${lesson.id}`,target.base).href);
    const content=page.getByText('Canonical content remains available only while admitted.',{exact:true}),retry=page.getByRole('button',{name:'Try again',exact:true});
    await expect(content).toBeVisible();await expect(retry).toBeVisible();const article=await page.locator('article').elementHandle();const before=writes.length;
    offline=true;const outage=page.waitForResponse(r=>new URL(r.url()).pathname===`/api${learn}/progress`&&r.status()===503);await retry.click();await outage;await expect(retry).toBeVisible();await expect(content).toBeVisible();expect(await article!.evaluate(el=>el.isConnected)).toBe(true);expect(writes.length).toBe(before);
    offline=false;expect((await request.delete(url(`${learn}/membership`),{headers:own})).status()).toBe(200);
    // The first canonical refusal cancels sibling reads, so no specific sibling
    // is required to finish after admission has already been revoked.
    const canonicalPaths=[`/api${learn}`,`/api${learn}/progress`,`/api${learn}/resume`];
    const refused403=page.waitForResponse(r=>canonicalPaths.includes(new URL(r.url()).pathname)&&r.status()===403);await retry.click();await refused403;
    await expect(page.getByRole('heading',{name:'Rejoin the course to continue.'})).toBeVisible();await expect(content).toHaveCount(0);await expect(page.getByRole('button',{name:'Mark as complete',exact:true})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Report lesson',exact:true})).toHaveCount(0);expect(writes.length).toBe(before);
    await page.getByRole('link',{name:'View course details',exact:true}).click();await page.getByRole('button',{name:'Re-enroll',exact:true}).click();
    const openCourse=page.getByRole('link',{name:'Open course',exact:true});await expect(openCourse).toHaveAttribute('href',`${learn}/learn`);await openCourse.click();
    for(const width of [360,1280,360]){await page.setViewportSize({width,height:900});await expectLearningTarget(page.getByRole('link',{name:'Resume',exact:true}),true);await expectLearningTarget(page.locator('main header a').first());}
    await page.goto(new URL(`${learn}/lessons/${lesson.id}`,target.base).href);await expect(content).toBeVisible();await expect(retry).toBeVisible();const restored=writes.length;
    expect((await request.put(url(`${base}/publication`),{headers:teacher,data:{publicationStatus:'hidden'}})).status()).toBe(200);
    const refused404=page.waitForResponse(r=>canonicalPaths.includes(new URL(r.url()).pathname)&&r.status()===404);await retry.click();await refused404;
    await expect(page.getByRole('heading',{name:'Lesson not available',exact:true})).toBeVisible();await expect(content).toHaveCount(0);expect(writes.length).toBe(restored);
    expect(writes.filter(w=>w.endsWith('/completion'))).toEqual([]);
    await info.attach('closure-admission',{body:JSON.stringify({realCanonicalStatuses:[403,404],controlledFixtures:['contradictory advice','503'],writes}),contentType:'application/json'});
});

/** CT35 r2 journeys use only production routes and real REST transactions. */
interface AdaptiveCourseFixture {
    courseId: string;
    courseTitle: string;
    lessons: { id: string; title: string }[];
    skills: { id: string; name: string }[];
    placementQuizId: string;
    practiceQuizzes: { id: string; title: string; skillIndex: number; difficulty: 'easy' | 'hard' }[];
    questions: { id: string; skillIndex: number; difficulty: 'easy' | 'hard'; prompt: string }[];
}

const adaptiveApi = (path: string) => new URL(`/api${path}`, target.api).href;

async function adaptiveLogin(account: Account) {
    const client = await playwrightRequest.newContext();
    try {
        const response = await client.post(adaptiveApi('/auth/login'), { data: { email: account.email, password: account.password } });
        expect(response.status(), 'synthetic account login').toBe(200);
        const body = await response.json();
        return { headers: { Authorization: `Bearer ${body.accessToken}` }, learnerId: body.user.id as string };
    } finally { await client.dispose(); }
}

async function adaptiveRead<T>(request: APIRequestContext, path: string, headers: Record<string, string>): Promise<T> {
    const response = await request.get(adaptiveApi(path), { headers });
    expect(response.status(), `GET ${path}`).toBe(200);
    return response.json();
}

/**
 * Creates an isolated published Course mirroring the SD03 loops sub-graph (CT35-FIXTURES-2026-11-15-r2):
 * K1 Conditionals; K2 While Loops -> K1; K3 For Loops -> K1; K4 Loop Control -> K2, K3; K5 Lists -> K3.
 */
async function createAdaptiveCourseFixture(
    request: APIRequestContext,
    instructor: Account,
    caseId: string
): Promise<AdaptiveCourseFixture> {
    // Fail closed before the first mutation, even if called outside this describe.
    expect(target.fixture, 'CT35 fixture mutations require the lifecycle-owned disposable stack').toBe(true);
    const { headers } = await adaptiveLogin(instructor);
    const api = (path: string) => new URL(path, target.api).href;
    const suffix = randomUUID().slice(0, 8);
    const courseTitle = journeyTitle(`CT35 ${caseId}`);

    // 1. Create Course (hidden)
    const courseRes = await request.post(api('/api/instructor/courses'), {
        headers,
        data: {
            title: courseTitle,
            description: 'Automated adaptive learning E2E verification course.',
            prerequisiteDescription: null,
        },
    });
    expect(courseRes.status()).toBe(201);
    const { id: courseId } = (await courseRes.json()) as { id: string };

    // 2. Create Chapter and 5 Lessons E1..E5 (published)
    const chapRes = await request.post(api(`/api/instructor/courses/${courseId}/chapters`), {
        headers,
        data: { title: 'Loops Sub-graph' },
    });
    expect(chapRes.status()).toBe(201);
    const { id: chapterId } = (await chapRes.json()) as { id: string };

    const lessonNames = [
        'E1 Conditionals',
        'E2 While Loops',
        'E3 For Loops',
        'E4 Loop Control',
        'E5 Lists',
    ];
    const lessons: { id: string; title: string }[] = [];
    for (const title of lessonNames) {
        const lRes = await request.post(
            api(`/api/instructor/courses/${courseId}/chapters/${chapterId}/lessons`),
            { headers, data: { title, contentMarkdown: `Content for ${title}.` } }
        );
        expect(lRes.status()).toBe(201);
        const created = (await lRes.json()) as { id: string; title: string };
        const pubRes = await request.put(
            api(`/api/instructor/courses/${courseId}/lessons/${created.id}/publication`),
            { headers, data: { publicationStatus: 'published' } }
        );
        expect(pubRes.status()).toBe(200);
        lessons.push({ id: created.id, title: created.title });
    }

    // 3. Create 5 Skills K1..K5 and prerequisite edges
    const skillNames = ['Conditionals', 'While Loops', 'For Loops', 'Loop Control', 'Lists'];
    const skills: { id: string; name: string }[] = [];
    for (const name of skillNames) {
        const sRes = await request.post(api(`/api/courses/${courseId}/skills`), {
            headers,
            data: { name, description: `Mastery skill for ${name}` },
        });
        expect(sRes.status()).toBe(201);
        const created = (await sRes.json()) as { id: string; name: string };
        skills.push({ id: created.id, name: created.name });
    }

    const edges: [number, number][] = [
        [1, 0], // K2 -> K1
        [2, 0], // K3 -> K1
        [3, 1], // K4 -> K2
        [3, 2], // K4 -> K3
        [4, 2], // K5 -> K3
    ];
    for (const [skillIdx, prereqIdx] of edges) {
        const eRes = await request.put(
            api(
                `/api/courses/${courseId}/skills/${skills[skillIdx].id}/prerequisites/${skills[prereqIdx].id}`
            ),
            { headers }
        );
        expect(eRes.status()).toBe(204);
    }

    // 4. Map Lessons E1..E5 to K1..K5 (1-to-1)
    for (let i = 0; i < 5; i += 1) {
        const mRes = await request.put(
            api(`/api/courses/${courseId}/lessons/${lessons[i].id}/skills/${skills[i].id}`),
            { headers }
        );
        expect(mRes.status()).toBe(204);
    }

    // 5. Create 2 Questions per Skill (1 easy, 1 hard)
    const questions: { id: string; skillIndex: number; difficulty: 'easy' | 'hard'; prompt: string }[] = [];
    for (let i = 0; i < 5; i += 1) {
        for (const difficulty of ['easy', 'hard'] as const) {
            const prompt = `K${i + 1} ${skills[i].name} (${difficulty}) question`;
            const qRes = await request.post(api(`/api/courses/${courseId}/questions`), {
                headers,
                data: {
                    skillId: skills[i].id,
                    prompt,
                    kind: 'single_choice',
                    difficulty,
                    options: ['Correct answer', 'Wrong answer'],
                    correctOptions: [true, false],
                },
            });
            expect(qRes.status()).toBe(201);
            const qCreated = (await qRes.json()) as { id: string };
            questions.push({ id: qCreated.id, skillIndex: i, difficulty, prompt });
        }
    }

    // 6. Create & publish Placement Quiz (K1..K4, 8 questions)
    const placementQuestionIds = questions.filter((q) => q.skillIndex < 4).map((q) => q.id);
    const pQuizRes = await request.post(api(`/api/courses/${courseId}/quizzes`), {
        headers,
        data: {
            title: `E2E Placement ${suffix}`,
            kind: 'diagnostic',
            timeLimitSeconds: 600,
            questionIds: placementQuestionIds,
        },
    });
    expect(pQuizRes.status()).toBe(201);
    const { id: placementQuizId } = (await pQuizRes.json()) as { id: string };
    const pPubRes = await request.put(
        api(`/api/courses/${courseId}/quizzes/${placementQuizId}/publication`),
        { headers, data: { publicationStatus: 'published' } }
    );
    expect(pPubRes.status()).toBe(200);

    // 7. Create & publish easy and hard Practice Quizzes per Skill
    const practiceQuizzes: AdaptiveCourseFixture['practiceQuizzes'] = [];
    for (let i = 0; i < 5; i += 1) {
        for (const difficulty of ['easy', 'hard'] as const) {
            const qIds = questions
                .filter((q) => q.skillIndex === i && q.difficulty === difficulty)
                .map((q) => q.id);
            const prRes = await request.post(api(`/api/courses/${courseId}/quizzes`), {
                headers,
                data: {
                    title: `E2E practice K${i + 1} ${difficulty}`,
                    kind: 'practice',
                    timeLimitSeconds: 300,
                    questionIds: qIds,
                },
            });
            expect(prRes.status()).toBe(201);
            const { id: prId } = (await prRes.json()) as { id: string };
            const prPub = await request.put(
                api(`/api/courses/${courseId}/quizzes/${prId}/publication`),
                { headers, data: { publicationStatus: 'published' } }
            );
            expect(prPub.status()).toBe(200);
            practiceQuizzes.push({ id: prId, title: `E2E practice K${i + 1} ${difficulty}`, skillIndex: i, difficulty });
        }
    }

    // 8. Enable Adaptive Mode with explicit CT35 test policy
    const getSettings = await request.get(api(`/api/courses/${courseId}/adaptive-settings`), {
        headers,
    });
    expect(getSettings.status()).toBe(200);
    const etag = getSettings.headers()['etag'];
    expect(etag, 'adaptive-settings GET returns ETag').toBeTruthy();

    const putSettings = await request.put(api(`/api/courses/${courseId}/adaptive-settings`), {
        headers: { ...headers, 'If-Match': etag },
        data: {
            adaptiveEnabled: true,
            policy: {
                weak: { numerator: 1, denominator: 2 },
                mastered: { numerator: 4, denominator: 5 },
                minimumQuestionsPerSkill: 2,
            },
        },
    });
    expect(putSettings.status()).toBe(200);

    // 9. Publish Course
    const pubCourse = await request.put(
        api(`/api/instructor/courses/${courseId}/publication`),
        { headers, data: { publicationStatus: 'published' } }
    );
    expect(pubCourse.status()).toBe(200);

    const fx = { courseId, courseTitle, lessons, skills, placementQuizId, questions, practiceQuizzes };
    await verifyAdaptiveFixture(request, fx, headers);
    return fx;
}

/** Read back the authored topology; neither readiness nor a title proves it. */
async function verifyAdaptiveFixture(request: APIRequestContext, fx: AdaptiveCourseFixture, headers: Record<string, string>) {
    const course = `/courses/${fx.courseId}`;
    const graph = await adaptiveRead<{ courseId: string; skills: { id: string; name: string }[]; prerequisites: object[]; mappings: object[] }>(request, `${course}/skill-graph`, headers);
    expect(graph.courseId).toBe(fx.courseId);
    expect(graph.skills.map(({ id, name }) => ({ id, name })).sort((a, b) => a.id.localeCompare(b.id)))
        .toEqual([...fx.skills].sort((a, b) => a.id.localeCompare(b.id)));
    expect(graph.prerequisites).toHaveLength(5);
    expect(graph.prerequisites).toEqual(expect.arrayContaining([[1, 0], [2, 0], [3, 1], [3, 2], [4, 2]].map(([skill, prerequisite]) => ({
        skillId: fx.skills[skill].id, prerequisiteSkillId: fx.skills[prerequisite].id,
    }))));
    expect(graph.mappings).toHaveLength(5);
    expect(graph.mappings).toEqual(expect.arrayContaining(fx.lessons.map((lesson, i) => ({ lessonId: lesson.id, skillId: fx.skills[i].id }))));
    const bank = await adaptiveRead<{ totalElements: number; content: { id: string; skillId: string; difficulty: string }[] }>(request, `${course}/questions?page=0&size=100`, headers);
    expect(bank.totalElements).toBe(10);
    expect(bank.content).toHaveLength(10);
    for (const question of fx.questions) expect(bank.content).toContainEqual(expect.objectContaining({
        id: question.id, skillId: fx.skills[question.skillIndex].id, difficulty: question.difficulty,
    }));
    const quizzes = await adaptiveRead<{ totalElements: number; content: { id: string }[] }>(request, `${course}/owned-quizzes?page=0&size=100`, headers);
    expect(quizzes.totalElements).toBe(11);
    expect(quizzes.content.map(q => q.id).sort()).toEqual([fx.placementQuizId, ...fx.practiceQuizzes.map(q => q.id)].sort());
    for (const quiz of [{ id: fx.placementQuizId, kind: 'diagnostic', questions: fx.questions.filter(q => q.skillIndex < 4) },
        ...fx.practiceQuizzes.map(q => ({ id: q.id, kind: 'practice', questions: fx.questions.filter(question => question.skillIndex === q.skillIndex && question.difficulty === q.difficulty) }))]) {
        const owned = await adaptiveRead<{ id: string; courseId: string; kind: string; published: boolean; questionCount: number; questions: { question: { id: string } }[] }>(request, `${course}/quizzes/${quiz.id}`, headers);
        expect(owned).toMatchObject({ id: quiz.id, courseId: fx.courseId, kind: quiz.kind, published: true, questionCount: quiz.questions.length });
        expect(owned.questions.map(q => q.question.id)).toEqual(quiz.questions.map(q => q.id));
    }
    const settings = await adaptiveRead<object>(request, `${course}/adaptive-settings`, headers);
    expect(settings).toMatchObject({ adaptiveEnabled: true, policy: {
        weak: { numerator: 1, denominator: 2 }, mastered: { numerator: 4, denominator: 5 }, minimumQuestionsPerSkill: 2,
    } });
    const published = await adaptiveRead<{ id: string; title: string; prerequisiteDescription: string | null; syllabus: { lessons: { id: string }[] }[] }>(request, course, {});
    expect(published).toMatchObject({ id: fx.courseId, title: fx.courseTitle, prerequisiteDescription: null });
    expect(published.title).toMatch(/^~E2E Journey CT35 A-/);
    expect(published.title.toLowerCase()).not.toContain('foundations');
    expect(published.syllabus.flatMap(chapter => chapter.lessons.map(lesson => lesson.id))).toEqual(fx.lessons.map(lesson => lesson.id));
}

async function enrollAdaptiveLearner(page: Page, request: APIRequestContext, fx: AdaptiveCourseFixture, label: string) {
    const account = newAccount(label);
    await registerThroughApi(request, account);
    const auth = await adaptiveLogin(account);
    await signIn(page, account);
    await page.goto(`/courses/${fx.courseId}`);
    await page.getByRole('button', { name: 'Enroll in course', exact: true }).click();
    await expect(page.getByText('Membership: Active', { exact: true })).toBeVisible();
    const openCourse = page.getByRole('link', { name: 'Open course', exact: true });
    await expect(openCourse).toHaveAttribute('href', `/courses/${fx.courseId}/learn`);
    await openCourse.click();
    await expect(page).toHaveURL(`${target.base}/courses/${fx.courseId}/learn`);
    await expect(page.getByRole('heading', { name: 'Take a short placement diagnostic', exact: true })).toBeVisible();
    return { ...auth, account };
}

/** The independent answer oracle is the authored bank, never the returned grade. */
async function completeAdaptivePlacement(page: Page, request: APIRequestContext, fx: AdaptiveCourseFixture,
    headers: Record<string, string>, correct: (question: AdaptiveCourseFixture['questions'][number]) => boolean) {
    const course = `/courses/${fx.courseId}`, quiz = `${course}/quizzes/${fx.placementQuizId}`;
    await page.getByRole('link', { name: 'Start diagnostic', exact: true }).click();
    await expect(page).toHaveURL(`${target.base}${course}/diagnostic`);
    const started = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === `/api${quiz}/attempts`);
    await page.getByRole('button', { name: 'Start diagnostic', exact: true }).click();
    const start = await started;
    expect(start.status()).toBe(201);
    const attempt = await start.json();
    expect(attempt).toMatchObject({ quizId: fx.placementQuizId, courseId: fx.courseId, status: 'active', attemptNumber: 1 });
    const questions = fx.questions.filter(question => question.skillIndex < 4);
    expect(attempt.questions.map((q: { questionId: string }) => q.questionId)).toEqual(questions.map(q => q.id));
    await expect(page).toHaveURL(`${target.base}${quiz}/attempt?attemptId=${attempt.attemptId}`);
    const attemptUrl = page.url();
    // A stale Back/Resume must reopen this identity, without creating another Attempt.
    await page.goBack();
    await page.getByRole('link', { name: 'Resume diagnostic', exact: true }).click();
    await expect(page).toHaveURL(attemptUrl);
    for (const [index, question] of questions.entries()) {
        await expect(page.locator('fieldset legend')).toContainText(question.prompt);
        const save = page.waitForResponse(r => r.request().method() === 'PUT' && new URL(r.url()).pathname === `/api${quiz}/attempts/${attempt.attemptId}/answers`);
        await page.getByRole('radio', { name: correct(question) ? 'Correct answer' : 'Wrong answer', exact: true }).check();
        expect((await save).status()).toBe(200);
        await expect(page.getByText('All answers saved', { exact: true }).first()).toBeVisible();
        if (index < questions.length - 1) await page.getByRole('button', { name: 'Next', exact: true }).click();
    }
    const submitted = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === `/api${quiz}/attempts/${attempt.attemptId}/submission`);
    await page.getByRole('button', { name: 'Submit quiz', exact: true }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Submit quiz', exact: true }).click();
    expect((await submitted).status()).toBe(200);
    await expect(page).toHaveURL(`${target.base}${course}/attempts/${attempt.attemptId}?quizId=${fx.placementQuizId}`);
    await expect(page.getByRole('heading', { name: 'Question review', exact: true })).toBeVisible();
    const result = await adaptiveRead<{ status: string; attemptId: string; quizId: string; courseId: string; scorePercentage: number; answers: { questionId: string; selectedOptions: boolean[]; correct: boolean }[] }>(request, `${quiz}/attempts/${attempt.attemptId}/result`, headers);
    expect(result).toMatchObject({ status: 'submitted', attemptId: attempt.attemptId, quizId: fx.placementQuizId, courseId: fx.courseId,
        scorePercentage: questions.filter(correct).length / questions.length * 100 });
    expect(result.answers).toHaveLength(8);
    expect(result.answers.map(answer => ({ questionId: answer.questionId, selectedOptions: answer.selectedOptions, correct: answer.correct })))
        .toEqual(questions.map(question => ({ questionId: question.id, selectedOptions: [correct(question), !correct(question)], correct: correct(question) })));
    const history = await adaptiveRead<{ totalElements: number; content: { attemptId: string; status: string }[] }>(request, `${quiz}/attempts?page=0&size=100`, headers);
    expect(history.totalElements).toBe(1);
    expect(history.content).toHaveLength(1);
    expect(history.content[0]).toMatchObject({ attemptId: attempt.attemptId, status: 'submitted' });
    return result;
}

async function adaptiveState(request: APIRequestContext, fx: AdaptiveCourseFixture, headers: Record<string, string>) {
    const course = `/courses/${fx.courseId}`;
    const [map, progress, guidance] = await Promise.all([
        adaptiveRead<MasteryMapResponse>(request, `${course}/mastery-map`, headers),
        adaptiveRead<CourseProgress>(request, `${course}/progress`, headers),
        adaptiveRead<AdaptiveGuidanceResponse>(request, `${course}/adaptive-guidance`, headers),
    ]);
    return { map, progress, guidance };
}

function expectAdaptiveProfile(fx: AdaptiveCourseFixture, state: Awaited<ReturnType<typeof adaptiveState>>, learnerId: string,
    states: MasteryStateCode[], skipped: number[], nextIndex: number) {
    expect(state.map).toMatchObject({ courseId: fx.courseId, learnerId, adaptiveEnabled: true });
    expect(state.map.skills).toHaveLength(5);
    expect(state.map.skills.map(skill => skill.id).sort()).toEqual(fx.skills.map(skill => skill.id).sort());
    for (const [index, skill] of fx.skills.entries()) {
        const actual = state.map.skills.find(row => row.id === skill.id)!;
        expect(actual).toMatchObject({ id: skill.id, name: skill.name, state: states[index], relatedLessonIds: [fx.lessons[index].id] });
        expect(actual.latestScore).toBe(states[index] === 'unknown' ? null : states[index] === 'mastered' ? 100 : states[index] === 'learning' ? 50 : 0);
        if (states[index] === 'unknown') expect(actual.latestAssessedAt).toBeNull();
        else expect(Number.isFinite(Date.parse(actual.latestAssessedAt!))).toBe(true);
    }
    expect(state.progress).toMatchObject({ courseId: fx.courseId, totalLessons: 5, completedLessons: skipped.length,
        progressPercentage: skipped.length * 20, nextLessonId: fx.lessons[nextIndex].id, isComplete: false });
    expect(state.progress.lessons.map(row => ({ lessonId: row.lessonId, completed: row.completed, masterySkipped: row.masterySkipped })))
        .toEqual(fx.lessons.map((lesson, index) => ({ lessonId: lesson.id, completed: skipped.includes(index), masterySkipped: skipped.includes(index) })));
}

async function expectAdaptiveMap(page: Page, fx: AdaptiveCourseFixture, states: MasteryStateCode[], skipped: number[], recommendedIndex: number | null) {
    await page.goto(`/courses/${fx.courseId}/mastery`);
    await expect(page.getByRole('heading', { name: 'Mastery Map', exact: true })).toBeVisible();
    await expect(page.getByText('Mastery states reflect the latest submitted quiz evidence for each skill.', { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: 'List view', exact: true }).click();
    const stacked = page.viewportSize()!.width < 600;
    const list = page.getByRole(stacked ? 'list' : 'table', { name: `Skills in ${fx.courseTitle}`, exact: true });
    await expect(list).toBeVisible();
    for (const [index, skill] of fx.skills.entries()) {
        const row = list.getByRole(stacked ? 'listitem' : 'row').filter({ has: page.getByRole('button', { name: skill.name, exact: true }) });
        const select = row.getByRole('button', { name: skill.name, exact: true });
        // The State cell is distinct from the prerequisite tags in the same row.
        const cell = row.locator(stacked ? 'dd' : 'td').first();
        await expect(cell.getByText(states[index][0].toUpperCase() + states[index].slice(1), { exact: true })).toBeVisible();
        await select.click();
        const detail = page.getByRole('region', { name: skill.name, exact: true });
        const lesson = fx.lessons[index], status = skipped.includes(index) ? 'Mastered · Counted as complete' : 'Not started';
        const recommended = index === recommendedIndex;
        const link = detail.getByRole('link', { name: `${lesson.title} ${recommended ? 'Recommended ' : ''}${status}`, exact: true });
        await expect(link).toHaveCount(1);
        await expect(link).toHaveAttribute('href', `/courses/${fx.courseId}/lessons/${lesson.id}`);
        await expect(link.getByText(lesson.title, { exact: true })).toBeVisible();
        await expect(link.getByText(status, { exact: true })).toBeVisible();
        await expect(link.getByText('Recommended', { exact: true })).toHaveCount(recommended ? 1 : 0);
    }
    await expectNoPageOverflow(page);
}

async function expectAdaptiveHistory(request: APIRequestContext, fx: AdaptiveCourseFixture, learnerId: string,
    skipped: number[], type: 'continue' | 'remedial', targetIndex: number) {
    const { headers } = await adaptiveLogin(target.instructor!);
    const history = await adaptiveRead<{ totalElements: number; content: { id: string; type: string; targetLessonId: string; reason: string; recommendedAt: string }[] }>(request,
        `/instructor/courses/${fx.courseId}/learners/${learnerId}/recommendations?page=0&size=100`, headers);
    expect(history.totalElements).toBe(skipped.length + 1);
    expect(history.content).toHaveLength(skipped.length + 1);
    expect(new Set(history.content.map(row => row.id)).size).toBe(skipped.length + 1);
    expect(new Set(history.content.map(row => row.recommendedAt)).size).toBe(1);
    expect(Number.isFinite(Date.parse(history.content[0].recommendedAt))).toBe(true);
    expect(history.content.map(({ type, targetLessonId, reason }) => ({ type, targetLessonId, reason })))
        .toEqual(expect.arrayContaining([
            ...skipped.map(i => ({ type: 'skip', targetLessonId: fx.lessons[i].id,
                reason: `Tested out: you have mastered every skill in this lesson ("${fx.skills[i].name}").` })),
            { type, targetLessonId: fx.lessons[targetIndex].id, reason: type === 'continue' ? CONTINUE_REASON : REMEDIAL_REASON },
        ]));
    return history;
}

const CONTINUE_REASON = 'Continue with the next lesson in the course order.';
const REMEDIAL_REASON = 'Review this lesson first: your skill "Loop Control" is Weak and its prerequisite "While Loops" is not yet Mastered.';
const STRONG: MasteryStateCode[] = ['mastered', 'mastered', 'mastered', 'mastered', 'unknown'];
const GAP: MasteryStateCode[] = ['mastered', 'weak', 'weak', 'weak', 'unknown'];

async function expectAdaptiveGuidance(page: Page, fx: AdaptiveCourseFixture, state: Awaited<ReturnType<typeof adaptiveState>>, type: 'continue' | 'remedial', index: number) {
    const reason = type === 'continue' ? CONTINUE_REASON : REMEDIAL_REASON;
    expect(state.guidance).toMatchObject({ courseId: fx.courseId, adaptiveEnabled: true, placementOffered: false, placementQuizId: null,
        currentRecommendation: { type, targetLessonId: fx.lessons[index].id, targetCompleted: false, reason } });
    expect(Number.isFinite(Date.parse(state.guidance.currentRecommendation!.recommendedAt))).toBe(true);
    await page.goto(`/courses/${fx.courseId}/learn`);
    await expect(page.getByText(type === 'continue' ? 'Continue' : 'Remedial', { exact: true })).toBeVisible();
    await expect(page.getByText(reason, { exact: true })).toBeVisible();
    const open = page.getByRole('link', { name: 'Open lesson', exact: true });
    await expect(open).toHaveAttribute('href', `/courses/${fx.courseId}/lessons/${fx.lessons[index].id}`);
    for (const [i, lesson] of fx.lessons.entries()) {
        const tile = page.getByRole('article').filter({ has: page.getByRole('link', { name: lesson.title, exact: true }) });
        await expect(tile).toHaveCount(1);
        await expect(tile.getByText(state.progress.lessons[i].masterySkipped ? 'Mastered · Counted as complete' : 'Not started', { exact: true })).toBeVisible();
    }
    await expectNoPageOverflow(page);
    await open.click();
    await expect(page).toHaveURL(`${target.base}/courses/${fx.courseId}/lessons/${fx.lessons[index].id}`);
    await expect(page.getByRole('heading', { name: fx.lessons[index].title, exact: true })).toBeVisible();
    await expectNoPageOverflow(page);
}

/** Read-only persistence witness, using CT34's existing trusted inventory and exact resource IDs.
 * Credentials stay inside the run's PostgreSQL container; no state is provisioned through SQL. */
async function adaptivePersistenceAccess() {
    expect(target.fixture).toBe(true);
    const checkout = dirname(dirname(fileURLToPath(import.meta.url)));
    const record = admittedWorkerRecord(checkout);
    const access = await admitDisposableTarget(record, target);
    expect(admittedWorkerRecord(checkout).fence).toBe(record.fence);
    return { record, ...access, checkout };
}

async function adaptivePersistenceCounts(courseId: string, learnerId: string) {
    for (const id of [courseId, learnerId]) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    const { record, docker, containerId, checkout } = await adaptivePersistenceAccess();
    const env: NodeJS.ProcessEnv = { ...process.env, DOCKER_HOST: record.docker.endpoint }; delete env.DOCKER_CONTEXT;
    const query = `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
        SET LOCAL statement_timeout = '5s';
        SELECT json_build_object(
          'masteries', (SELECT count(*) FROM learner_skill_masteries m JOIN skills s ON s.id=m.skill_id WHERE m.user_id='${learnerId}' AND s.course_id='${courseId}'),
          'attempts', (SELECT count(*) FROM attempts a JOIN quizzes q ON q.id=a.quiz_id WHERE a.user_id='${learnerId}' AND q.course_id='${courseId}'),
          'progress', (SELECT count(*) FROM lesson_progress p JOIN enrollments e ON e.id=p.enrollment_id WHERE e.user_id='${learnerId}' AND e.course_id='${courseId}'),
          'recommendations', (SELECT count(*) FROM path_recommendations r JOIN enrollments e ON e.id=r.enrollment_id WHERE e.user_id='${learnerId}' AND e.course_id='${courseId}')
        ); ROLLBACK;`;
    expect(admittedWorkerRecord(checkout).fence).toBe(record.fence);
    const result = spawnSync('docker', ['exec', '-i', containerId, 'sh', '-c',
        'PGPASSWORD="$POSTGRES_PASSWORD" exec psql -X -qAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'],
    { env, input: query, encoding: 'utf8', timeout: 10_000, maxBuffer: 16 * 1024 });
    expect(result.status, 'read-only counts from the lifecycle-owned PostgreSQL').toBe(0);
    // Recheck identity after the observation, rather than accepting a changed daemon.
    const after = docker(['info', '--format', '{{.ID}}']);
    expect(after.ok).toBe(true); expect(after.stdout.trim()).toBe(record.docker.daemonId);
    expect(admittedWorkerRecord(checkout).fence).toBe(record.fence);
    return JSON.parse(result.stdout) as { masteries: number; attempts: number; progress: number; recommendations: number };
}

async function attachAdaptiveEvidence(info: TestInfo, name: string, body: unknown) {
    await info.attach(name, { body: JSON.stringify(body, null, 2), contentType: 'application/json' });
}

const adaptivePageErrors = new WeakMap<Page, string[]>();

test.describe('CT35 r2 adaptive learning end-to-end journey (FE26)', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(!target.fixture, 'CT35 requires this lifecycle-owned disposable stack; external targets receive no fixture mutations.');
        test.setTimeout(300_000);
        await adaptivePersistenceAccess();
        // Check initial browser request URLs against the admitted frontend and API origins.
        await page.context().route('**/*', async route => {
            const url = new URL(route.request().url());
            const allowed = url.origin === (url.pathname.startsWith('/api/') ? target.browserApi : target.base);
            if (!allowed) {
                adaptivePageErrors.get(page)?.push('Browser request refused: outside the admitted disposable target');
                await route.abort();
            } else await route.continue();
        });
        expect(target.instructor).not.toBeNull();
        const errors: string[] = [];
        adaptivePageErrors.set(page, errors);
        page.on('pageerror', error => errors.push(error.message));
    });
    test.afterEach(({ page }) => {
        expect(adaptivePageErrors.get(page) ?? [], 'CT35 production pages have no uncaught errors').toEqual([]);
    });
    // Playwright's page/context fixtures preserve every CT34 device, touch, locale and timezone
    // setting and close on failure. Profiles switch through the production Sign out/Sign in flow.
    test('A-1: contrasting profiles produce exact Mastery Maps, Test-outs and guidance (US-03/04/06/07)', async ({ page, request }, info) => {
        const fx = await createAdaptiveCourseFixture(request, target.instructor!, 'A-1');
        const a = await enrollAdaptiveLearner(page, request, fx, 'StrongA');
        await completeAdaptivePlacement(page, request, fx, a.headers, () => true);
        const strong = await adaptiveState(request, fx, a.headers);
        expectAdaptiveProfile(fx, strong, a.learnerId, STRONG, [0, 1, 2, 3], 4);
        const strongHistory = await expectAdaptiveHistory(request, fx, a.learnerId, [0, 1, 2, 3], 'continue', 4);
        await expectAdaptiveMap(page, fx, STRONG, [0, 1, 2, 3], 4);
        await expectAdaptiveGuidance(page, fx, strong, 'continue', 4);
        await signOut(page, a.account);
        const b = await enrollAdaptiveLearner(page, request, fx, 'GapB');
        await completeAdaptivePlacement(page, request, fx, b.headers, question => question.skillIndex === 0);
        const gap = await adaptiveState(request, fx, b.headers);
        expectAdaptiveProfile(fx, gap, b.learnerId, GAP, [0], 1);
        const gapHistory = await expectAdaptiveHistory(request, fx, b.learnerId, [0], 'remedial', 1);
        await expectAdaptiveMap(page, fx, GAP, [0], 1);
        await expectAdaptiveGuidance(page, fx, gap, 'remedial', 1);
        expect(strong.map.learnerId).not.toBe(gap.map.learnerId);
        // The second learner's submission cannot overwrite the first learner's state.
        expect(await adaptiveState(request, fx, a.headers)).toEqual(strong);
        expect(await expectAdaptiveHistory(request, fx, a.learnerId, [0, 1, 2, 3], 'continue', 4)).toEqual(strongHistory);
        await attachAdaptiveEvidence(info, 'ct35-a1-authoritative-profiles', { strong, gap, strongHistory, gapHistory });
    });

    test('A-2: For Loops prerequisite gap permits E5 content and completion (US-06)', async ({ page, request }, info) => {
        const fx = await createAdaptiveCourseFixture(request, target.instructor!, 'A-2');
        const b = await enrollAdaptiveLearner(page, request, fx, 'WarningB');
        await completeAdaptivePlacement(page, request, fx, b.headers, question => question.skillIndex === 0);
        const before = await adaptiveState(request, fx, b.headers);
        expectAdaptiveProfile(fx, before, b.learnerId, GAP, [0], 1);
        expect(before.guidance.lessons.find(lesson => lesson.lessonId === fx.lessons[4].id))
            .toEqual({ lessonId: fx.lessons[4].id, unmasteredPrerequisiteSkillIds: [fx.skills[2].id] });
        await page.goto(`/courses/${fx.courseId}/lessons/${fx.lessons[4].id}`);
        const warning = page.getByRole('alert').filter({ hasText: "You haven't mastered" });
        await expect(warning).toContainText('For Loops');
        await expect(warning).toContainText('You can continue anyway.');
        await expect(warning.getByRole('link', { name: 'For Loops', exact: true }))
            .toHaveAttribute('href', `/courses/${fx.courseId}/mastery?skill=${fx.skills[2].id}`);
        await expect(page.getByRole('article').getByText('Content for E5 Lists.', { exact: true })).toBeVisible();
        const complete = page.getByRole('button', { name: 'Mark as complete', exact: true });
        await expect(complete).toBeEnabled();
        const completion = page.waitForResponse(r => r.request().method() === 'PUT' && new URL(r.url()).pathname === `/api/courses/${fx.courseId}/lessons/${fx.lessons[4].id}/completion`);
        await complete.click(); expect((await completion).status()).toBe(200);
        await expect(page.getByRole('article').getByText('Completed', { exact: true })).toBeVisible();
        const after = await adaptiveState(request, fx, b.headers);
        expect(after.progress.lessons.find(lesson => lesson.lessonId === fx.lessons[4].id)).toMatchObject({ completed: true, masterySkipped: false });
        expect(after.map).toEqual(before.map);
        await expectNoPageOverflow(page);
        await attachAdaptiveEvidence(info, 'ct35-a2-nonblocking-completion', { before, after });
    });

    test('A-3: Skip starts E1 without Attempt, mastery, progress or persistent dismissal (US-03)', async ({ page, request }, info) => {
        const fx = await createAdaptiveCourseFixture(request, target.instructor!, 'A-3');
        const c = await enrollAdaptiveLearner(page, request, fx, 'SkipC');
        const before = await adaptiveState(request, fx, c.headers);
        expectAdaptiveProfile(fx, before, c.learnerId, Array<MasteryStateCode>(5).fill('unknown'), [], 0);
        expect(before.guidance).toMatchObject({ placementOffered: true, placementQuizId: fx.placementQuizId, currentRecommendation: null });
        const empty = { masteries: 0, attempts: 0, progress: 0, recommendations: 0 };
        expect(await adaptivePersistenceCounts(fx.courseId, c.learnerId)).toEqual(empty);
        const practiceQuiz = fx.practiceQuizzes.find(quiz => quiz.skillIndex === 0 && quiz.difficulty === 'easy')!;
        // The offer can render before this dependent read. Consume it before replacing
        // a Course view, so cold navigation cannot cancel its practice response in WebKit.
        const settleCoursePractice = () => expect(page.getByRole('link', { name: 'Start practice', exact: true }))
            .toHaveAttribute('href', `/courses/${fx.courseId}/quizzes/${practiceQuiz.id}`);
        const writes: { method: string; path: string; intendedResume: boolean }[] = [];
        page.on('request', r => {
            const path = new URL(r.url()).pathname;
            if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.method()) && /^\/api\/(courses|lessons)\//.test(path)) {
                let intendedResume = false;
                try {
                    intendedResume = r.method() === 'PUT' && path === `/api/courses/${fx.courseId}/resume`
                        && r.postDataJSON()?.lessonId === fx.lessons[0].id;
                } catch { /* Malformed resume evidence is a forbidden write; retain no body. */ }
                writes.push({ method: r.method(), path, intendedResume });
            }
        });
        await settleCoursePractice();
        const skip = page.getByRole('link', { name: 'Skip and start from the beginning', exact: true });
        await expect(skip).toHaveAttribute('href', `/courses/${fx.courseId}/lessons/${fx.lessons[0].id}`);
        const visit = observeCompletedResponses(page, [
            ['GET', `/courses/${fx.courseId}/mastery-map`],
            ['GET', `/courses/${fx.courseId}/adaptive-guidance`],
            ['GET', `/courses/${fx.courseId}/lessons/${fx.lessons[0].id}/practice-recommendation`],
            ['GET', `/lessons/${fx.lessons[0].id}/discussion`],
            ['PUT', `/courses/${fx.courseId}/resume`],
        ].map(([method, path]) => r => r.method() === method && new URL(r.url()).origin === target.browserApi
            && new URL(r.url()).pathname === `/api${path}`
            && (method !== 'PUT' || r.postDataJSON()?.lessonId === fx.lessons[0].id)));
        try {
            await skip.click();
            for (const response of await visit.completed) expect(response.status()).toBe(200);
        } finally { visit.dispose(); }
        await expect(page).toHaveURL(`${target.base}/courses/${fx.courseId}/lessons/${fx.lessons[0].id}`);
        await expect(page.getByRole('article').getByText('Content for E1 Conditionals.', { exact: true })).toBeVisible();
        await page.goto(`/courses/${fx.courseId}/learn`);
        await expect(page.getByRole('heading', { name: 'Take a short placement diagnostic', exact: true })).toBeVisible();
        await settleCoursePractice();
        await page.reload();
        await expect(page.getByRole('heading', { name: 'Take a short placement diagnostic', exact: true })).toBeVisible();
        await settleCoursePractice();
        await page.getByRole('link', { name: 'Start diagnostic', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Start diagnostic', exact: true })).toBeEnabled();
        await page.getByRole('link', { name: 'Skip and start from the beginning', exact: true }).click();
        await expect(page).toHaveURL(`${target.base}/courses/${fx.courseId}/learn`);
        // Intro Skip may dismiss this view, but CT25.skip forbids persistent dismissal.
        await settleCoursePractice();
        await page.reload();
        await expect(page.getByRole('heading', { name: 'Take a short placement diagnostic', exact: true })).toBeVisible();
        await settleCoursePractice();
        await expectAdaptiveMap(page, fx, Array<MasteryStateCode>(5).fill('unknown'), [], null);
        const after = await adaptiveState(request, fx, c.headers);
        expect(after).toEqual(before);
        const persisted = await adaptivePersistenceCounts(fx.courseId, c.learnerId);
        expect(persisted).toEqual(empty);
        expect(writes).toContainEqual({ method: 'PUT', path: `/api/courses/${fx.courseId}/resume`, intendedResume: true });
        expect(writes.every(write => write.method === 'PUT' && write.path === `/api/courses/${fx.courseId}/resume` && write.intendedResume)).toBe(true);
        const history = await adaptiveRead<{ totalElements: number; content: unknown[] }>(request, `/courses/${fx.courseId}/quizzes/${fx.placementQuizId}/attempts?page=0&size=100`, c.headers);
        expect(history).toMatchObject({ totalElements: 0, content: [] });
        await attachAdaptiveEvidence(info, 'ct35-a3-skip', { apiProjection: after, directPersistenceCounts: persisted, writes, history });
    });

    test('A-4: exact Hard, Easy and Medium-to-Easy fallback practice and production destinations', async ({ page, request }, info) => {
        const fx = await createAdaptiveCourseFixture(request, target.instructor!, 'A-4');
        const evidence: unknown[] = [];
        const profiles = [
            { label: 'PracticeA', correct: () => true, states: STRONG, skipped: [0, 1, 2, 3], next: 4,
                practices: [{ skill: 1, state: 'mastered', difficulty: 'hard', target: 'hard', reason: 'Recommended practice: Hard, because your skill "While Loops" is Mastered.' }] },
            { label: 'PracticeB', correct: (q: AdaptiveCourseFixture['questions'][number]) => q.skillIndex === 0, states: GAP, skipped: [0], next: 1,
                practices: [{ skill: 1, state: 'weak', difficulty: 'easy', target: 'easy', reason: 'Recommended practice: Easy, because your skill "While Loops" is Weak.' },
                    { skill: 4, state: 'unknown', difficulty: 'easy', target: 'easy', reason: 'Recommended practice: Easy, because your skill "Lists" is not yet assessed.' }] },
            { label: 'FallbackD', correct: (q: AdaptiveCourseFixture['questions'][number]) => q.skillIndex === 0 && q.difficulty === 'easy',
                states: ['learning', 'weak', 'weak', 'weak', 'unknown'] as MasteryStateCode[], skipped: [], next: 0,
                practices: [{ skill: 0, state: 'learning', difficulty: 'easy', target: 'medium', reason: 'Recommended practice: Easy, because your skill "Conditionals" is Learning and no Medium practice quiz is available for this lesson.' }] },
        ];
        for (const profile of profiles) {
            const learner = await enrollAdaptiveLearner(page, request, fx, profile.label);
            await completeAdaptivePlacement(page, request, fx, learner.headers, profile.correct);
            const state = await adaptiveState(request, fx, learner.headers);
            expectAdaptiveProfile(fx, state, learner.learnerId, profile.states, profile.skipped, profile.next);
            const attemptPosts: string[] = [];
            const observeAttempt = (r: import('@playwright/test').Request) => {
                // Any quiz/course identity is forbidden here, including a stale or wrongly targeted Quiz.
                if (r.method() === 'POST' && /^\/api\/courses\/[^/]+\/quizzes\/[^/]+\/attempts\/?$/.test(new URL(r.url()).pathname)) attemptPosts.push('POST');
            };
            page.on('request', observeAttempt);
            try {
                for (const expected of profile.practices) {
                    const course = `/courses/${fx.courseId}`, lesson = fx.lessons[expected.skill], skill = fx.skills[expected.skill];
                    const quiz = fx.practiceQuizzes.find(q => q.skillIndex === expected.skill && q.difficulty === expected.difficulty)!;
                    const recommendation = await adaptiveRead<PracticeRecommendationResponse>(request, `${course}/lessons/${lesson.id}/practice-recommendation`, learner.headers);
                    expect(recommendation).toEqual({ courseId: fx.courseId, lessonId: lesson.id, adaptiveEnabled: true, recommendation: {
                        quizId: quiz.id, quizTitle: quiz.title, skillId: skill.id, skillName: skill.name, skillState: expected.state,
                        difficulty: expected.difficulty, targetDifficulty: expected.target, fallback: expected.difficulty !== expected.target, reason: expected.reason,
                    } });
                    await page.goto(`${course}/lessons/${lesson.id}`);
                    await expect(page.getByRole('heading', { name: lesson.title, exact: true })).toBeVisible();
                    await revealRecommendedPractice(page);
                    await expect(page.getByText(quiz.title, { exact: true })).toBeVisible();
                    await expect(page.getByText(expected.difficulty[0].toUpperCase() + expected.difficulty.slice(1), { exact: true })).toBeVisible();
                    await expect(page.getByText(expected.reason, { exact: true })).toBeVisible();
                    await expect(page.getByText('Mastery states reflect the latest submitted quiz evidence for each skill.', { exact: true }).first()).toBeVisible();
                    await expectNoPageOverflow(page);
                    const practice = page.getByRole('link', { name: 'Start practice', exact: true });
                    await expect(practice).toHaveAttribute('href', `${course}/quizzes/${quiz.id}`);
                    const introHistory = observeCompletedResponses(page, [r => r.method() === 'GET'
                        && new URL(r.url()).origin === target.browserApi && new URL(r.url()).pathname === `/api${course}/quizzes/${quiz.id}/attempts`]);
                    try {
                        await practice.click();
                        const [introResponse] = await introHistory.completed;
                        expect(introResponse.status()).toBe(200);
                    } finally { introHistory.dispose(); }
                    await expect(page).toHaveURL(`${target.base}${course}/quizzes/${quiz.id}`);
                    await expect(page.getByRole('heading', { name: quiz.title, exact: true })).toBeVisible();
                    await expect(page.getByRole('button', { name: 'Start quiz', exact: true })).toBeEnabled();
                    // Choosing practice navigates to the real intro; it never starts a timed attempt.
                    const history = await adaptiveRead<{ totalElements: number; content: unknown[] }>(request, `${course}/quizzes/${quiz.id}/attempts?page=0&size=100`, learner.headers);
                    expect(history).toMatchObject({ totalElements: 0, content: [] });
                    await expectNoPageOverflow(page);
                    evidence.push({ learnerId: learner.learnerId, profile: profile.label, recommendation, history });
                }
                await signOut(page, learner.account);
                expect(attemptPosts, 'Practice navigation through sign-out must send no Attempt POST').toEqual([]);
            } finally {
                page.off('request', observeAttempt);
            }
        }
        await attachAdaptiveEvidence(info, 'ct35-a4-practice-oracles', evidence);
    });
});

/** FE19 consumes real owner reads and shared FE14 Course context; a separate transport-failure probe checks retry. */
test('FE19 owner learner insights, shared map and submitted result sheet', { tag: '@catalogue-writer' }, async ({ page, request, catalogue, browser }, info) => {
    test.skip(!target.fixture, 'Requires this run’s disposable backend and synthetic data.');
    test.setTimeout(180_000);
    const url = (path: string) => new URL(`/api${path}`, target.api).href;
    const login = async (account: { email: string; password: string }) => {
        const context = await playwrightRequest.newContext();
        try { const response = await context.post(url('/auth/login'), { data: { email: account.email, password: account.password } }); expect(response.status()).toBe(200); return { Authorization: `Bearer ${(await response.json()).accessToken}` }; }
        finally { await context.dispose(); }
    };
    const owner = await login(target.instructor!), learner = newAccount('FE19');
    learner.displayName = `FE19 ${'LongLearnerName'.repeat(6)}`;
    const lessonTitles = [`First lesson ${'LongLessonTitle'.repeat(6)}`, `Second lesson ${'LongLessonTitle'.repeat(6)}`];
    await registerThroughApi(request, learner); const own = await login(learner);
    // The existing login response is the authoritative identity, not a name/list heuristic.
    const loginContext = await playwrightRequest.newContext();
    const signed = await loginContext.post(url('/auth/login'), { data: { email: learner.email, password: learner.password } });
    expect(signed.status()).toBe(200); const learnerId = (await signed.json()).user.id; await loginContext.dispose();
    const courseTitle = `FE19 ${'LongCourseTitle'.repeat(8)} ${randomUUID()}`;
    const created = await request.post(url('/instructor/courses'), { headers: owner, data: { title: courseTitle, description: 'Disposable Instructor insight journey.', prerequisiteDescription: null } });
    expect(created.status()).toBe(201); const courseId = (await created.json()).id; catalogue.track(courseId, owner);
    const course = `/courses/${courseId}`, editor = `/instructor/courses/${courseId}`, scoped = `/teach/courses/${courseId}/learners`, detail = `${scoped}/${learnerId}`;
    const ch = await request.post(url(`${editor}/chapters`), { headers: owner, data: { title: 'Chapter' } }); expect(ch.status()).toBe(201); const chapterId = (await ch.json()).id;
    const lessons: string[] = [];
    for (const title of lessonTitles) {
        const r = await request.post(url(`${editor}/chapters/${chapterId}/lessons`), { headers: owner, data: { title, contentMarkdown: '# Study' } });
        expect(r.status()).toBe(201); const id = (await r.json()).id; lessons.push(id);
        expect((await request.put(url(`${editor}/lessons/${id}/publication`), { headers: owner, data: { publicationStatus: 'published' } })).status()).toBe(200);
    }
    const sr = await request.post(url(`${course}/skills`), { headers: owner, data: { name: 'FE19 Loops', description: 'Instructor evidence' } }); expect(sr.status()).toBe(201); const skillId = (await sr.json()).id;
    for (const id of lessons) expect((await request.put(url(`${course}/lessons/${id}/skills/${skillId}`), { headers: owner })).status()).toBe(204);
    const questions: string[] = [];
    for (const prompt of [`FE19 selected wrong ${'LongQuestionPrompt'.repeat(12)}`, `FE19 unanswered ${'LongQuestionPrompt'.repeat(12)}`]) {
        const r = await request.post(url(`${course}/questions`), { headers: owner, data: { skillId, prompt, kind: 'single_choice', difficulty: 'easy', options: ['A', 'B'], correctOptions: [true, false] } });
        expect(r.status()).toBe(201); questions.push((await r.json()).id);
    }
    let quizId = '';
    for (const kind of ['diagnostic', 'practice']) {
        const r = await request.post(url(`${course}/quizzes`), { headers: owner, data: { title: `FE19 ${kind}`, kind, timeLimitSeconds: 600, questionIds: questions } });
        expect(r.status()).toBe(201); const id = (await r.json()).id; if (kind === 'practice') quizId = id;
        expect((await request.put(url(`${course}/quizzes/${id}/publication`), { headers: owner, data: { publicationStatus: 'published' } })).status()).toBe(200);
    }
    const settings = await request.get(url(`${course}/adaptive-settings`), { headers: owner }); expect(settings.status()).toBe(200);
    expect((await request.put(url(`${course}/adaptive-settings`), { headers: { ...owner, 'If-Match': settings.headers().etag }, data: { adaptiveEnabled: true,
        policy: { weak: { numerator: 1, denominator: 2 }, mastered: { numerator: 4, denominator: 5 }, minimumQuestionsPerSkill: 1 } } })).status()).toBe(200);
    expect((await request.put(url(`${editor}/publication`), { headers: owner, data: { publicationStatus: 'published' } })).status()).toBe(200);
    await catalogue.recordPopulation();
    expect((await request.put(url(`${course}/membership`), { headers: own })).status()).toBe(200);
    const start = await request.post(url(`${course}/quizzes/${quizId}/attempts`), { headers: own }); expect(start.status()).toBe(201); const attemptId = (await start.json()).attemptId;
    const submit = await request.post(url(`${course}/quizzes/${quizId}/attempts/${attemptId}/submission`), { headers: own, data: { answers: questions.map((questionId, i) => ({ questionId, selectedOptions: i === 0 ? [false, true] : [false, false] })) } });
    expect(submit.status()).toBe(200); const authoritative = await submit.json(); expect(authoritative.scorePercentage).toBe(0);
    const errors: string[] = [], reads: string[] = [], accessibility: unknown[] = [];
    const capture = async (name: string) => {
        // Full-page captures should place the fixed header at the viewport origin.
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: info.outputPath(name), fullPage: true });
    };
    const auditText = async (where: string) => {
        const samples = await page.evaluate(() => {
            const rgb = (v: string) => (v.match(/[\d.]+/g) ?? []).map(Number);
            const lum = (v: number[]) => v.slice(0, 3).map(x => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
            const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT), rows = [];
            for (let text = walker.nextNode(); text; text = walker.nextNode()) {
                const el = text.parentElement, value = text.textContent?.trim();
                if (!el || !value || el.closest('svg,[aria-hidden="true"],.Mui-disabled')) continue;
                const rect = el.getBoundingClientRect(), style = getComputedStyle(el);
                if (!rect.width || !rect.height || style.visibility === 'hidden') continue;
                let bg: number[] = [];
                for (let parent: Element | null = el; parent; parent = parent.parentElement) {
                    const color = rgb(getComputedStyle(parent).backgroundColor);
                    if (color.length === 3 || color[3] >= .99) { bg = color; break; }
                }
                if (!bg.length) continue;
                const fg = rgb(style.color), alpha = fg[3] ?? 1, blended = fg.slice(0, 3).map((v, i) => v * alpha + bg[i] * (1 - alpha));
                const [lo, hi] = [lum(bg), lum(blended)].sort((a, b) => a - b);
                const large = parseFloat(style.fontSize) >= 24 || parseFloat(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700;
                rows.push({ text: value.slice(0, 50), contrast: (hi + .05) / (lo + .05), required: large ? 3 : 4.5 });
            }
            return rows;
        });
        expect(samples.length, where).toBeGreaterThan(0);
        expect(samples.filter(row => row.contrast + .03 < row.required), where).toEqual([]);
        await expect(page.getByRole('main')).toHaveCount(1); await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        accessibility.push({ where, samples });
    };
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (r.method() === 'GET') reads.push(new URL(r.url()).pathname); });
    await signIn(page, target.instructor!, 'teach');
    await page.goto(new URL('/teach/learners', target.base).href);
    await expect(page.getByRole('heading', { name: 'Learners', exact: true })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Course', exact: true })).toBeVisible();
    for (const width of [320, 360, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(page.getByRole('combobox', { name: 'Course', exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        await capture(`fe19-course-selector-${width}.png`);
    }
    await page.getByRole('combobox', { name: 'Course', exact: true }).click();
    await page.getByRole('option', { name: courseTitle, exact: true }).click();
    const globalList = `/teach/learners/${courseId}`, globalDetail = `${globalList}/${learnerId}`;
    await expect(page).toHaveURL(new RegExp(`${globalList}$`));
    await expect(page.getByRole('combobox', { name: 'Course', exact: true })).toHaveText(courseTitle);
    await expect(page.getByRole('navigation', { name: 'Course editor sections', exact: true })).toHaveCount(0);
    const globalLearner = page.getByRole('link', { name: `Open ${learner.displayName}`, exact: true });
    await expect(globalLearner).toHaveAttribute('href', globalDetail);
    await globalLearner.click(); await expect(page).toHaveURL(new RegExp(`${globalDetail}$`));
    await page.reload(); await expect(page.getByRole('heading', { name: learner.displayName, exact: true })).toBeVisible();
    const globalReturn = page.getByRole('main').getByRole('link', { name: 'Learners', exact: true });
    await expect(globalReturn).toHaveAttribute('href', globalList); await globalReturn.click();
    await expect(page).toHaveURL(new RegExp(`${globalList}$`));
    await expect(page.getByRole('combobox', { name: 'Course', exact: true })).toHaveText(courseTitle);
    // Retain the original Teaching-specific journey and its independent Course Editor assertions.
    await page.goto(new URL(scoped, target.base).href);
    await expect(page.getByRole('heading', { name: 'Learners', exact: true })).toBeVisible();
    for (const width of [320, 360, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        await expect(page.getByRole('link', { name: `Open ${learner.displayName}`, exact: true })).toBeVisible();
        const progress = page.getByRole('progressbar', { name: `${learner.displayName} progress`, exact: true });
        expect.soft(await progress.evaluate(node => {
            const parent = node.closest('dd,td')!, bounds = parent.getBoundingClientRect();
            const label = node.parentElement!.querySelector('.cm-tabular')!.getBoundingClientRect();
            return label.left >= bounds.left && label.right <= bounds.right;
        }), `Progress text remains inside its cell at ${width}px`).toBe(true);
        if (width < 600) {
            const masteryCell = page.locator('main dd').filter({ has: page.getByText('Unknown', { exact: true }) });
            await expect(masteryCell.locator('.cm-tabular')).toHaveCount(4);
            await expect(masteryCell.locator('[data-tone]')).toHaveText(['Unknown', 'Learning', 'Mastered', 'Weak']);
            expect(await masteryCell.locator('.cm-tabular, [data-tone]').evaluateAll(nodes => nodes.every(node => {
                const cell = node.closest('dd')!.getBoundingClientRect(), bounds = node.getBoundingClientRect();
                // A tag's box may fit even when its non-wrapping label is ellipsized.
                const contentFits = [node, ...node.querySelectorAll('span, svg')].every(content => {
                    const rect = content.getBoundingClientRect();
                    return rect.left >= bounds.left && rect.right <= bounds.right
                        && rect.top >= bounds.top && rect.bottom <= bounds.bottom
                        && content.scrollWidth <= content.clientWidth;
                });
                return contentFits && bounds.left >= cell.left && bounds.right <= cell.right
                    && bounds.top >= cell.top && bounds.bottom <= cell.bottom;
            })), `Mastery states and counts remain inside their cell at ${width}px`).toBe(true);
        }
        const activeTab = page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Learners', exact: true });
        await expect.poll(() => activeTab.evaluate(node => {
            const target = node.getBoundingClientRect(), track = node.parentElement!.getBoundingClientRect();
            return target.left >= track.left && target.right <= track.right;
        })).toBe(true);
        await capture(`fe19-learners-${width}.png`);
    }
    await expect(page.getByText('History marker (unfiltered)', { exact: true })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Latest score', exact: true })).toHaveCount(0);
    const courseReads = () => reads.filter(p => p === `/api${editor}`).length;
    const before = courseReads();
    const learnerLink = page.getByRole('link', { name: `Open ${learner.displayName}`, exact: true });
    await expect(learnerLink).toHaveAttribute('href', detail);
    if (!info.project.use.isMobile) {
        const opened = page.context().waitForEvent('page'); await learnerLink.click({ modifiers: ['ControlOrMeta'] });
        const tab = await opened;
        try { await expect(tab.getByRole('heading', { name: learner.displayName, exact: true })).toBeVisible(); await expect(tab).toHaveURL(new RegExp(`${detail}$`)); }
        finally { await tab.close(); }
        await expect(page).toHaveURL(new RegExp(`${scoped}$`));
    }
    await page.getByRole('link', { name: `Open ${learner.displayName}`, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${detail}$`)); await expect(page.getByRole('heading', { name: learner.displayName, exact: true })).toBeVisible();
    expect(courseReads()).toBe(before);
    await page.goBack(); await expect(page).toHaveURL(new RegExp(`${scoped}$`));
    await page.goForward(); await expect(page.getByRole('heading', { name: learner.displayName, exact: true })).toBeVisible();
    expect(courseReads()).toBe(before);
    await page.getByRole('button', { name: 'Results', exact: true }).click();
    // Hold a real request so the loading state is observable; release it unchanged.
    let releaseResult!: () => void;
    const resultGate = new Promise<void>(resolve => { releaseResult = resolve; });
    const resultPattern = '**/owned-attempts/*/result';
    await page.route(resultPattern, async route => { await resultGate; await route.continue(); });
    await page.getByRole('button', { name: 'View result for FE19 practice, attempt 1', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Attempt result', exact: true }); await expect(dialog).toBeVisible(); await expect(dialog).toHaveCSS('transform', 'none');
    try {
        await expect(dialog.getByText('Loading attempt result…', { exact: true })).toBeVisible();
        await capture('fe19-sheet-loading.png');
    } finally { releaseResult(); }
    await expect(dialog.getByText('Learner selected: B', { exact: true })).toBeVisible(); await page.unroute(resultPattern); await expect(dialog.getByText('Learner selected: Not answered', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Incorrect', { exact: true })).toHaveCount(2); await expect(page).toHaveURL(new RegExp(`${detail}$`));
    await expect(dialog.getByRole('button', { name: 'Close result', exact: true })).toBeFocused();
    await page.keyboard.press('Tab'); expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Shift+Tab'); expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
    for (const width of [320, 360, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(dialog.getByRole('button', { name: 'Close result', exact: true })).toBeVisible();
        await capture(`fe19-sheet-${width}.png`);
    }
    await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0); await expect(page.getByRole('button', { name: 'View result for FE19 practice, attempt 1', exact: true })).toBeFocused();
    // A controlled transport failure is separate from the real-backend result evidence.
    await page.route('**/owned-attempts/*/result', route => route.abort('failed'));
    await page.getByRole('button', { name: 'View result for FE19 practice, attempt 1', exact: true }).click();
    await expect(dialog.getByText("Couldn't load attempt result", { exact: true })).toBeVisible();
    await expect(dialog).toHaveCSS('transform', 'none');
    await capture('fe19-sheet-network-error.png');
    await page.unroute('**/owned-attempts/*/result');
    await dialog.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Close result', exact: true })).toBeFocused();
    await expect(dialog.getByText('Learner selected: B', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Mastery Map', exact: true }).click(); await expect(page.locator('.react-flow')).toBeVisible();
    const node = page.locator('.react-flow__node button').filter({ hasText: 'FE19 Loops' });
    await node.focus(); await expect(node).toBeFocused(); await page.keyboard.press('Enter'); await expect(node).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('region', { name: 'Selected skill', exact: true })).toContainText(lessonTitles[0]);
    const viewport = page.locator('.react-flow__viewport'), beforeZoom = await viewport.getAttribute('style');
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(viewport).not.toHaveAttribute('style', beforeZoom!);
    await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
    await page.getByRole('button', { name: 'Fit map', exact: true }).click();
    await capture('fe19-graph-selected-1440.png');
    await expect(page.getByText('Mastery states reflect the latest submitted quiz evidence for each skill.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'List', exact: true }).click(); await expect(page.getByText('FE19 Loops', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(lessonTitles.join(', '), { exact: true })).toBeVisible();
    await capture('fe19-mastery-list-1440.png');
    await page.getByRole('button', { name: 'Recommendation history', exact: true }).click();
    const historyRead = await request.get(url(`${editor}/learners/${learnerId}/recommendations`), { headers: owner }); expect(historyRead.status()).toBe(200); const history = await historyRead.json(); expect(history.totalElements).toBeGreaterThan(0);
    await expect(page.getByText(history.content[0].reason, { exact: true })).toBeVisible();
    for (const scheme of ['light', 'dark', 'system']) {
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.evaluate(value => localStorage.setItem('codemastery.theme', value), scheme); await page.reload();
        await expect(page.getByRole('heading', { name: learner.displayName, exact: true })).toBeVisible(); await expect(page.locator('html')).toHaveAttribute('data-color-scheme', scheme === 'system' ? 'dark' : scheme);
        if (scheme === 'system') {
            await page.emulateMedia({ colorScheme: 'light' }); await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'light');
            await page.emulateMedia({ colorScheme: 'dark' }); await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'dark');
        }
        for (const width of [320, 360, 768, 1024, 1280, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            for (const section of ['Progress', 'Results', 'Mastery Map', 'Recommendation history']) {
                await page.getByRole('button', { name: section, exact: true }).click();
                expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${scheme}/${width}/${section}`).toBe(true);
                if (width === 360 || width === 1280) await auditText(`${scheme}/${width}/${section}`);
                if (scheme !== 'system' || width === 360) await capture(`fe19-${scheme}-${width}-${section.replaceAll(' ', '-')}.png`);
            }
            if (width === 360 || width === 1280) {
                await page.getByRole('button', { name: 'Results', exact: true }).click();
                await page.getByRole('button', { name: 'View result for FE19 practice, attempt 1', exact: true }).click();
                await expect(dialog.getByText('Learner selected: B', { exact: true })).toBeVisible();
                await expect(dialog).toHaveCSS('transform', 'none');
                await capture(`fe19-${scheme}-sheet-${width}.png`);
                await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
                await page.getByRole('button', { name: 'Recommendation history', exact: true }).click();
            }
            const back = await page.getByRole('main').getByRole('link', { name: 'Learners', exact: true }).boundingBox(); expect(back!.height).toBeGreaterThanOrEqual(44);
            if (width === 360) await capture(`fe19-${scheme}-360.png`);
        }
    }
    await capture('fe19-recommendations-dark.png');
    // The established browser harness models 200% of a 1280px window as 640 CSS px at 2x pixels.
    const zoomContext = await browser.newContext({ viewport: { width: 640, height: 450 }, deviceScaleFactor: 2 });
    try {
        const zoom = await zoomContext.newPage(); await signIn(zoom, target.instructor!, 'teach'); await zoom.goto(new URL(detail, target.base).href);
        await expect(zoom.getByRole('heading', { name: learner.displayName, exact: true })).toBeVisible();
        for (const section of ['Progress', 'Results', 'Mastery Map', 'Recommendation history']) {
            await zoom.getByRole('button', { name: section, exact: true }).click();
            expect(await zoom.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        }
        expect((await zoom.getByRole('table', { name: 'Recommendation log', exact: true }).getByText(lessonTitles[0], { exact: true }).boundingBox())!.width).toBeGreaterThanOrEqual(160);
        expect((await zoom.getByRole('table', { name: 'Recommendation log', exact: true }).locator('tbody th').first().boundingBox())!.width).toBeGreaterThanOrEqual(160);
        await zoom.evaluate(() => window.scrollTo(0, 0));
        await zoom.screenshot({ path: info.outputPath('fe19-200-percent-equivalent.png'), fullPage: true });
    } finally { await zoomContext.close(); }
    await page.reload(); await expect(page.getByRole('heading', { name: learner.displayName, exact: true })).toBeVisible();
    // Real admission, absent/LEFT membership and empty-state witnesses. CT04 owner
    // results intentionally remain readable after leave; CT33 insights do not.
    const absent = randomUUID();
    expect((await request.get(url(`${editor}/learners/${absent}`), { headers: owner })).status()).toBe(404);
    expect((await request.get(url(`${editor}/learners/${learnerId}`), { headers: own })).status()).toBe(403);
    await page.goto(new URL(`${scoped}/${absent}`, target.base).href);
    await expect(page.getByRole('heading', { name: 'Learner not available', exact: true })).toBeVisible();
    await capture('fe19-absent-learner.png');
    expect((await request.delete(url(`${course}/membership`), { headers: own })).status()).toBe(200);
    for (const suffix of ['', '/mastery-map', '/recommendations', '/attempts']) {
        expect((await request.get(url(`${editor}/learners/${learnerId}${suffix}`), { headers: owner })).status()).toBe(404);
    }
    await page.goto(new URL(detail, target.base).href);
    await expect(page.getByRole('heading', { name: 'Learner not available', exact: true })).toBeVisible();
    await page.goto(new URL(scoped, target.base).href);
    await expect(page.getByRole('heading', { name: 'No enrolled learners yet', exact: true })).toBeVisible();
    await capture('fe19-empty-learners.png');
    const restricted = await browser.newContext();
    try {
        const denied = await restricted.newPage(); await signIn(denied, learner);
        await denied.goto(new URL(detail, target.base).href);
        await expect(denied.getByRole('heading', { name: "You don't have access to this page", exact: true })).toBeVisible();
        await denied.screenshot({ path: info.outputPath('fe19-learner-role-denied.png'), fullPage: true });
    } finally { await restricted.close(); }
    expect(errors).toEqual([]);
    const resultRead = await request.get(url(`${course}/quizzes/${quizId}/owned-attempts/${attemptId}/result`), { headers: owner }); expect(resultRead.status()).toBe(200);
    expect(await resultRead.json()).toEqual(authoritative); expect(JSON.stringify(authoritative)).not.toMatch(/correctOptions|answerKey/);
    await info.attach('fe19-text-contrast-and-semantics', { body: JSON.stringify(accessibility), contentType: 'application/json' });
    await info.attach('fe19-real-owner-evidence', { body: JSON.stringify({ courseId, learnerId, authoritative, history, reads }), contentType: 'application/json' });
});

/** PR #340: producer-backed destinations and course-specific navigation, using only owned disposable resources. */
test('PR340 course Learners context and authoritative notification destinations', { tag: '@catalogue-writer' }, async ({ page, request, catalogue, browser }, info) => {
    test.skip(!target.fixture, 'Requires this run’s lifecycle-owned disposable stack.');
    test.setTimeout(210_000);
    const api = (path: string) => new URL(`/api${path}`, target.api).href;
    const session = async (account: { email: string; password: string }) => {
        const context = await playwrightRequest.newContext();
        try {
            const response = await context.post(api('/auth/login'), { data: { email: account.email, password: account.password } });
            expect(response.status()).toBe(200); const body = await response.json();
            return { headers: { Authorization: `Bearer ${body.accessToken}` }, id: body.user.id as string };
        } finally { await context.dispose(); }
    };
    const teacher = await session(target.instructor!), accounts = [newAccount('PR340-A'), newAccount('PR340-B')];
    for (const account of accounts) await registerThroughApi(request, account);
    const learners = await Promise.all(accounts.map(session));
    const courses: { id: string; title: string; lessons: string[] }[] = [];
    const read = async (path: string, headers: typeof teacher.headers) => {
        const response = await request.get(api(path), { headers }); expect(response.status()).toBe(200); return response.json();
    };
    const create = async (path: string, data: unknown, headers = teacher.headers) => {
        const response = await request.post(api(path), { headers, data }); expect(response.status()).toBe(201); return response.json();
    };
    const publication = async (path: string, published: boolean) => {
        expect((await request.put(api(path), { headers: teacher.headers, data: { publicationStatus: published ? 'published' : 'hidden' } })).status()).toBe(200);
    };
    for (let index = 0; index < 2; index++) {
        const course = await create('/instructor/courses', { title: `PR340-${index} ${randomUUID()}`, description: 'Disposable scoped navigation.', prerequisiteDescription: null });
        catalogue.track(course.id, teacher.headers);
        const owner = `/instructor/courses/${course.id}`;
        const chapter = await create(`${owner}/chapters`, { title: 'Chapter' });
        const lessons: string[] = [];
        for (let n = 0; n < 2; n++) lessons.push((await create(`${owner}/chapters/${chapter.id}/lessons`, { title: 'Identical lesson title', contentMarkdown: '# Resource identified by UUID' })).id);
        await publication(`${owner}/publication`, true);
        expect((await request.put(api(`/courses/${course.id}/membership`), { headers: learners[index].headers })).status()).toBe(200);
        for (const lessonId of lessons) await publication(`${owner}/lessons/${lessonId}/publication`, true);
        courses.push({ id: course.id, title: course.title, lessons });
    }
    // Five real earlier-title rows force the target beyond the first Teaching page.
    // Both projects share the Instructor, so prior-project task notices also remain valid.
    for (let index = 0; index < 5; index++) {
        const earlier = await create('/instructor/courses', { title: `A-PR344 grading ${index} ${randomUUID()}`, description: 'Disposable preceding teaching context.', prerequisiteDescription: null });
        catalogue.track(earlier.id, teacher.headers);
        await publication(`/instructor/courses/${earlier.id}/publication`, true);
        expect((await request.put(api(`/courses/${earlier.id}/membership`), { headers: learners[0].headers })).status()).toBe(200);
        const task = await create(`/courses/${earlier.id}/assignments`, { title: `Earlier task ${index}`, instructions: 'Submit the PDF.', deadlineAt: new Date(Date.now() + 86400000).toISOString(), lessonId: null });
        await publication(`/courses/${earlier.id}/owned-assignments/${task.id}/publication`, true);
        expect((await request.put(api(`/courses/${earlier.id}/assignments/${task.id}/submission`), { headers: learners[0].headers,
            multipart: { file: { name: 'earlier.pdf', mimeType: 'application/pdf', buffer: completionPdf() } } })).status()).toBe(201);
    }
    await catalogue.recordPopulation();
    const [course] = courses, own = learners[0].headers, base = `/courses/${course.id}`;
    const skill = await create(`${base}/skills`, { name: 'Notification skill', description: null });
    const question = await create(`${base}/questions`, { skillId: skill.id, prompt: 'Specific quiz', kind: 'single_choice', difficulty: 'easy', options: ['A', 'B'], correctOptions: [true, false] });
    const quiz = await create(`${base}/quizzes`, { title: 'Identical quiz title', kind: 'test', timeLimitSeconds: 600, questionIds: [question.id] });
    await publication(`${base}/quizzes/${quiz.id}/publication`, true);
    const activityBefore = await read('/me/notifications/activity?size=100&page=0', own);
    expect(activityBefore.content).toContainEqual(expect.objectContaining({ type: 'CONTENT', destination: { kind: 'QUIZ', courseId: course.id, resourceId: quiz.id } }));
    const assignment = await create(`${base}/assignments`, { title: 'Activity assignment', instructions: 'Submit the PDF.', deadlineAt: new Date(Date.now() + 86400000).toISOString(), lessonId: course.lessons[0] });
    await publication(`${base}/owned-assignments/${assignment.id}/publication`, true);
    const publishedActivity = await read('/me/notifications/activity?size=100&page=0', own);
    expect(publishedActivity.content).toContainEqual(expect.objectContaining({ type: 'CONTENT', destination: { kind: 'ASSIGNMENT', courseId: course.id, resourceId: assignment.id } }));
    await publication(`${base}/owned-assignments/${assignment.id}/publication`, true);
    expect((await read('/me/notifications/activity?size=100&page=0', own)).totalElements).toBe(publishedActivity.totalElements);
    expect((await request.put(api(`${base}/assignments/${assignment.id}/submission`), { headers: own, multipart: { file: { name: 'activity.pdf', mimeType: 'application/pdf', buffer: completionPdf() } } })).status()).toBe(201);
    const pending = await read('/me/teaching/grading?size=100&page=0', teacher.headers);
    expect(pending.content).toContainEqual({ courseId: course.id, courseTitle: course.title, count: 1 });
    expect(pending.content.findIndex((row: { courseId: string }) => row.courseId === course.id)).toBeGreaterThanOrEqual(5);
    expect((await read('/me/notifications/activity?size=100&page=0', teacher.headers)).content).toContainEqual(expect.objectContaining({ type: 'GRADING', destination: { kind: 'GRADING', courseId: course.id, resourceId: assignment.id } }));
    for (const path of ['/me/teaching/grading', '/me/teaching/questions', '/me/teaching/readiness']) {
        expect((await request.get(api(path), { headers: own })).status()).toBe(403);
        expect((await request.get(api(path + '?page=-1'), { headers: teacher.headers })).status()).toBe(400);
    }
    const outstanding = await create(`${base}/assignments`, { title: 'Existing upcoming deadline', instructions: 'Not submitted yet.', deadlineAt: new Date(Date.now()+86400000).toISOString(), lessonId: course.lessons[0] });
    await publication(`${base}/owned-assignments/${outstanding.id}/publication`, true);
    const attempt = await create(`${base}/quizzes/${quiz.id}/attempts`, undefined, own);
    const submitted = await request.post(api(`${base}/quizzes/${quiz.id}/attempts/${attempt.attemptId}/submission`), { headers: own, data: { answers: [{ questionId: question.id, selectedOptions: [true, false] }] } });
    expect(submitted.status()).toBe(200);
    const discussionPath = `/lessons/${course.lessons[0]}/discussion`;
    const asked = await create(discussionPath, { content: 'Learner question', parentPostId: null }, own);
    expect((await read('/me/teaching/questions?size=100&page=0', teacher.headers)).content).toContainEqual({ courseId: course.id, courseTitle: course.title, count: 1 });
    await create(discussionPath, { content: 'Instructor reply', parentPostId: asked.id });
    expect((await read('/me/teaching/questions?size=100&page=0', teacher.headers)).content.some((row: { courseId: string }) => row.courseId === course.id)).toBe(false);
    const teacherQuestion = await create(discussionPath, { content: 'Instructor question', parentPostId: null });
    await create(discussionPath, { content: 'Learner reply', parentPostId: teacherQuestion.id }, own);
    const notifications = async (headers = own) => (await read('/me/notifications?size=100&page=0&unreadOnly=false', headers)).content as { id: string; message: string; read: boolean; destination?: { kind: string; courseId: string; resourceId: string | null; quizId?: string } }[];
    const rows = await notifications();
    const contentRows = rows.filter(n => n.destination?.kind === 'LESSON');
    expect(contentRows).toHaveLength(2); expect(new Set(contentRows.map(n => n.message)).size).toBe(1);
    expect(new Set(contentRows.map(n => n.destination!.resourceId))).toEqual(new Set(course.lessons));
    const result = rows.find(n => n.destination?.kind === 'QUIZ_RESULT')!;
    expect(result.destination).toEqual({ kind: 'QUIZ_RESULT', courseId: course.id, resourceId: attempt.attemptId, quizId: quiz.id });
    const reply = rows.find(n => n.destination?.kind === 'DISCUSSION')!;
    expect(reply.destination).toEqual({ kind: 'DISCUSSION', courseId: course.id, resourceId: course.lessons[0] });
    expect((await notifications(learners[1].headers)).some(n => n.destination?.courseId === course.id)).toBe(false);
    expect((await request.put(api(`/me/notifications/${result.id}/read`), { headers: learners[1].headers })).status()).toBe(404);
    expect([403, 404]).toContain((await request.get(api(`${base}/quizzes/${quiz.id}/attempts/${attempt.attemptId}/result`), { headers: learners[1].headers })).status());
    // Actual course tab and shared frame, both owned populations, direct entry, reload, detail and Back.
    await signIn(page, target.instructor!, 'teach');
    for (let index = 0; index < courses.length; index++) {
        const current = courses[index], scoped = `/teach/courses/${current.id}/learners`;
        await page.goto(`/teach/courses/${current.id}`);
        await page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Learners', exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`${scoped}$`));
        await expect(page.getByRole('heading', { name: current.title, exact: true })).toBeVisible();
        await expect(page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Learners', exact: true })).toHaveAttribute('aria-current', 'page');
        await expect(page.getByRole('link', { name: `Open ${accounts[index].displayName}`, exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: `Open ${accounts[1 - index].displayName}`, exact: true })).toHaveCount(0);
        await page.reload(); await expect(page.getByRole('heading', { name: current.title, exact: true })).toBeVisible();
        await page.getByRole('link', { name: `Open ${accounts[index].displayName}`, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`${scoped}/${learners[index].id}$`));
        await expect(page.getByRole('heading', { name: accounts[index].displayName, exact: true })).toBeVisible();
        const entries = await page.evaluate(() => history.length);
        // DESIGN r16 D16-1: the Learners back link returns to the list it came from by a history step, adding no entry.
        await page.locator('main').getByRole('link', { name: 'Learners', exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`${scoped}$`));
        await expect(page.getByRole('link', { name: `Open ${accounts[index].displayName}`, exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: `Open ${accounts[1 - index].displayName}`, exact: true })).toHaveCount(0);
        expect(await page.evaluate(() => history.length)).toBe(entries);
        // Native Forward reopens the same learner, and Back passes the list to the Course editor it was opened from.
        await page.goForward(); await expect(page).toHaveURL(new RegExp(`${scoped}/${learners[index].id}$`));
        await expect(page.getByRole('heading', { name: accounts[index].displayName, exact: true })).toBeVisible();
        await page.goBack(); await expect(page).toHaveURL(new RegExp(`${scoped}$`));
        await page.goBack(); await expect(page).toHaveURL(new RegExp(`/teach/courses/${current.id}$`));
        await expect(page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Learners', exact: true })).not.toHaveAttribute('aria-current');
    }
    await page.goto('/teach');
    await revealGuidanceDestination(page, 'Ungraded submissions', `/teach/grading?courseId=${course.id}`);
    await expect(page.getByRole('region', { name: 'Ungraded submissions', exact: true }).locator('[data-card]').filter({ hasText: course.title }).getByText('1 waiting', { exact: true })).toBeVisible();
    await revealGuidanceDestination(page, 'Task updates', `/teach/grading?courseId=${course.id}&assignmentId=${assignment.id}`);
    await expect(page.getByRole('region', { name: 'Task updates', exact: true }).locator(`a[href="/teach/grading?courseId=${course.id}&assignmentId=${assignment.id}"]`)).toHaveAttribute('href', `/teach/grading?courseId=${course.id}&assignmentId=${assignment.id}`);
    await page.getByRole('region', { name: 'Task updates', exact: true }).locator(`a[href="/teach/grading?courseId=${course.id}&assignmentId=${assignment.id}"]`).click();
    await expect(page.getByRole('combobox', { name: 'Course', exact: true })).toHaveText(course.title);
    await expect(page.getByText('activity.pdf', { exact: true })).toBeVisible();
    await page.goto('/teach/learners'); await expect(page.getByRole('combobox', { name: 'Course', exact: true })).toBeVisible();
    const teacherReply = (await notifications(teacher.headers)).find(n => n.destination?.kind === 'DISCUSSION' && n.destination.courseId === course.id)!;
    expect(teacherReply).toBeTruthy();
    await page.goto('/notifications');
    await page.locator(`main a[href="/teach/courses/${course.id}/qa?lessonId=${course.lessons[0]}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/teach/courses/${course.id}/qa\\?lessonId=${course.lessons[0]}$`));
    await expect(page.getByRole('combobox', { name: 'Lesson', exact: true })).toHaveText('Identical lesson title');
    await signOut(page, target.instructor!);
    await signIn(page, accounts[0]);
    const beforeSingleRead = (await read('/me/notifications/unread-count', own)).unreadCount;
    await page.goto('/notifications');
    const resultRow = page.locator('li').filter({ has: page.getByRole('link', { name: `View result: ${result.message}`, exact: true }) });
    await resultRow.getByRole('button', { name: 'Mark as read', exact: true }).click();
    await expect(resultRow.getByRole('button', { name: 'Mark as read', exact: true })).toHaveCount(0);
    expect((await notifications()).find(n => n.id === result.id)?.read).toBe(true);
    expect((await read('/me/notifications/unread-count', own)).unreadCount).toBe(beforeSingleRead - 1);
    expect((await request.put(api('/me/notifications/read-all'), { headers: own })).status()).toBe(200);
    const countBefore = (await read('/me/notifications/unread-count', own)).unreadCount;
    expect(countBefore).toBe(0);
    for (const group of ['deadlines','results','replies']) {
        const data = await read(`/me/up-next/${group}?page=0&size=3&courseId=${course.id}`, own);
        expect(data.totalElements).toBeGreaterThan(0);
        expect(data.content.every((row: {courseId:string}) => row.courseId===course.id)).toBe(true);
        expect((await request.get(api(`/me/up-next/${group}`), { headers: teacher.headers })).status()).toBe(403);
        expect((await request.get(api(`/me/up-next/${group}?page=-1`), { headers: own })).status()).toBe(400);
    }
    await page.goto('/home');
    await expect(page.getByRole('region', { name: 'Results', exact: true }).getByRole('link', { name: 'View result', exact: true })).toHaveAttribute('href', `${base}/attempts/${attempt.attemptId}?quizId=${quiz.id}`);
    await expect(page.getByRole('region', { name: 'Deadlines', exact: true }).getByText(outstanding.title, { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Replies', exact: true }).getByText('Instructor reply', { exact: true })).toBeVisible();
    await page.goto(`${base}/lessons/${course.lessons[0]}`);
    await expect(page.getByRole('region', { name: 'Results', exact: true }).getByRole('link', { name: 'View result', exact: true })).toBeVisible();
    expect((await request.get(api('/me/notifications/activity?size=100&page=0&courseId=' + courses[1].id), { headers: own })).status()).toBe(400);
    for (const preference of ['light', 'dark']) {
        await page.evaluate(value => localStorage.setItem('codemastery.theme', value), preference);
        await page.goto('/notifications');
        const link = page.getByRole('link', { name: `View result: ${result.message}`, exact: true });
        await expect(link).toHaveAttribute('href', `${base}/attempts/${attempt.attemptId}?quizId=${quiz.id}`);
        await link.focus(); await expect(link).toBeFocused();
        await info.attach(`pr340-notifications-${preference}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
        await link.press('Enter');
        await expect(page).toHaveURL(new RegExp(`${base}/attempts/${attempt.attemptId}\\?quizId=${quiz.id}$`));
        await expect(page.getByRole('heading', { name: 'Quiz result', exact: true })).toBeVisible();
        await page.reload(); await expect(page.getByRole('heading', { name: 'Quiz result', exact: true })).toBeVisible();
        expect((await read('/me/notifications/unread-count', own)).unreadCount).toBe(countBefore);
    }
    await page.goto('/notifications');
    const [nativeTab] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('link', { name: `View result: ${result.message}`, exact: true }).click({ modifiers: ['ControlOrMeta'] })]);
    try { await expect(nativeTab).toHaveURL(new RegExp(`${base}/attempts/${attempt.attemptId}\\?quizId=${quiz.id}$`)); await expect(nativeTab.getByRole('heading', { name: 'Quiz result', exact: true })).toBeVisible(); }
    finally { await nativeTab.close(); }
    await page.getByRole('link', { name: `Open discussion: ${reply.message}`, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${base}/lessons/${course.lessons[0]}#discussion$`));
    await expect(page.locator('#discussion').getByText('Instructor reply', { exact: true })).toBeVisible();
    await expect(page.locator('#discussion')).toBeFocused();
    await publication(`/instructor/courses/${course.id}/publication`, false);
    await page.goto(`${base}/lessons/${course.lessons[0]}`);
    await expect(page.getByRole('heading', { name: /not available|unavailable|couldn't|can't/i }).first()).toBeVisible();
    await expect(page.getByText('Resource identified by UUID', { exact: true })).toHaveCount(0);
    await publication(`/instructor/courses/${course.id}/publication`, true);
    expect((await request.delete(api(`${base}/membership`), { headers: own })).status()).toBe(200);
    await page.goto(`${base}/attempts/${attempt.attemptId}?quizId=${quiz.id}`);
    await expect(page.getByRole('heading', { name: /not available|unavailable|couldn't|can't|join|access denied/i }).first()).toBeVisible();
    await expectNoPageOverflow(page);
});

function completionPdf() {
    const payload = Buffer.from(`BT /F1 12 Tf 72 720 Td (CodeMastery L-N3 activity) Tj ET\n% synthetic completion fixture\n`, 'latin1');
    const parts: Buffer[] = [Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
    const offsets: number[] = [];
    const add = (body: Buffer | string) => {
        offsets.push(parts.reduce((size, part) => size + part.length, 0));
        parts.push(typeof body === 'string' ? Buffer.from(body, 'latin1') : body);
    };
    add('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    add('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    add('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n');
    add(Buffer.concat([Buffer.from(`4 0 obj\n<< /Length ${payload.length} >>\nstream\n`, 'latin1'), payload, Buffer.from('\nendstream\nendobj\n', 'latin1')]));
    add('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
    const xref = parts.reduce((size, part) => size + part.length, 0);
    parts.push(Buffer.from(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`
        + `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'latin1'));
    return Buffer.concat(parts);
}
