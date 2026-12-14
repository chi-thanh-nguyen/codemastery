import { request as playwrightRequest } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { test, expect, target, fixture, registerThroughApi, newAccount, signIn } from '../fixtures/auth-fixture';

/** Pinned Playwright Test fixtures own browser, device, context and cancellation (CT34). */
test('FE10 production lifecycle, full-set saves, results, expiry and themes', async ({ page, request, browserName }, info) => {
    test.skip(!target.fixture, 'Requires this run’s disposable backend and synthetic data.');
    test.setTimeout(180000);
    expect(process.env.E2E_QUIZ_AUTO_SUBMIT_ENABLED ?? 'true', 'FE10 requires the disposable scheduler; do not disable expiry coverage').toBe('true');
    const pageErrors: string[] = []; page.on('pageerror', error => pageErrors.push(error.message));
    const url = (p: string) => new URL(`/api${p}`, target.api).href;
    const login = async (account: { email: string; password: string }) => {
        const context = await playwrightRequest.newContext();
        try { const response = await context.post(url('/auth/login'), { data: { email: account.email, password: account.password } }); expect(response.status()).toBe(200); return { Authorization: `Bearer ${(await response.json()).accessToken}` }; } finally { await context.dispose(); }
    };
    const teacher = await login(target.instructor!), learner = newAccount('FE10');
    await registerThroughApi(request, learner); const own = await login(learner), course = `/courses/${fixture.primary}`;
    expect((await request.put(url(`${course}/membership`), { headers: own })).status()).toBe(200);
    const skills = await request.post(url(`${course}/skills`), { headers: teacher, data: { name: `FE10 ${randomUUID()}`, description: null } });
    expect(skills.status()).toBe(201); const skill = (await skills.json()).id;
    const ids: string[] = [];
    for (const [kind, options, correctOptions] of [
        ['single_choice', ['A', 'B'], [true, false]], ['multiple_choice', ['A', 'B', 'C'], [true, true, false]], ['true_false', ['True', 'False'], [true, false]],
    ] as const) {
        const response = await request.post(url(`${course}/questions`), { headers: teacher, data: { skillId: skill, prompt: `FE10 ${kind}\n  Preserve indentation`, kind, difficulty: 'easy', options, correctOptions } });
        expect(response.status()).toBe(201); ids.push((await response.json()).id);
    }
    const created = await request.post(url(`${course}/quizzes`), { headers: teacher, data: { title: `FE10 ${randomUUID()}`, kind: 'practice', timeLimitSeconds: 300, questionIds: ids } });
    expect(created.status()).toBe(201); const quiz = await created.json();
    expect((await request.put(url(`${course}/quizzes/${quiz.id}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200);
    const shortCreated = await request.post(url(`${course}/quizzes`), { headers: teacher, data: { title: `FE10 expiry ${randomUUID()}`, kind: 'practice', timeLimitSeconds: 8, questionIds: [ids[0]] } });
    expect(shortCreated.status()).toBe(201); const shortQuiz = await shortCreated.json();
    expect((await request.put(url(`${course}/quizzes/${shortQuiz.id}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200);
    // real-lifecycle (real backend except the explicitly intercepted cases).
    {
            const fail = (message: string) => { throw new Error(message); };
            const mutations: {method: string; path: string; body: string | null}[] = [], failures: string[] = [];
            page.on('pageerror', e => failures.push(e.message));
            page.on('request', r => { if (/\/attempts(?:\/|$)/.test(new URL(r.url()).pathname) && ['PUT','POST'].includes(r.method())) mutations.push({method:r.method(),path:new URL(r.url()).pathname,body:r.postData()}); });
            await signIn(page, learner);
            await page.goto(new URL(`${course}/assessments`, target.base).href);
            await page.getByRole('button',{name:'Quizzes',exact:true}).click();
            const row=page.getByRole('row').filter({hasText:quiz.title}).or(page.getByRole('listitem').filter({hasText:quiz.title}));
            await row.getByRole('link',{name:'Open',exact:true}).click();
            await page.getByRole('button',{name:'Start quiz',exact:true}).click();
            await page.waitForURL('**/attempt?attemptId=*');
            const saved = page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname.endsWith('/answers'));
            await page.getByRole('radio',{name:'A',exact:true}).check();
            expect((await saved).status()).toBe(200);
            await page.getByText('All answers saved',{exact:true}).first().waitFor();
            await page.getByRole('button',{name:'Next',exact:true}).click();
            await page.getByRole('checkbox',{name:'A',exact:true}).check();
            await page.getByRole('checkbox',{name:'B',exact:true}).check();
            await page.getByRole('button',{name:'Next',exact:true}).click();
            await page.getByRole('radio',{name:'True',exact:true}).check();
            await page.getByRole('radio',{name:'True',exact:true}).focus();await page.keyboard.press('ArrowDown');
            if(!await page.getByRole('radio',{name:'False',exact:true}).isChecked())fail('Native radio keyboard navigation failed');
            await page.keyboard.press('ArrowUp');
            if(!await page.getByRole('radio',{name:'True',exact:true}).isChecked())fail('Native radio keyboard restoration failed');
            await page.getByText('All answers saved',{exact:true}).first().waitFor();
            const startCount=mutations.filter(m=>m.method==='POST'&&!m.path.endsWith('/submission')).length;
            await page.getByRole('button',{name:/Theme/}).click();
            await page.getByRole('menuitemradio',{name:'Light',exact:true}).click();await page.keyboard.press('Escape');
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
            await page.screenshot({path:info.outputPath('attempt.png'),fullPage:true});
            const beforeTheme=mutations.length;
            await page.getByRole('button',{name:/Theme/}).click();
            await page.getByRole('menuitemradio',{name:/^Dark/}).click();
            await page.screenshot({path:info.outputPath('attempt-dark.png'),fullPage:true});
            await page.keyboard.press('Escape');
            if(!await page.getByRole('button',{name:/Theme/}).evaluate(e=>e===document.activeElement)) fail('Theme Escape did not restore focus');
            await page.getByRole('button',{name:/Theme/}).click();
            await page.getByRole('menuitemradio',{name:/^System/}).click();
            await page.emulateMedia({colorScheme:'dark'});
            await page.waitForFunction(()=>document.documentElement.dataset.colorScheme==='dark');
            await page.keyboard.press('Escape');
            await page.screenshot({path:info.outputPath('attempt-system-dark.png'),fullPage:true});
            await page.emulateMedia({colorScheme:'light'});
            if(mutations.length!==beforeTheme) fail('Theme caused mutation');
            await page.reload();await page.getByRole('radio',{name:'A',exact:true}).waitFor();
            if(mutations.filter(m=>m.method==='POST'&&!m.path.endsWith('/submission')).length!==startCount) fail('Reload started another attempt');
            const beforeSubmit=mutations.length;
            await page.getByRole('button',{name:'Submit quiz',exact:true}).first().click();
            const dialog=page.getByRole('dialog',{name:'Submit quiz?'});
            await dialog.getByRole('button',{name:'Keep answering',exact:true}).focus();await page.keyboard.press('Escape');
            await dialog.waitFor({state:'hidden'});await page.waitForFunction(()=>document.activeElement?.textContent==='Submit quiz');
            await page.getByRole('button',{name:'Submit quiz',exact:true}).first().click();
            await dialog.getByRole('button',{name:'Submit quiz',exact:true}).click();
            await page.waitForURL('**/attempts/*?quizId=*');
            await page.getByRole('heading',{name:'Question review',exact:true}).waitFor();
            await page.getByText('Adaptive guidance is off for this course. Follow the lessons in order.',{exact:true}).waitFor();
            const final=mutations.slice(beforeSubmit);
            if(final.length!==2||final[0].method!=='PUT'||!final[0].path.endsWith('/answers')||!final[1].path.endsWith('/submission')||final[0].body!==final[1].body) fail('Final save/submit sequence mismatch');
            if(!await page.getByText('100',{exact:true}).count() && !(await page.locator('main').innerText()).includes('100%')) fail('Expected actual 100 percent score');
            await page.screenshot({path:info.outputPath('result.png'),fullPage:true});
            await page.getByRole('link',{name:'Attempt history',exact:true}).click();
            await page.getByRole('link',{name:'View result',exact:true}).click();
            await page.getByRole('heading',{name:'Question review',exact:true}).waitFor();
            if(failures.length) fail('Browser errors: '+failures.join('; '));
    }
    // Controlled stale history exposes the real existing-attempt 200 response.
    const resumed = await request.post(url(`${course}/quizzes/${quiz.id}/attempts`), { headers: own });
    expect(resumed.status()).toBe(201); const second = await resumed.json();
    // adversarial-browser (real backend except the explicitly intercepted cases).
    {
            const fail = (message: string) => { throw new Error(message); };
            const base=target.base, quizId=quiz.id, attempt=second.attemptId;
            const starts: string[]=[], writes: {method: string; path: string}[]=[], errors: string[]=[];
            page.on('pageerror',e=>errors.push(e.message));
            page.on('request',r=>{ const path=new URL(r.url()).pathname; if(path.includes('/attempts')&&['POST','PUT'].includes(r.method())) {writes.push({method:r.method(),path}); if(r.method()==='POST'&&!path.endsWith('/submission')) starts.push(path);} });
            const historyMatcher=(u: URL)=>u.pathname==='/api'+course+'/quizzes/'+quizId+'/attempts';
            await page.route(historyMatcher,route=>route.request().method()==='GET'?route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({content:[],page:0,size:20,totalElements:0,totalPages:0})}):route.continue());
            await page.goto(base+course+'/quizzes/'+quizId);
            await page.getByRole('button',{name:'Start quiz',exact:true}).click();
            await page.waitForURL('**/attempt?attemptId='+attempt);
            await page.getByText('You already had an attempt in progress. Its timer kept running.').waitFor();
            await page.unroute(historyMatcher);
            const answersMatcher=(u: URL)=>u.pathname.endsWith('/attempts/'+attempt+'/answers');
            await page.route(answersMatcher,async route=>{const response=await route.fetch();await new Promise(resolve=>setTimeout(resolve,1200));await route.fulfill({response});});
            const saving=page.waitForRequest(r=>r.method()==='PUT'&&new URL(r.url()).pathname.endsWith('/answers'));
            await page.getByRole('radio',{name:'A',exact:true}).check();await saving;
            await page.getByRole('radio',{name:'B',exact:true}).check();
            await page.getByText('All answers saved',{exact:true}).first().waitFor();
            if(writes.filter(w=>w.method==='PUT').length!==2)fail('Slow save did not preserve/serialize latest edit');
            await page.unroute(answersMatcher);
            await page.route(answersMatcher,route=>route.abort('failed'));
            await page.getByRole('radio',{name:'A',exact:true}).check();
            await expect(page.getByText('Your answers on this page differ from the answers saved for this attempt.')).toBeVisible();
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
            await page.screenshot({path:info.outputPath('reconcile.png'),fullPage:true});
            const suspended=writes.length;await page.waitForTimeout(1200);if(writes.length!==suspended)fail('Uncertain save was replayed');
            await page.unroute(answersMatcher);await page.getByRole('button',{name:'Save my answers',exact:true}).click();
            await page.getByText('All answers saved',{exact:true}).first().waitFor();
            const count=starts.length;
            // Quiz intro keeps its Resume workflow button; Attempt history rows use destination links.
            await page.goBack();await page.getByRole('button',{name:'Resume attempt',exact:true}).waitFor();
            await page.goForward();await page.getByRole('radio',{name:'A',exact:true}).waitFor();
            await page.reload();await page.getByRole('radio',{name:'A',exact:true}).waitFor();
            if(starts.length!==count)fail('Back/Forward/reload created a new attempt');
            const submitMatcher=(u: URL)=>u.pathname.endsWith('/attempts/'+attempt+'/submission');
            await page.route(submitMatcher,async route=>{await route.fetch();await route.abort('failed');});
            await page.getByRole('button',{name:'Submit quiz',exact:true}).first().click();
            await page.getByRole('dialog',{name:'Submit quiz?'}).getByRole('button',{name:'Submit quiz',exact:true}).click();
            await page.waitForURL('**/attempts/'+attempt+'?quizId='+quizId);
            await page.getByRole('heading',{name:'Question review',exact:true}).waitFor();
            if(writes.filter(w=>w.path.endsWith('/submission')).length!==1)fail('Unknown submission replayed');
            await page.unroute(submitMatcher);
            const terminalResultMatcher=(u: URL)=>u.pathname.endsWith('/attempts/'+attempt+'/result');let firstTerminalRead=true;
            await page.route(terminalResultMatcher,route=>{if(firstTerminalRead){firstTerminalRead=false;return route.fulfill({status:409,contentType:'application/problem+json',body:'{}'});}return route.continue();});
            await page.getByRole('link',{name:'Attempt history',exact:true}).click();await page.getByRole('link',{name:'View result',exact:true}).first().click();
            await page.getByRole('heading',{name:'Result not ready yet',exact:true}).waitFor();
            const terminalRead=page.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).pathname.endsWith('/attempts/'+attempt));
            await page.getByRole('link',{name:'Back to attempt',exact:true}).click();await terminalRead;
            await page.getByRole('heading',{name:'Question review',exact:true}).waitFor();await page.unroute(terminalResultMatcher);
            await page.goto(base+course+'/attempts/'+attempt);
            await page.getByRole('heading',{name:"We can't show this result from this link"}).waitFor();
            if(errors.length)fail(errors.join('; '));
    }
    // real-expiry (real backend except the explicitly intercepted cases).
    {
                const fail = (message: string) => { throw new Error(message); }, writes: string[]=[];
                page.on('request',r=>{if(new URL(r.url()).pathname.includes(`/quizzes/${shortQuiz.id}/attempts`)&&['POST','PUT'].includes(r.method()))writes.push(r.method());});
                await page.goto(new URL(`${course}/quizzes/${shortQuiz.id}`, target.base).href);
                await page.getByRole('button',{name:'Start quiz',exact:true}).click();await page.waitForURL('**/attempt?attemptId=*');
                const saved = page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname.endsWith('/answers'));
                await page.getByRole('radio',{name:'A',exact:true}).check();
                expect((await saved).status()).toBe(200);
                await page.getByText('Time is up. Your last saved answers will be submitted automatically.',{exact:false}).waitFor();
                if(!await page.getByRole('radio',{name:'A',exact:true}).isDisabled())fail('Expired input not locked');
                const expiredAttempt = new URL(page.url()).searchParams.get('attemptId')!;
                const afterExpiry=writes.length;await page.waitForTimeout(1200);if(writes.length!==afterExpiry)fail('Late mutation after expiry');
                const resultMatcher=(u: URL)=>u.pathname.endsWith('/result');let intercepted=false;
                await page.route(resultMatcher,async route=>{if(!intercepted){intercepted=true;await route.fulfill({status:409,contentType:'application/problem+json',body:'{}'});}else await route.continue();});
                await page.getByRole('link',{name:'View result',exact:true}).click();await page.getByRole('heading',{name:'Result not ready yet',exact:true}).waitFor();
                const requests: string[]=[];page.on('request',r=>{if(new URL(r.url()).pathname.endsWith('/result'))requests.push(r.url());});
                await page.waitForTimeout(1200);if(requests.length)fail('Result polling introduced');
                // Test-side observation waits for the real transaction; the browser still never polls.
                await expect.poll(async () => {
                    const response = await request.get(url(`${course}/quizzes/${shortQuiz.id}/attempts/${expiredAttempt}/result`), { headers: own });
                    expect([200, 409]).toContain(response.status());
                    if (response.status() !== 200) return false;
                    const result = await response.json();
                    expect(result.status).toBe('submitted'); expect(result.submittedAt).toBe(result.expiresAt);
                    return true;
                }).toBe(true);
                expect(requests).toHaveLength(0);
                await page.getByRole('button',{name:'Try again',exact:true}).click();
                await page.getByRole('heading',{name:'Question review',exact:true}).waitFor();await page.getByText('Submitted automatically when time ran out.',{exact:true}).waitFor();
                await page.screenshot({path:info.outputPath('expiry-result.png'),fullPage:true});
                await page.unroute(resultMatcher);
    }

    expect((await request.delete(url(`${course}/membership`), { headers: own })).status()).toBe(200);
    // denied-result (real backend except the explicitly intercepted cases).
    { await page.reload(); await page.getByRole('heading',{name:'Access denied',exact:true}).waitFor();
    }

    expect((await request.put(url(`${course}/membership`), { headers: own })).status()).toBe(200);
    // session-ended (real backend except the explicitly intercepted cases).
    {
            const privateUrl=page.url(); await page.goto(new URL(course, target.base).href);
            await page.getByRole('button',{name:/^Account menu/}).click();await page.getByRole('menuitem',{name:'Sign out',exact:true}).click();
            await page.waitForURL('**/login');await page.goto(privateUrl);await page.waitForURL('**/login');
            if(await page.getByRole('heading',{name:'Question review',exact:true}).count())throw new Error('Private result after logout');
    }

    expect(pageErrors).toEqual([]);
    await info.attach('fe10-outcome', { body: JSON.stringify({ project: info.project.name, browserName, viewport: info.project.use.viewport,
        device: { isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch }, realBackend: true, realScheduler: true,
        controlled: ['stale history', 'delayed save response', 'save abort', 'lost committed submission response', 'result409'] }), contentType: 'application/json' });
});
