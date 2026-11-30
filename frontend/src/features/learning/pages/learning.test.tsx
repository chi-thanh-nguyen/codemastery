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
vi.mock('../api/learningApi',async original=>({...await original<typeof import('../api/learningApi')>(),getCourseProgress:vi.fn(),getCourseResume:vi.fn(),getLearnerLesson:vi.fn(),completeCourseLesson:vi.fn(),recordCourseVisit:vi.fn(),b5DownloadMaterialFile:vi.fn()}));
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
    readers={readCourse:vi.fn().mockResolvedValue(course),readProjection:vi.fn().mockResolvedValue({adaptiveEnabled:true,skills:[{id:c,name:'Loops',state:'learning',relatedLessonIds:[a]},{id:b,name:'Basics',state:'unknown',relatedLessonIds:[]}],lessons:[{lessonId:a,unmasteredPrerequisiteSkillIds:[b]},{lessonId:b,unmasteredPrerequisiteSkillIds:[]}]})};
    vi.mocked(api.getCourseProgress).mockResolvedValue(progress);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:a});vi.mocked(api.getLearnerLesson).mockResolvedValue(lesson);
    vi.mocked(api.completeCourseLesson).mockResolvedValue(done);vi.mocked(api.recordCourseVisit).mockResolvedValue({courseId:c,resumeLessonId:a,nextLessonId:a});vi.mocked(api.b5DownloadMaterialFile).mockResolvedValue({blob:new Blob(['%PDF'],{type:'application/pdf'}),filename:'server.pdf'});
    vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}});URL.createObjectURL=vi.fn(()=> 'blob:synthetic');URL.revokeObjectURL=vi.fn();vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();document.body.innerHTML='';vi.restoreAllMocks();vi.resetAllMocks();vi.unstubAllGlobals();});
function Destination(){return <output data-testid="destination">{useLocation().pathname}</output>;}
async function mount(element=<LiveLessonPage courseId={c} lessonId={a} readers={readers}/>){await act(async()=>root.render(<StrictMode><ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}><MemoryRouter>{element}<Destination/></MemoryRouter></AuthContext.Provider></ThemeProvider></StrictMode>));}
const button=(name:string)=>[...document.querySelectorAll('button')].find(x=>x.textContent===name)!;
async function click(name:string){await act(async()=>button(name).click());}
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
it('video makes no iframe before deliberate keyboard-capable activation and uses exact attributes',async()=>{vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockReturnValue({width:640,height:360} as DOMRect);await mount(<ExternalVideo title="Lecture" url="https://www.youtube-nocookie.com/embed/id"/>);expect(host.querySelector('iframe')).toBeNull();await click('Load external video (YouTube)');const frame=host.querySelector('iframe')!;expect(frame.src).toBe('https://www.youtube-nocookie.com/embed/id');expect(frame.getAttribute('allow')).toBe('encrypted-media; fullscreen');expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');expect(frame.title).toBe('Lecture');expect(api.completeCourseLesson).not.toHaveBeenCalled();});
it('small video keeps safe watch fallback without an undersized iframe',async()=>{vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockReturnValue({width:300,height:169} as DOMRect);await mount(<ExternalVideo title="Lecture" url="https://www.youtube-nocookie.com/embed/id"/>);expect(host.querySelector('iframe')).toBeNull();expect(button('Load external video (YouTube)')).toBeUndefined();expect(host.querySelector('a')?.href).toBe('https://www.youtube.com/watch?v=id');});

it('refresh revokes mutation eligibility synchronously before React commits',async()=>{await mount(<Hook/>);const old=hook;await act(async()=>{old.refresh();await old.markComplete(a);});expect(api.completeCourseLesson).not.toHaveBeenCalled();});
it('a delayed pre-refresh read cannot overwrite the latest workspace',async()=>{await mount(<Hook/>);const slow=deferred<CourseProgress>();vi.mocked(api.getCourseProgress).mockReturnValueOnce(slow.promise);await act(async()=>hook.refresh());vi.mocked(api.getCourseProgress).mockResolvedValue(done);vi.mocked(api.getCourseResume).mockResolvedValue({courseId:c,resumeLessonId:null,nextLessonId:b});await act(async()=>hook.refresh());await act(async()=>slow.resolve(progress));expect(hook.progress?.completedLessons).toBe(1);});
it('failed visits remain silent and are never automatically retried',async()=>{vi.mocked(api.recordCourseVisit).mockRejectedValue(new ApiError('network','secret failure'));await mount();expect(api.recordCourseVisit).toHaveBeenCalledOnce();expect(host.textContent).not.toContain('secret failure');await act(async()=>Promise.resolve());expect(api.recordCourseVisit).toHaveBeenCalledOnce();});
it('real unmount/revisit records a fresh visit, without global suppression',async()=>{await mount();await act(async()=>root.unmount());root=createRoot(host);await mount();expect(api.recordCourseVisit).toHaveBeenCalledTimes(2);});
it('unmount cancels pending completion and ignores its late result',async()=>{const slow=deferred<CourseProgress>();vi.mocked(api.completeCourseLesson).mockReturnValue(slow.promise);await mount(<Hook/>);let pending!:Promise<void>;await act(async()=>{pending=hook.markComplete(a);});const opts=vi.mocked(api.completeCourseLesson).mock.calls[0][2]!;await act(async()=>root.unmount());root=createRoot(host);expect(opts.signal?.aborted).toBe(true);await act(async()=>{slow.resolve(done);await pending;});expect(host.textContent).toBe('');});
it('unavailable skill read is retryable and never blocks admitted Lesson content',async()=>{vi.mocked(readers.readProjection).mockRejectedValueOnce(new ApiError('network','failed')).mockRejectedValueOnce(new ApiError('network','failed'));await mount();expect(host.textContent).toContain('Actual text');expect(button('Mark as complete').disabled).toBe(false);await click('Try again');expect(host.textContent).toContain('Loops');});
it('wrong-Course projection Lesson IDs are excluded with advisory recovery',async()=>{vi.mocked(readers.readProjection).mockResolvedValue({adaptiveEnabled:true,skills:[{id:c,name:'Foreign',state:'mastered',relatedLessonIds:[c]}],lessons:[]});await mount();expect(host.textContent).not.toContain('Foreign');expect(host.textContent).toContain("Couldn't load lesson skills");expect(button('Mark as complete').disabled).toBe(false);});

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
