// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useParams } from 'react-router';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { appTheme } from '../../../app/theme/theme';
import { AuthContext } from '../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../app/providers/AuthProvider';
import { ApiError } from '../../../shared/types/apiTypes';
import { bindAuthSession } from '../../../shared/api/httpClient';
import { b6ReadAdaptiveGuidance } from '../../mastery/api/masteryApi';
import * as api from '../api/quizApi';
import { LiveDiagnosticPage, LiveQuizIntroPage, LiveQuizAttemptPage } from './QuizAttemptPage';
import { LiveQuizResultPage, rememberPlacementQuiz } from './QuizResultPage';
import { LiveAttemptHistoryPage } from './AttemptHistoryPage';
import { rememberQuizSummaries, CURRENT_DOC_INSTANCE } from '../hooks/useQuizSummary';
import type { B3Attempt, B3AttemptResult } from '../types/assessmentTypes';
import { NavigationHistoryProvider } from '../../../shared/hooks/useNavigationHistory';
import { isDestinationLive } from '../../../routes/routePaths';
vi.mock('../api/quizApi',async original=>({...await original<typeof import('../api/quizApi')>(),listLearnerQuizzes:vi.fn(),listAttemptHistory:vi.fn(),startQuizAttempt:vi.fn(),readQuizAttempt:vi.fn(),saveQuizAnswers:vi.fn(),readAttemptResult:vi.fn()}));
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const c='00000000-0000-4000-8000-000000000001',q='00000000-0000-4000-8000-000000000002',a='00000000-0000-4000-8000-000000000003',x='00000000-0000-4000-8000-000000000004';
const summary={id:q,courseId:c,title:'Actual practice',kind:'practice' as const,published:true,timeLimitSeconds:300,questionCount:1};
const attempt:B3Attempt={courseId:c,quizId:q,attemptId:a,attemptNumber:1,startedAt:'2026-11-29T00:00:00Z',expiresAt:'2026-11-29T00:05:00Z',status:'active',questions:[{questionId:x,position:1,prompt:'Q',kind:'single_choice',options:['A','B'],selectedOptions:[false,false]}]};
const result:B3AttemptResult={courseId:c,quizId:q,attemptId:a,attemptNumber:1,startedAt:attempt.startedAt,expiresAt:attempt.expiresAt,status:'submitted',submittedAt:'2026-11-29T00:01:00Z',scorePercentage:0,answers:[{...attempt.questions[0],correct:false}]};
const row={...attempt,questions:undefined,submittedAt:null,scorePercentage:null};
const page=(content:unknown[]=[],p=0,total=content.length,size=20)=>({content,page:p,size,totalElements:total,totalPages:Math.ceil(total/size)});
let host:HTMLDivElement,root:Root,auth:AuthContextValue,lifetime:AbortController,generation=0,navigate:ReturnType<typeof useNavigate>;
const guidance=vi.fn();
function Probe(){const location=useLocation();navigate=useNavigate();return <output>{location.pathname+location.search}</output>;}
function DiagnosticRoute(){const {courseId=''}=useParams(),location=useLocation();return <LiveDiagnosticPage key={`${auth.generation}|${courseId}|${location.key}`} courseId={courseId} readGuidance={guidance}/>;}
function ResultRoute(){const {courseId='',attemptId=''}=useParams();return <LiveQuizResultPage key={`${auth.generation}|${courseId}|${attemptId}`} courseId={courseId} attemptId={attemptId} readGuidance={guidance}/>;}
function AttemptRoute(){const {courseId='',quizId=''}=useParams();return <LiveQuizAttemptPage key={`${auth.generation}|${courseId}|${quizId}`} courseId={courseId} quizId={quizId}/>;}
async function mount(path=`/courses/${c}/quizzes/${q}`,state:unknown=null){await act(async()=>root.render(<ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}><MemoryRouter initialEntries={[{pathname:path.split('?')[0],search:path.includes('?')?'?'+path.split('?')[1]:'',state}]}><Probe/><Routes><Route path="/courses/:courseId/quizzes/:quizId" element={<LiveQuizIntroPage courseId={c} quizId={q} courseTitle="Course"/>}/><Route path="/courses/:courseId/quizzes/:quizId/attempt" element={<AttemptRoute/>}/><Route path="/courses/:courseId/quizzes/:quizId/history" element={<LiveAttemptHistoryPage courseId={c} quizId={q}/>}/><Route path="/courses/:courseId/attempts/:attemptId" element={<ResultRoute/>}/><Route path="/courses/:courseId/diagnostic" element={<DiagnosticRoute/>}/></Routes></MemoryRouter></AuthContext.Provider></ThemeProvider>));}
const text=()=>document.body.textContent??'';
async function click(label:string){await act(async()=>{const b=[...document.querySelectorAll<HTMLElement>('button,a')].find(b=>b.textContent===label);expect(b).toBeTruthy();b!.click();});}
beforeEach(()=>{generation++;lifetime=new AbortController();host=document.createElement('div');document.body.append(host);root=createRoot(host);auth={user:{id:c,displayName:'Learner',role:'Learner'},generation,isAuthenticated:true,restoring:false,isCurrent:g=>g===generation&&!lifetime.signal.aborted,sessionSignal:lifetime.signal,login:vi.fn(),register:vi.fn(),logout:vi.fn(),rememberProfile:vi.fn(),startPath:'/home',consumeReturn:()=>'/home'};vi.useFakeTimers();vi.setSystemTime(new Date(attempt.startedAt));vi.mocked(api.listLearnerQuizzes).mockResolvedValue(page([summary],0,1,100) as never);vi.mocked(api.listAttemptHistory).mockResolvedValue(page() as never);vi.mocked(api.startQuizAttempt).mockResolvedValue({...attempt,startStatus:201});vi.mocked(api.readQuizAttempt).mockResolvedValue(attempt);vi.mocked(api.readAttemptResult).mockResolvedValue(result);guidance.mockResolvedValue({adaptiveEnabled:false,currentRecommendation:null});vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});});
afterEach(async()=>{await act(async()=>{lifetime.abort();root.unmount();});host.remove();vi.resetAllMocks();vi.unstubAllGlobals();vi.useRealTimers();});
it('complete current-document cache avoids lookup but never the authoritative access read',async()=>{rememberQuizSummaries(generation,c,[summary],lifetime.signal);await mount();expect(api.listLearnerQuizzes).not.toHaveBeenCalled();expect(api.listAttemptHistory).toHaveBeenCalledOnce();expect(text()).toContain('Actual practice');});
it('old document navigation cannot supply authoritative metadata',async()=>{await mount(undefined,{docInstance:'old-document',sessionGeneration:generation,userId:c,quizSummary:{...summary,title:'Stale title'}});expect(api.listLearnerQuizzes).toHaveBeenCalledOnce();expect(text()).toContain('Actual practice');expect(text()).not.toContain('Stale title');});
it('bounded lookup uses size 100 and never extends first response page count',async()=>{vi.mocked(api.listLearnerQuizzes).mockResolvedValueOnce(page(Array.from({length:100},(_,i)=>({...summary,id:`00000000-0000-4000-8001-${String(i).padStart(12,'0')}`})),0,200,100) as never).mockResolvedValueOnce(page([summary,...Array.from({length:99},(_,i)=>({...summary,id:`00000000-0000-4000-8002-${String(i).padStart(12,'0')}`}))],1,10000,100) as never);await mount();expect(api.listLearnerQuizzes).toHaveBeenCalledTimes(2);expect(vi.mocked(api.listLearnerQuizzes).mock.calls.map(c=>c.slice(1,3))).toEqual([[0,100],[1,100]]);expect(text()).toContain('Actual practice');});
it('missing metadata does not assert absence or prevent explicit server admission',async()=>{vi.mocked(api.listLearnerQuizzes).mockResolvedValue(page([],0,0,100) as never);await mount();expect(text()).toContain("Some quiz details couldn't be loaded");await click('Start quiz');expect(api.startQuizAttempt).toHaveBeenCalledOnce();expect(document.querySelector('output')?.textContent).toContain(`attempt?attemptId=${a}`);});
it('known active row only resumes by read; never calls start',async()=>{vi.mocked(api.listAttemptHistory).mockResolvedValue(page([row]) as never);await mount();await click('Resume attempt');expect(api.startQuizAttempt).not.toHaveBeenCalled();expect(api.readQuizAttempt).toHaveBeenCalledOnce();});
it.each([200,201] as const)('explicit start handles HTTP %s and preserves exact read identity',async startStatus=>{vi.mocked(api.startQuizAttempt).mockResolvedValue({...attempt,startStatus});await mount();await click('Start quiz');expect(api.startQuizAttempt).toHaveBeenCalledOnce();expect(api.readQuizAttempt).toHaveBeenCalledOnce();expect(text().includes('You already had an attempt in progress.')).toBe(startStatus===200);});
it('start duplicate callbacks before render reserve one mutation',async()=>{const pending=new Promise<never>(()=>{});vi.mocked(api.startQuizAttempt).mockReturnValue(pending);await mount();await act(async()=>{const button=[...document.querySelectorAll('button')].find(b=>b.textContent==='Start quiz')!;button.click();button.click();});expect(api.startQuizAttempt).toHaveBeenCalledOnce();});
it('409 start reconciles authoritative history without replay',async()=>{vi.mocked(api.startQuizAttempt).mockRejectedValue(new ApiError('http','conflict',409));vi.mocked(api.listAttemptHistory).mockResolvedValueOnce(page() as never).mockResolvedValue(page([{...row,status:'overdue'}]) as never);await mount();await click('Start quiz');expect(api.listAttemptHistory).toHaveBeenCalledTimes(2);expect(text()).toContain('being submitted because time ran out');expect(api.startQuizAttempt).toHaveBeenCalledOnce();});
it('missing attempt identity reads page 0 size 1 and never starts',async()=>{vi.mocked(api.listAttemptHistory).mockResolvedValue(page([row],0,1,1) as never);await mount(`/courses/${c}/quizzes/${q}/attempt`);expect(vi.mocked(api.listAttemptHistory).mock.calls[0].slice(0,4)).toEqual([c,q,0,1]);expect(api.startQuizAttempt).not.toHaveBeenCalled();expect(api.readQuizAttempt).toHaveBeenCalledOnce();});
it('result without quiz identity is a local invalid-link state with no result/guidance request',async()=>{await mount(`/courses/${c}/attempts/${a}`);expect(text()).toContain("We can't show this result from this link");expect(api.readAttemptResult).not.toHaveBeenCalled();expect(guidance).not.toHaveBeenCalled();});
it('result 409 has deliberate retry and never polls',async()=>{vi.mocked(api.readAttemptResult).mockRejectedValueOnce(new ApiError('http','pending',409)).mockResolvedValueOnce(result);await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);expect(text()).toContain('Result not ready yet');await act(async()=>vi.advanceTimersByTimeAsync(30000));expect(api.readAttemptResult).toHaveBeenCalledOnce();expect(document.querySelector('a[href$="attempt?attemptId='+a+'"]')).not.toBeNull();await click('Try again');expect(api.readAttemptResult).toHaveBeenCalledTimes(2);expect(text()).toContain('Question review');expect(text()).not.toContain('Result not ready yet');});
it('result reads current guidance, uses cache provenance and never hardcodes kind or displays answer keys',async()=>{rememberQuizSummaries(generation,c,[summary],lifetime.signal);guidance.mockResolvedValue({adaptiveEnabled:true,currentRecommendation:{type:'remedial',targetLessonId:x,reason:'Review exact server reason',targetCompleted:true}});await mount(`/courses/${c}/attempts/${a}?quizId=${q}`,{quizTitle:'Injected title'});expect(text()).toContain('Actual practice');expect(text()).toContain('Practice quiz');expect(text()).toContain('Review exact server reason');expect(text()).not.toMatch(/Injected title|Skills updated|Correct answer:/);expect(document.querySelector(`a[href="/courses/${c}/mastery"]`)?.textContent).toBe('Open Mastery Map');expect(text()).not.toContain('See your Mastery Map');expect(document.querySelector(`a[href="/courses/${c}/lessons/${x}"]`)).not.toBeNull();expect(api.listLearnerQuizzes).not.toHaveBeenCalled();});
it('direct result starts no summary lookup and does not trust a history title',async()=>{await mount(`/courses/${c}/attempts/${a}?quizId=${q}`,{docInstance:CURRENT_DOC_INSTANCE,sessionGeneration:generation,userId:c,quizTitle:'Injected'});expect(text()).toContain('Quiz result');expect(text()).not.toContain('Injected');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();});
const cSample = 'int values[4] = {5, 6};';
const fencedQuestion = { ...attempt.questions[0], prompt: 'What is values[2]?\n```c\n' + cSample + '\n```' };
it.each(['practice', 'test', 'diagnostic'] as const)('renders the captured C prompt in a %s attempt without changing answer identity', async kind => {
    rememberQuizSummaries(generation, c, [{ ...summary, kind }], lifetime.signal);
    const captured = { ...attempt, questions: [fencedQuestion] };
    vi.mocked(api.readQuizAttempt).mockResolvedValueOnce(captured);
    vi.mocked(api.saveQuizAnswers).mockResolvedValueOnce({ ...attempt, questions: [{ ...fencedQuestion, selectedOptions: [false, true] }] });
    await mount(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`);
    expect(host.querySelector('legend')?.textContent).toContain('What is values[2]?');
    expect(host.querySelector('legend figure, legend button')).toBeNull();
    expect(host.querySelector('fieldset pre code')?.textContent).toBe(cSample);
    expect(text()).not.toContain('```');
    await act(async () => host.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1].click());
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(api.saveQuizAnswers).toHaveBeenCalledWith(c, q, a, { answers: [{ questionId: x, selectedOptions: [false, true] }] }, expect.anything());
    expect(captured.questions[0].prompt).toBe('What is values[2]?\n```c\nint values[4] = {5, 6};\n```');
});
it('renders the same captured C prompt in result review and keeps selection text literal', async () => {
    const selected = '```c\n  <b>0</b>\n```';
    vi.mocked(api.readAttemptResult).mockResolvedValueOnce({ ...result, answers: [
        { ...fencedQuestion, options: [selected, 'Unselected'], selectedOptions: [true, false], correct: false },
    ] });
    await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);
    expect(host.querySelector('li h3')?.textContent).toBe('What is values[2]?');
    expect(host.querySelectorAll('li pre code')).toHaveLength(1);
    expect(host.querySelector('li pre code')?.textContent).toBe(cSample);
    expect(text()).toContain(`Your answer: ${selected}`);
    expect(text()).not.toMatch(/Unselected|Correct answer:/);
    expect(host.querySelector('li b, h3 button')).toBeNull();
});
it('keeps a named review heading for code-only prompts with leading whitespace', async () => {
    vi.mocked(api.readAttemptResult).mockResolvedValueOnce({ ...result, answers: [
        { ...fencedQuestion, prompt: ' \n```c\nint x;\n```', selectedOptions: [false, false], correct: false },
    ] });
    await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);
    expect(host.querySelector('li h3')?.textContent).toBe('Question 1');
    expect(host.querySelector('li pre code')?.textContent).toBe('int x;');
});
it('preserves multiline selected output and allows long answer tokens to wrap in the result reader', async () => {
    const selected = `first line\n    indented output\n${'W'.repeat(400)}`;
    vi.mocked(api.readAttemptResult).mockResolvedValueOnce({ ...result, answers: [{ ...result.answers[0], options: [selected, 'Other'], selectedOptions: [true, false] }] });
    await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);
    const answer = [...host.querySelectorAll('p')].find(node => node.textContent === `Your answer: ${selected}`)!;
    expect(answer).toBeTruthy();
    expect(getComputedStyle(answer).whiteSpace).toBe('pre-wrap');
    expect(getComputedStyle(answer).overflowWrap).toBe('anywhere');
});
it('history can reach page 2 and preserves quiz identity on result links',async()=>{vi.mocked(api.listAttemptHistory).mockResolvedValueOnce(page(Array.from({length:20},(_,i)=>({...row,attemptId:a.slice(0,-2)+String(i+10),attemptNumber:21-i})),0,21) as never).mockResolvedValue(page([{...row,status:'submitted',submittedAt:result.submittedAt,scorePercentage:0}],1,21) as never);await mount(`/courses/${c}/quizzes/${q}/history`);await act(async()=>(document.querySelector('[aria-label="Go to page 2"]') as HTMLButtonElement).click());expect(vi.mocked(api.listAttemptHistory).mock.calls.at(-1)?.slice(2,4)).toEqual([1,20]);await click('View result');expect(document.querySelector('output')?.textContent).toContain(`attempts/${a}?quizId=${q}`);});
it('delivered learner Quiz, diagnostic and map destinations are activated only for Learners',()=>{for(const path of [`/courses/${c}/quizzes/${q}`,`/courses/${c}/quizzes/${q}/attempt`,`/courses/${c}/quizzes/${q}/history`,`/courses/${c}/attempts/${a}`,`/courses/${c}/diagnostic`,`/courses/${c}/mastery`]){expect(isDestinationLive(path,'Learner')).toBe(true);expect(isDestinationLive(path,'Instructor')).toBe(false);expect(isDestinationLive(path)).toBe(false);}});
it.each(['result','history'])('denied %s shows the course access handoff',async screen=>{vi.mocked(api.readAttemptResult).mockRejectedValue(new ApiError('http','denied',403));vi.mocked(api.listAttemptHistory).mockRejectedValue(new ApiError('http','denied',403));await mount(screen==='result'?`/courses/${c}/attempts/${a}?quizId=${q}`:`/courses/${c}/quizzes/${q}/history`);expect(text()).toContain('Access denied');expect(document.querySelector(`a[href="/courses/${c}"]`)).not.toBeNull();});
it('a complete current-document navigation summary is used without lookup',async()=>{await mount(undefined,{docInstance:CURRENT_DOC_INSTANCE,sessionGeneration:generation,userId:c,quizSummary:summary});expect(api.listLearnerQuizzes).not.toHaveBeenCalled();expect(api.listAttemptHistory).toHaveBeenCalledOnce();expect(text()).toContain(summary.title);});
it('an incomplete current-document hint still performs a summary lookup',async()=>{await mount(undefined,{docInstance:CURRENT_DOC_INSTANCE,sessionGeneration:generation,userId:c,quizSummary:{...summary,timeLimitSeconds:undefined}});expect(api.listLearnerQuizzes).toHaveBeenCalledOnce();expect(text()).toContain('05:00');});
it('current-document practice difficulty is a display hint and still requires the summary lookup',async()=>{await mount(undefined,{docInstance:CURRENT_DOC_INSTANCE,sessionGeneration:generation,userId:c,courseId:c,quizId:q,provisionalTitle:'Provisional',difficulty:'hard'});expect(api.listLearnerQuizzes).toHaveBeenCalledOnce();expect(text()).toContain('Hard');expect(text()).toContain(summary.title);});
it('initial GET404 renders unavailable copy and the assessments recovery destination', async () => {
    vi.mocked(api.readQuizAttempt).mockRejectedValueOnce(new ApiError('http', 'unavailable', 404));
    await mount(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`);
    expect(document.querySelector('h1')?.textContent).toBe('Attempt not available');
    expect(text()).toContain("This attempt isn't available."); expect(text()).not.toContain('Access denied');
    expect([...document.querySelectorAll('a')].find(a => a.textContent === 'Back to assessments')?.getAttribute('href')).toBe(`/courses/${c}/assessments`);
});
it.each(['complete', 'hint', 'same-user complete', 'same-user hint'] as const)('previous-session %s navigation cannot enter a new session cache or supply display hints', async kind => {
    const previousGeneration = generation;
    const navigation = { docInstance: CURRENT_DOC_INSTANCE, sessionGeneration: previousGeneration, userId: c, courseId: c, quizId: q,
        ...(kind.endsWith('complete') ? { quizSummary: { ...summary, title: 'A private metadata' } } : { provisionalTitle: 'A private hint', difficulty: 'hard' }) };
    await mount(undefined, navigation);
    await act(async () => { lifetime.abort(); root.render(null); });
    generation++; lifetime = new AbortController(); auth = { ...auth, generation, user: { id: kind.startsWith('same-user') ? c : x, displayName: 'Learner B', role: 'Learner' }, sessionSignal: lifetime.signal };
    vi.mocked(api.listLearnerQuizzes).mockClear(); vi.mocked(api.listLearnerQuizzes).mockResolvedValue(page([], 0, 0, 100) as never);
    await mount(undefined, navigation);
    expect(api.listLearnerQuizzes).toHaveBeenCalledOnce(); expect(text()).not.toMatch(/A private|Hard/);
    expect(text()).toContain("Some quiz details couldn't be loaded");
});
it('gapped captured positions render a consistent question ordinal without changing wire identity', async () => {
    const questions = [attempt.questions[0], { ...attempt.questions[0], questionId: q, position: 3, prompt: 'Second captured question' }];
    vi.mocked(api.readQuizAttempt).mockResolvedValueOnce({ ...attempt, questions });
    await mount(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`); await click('Next');
    expect(document.querySelector('fieldset legend')?.textContent).toContain('Question 2 of 2');
    expect(text()).not.toContain('Question 3 of 2'); expect(questions.map(row => row.position)).toEqual([1, 3]);
});
it('result review numbers gapped captured answers in visible order while retaining exact question identities', async () => {
    const answers = [result.answers[0], { ...result.answers[0], questionId: q, position: 3, prompt: 'Second captured answer' }];
    vi.mocked(api.readAttemptResult).mockResolvedValueOnce({ ...result, answers });
    await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);
    expect(text()).toContain('Question 2'); expect(text()).not.toContain('Question 3');
    expect(text()).toContain('Second captured answer'); expect(answers.map(row => row.position)).toEqual([1, 3]);
});

it('restoring an older navigation entry preserves the refreshed server summary', async () => {
    const navigation = { docInstance: CURRENT_DOC_INSTANCE, sessionGeneration: generation, userId: c, quizSummary: { ...summary, title: 'Old navigation title' } };
    await mount(undefined, navigation); expect(text()).toContain('Old navigation title');
    await act(async () => root.render(null));
    rememberQuizSummaries(generation, c, [{ ...summary, title: 'Fresh server title' }], lifetime.signal);
    await mount(undefined, navigation);
    expect(text()).toContain('Fresh server title'); expect(text()).not.toContain('Old navigation title');
    expect(api.listLearnerQuizzes).not.toHaveBeenCalled();
    await act(async () => navigate(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`));
    expect(text()).toContain('Fresh server title'); expect(text()).not.toContain('Old navigation title');
    await act(async () => navigate(`/courses/${c}/attempts/${a}?quizId=${q}`));
    expect(text()).toContain('Fresh server title'); expect(text()).not.toContain('Old navigation title');
});
it.each(['active', 'overdue'] as const)('server %s displays a consistent visible and accessible countdown', async status => {
    vi.mocked(api.readQuizAttempt).mockResolvedValueOnce({ ...attempt, status });
    await mount(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`);
    const timer = document.querySelector('[role="timer"]')!;
    expect(timer.textContent).toBe(status === 'overdue' ? '00:00' : '05:00');
    expect(timer.getAttribute('aria-label')).toBe(status === 'overdue' ? 'Time left 00:00' : 'Time left 05:00');
    expect((document.querySelector('input[type="radio"]') as HTMLInputElement).disabled).toBe(status === 'overdue');
});
it('beforeunload warns through a reverted in-flight save and its corrective confirmation', async () => {
    let resolveFirst!: (value: B3Attempt) => void, resolveCorrection!: (value: B3Attempt) => void;
    vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve; }))
        .mockReturnValueOnce(new Promise(resolve => { resolveCorrection = resolve; }));
    vi.mocked(api.readQuizAttempt).mockResolvedValueOnce({ ...attempt, questions: [{ ...attempt.questions[0], kind: 'multiple_choice' }] });
    await mount(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`);
    const warn = () => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; };
    const answer = () => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(warn()).toBe(false);
    // A local-only reversion requires no warning; no request has been dispatched.
    await act(async () => answer().click()); expect(warn()).toBe(true);
    await act(async () => answer().click()); expect(warn()).toBe(false);
    await act(async () => answer().click()); await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(api.saveQuizAnswers).toHaveBeenCalledOnce();
    await act(async () => answer().click());
    expect(answer().checked).toBe(false); expect(warn()).toBe(true);
    await act(async () => resolveFirst({ ...attempt, questions: [{ ...attempt.questions[0], kind: 'multiple_choice', selectedOptions: [true, false] }] }));
    expect(api.saveQuizAnswers).toHaveBeenCalledTimes(2); expect(warn()).toBe(true);
    await act(async () => resolveCorrection({ ...attempt, questions: [{ ...attempt.questions[0], kind: 'multiple_choice' }] })); expect(warn()).toBe(false);
});

// S9 placement diagnostic (FE09 slice consumed by FE12): server-chosen Quiz, read-only resume, no skip mutation.
const offer={adaptiveEnabled:true,placementOffered:true,placementQuizId:q,currentRecommendation:null};
const diagnosticPath=`/courses/${c}/diagnostic`;
it('diagnostic not offered shows the unavailable state without history or start',async()=>{guidance.mockResolvedValue({adaptiveEnabled:true,placementOffered:false,placementQuizId:null,currentRecommendation:null});await mount(diagnosticPath);expect(text()).toContain("The placement diagnostic isn't available for you in this course.");expect(api.listAttemptHistory).not.toHaveBeenCalled();expect(api.startQuizAttempt).not.toHaveBeenCalled();expect(document.querySelector(`a[href="/courses/${c}/learn"]`)?.textContent).toBe('Back to course');expect(document.querySelector(`a[href="/courses/${c}/mastery"]`)).not.toBeNull();});
it('diagnostic reads the server-chosen Quiz history page 0 size 1 and resumes an active attempt by read only',async()=>{guidance.mockResolvedValue(offer);vi.mocked(api.listAttemptHistory).mockResolvedValue(page([row],0,1,1) as never);await mount(diagnosticPath);expect(vi.mocked(api.listAttemptHistory).mock.calls[0].slice(0,4)).toEqual([c,q,0,1]);expect([...document.querySelectorAll('button')].some(b=>b.textContent==='Start diagnostic')).toBe(false);await click('Resume diagnostic');expect(document.querySelector('output')?.textContent).toBe(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`);expect(api.startQuizAttempt).not.toHaveBeenCalled();expect(api.readQuizAttempt).toHaveBeenCalledOnce();});
it('overdue diagnostic offers Check again and no start',async()=>{guidance.mockResolvedValue(offer);vi.mocked(api.listAttemptHistory).mockResolvedValue(page([{...row,status:'overdue'}],0,1,1) as never);await mount(diagnosticPath);expect(text()).toContain('Your diagnostic is being submitted because time ran out.');expect([...document.querySelectorAll('button')].some(b=>b.textContent==='Start diagnostic'||b.textContent==='Resume diagnostic')).toBe(false);await click('Check again');expect(guidance).toHaveBeenCalledTimes(4);expect(api.listAttemptHistory).toHaveBeenCalledTimes(2);expect(api.startQuizAttempt).not.toHaveBeenCalled();});
it('failed diagnostic history keeps Start diagnostic, which starts once and opens the attempt by identity',async()=>{guidance.mockResolvedValue(offer);vi.mocked(api.listAttemptHistory).mockRejectedValueOnce(new ApiError('network','offline'));vi.mocked(api.startQuizAttempt).mockResolvedValue({...attempt,startStatus:200});await mount(diagnosticPath);expect(text()).toContain("We couldn't check for a diagnostic in progress.");await act(async()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='Start diagnostic')!;b.click();b.click();});expect(api.startQuizAttempt).toHaveBeenCalledOnce();expect(vi.mocked(api.startQuizAttempt).mock.calls[0].slice(0,2)).toEqual([c,q]);expect(document.querySelector('output')?.textContent).toBe(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`);expect(text()).toContain('You already had an attempt in progress.');});
it.each([404,409])('diagnostic start %s reloads guidance and shows that it is no longer available',async status=>{guidance.mockResolvedValueOnce(offer).mockResolvedValue({adaptiveEnabled:true,placementOffered:false,placementQuizId:null,currentRecommendation:null});vi.mocked(api.startQuizAttempt).mockRejectedValue(new ApiError('http','gone',status));await mount(diagnosticPath);await click('Start diagnostic');expect(guidance).toHaveBeenCalledTimes(2);expect(text()).toContain('The placement diagnostic is no longer available.');expect(api.startQuizAttempt).toHaveBeenCalledOnce();});
it('skipping the diagnostic opens the course path without any request',async()=>{guidance.mockResolvedValue(offer);await mount(diagnosticPath);vi.mocked(api.listAttemptHistory).mockClear();await click('Skip and start from the beginning');expect(document.querySelector('output')?.textContent).toBe(`/courses/${c}/learn`);expect(api.startQuizAttempt).not.toHaveBeenCalled();expect(api.listAttemptHistory).not.toHaveBeenCalled();});
it('diagnostic membership refusal is a page state',async()=>{guidance.mockRejectedValue(new ApiError('http','forbidden',403));await mount(diagnosticPath);expect(text()).toContain('Join this course to take the placement diagnostic');expect(api.listAttemptHistory).not.toHaveBeenCalled();});
it('a diagnostic result leads with See your Mastery Map; the quiz intro defers to the diagnostic page',async()=>{const diagnostic={...summary,kind:'diagnostic' as const,title:'Placement'};rememberQuizSummaries(generation,c,[diagnostic],lifetime.signal);await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);const map=document.querySelector<HTMLAnchorElement>(`a[href="/courses/${c}/mastery"]`)!;expect(map.textContent).toBe('See your Mastery Map');expect(map.className).toContain('MuiButton-contained');await act(async()=>{navigate(`/courses/${c}/quizzes/${q}`);});expect(document.querySelector(`a[href="${diagnosticPath}"]`)?.textContent).toBe('Open diagnostic');expect([...document.querySelectorAll('button')].some(b=>b.textContent==='Start quiz')).toBe(false);});

it('submitted diagnostic history after offered guidance never exposes Start',async()=>{guidance.mockResolvedValue(offer);vi.mocked(api.listAttemptHistory).mockResolvedValue(page([{...row,status:'submitted',submittedAt:result.submittedAt,scorePercentage:0}],0,1,1) as never);await mount(diagnosticPath);expect(text()).toContain("You've completed the placement diagnostic.");expect([...host.querySelectorAll('button')].some(b=>b.textContent==='Start diagnostic')).toBe(false);expect(host.querySelector(`a[href="/courses/${c}/attempts/${a}?quizId=${q}"]`)?.textContent).toBe('View diagnostic result');expect(api.startQuizAttempt).not.toHaveBeenCalled();});
it('Start blocks conflicting Skip and double activation until authoritative handoff',async()=>{guidance.mockResolvedValue(offer);let done!:(v:unknown)=>void;vi.mocked(api.startQuizAttempt).mockImplementation(()=>new Promise(r=>{done=r;}) as never);await mount(diagnosticPath);await click('Start diagnostic');const skip=[...host.querySelectorAll<HTMLElement>('a')].find(b=>b.textContent==='Skip and start from the beginning')!;expect(skip.getAttribute('aria-disabled')).toBe('true');await act(async()=>skip.click());expect(host.querySelector('output')?.textContent).toBe(diagnosticPath);expect(api.startQuizAttempt).toHaveBeenCalledOnce();await act(async()=>done({...attempt,startStatus:201}));expect(host.querySelector('output')?.textContent).toContain('/attempt?attemptId=');});
it('409 with stale offered guidance and overdue history recovers without a second start',async()=>{guidance.mockResolvedValue(offer);vi.mocked(api.listAttemptHistory).mockResolvedValueOnce(page() as never).mockResolvedValue(page([{...row,status:'overdue'}],0,1,1) as never);vi.mocked(api.startQuizAttempt).mockRejectedValue(new ApiError('http','conflict',409));await mount(diagnosticPath);await click('Start diagnostic');expect(text()).toContain('Your diagnostic is being submitted because time ran out.');expect(text()).not.toContain('no longer available');expect([...host.querySelectorAll('button')].some(b=>b.textContent==='Start diagnostic')).toBe(false);await click('Check again');expect(api.startQuizAttempt).toHaveBeenCalledOnce();});
it.each([false,true])('S9 placement identity normalizes alphabetic quiz and course UUIDs in both directions (%s)',async reverse=>{
    const course='abcdef01-0000-4000-8000-000000000001',quiz='abcdef02-0000-4000-8000-000000000002';
    const offered=reverse?quiz.toUpperCase():quiz, requested=reverse?quiz:quiz.toUpperCase();
    const offeredCourse=reverse?course.toUpperCase():course, resultCourse=reverse?course:course.toUpperCase();
    guidance.mockResolvedValue({...offer,placementQuizId:offered});
    vi.mocked(api.readAttemptResult).mockResolvedValue({...result,courseId:resultCourse,quizId:requested});
    vi.mocked(api.startQuizAttempt).mockResolvedValue({...attempt,courseId:offeredCourse,quizId:offered,startStatus:201});
    vi.mocked(api.readQuizAttempt).mockResolvedValue({...attempt,courseId:offeredCourse,quizId:offered});
    await mount(`/courses/${offeredCourse}/diagnostic`);
    expect(api.listAttemptHistory).toHaveBeenCalledWith(offeredCourse,offered,0,1,expect.anything());
    await click('Start diagnostic');
    guidance.mockResolvedValue({adaptiveEnabled:false,currentRecommendation:null});
    await act(async()=>navigate(`/courses/${resultCourse}/attempts/${a}?quizId=${requested}`));
    expect(api.readAttemptResult).toHaveBeenCalledWith(resultCourse,requested,a,expect.anything());
    const map=host.querySelector<HTMLAnchorElement>(`a[href="/courses/${resultCourse}/mastery"]`)!;
    expect(map.textContent).toBe('See your Mastery Map');expect(map.className).toContain('MuiButton-contained');
    expect(text()).toContain('Quiz result');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();
    vi.mocked(api.readAttemptResult).mockResolvedValue({...result,courseId:resultCourse,quizId:x});
    await act(async()=>navigate(`/courses/${resultCourse}/attempts/${a}?quizId=${x}`));
    expect(host.querySelector(`a[href="/courses/${resultCourse}/mastery"]`)?.textContent).toBe('Open Mastery Map');
});
it('a withdrawn offer, another session or another course never marks a result as the diagnostic',async()=>{const stale=new AbortController();rememberPlacementQuiz(generation-1,c,q,stale.signal);rememberPlacementQuiz(generation,x,q,lifetime.signal);const ended=new AbortController();ended.abort();rememberPlacementQuiz(generation,c,q,ended.signal);guidance.mockResolvedValue({...offer,placementOffered:false,placementQuizId:null});await mount(diagnosticPath);expect(text()).toContain("isn't available");guidance.mockResolvedValue({adaptiveEnabled:false,currentRecommendation:null});await act(async()=>navigate(`/courses/${c}/attempts/${a}?quizId=${q}`));expect(host.querySelector(`a[href="/courses/${c}/mastery"]`)?.textContent).toBe('Open Mastery Map');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();});
// S12 starts no list lookup (DESIGN r12): without a held summary a diagnostic result keeps the generic secondary Map handoff.
it('cold diagnostic result entry starts no lookup and never infers diagnostic kind',async()=>{vi.mocked(api.listLearnerQuizzes).mockResolvedValue(page([{...summary,kind:'diagnostic'}],0,1,100) as never);await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);expect(text()).toContain('Quiz result');expect(text()).toContain('Question review');const map=host.querySelector<HTMLAnchorElement>(`a[href="/courses/${c}/mastery"]`)!;expect(map.textContent).toBe('Open Mastery Map');expect(map.className).not.toContain('MuiButton-contained');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();});

it('unknown Start outcome followed by failed history cannot replay until a successful authoritative check',async()=>{guidance.mockResolvedValue(offer);vi.mocked(api.listAttemptHistory).mockResolvedValueOnce(page() as never).mockRejectedValueOnce(new ApiError('network','offline')).mockResolvedValue(page([row],0,1,1) as never);vi.mocked(api.startQuizAttempt).mockRejectedValue(new ApiError('network','unknown'));await mount(diagnosticPath);await click('Start diagnostic');expect([...host.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent==='Start diagnostic')?.disabled).toBe(true);await click('Try again');expect(host.querySelector(`a[href="/courses/${c}/quizzes/${q}/attempt?attemptId=${a}"]`)?.textContent).toBe('Resume diagnostic');expect(api.startQuizAttempt).toHaveBeenCalledOnce();});
it('leaving during committed Start discards handoff and returning recovers by history without another start',async()=>{guidance.mockResolvedValue(offer);let done!:(v:unknown)=>void;vi.mocked(api.startQuizAttempt).mockImplementation(()=>new Promise(r=>{done=r;}) as never);await mount(diagnosticPath);await click('Start diagnostic');await act(async()=>navigate(`/courses/${c}/learn`));await act(async()=>done({...attempt,startStatus:201}));expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/learn`);vi.mocked(api.listAttemptHistory).mockResolvedValue(page([row],0,1,1) as never);await act(async()=>navigate(diagnosticPath));expect(text()).toContain('Resume diagnostic');expect(api.startQuizAttempt).toHaveBeenCalledOnce();});
it('session end while Start is pending never hands its attempt to a replacement session',async()=>{guidance.mockResolvedValue(offer);let done!:(v:unknown)=>void;vi.mocked(api.startQuizAttempt).mockImplementation(()=>new Promise(r=>{done=r;}) as never);await mount(diagnosticPath);await click('Start diagnostic');await act(async()=>lifetime.abort());await act(async()=>done({...attempt,startStatus:201}));expect(host.querySelector('output')?.textContent).toBe(diagnosticPath);expect(api.readQuizAttempt).not.toHaveBeenCalled();});

it.each([404,409].flatMap(status=>['empty','failed'].map(history=>({status,history}))))('known refusal $status with $history history remains read-only after unchanged guidance',async({status,history})=>{
    guidance.mockResolvedValue(offer);
    vi.mocked(api.startQuizAttempt).mockRejectedValue(new ApiError('http','refused',status));
    vi.mocked(api.listAttemptHistory).mockResolvedValueOnce(page([],0,0,1) as never);
    if(history==='failed')vi.mocked(api.listAttemptHistory).mockRejectedValue(new ApiError('network','offline'));
    await mount(diagnosticPath);await click('Start diagnostic');
    expect(text()).toContain('The placement diagnostic is no longer available.');
    expect([...host.querySelectorAll('button')].some(b=>b.textContent==='Start diagnostic')).toBe(false);
    expect(text()).not.toContain('Starting reopens');
    await click('Check again');await click('Check again');
    expect(guidance).toHaveBeenCalledTimes(4);expect(api.startQuizAttempt).toHaveBeenCalledOnce();
    expect([...host.querySelectorAll('button')].some(b=>b.textContent==='Start diagnostic')).toBe(false);
    await act(async()=>vi.advanceTimersByTimeAsync(30000));expect(guidance).toHaveBeenCalledTimes(4);
});
it.each(['active','overdue','submitted'] as const)('known refusal recovers %s by reads and clears contradictory notices',async status=>{
    guidance.mockResolvedValue(offer);vi.mocked(api.startQuizAttempt).mockRejectedValue(new ApiError('http','refused',409));
    vi.mocked(api.listAttemptHistory).mockResolvedValueOnce(page([],0,0,1) as never).mockResolvedValue(page([{...row,status,...(status==='submitted'?{submittedAt:result.submittedAt,scorePercentage:0}:{})}],0,1,1) as never);
    await mount(diagnosticPath);await click('Start diagnostic');expect(text()).not.toContain('no longer available');
    expect([...host.querySelectorAll('button')].some(b=>b.textContent==='Start diagnostic')).toBe(false);
    if(status==='active'){await click('Resume diagnostic');expect(api.readQuizAttempt).toHaveBeenCalledOnce();}
    else if(status==='overdue'){await click('Check again');expect(text()).toContain('being submitted because time ran out');}
    else {await click('View diagnostic result');expect(api.readAttemptResult).toHaveBeenCalledWith(c,q,a,expect.anything());}
    expect(api.startQuizAttempt).toHaveBeenCalledOnce();
});
it('known refusal releases only a new authoritative placement identity and drops its notice',async()=>{
    const first='abcdef02-0000-4000-8000-000000000002',next='abcdef03-0000-4000-8000-000000000003';guidance.mockResolvedValue({...offer,placementQuizId:first});
    vi.mocked(api.startQuizAttempt).mockRejectedValueOnce(new ApiError('http','refused',404)).mockResolvedValue({...attempt,quizId:next,startStatus:201});
    vi.mocked(api.readQuizAttempt).mockResolvedValue({...attempt,quizId:next});
    await mount(diagnosticPath);await click('Start diagnostic');
    // Case changes alone are the same refused identity.
    guidance.mockResolvedValue({...offer,placementQuizId:first.toUpperCase()});await click('Check again');
    expect([...host.querySelectorAll('button')].some(b=>b.textContent==='Start diagnostic')).toBe(false);
    guidance.mockResolvedValue({...offer,placementQuizId:next});await click('Check again');
    expect(text()).not.toContain('no longer available');await click('Start diagnostic');
    expect(vi.mocked(api.startQuizAttempt).mock.calls.map(args=>args.slice(0,2))).toEqual([[c,first],[c,next]]);
    expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/quizzes/${next}/attempt?attemptId=${a}`);
});
it.each(['course','session'] as const)('known refusal never crosses a production %s route boundary',async boundary=>{
    guidance.mockResolvedValue(offer);vi.mocked(api.startQuizAttempt).mockRejectedValueOnce(new ApiError('http','refused',409));
    await mount(diagnosticPath);await click('Start diagnostic');
    if(boundary==='session'){
        await act(async()=>{lifetime.abort();root.render(null);});generation++;lifetime=new AbortController();
        auth={...auth,generation,user:{id:x,displayName:'Learner B',role:'Learner'},sessionSignal:lifetime.signal};await mount(diagnosticPath);
    }else await act(async()=>navigate(`/courses/${x}/diagnostic`));
    expect(text()).not.toContain('no longer available');expect([...host.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent==='Start diagnostic')?.disabled).toBe(false);
});
it('known refusal followed by membership denial never offers Start',async()=>{
    guidance.mockResolvedValueOnce(offer).mockRejectedValue(new ApiError('http','denied',403));vi.mocked(api.startQuizAttempt).mockRejectedValue(new ApiError('http','denied',403));
    await mount(diagnosticPath);await click('Start diagnostic');expect(text()).toContain('Join this course');expect(text()).not.toContain('Start diagnostic');expect(api.startQuizAttempt).toHaveBeenCalledOnce();
});
it('placement memory is purged when a live session ends after a successful write',async()=>{
    rememberPlacementQuiz(generation,c,q,lifetime.signal);await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);
    expect(text()).toContain('See your Mastery Map');await act(async()=>{lifetime.abort();root.render(null);});
    lifetime=new AbortController();auth={...auth,sessionSignal:lifetime.signal};await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);
    expect(text()).not.toContain('See your Mastery Map');expect(text()).toContain('Open Mastery Map');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();
});
it.each(['practice','test'] as const)('held %s summary takes precedence over placement display memory',async kind=>{
    rememberPlacementQuiz(generation,c,q,lifetime.signal);rememberQuizSummaries(generation,c,[{...summary,kind}],lifetime.signal);
    await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);expect(text()).not.toContain('See your Mastery Map');expect(text()).toContain('Open Mastery Map');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();
});
it('superseded S9 history cannot publish placement memory',async()=>{
    guidance.mockResolvedValue(offer);let finish!:(v:never)=>void;vi.mocked(api.listAttemptHistory).mockReturnValue(new Promise(resolve=>{finish=resolve;}));
    await mount(diagnosticPath);await act(async()=>navigate(`/courses/${c}/attempts/${a}?quizId=${q}`));
    await act(async()=>finish(page([row],0,1,1) as never));expect(text()).not.toContain('See your Mastery Map');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();
});
it('Strict Mode remount keeps successful current-session placement display evidence',async()=>{
    rememberPlacementQuiz(generation,c,q,lifetime.signal);
    await act(async()=>root.render(<StrictMode><ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}><MemoryRouter initialEntries={[`/courses/${c}/attempts/${a}?quizId=${q}`]}><Routes><Route path="/courses/:courseId/attempts/:attemptId" element={<ResultRoute/>}/></Routes></MemoryRouter></AuthContext.Provider></ThemeProvider></StrictMode>));
    expect(text()).toContain('See your Mastery Map');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();
});
it.each(['practice','test'] as const)('an unattempted placement offer cannot misclassify a later %s result after an Instructor edit',async kind=>{
    guidance.mockResolvedValue(offer);await mount(diagnosticPath);
    // CT23 permits hidden, never-attempted Quiz replacement. Another document starts/submits
    // the changed Quiz; this document then reads its valid result without a held summary.
    guidance.mockResolvedValue({...offer,placementOffered:false,placementQuizId:null});
    await act(async()=>navigate(`/courses/${c}/attempts/${a}?quizId=${q}`,{state:{quizSummary:{...summary,kind}}}));
    expect(text()).toContain('Question review');expect(text()).not.toContain('See your Mastery Map');
    expect(text()).toContain('Open Mastery Map');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();
});
it('a definition change between the offer and Start never writes stale placement identity',async()=>{
    guidance.mockResolvedValueOnce(offer).mockResolvedValue({...offer,placementOffered:false,placementQuizId:null});
    await mount(diagnosticPath);await click('Start diagnostic');
    await act(async()=>navigate(`/courses/${c}/attempts/${a}?quizId=${q}`));
    expect(text()).toContain('Open Mastery Map');expect(text()).not.toContain('See your Mastery Map');
    expect(api.startQuizAttempt).toHaveBeenCalledOnce();expect(api.listLearnerQuizzes).not.toHaveBeenCalled();
});
it('a definition change before the history response cannot establish stale placement identity',async()=>{
    guidance.mockResolvedValueOnce(offer).mockResolvedValue({...offer,placementOffered:false,placementQuizId:null});
    vi.mocked(api.listAttemptHistory).mockResolvedValue(page([row],0,1,1) as never);
    await mount(diagnosticPath);await act(async()=>navigate(`/courses/${c}/attempts/${a}?quizId=${q}`));
    expect(text()).not.toContain('See your Mastery Map');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();
});
it('failed post-Start display confirmation preserves a committed attempt without replay or unknown notice',async()=>{
    guidance.mockResolvedValueOnce(offer).mockRejectedValue(new ApiError('network','offline'));
    await mount(diagnosticPath);await click('Start diagnostic');
    expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`);
    expect(api.startQuizAttempt).toHaveBeenCalledOnce();expect(text()).not.toContain("couldn't confirm whether");
});
it.each(['departure','session end'] as const)('post-Start placement confirmation follows document-session lifetime after %s',async boundary=>{
    let finish!:(value:typeof offer)=>void;guidance.mockResolvedValueOnce(offer).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
    await mount(diagnosticPath);await click('Start diagnostic');expect(api.startQuizAttempt).toHaveBeenCalledOnce();
    if(boundary==='departure')await act(async()=>navigate(`/courses/${c}/learn`));
    else await act(async()=>{lifetime.abort();root.render(null);});
    await act(async()=>finish(offer));
    if(boundary==='session end'){lifetime=new AbortController();auth={...auth,sessionSignal:lifetime.signal};await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);}
    else await act(async()=>navigate(`/courses/${c}/attempts/${a}?quizId=${q}`));
    expect(text()).toContain(boundary==='session end'?'Open Mastery Map':'See your Mastery Map');expect(api.startQuizAttempt).toHaveBeenCalledOnce();
});
it('S12 result retry, guidance retry and history return remain lookup-free',async()=>{
    vi.mocked(api.readAttemptResult).mockRejectedValueOnce(new ApiError('http','pending',409)).mockResolvedValue(result);
    guidance.mockRejectedValueOnce(new ApiError('network','offline')).mockResolvedValue({adaptiveEnabled:false,currentRecommendation:null});
    await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);await click('Try again');expect(text()).toContain('Question review');
    await click('Try again');await click('Attempt history');
    vi.mocked(api.listAttemptHistory).mockResolvedValue(page([{...row,status:'submitted',submittedAt:result.submittedAt,scorePercentage:0}],0,1) as never);
    await act(async()=>navigate(`/courses/${c}/attempts/${a}?quizId=${q}`));
    expect(text()).toContain('Question review');expect(api.listLearnerQuizzes).not.toHaveBeenCalled();
});
it.each([200,201] as const)('committed diagnostic Start %s opens questions while optional confirmation is pending',async startStatus=>{
    guidance.mockResolvedValueOnce(offer).mockReturnValueOnce(new Promise(()=>{}));
    vi.mocked(api.startQuizAttempt).mockResolvedValue({...attempt,startStatus});
    await mount(diagnosticPath);await click('Start diagnostic');
    expect(host.querySelector('output')?.textContent).toBe(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`);
    expect(host.querySelector('input[type="radio"]')).not.toBeNull();expect(text()).not.toContain('Starting…');
    expect(api.startQuizAttempt).toHaveBeenCalledOnce();expect(api.readQuizAttempt).toHaveBeenCalledOnce();
});
it('active diagnostic history exposes Resume while optional confirmation is pending',async()=>{
    guidance.mockResolvedValueOnce(offer).mockReturnValueOnce(new Promise(()=>{}));
    vi.mocked(api.listAttemptHistory).mockResolvedValue(page([row],0,1,1) as never);
    await mount(diagnosticPath);await click('Resume diagnostic');
    expect(host.querySelector('input[type="radio"]')).not.toBeNull();expect(api.startQuizAttempt).not.toHaveBeenCalled();
});
it('late placement confirmation updates an already admitted result without another request',async()=>{
    let finish!:(value:typeof offer)=>void;
    guidance.mockResolvedValueOnce(offer).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;})).mockResolvedValue({adaptiveEnabled:false,currentRecommendation:null});
    await mount(diagnosticPath);await click('Start diagnostic');
    await act(async()=>navigate(`/courses/${c}/attempts/${a}?quizId=${q}`));
    expect(text()).toContain('Question review');expect(text()).toContain('Open Mastery Map');
    const resultReads=vi.mocked(api.readAttemptResult).mock.calls.length,guidanceReads=guidance.mock.calls.length;
    await act(async()=>finish(offer));
    expect(text()).toContain('See your Mastery Map');expect(api.readAttemptResult).toHaveBeenCalledTimes(resultReads);
    expect(guidance).toHaveBeenCalledTimes(guidanceReads);expect(api.listLearnerQuizzes).not.toHaveBeenCalled();expect(api.startQuizAttempt).toHaveBeenCalledOnce();
});
it.each(['withdrawn','different quiz','session replacement','different course','denied result'] as const)('late placement evidence preserves the %s boundary',async boundary=>{
    let finish!:(value:unknown)=>void;
    guidance.mockResolvedValueOnce(offer).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;})).mockResolvedValue({adaptiveEnabled:false,currentRecommendation:null});
    await mount(diagnosticPath);await click('Start diagnostic');
    if(boundary==='session replacement'){
        await act(async()=>{lifetime.abort();root.render(null);});generation++;lifetime=new AbortController();
        auth={...auth,generation,user:{id:x,displayName:'Learner B',role:'Learner'},sessionSignal:lifetime.signal};
        await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);
    }else{
        if(boundary==='different course')vi.mocked(api.readAttemptResult).mockResolvedValue({...result,courseId:x});
        if(boundary==='denied result')vi.mocked(api.readAttemptResult).mockRejectedValue(new ApiError('http','denied',403));
        await act(async()=>navigate(`/courses/${boundary==='different course'?x:c}/attempts/${a}?quizId=${q}`));
    }
    await act(async()=>finish(boundary==='withdrawn'?{...offer,placementOffered:false,placementQuizId:null}:boundary==='different quiz'?{...offer,placementQuizId:x}:offer));
    expect(text()).not.toContain('See your Mastery Map');
    expect(text()).toContain(boundary==='denied result'?'Access denied':'Open Mastery Map');
    expect(api.listLearnerQuizzes).not.toHaveBeenCalled();expect(api.startQuizAttempt).toHaveBeenCalledOnce();
});
it('late confirmation rejection cannot replace an admitted result with unknown Start recovery',async()=>{
    let fail!:(error:ApiError)=>void;
    guidance.mockResolvedValueOnce(offer).mockImplementationOnce(()=>new Promise((_,reject)=>{fail=reject;})).mockResolvedValue({adaptiveEnabled:false,currentRecommendation:null});
    await mount(diagnosticPath);await click('Start diagnostic');await act(async()=>navigate(`/courses/${c}/attempts/${a}?quizId=${q}`));
    await act(async()=>fail(new ApiError('network','offline')));
    expect(text()).toContain('Question review');expect(text()).toContain('Open Mastery Map');
    expect(text()).not.toContain("couldn't confirm whether");expect(api.startQuizAttempt).toHaveBeenCalledOnce();
});
it('late diagnostic confirmation survives same-session renewal past the original token expiry',async()=>{
    const now=Date.now();let session={generation,accessToken:'synthetic-old',expiresAt:now+1000,signal:lifetime.signal};
    const unbind=bindAuthSession({capture:()=>session,isCurrent:g=>g===generation&&Date.now()<session.expiresAt,invalidate:vi.fn()});
    let finish!:(value:Response)=>void;
    const fetcher=vi.fn<typeof fetch>().mockImplementation(()=>new Promise<Response>(resolve=>{finish=resolve;}));
    vi.stubEnv('VITE_API_BASE_URL','/api');vi.stubGlobal('fetch',fetcher);
    guidance.mockResolvedValueOnce(offer).mockImplementationOnce(b6ReadAdaptiveGuidance).mockResolvedValue({adaptiveEnabled:false,currentRecommendation:null});
    try {
        await mount(diagnosticPath);await click('Start diagnostic');
        await act(async()=>navigate(`/courses/${c}/attempts/${a}?quizId=${q}`));
        expect(text()).toContain('Question review');expect(text()).toContain('Open Mastery Map');
        const resultReads=vi.mocked(api.readAttemptResult).mock.calls.length,guidanceReads=guidance.mock.calls.length;
        session={...session,accessToken:'synthetic-renewed',expiresAt:now+60000};
        await act(async()=>vi.advanceTimersByTimeAsync(2000));
        await act(async()=>finish(new Response(JSON.stringify({...offer,courseId:c,lessons:[]}),{status:200,headers:{'Content-Type':'application/json'}})));
        expect(text()).toContain('See your Mastery Map');expect(api.readAttemptResult).toHaveBeenCalledTimes(resultReads);
        expect(guidance).toHaveBeenCalledTimes(guidanceReads);expect(api.listLearnerQuizzes).not.toHaveBeenCalled();expect(api.startQuizAttempt).toHaveBeenCalledOnce();
        expect(fetcher).toHaveBeenCalledOnce();expect(new Headers(fetcher.mock.calls[0][1]?.headers).get('Authorization')).toBe('Bearer synthetic-old');
    }finally{unbind();vi.unstubAllEnvs();}
});

it('PR359 restores the attempted history page after result and Back, re-reading and reconciling current bounds', async () => {
    vi.mocked(api.listAttemptHistory).mockImplementation(async (_, __, index) => page([{ ...row, status: 'submitted', submittedAt: result.submittedAt, scorePercentage: 0 }], index, 21) as never);
    await act(async () => root.render(<ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}><MemoryRouter initialEntries={[`/courses/${c}/quizzes/${q}/history`]}><NavigationHistoryProvider scope={`Learner:${generation}`} sessionSignal={lifetime.signal} describe={() => null}><Probe /><Routes><Route path="/courses/:courseId/quizzes/:quizId/history" element={<LiveAttemptHistoryPage courseId={c} quizId={q} />} /><Route path="/courses/:courseId/attempts/:attemptId" element={<ResultRoute />} /></Routes></NavigationHistoryProvider></MemoryRouter></AuthContext.Provider></ThemeProvider>));
    await act(async () => (document.querySelector('button[aria-label="Go to next page"]') as HTMLButtonElement).click());
    expect(api.listAttemptHistory).toHaveBeenLastCalledWith(c, q, 1, 20, expect.anything());
    const href = `/courses/${c}/attempts/${a}?quizId=${q}`;
    expect(document.querySelector(`a[href="${href}"]`)).not.toBeNull();
    await click('View result'); expect(text()).toContain('Question review');
    await act(async () => navigate(-1));
    expect(api.listAttemptHistory).toHaveBeenLastCalledWith(c, q, 1, 20, expect.anything());
    await click('View result');
    vi.mocked(api.listAttemptHistory).mockImplementation(async (_, __, index) => page(index === 0 ? [{ ...row, status: 'submitted', submittedAt: result.submittedAt, scorePercentage: 0 }] : [], index, 1) as never);
    await act(async () => navigate(-1));
    expect(vi.mocked(api.listAttemptHistory).mock.calls.slice(-2).map(args => args[2])).toEqual([1, 0]);
});

it.each([0, 1, 21])('PR359 keeps restored history loading until the corrected page settles with %s remaining attempts', async total => {
    const submitted = { ...row, status: 'submitted', submittedAt: result.submittedAt, scorePercentage: 0 };
    vi.mocked(api.listAttemptHistory).mockImplementation(async (_, __, index) => page([submitted], index, 81) as never);
    await act(async () => root.render(<ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}><MemoryRouter initialEntries={[`/courses/${c}/quizzes/${q}/history`]}><NavigationHistoryProvider scope={`Learner:${generation}`} sessionSignal={lifetime.signal} describe={() => null}><Probe /><Routes><Route path="/courses/:courseId/quizzes/:quizId/history" element={<LiveAttemptHistoryPage courseId={c} quizId={q} />} /><Route path="/courses/:courseId/attempts/:attemptId" element={<ResultRoute />} /></Routes></NavigationHistoryProvider></MemoryRouter></AuthContext.Provider></ThemeProvider>));
    await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="Go to page 5"]')!.click());
    await click('View result');
    let release!: () => void;
    const held = new Promise<void>(done => { release = done; });
    const corrected = Math.max(0, Math.ceil(total / 20) - 1);
    vi.mocked(api.listAttemptHistory).mockImplementation(async (_, __, index) => {
        if (index === corrected) await held;
        return page(index === corrected && total ? [submitted] : [], index, total) as never;
    });
    const observations: string[] = [];
    const observer = new MutationObserver(records => observations.push(text(), ...records.flatMap(record => [...record.addedNodes].map(node => node.textContent ?? ''))));
    observer.observe(host, { childList: true, subtree: true });
    try {
        await act(async () => navigate(-1));
        expect(vi.mocked(api.listAttemptHistory).mock.calls.map(args => args[2])).toEqual([0, 4, 4, corrected]);
        expect(text()).toContain('Loading attempt history');
        expect(observations.some(value => value.includes('No attempts yet'))).toBe(false);
        await act(async () => release());
        expect(text()).not.toContain('Loading attempt history');
        expect(text()).toContain(total ? 'View result' : 'No attempts yet');
        expect(api.listAttemptHistory).toHaveBeenCalledTimes(4);
        expect(api.startQuizAttempt).not.toHaveBeenCalled();
    } finally { observer.disconnect(); await act(async () => release()); }
});
