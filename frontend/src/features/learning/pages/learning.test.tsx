// @vitest-environment jsdom
import {act,StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import type {Root} from 'react-dom/client';
import {MemoryRouter,useLocation} from 'react-router';
import {ThemeProvider} from '@mui/material';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {appTheme} from '../../../app/theme/theme';
import {AuthContext} from '../../../app/providers/AuthProvider';
import type {AuthContextValue} from '../../../app/providers/AuthProvider';
import {ApiError} from '../../../shared/types/apiTypes';
import * as transport from '../../../shared/api/httpClient';
import * as api from '../api/learningApi';
import {LiveDiscussion} from '../../interaction/components/DiscussionPanel';
import {LessonReportAction} from '../../interaction/components/ReportContentDialog';
import * as discussion from '../../interaction/api/discussionApi';
import {LiveLessonPage} from './LessonPage';
import {LiveCourseLearningPage} from './CourseLearningPage';
import {useCourseLearning} from '../hooks/useCourseLearning';
import type {LearningReaders} from '../hooks/useCourseLearning';
import {ExternalVideo,videoTarget} from '../components/LessonContent';
import type {CourseProgress,CourseResume,LearnerLesson} from '../types/learningTypes';
vi.mock('../api/learningApi',async original=>({...await original<typeof import('../api/learningApi')>(),getCourseProgress:vi.fn(),getCourseResume:vi.fn(),getLearnerLesson:vi.fn(),completeCourseLesson:vi.fn(),recordCourseVisit:vi.fn(),b5DownloadMaterialFile:vi.fn(),b8ReadPracticeRecommendation:vi.fn()}));
vi.mock('../../interaction/api/discussionApi',async original=>({...await original<object>(),listLessonDiscussion:vi.fn(),createLessonDiscussionPost:vi.fn(),reportLesson:vi.fn(),reportDiscussionPost:vi.fn()}));
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const c='00000000-0000-4000-8000-000000000001',a='00000000-0000-4000-8000-000000000002',b='00000000-0000-4000-8000-000000000003';
const progress:CourseProgress={courseId:c,title:'Course',membershipStatus:'active',completedLessons:0,totalLessons:2,progressPercentage:0,isComplete:false,nextLessonId:a,lessons:[{lessonId:a,completed:false,masterySkipped:false},{lessonId:b,completed:false,masterySkipped:false}]};
const done:CourseProgress={...progress,completedLessons:1,progressPercentage:50,nextLessonId:b,lessons:[{lessonId:a,completed:true,masterySkipped:true},progress.lessons[1]]};
const course={id:c,title:'Course',description:'Description',instructorId:c,instructorDisplayName:null,prerequisiteDescription:null,syllabus:[{id:c,title:'Chapter',position:2,lessons:[{id:a,title:'First',position:3},{id:b,title:'Second',position:9}]}]};
const lesson:LearnerLesson={id:a,courseId:c,chapterId:c,title:'First',contentMarkdown:'## Actual content\n\n**Body** <script>bad()</script>',materials:[{id:c,title:'Text material',materialType:'text',publicationStatus:'published',textContent:'**Actual text**'},{id:b,title:'Slides',materialType:'file',publicationStatus:'published'}]};
let host:HTMLDivElement,root:Root,auth:AuthContextValue,readers:LearningReaders,generation:number,hook:ReturnType<typeof useCourseLearning>;
const deferred=<T,>()=>{let resolve!:(x:T)=>void;const promise=new Promise<T>(yes=>{resolve=yes;});return{promise,resolve};};
beforeEach(()=>{
    vi.mocked(discussion.listLessonDiscussion).mockResolvedValue({content:[],page:0,size:20,totalElements:0,totalPages:0});
    generation=1;host=document.createElement('div');document.body.append(host);root=createRoot(host);
    auth={user:{id:c,displayName:'Learner',role:'Learner'},generation:1,isAuthenticated:true,restoring:false,isCurrent:g=>g===generation,login:vi.fn(),register:vi.fn(),logout:vi.fn(),rememberProfile:vi.fn(),startPath:'/home',consumeReturn:()=>'/home'};
    readers={readCourse:vi.fn().mockResolvedValue(course),readProjection:vi.fn().mockResolvedValue({adaptiveEnabled:true,placementOffered:false,recommendation:null,skills:[{id:c,name:'Loops',state:'learning',relatedLessonIds:[a]},{id:b,name:'Basics',state:'unknown',relatedLessonIds:[]}],lessons:[{lessonId:a,unmasteredPrerequisiteSkillIds:[b]},{lessonId:b,unmasteredPrerequisiteSkillIds:[]}]})};
    vi.mocked(api.b8ReadPracticeRecommendation).mockImplementation(async(courseId,lessonId)=>({courseId,lessonId,adaptiveEnabled:true,recommendation:null}));
    vi.mocked(api.getCourseProgress).mockResolvedValue(progress);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:a});vi.mocked(api.getLearnerLesson).mockResolvedValue(lesson);
    vi.mocked(api.completeCourseLesson).mockResolvedValue(done);vi.mocked(api.recordCourseVisit).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:a});vi.mocked(api.b5DownloadMaterialFile).mockResolvedValue({blob:new Blob(['%PDF'],{type:'application/pdf'}),filename:'server.pdf'});
    vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}});URL.createObjectURL=vi.fn(()=> 'blob:synthetic');URL.revokeObjectURL=vi.fn();vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();document.body.innerHTML='';vi.restoreAllMocks();vi.resetAllMocks();vi.unstubAllGlobals();});
function Destination(){return <output data-testid="destination">{useLocation().pathname}</output>;}
async function mount(element=<LiveLessonPage courseId={c} lessonId={a} readers={readers}/>){await act(async()=>root.render(<StrictMode><ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}><MemoryRouter>{element}<Destination/></MemoryRouter></AuthContext.Provider></ThemeProvider></StrictMode>));}
const button=(name:string)=>[...document.querySelectorAll<HTMLButtonElement>('button, a')].find(x=>(x.getAttribute('aria-label') ?? x.textContent)===name)!;
async function click(name:string){await act(async()=>button(name).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));}
function Hook(){hook=useCourseLearning(c,readers);return <span>{hook.progress?.completedLessons}</span>;}
it('renders real Markdown/text in order, skill states and advisory prerequisites; visits only committed content once in StrictMode',async()=>{
    vi.mocked(api.recordCourseVisit).mockImplementation(async()=>{expect(host.querySelector('strong')?.textContent).toBe('Body');expect(host.textContent).toContain('Actual text');return{courseId:c,resumeLessonId:a,nextLessonId:a};});
    await mount();expect(host.querySelector('script')).toBeNull();expect(host.textContent).toContain('<script>bad()</script>');expect(host.textContent).toContain('Loops');expect(host.textContent).toContain('Learning');expect(host.textContent).toContain("You haven't mastered Basics");expect(button('Mark as complete').disabled).toBe(false);expect(api.recordCourseVisit).toHaveBeenCalledOnce();expect(api.completeCourseLesson).not.toHaveBeenCalled();
    expect(host.textContent!.indexOf('Text material')).toBeLessThan(host.textContent!.indexOf('Slides'));expect(button('Download Text material')).toBeUndefined();
});
it('protected PDF uses current-session ownership and releases the object URL',async()=>{await mount();await click('Download Slides');expect(api.b5DownloadMaterialFile).toHaveBeenCalledWith(c,a,b,expect.objectContaining({signal:expect.any(AbortSignal),isCurrent:expect.any(Function)}));expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:synthetic');});
it('session replacement before a pending download settles cannot create a URL',async()=>{const slow=deferred<Awaited<ReturnType<typeof api.b5DownloadMaterialFile>>>();vi.mocked(api.b5DownloadMaterialFile).mockReturnValue(slow.promise);await mount();await click('Download Slides');generation=2;await act(async()=>slow.resolve({blob:new Blob(['pdf']),filename:'old.pdf'}));expect(URL.createObjectURL).not.toHaveBeenCalled();});
it('duplicate completion is synchronously admitted once, preserves skip and reconciles progress/resume',async()=>{
    const slow=deferred<CourseProgress>();vi.mocked(api.completeCourseLesson).mockReturnValue(slow.promise);await mount(<Hook/>);
    let first!:Promise<void>;await act(async()=>{first=hook.markComplete(a);void hook.markComplete(a);});expect(api.completeCourseLesson).toHaveBeenCalledOnce();expect(hook.progress?.completedLessons).toBe(0);
    vi.mocked(api.getCourseProgress).mockResolvedValue(done);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:b});await act(async()=>{slow.resolve(done);await first;});expect(hook.progress?.lessons[0].masterySkipped).toBe(true);expect(hook.resume?.nextLessonId).toBe(b);await act(async()=>hook.markComplete(a));expect(api.completeCourseLesson).toHaveBeenCalledOnce();
});
it('failed completion leaves explicit retry enabled with no optimistic progress',async()=>{vi.mocked(api.completeCourseLesson).mockRejectedValueOnce(new ApiError('network','failure'));await mount();await click('Mark as complete');expect(host.textContent).toContain("Couldn't save");expect(button('Mark as complete').disabled).toBe(false);expect(host.textContent).not.toContain('Lesson completed');vi.mocked(api.getCourseProgress).mockResolvedValue(done);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:b});await click('Mark as complete');expect(api.completeCourseLesson).toHaveBeenCalledTimes(2);expect(host.textContent).toContain('Counted as complete');});
it('stale generation callbacks cannot start completion before a rerender',async()=>{await mount(<Hook/>);generation=2;await act(async()=>hook.markComplete(a));expect(api.completeCourseLesson).not.toHaveBeenCalled();});
it('Lesson retry actually retries the failed Lesson read and records no failed visit',async()=>{vi.mocked(api.getLearnerLesson).mockRejectedValueOnce(new ApiError('http','failed',503)).mockRejectedValueOnce(new ApiError('http','failed',503));await mount();expect(api.recordCourseVisit).not.toHaveBeenCalled();await click('Try again');expect(host.textContent).toContain('Actual text');expect(api.recordCourseVisit).toHaveBeenCalledOnce();});
it.each([403,404])('Lesson refusal %s never records visit or renders content',async status=>{vi.mocked(api.getLearnerLesson).mockRejectedValue(new ApiError('http','safe',status));await mount();expect(host.textContent).toContain(status===403?'Rejoin the course':'Lesson not available');expect(api.recordCourseVisit).not.toHaveBeenCalled();expect(host.textContent).not.toContain('Actual text');});
it('missing syllabus identity does not invent Lesson position or visit',async()=>{readers.readCourse=vi.fn().mockResolvedValue({...course,syllabus:[]});vi.mocked(api.getCourseProgress).mockResolvedValue({...progress,totalLessons:0,lessons:[],nextLessonId:null});vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:null});await mount();expect(host.textContent).toContain('Course content changed');expect(api.recordCourseVisit).not.toHaveBeenCalled();});
it.each(['Start course','Continue course','Resume'])('F4 exact primary %s derives from server facts',async label=>{if(label==='Continue course'){vi.mocked(api.getCourseProgress).mockResolvedValue(done);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:b});}if(label==='Resume')vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:a});await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);expect(button(label)).toBeTruthy();});
it('completed course offers no primary destination even when the stored resume remains',async()=>{vi.mocked(api.getCourseProgress).mockResolvedValue({...done,completedLessons:2,progressPercentage:100,isComplete:true,nextLessonId:null,lessons:done.lessons.map(l=>({...l,completed:true}))});vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:null});await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);expect(host.textContent).toContain("You've completed every lesson");expect(button('Resume')).toBeUndefined();expect(button('Start course')).toBeUndefined();});
it.each(['https://www.youtube.com/watch?v=id','https://www.youtube-nocookie.com/embed/id?autoplay=1','https://www.youtube-nocookie.com/embed/id#x','https://www.youtube-nocookie.com:443/embed/id','https://www.youtube-nocookie.com/embed/%61','https://www.youtube-nocookie.com/embed/id\n'])('rejects noncanonical video URL %s',url=>expect(videoTarget(url)).toBeNull());
it('video exposes a native lazy player without a load step and preserves exact safe attributes',async()=>{vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockReturnValue({width:640,height:360} as DOMRect);await mount(<ExternalVideo title="Lecture" url="https://www.youtube-nocookie.com/embed/id"/>);expect(button('Load external video (YouTube)')).toBeUndefined();const frame=host.querySelector('iframe')!;expect(frame.getAttribute('loading')).toBe('lazy');expect(frame.src).not.toContain('autoplay');expect(frame.src).toBe('https://www.youtube-nocookie.com/embed/id');expect(frame.getAttribute('allow')).toBe('encrypted-media; fullscreen');expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');expect(frame.title).toBe('Lecture');expect(api.completeCourseLesson).not.toHaveBeenCalled();});
it('small video keeps safe watch fallback without an undersized iframe',async()=>{vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockReturnValue({width:300,height:169} as DOMRect);await mount(<ExternalVideo title="Lecture" url="https://www.youtube-nocookie.com/embed/id"/>);expect(host.querySelector('iframe')).toBeNull();expect(button('Load external video (YouTube)')).toBeUndefined();expect(host.querySelector('a')?.href).toBe('https://www.youtube.com/watch?v=id');});

it('refresh revokes mutation eligibility synchronously before React commits',async()=>{await mount(<Hook/>);const old=hook;await act(async()=>{old.refresh();await old.markComplete(a);});expect(api.completeCourseLesson).not.toHaveBeenCalled();});
it('a delayed pre-refresh read cannot overwrite the latest workspace',async()=>{await mount(<Hook/>);const slow=deferred<CourseProgress>();vi.mocked(api.getCourseProgress).mockReturnValueOnce(slow.promise);await act(async()=>hook.refresh());vi.mocked(api.getCourseProgress).mockResolvedValue(done);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:b});await act(async()=>hook.refresh());await act(async()=>slow.resolve(progress));expect(hook.progress?.completedLessons).toBe(1);});
it('failed visits remain silent and are never automatically retried',async()=>{vi.mocked(api.recordCourseVisit).mockRejectedValue(new ApiError('network','secret failure'));await mount();expect(api.recordCourseVisit).toHaveBeenCalledOnce();expect(host.textContent).not.toContain('secret failure');await act(async()=>Promise.resolve());expect(api.recordCourseVisit).toHaveBeenCalledOnce();});
it('real unmount/revisit records a fresh visit, without global suppression',async()=>{await mount();await act(async()=>root.unmount());root=createRoot(host);await mount();expect(api.recordCourseVisit).toHaveBeenCalledTimes(2);});
it('unmount cancels pending completion and ignores its late result',async()=>{const slow=deferred<CourseProgress>();vi.mocked(api.completeCourseLesson).mockReturnValue(slow.promise);await mount(<Hook/>);let pending!:Promise<void>;await act(async()=>{pending=hook.markComplete(a);});const opts=vi.mocked(api.completeCourseLesson).mock.calls[0][2]!;await act(async()=>root.unmount());root=createRoot(host);expect(opts.signal?.aborted).toBe(true);await act(async()=>{slow.resolve(done);await pending;});expect(host.textContent).toBe('');});
it('unavailable skill read is retryable and never blocks admitted Lesson content',async()=>{vi.mocked(readers.readProjection).mockRejectedValueOnce(new ApiError('network','failed'));await mount();expect(host.textContent).toContain('Actual text');expect(button('Mark as complete').disabled).toBe(false);await click('Try again');expect(host.textContent).toContain('Loops');});
it('wrong-Course projection Lesson IDs are excluded with advisory recovery',async()=>{vi.mocked(readers.readProjection).mockResolvedValue({adaptiveEnabled:true,placementOffered:false,recommendation:null,skills:[{id:c,name:'Foreign',state:'mastered',relatedLessonIds:[c]}],lessons:[]});await mount();expect(host.textContent).not.toContain('Foreign');expect(host.textContent).toContain("Couldn't load course skills");expect(button('Mark as complete').disabled).toBe(false);});

it('keyboard completion transfers lost focus to the final status without adding an undo',async()=>{await mount();vi.mocked(api.getCourseProgress).mockResolvedValue(done);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:b});button('Mark as complete').focus();await click('Mark as complete');expect(document.activeElement?.textContent).toContain('Counted as complete');expect(button('Mark as complete')).toBeUndefined();});

it('acknowledged completion stays final when reconciliation fails and offers a read-only recovery',async()=>{
    await mount();vi.mocked(api.getCourseProgress).mockRejectedValueOnce(new ApiError('network','read failed'));
    await click('Mark as complete');expect(host.textContent).toContain('Completion saved.');expect(host.textContent).toContain('Counted as complete');expect(button('Mark as complete')).toBeUndefined();
    vi.mocked(api.getCourseProgress).mockResolvedValue(done);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:b});await click('Refresh progress');
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();expect(api.recordCourseVisit).toHaveBeenCalledOnce();expect(host.textContent).not.toContain('Completion saved.');
});
it('empty published Course has no misleading primary action',async()=>{
    readers.readCourse=vi.fn().mockResolvedValue({...course,syllabus:[]});vi.mocked(api.getCourseProgress).mockResolvedValue({...progress,lessons:[],totalLessons:0,nextLessonId:null});
    vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:null});await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);
    expect(host.textContent).toContain('No lessons published yet');expect(button('Start course')).toBeUndefined();expect(button('Resume')).toBeUndefined();
});

// Snapshot capture and transport settlement are independent. Both GETs remain
// individually coherent; neither operation promises the other operation's version.
const allDone:CourseProgress={...done,completedLessons:2,progressPercentage:100,isComplete:true,nextLessonId:null,lessons:done.lessons.map(l=>({...l,completed:true}))};
const capturedRead=<T,>()=>{
    const pending=deferred<T>();let captured:{value:T}|undefined;
    return {promise:pending.promise,capture:(value:T)=>{captured={value};},settle:()=>{if(!captured)throw new Error('Snapshot must be captured before transport settles');pending.resolve(captured.value);}};
};
const snapshotCases=([false,true] as const).flatMap(newerProgress=>([false,true] as const).flatMap(stored=>(['progress-first','resume-first'] as const).map(settlement=>({newerProgress,stored,settlement}))));
it.each(snapshotCases)('S7 concurrent completion: newer progress=$newerProgress, stored=$stored, $settlement',async({newerProgress,stored,settlement})=>{
    const capturedProgress=newerProgress?done:progress;
    const capturedResume:CourseResume={courseId:c,resumeLessonId:stored?(newerProgress?a:b):null,nextLessonId:newerProgress?a:b};
    const p=capturedRead<CourseProgress>(),r=capturedRead<CourseResume>();
    vi.mocked(api.getCourseProgress).mockReturnValue(p.promise);vi.mocked(api.getCourseResume).mockReturnValue(r.promise);
    await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);
    let server=progress;
    const captureProgress=()=>p.capture(server),captureResume=()=>r.capture({...capturedResume,nextLessonId:server.nextLessonId});
    (newerProgress?captureResume:captureProgress)(); // older operation's snapshot
    server=done; // another tab commits A before the other operation captures
    (newerProgress?captureProgress:captureResume)();
    const settleProgress=()=>act(async()=>p.settle()),settleResume=()=>act(async()=>r.settle());
    await(settlement==='progress-first'?settleProgress():settleResume());
    expect(button('Start course')).toBeUndefined();expect(button('Continue course')).toBeUndefined();expect(button('Resume')).toBeUndefined();
    await(settlement==='progress-first'?settleResume():settleProgress());
    const label=stored?'Resume':newerProgress?'Continue course':'Start course';
    expect(host.textContent).toContain(newerProgress?'1 of 2 lessons · 50%':'0 of 2 lessons · 0%');
    expect(host.textContent).not.toContain("Couldn't load course");expect(button(label)).toBeTruthy();
    await click(label);
    expect(host.querySelector('[data-testid="destination"]')?.textContent).toBe(`/courses/${c}/lessons/${capturedResume.resumeLessonId??capturedProgress.nextLessonId}`);
    expect(api.getCourseProgress).toHaveBeenCalledTimes(2);expect(api.getCourseResume).toHaveBeenCalledTimes(2); // StrictMode probe, no retry
    expect(readers.readCourse).toHaveBeenCalledTimes(2);expect(api.completeCourseLesson).not.toHaveBeenCalled();expect(api.recordCourseVisit).not.toHaveBeenCalled();
});
it.each([null,b])('S7 completed progress owns the terminal state despite older resume next=%s',async nextLessonId=>{
    vi.mocked(api.getCourseProgress).mockResolvedValue(allDone);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId});
    await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);
    expect(host.textContent).toContain('2 of 2 lessons · 100%');expect(host.textContent).toContain("You've completed every lesson");
    for(const label of ['Resume','Continue course','Start course'])expect(button(label)).toBeUndefined();
    expect(api.getCourseProgress).toHaveBeenCalledTimes(2);expect(api.getCourseResume).toHaveBeenCalledTimes(2);
});
it('S7 older incomplete progress still supplies canonical fallback when newer resume has no next',async()=>{
    vi.mocked(api.getCourseProgress).mockResolvedValue(done);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:null});
    await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);await click('Continue course');
    expect(host.textContent).toContain('1 of 2 lessons · 50%');expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/lessons/${b}`);
});
it.each(snapshotCases)('S8 acknowledged completion: newer progress=$newerProgress, stored=$stored, $settlement',async({newerProgress,stored,settlement})=>{
    await mount();const p=capturedRead<CourseProgress>(),r=capturedRead<CourseResume>();
    vi.mocked(api.getCourseProgress).mockReturnValue(p.promise);vi.mocked(api.getCourseResume).mockReturnValue(r.promise);
    await click('Mark as complete');expect(host.textContent).toContain('Counted as complete');expect(button('Mark as complete')).toBeUndefined();
    const capturedResume:CourseResume={courseId:c,resumeLessonId:stored?a:null,nextLessonId:newerProgress?b:null};
    let server=done;
    const captureProgress=()=>p.capture(server),captureResume=()=>r.capture({...capturedResume,nextLessonId:server.nextLessonId});
    (newerProgress?captureResume:captureProgress)();
    server=allDone; // another tab completes B while the acknowledged A stays final
    (newerProgress?captureProgress:captureResume)();
    const settleProgress=()=>act(async()=>p.settle()),settleResume=()=>act(async()=>r.settle());
    await(settlement==='progress-first'?settleProgress():settleResume());
    await(settlement==='progress-first'?settleResume():settleProgress());
    expect(host.textContent).toContain('Counted as complete');expect(host.textContent).not.toContain("Couldn't refresh progress");expect(button('Refresh progress')).toBeUndefined();
    expect(button('Mark as complete')).toBeUndefined();
    const next=host.querySelector<HTMLButtonElement>('button[aria-label="Next lesson"]')!;
    expect(next.disabled).toBe(newerProgress);
    if(!newerProgress){await act(async()=>next.click());expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/lessons/${b}`);}
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();expect(api.getCourseProgress).toHaveBeenCalledTimes(3);expect(api.getCourseResume).toHaveBeenCalledTimes(3);expect(readers.readCourse).toHaveBeenCalledTimes(3);expect(api.recordCourseVisit).toHaveBeenCalledOnce();
});
it.each(['wrong-progress-course','wrong-resume-course','foreign-resume','foreign-next','hidden-lesson','reordered-lessons'] as const)('S7 rejects incompatible identity/publication: %s',async scenario=>{
    if(scenario==='wrong-progress-course')vi.mocked(api.getCourseProgress).mockResolvedValue({...progress,courseId:b});
    if(scenario==='wrong-resume-course')vi.mocked(api.getCourseResume).mockResolvedValue({courseId:b,resumeLessonId:null,nextLessonId:a});
    if(scenario==='foreign-resume')vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:c,nextLessonId:a});
    if(scenario==='foreign-next')vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:c});
    if(scenario==='hidden-lesson')vi.mocked(readers.readCourse).mockResolvedValue({...course,syllabus:[{...course.syllabus[0],lessons:[course.syllabus[0].lessons[1]]}]});
    if(scenario==='reordered-lessons')vi.mocked(readers.readCourse).mockResolvedValue({...course,syllabus:[{...course.syllabus[0],lessons:course.syllabus[0].lessons.map((l,i)=>({...l,position:10-i}))}]});
    await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);
    expect(host.textContent).toContain("Couldn't load course");expect(button('Start course')).toBeUndefined();expect(button('Resume')).toBeUndefined();
    expect(api.getCourseProgress).toHaveBeenCalledTimes(2);expect(api.getCourseResume).toHaveBeenCalledTimes(2);expect(api.completeCourseLesson).not.toHaveBeenCalled();
    // Explicit read recovery admits a later coherent publication without mutation.
    vi.mocked(readers.readCourse).mockResolvedValue(course);vi.mocked(api.getCourseProgress).mockResolvedValue(progress);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:a});
    await click('Try again');expect(button('Start course')).toBeTruthy();expect(api.getCourseProgress).toHaveBeenCalledTimes(3);expect(api.getCourseResume).toHaveBeenCalledTimes(3);
});
it('S8 stale hidden resume reference keeps acknowledgement final until deliberate coherent reload',async()=>{
    await mount();vi.mocked(api.getCourseProgress).mockResolvedValue(done);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:c,nextLessonId:b});
    await click('Mark as complete');expect(host.textContent).toContain('Counted as complete');expect(host.textContent).toContain("Couldn't refresh progress");expect(button('Mark as complete')).toBeUndefined();
    const hidden={...course,syllabus:[{...course.syllabus[0],lessons:[course.syllabus[0].lessons[0]]}]};
    vi.mocked(readers.readCourse).mockResolvedValue(hidden);vi.mocked(api.getCourseProgress).mockResolvedValue({...allDone,totalLessons:1,completedLessons:1,lessons:[done.lessons[0]]});vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:null});
    await click('Refresh progress');expect(host.textContent).toContain('Counted as complete');expect(host.textContent).not.toContain("Couldn't refresh progress");expect(host.querySelector<HTMLButtonElement>('button[aria-label="Next lesson"]')?.disabled).toBe(true);
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();expect(api.getCourseProgress).toHaveBeenCalledTimes(4);expect(api.getCourseResume).toHaveBeenCalledTimes(4);expect(api.recordCourseVisit).toHaveBeenCalledOnce();
});
it.each(['route','session'] as const)('S7 ignores both pending snapshots after %s replacement',async replacement=>{
    const p=deferred<CourseProgress>(),r=deferred<CourseResume>();vi.mocked(api.getCourseProgress).mockReturnValue(p.promise);vi.mocked(api.getCourseResume).mockReturnValue(r.promise);
    await mount(<LiveCourseLearningPage key="old" courseId={c} readers={readers}/>);
    const oldOptions=vi.mocked(api.getCourseProgress).mock.calls.at(-1)![1]!;
    if(replacement==='session'){generation=2;auth={...auth,generation:2};}
    const replacementCourse=replacement==='route'?'00000000-0000-4000-8000-000000000004':c;
    vi.mocked(readers.readCourse).mockResolvedValue({...course,id:replacementCourse});
    vi.mocked(api.getCourseProgress).mockResolvedValue({...done,courseId:replacementCourse});vi.mocked(api.getCourseResume).mockResolvedValue({courseId:replacementCourse,resumeLessonId:null,nextLessonId:a});
    await mount(<LiveCourseLearningPage key={replacement==='route'?'new':'old'} courseId={replacementCourse} readers={readers}/>);
    expect(oldOptions.signal?.aborted).toBe(true);expect(oldOptions.isCurrent?.()).toBe(false);
    await act(async()=>{r.resolve({courseId:c,resumeLessonId:b,nextLessonId:b});p.resolve(progress);});
    expect(host.textContent).toContain('1 of 2 lessons · 50%');await click('Continue course');expect(host.querySelector('output')?.textContent).toBe(`/courses/${replacementCourse}/lessons/${b}`);
    expect(api.getCourseProgress).toHaveBeenCalledTimes(replacement==='route'?4:3);expect(api.completeCourseLesson).not.toHaveBeenCalled();
});
it.each(['route','session'] as const)('S8 cancels post-ack reconciliation after %s replacement',async replacement=>{
    await mount(<LiveLessonPage key="old" courseId={c} lessonId={a} readers={readers}/>);
    const p=deferred<CourseProgress>(),r=deferred<CourseResume>();vi.mocked(api.getCourseProgress).mockReturnValue(p.promise);vi.mocked(api.getCourseResume).mockReturnValue(r.promise);
    await click('Mark as complete');const oldOptions=vi.mocked(api.getCourseProgress).mock.calls.at(-1)![1]!;
    if(replacement==='session'){generation=2;auth={...auth,generation:2};}
    vi.mocked(api.getCourseProgress).mockResolvedValue(progress);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:b});
    const replacementLesson=replacement==='route'?b:a;
    vi.mocked(api.getLearnerLesson).mockResolvedValue({...lesson,id:replacementLesson,title:'Replacement lesson'});
    await mount(<LiveLessonPage key={replacement==='route'?'new':'old'} courseId={c} lessonId={replacementLesson} readers={readers}/>);
    expect(oldOptions.signal?.aborted).toBe(true);expect(oldOptions.isCurrent?.()).toBe(false);
    await act(async()=>{p.resolve(allDone);r.resolve({courseId:c,resumeLessonId:a,nextLessonId:null});});
    expect(button('Mark as complete')).toBeTruthy();expect(host.textContent).not.toContain('Counted as complete');expect(host.textContent).not.toContain("Couldn't refresh progress");
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();expect(api.getCourseProgress).toHaveBeenCalledTimes(replacement==='route'?5:4);expect(api.getCourseResume).toHaveBeenCalledTimes(replacement==='route'?5:4);
});

it('FE13 mounts decoded Q&A and Report lesson aside only after FE08 admits and renders Lesson content', async () => {
    const pending = deferred<LearnerLesson>(); vi.mocked(api.getLearnerLesson).mockReturnValue(pending.promise);
    await mount(<LiveLessonPage courseId={c} lessonId={a} readers={readers} discussion={admitted => <LiveDiscussion courseId={c} lessonId={admitted.id} lessonTitle={admitted.title}/>} reportAction={<LessonReportAction courseId={c} lessonId={a}/>}/>);
    expect(discussion.listLessonDiscussion).not.toHaveBeenCalled();
    await act(async()=>pending.resolve(lesson));
    expect(host.textContent).toContain('Questions'); expect(host.textContent).toContain('Ask the first question about this lesson.');
    expect(host.querySelector('aside')?.textContent).toContain('Report lesson'); expect(host.textContent).toContain('Actual text');
    expect(button('Mark as complete').disabled).toBe(false); expect(api.recordCourseVisit).toHaveBeenCalledOnce();
});
it('FE13 discussion failure is isolated from valid FE08 content, visit, completion and protected download', async () => {
    vi.mocked(discussion.listLessonDiscussion).mockRejectedValue(new ApiError('http','Q&A unavailable',404));
    await mount(<LiveLessonPage courseId={c} lessonId={a} readers={readers} discussion={<LiveDiscussion courseId={c} lessonId={a} lessonTitle="First"/>}/>);
    expect(host.textContent).toContain('Q&A unavailable'); expect(host.textContent).toContain('Actual text');
    expect(button('Mark as complete').disabled).toBe(false); await click('Download Slides'); expect(api.b5DownloadMaterialFile).toHaveBeenCalledOnce();
    expect(api.recordCourseVisit).toHaveBeenCalledOnce();
});
it('FE12 handoffs: the path reaches the live Mastery Map and each prerequisite warning name opens it with that skill selected',async()=>{
    await mount();const warning=host.querySelector<HTMLAnchorElement>(`a[href="/courses/${c}/mastery?skill=${b}"]`);
    expect(warning?.textContent).toBe('Basics');expect(warning?.closest('[role="alert"]')?.textContent).toContain("You haven't mastered Basics yet.");
    await act(async()=>root.unmount());root=createRoot(host);
    await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);
    expect(host.querySelector(`a[href="/courses/${c}/mastery"]`)?.textContent).toBe('Mastery Map');
    const mapLink=[...host.querySelectorAll<HTMLAnchorElement>(`a[href="/courses/${c}/mastery"]`)].find(a=>a.textContent==='Open Mastery Map');expect(mapLink).toBeTruthy();await act(async()=>mapLink!.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,button:0})));expect(host.querySelector('[data-testid="destination"]')?.textContent).toBe(`/courses/${c}/mastery`);
});

// FE09: deterministic ownership/recovery and rendered S7/S8 witnesses.
import type {LearningProjection,RecommendedPractice} from '../types/learningTypes';
const advice=(patch:Partial<LearningProjection>={}):LearningProjection=>({adaptiveEnabled:true,placementOffered:false,
    recommendation:{kind:'continue',lessonId:b,reason:'  Follow the server <reason>  ',recommendedAt:'2026-11-29T10:00:00Z',targetCompleted:false},
    skills:[{id:c,name:'Loops',state:'learning',relatedLessonIds:[a,b]},{id:b,name:'Basics',state:'unknown',relatedLessonIds:[]}],
    lessons:[{lessonId:a,unmasteredPrerequisiteSkillIds:[b]},{lessonId:b,unmasteredPrerequisiteSkillIds:[]}],...patch});
const practiceRec:RecommendedPractice={quizId:c,quizTitle:'Server-selected Quiz',difficulty:'medium',targetDifficulty:'medium',fallback:false,skillId:c,skillName:'Loops',skillState:'learning',reason:'  Practice <reason> from backend  '};
function enablePractice(){vi.mocked(api.b8ReadPracticeRecommendation).mockImplementation(async(courseId,lessonId)=>({courseId,lessonId,adaptiveEnabled:true,recommendation:practiceRec}));}
function AdviceHook({courseId=c,lessonId}:{courseId?:string;lessonId?:string}){hook=useCourseLearning(courseId,readers,lessonId);return <span>{hook.practice?.quizTitle}</span>;}
it.each(['course','lesson'])('FE09 %s uses the server target, title, reason, neutral level and real intro href without starting',async page=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());enablePractice();
    await mount(page==='course'?<LiveCourseLearningPage courseId={c} readers={readers}/>:<LiveLessonPage courseId={c} lessonId={a} readers={readers}/>);
    expect(api.b8ReadPracticeRecommendation).toHaveBeenLastCalledWith(c,page==='course'?b:a,expect.objectContaining({isCurrent:expect.any(Function)}));
    expect(host.textContent).toContain('Second');expect(host.textContent).toContain(advice().recommendation!.reason);
    await click('Next entry');
    const link=host.querySelector<HTMLAnchorElement>('a[href$="/quizzes/'+c+'"]');expect(link?.textContent).toContain('Start practice');
    expect(host.textContent).toContain('Server-selected Quiz');expect(host.textContent).toContain(practiceRec.reason);expect(host.querySelector('[data-tone="neutral"]')?.textContent).toBe('Medium');
    expect(host.textContent).toContain('Mastery states reflect the latest submitted quiz evidence for each skill.');expect(host.querySelector('reason')).toBeNull();expect(api.completeCourseLesson).not.toHaveBeenCalled();
    await act(async()=>link!.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/quizzes/${c}`);
});
it('FE09 practice fallback uses progress.nextLessonId rather than independent resume.nextLessonId',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice({recommendation:null}));vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:b,nextLessonId:b});
    await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);expect(api.b8ReadPracticeRecommendation).toHaveBeenLastCalledWith(c,a,expect.anything());
});
it('FE09 completed Remedial review survives complete progress and displays exact explanation on S7/S8',async()=>{
    const complete={...done,completedLessons:2,progressPercentage:100,isComplete:true,nextLessonId:null,lessons:done.lessons.map(l=>({...l,completed:true}))};
    vi.mocked(api.getCourseProgress).mockResolvedValue(complete);vi.mocked(readers.readProjection).mockResolvedValue(advice({recommendation:{...advice().recommendation!,kind:'remedial',lessonId:a,targetCompleted:true}}));
    await mount();expect(host.textContent).toContain('Recommended review.');expect(host.textContent).toContain("You've completed this lesson. Reviewing it again is still recommended.");expect(host.textContent).toContain('Mastered · Counted as complete');
    expect(button('Mark as complete')).toBeUndefined();expect(host.querySelector('a[href$="/lessons/'+a+'"]')).not.toBeNull();
    await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);expect(host.textContent).toContain('Remedial');expect(host.textContent).toContain("You've completed this lesson. Reviewing it again is still recommended.");expect(api.b8ReadPracticeRecommendation).toHaveBeenLastCalledWith(c,a,expect.anything());
});
it.each(['foreign-target','completed-continue','completed-flag-mismatch','missing-lessons','duplicate-lessons'])('FE09 contradictory %s hides all advice with canonical content and recoverable reads',async bad=>{
    const p=advice();if(bad==='foreign-target')p.recommendation!.lessonId=c;
    if(bad==='completed-continue'||bad==='completed-flag-mismatch'){vi.mocked(api.getCourseProgress).mockResolvedValue(done);p.recommendation!.lessonId=a;}
    if(bad==='missing-lessons')p.lessons=[];if(bad==='duplicate-lessons')p.lessons=[p.lessons[0],p.lessons[0]];
    vi.mocked(readers.readProjection).mockResolvedValue(p);await mount();expect(host.textContent).toContain('Actual text');expect(host.textContent).toContain("Couldn't load course skills");expect(host.textContent).not.toContain(p.recommendation!.reason);expect(api.b8ReadPracticeRecommendation).not.toHaveBeenCalled();
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.getCourseProgress).mockResolvedValue(progress);
    // Advisory retry re-reads advice; a stale canonical projection is recovered explicitly through refresh.
    await click('Try again');expect(host.textContent).toContain(advice().recommendation!.reason);
});
it.each(['course','lesson'])('FE09 %s guidance read failure is non-blocking and explicitly retryable',async page=>{
    vi.mocked(readers.readProjection).mockRejectedValue(new ApiError('http','failure',503));await mount(page==='course'?<LiveCourseLearningPage courseId={c} readers={readers}/>:<LiveLessonPage courseId={c} lessonId={a} readers={readers}/>);
    expect(host.textContent).toContain("Couldn't load course skills");expect(page==='course'?button('Start course'):button('Mark as complete')).toBeTruthy();
    vi.mocked(readers.readProjection).mockResolvedValue(advice());await click('Try again');expect(host.textContent).toContain(advice().recommendation!.reason);
});
it('FE09 practice error differs from null and retries only the advisory GET',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.b8ReadPracticeRecommendation).mockRejectedValue(new ApiError('http','unavailable',404));await mount();
    expect(host.textContent).toContain("Couldn't load recommended practice.");const projections=vi.mocked(readers.readProjection).mock.calls.length;
    enablePractice();await click('Retry practice');await click('Next entry');expect(host.textContent).toContain('Server-selected Quiz');expect(readers.readProjection).toHaveBeenCalledTimes(projections);
    expect(api.completeCourseLesson).not.toHaveBeenCalled();
});
it('FE09 successful null omits practice but preserves guidance mastery explanation',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);
    expect(host.textContent).not.toContain('Recommended practice');expect(host.textContent).not.toContain('Retry practice');expect(host.textContent).toContain('Mastery states reflect the latest submitted quiz evidence for each skill.');
});
it.each(['mode','unknown-skill','wrong-lesson-skill','state','name'])('FE09 mismatched practice %s is recoverable without contradictory practice',async bad=>{
    const p=advice();if(bad==='wrong-lesson-skill')p.skills[0].relatedLessonIds=[b];vi.mocked(readers.readProjection).mockResolvedValue(p);
    const r={...practiceRec};if(bad==='unknown-skill')r.skillId=a;if(bad==='state')r.skillState='weak';if(bad==='name')r.skillName='Foreign';
    if(bad==='state'){r.difficulty='easy';r.targetDifficulty='easy';}
    vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:bad!=='mode',recommendation:bad==='mode'?null:r});await mount();expect(host.textContent).toContain('Retry practice');expect(host.textContent).not.toContain(r.quizTitle);expect(host.textContent).toContain('Actual text');
    expect(host.textContent).not.toContain(p.recommendation!.reason);
    const fresh=advice({skills:[{...p.skills[0],id:r.skillId,name:r.skillName,state:r.skillState,relatedLessonIds:[a,b]},p.skills[1]]});
    if(bad==='mode'){fresh.adaptiveEnabled=false;fresh.recommendation=null;fresh.lessons=fresh.lessons.map(l=>({...l,unmasteredPrerequisiteSkillIds:[]}));}
    vi.mocked(readers.readProjection).mockResolvedValue(fresh);
    const content=host.querySelector('article'),pending=deferred<CourseProgress>();vi.mocked(api.getCourseProgress).mockReturnValue(pending.promise);
    await click('Retry practice');expect(host.querySelector('article')).toBe(content);expect(host.textContent).toContain('Actual text');expect(api.recordCourseVisit).toHaveBeenCalledOnce();
    expect(host.textContent).toContain('Loading adaptive guidance');expect(host.textContent).not.toContain(r.quizTitle);
    await act(async()=>pending.resolve(progress));
    expect(host.textContent).not.toContain('Retry practice');if(bad!=='mode')await click('Next entry');expect(host.textContent).toContain(bad==='mode'?'Adaptive guidance is off for this course.':r.quizTitle);
    expect(api.completeCourseLesson).not.toHaveBeenCalled();
});
it.each(['course','lesson'])('FE09 CR08 %s retry refreshes authoritative snapshots and converges after concurrent mastery changes',async page=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());enablePractice();
    await mount(<AdviceHook lessonId={page==='lesson'?a:undefined}/>);
    expect(host.textContent).toContain(practiceRec.quizTitle);
    const newer:RecommendedPractice={...practiceRec,quizTitle:'New easy Quiz',skillState:'weak',difficulty:'easy',targetDifficulty:'easy',reason:'New authoritative reason'};
    vi.mocked(api.b8ReadPracticeRecommendation).mockImplementation(async(courseId,lessonId)=>({courseId,lessonId,adaptiveEnabled:true,recommendation:newer}));
    // A replacement practice read observes mastery committed after the projection snapshot.
    await act(async()=>hook.refreshPractice());
    expect(hook.practiceError).toBe(true);expect(hook.practice).toBeNull();
    const before={course:vi.mocked(readers.readCourse).mock.calls.length,progress:vi.mocked(api.getCourseProgress).mock.calls.length,resume:vi.mocked(api.getCourseResume).mock.calls.length,projection:vi.mocked(readers.readProjection).mock.calls.length};
    const pending=deferred<CourseProgress>();vi.mocked(api.getCourseProgress).mockReturnValue(pending.promise);
    vi.mocked(readers.readProjection).mockResolvedValue(advice({skills:advice().skills.map(s=>s.id===c?{...s,state:'weak'}:s)}));
    await act(async()=>hook.refreshPractice());
    expect(readers.readCourse).toHaveBeenCalledTimes(before.course+1);expect(api.getCourseProgress).toHaveBeenCalledTimes(before.progress+1);expect(api.getCourseResume).toHaveBeenCalledTimes(before.resume+1);
    expect(readers.readProjection).toHaveBeenCalledTimes(before.projection);expect(hook.practice).toBeNull();
    await act(async()=>pending.resolve(progress));
    expect(hook.practice?.quizTitle).toBe(newer.quizTitle);expect(hook.practiceError).toBe(false);expect(hook.projection?.skills[0].state).toBe('weak');
    expect(readers.readProjection).toHaveBeenCalledTimes(before.projection+1);
    expect(api.completeCourseLesson).not.toHaveBeenCalled();
});
it('FE09 replacement advice clears old practice synchronously when adaptation is disabled',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());enablePractice();await mount(<AdviceHook/>);expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);
    const late=deferred<LearningProjection>();vi.mocked(readers.readProjection).mockReturnValue(late.promise);await act(async()=>hook.refreshProjection());expect(hook.practice).toBeNull();expect(hook.projection).toBeNull();
    await act(async()=>late.resolve(advice({adaptiveEnabled:false,placementOffered:false,recommendation:null,lessons:advice().lessons.map(l=>({...l,unmasteredPrerequisiteSkillIds:[]}))})));expect(hook.practice).toBeNull();expect(hook.projection?.adaptiveEnabled).toBe(false);
});
it('FE09 target A to B rejects a late A response even if abort is ignored',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());const late=deferred<Awaited<ReturnType<typeof api.b8ReadPracticeRecommendation>>>();
    vi.mocked(api.b8ReadPracticeRecommendation).mockImplementation(async(courseId,lessonId)=>lessonId===a?late.promise:{courseId,lessonId,adaptiveEnabled:true,recommendation:practiceRec});
    await mount(<AdviceHook lessonId={a}/>);expect(hook.practice).toBeNull();const old=vi.mocked(api.b8ReadPracticeRecommendation).mock.calls.at(-1)![2]!;
    await mount(<AdviceHook lessonId={b}/>);expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);expect(old.signal?.aborted).toBe(true);expect(old.isCurrent?.()).toBe(false);
    await act(async()=>late.resolve({courseId:c,lessonId:a,adaptiveEnabled:true,recommendation:{...practiceRec,quizTitle:'Stale A Quiz'}}));expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);
});
it.each(['session','course','unmount'])('FE09 late practice after %s replacement cannot publish',async change=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());const late=deferred<Awaited<ReturnType<typeof api.b8ReadPracticeRecommendation>>>();vi.mocked(api.b8ReadPracticeRecommendation).mockReturnValue(late.promise);
    await mount(<AdviceHook/>);const old=vi.mocked(api.b8ReadPracticeRecommendation).mock.calls.at(-1)![2]!;
    if(change==='session'){vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:b,adaptiveEnabled:true,recommendation:null});generation=2;auth={...auth,generation:2};await mount(<AdviceHook/>);}
    if(change==='course')await mount(<AdviceHook courseId={b}/>);if(change==='unmount')await mount(<span>gone</span>);
    expect(old.signal?.aborted).toBe(true);expect(old.isCurrent?.()).toBe(false);await act(async()=>late.resolve({courseId:c,lessonId:b,adaptiveEnabled:true,recommendation:practiceRec}));expect(host.textContent).not.toContain(practiceRec.quizTitle);
});
it.each(['course','lesson'])('FE09 %s adaptive off suppresses recommendations, warnings, offer and practice while retaining progress',async page=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice({adaptiveEnabled:false,placementOffered:false,recommendation:null,lessons:advice().lessons.map(l=>({...l,unmasteredPrerequisiteSkillIds:[]}))}));
    await mount(page==='course'?<LiveCourseLearningPage courseId={c} readers={readers}/>:<LiveLessonPage courseId={c} lessonId={a} readers={readers}/>);
    expect(host.textContent).toContain('Adaptive guidance is off for this course. Follow the lessons in order.');expect(host.textContent).not.toContain('Recommended practice');expect(host.textContent).not.toContain("You haven't mastered");expect(api.b8ReadPracticeRecommendation).not.toHaveBeenCalled();expect(button(page==='course'?'Start course':'Mark as complete')).toBeTruthy();
});
it('FE09 prerequisite links preserve API order, target exact skills and dismiss only the view',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice({lessons:[{lessonId:a,unmasteredPrerequisiteSkillIds:[b,c]},{lessonId:b,unmasteredPrerequisiteSkillIds:[]}]}));await mount();
    const alert=[...host.querySelectorAll('[role="alert"]')].find(el=>el.textContent?.startsWith("You haven't mastered"))!;
    expect([...alert.querySelectorAll('a')].map(a=>[a.textContent,a.getAttribute('href')])).toEqual([['Basics',`/courses/${c}/mastery?skill=${b}`],['Loops',`/courses/${c}/mastery?skill=${c}`]]);
    const statement='Mastery states reflect the latest submitted quiz evidence for each skill.';
    expect(host.querySelector('[aria-labelledby="lesson-skills"]')?.textContent).toContain(statement);
    expect(host.textContent?.split(statement)).toHaveLength(2); // One visible contextual disclosure, without repetition in Guidance.
    const close=alert.querySelector<HTMLButtonElement>('button[title="Close"]')!;close.focus();
    await act(async()=>close.click());expect(alert.isConnected).toBe(false);expect(document.activeElement).toBe(host.querySelector('h1'));expect(button('Mark as complete').disabled).toBe(false);
    await mount(<LiveLessonPage key="new-visit" courseId={c} lessonId={a} readers={readers}/>);
    expect(host.textContent).toContain("You haven't mastered Basics");
});

it('FE09 failed replacement guidance discards prior advice and practice, then recovers explicitly',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());enablePractice();await mount(<AdviceHook/>);expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);
    vi.mocked(readers.readProjection).mockRejectedValueOnce(new ApiError('network','offline'));
    await act(async()=>hook.refreshProjection());expect(hook.projection).toBeNull();expect(hook.practice).toBeNull();expect(hook.projectionError).toBe(true);
    await act(async()=>hook.refreshProjection());expect(hook.projection?.recommendation?.reason).toBe(advice().recommendation!.reason);expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);
});
it('FE09 failed replacement practice cannot retain the previously successful Quiz',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());enablePractice();await mount(<AdviceHook/>);expect(hook.practice).not.toBeNull();
    vi.mocked(api.b8ReadPracticeRecommendation).mockRejectedValueOnce(new ApiError('http','failed',503));await act(async()=>hook.refreshPractice());
    expect(hook.practice).toBeNull();expect(hook.practiceError).toBe(true);expect(hook.projection?.recommendation).not.toBeNull();
    await act(async()=>hook.refreshPractice());expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);expect(hook.practiceError).toBe(false);
});
it('FE09 superseded guidance cannot overwrite a later disabled response even if abort is ignored',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());enablePractice();await mount(<AdviceHook/>);
    const late=deferred<LearningProjection>();vi.mocked(readers.readProjection).mockReturnValueOnce(late.promise);await act(async()=>hook.refreshProjection());
    const old=vi.mocked(readers.readProjection).mock.calls.at(-1)![1];
    vi.mocked(readers.readProjection).mockResolvedValue(advice({adaptiveEnabled:false,recommendation:null,placementOffered:false,lessons:advice().lessons.map(l=>({...l,unmasteredPrerequisiteSkillIds:[]}))}));
    await act(async()=>hook.refreshProjection());expect(old.signal?.aborted).toBe(true);expect(old.isCurrent?.()).toBe(false);
    await act(async()=>late.resolve(advice()));expect(hook.projection?.adaptiveEnabled).toBe(false);expect(hook.practice).toBeNull();
});
it('FE09 completion invalidates pending practice before a late response, then re-reads after reconciliation',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());const late=deferred<Awaited<ReturnType<typeof api.b8ReadPracticeRecommendation>>>();vi.mocked(api.b8ReadPracticeRecommendation).mockReturnValueOnce(late.promise);
    await mount(<AdviceHook/>);const old=vi.mocked(api.b8ReadPracticeRecommendation).mock.calls.at(-1)![2]!;
    vi.mocked(api.getCourseProgress).mockResolvedValue(done);enablePractice();await act(async()=>hook.markComplete(a));expect(old.isCurrent?.()).toBe(false);expect(old.signal?.aborted).toBe(true);
    await act(async()=>late.resolve({courseId:c,lessonId:b,adaptiveEnabled:true,recommendation:{...practiceRec,quizTitle:'Pre-completion Quiz'}}));
    expect(hook.progress?.lessons[0].completed).toBe(true);expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);expect(api.completeCourseLesson).toHaveBeenCalledOnce();
});
import * as destinationPolicy from '../../../routes/routePaths';
import {createLearningGuidance} from './CourseLearningPage';
import {GuidanceStack} from '../../../shared/components/GuidanceStack';
it('FE09 unavailable destinations leave advice readable and expose no navigational action',async()=>{
    vi.spyOn(destinationPolicy,'isDestinationLive').mockReturnValue(false);const entries=createLearningGuidance(c,course,advice(),practiceRec,vi.fn());
    expect(entries).toHaveLength(2);expect(entries.every(entry=>entry.action===undefined)).toBe(true);await mount(<GuidanceStack entries={entries}/>);
    expect(host.textContent).toContain(advice().recommendation!.reason);await click('Next entry');expect(host.textContent).toContain(practiceRec.reason);expect(host.textContent).toContain('Practice is not available yet.');expect(host.querySelector('a')).toBeNull();
});


it.each(['network','protocol'])('FE09 CR08 ordinary %s failures keep the narrower practice retry',async kind=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.b8ReadPracticeRecommendation).mockRejectedValue(new ApiError(kind as 'network'|'protocol','rejected'));
    await mount(<AdviceHook/>);const reads=vi.mocked(readers.readCourse).mock.calls.length,projections=vi.mocked(readers.readProjection).mock.calls.length;
    enablePractice();await act(async()=>hook.refreshPractice());expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);
    expect(readers.readCourse).toHaveBeenCalledTimes(reads);expect(readers.readProjection).toHaveBeenCalledTimes(projections);
});
it('FE09 CR08 failed authoritative recovery stays nonblocking and only explicit retry converges',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());
    vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});await mount();
    vi.mocked(api.getCourseProgress).mockRejectedValueOnce(new ApiError('network','offline'));await click('Retry practice');
    expect(host.textContent).toContain('Actual text');expect(host.textContent).toContain("Couldn't load course skills");expect(button('Mark as complete').disabled).toBe(false);
    const reads=vi.mocked(api.getCourseProgress).mock.calls.length;await act(async()=>Promise.resolve());expect(api.getCourseProgress).toHaveBeenCalledTimes(reads);
    vi.mocked(readers.readProjection).mockResolvedValue(advice({adaptiveEnabled:false,recommendation:null,lessons:advice().lessons.map(l=>({...l,unmasteredPrerequisiteSkillIds:[]}))}));
    await click('Try again');expect(host.textContent).toContain('Adaptive guidance is off');expect(host.textContent).not.toContain("Couldn't load course skills");expect(api.completeCourseLesson).not.toHaveBeenCalled();expect(api.recordCourseVisit).toHaveBeenCalledOnce();
});
it.each(['session','course','lesson','unmount','replacement','completion'])('FE09 CR08 %s cancels obsolete recovery even when transport ignores abort',async change=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});
    await mount(<AdviceHook lessonId={a}/>);const late=deferred<CourseProgress>();vi.mocked(api.getCourseProgress).mockReturnValueOnce(late.promise);
    await act(async()=>hook.refreshPractice());const old=vi.mocked(api.getCourseProgress).mock.calls.at(-1)![1]!;
    enablePractice();
    if(change==='session'){generation=2;auth={...auth,generation:2};await mount(<AdviceHook lessonId={a}/>);}
    if(change==='course')await mount(<AdviceHook courseId={b} lessonId={a}/>);
    if(change==='lesson')await mount(<AdviceHook lessonId={b}/>);
    if(change==='unmount')await mount(<span>gone</span>);
    if(change==='replacement')await act(async()=>hook.refresh());
    if(change==='completion'){vi.mocked(api.getCourseProgress).mockResolvedValue(done);await act(async()=>hook.markComplete(a));}
    expect(old.signal?.aborted).toBe(true);expect(old.isCurrent?.()).toBe(false);
    await act(async()=>late.resolve(allDone));
    if(change!=='unmount'&&change!=='course')expect(hook.progress?.completedLessons).toBe(change==='completion'?1:0);
    expect(api.completeCourseLesson).toHaveBeenCalledTimes(change==='completion'?1:0);
});

it('FE09 recovery and completion in the same turn cannot admit a competing workspace read',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});
    await mount(<AdviceHook lessonId={a}/>);const before=vi.mocked(api.getCourseProgress).mock.calls.length;
    const completion=deferred<CourseProgress>();vi.mocked(api.completeCourseLesson).mockReturnValue(completion.promise);
    let pending!:Promise<void>;
    await act(async()=>{hook.refreshPractice();pending=hook.markComplete(a);});
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();expect(api.getCourseProgress).toHaveBeenCalledTimes(before);
    vi.mocked(api.getCourseProgress).mockResolvedValue(done);enablePractice();
    await act(async()=>{completion.resolve(done);await pending;});
    expect(hook.progress?.completedLessons).toBe(1);expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);expect(hook.projectionLoading).toBe(false);
});

// Focused closure: canonical admission is distinct from optional advice availability.
it.each([403,404])('FE09 canonical recovery refusal %s revokes Lesson content and actions, then allows an approved revisit',async status=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());
    vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});
    await mount(<LiveLessonPage courseId={c} lessonId={a} readers={readers} discussion={<span>Discussion access</span>} reportAction={<button>Report lesson access</button>}/>);
    const late=deferred<Awaited<ReturnType<typeof api.b5DownloadMaterialFile>>>();vi.mocked(api.b5DownloadMaterialFile).mockReturnValue(late.promise);
    await click('Download Slides');
    vi.mocked(api.getCourseProgress).mockRejectedValueOnce(new ApiError('http','refused',status));await click('Retry practice');
    expect(host.textContent).toContain(status===403?'Rejoin the course':'Lesson not available');
    for(const text of ['Actual text','Discussion access','Report lesson access','Mark as complete','Download Slides'])expect(host.textContent).not.toContain(text);
    await act(async()=>late.resolve({blob:new Blob(['pdf']),filename:'old.pdf'}));expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(api.completeCourseLesson).not.toHaveBeenCalled();expect(api.recordCourseVisit).toHaveBeenCalledOnce();
    // Re-enter after rejoining/publication restoration, rather than replaying any operation.
    enablePractice();await mount(<LiveLessonPage key="restored-access" courseId={c} lessonId={a} readers={readers}/>);
    expect(host.textContent).toContain('Actual text');expect(button('Mark as complete').disabled).toBe(false);expect(api.recordCourseVisit).toHaveBeenCalledTimes(2);
});
it.each(['course','progress','resume'])('FE09 canonical %s refusal revokes Course workspace and stale completion callbacks',async endpoint=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});
    await mount(<AdviceHook/>);const old=hook;
    const reader=endpoint==='course'?readers.readCourse:endpoint==='progress'?api.getCourseProgress:api.getCourseResume;
    vi.mocked(reader).mockRejectedValueOnce(new ApiError('http','refused',403));await act(async()=>hook.refreshPractice());
    expect(hook.errorStatus).toBe(403);expect(hook.course).toBeNull();expect(hook.progress).toBeNull();expect(hook.projection).toBeNull();expect(hook.practice).toBeNull();expect(old.isCurrent()).toBe(false);
    await act(async()=>old.markComplete(a));expect(api.completeCourseLesson).not.toHaveBeenCalled();
});
it('FE09 late canonical refusal outranks an earlier transient sibling failure',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});await mount(<AdviceHook/>);
    let refuse!:(e:unknown)=>void;const late=new Promise<CourseProgress>((_,no)=>{refuse=no;});vi.mocked(api.getCourseProgress).mockReturnValueOnce(late);
    vi.mocked(api.getCourseResume).mockRejectedValueOnce(new ApiError('network','offline'));await act(async()=>hook.refreshPractice());
    expect(hook.course).not.toBeNull();
    await act(async()=>refuse(new ApiError('http','refused',404)));expect(hook.errorStatus).toBe(404);expect(hook.course).toBeNull();
});
it.each([403,404])('FE09 optional projection refusal %s remains nonblocking and retries only advice',async status=>{
    vi.mocked(readers.readProjection).mockRejectedValue(new ApiError('http','optional unavailable',status));await mount();
    const reads=vi.mocked(api.getCourseProgress).mock.calls.length;
    expect(host.textContent).toContain('Actual text');expect(button('Mark as complete').disabled).toBe(false);
    vi.mocked(readers.readProjection).mockResolvedValue(advice());await click('Try again');expect(api.getCourseProgress).toHaveBeenCalledTimes(reads);
});
it.each(['success','failure'])('FE09 recovery during completion %s leaves a coherent explicitly recoverable workspace',async result=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});await mount(<AdviceHook/>);
    let reject!:(e:unknown)=>void;const completion=new Promise<CourseProgress>((resolve,no)=>{reject=no;if(result==='success')queueMicrotask(()=>resolve(done));});
    if(result==='success')vi.mocked(api.getCourseProgress).mockResolvedValue(done);
    vi.mocked(api.completeCourseLesson).mockReturnValue(completion);const reads=vi.mocked(api.getCourseProgress).mock.calls.length;
    let pending!:Promise<void>;await act(async()=>{pending=hook.markComplete(a);hook.refreshPractice();hook.refreshPractice();if(result==='failure')reject(new ApiError('network','failed'));await pending;});
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();expect(api.getCourseProgress).toHaveBeenCalledTimes(reads+(result==='success'?1:0));
    expect(hook.completing).toBe(false);expect(hook.projectionLoading).toBe(false);
    enablePractice();await act(async()=>hook.refreshPractice());expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);
});

it.each([403,404])('FE09 Course recovery %s uses the existing access presentation',async status=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice({lessons:[]}));await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);
    vi.mocked(api.getCourseResume).mockRejectedValueOnce(new ApiError('http','refused',status));await click('Try again');
    expect(host.textContent).toContain(status===403?'Join this course to see your path':'Course not available');expect(button('Start course')).toBeUndefined();
});
it('FE09 recovery removing the open Lesson suppresses its content and pending downloads without replay',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});await mount();
    const late=deferred<Awaited<ReturnType<typeof api.b5DownloadMaterialFile>>>();vi.mocked(api.b5DownloadMaterialFile).mockReturnValue(late.promise);await click('Download Slides');
    vi.mocked(readers.readCourse).mockResolvedValue({...course,syllabus:[{...course.syllabus[0],lessons:[course.syllabus[0].lessons[1]]}]});
    vi.mocked(api.getCourseProgress).mockResolvedValue({...progress,totalLessons:1,lessons:[progress.lessons[1]],nextLessonId:b});vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:b});
    await click('Retry practice');expect(host.textContent).toContain('Course content changed');expect(host.textContent).not.toContain('Actual text');expect(button('Mark as complete')).toBeUndefined();
    await act(async()=>late.resolve({blob:new Blob(['pdf']),filename:'old.pdf'}));expect(URL.createObjectURL).not.toHaveBeenCalled();expect(api.recordCourseVisit).toHaveBeenCalledOnce();expect(api.completeCourseLesson).not.toHaveBeenCalled();
});
it('FE09 pointer dismissal with focus elsewhere does not steal focus',async()=>{
    await mount();const complete=button('Mark as complete');complete.focus();
    const alert=[...host.querySelectorAll('[role="alert"]')].find(el=>el.textContent?.startsWith("You haven't mastered"))!;
    await act(async()=>alert.querySelector<HTMLButtonElement>('button[title="Close"]')!.click());expect(alert.isConnected).toBe(false);expect(document.activeElement).toBe(complete);
});

it('FE09 repeated explicit recovery in one turn admits one canonical read',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});await mount(<AdviceHook/>);
    const reads=vi.mocked(api.getCourseProgress).mock.calls.length,late=deferred<CourseProgress>();vi.mocked(api.getCourseProgress).mockReturnValueOnce(late.promise);enablePractice();
    await act(async()=>{hook.refreshPractice();hook.refreshPractice();});expect(api.getCourseProgress).toHaveBeenCalledTimes(reads+1);expect(hook.projection).toBeNull();
    await act(async()=>late.resolve(progress));expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);expect(hook.projectionLoading).toBe(false);expect(api.completeCourseLesson).not.toHaveBeenCalled();
});
it('FE09 failed completion cancels in-flight recovery without losing explicit recovery or publishing late progress',async()=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});await mount(<AdviceHook/>);
    const late=deferred<CourseProgress>();vi.mocked(api.getCourseProgress).mockReturnValueOnce(late.promise);await act(async()=>hook.refreshPractice());const old=vi.mocked(api.getCourseProgress).mock.calls.at(-1)![1]!;
    vi.mocked(api.completeCourseLesson).mockRejectedValueOnce(new ApiError('network','offline'));await act(async()=>hook.markComplete(a));expect(old.signal?.aborted).toBe(true);
    await act(async()=>late.resolve(allDone));expect(hook.progress?.completedLessons).toBe(0);expect(hook.completing).toBe(false);expect(hook.projectionLoading).toBe(false);
    enablePractice();await act(async()=>hook.refreshPractice());expect(hook.practice?.quizTitle).toBe(practiceRec.quizTitle);expect(api.completeCourseLesson).toHaveBeenCalledOnce();
});

it.each([false,true].flatMap(acknowledged=>[403,404].map(status=>({acknowledged,status}))))('FE09 canonical completion refusal $status after acknowledgement=$acknowledged removes stale Lesson actions',async({acknowledged,status})=>{
    await mount();if(acknowledged)vi.mocked(api.getCourseProgress).mockRejectedValueOnce(new ApiError('http','refused',status));else vi.mocked(api.completeCourseLesson).mockRejectedValueOnce(new ApiError('http','refused',status));
    await click('Mark as complete');expect(host.textContent).toContain(status===403?'Rejoin the course':'Lesson not available');expect(host.textContent).not.toContain('Actual text');expect(button('Mark as complete')).toBeUndefined();expect(api.completeCourseLesson).toHaveBeenCalledOnce();
});

it.each([403,404])('FE09 post-completion late canonical %s survives a transient sibling through the real HTTP client',async status=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());enablePractice();
    await mount(<LiveLessonPage courseId={c} lessonId={a} readers={readers} discussion={<span>Discussion access</span>} reportAction={<button>Report lesson access</button>}/>);
    const download=deferred<Awaited<ReturnType<typeof api.b5DownloadMaterialFile>>>();vi.mocked(api.b5DownloadMaterialFile).mockReturnValue(download.promise);await click('Download Slides');
    const late=deferred<Response>();vi.stubGlobal('fetch',vi.fn().mockReturnValue(late.promise));
    const send=transport.createHttpClient('https://api.test',{
        capture:()=>({generation:1,accessToken:'synthetic-session',expiresAt:performance.now()+10000}),isCurrent:g=>g===generation,invalidate:vi.fn(),
    });
    vi.spyOn(transport,'request').mockImplementation(send);
    const real=await vi.importActual<typeof api>('../api/learningApi');let delivered:unknown;
    vi.mocked(api.getCourseProgress).mockImplementationOnce((id,options)=>real.getCourseProgress(id,options).catch(e=>{delivered=e;throw e;}));
    vi.mocked(api.getCourseResume).mockRejectedValueOnce(new ApiError('http','temporarily unavailable',503));
    await click('Mark as complete');
    expect(host.textContent).toContain('Completion saved.');expect(host.textContent).toContain('Counted as complete');expect(button('Mark as complete')).toBeUndefined();
    const pending=vi.mocked(api.getCourseProgress).mock.calls.at(-1)![1]!;
    await act(async()=>late.resolve(new Response(null,{status})));
    expect(delivered).toMatchObject({kind:'http',status});
    expect(host.textContent).toContain(status===403?'Rejoin the course':'Lesson not available');
    for(const text of ['Actual text','Discussion access','Report lesson access','Download Slides','Recommended practice'])expect(host.textContent).not.toContain(text);
    expect(pending.isCurrent?.()).toBe(false);
    await act(async()=>download.resolve({blob:new Blob(['pdf']),filename:'old.pdf'}));expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();expect(api.recordCourseVisit).toHaveBeenCalledOnce();expect(fetch).toHaveBeenCalledOnce();
});

it.each(['lesson','session','unmount','refresh','recovery','completion'])('FE09 post-completion late refusal cannot revoke admission after %s supersession',async change=>{
    vi.mocked(readers.readProjection).mockResolvedValue(advice());enablePractice();await mount(<AdviceHook lessonId={a}/>);
    // Deliberately ignore abort here: the callback must also check read ownership.
    const late=deferred<void>();vi.mocked(api.getCourseProgress).mockReturnValueOnce(late.promise.then(()=>{throw new ApiError('http','obsolete refusal',403);}));
    vi.mocked(api.getCourseResume).mockRejectedValueOnce(new ApiError('network','offline'));
    if(change==='recovery')vi.mocked(api.b8ReadPracticeRecommendation).mockResolvedValue({courseId:c,lessonId:a,adaptiveEnabled:false,recommendation:null});
    await act(async()=>hook.markComplete(a));const old=vi.mocked(api.getCourseProgress).mock.calls.at(-1)![1]!;
    expect(hook.progress?.completedLessons).toBe(1);expect(hook.completing).toBe(false);expect(old.isCurrent?.()).toBe(true);
    vi.mocked(api.getCourseProgress).mockResolvedValue(done);enablePractice();
    if(change==='lesson')await mount(<AdviceHook lessonId={b}/>);
    if(change==='session'){generation=2;auth={...auth,generation:2};await mount(<AdviceHook lessonId={a}/>);}
    if(change==='unmount')await mount(<span>gone</span>);
    if(change==='refresh')await act(async()=>hook.refresh());
    if(change==='recovery')await act(async()=>hook.refreshPractice());
    if(change==='completion'){
        vi.mocked(api.completeCourseLesson).mockResolvedValue(allDone);vi.mocked(api.getCourseProgress).mockResolvedValue(allDone);
        await act(async()=>hook.markComplete(b));
    }
    expect(old.signal?.aborted).toBe(true);expect(old.isCurrent?.()).toBe(false);
    const replacement=hook.course;await act(async()=>late.resolve());
    if(change==='unmount')expect(host.textContent).toContain('gone');
    else {expect(hook.course).toBe(replacement);expect(hook.course).not.toBeNull();expect(hook.errorStatus).toBeNull();expect(hook.progress?.completedLessons).toBe(change==='completion'?2:1);}
    expect(api.completeCourseLesson).toHaveBeenCalledTimes(change==='completion'?2:1);
});

it('FE09 post-completion transient failure settles immediately and a late older success cannot replace acknowledgement',async()=>{
    await mount(<AdviceHook lessonId={a}/>);const late=deferred<CourseProgress>();vi.mocked(api.getCourseProgress).mockReturnValueOnce(late.promise);
    vi.mocked(api.getCourseResume).mockRejectedValueOnce(new ApiError('network','offline'));
    await act(async()=>hook.markComplete(a));
    expect(hook.completing).toBe(false);expect(hook.completionError).toContain('Completion saved.');expect(hook.progress?.completedLessons).toBe(1);
    await act(async()=>late.resolve(progress));expect(hook.progress?.completedLessons).toBe(1);expect(api.completeCourseLesson).toHaveBeenCalledOnce();
});


async function beginCompletionRecovery(recoveryCourse=course) {
    await mount();
    vi.mocked(api.getCourseProgress).mockRejectedValueOnce(new ApiError('network','reconciliation failed'));
    await act(async()=>button('Mark as complete').focus()); await click('Mark as complete');
    expect(host.textContent).toContain('Completion saved.');
    let resolve!:(value:CourseProgress)=>void,reject!:(reason:unknown)=>void;
    const promise=new Promise<CourseProgress>((yes,no)=>{resolve=yes;reject=no;});
    const pending={promise,resolve,reject};vi.mocked(api.getCourseProgress).mockReturnValueOnce(pending.promise);
    vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:b});
    vi.mocked(readers.readCourse).mockResolvedValueOnce(recoveryCourse);
    await act(async()=>button('Refresh progress').focus());await click('Refresh progress');
    expect(host.textContent).toContain('Loading lesson');
    return pending;
}
it('FE08 explicit successful refresh restores completion focus without scrolling or replay',async()=>{
    const pending=await beginCompletionRecovery();
    const focus=vi.spyOn(HTMLElement.prototype,'focus');
    await act(async()=>pending.resolve(done));
    expect(document.activeElement?.textContent).toBe('Counted as complete');
    expect(focus).toHaveBeenCalledWith({preventScroll:true});
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();expect(api.recordCourseVisit).toHaveBeenCalledOnce();
});
it.each([false,true])('FE08 refresh yields focus intent after a deliberate interim selection (blur=%s)',async blur=>{
    const pending=await beginCompletionRecovery();
    const external=document.createElement('button');external.textContent='Shell control';document.body.append(external);
    await act(async()=>{external.focus();if(blur)external.blur();});
    await act(async()=>pending.resolve(done));
    expect(document.activeElement).toBe(blur?document.body:external);
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();external.remove();
});
it('FE08 failed refresh consumes its focus intent before a later explicit retry',async()=>{
    const pending=await beginCompletionRecovery();
    await act(async()=>pending.reject(new ApiError('network','refresh failed')));
    expect(host.textContent).toContain("Couldn't load lesson");
    vi.mocked(api.getCourseProgress).mockResolvedValue(done);
    await act(async()=>button('Try again').focus());await click('Try again');
    expect(host.textContent).toContain('Counted as complete');expect(document.activeElement).toBe(document.body);
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();
});
it.each(['pointerdown','keydown','input','blur','visibilitychange'])('FE08 refresh yields to intervening %s without focus movement',async event=>{
    const pending=await beginCompletionRecovery();
    await act(async()=>{(event==='blur'?window:document.body).dispatchEvent(new Event(event,{bubbles:true}));});
    expect(document.activeElement).toBe(document.body);
    await act(async()=>pending.resolve(done));
    expect(host.textContent).toContain('Counted as complete');expect(document.activeElement).toBe(document.body);
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();expect(api.recordCourseVisit).toHaveBeenCalledOnce();
});
it('FE08 pointer activation arms a new recovery after the initiating pointerdown',async()=>{
    await mount();vi.mocked(api.getCourseProgress).mockRejectedValueOnce(new ApiError('network','reconciliation failed'));
    await click('Mark as complete');
    const refresh=button('Refresh progress');
    vi.mocked(api.getCourseProgress).mockResolvedValue(done);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:b});
    await act(async()=>refresh.dispatchEvent(new Event('pointerdown',{bubbles:true})));await click('Refresh progress');
    expect(document.activeElement?.textContent).toBe('Counted as complete');expect(api.completeCourseLesson).toHaveBeenCalledOnce();
});
it('FE08 content-mismatch recovery consumes intent before retry even without another focus event',async()=>{
    const pending=await beginCompletionRecovery({...course,syllabus:course.syllabus.map(ch=>({...ch,id:b}))});
    await act(async()=>pending.resolve(done));expect(host.textContent).toContain('Course content changed');
    vi.mocked(api.getCourseProgress).mockResolvedValue(done);await click('Try again');
    expect(host.textContent).toContain('Counted as complete');expect(document.activeElement).toBe(document.body);
    expect(api.completeCourseLesson).toHaveBeenCalledOnce();
});

it('Course Path retains outlined hub destinations with the established icon policy',async()=>{
    await mount(<LiveCourseLearningPage courseId={c} readers={readers}/>);
    const nav=host.querySelector('nav[aria-label="Course sections"]')!;
    const links=[...nav.querySelectorAll('a')];
    expect(links.map(link=>[link.textContent,link.getAttribute('href')])).toEqual([
        ['Mastery Map',`/courses/${c}/mastery`],['Assessments',`/courses/${c}/assessments`],
    ]);
    expect(links.every(link=>link.classList.contains('MuiButton-outlined'))).toBe(true);
    expect(links.map(link=>link.querySelectorAll('svg').length)).toEqual([1,0]);
    expect(nav.querySelector('[aria-current],button')).toBeNull();
    expect(button('Path')).toBeDefined();expect(button('Outline')).toBeDefined();
});
