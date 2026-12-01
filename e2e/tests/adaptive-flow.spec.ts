import type { Frame, Locator, Response } from '@playwright/test';
import { request as playwrightRequest } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { test, expect, target, registerThroughApi, newAccount, signIn } from '../fixtures/auth-fixture';

test.use({ actionTimeout: 15_000, navigationTimeout: 20_000 });

/** Keep the 44px CSS contract and tolerate only sub-centipixel engine rounding.
 * Poll the live locator because responsive replacement can detach an earlier node. */
async function expectLearningTarget(link:Locator, checkWidth=false) {
    await expect.poll(()=>link.evaluate(el=>parseFloat(getComputedStyle(el).minHeight)),{message:'Learning target CSS minimum is at least 44px'}).toBeGreaterThanOrEqual(44);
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
    const createdCourse = await request.post(url('/instructor/courses'), { headers: teacher, data: { title: `FE12 ${randomUUID()}`, description: 'Disposable adaptive journey.', prerequisiteDescription: null } });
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
    await signIn(page, learner);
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
    await courseSkip.click();await expect(page).toHaveURL(new RegExp(`/lessons/${initialProgress.nextLessonId}$`));
    // Verify the Skip destination has consumed its canonical advice before replacing
    // its document. A URL alone can precede the Lesson's passive read effects.
    await expect(page.getByRole('heading', { name: 'What a Program Is', exact: true })).toBeVisible();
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
    await page.getByRole('link', { name: 'If Statements', exact: true }).click();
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
        await expect(page.getByText(weakGuidance.currentRecommendation.reason,{exact:true}).first()).toBeVisible();
        const start=page.getByRole('link',{name:'Start practice',exact:true});await expect(start).toHaveAttribute('href',`${course}/quizzes/${chosen.quizId}`);
        await expect(page.getByText(chosen.reason,{exact:true})).toBeVisible();
        await expect(page.getByText('Mastery states reflect the latest submitted quiz evidence for each skill.',{exact:true}).first()).toBeVisible();
        await expect(page.locator('main#main-content')).toHaveCount(1);await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
        await expectLearningTarget(start,true);await expectLearningTarget(page.locator('main header a').first());
        const ratio=await page.getByText(chosen.reason,{exact:true}).evaluate(el=>{
            const luminance=(color:string)=>{const rgb=color.match(/[\d.]+/g)!.slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
            let ground:Element|null=el;while(ground&&['transparent','rgba(0, 0, 0, 0)'].includes(getComputedStyle(ground).backgroundColor))ground=ground.parentElement;
            const a=luminance(getComputedStyle(el).color),b=luminance(getComputedStyle(ground!).backgroundColor);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        });expect(ratio).toBeGreaterThanOrEqual(4.5);guidanceContrast.push({scheme:await page.locator('html').getAttribute('data-color-scheme')??'',ratio});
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

    await page.getByRole('button', { name: 'Assessments', exact: true }).click();
    await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
    // Table row from 600 px, card list item below it (as in the FE10 journey).
    const practiceRow = page.getByRole('row').filter({ hasText: practice.title }).or(page.getByRole('listitem').filter({ hasText: practice.title }));
    await practiceRow.getByRole('link', { name: 'Open', exact: true }).click();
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
            await signIn(race,concurrent);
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
                    await expect(race.getByText(fresh.recommendation.reason,{exact:true})).toBeVisible();
                    expect(reads.filter(p=>p.endsWith('/progress')).length).toBe(canonicalReads);
                }
                const guidanceUrl=`**/api${course}/adaptive-guidance`;
                await race.route(guidanceUrl,route=>route.fulfill({status:503,json:{}}));
                await race.reload();await expect(race.getByText('Learn',{exact:true})).toBeVisible();
                await expect(race.getByRole('button',{name:'Try again',exact:true})).toBeVisible();
                await race.unroute(guidanceUrl);await race.getByRole('button',{name:'Try again',exact:true}).click();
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
                    await expect(race.getByRole('link',{name:'Start practice',exact:true})).toBeVisible();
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
    await page.getByRole('link',{name:'View course details',exact:true}).click();await page.getByRole('button',{name:'Re-enroll',exact:true}).click();await page.getByRole('link',{name:'Open course',exact:true}).click();
    for(const width of [360,1280,360]){await page.setViewportSize({width,height:900});await expectLearningTarget(page.getByRole('link',{name:'Resume',exact:true}),true);await expectLearningTarget(page.locator('main header a').first());}
    await page.goto(new URL(`${learn}/lessons/${lesson.id}`,target.base).href);await expect(content).toBeVisible();await expect(retry).toBeVisible();const restored=writes.length;
    expect((await request.put(url(`${base}/publication`),{headers:teacher,data:{publicationStatus:'hidden'}})).status()).toBe(200);
    const refused404=page.waitForResponse(r=>canonicalPaths.includes(new URL(r.url()).pathname)&&r.status()===404);await retry.click();await refused404;
    await expect(page.getByRole('heading',{name:'Lesson not available',exact:true})).toBeVisible();await expect(content).toHaveCount(0);expect(writes.length).toBe(restored);
    expect(writes.filter(w=>w.endsWith('/completion'))).toEqual([]);
    await info.attach('closure-admission',{body:JSON.stringify({realCanonicalStatuses:[403,404],controlledFixtures:['contradictory advice','503'],writes}),contentType:'application/json'});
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
    await expect(page).toHaveURL(new RegExp(`${scoped}$`));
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
        const activeTab = page.getByRole('button', { name: 'Learners', exact: true });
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
