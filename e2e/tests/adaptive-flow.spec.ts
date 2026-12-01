import type { Locator } from '@playwright/test';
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
    await page.goto(new URL(`${course}/learn`,target.base).href);
    await expect(page.getByRole('heading',{name:'Take a short placement diagnostic',exact:true})).toBeVisible();
    await page.getByRole('link', { name: 'Mastery Map', exact: true }).click();
    await page.getByRole('link', { name: 'Start diagnostic', exact: true }).click();
    await expect(page.getByRole('button',{name:'Start diagnostic',exact:true})).toBeVisible();
    await page.screenshot({path:info.outputPath('fe09-s9-eligible.png'),fullPage:true});
    await page.getByRole('button', { name: 'Start diagnostic', exact: true }).click();
    await page.waitForURL('**/attempt?attemptId=*');
    const attemptUrl = page.url();
    await page.goBack();
    await expect(page.getByRole('link', {name:'Resume diagnostic',exact:true})).toBeVisible();
    await page.screenshot({path:info.outputPath('fe09-s9-resume.png'),fullPage:true});
    await page.getByRole('link', { name: 'Resume diagnostic', exact: true }).click();
    await expect(page).toHaveURL(attemptUrl);
    expect(mutations.filter(m => m.endsWith(`/quizzes/${diagnostic.id}/attempts`))).toHaveLength(1);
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
                                // The shell clips overflow: page scrollWidth alone misses text
                                // painted beneath the aside. Inspect actual text line rectangles.
                                const spills=await race.locator('article').evaluate(article=>{
                                    const bounds=article.getBoundingClientRect(),walker=document.createTreeWalker(article,NodeFilter.SHOW_TEXT),spills:string[]=[];
                                    let node:Node|null;while((node=walker.nextNode())){if(!node.textContent?.trim())continue;const range=document.createRange();range.selectNodeContents(node);
                                        for(const rect of range.getClientRects())if(rect.width&& (rect.left<bounds.left-1||rect.right>bounds.right+1)){spills.push(node.textContent.slice(0,60));break;}}
                                    return spills;
                                });expect(spills).toEqual([]);
                            }
                            await race.screenshot({path:info.outputPath(`fixture-long-${screen}-${theme}-${width}.png`),fullPage:true});
                        }
                    }
                }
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
