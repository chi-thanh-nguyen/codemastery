// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {bindAuthSession} from '../../../shared/api/httpClient';
import {b6ReadMasteryMap,b6ReadAdaptiveGuidance} from './masteryApi';
const c='00000000-0000-4000-8000-000000000001',s='00000000-0000-4000-8000-000000000002',l='00000000-0000-4000-8000-000000000003';
const skill={id:s,name:'Loops',description:null,state:'unknown',prerequisiteSkillIds:[],relatedLessonIds:[l],latestScore:null,latestAssessedAt:null};
const map=()=>({courseId:c,learnerId:c,adaptiveEnabled:false,skills:[skill]});
const guidance=()=>({courseId:c,adaptiveEnabled:false,placementOffered:false,placementQuizId:null,currentRecommendation:null,lessons:[{lessonId:l,unmasteredPrerequisiteSkillIds:[]}]});
let fetcher:ReturnType<typeof vi.fn>,unbind:()=>void;
beforeEach(()=>{vi.stubEnv('VITE_API_BASE_URL','http://localhost:8080');fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);unbind=bindAuthSession({capture:()=>({generation:1,accessToken:'synthetic',expiresAt:performance.now()+10000}),isCurrent:()=>true,invalidate:vi.fn()});});
afterEach(()=>{unbind();vi.unstubAllGlobals();vi.unstubAllEnvs();});
const reply=(v:unknown)=>fetcher.mockResolvedValue(new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}}));
it('reads real map identity, state and related Lesson projection without inventing evidence',async()=>{reply(map());expect(await b6ReadMasteryMap(c,c)).toEqual(map());expect(fetcher.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer synthetic');});
it.each([{courseId:l},{learnerId:l},{skills:[{...skill,state:'skippable'}]},{skills:[{...skill,latestScore:101,latestAssessedAt:'2026-11-29T00:00:00Z'}]},{skills:[{...skill,latestScore:1}]},{skills:[{...skill,prerequisiteSkillIds:[s]}]},{skills:[{...skill,prerequisiteSkillIds:[l]}]},{skills:[skill,skill]},{skills:[{...skill,relatedLessonIds:[l,l]}]}])('rejects invalid map/context %#',async patch=>{reply({...map(),...patch});await expect(b6ReadMasteryMap(c,c)).rejects.toMatchObject({kind:'protocol'});});
it('reads disabled-mode guidance without fabricating a warning',async()=>{reply(guidance());expect(await b6ReadAdaptiveGuidance(c)).toEqual(guidance());});
it.each([{courseId:l},{placementOffered:true},{placementQuizId:s},{lessons:[{lessonId:l,unmasteredPrerequisiteSkillIds:[s]}]},{currentRecommendation:{type:'continue',targetLessonId:l,reason:'Continue',recommendedAt:'2026-11-29T00:00:00Z',targetCompleted:false}},{lessons:[{lessonId:'bad',unmasteredPrerequisiteSkillIds:[]}]}])('rejects contradictory guidance %#',async patch=>{reply({...guidance(),...patch});await expect(b6ReadAdaptiveGuidance(c)).rejects.toMatchObject({kind:'protocol'});});
it('allows authoritative completed remedial review and advisory warning',async()=>{const v={...guidance(),adaptiveEnabled:true,currentRecommendation:{type:'remedial',targetLessonId:l,reason:'Review Basics',recommendedAt:'2026-11-29T00:00:00Z',targetCompleted:true},lessons:[{lessonId:l,unmasteredPrerequisiteSkillIds:[s]}]};reply(v);expect(await b6ReadAdaptiveGuidance(c)).toEqual(v);});

// ---- FE12: route-composed S14 page, hook lifecycle and D8-14/D12-4 semantics over the real CT33 decoders ----
import {act,StrictMode,createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import type {Root} from 'react-dom/client';
import {MemoryRouter,Route,Routes,useLocation,useNavigate} from 'react-router';
import {ThemeProvider} from '@mui/material';
import {describe} from 'vitest';
import {appTheme} from '../../../app/theme/theme';
import {AuthContext} from '../../../app/providers/AuthProvider';
import type {AuthContextValue} from '../../../app/providers/AuthProvider';
import {ApiError} from '../../../shared/types/apiTypes';
import {LiveMasteryMapPage} from '../pages/MasteryMapPage';
import {MasterySnapshotMismatch,reconcileMasteryMap,observeMasteryAssessmentResult,useMasteryMap} from '../hooks/useMasteryMap';
import type {MasteryCourseLessons,MasteryCourseProgress,MasteryMapReaders} from '../types/masteryTypes';

describe('FE12 Mastery Map',()=>{
    Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
    const L='00000000-0000-4000-8000-000000000009',s1='00000000-0000-4000-8000-000000000011',s2='00000000-0000-4000-8000-000000000012',s3='00000000-0000-4000-8000-000000000013';
    const l1='00000000-0000-4000-8000-000000000021',l2='00000000-0000-4000-8000-000000000022';
    const at='2026-11-28T09:30:00Z';
    const liveSkills=(loops='weak')=>[
        {id:s1,name:'Variables',description:'Store values.',state:'mastered',prerequisiteSkillIds:[],relatedLessonIds:[l1],latestScore:90,latestAssessedAt:at},
        {id:s2,name:'Loops',description:null,state:loops,prerequisiteSkillIds:[s1],relatedLessonIds:[l1,l2],latestScore:0,latestAssessedAt:at},
        {id:s3,name:'Functions',description:null,state:'unknown',prerequisiteSkillIds:[s2],relatedLessonIds:[l2],latestScore:null,latestAssessedAt:null}];
    const liveMap=(patch:Record<string,unknown>={})=>({courseId:c,learnerId:L,adaptiveEnabled:true,skills:liveSkills(),...patch});
    const rec={type:'remedial',targetLessonId:l2,reason:'Loops is Weak. Review the loops lesson.',recommendedAt:at,targetCompleted:false};
    const liveGuidance=(patch:Record<string,unknown>={})=>({courseId:c,adaptiveEnabled:true,placementOffered:false,placementQuizId:null,currentRecommendation:rec,lessons:[{lessonId:l1,unmasteredPrerequisiteSkillIds:[]},{lessonId:l2,unmasteredPrerequisiteSkillIds:[s2]}],...patch});
    const course:MasteryCourseLessons={id:c,title:'Intro to Python',syllabus:[{lessons:[{id:l1,title:'Variables and values'},{id:l2,title:'Loops in practice'}]}]};
    const progress:MasteryCourseProgress={courseId:c,lessons:[{lessonId:l1,completed:true,masterySkipped:true},{lessonId:l2,completed:false,masterySkipped:false}]};
    let host:HTMLDivElement,root:Root,auth:AuthContextValue,lifetime:AbortController,generation=100,navigate:ReturnType<typeof useNavigate>,narrow=true;
    let mapBody:()=>unknown,guidanceBody:()=>unknown;
    const readers:MasteryMapReaders={readCourse:vi.fn(),readProgress:vi.fn()};
    const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
    // This existing .ts suite has no JSX transform; the tree mirrors MasteryRoute (remount per navigation and session).
    function Probe(){const location=useLocation();navigate=useNavigate();return h('output',null,location.pathname+location.search);}
    function MapRoute(){const location=useLocation();return h(LiveMasteryMapPage,{key:`${auth.generation}|${auth.user?.id}`,courseId:c,readers});}
    const tree=(path:string)=>h(ThemeProvider,{theme:appTheme},h(AuthContext.Provider,{value:auth},h(MemoryRouter,{initialEntries:[path]},h(Probe),
        h(Routes,null,h(Route,{path:'/courses/:courseId/mastery',element:h(MapRoute)}),h(Route,{path:'*',element:h('p',null,'elsewhere')})))));
    const reenter=async()=>{await act(async()=>navigate('/elsewhere'));await settle();await act(async()=>navigate(`/courses/${c}/mastery`));await settle();};
    const settle=async()=>{for(let i=0;i<6;i++)await act(async()=>{await new Promise(r=>setTimeout(r,0));});};
    async function mount(path=`/courses/${c}/mastery`){await act(async()=>root.render(tree(path)));await settle();}
    const text=()=>host.textContent??'';
    const aside=()=>host.querySelector('aside')?.textContent??'';
    const row=(name:string)=>[...host.querySelectorAll('tbody tr')].find(r=>r.querySelector('th,td')?.textContent===name)!;
    const button=(label:string)=>[...host.querySelectorAll<HTMLElement>('button,a')].find(b=>b.textContent===label);
    const newSession=()=>{generation++;lifetime=new AbortController();auth={user:{id:L,displayName:'Learner',role:'Learner'},generation,isAuthenticated:true,restoring:false,isCurrent:g=>g===generation&&!lifetime.signal.aborted,sessionSignal:lifetime.signal,login:vi.fn(),register:vi.fn(),logout:vi.fn(),rememberProfile:vi.fn(),startPath:'/home',consumeReturn:()=>'/home'};};
    beforeEach(()=>{newSession();narrow=true;mapBody=()=>liveMap();guidanceBody=()=>liveGuidance({lessons:[{lessonId:l1,unmasteredPrerequisiteSkillIds:[]},{lessonId:l2,unmasteredPrerequisiteSkillIds:(mapBody() as ReturnType<typeof liveMap>).skills.some(s=>s.id===s2&&s.state!=='mastered')?[s2]:[]}]});
        fetcher.mockImplementation(async(url:string)=>{const path=new URL(url).pathname;if(path===`/api/courses/${c}/mastery-map`)return json(mapBody());if(path===`/api/courses/${c}/adaptive-guidance`)return json(guidanceBody());return json({},500);});
        vi.mocked(readers.readCourse).mockResolvedValue(course);vi.mocked(readers.readProgress).mockResolvedValue(progress);
        vi.stubGlobal('matchMedia',(query:string)=>({matches:narrow&&query.includes('899.95'),media:query,onchange:null,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){},dispatchEvent:()=>false}));
        vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
        host=document.createElement('div');document.body.append(host);root=createRoot(host);});
    afterEach(async()=>{await act(async()=>{lifetime.abort();root.unmount();});host.remove();vi.mocked(readers.readCourse).mockReset();vi.mocked(readers.readProgress).mockReset();});

    it('joins only server values: titles, statuses, recommendation and scores; null and zero stay distinct',()=>{
        const view=reconcileMasteryMap(c,liveMap() as never,liveGuidance() as never,course,progress);
        expect(view.skills.map(s=>[s.name,s.state,s.latestScore])).toEqual([['Variables','mastered',90],['Loops','weak',0],['Functions','unknown',null]]);
        expect(view.skills[1].relatedLessons).toEqual([{id:l1,title:'Variables and values',progress:'Mastered'},{id:l2,title:'Loops in practice',progress:'Not started'}]);
        expect(view.skills[2].latestAssessedAtLabel).toBeUndefined();expect(view.skills[1].latestAssessedAtLabel).toBeTruthy();
        expect(view.recommendation).toMatchObject({type:'remedial',targetLessonId:l2,targetLessonTitle:'Loops in practice',reason:rec.reason,targetCompleted:false});
        expect(reconcileMasteryMap(c,liveMap() as never,liveGuidance({currentRecommendation:null}) as never,course,progress).recommendation).toBeNull();
    });
    it.each([
        ['adaptive mode differs',liveMap({adaptiveEnabled:false}),liveGuidance(),progress],
        ['progress misses a lesson',liveMap(),liveGuidance(),{...progress,lessons:progress.lessons.slice(0,1)}],
        ['progress for another course',liveMap(),liveGuidance(),{...progress,courseId:L}],
        ['guidance lessons differ',liveMap(),liveGuidance({lessons:[{lessonId:l1,unmasteredPrerequisiteSkillIds:[]}],currentRecommendation:null}),progress],
        ['related lesson outside the syllabus',liveMap({skills:[{...liveSkills()[0],relatedLessonIds:[L]}]}),liveGuidance({lessons:[{lessonId:l1,unmasteredPrerequisiteSkillIds:[]},{lessonId:l2,unmasteredPrerequisiteSkillIds:[]}]}),progress],
        ['warning names an unknown skill',liveMap(),liveGuidance({lessons:[{lessonId:l1,unmasteredPrerequisiteSkillIds:[]},{lessonId:l2,unmasteredPrerequisiteSkillIds:[L]}]}),progress],
        ['warning contradicts a Mastered state',liveMap(),liveGuidance({lessons:[{lessonId:l1,unmasteredPrerequisiteSkillIds:[]},{lessonId:l2,unmasteredPrerequisiteSkillIds:[s1]}]}),progress],
    ])('rejects independent reads that disagree: %s',(_,m,g,p)=>{expect(()=>reconcileMasteryMap(c,m as never,g as never,course,p as MasteryCourseProgress)).toThrow(MasterySnapshotMismatch);});

    it('renders every skill with one of four states, the List view below 900 px, the legend and the mastery statement',async()=>{
        await mount();
        expect(host.querySelector('h1')?.textContent).toBe('Mastery Map');
        expect(host.querySelector('table caption')?.textContent).toBe('Skills in Intro to Python');
        expect(row('Variables').textContent).toContain('Mastered');expect(row('Loops').textContent).toContain('Weak');expect(row('Functions').textContent).toContain('Unknown');
        expect(row('Loops').textContent).toContain('0%');expect(row('Functions').textContent).toContain('—');
        expect(host.querySelector('[aria-label="Mastery states"]')?.textContent).toMatch(/Unknown.*Learning.*Mastered.*Weak/);
        expect(text()).toContain('Mastery states reflect the latest submitted quiz evidence for each skill.');
        expect(text()).not.toMatch(/\d+\s*% mastery|confidence|progress ring/i);
        expect(text()).not.toContain('Updated');
        expect(vi.mocked(readers.readCourse).mock.calls[0][0]).toBe(c);expect(vi.mocked(readers.readProgress).mock.calls[0][0]).toBe(c);
        expect(fetcher.mock.calls.every(([,init])=>init.headers.get('Authorization')==='Bearer synthetic')).toBe(true);
    });
    it('D12-4: only the target Lesson carries Recommended, plus the Next recommended entry; no skill is marked',async()=>{
        await mount();
        expect(aside()).toContain('Next recommended');expect(aside()).toContain('Loops in practice');expect(aside()).toContain(rec.reason);
        expect(row('Loops').textContent).toContain('Loops in practiceRecommended');expect(row('Functions').textContent).toContain('Loops in practiceRecommended');expect(row('Variables').textContent).not.toContain('Recommended');
        expect(row('Loops').querySelector('th,td')?.textContent).toBe('Loops');
        await act(async()=>button('Graph view')!.click());await settle();
        expect([...host.querySelectorAll('.react-flow__node button')].map(b=>b.getAttribute('aria-label'))).toEqual(['Variables, Mastered, 0 prerequisites','Loops, Weak, 1 prerequisite','Functions, Unknown, 1 prerequisite']);
        expect(host.querySelector('.react-flow')?.textContent).not.toMatch(/recommend/i);
        // Next recommended is a native link: plain clicks stay in-app, modified clicks keep the browser default.
        const open=[...host.querySelectorAll<HTMLAnchorElement>('aside a')].find(a=>a.textContent==='Open lesson')!;
        expect(open.getAttribute('href')).toBe(`/courses/${c}/lessons/${l2}`);
        const before=host.querySelector('output')?.textContent,modified=new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true});
        await act(async()=>{open.dispatchEvent(modified);});expect(modified.defaultPrevented).toBe(false);expect(host.querySelector('output')?.textContent).toBe(before);
        await act(async()=>open.click());expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/lessons/${l2}`);
    });
    it('a valid recommendation to an unmapped Lesson remains visible without inferring a recommended skill',()=>{
        const skills=liveSkills().map(s=>({...s,relatedLessonIds:s.relatedLessonIds.filter(id=>id!==l2)}));
        const view=reconcileMasteryMap(c,liveMap({skills}) as never,liveGuidance() as never,course,progress);
        expect(view.recommendation?.targetLessonId).toBe(l2);expect(view.skills.every(s=>s.relatedLessons.every(l=>l.id!==l2))).toBe(true);
    });
    it('a null recommendation shows no entry and no tag; a completed remedial target says so',async()=>{
        guidanceBody=()=>liveGuidance({currentRecommendation:null});await mount();
        expect(text()).not.toContain('Recommended');expect(aside()).not.toContain('Next recommended');
        vi.mocked(readers.readProgress).mockResolvedValue({...progress,lessons:progress.lessons.map(l=>({...l,completed:true}))});guidanceBody=()=>liveGuidance({currentRecommendation:{...rec,targetCompleted:true}});await reenter();
        expect(aside()).toContain("You've completed this lesson. Reviewing it again is still recommended.");
    });
    it('selecting a skill shows meaning, latest score with time, prerequisites and related lessons; Escape clears; ?skill= preselects',async()=>{
        await mount(`/courses/${c}/mastery?skill=${s2.toUpperCase()}`);
        expect(host.querySelector('section[aria-labelledby="skill-'+s2+'-title"] h2')?.textContent).toBe('Loops');expect(aside()).toMatch(/Latest score0% · Nov 28, 2026/);
        expect(aside()).toContain('Variables');expect(aside()).toContain('Mastered · Counted as complete');expect(aside()).toContain('Not started');
        await act(async()=>row('Functions').querySelector('button')!.click());
        expect(aside()).toContain('No quiz result yet');
        await act(async()=>row('Functions').querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
        expect(aside()).toContain('Select a skill to see related lessons and your latest score.');
        await act(async()=>row('Loops').querySelector('button')!.click());
        await act(async()=>host.querySelector<HTMLAnchorElement>(`section[aria-labelledby="skill-${s2}-title"] a[href="/courses/${c}/lessons/${l2}"]`)!.click());
        expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/lessons/${l2}`);
    });
    it('an unknown ?skill= is ignored rather than inventing a selection',async()=>{await mount(`/courses/${c}/mastery?skill=${L}`);expect(aside()).toContain('Select a skill to see related lessons');});
    it('D8-14: only a result return marks changed states; same-page navigation preserves them; leaving clears them',async()=>{
        await mount();expect(text()).not.toContain('Updated');
        mapBody=()=>liveMap({skills:liveSkills('learning')});await reenter();
        expect(text()).not.toContain('Updated');
        observeMasteryAssessmentResult(generation,L,c);
        mapBody=()=>liveMap({skills:liveSkills('mastered')});await reenter();
        expect(row('Loops').textContent).toContain('Updated');expect(row('Variables').textContent).not.toContain('Updated');
        await act(async()=>navigate(`/courses/${c}/mastery?skill=${s2}`));await settle();
        expect(row('Loops').textContent).toContain('Updated');
        await act(async()=>row('Functions').querySelector('button')!.click());await act(async()=>navigate(`/courses/${c}/mastery?skill=${s1}`));await settle();expect(aside()).toContain('Store values.');expect(row('Loops').textContent).toContain('Updated');
        await reenter();expect(text()).not.toContain('Updated');
    });
    it('D8-14: score/time-only result changes do not mark states; no earlier read means no marker',async()=>{
        observeMasteryAssessmentResult(generation,L,c);await mount();expect(text()).not.toContain('Updated');
        observeMasteryAssessmentResult(generation,L,c);mapBody=()=>liveMap({skills:liveSkills().map(s=>s.id===s2?{...s,latestScore:42,latestAssessedAt:'2026-11-30T00:00:00Z'}:s)});
        await reenter();expect(text()).not.toContain('Updated');
    });
    it.each([true,false])('rejects recommendation completion disagreement %s and retains consistent remedial targets',completed=>{
        const p={...progress,lessons:progress.lessons.map(l=>l.lessonId===l2?{...l,completed}:l)};
        expect(()=>reconcileMasteryMap(c,liveMap() as never,liveGuidance({currentRecommendation:{...rec,targetCompleted:!completed}}) as never,course,p)).toThrow(MasterySnapshotMismatch);
        expect(reconcileMasteryMap(c,liveMap() as never,liveGuidance({currentRecommendation:{...rec,targetCompleted:completed}}) as never,course,p).recommendation?.targetCompleted).toBe(completed);
    });
    it('retries contradictory completion once and recovers only from a fresh coherent snapshot',async()=>{
        vi.mocked(readers.readProgress).mockResolvedValueOnce({...progress,lessons:progress.lessons.map(l=>({...l,completed:true}))});
        await mount();expect(readers.readProgress).toHaveBeenCalledTimes(2);expect(row('Loops').textContent).toContain('Loops in practice');
    });
    it('canonicalizes case-insensitive prerequisite UUIDs before graph/detail consumers',()=>{
        const upper='ABCDEF00-0000-4000-8000-000000000011';
        const skills=[{...liveSkills()[0],id:upper},{...liveSkills()[1],prerequisiteSkillIds:[upper.toLowerCase()]}];
        const v=reconcileMasteryMap(c,liveMap({skills}) as never,liveGuidance({lessons:[{lessonId:l1,unmasteredPrerequisiteSkillIds:[]},{lessonId:l2,unmasteredPrerequisiteSkillIds:[]}]}) as never,course,progress);
        expect(v.skills[1].prerequisiteIds).toEqual([upper]);
    });
    it('D8-14: refresh/retry preserves markers through identical reads and failed reads in Strict Mode',async()=>{
        await mount();observeMasteryAssessmentResult(generation,L,c);
        await act(async()=>root.unmount());root=createRoot(host);
        function HookProbe(){const result=useMasteryMap(c,readers);return h('div',null,h('button',{onClick:result.refresh},'Refresh'),result.errorMessage,result.data?.updatedIds.join(','));}
        mapBody=()=>liveMap({skills:liveSkills('mastered')});
        await act(async()=>root.render(h(StrictMode,null,h(AuthContext.Provider,{value:auth},h(HookProbe)))));await settle();
        expect(text()).toContain(s2);await act(async()=>button('Refresh')!.click());await settle();expect(text()).toContain(s2);
        vi.mocked(readers.readProgress).mockRejectedValueOnce(new Error('offline'));await act(async()=>button('Refresh')!.click());await settle();expect(text()).toContain("Couldn't load");
        await act(async()=>button('Refresh')!.click());await settle();expect(text()).toContain(s2);
    });
    it('D8-14: a new session or learner never compares against an earlier session read',async()=>{
        await mount();
        mapBody=()=>liveMap({skills:liveSkills('learning')});newSession();
        await act(async()=>root.render(tree(`/courses/${c}/mastery`)));await settle();
        expect(row('Loops').textContent).toContain('Learning');expect(text()).not.toContain('Updated');
    });
    it('learner identity changes are isolated even if a consumer retains the same generation',async()=>{
        await mount();observeMasteryAssessmentResult(generation,L,c);
        auth={...auth,user:{id:c,displayName:'Other learner',role:'Learner'}};mapBody=()=>liveMap({learnerId:c,skills:liveSkills('mastered')});
        await act(async()=>root.render(tree(`/courses/${c}/mastery`)));await settle();
        expect(row('Loops').textContent).toContain('Mastered');expect(text()).not.toContain('Updated');
    });
    it('a response for a replaced session is never shown; the new session reads again',async()=>{
        let release!:(v:Response)=>void;
        fetcher.mockImplementationOnce(()=>new Promise<Response>(resolve=>{release=resolve;}));
        await act(async()=>root.render(tree(`/courses/${c}/mastery`)));
        mapBody=()=>liveMap({skills:[{...liveSkills()[0],name:'Current session'},...liveSkills().slice(1)]});
        newSession();await act(async()=>root.render(tree(`/courses/${c}/mastery`)));await settle();
        await act(async()=>release(json(liveMap({skills:[{...liveSkills()[0],name:'Old session'},...liveSkills().slice(1)]}))));await settle();
        expect(text()).toContain('Current session');expect(text()).not.toContain('Old session');
    });
    it('reads that disagree get one fresh read, then an explicit retry state',async()=>{
        vi.mocked(readers.readProgress).mockResolvedValueOnce({...progress,lessons:progress.lessons.slice(0,1)});
        await mount();expect(readers.readProgress).toHaveBeenCalledTimes(2);expect(row('Loops')).toBeTruthy();
        vi.mocked(readers.readProgress).mockResolvedValue({...progress,lessons:progress.lessons.slice(0,1)});
        await reenter();
        expect(text()).toContain('The course changed while your map was loading. Try again.');
        vi.mocked(readers.readProgress).mockResolvedValue(progress);
        await act(async()=>button('Try again')!.click());await settle();expect(row('Loops')).toBeTruthy();
    });
    it.each([[403,'Join this course to see your Mastery Map'],[404,'Course not available']])('maps HTTP %s to its page state',async(status,title)=>{
        fetcher.mockImplementation(async()=>json({status},status));await mount();expect(host.querySelector('h1')?.textContent).toBe(title);
    });
    it('protocol failures show a recoverable error without exposing raw messages',async()=>{
        vi.mocked(readers.readCourse).mockRejectedValueOnce(new ApiError('protocol','raw decoder detail'));await mount();
        expect(text()).toContain("Couldn't load your Mastery Map. Try again.");expect(text()).not.toContain('raw decoder detail');
    });
    it('adaptive off: the notice, no recommendation and no offer; empty skill graph: the empty state',async()=>{
        mapBody=()=>liveMap({adaptiveEnabled:false});guidanceBody=()=>liveGuidance({adaptiveEnabled:false,currentRecommendation:null,lessons:[{lessonId:l1,unmasteredPrerequisiteSkillIds:[]},{lessonId:l2,unmasteredPrerequisiteSkillIds:[]}]});
        await mount();expect(text()).toContain('Adaptive guidance is off for this course. Follow the lessons in order.');expect(text()).not.toContain('Recommended');expect(text()).not.toContain('placement diagnostic');
        mapBody=()=>liveMap({skills:[]});guidanceBody=()=>liveGuidance({currentRecommendation:null,lessons:[{lessonId:l1,unmasteredPrerequisiteSkillIds:[]},{lessonId:l2,unmasteredPrerequisiteSkillIds:[]}]});
        await reenter();
        expect(text()).toContain("This course doesn't have a skill map yet");expect(host.querySelector('[aria-label="Mastery states"]')).not.toBeNull();expect(text()).toContain('Mastery states reflect the latest submitted quiz evidence for each skill.');
    });
    it('no learner data: all Unknown with the server diagnostic offer, which opens the live S9 route; skip saves nothing',async()=>{
        mapBody=()=>liveMap({skills:liveSkills().map(s=>({...s,state:'unknown',latestScore:null,latestAssessedAt:null}))});
        guidanceBody=()=>liveGuidance({placementOffered:true,placementQuizId:L,currentRecommendation:null,lessons:[{lessonId:l1,unmasteredPrerequisiteSkillIds:[]},{lessonId:l2,unmasteredPrerequisiteSkillIds:[]}]});
        await mount();expect(text()).toContain('Take a short placement diagnostic');
        const calls=fetcher.mock.calls.length;await act(async()=>button('Skip and start from the beginning')!.click());
        expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/learn`);expect(fetcher.mock.calls.length).toBe(calls);
        await reenter();
        await act(async()=>button('Start diagnostic')!.click());expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/diagnostic`);
    });
    it('the course section control reaches Path and Assessments',async()=>{
        await mount();const sections=host.querySelector('[aria-label="Course sections"]')!;
        expect(sections.tagName).toBe('NAV');
        expect([...sections.querySelectorAll('a')].map(b=>[b.textContent,b.getAttribute('href')])).toEqual([
            ['Path',`/courses/${c}/learn`],['Mastery Map',`/courses/${c}/mastery`],['Assessments',`/courses/${c}/assessments`],
        ]);
        expect(sections.querySelector('[aria-current="page"]')?.textContent).toBe('Mastery Map');
        await act(async()=>[...sections.querySelectorAll('a')].find(b=>b.textContent==='Assessments')!.click());
        expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/assessments`);
    });
    it('wide screens default to the Graph view and keep the List view available',async()=>{narrow=false;await mount();expect(host.querySelector('table')).toBeNull();expect(host.querySelector(`[aria-label="Skill map for Intro to Python"]`)).not.toBeNull();await act(async()=>button('List view')!.click());expect(host.querySelector('table')).not.toBeNull();});
});

it.each(['2026-02-30T12:00:00Z','2026-11-29T12:00:00','2026-11-29T24:00:00Z','2026-13-01T12:00:00Z','not-a-date'])('FE09 rejects invalid recommendation timestamp %s',async recommendedAt=>{
    reply({...guidance(),adaptiveEnabled:true,currentRecommendation:{type:'continue',targetLessonId:l,reason:'Keep going',recommendedAt,targetCompleted:false}});
    await expect(b6ReadAdaptiveGuidance(c)).rejects.toMatchObject({kind:'protocol'});
});
it.each([
    {lessons:[{lessonId:l,unmasteredPrerequisiteSkillIds:[]},{lessonId:l.toUpperCase(),unmasteredPrerequisiteSkillIds:[]}]},
    {lessons:[{lessonId:l,unmasteredPrerequisiteSkillIds:[s,s.toUpperCase()]}]},
    {currentRecommendation:{type:'continue',targetLessonId:l,reason:'Continue',recommendedAt:'2026-11-29T00:00:00Z',targetCompleted:true}},
    {currentRecommendation:{type:'remedial',targetLessonId:s,reason:'Review',recommendedAt:'2026-11-29T00:00:00Z',targetCompleted:false}},
])('FE09 rejects duplicate identities and invalid current-target invariants %#',async patch=>{
    reply({...guidance(),adaptiveEnabled:true,...patch});await expect(b6ReadAdaptiveGuidance(c)).rejects.toMatchObject({kind:'protocol'});
});
it('FE09 guidance accepts case-equivalent Course identities and valid offset/fraction times',async()=>{
    const courseId='abcdefab-cdef-4abc-8def-abcdefabcdef',lessonId='bacdefab-cdef-4abc-8def-abcdefabcdef';
    const body={...guidance(),courseId:courseId.toUpperCase(),adaptiveEnabled:true,lessons:[{lessonId,unmasteredPrerequisiteSkillIds:[]}],currentRecommendation:{type:'continue',targetLessonId:lessonId.toUpperCase(),reason:' Server reason ',recommendedAt:'2024-02-29T23:59:59.123456+07:00',targetCompleted:false}};
    reply(body);expect(await b6ReadAdaptiveGuidance(courseId)).toEqual(body);
});

// FE33: use the real mastery transport and strict decoder, not a mocked hook.
import { b6ListMyRecommendations } from './masteryApi';
const homeRec = { type: 'remedial', targetLessonId: l, reason: '  Review <script>Basics</script> verbatim.  ', recommendedAt: '2026-11-29T00:00:00.123456Z', targetCompleted: true };
const homeRow = { courseId: 'aabbccdd-0000-4000-8000-000000000001', courseTitle: 'Course', recommendation: homeRec, targetLessonTitle: 'Basics' };
const homePage = (patch: Record<string, unknown> = {}) => ({ content: [homeRow], page: 0, size: 20, totalElements: 1, totalPages: 1, ...patch });
it('FE33 reads exactly one learner-scoped page, retains completed Remedial and reason bytes', async () => {
    reply(homePage()); expect(await b6ListMyRecommendations()).toEqual(homePage());
    const url = new URL(fetcher.mock.calls[0][0]); expect(url.pathname).toBe('/api/me/recommendations'); expect(url.search).toBe('?page=0&size=20'); expect(fetcher).toHaveBeenCalledOnce();
});
it('FE33 supports authoritative null rows and empty out-of-range pages', async () => {
    reply(homePage({ content: [{ ...homeRow, recommendation: null, targetLessonTitle: null }] }));
    expect((await b6ListMyRecommendations()).content[0].recommendation).toBeNull();
    reply(homePage({ page: 3, content: [] })); expect((await b6ListMyRecommendations(3)).content).toEqual([]);
});
it.each([
    { page: 1 }, { size: 100 }, { totalPages: 2 }, { totalElements: -1 }, { totalElements: 1.5 }, { totalElements: Number.MAX_SAFE_INTEGER + 1 },
    { content: [] }, { extra: true }, { content: [homeRow, homeRow], totalElements: 2 },
    { content: [homeRow, { ...homeRow, courseId: homeRow.courseId.toUpperCase(), recommendation: null, targetLessonTitle: null }], totalElements: 2 },
    { content: [{ ...homeRow, courseId: 'invalid' }] }, { content: [{ ...homeRow, courseTitle: '' }] },
    { content: [{ ...homeRow, targetLessonTitle: null }] }, { content: [{ ...homeRow, targetLessonTitle: '' }] },
    { content: [{ ...homeRow, recommendation: null }] }, { content: [{ ...homeRow, recommendation: [] }] },
    ...[{ type: 'skip' }, { targetLessonId: 'bad' }, { reason: ' ' }, { targetCompleted: 'true' }, { type: 'continue', targetCompleted: true },
        { recommendedAt: 'yesterday' }, { recommendedAt: '2026-11-29' }, { recommendedAt: '2026-02-30T00:00:00Z' },
        { recommendedAt: '2026-11-29T24:00:00Z' }, { recommendedAt: '2026-11-29T00:00:00+24:00' }, { recommendedAt: '2026-11-29T00:00:00' }, { extra: true }]
        .map(patch => ({ content: [{ ...homeRow, recommendation: { ...homeRec, ...patch } }] })),
])('FE33 rejects malformed identity, pagination, nullable relationship or recommendation %#', async patch => {
    reply(homePage(patch)); await expect(b6ListMyRecommendations()).rejects.toMatchObject({ kind: 'protocol' });
});
it.each([[-1,20],[0,0],[0,101],[.5,20],[Number.MAX_SAFE_INTEGER+1,20]])('FE33 rejects invalid requested page %s/%s before transport', async (p,n) => {
    await expect(b6ListMyRecommendations(p,n)).rejects.toMatchObject({kind:'validation'}); expect(fetcher).not.toHaveBeenCalled();
});
it('FE33 rejects duplicate target identity across different courses', async () => {
    reply(homePage({ content: [homeRow, { ...homeRow, courseId: s }], totalElements: 2 })); await expect(b6ListMyRecommendations()).rejects.toMatchObject({kind:'protocol'});
});
