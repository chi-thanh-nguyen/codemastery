import { randomUUID } from 'node:crypto';
import { request as playwrightRequest } from '@playwright/test';
import { expect, expectLearningAuthorization, watchAuthorization, expectNoPageOverflow, newAccount, registerThroughApi, signIn, target, test } from '../fixtures/auth-fixture';

/** FE08 uses actual REST/PostgreSQL/MinIO; only the synthetic external provider is controlled. */
test('FE08 canonical path, real Lesson materials, visits, completion, themes and recovery',{tag:'@catalogue-writer'},async({page,request,catalogue},info)=>{
    test.skip(!target.fixture,'Creates resources only in the disposable fixture.');test.setTimeout(180000);
    const auth=watchAuthorization(page);
    const url=(path:string)=>new URL('/api'+path,target.api).href;
    const login=async(account:{email:string;password:string})=>{const client=await playwrightRequest.newContext();try{const r=await client.post(url('/auth/login'),{data:{email:account.email,password:account.password}});expect(r.status()).toBe(200);return{Authorization:`Bearer ${(await r.json()).accessToken}`};}finally{await client.dispose();}};
    const teacher=await login(target.instructor!),learner=newAccount('FE08');await registerThroughApi(request,learner);const own=await login(learner);
    const create=await request.post(url('/instructor/courses'),{headers:teacher,data:{title:`FE08 ${randomUUID()}`,description:'Canonical course',prerequisiteDescription:null}});expect(create.status()).toBe(201);const course=await create.json();catalogue.track(course.id,teacher);const base=`/instructor/courses/${course.id}`;
    const ch=await request.post(url(`${base}/chapters`),{headers:teacher,data:{title:'Chapter'}});expect(ch.status()).toBe(201);const chapter=await ch.json();
    const lessons=[];for(const title of ['First lesson','Second lesson']){const r=await request.post(url(`${base}/chapters/${chapter.id}/lessons`),{headers:teacher,data:{title,contentMarkdown:'## Actual learning\n\n**Read this**\n\n<script>window.bad = true</script>\n\n'+('Paragraph for reading.\n\n'.repeat(20))}});expect(r.status()).toBe(201);lessons.push(await r.json());}
    const first=lessons[0],second=lessons[1],lessonBase=`${base}/lessons/${first.id}`;
    const skillResponse=await request.post(url(`/courses/${course.id}/skills`),{headers:teacher,data:{name:'Learning basics',description:null}});expect(skillResponse.status()).toBe(201);const skill=await skillResponse.json();
    expect((await request.put(url(`/courses/${course.id}/lessons/${first.id}/skills/${skill.id}`),{headers:teacher})).status()).toBe(204);
    for(const data of [{title:'Text material',materialType:'text',textContent:'**Actual text material**'},{title:'Video material',materialType:'external_video',externalVideoUrl:'https://www.youtube-nocookie.com/embed/synthetic_FE08'}]){const r=await request.post(url(`${lessonBase}/materials`),{headers:teacher,data});expect(r.status()).toBe(201);const m=await r.json();expect((await request.put(url(`${lessonBase}/materials/${m.id}/publication`),{headers:teacher,data:{publicationStatus:'published'}})).status()).toBe(200);}
    const bytes=Buffer.from('%PDF-1.7\nFE08 protected bytes');const file=await request.post(url(`${lessonBase}/file-materials`),{headers:teacher,multipart:{title:'Slides',file:{name:'slides.pdf',mimeType:'application/pdf',buffer:bytes}}});expect(file.status()).toBe(201);const material=await file.json();
    expect((await request.put(url(`${lessonBase}/file-materials/${material.id}/publication`),{headers:teacher,data:{publicationStatus:'published'}})).status()).toBe(200);
    for(const lesson of lessons)expect((await request.put(url(`${base}/lessons/${lesson.id}/publication`),{headers:teacher,data:{publicationStatus:'published'}})).status()).toBe(200);
    expect((await request.put(url(`${base}/publication`),{headers:teacher,data:{publicationStatus:'published'}})).status()).toBe(200);await catalogue.recordPopulation();
    expect((await request.put(url(`/courses/${course.id}/membership`),{headers:own})).status()).toBe(200);
    await signIn(page,learner);await page.goto(`/courses/${course.id}/learn`);await expect(page.getByRole('link',{name:'Start course',exact:true})).toBeVisible();await page.getByRole('button',{name:'Outline',exact:true}).click();
    const videoUrl='https://www.youtube-nocookie.com/embed/synthetic_FE08';
    const provider:{url:string;authorization:string|undefined;referer:string|undefined}[]=[],completions:string[]=[];
    // Synthetic content has no playable third-party asset. Keep its iframe response local;
    // actual provider playback is a separate verification, never an E2E fixture assumption.
    await page.route(videoUrl,route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Synthetic provider</title>'}));
    page.on('request',r=>{
        if(new URL(r.url()).origin==='https://www.youtube-nocookie.com')provider.push({url:r.url(),authorization:r.headers().authorization,referer:r.headers().referer});
        if(new URL(r.url()).pathname.endsWith('/completion'))completions.push(r.url());
    });
    const visit=page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===`/api/courses/${course.id}/resume`);
    await page.getByRole('link',{name:'Start course',exact:true}).click();expect((await visit).status()).toBe(200);
    await expect(page.locator('main strong').first()).toHaveText('Read this');await expect(page.getByText('Actual text material',{exact:true})).toBeVisible();await expect(page.getByText('Learning basics',{exact:true})).toBeVisible();await expect(page.locator('main script')).toHaveCount(0);
    const frame=page.locator('iframe[title="Video material"]');
    await expect(frame).toHaveAttribute('src',videoUrl);await expect(frame).toHaveAttribute('loading','lazy');
    await expect(frame).toHaveAttribute('allow','encrypted-media; fullscreen');await expect(frame).toHaveAttribute('allowfullscreen','');
    await expect(frame).toHaveAttribute('referrerpolicy','strict-origin-when-cross-origin');
    await expect(page.getByRole('button',{name:/Load external video/})).toHaveCount(0);
    await expect(page.getByRole('link',{name:'Open video on YouTube'})).toHaveAttribute('href','https://www.youtube.com/watch?v=synthetic_FE08');
    await frame.scrollIntoViewIfNeeded();await expect.poll(()=>provider.length).toBe(1);
    expect(provider).toEqual([{url:videoUrl,authorization:undefined,referer:new URL(target.base).origin+'/'}]);
    const size=await frame.boundingBox();expect(size!.width).toBeGreaterThanOrEqual(200);expect(size!.height).toBeGreaterThanOrEqual(200);
    expect(completions).toEqual([]);expect((await (await request.get(url(`/courses/${course.id}/progress`),{headers:own})).json()).completedLessons).toBe(0);
    const check=async(width:number,height=960)=>{await page.setViewportSize({width,height});await page.evaluate(()=>scrollTo(0,0));await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await expectNoPageOverflow(page);const rect=await page.getByRole('button',{name:'Mark as complete',exact:true}).boundingBox();expect(rect).not.toBeNull();expect(rect!.y).toBeGreaterThanOrEqual(0);expect(rect!.y+rect!.height).toBeLessThanOrEqual(height);};
    for(const preference of ['Light','Dark','System']){await page.setViewportSize({width:1440,height:960});await page.getByRole('button',{name:/^Theme:/}).click();await page.getByRole('menuitemradio',{name:new RegExp(`^${preference}`)}).click();await page.emulateMedia({colorScheme:'dark'});await expect(page.locator('html')).toHaveAttribute('data-color-scheme',preference==='Light'?'light':'dark');for(const width of [360,768,1024,1280,1440,1600]){await check(width);if(width===360||width===1600)await page.screenshot({path:info.outputPath(`fe08-${preference}-${width}.png`),fullPage:true});}if(preference==='System'){await page.emulateMedia({colorScheme:'light'});await expect(page.locator('html')).toHaveAttribute('data-color-scheme','light');}}
    await check(1280,720);await check(390,844);
    await page.getByRole('button',{name:'Course outline',exact:true}).click();await expect(page.getByRole('button',{name:'Close course outline'})).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Course outline',exact:true})).toBeFocused();
    const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'Download Slides'}).click();const result=await downloaded;expect(result.suggestedFilename()).toMatch(/\.pdf$/);const stream=await result.createReadStream(),chunks:Buffer[]=[];for await(const part of stream!)chunks.push(part);expect(Buffer.concat(chunks)).toEqual(bytes);
    await page.getByRole('button',{name:'Mark as complete',exact:true}).focus();await page.keyboard.press('Enter');await expect(page.getByText('Lesson completed',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Next lesson',exact:true})).toBeEnabled();
    await page.goto(`/courses/${course.id}/learn`);await expect(page.getByRole('link',{name:'Resume',exact:true})).toBeVisible();await expect(page.getByText('1 of 2 lessons · 50%',{exact:true})).toBeVisible();await expect(page.locator('iframe')).toHaveCount(0);
    await page.goto('/my-courses');await expect(page.getByRole('link',{name:course.title,exact:true})).toHaveAttribute('href',`/courses/${course.id}/learn`);await expect(page.getByText('1 of 2 lessons · 50%',{exact:true})).toBeVisible();
    await page.goto(`/courses/${course.id}/lessons/${second.id}`);await expect(page.getByRole('heading',{level:1,name:'Second lesson'})).toBeVisible();await page.reload();await expect(page.getByRole('heading',{level:1,name:'Second lesson'})).toBeVisible();await page.getByRole('button',{name:'Mark as complete',exact:true}).click();await expect(page.getByText('Lesson completed',{exact:true})).toBeVisible();await page.goto(`/courses/${course.id}/learn`);await expect(page.getByText("You've completed every lesson in this course.",{exact:false})).toBeVisible();await expect(page.getByRole('link',{name:'Resume',exact:true})).toHaveCount(0);
    expect((await request.put(url(`${base}/lessons/${second.id}/publication`),{headers:teacher,data:{publicationStatus:'hidden'}})).status()).toBe(200);await page.goto(`/courses/${course.id}/lessons/${second.id}`);await expect(page.getByRole('heading',{name:'Lesson not available'})).toBeVisible();
    expect((await request.delete(url(`/courses/${course.id}/membership`),{headers:own})).status()).toBe(200);await page.goto(`/courses/${course.id}/lessons/${first.id}`);await expect(page.getByRole('heading',{name:'Rejoin the course to continue.'})).toBeVisible();
    await info.attach('learning-authorization',{body:JSON.stringify(auth),contentType:'application/json'});
    expectLearningAuthorization(auth,[
        {method:'GET',path:`/api/courses/${course.id}`},
        {method:'GET',path:`/api/courses/${course.id}/progress`},
        {method:'GET',path:`/api/courses/${course.id}/resume`},
        {method:'PUT',path:`/api/courses/${course.id}/resume`},
        {method:'GET',path:`/api/courses/${course.id}/lessons/${first.id}`},
        {method:'PUT',path:`/api/courses/${course.id}/lessons/${first.id}/completion`},
        {method:'GET',path:`/api/courses/${course.id}/lessons/${first.id}/materials/${material.id}/file`},
        {method:'GET',path:'/api/me/course-progress'},
        {method:'GET',path:`/api/courses/${course.id}/mastery-map`},
        {method:'GET',path:`/api/courses/${course.id}/adaptive-guidance`},
    ]);
});

for(const viewport of [{width:360,height:740},{width:390,height:844}]){
    test(`FE08-IR-01 acknowledged completion recovery at ${viewport.width}x${viewport.height}`,{tag:'@catalogue-writer'},async({page,request,catalogue},info)=>{
        test.skip(!target.fixture,'Creates resources only in the disposable fixture.');test.setTimeout(120000);
        const url=(path:string)=>new URL('/api'+path,target.api).href;
        const login=async(account:{email:string;password:string})=>{const client=await playwrightRequest.newContext();try{const r=await client.post(url('/auth/login'),{data:{email:account.email,password:account.password}});expect(r.status()).toBe(200);return{Authorization:`Bearer ${(await r.json()).accessToken}`};}finally{await client.dispose();}};
        const teacher=await login(target.instructor!),learner=newAccount('FE08Recovery');await registerThroughApi(request,learner);const own=await login(learner);
        const create=await request.post(url('/instructor/courses'),{headers:teacher,data:{title:`FE08 recovery ${randomUUID()}`,description:'Recovery geometry',prerequisiteDescription:null}});expect(create.status()).toBe(201);const course=await create.json();catalogue.track(course.id,teacher);const base=`/instructor/courses/${course.id}`;
        const chapterResponse=await request.post(url(`${base}/chapters`),{headers:teacher,data:{title:'Chapter'}});expect(chapterResponse.status()).toBe(201);const chapter=await chapterResponse.json();
        const lessons=[];for(const title of ['Previous reading','Current reading','Next reading']){
            const r=await request.post(url(`${base}/chapters/${chapter.id}/lessons`),{headers:teacher,data:{title,contentMarkdown:'## Reading\n\n'+('A paragraph of real reading content.\n\n'.repeat(30))+'Final reachable lesson paragraph.'}});expect(r.status()).toBe(201);const lesson=await r.json();lessons.push(lesson);
            expect((await request.put(url(`${base}/lessons/${lesson.id}/publication`),{headers:teacher,data:{publicationStatus:'published'}})).status()).toBe(200);
        }
        expect((await request.put(url(`${base}/publication`),{headers:teacher,data:{publicationStatus:'published'}})).status()).toBe(200);await catalogue.recordPopulation();
        expect((await request.put(url(`/courses/${course.id}/membership`),{headers:own})).status()).toBe(200);
        expect((await request.put(url(`/courses/${course.id}/lessons/${lessons[0].id}/completion`),{headers:own,data:{completed:true}})).status()).toBe(200);
        await signIn(page,learner);await page.setViewportSize(viewport);
        const coursePath=`/api/courses/${course.id}`,completionPath=`${coursePath}/lessons/${lessons[1].id}/completion`;
        const traffic:{method:string;path:string}[]=[];page.on('request',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/api/'))traffic.push({method:r.method(),path});});
        let failRead=false;
        await page.route(`**${coursePath}/progress`,async route=>{if(failRead)await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Synthetic reconciliation outage'})});else await route.continue();});
        await page.route(`**${completionPath}`,async route=>{const response=await route.fetch();expect(response.status()).toBe(200);failRead=true;await route.fulfill({response});});
        await page.goto(`/courses/${course.id}/lessons/${lessons[1].id}`);
        const actions=page.getByRole('region',{name:'Lesson actions'}),mark=actions.getByRole('button',{name:'Mark as complete',exact:true});
        await expect(mark).toBeVisible();await mark.focus();await page.keyboard.press('Enter');
        const status=actions.getByRole('status'),alert=actions.getByRole('alert'),refresh=actions.getByRole('button',{name:'Refresh progress'}),previous=actions.getByRole('button',{name:'Previous lesson',exact:true}),next=actions.getByRole('button',{name:'Next lesson',exact:true});
        const message="Completion saved. Couldn't refresh progress. Refresh to try again.";
        await expect(status).toHaveText('Lesson completed');await expect(alert).toContainText(message);await expect(mark).toHaveCount(0);await expect(status).toBeFocused();
        for(const control of [previous,next,refresh]){await expect(control).toBeVisible();await expect(control).toBeEnabled();}
        // Real rectangles, text line rectangles and hit testing: document width alone
        // cannot detect the original flex-row overlap.
        const geometry=await actions.evaluate(region=>{
            const rect=(el:Element|Range)=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};};
            const elements=[...region.querySelectorAll('[role="alert"],[role="status"],button')].filter(el=>el.getBoundingClientRect().width>0);
            const text=region.querySelector('[role="alert"]')!,range=document.createRange();range.selectNodeContents(text.firstChild!);
            return{bar:rect(region),parts:elements.map(el=>({name:el.getAttribute('aria-label')??el.textContent,rect:rect(el===text?range:el),hit:el.tagName!=='BUTTON'||(()=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()})),lines:[...range.getClientRects()].map(r=>({x:r.x,y:r.y,width:r.width,height:r.height}))};
        });
        const intersects=(a:{x:number;y:number;width:number;height:number},b:typeof a)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
        const bounds=(r:typeof geometry.bar,outer:typeof r)=>{expect(r.x).toBeGreaterThanOrEqual(outer.x);expect(r.y).toBeGreaterThanOrEqual(outer.y);expect(r.x+r.width).toBeLessThanOrEqual(outer.x+outer.width+0.5);expect(r.y+r.height).toBeLessThanOrEqual(outer.y+outer.height+0.5);};
        bounds(geometry.bar,{x:0,y:0,width:viewport.width,height:viewport.height});expect(geometry.parts).toHaveLength(5);
        for(const [i,part] of geometry.parts.entries()){bounds(part.rect,geometry.bar);expect(part.hit,`${part.name} is not covered`).toBe(true);for(const other of geometry.parts.slice(i+1))expect(intersects(part.rect,other.rect),`${part.name} overlaps ${other.name}`).toBe(false);}
        for(const line of geometry.lines)bounds(line,geometry.bar);
        // Q&A extends the document below the reading. Start alignment can round a
        // fractional text position just above zero; center it without relaxing bounds.
        const finalParagraph=page.getByText('Final reachable lesson paragraph.',{exact:true});await finalParagraph.evaluate(el=>el.scrollIntoView({block:'center'}));await expect(finalParagraph).toBeVisible();
        const finalRect=(await finalParagraph.boundingBox())!,barRect=(await actions.boundingBox())!;expect(finalRect.y).toBeGreaterThanOrEqual(0);expect(finalRect.y+finalRect.height).toBeLessThanOrEqual(barRect.y);
        const finalGeometry=()=>finalParagraph.evaluate(el=>{const r=el.getBoundingClientRect();return{y:r.y,height:r.height,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};});
        const uncovered=(r:Awaited<ReturnType<typeof finalGeometry>>)=>r.y>=0&&r.y+r.height<=barRect.y&&r.hit;
        expect(uncovered(await finalGeometry()),'final reading is visible and uncovered').toBe(true);
        // Negative controls keep the reachability oracle sensitive to actual
        // clipping and action-bar coverage. Transforms do not change layout/padding.
        for(const y of [-1,barRect.y+1]){
            const originalStyle=await finalParagraph.getAttribute('style');
            try{
                await finalParagraph.evaluate((el,y)=>{el.style.transform=`translateY(${y-el.getBoundingClientRect().y}px)`;},y);
                expect(uncovered(await finalGeometry()),'detect clipped or covered final reading').toBe(false);
            }finally{await finalParagraph.evaluate((el,style)=>{if(style===null)el.removeAttribute('style');else el.setAttribute('style',style);},originalStyle);}
        }
        // At the end of the document the bar has settled inside the reader: it never floats over the
        // stacked lesson aside (below 1200 px), whose visible controls stay uncovered.
        await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
        const settled=await actions.evaluate(region=>{
            const article=region.closest('article')!.getBoundingClientRect(),bar=region.getBoundingClientRect(),aside=document.querySelector('main aside')!.getBoundingClientRect();
            const controls=[...document.querySelectorAll('main aside button, main aside a')].map(el=>el.getBoundingClientRect()).filter(r=>r.width>0&&r.top>=0&&r.bottom<=innerHeight)
                .map(r=>!region.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)));
            return{inside:bar.top>=article.top-0.5&&bar.bottom<=article.bottom+0.5,clear:bar.bottom<=aside.top+0.5,controls};
        });
        expect(settled.inside,'bar settles inside the reader').toBe(true);expect(settled.clear,'bar ends above the stacked aside').toBe(true);
        expect(settled.controls.length).toBeGreaterThan(0);expect(settled.controls.every(Boolean),'aside controls are not covered by the bar').toBe(true);
        await page.screenshot({path:info.outputPath(`recovery-${viewport.width}.png`),fullPage:true});
        // Reach each control by keyboard, then use Enter for GET-only recovery.
        await previous.focus();await page.keyboard.press('Shift+Tab');await expect(refresh).toBeFocused();await page.keyboard.press('Tab');await expect(previous).toBeFocused();await page.keyboard.press('Tab');await expect(next).toBeFocused();await page.keyboard.press('Shift+Tab');await page.keyboard.press('Shift+Tab');await expect(refresh).toBeFocused();
        const recoveryStart=traffic.length;failRead=false;await page.keyboard.press('Enter');
        // The recovery re-read briefly replaces the reader with "Loading lesson…" and remounts it, and the
        // remounted reader re-reads its Q&A. Measure the recovered bar only after that remount.
        await expect.poll(()=>traffic.slice(recoveryStart).some(r=>r.method==='GET'&&r.path.endsWith('/discussion'))).toBe(true);
        await expect(page.getByText('No questions yet',{exact:true})).toBeVisible();
        await expect(actions.getByRole('status')).toHaveText('Lesson completed');await expect(actions.getByRole('status')).toBeFocused();await expect(actions.getByRole('alert')).toHaveCount(0);await expect(refresh).toHaveCount(0);await expect(mark).toHaveCount(0);
        const recovery=traffic.slice(recoveryStart);expect(recovery.length).toBeGreaterThanOrEqual(3);expect(recovery.every(r=>r.method==='GET')).toBe(true);
        expect(recovery.filter(r=>r.path===`${coursePath}/progress`)).toHaveLength(1);expect(recovery.filter(r=>r.path===`${coursePath}/resume`)).toHaveLength(1);
        expect(traffic.filter(r=>r.path===completionPath&&r.method==='PUT')).toHaveLength(1);expect(traffic.filter(r=>r.path===`${coursePath}/resume`&&r.method==='PUT')).toHaveLength(1);
        expect((await actions.boundingBox())!.height).toBeLessThan(geometry.bar.height);
        // Both navigation controls remain usable after recovery and carry real destinations.
        await previous.focus();await page.keyboard.press('Enter');await expect(page).toHaveURL(new RegExp(`/lessons/${lessons[0].id}$`));
        // A pushed SPA URL precedes the canonical Lesson read and React commit.
        // Verify the destination is usable before starting another document load.
        await expect(page.getByRole('heading',{level:1,name:'Previous reading',exact:true})).toBeVisible();
        await expect(actions.getByRole('status')).toHaveText('Lesson completed');
        await page.goto(`/courses/${course.id}/lessons/${lessons[1].id}`);
        await expect(page.getByRole('heading',{level:1,name:'Current reading',exact:true})).toBeVisible();
        await expect(actions.getByRole('status')).toHaveText('Lesson completed');
        await actions.getByRole('button',{name:'Next lesson',exact:true}).focus();await page.keyboard.press('Enter');await expect(page).toHaveURL(new RegExp(`/lessons/${lessons[2].id}$`));
        await expect(page.getByRole('heading',{level:1,name:'Next reading',exact:true})).toBeVisible();
        await expect(actions.getByRole('button',{name:'Mark as complete',exact:true})).toBeVisible();
        await info.attach('mobile-recovery-evidence',{body:JSON.stringify({viewport,geometry,finalRect,barRect,recovery,completionPuts:1},null,2),contentType:'application/json'});
    });
}
