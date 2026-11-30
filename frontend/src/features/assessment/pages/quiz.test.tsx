// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { appTheme } from '../../../app/theme/theme';
import { AuthContext } from '../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../app/providers/AuthProvider';
import { ApiError } from '../../../shared/types/apiTypes';
import * as api from '../api/quizApi';
import { LiveDiagnosticPage, LiveQuizIntroPage, LiveQuizAttemptPage } from './QuizAttemptPage';
import { LiveQuizResultPage } from './QuizResultPage';
import { LiveAttemptHistoryPage } from './AttemptHistoryPage';
import { rememberQuizSummaries, CURRENT_DOC_INSTANCE } from '../hooks/useQuizSummary';
import type { B3Attempt, B3AttemptResult } from '../types/assessmentTypes';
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
async function mount(path=`/courses/${c}/quizzes/${q}`,state:unknown=null){await act(async()=>root.render(<ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}><MemoryRouter initialEntries={[{pathname:path.split('?')[0],search:path.includes('?')?'?'+path.split('?')[1]:'',state}]}><Probe/><Routes><Route path="/courses/:courseId/quizzes/:quizId" element={<LiveQuizIntroPage courseId={c} quizId={q} courseTitle="Course"/>}/><Route path="/courses/:courseId/quizzes/:quizId/attempt" element={<LiveQuizAttemptPage courseId={c} quizId={q}/>}/><Route path="/courses/:courseId/quizzes/:quizId/history" element={<LiveAttemptHistoryPage courseId={c} quizId={q}/>}/><Route path="/courses/:courseId/attempts/:attemptId" element={<LiveQuizResultPage courseId={c} attemptId={a} readGuidance={guidance}/>}/><Route path="/courses/:courseId/diagnostic" element={<LiveDiagnosticPage courseId={c} readGuidance={guidance}/>}/></Routes></MemoryRouter></AuthContext.Provider></ThemeProvider>));}
const text=()=>document.body.textContent??'';
async function click(label:string){await act(async()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent===label);expect(b).toBeTruthy();b!.click();});}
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
it('overdue diagnostic offers Check again and no start',async()=>{guidance.mockResolvedValue(offer);vi.mocked(api.listAttemptHistory).mockResolvedValue(page([{...row,status:'overdue'}],0,1,1) as never);await mount(diagnosticPath);expect(text()).toContain('Your diagnostic is being submitted because time ran out.');expect([...document.querySelectorAll('button')].some(b=>b.textContent==='Start diagnostic'||b.textContent==='Resume diagnostic')).toBe(false);await click('Check again');expect(guidance).toHaveBeenCalledTimes(2);expect(api.listAttemptHistory).toHaveBeenCalledTimes(2);expect(api.startQuizAttempt).not.toHaveBeenCalled();});
it('failed diagnostic history keeps Start diagnostic, which starts once and opens the attempt by identity',async()=>{guidance.mockResolvedValue(offer);vi.mocked(api.listAttemptHistory).mockRejectedValueOnce(new ApiError('network','offline'));vi.mocked(api.startQuizAttempt).mockResolvedValue({...attempt,startStatus:200});await mount(diagnosticPath);expect(text()).toContain("We couldn't check for a diagnostic in progress.");await act(async()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='Start diagnostic')!;b.click();b.click();});expect(api.startQuizAttempt).toHaveBeenCalledOnce();expect(vi.mocked(api.startQuizAttempt).mock.calls[0].slice(0,2)).toEqual([c,q]);expect(document.querySelector('output')?.textContent).toBe(`/courses/${c}/quizzes/${q}/attempt?attemptId=${a}`);expect(text()).toContain('You already had an attempt in progress.');});
it.each([404,409])('diagnostic start %s reloads guidance and shows that it is no longer available',async status=>{guidance.mockResolvedValueOnce(offer).mockResolvedValue({adaptiveEnabled:true,placementOffered:false,placementQuizId:null,currentRecommendation:null});vi.mocked(api.startQuizAttempt).mockRejectedValue(new ApiError('http','gone',status));await mount(diagnosticPath);await click('Start diagnostic');expect(guidance).toHaveBeenCalledTimes(2);expect(text()).toContain('The placement diagnostic is no longer available.');expect(api.startQuizAttempt).toHaveBeenCalledOnce();});
it('skipping the diagnostic opens the course path without any request',async()=>{guidance.mockResolvedValue(offer);await mount(diagnosticPath);vi.mocked(api.listAttemptHistory).mockClear();await click('Skip and start from the beginning');expect(document.querySelector('output')?.textContent).toBe(`/courses/${c}/learn`);expect(api.startQuizAttempt).not.toHaveBeenCalled();expect(api.listAttemptHistory).not.toHaveBeenCalled();});
it('diagnostic membership refusal is a page state',async()=>{guidance.mockRejectedValue(new ApiError('http','forbidden',403));await mount(diagnosticPath);expect(text()).toContain('Join this course to take the placement diagnostic');expect(api.listAttemptHistory).not.toHaveBeenCalled();});
it('a diagnostic result leads with See your Mastery Map; the quiz intro defers to the diagnostic page',async()=>{const diagnostic={...summary,kind:'diagnostic' as const,title:'Placement'};rememberQuizSummaries(generation,c,[diagnostic],lifetime.signal);await mount(`/courses/${c}/attempts/${a}?quizId=${q}`);const map=document.querySelector<HTMLAnchorElement>(`a[href="/courses/${c}/mastery"]`)!;expect(map.textContent).toBe('See your Mastery Map');expect(map.className).toContain('MuiButton-contained');await act(async()=>{navigate(`/courses/${c}/quizzes/${q}`);});expect(document.querySelector(`a[href="${diagnosticPath}"]`)?.textContent).toBe('Open diagnostic');expect([...document.querySelectorAll('button')].some(b=>b.textContent==='Start quiz')).toBe(false);});
