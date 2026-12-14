'use strict';
// FE33 production route under controlled REST responses. This is not backend integration evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
module.exports = async ({ playwright, engine, baseUrl, out, caseFilter }) => {
    const result = { engine, passed: [], failed: [], pageErrors: [], measurements: [], notExercised: ['Real backend', 'Physical devices', 'Screen reader'] };
    let browser;
    try { browser = await playwright[engine].launch({ headless: true }); } catch (error) { result.launchError = String(error); return result; }
    result.version = browser.version(); const dir = path.join(out, engine); fs.mkdirSync(dir, { recursive: true });
    const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const at = '2026-12-01T10:00:00.123456Z', encode = v => Buffer.from(JSON.stringify(v)).toString('base64url');
    const login = () => { const iat = Math.floor(Date.now()/1000); return { accessToken: `${encode({alg:'HS256',typ:'JWT'})}.${encode({sub:id(99),sid:id(99),iss:'codemastery',aud:'codemastery-api',iat,exp:iat+900})}.${'A'.repeat(43)}`,tokenType:'Bearer',expiresIn:900,user:{id:id(99),displayName:'Synthetic Learner',role:'Learner'} }; };
    const pageBody = (content,size=20) => ({content,page:0,size,totalElements:content.length,totalPages:content.length?1:0});
    const check = async (name, run) => { if (caseFilter && !name.includes(caseFilter)) return; try { await run();result.passed.push(name);console.log(`PASS [${engine}] ${name}`); } catch (e) { result.failed.push({name,error:String(e)});console.log(`FAIL [${engine}] ${name}: ${e}`); } };
    const open = async (width, preference='light', long=false, columns=false) => {
        const context = await browser.newContext({viewport:{width,height:1000},colorScheme:'dark',reducedMotion:'reduce'});
        await context.addInitScript(p=>localStorage.setItem('codemastery.theme',p),preference);
        const page = await context.newPage();page.setDefaultTimeout(6000);page.on('pageerror',e=>result.pageErrors.push(String(e)));
        const state={requests:[],fail:new Set(),nullResume:false,nullRecommendations:false,syllabusMissing:false,hold:null,holdResume:null,paging:false,shrink:false,holdRecommendations:null,leadingRecommendation:false};
        const members=(columns?[1,2,3,4]:[1,2]).map(n=>({id:id(n),title:long?`Course ${n} ${'LongUnbrokenTitle'.repeat(12)}`:columns&&n===2?'LongUnbrokenCourseTitle'.repeat(6):`Course ${n}`,description:'Foundations',instructorId:id(99),instructorDisplayName:'Instructor',status:'active'}));
        await page.route('**/api/**',async route=>{
            const req=route.request(),url=new URL(req.url()),p=url.pathname;state.requests.push(req.method()+' '+p+url.search);
            const ok=v=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(v)});
            if(p==='/api/auth/refresh')return ok(login());if(p==='/api/auth/logout')return route.fulfill({status:204});
            if(state.fail.has(p))return route.fulfill({status:503,contentType:'application/problem+json',body:'{}'});
            if(p==='/api/me/notifications/unread-count')return ok({unreadCount:0});
            // CT16 Up next resource groups are independent owner reads; this suite keeps them empty.
            if(/^\/api\/me\/up-next\/(deadlines|results|replies)$/.test(p))return ok({content:[],page:Number(url.searchParams.get('page')??0),size:3,totalElements:0,totalPages:0});
            if(p==='/api/me/courses')return ok(pageBody(members));
            if(p==='/api/me/course-progress')return ok(pageBody(members.map((m,i)=>({courseId:m.id,title:m.title,membershipStatus:'active',completedLessons:columns?[1,3,1000,0][i]:1,totalLessons:columns?[2,30,1000,0][i]:2,progressPercentage:columns?[50,10,100,0][i]:50,isComplete:columns&&i===2,nextLessonId:columns&&i>1?null:id(m.id===id(1)?11:12),...(columns?{nextLessonTitle:i===1?'LongUnbrokenNextLessonTitle'.repeat(8):i===0?'Short next':null}:{})})),100));
            if(p==='/api/me/resume'){if(state.holdResume)await state.holdResume;return ok({position:state.nullResume?null:{courseId:id(1),lessonId:id(11),lastVisitedAt:at}});}
            if(p==='/api/me/recommendations'){
                const rows=members.map((m,i)=>({courseId:m.id,courseTitle:m.title,recommendation:state.nullRecommendations?null:{type:i?'continue':'remedial',targetLessonId:id(11+i),reason:long?'Verbatim '+ 'LongReason'.repeat(50):'Review the prerequisite. <script>literal</script>',recommendedAt:at,targetCompleted:!i},targetLessonTitle:state.nullRecommendations?null:long?'Lesson '+ 'LongTitle'.repeat(30):`Recommended lesson ${i+1}`}));
                if(!state.paging)return ok(pageBody(rows));
                const index=Number(url.searchParams.get('page'));if(index>0&&state.holdRecommendations)await state.holdRecommendations;
                const total=state.shrink?1:21;
                const content=index===0?Array.from({length:state.shrink?1:20},(_,i)=>state.leadingRecommendation&&i===0?rows[0]:({courseId:id(100+i),courseTitle:`Course ${i}`,recommendation:null,targetLessonTitle:null})):state.shrink?[]:[rows[state.leadingRecommendation?1:0]];
                return ok({content,page:index,size:20,totalElements:total,totalPages:Math.ceil(total/20)});
            }
            if(p===`/api/courses/${id(1)}`){if(state.hold)await state.hold;return ok({id:id(1),title:members[0].title,description:'',instructorId:id(99),instructorDisplayName:null,prerequisiteDescription:null,syllabus:state.syllabusMissing?[]:[{id:id(10),title:'Chapter',position:4,lessons:[{id:id(11),title:'Actual resumed lesson',position:8}]}]});}
            if(p==='/api/courses')return ok(pageBody(members.map(({status,...m})=>m)));
            // Destinations are exercised through the real router; their independent owning reads may fail.
            return route.fulfill({status:404,contentType:'application/problem+json',body:'{}'});
        });
        await page.goto(new URL('/home',baseUrl).href);return {context,page,state};
    };
    const ready=async page=>{await page.getByRole('link',{name:'Next lesson in Course 1',exact:true}).waitFor();await page.getByRole('link',{name:'Open lesson',exact:true}).first().waitFor();await page.getByRole('link',{name:'Actual resumed lesson',exact:true}).waitFor();};
    try {
        for(const [width,preference] of [[320,'light'],[390,'dark'],[900,'system'],[1199,'light'],[1200,'dark'],[1440,'system'],[1920,'light']])await check(`course columns ${width}px ${preference}`,async()=>{
            const {context,page}=await open(width,preference,false,true);try{
                await page.getByRole('progressbar').first().waitFor();await page.evaluate(()=>document.fonts.ready);
                for(const scale of [100,200]){
                    await page.evaluate(value=>document.documentElement.style.fontSize=`${value}%`,scale);
                    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
                    const g=await page.getByRole('list',{name:'Your active courses'}).evaluate(list=>({width:innerWidth,scroll:document.documentElement.scrollWidth,rows:[...list.children].map(row=>{
                        const rect=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,top:r.top,bottom:r.bottom,center:r.y+r.height/2};};
                        const bar=row.querySelector('[role=progressbar]'),count=row.querySelector('[data-progress-count]'),percent=row.querySelector('[data-progress-percent]');
                        return {row:rect(row),bar:rect(bar),count:rect(count),percent:rect(percent),next:rect(row.lastElementChild),overflow:row.scrollWidth>row.clientWidth+1};
                    })}));
                    assert.equal(g.rows.length,4);assert(g.scroll<=width+1,JSON.stringify(g));assert(g.rows.every(row=>!row.overflow),JSON.stringify(g));
                    for(const row of g.rows){
                        for(const cell of [row.bar,row.count,row.percent,row.next])assert(cell.left>=row.row.left-1&&cell.right<=row.row.right+1,JSON.stringify(row));
                        if(width>=900){for(const key of ['bar','count','percent','next']){assert(Math.abs(row[key].left-g.rows[0][key].left)<1.5,JSON.stringify(g));assert(Math.abs(row[key].right-g.rows[0][key].right)<1.5,JSON.stringify(g));}assert(Math.abs(row.bar.center-row.count.center)<1.5&&Math.abs(row.bar.center-row.percent.center)<1.5,JSON.stringify(row));}
                        else {assert(row.count.top>=row.bar.bottom&&row.next.top>=row.count.bottom-1,JSON.stringify(row));}
                    }
                    result.measurements.push({name:'course columns',width,preference,scale,...g});
                }
                await page.evaluate(()=>document.documentElement.style.fontSize='');
                await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
                await page.screenshot({path:path.join(dir,`fe33-columns-${width}-${preference}.png`),fullPage:true});
            }finally{await context.close();}
        });
        for(const width of [360,768,1024,1199,1200,1280,1440])for(const preference of ['light','dark','system'])await check(`S6 ${width}px ${preference}`,async()=>{
            const {context,page,state}=await open(width,preference);
            try {
                await ready(page);await page.evaluate(()=>document.fonts.ready);
                const g=await page.evaluate(()=>{
                    const next=document.querySelector('section[aria-label="Up next"]'),cont=document.querySelector('[aria-labelledby="home-continue"]');
                    return {width:innerWidth,scroll:document.documentElement.scrollWidth,scheme:document.documentElement.dataset.colorScheme,aside:!!next.closest('aside'),before:!!(next.compareDocumentPosition(cont)&Node.DOCUMENT_POSITION_FOLLOWING),links:next.querySelectorAll('a').length,focus:document.activeElement?.tagName,
                        overflow:[...document.querySelectorAll('main a,main button,[role=progressbar]')].filter(n=>n.getClientRects().length).map(n=>{const r=n.getBoundingClientRect();return {text:n.textContent,x:r.x,right:r.right};}).filter(r=>r.x<0||r.right>innerWidth+1)};
                });
                result.measurements.push({...g,preference});assert(g.scroll<=width+1,JSON.stringify(g));assert.equal(g.links,1);assert.equal(g.aside,width>=1200);if(width<1200)assert(g.before);assert.equal(g.scheme,preference==='light'?'light':'dark');assert.equal(g.focus,'H1');assert.deepEqual(g.overflow,[]);
                assert.equal(state.requests.filter(p=>p.startsWith('GET /api/me/recommendations')).length,1);assert.equal(state.requests.filter(p=>p.startsWith('GET /api/me/course-progress')).length,1);assert.equal(state.requests.filter(p=>p===`GET /api/courses/${id(1)}`).length,1);
                await page.screenshot({path:path.join(dir,`fe33-${width}-${preference}.png`),fullPage:true});
                const next = page.getByRole('navigation', { name: 'Recommendations entries', exact: true }).getByRole('button', { name: 'Next entry', exact: true });
                await next.click(); await page.getByText('Recommended lesson 2', { exact: true }).waitFor();
                assert.equal(await page.getByRole('link', { name: 'Open lesson', exact: true }).getAttribute('href'), `/courses/${id(2)}/lessons/${id(12)}`);
                assert.equal(state.requests.filter(p=>p.startsWith('GET /api/me/recommendations')).length,1, 'local selection preserves both recommendations without a read');

            } finally {await context.close();}
        });
        for(const width of [360,1024,1280,1440])await check(`long content ${width}px`,async()=>{
            const {context,page}=await open(width,'dark',true);try{await page.getByRole('link',{name:'Open lesson',exact:true}).first().waitFor();await page.evaluate(()=>document.fonts.ready);const g=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert(g.scroll<=width+1,JSON.stringify(g));await page.screenshot({path:path.join(dir,`fe33-long-${width}.png`),fullPage:true});}finally{await context.close();}
        });
        await check('keyboard next-lesson hit target, native links and production route focus',async()=>{
            const {context,page}=await open(1280);try{
                await ready(page);const next=page.getByRole('link',{name:'Next lesson in Course 1',exact:true});
                for(let i=0;i<35;i++){if(await next.evaluate(n=>n===document.activeElement))break;await page.keyboard.press('Tab');}
                assert(await next.evaluate(n=>n===document.activeElement));assert(await next.evaluate(n=>n.matches(':focus-visible')));const g=await next.boundingBox();assert(g.height>=44);const hit=await next.evaluate(n=>{const r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});assert(hit,'Stretched course link obscures Next lesson');
                assert.equal(await next.getAttribute('href'),`/courses/${id(1)}/lessons/${id(11)}`);await page.screenshot({path:path.join(dir,'fe33-keyboard.png')});await page.keyboard.press('Enter');await page.waitForURL(`**/courses/${id(1)}/lessons/${id(11)}`);await page.waitForFunction(()=>document.activeElement?.tagName==='H1' && !document.activeElement.textContent.startsWith('Welcome back'));assert.equal(await page.evaluate(()=>document.activeElement?.tagName),'H1');
            }finally{await context.close();}
        });
        await check('independent errors, title fallback, retry and authoritative empty states',async()=>{
            const {context,page,state}=await open(768);try{
                await ready(page);state.fail.add('/api/me/recommendations');state.fail.add(`/api/courses/${id(1)}`);await page.reload();
                await page.getByText('Recommendations could not be loaded. Please try again.',{exact:true}).waitFor();await page.getByRole('link',{name:'Pick up where you left off',exact:true}).waitFor();assert(await page.getByRole('link',{name:'Next lesson in Course 1',exact:true}).isVisible());
                const count=state.requests.filter(p=>p==='GET /api/me/resume').length;state.fail.clear();await page.locator('section[aria-label="Up next"]').getByRole('button',{name:'Try again'}).click();await page.getByRole('link',{name:'Open lesson',exact:true}).first().waitFor();await page.locator('[aria-labelledby="home-continue"]').getByRole('button',{name:'Try again'}).click();await page.getByRole('link',{name:'Actual resumed lesson',exact:true}).waitFor();assert.equal(state.requests.filter(p=>p==='GET /api/me/resume').length,count);
                state.nullResume=true;state.nullRecommendations=true;let release;state.holdResume=new Promise(resolve=>{release=resolve;});
                await page.reload();await page.getByText('No current recommendations.',{exact:true}).waitFor();
                assert.equal(await page.locator('[aria-labelledby="home-continue"]').count(),1,'Resume remains independently loading');
                release();await page.locator('[aria-labelledby="home-continue"]').waitFor({state:'detached'});
                assert.equal(await page.locator('[aria-labelledby="home-continue"]').count(),0);assert.equal(await page.getByRole('link',{name:'Open lesson',exact:true}).count(),0);
            }finally{await context.close();}
        });
        await check('System follows operating-system changes without refetching FE33 reads',async()=>{
            const {context,page,state}=await open(1024,'system');try{await ready(page);const count=state.requests.length;await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.colorScheme==='light');assert.equal(state.requests.length,count);await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>document.documentElement.dataset.colorScheme==='dark');assert.equal(state.requests.length,count);}finally{await context.close();}
        });
        await check('forced colours keeps the production Home account menu boundary visible',async()=>{
            const {context,page}=await open(1280);try{
                await ready(page);await page.emulateMedia({forcedColors:'active'});
                await page.getByRole('button',{name:/^Account menu/}).click();const menu=page.getByRole('menu');await menu.waitFor();
                const edge=await menu.evaluate(n=>{const s=getComputedStyle(n.closest('.MuiPaper-root'));return {style:s.outlineStyle,width:parseFloat(s.outlineWidth)};});
                assert(edge.style!=='none'&&edge.width>=1,JSON.stringify(edge));
                await page.screenshot({path:path.join(dir,'fe33-forced-colors-account.png')});
            }finally{await context.close();}
        });
        for(const width of [1199,1200])await check(`cached recommendation paging stays visible while revalidating at ${width}px`,async()=>{
            const {context,page,state}=await open(width);let release;try{
                await ready(page);state.paging=true;state.leadingRecommendation=true;
                const warm=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/me/recommendations'&&new URL(response.url()).searchParams.get('page')==='1');
                await page.reload();await (await warm).finished();
                // Start with the taller completed-target card; unseen taller content may naturally grow.
                await page.getByText('Recommended lesson 1',{exact:true}).waitFor();
                await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
                const section=page.getByRole('region',{name:'Recommendations',exact:true}),pager=section.getByRole('navigation');
                const top=await pager.evaluate(node=>node.getBoundingClientRect().top);
                state.holdRecommendations=new Promise(resolve=>{release=resolve;});
                const started=page.waitForRequest(request=>new URL(request.url()).pathname==='/api/me/recommendations'&&new URL(request.url()).searchParams.get('page')==='1');
                const next=pager.getByRole('button',{name:'Next entry'});await next.focus();await page.keyboard.press('Enter');await started;
                await section.getByText('Recommended lesson 2',{exact:true}).waitFor();
                assert.equal(await section.locator('[aria-busy="true"],.MuiSkeleton-root').count(),0);
                assert.equal(await section.locator('[data-guidance-page]').getAttribute('data-guidance-page'),'1');
                assert.equal(await pager.getByRole('status').textContent(),'Browse items');assert(await next.evaluate(node=>node===document.activeElement));
                assert(Math.abs(await pager.evaluate(node=>node.getBoundingClientRect().top)-top)<1.5,'cached Home transition keeps its footer');
                const fresh=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/me/recommendations'&&new URL(response.url()).searchParams.get('page')==='1');
                release();await (await fresh).finished();
            }finally{release?.();await context.close();}
        });
        for(const width of [1199,1200])await check(`paging retains keyboard focus through loading, failure and shrink at ${width}px`,async()=>{
            const {context,page,state}=await open(width);try{
                await ready(page);state.paging=true;
                let release;state.holdRecommendations=new Promise(resolve=>{release=resolve;});
                await page.reload();
                await page.getByText('No eligible items here. Keep browsing.',{exact:true}).waitFor();
                const pager=page.getByRole('navigation',{name:'Recommendations entries'}),next=pager.getByRole('button',{name:'Next entry'}),previous=pager.getByRole('button',{name:'Previous entry'});
                await page.keyboard.press('Tab');await next.focus();assert(await next.evaluate(n=>n.matches(':focus-visible')));
                await page.keyboard.press('Enter');await pager.getByText('Loading entries…',{exact:true}).waitFor();
                assert(await next.evaluate(n=>n===document.activeElement&&n.matches(':focus-visible')));assert.equal(await previous.getAttribute('aria-disabled'),'false');
                release();await page.getByRole('link',{name:'Open lesson',exact:true}).waitFor();
                assert(await next.evaluate(n=>n===document.activeElement));assert.equal(await next.getAttribute('aria-disabled'),'true');
                await page.keyboard.press('Enter');assert.equal(await pager.getByText('Browse items',{exact:true}).count(),1);
                await previous.click();await pager.getByText('No eligible items',{exact:true}).waitFor();
                state.fail.add('/api/me/recommendations');await next.focus();await page.keyboard.press('Enter');await pager.getByText('Entries could not be loaded.',{exact:true}).waitFor();
                assert(await next.evaluate(n=>n===document.activeElement));assert.equal(await previous.getAttribute('aria-disabled'),'false');
                state.fail.clear();await previous.click();await pager.getByText('No eligible items',{exact:true}).waitFor();
                state.shrink=true;await next.focus();await page.keyboard.press('Enter');await pager.waitFor({state:'detached'});
                assert(await page.getByRole('heading',{name:'Recommendations',exact:true}).evaluate(n=>n===document.activeElement));await page.getByText('No current recommendations.',{exact:true}).waitFor();
                assert.equal(await page.getByRole('link',{name:'Open lesson',exact:true}).count(),0);
                await page.screenshot({path:path.join(dir,`fe33-paging-${width}.png`),fullPage:true});
            }finally{await context.close();}
        });
    } finally { await browser.close(); }
    return result;
};
