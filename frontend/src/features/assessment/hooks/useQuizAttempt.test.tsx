// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../app/providers/AuthProvider';
import { ApiError } from '../../../shared/types/apiTypes';
import * as api from '../api/quizApi';
import type { B3Attempt, B3AttemptRead, B3AttemptResult } from '../types/assessmentTypes';
import { useQuizAttempt } from './useQuizAttempt';
vi.mock('../api/quizApi',async original=>({...await original<typeof import('../api/quizApi')>(),readQuizAttempt:vi.fn(),saveQuizAnswers:vi.fn(),submitQuizAttempt:vi.fn()}));
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const c='00000000-0000-4000-8000-000000000001',q='00000000-0000-4000-8000-000000000002',a='00000000-0000-4000-8000-000000000003',x='00000000-0000-4000-8000-000000000004',b='00000000-0000-4000-8000-000000000005';
let root:Root,host:HTMLDivElement,auth:AuthContextValue,lifetime:AbortController,hook:ReturnType<typeof useQuizAttempt>,generation=0,activeGeneration=0;
let attempt:B3Attempt,result:B3AttemptResult;
const deferred=<T,>()=>{let resolve!:(v:T)=>void,reject!:(e:unknown)=>void;const promise=new Promise<T>((y,n)=>{resolve=y;reject=n;});return{promise,resolve,reject};};
function Probe({id=a,course=c,quiz=q}:{id?:string;course?:string;quiz?:string}){hook=useQuizAttempt(course,quiz,id);return <span>{hook.saveState}:{hook.attempt?.attemptId}</span>;}
async function mount(id=a,course=c,quiz=q){await act(async()=>root.render(<AuthContext.Provider value={auth}><Probe id={id} course={course} quiz={quiz}/></AuthContext.Provider>));}
async function edit(mask=[true,false]){await act(async()=>hook.setAnswer(x,mask));}
const payload=(mask=[true,false])=>({answers:[{questionId:x,selectedOptions:mask}]});
const masks=(mask:boolean[])=>({...attempt,questions:[{...attempt.questions[0],selectedOptions:mask}]});
beforeEach(()=>{
    vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-29T00:00:00Z'));generation++;activeGeneration=generation;lifetime=new AbortController();
    host=document.createElement('div');document.body.append(host);root=createRoot(host);
    auth={user:{id:c,displayName:'Learner',role:'Learner'},generation,isAuthenticated:true,restoring:false,isCurrent:g=>g===activeGeneration&&!lifetime.signal.aborted,sessionSignal:lifetime.signal,login:vi.fn(),register:vi.fn(),logout:vi.fn(),rememberProfile:vi.fn(),startPath:'/home',consumeReturn:()=>'/home'};
    attempt={courseId:c,quizId:q,attemptId:a,attemptNumber:1,startedAt:'2026-11-29T00:00:00Z',expiresAt:'2026-11-29T00:05:00Z',status:'active',questions:[{questionId:x,position:1,prompt:'Question',kind:'single_choice',options:['A','B'],selectedOptions:[false,false]}]};
    result={courseId:c,quizId:q,attemptId:a,attemptNumber:1,startedAt:attempt.startedAt,expiresAt:attempt.expiresAt,status:'submitted',submittedAt:'2026-11-29T00:01:00Z',scorePercentage:100,answers:[{...attempt.questions[0],selectedOptions:[true,false],correct:true}]};
    vi.mocked(api.readQuizAttempt).mockImplementation(async()=>attempt);
    vi.mocked(api.saveQuizAnswers).mockImplementation(async(_c,_q,_a,body)=>masks(body.answers[0].selectedOptions));
    vi.mocked(api.submitQuizAttempt).mockResolvedValue(result);
});
afterEach(async()=>{await act(async()=>{lifetime.abort();root.unmount();});host.remove();vi.resetAllMocks();vi.useRealTimers();});
it('reads the exact identity once per mount and never starts',async()=>{await mount();expect(api.readQuizAttempt).toHaveBeenCalledOnce();expect(vi.mocked(api.readQuizAttempt).mock.calls[0].slice(0,3)).toEqual([c,q,a]);expect(hook.saveState).toBe('Saved');});
it('Saved submit always final-saves before POST using the same confirmed set',async()=>{await mount();const order:string[]=[];vi.mocked(api.saveQuizAnswers).mockImplementation(async()=>{order.push('save');return attempt;});vi.mocked(api.submitQuizAttempt).mockImplementation(async()=>{order.push('submit');return result;});await act(async()=>{await hook.submit();});expect(order).toEqual(['save','submit']);expect(vi.mocked(api.saveQuizAnswers).mock.calls[0][3]).toEqual(payload([false,false]));expect(vi.mocked(api.submitQuizAttempt).mock.calls[0][3]).toEqual(payload([false,false]));});
it('duplicate Submit admission before render sends one final save and one POST',async()=>{await mount();await edit();const old=hook.submit;await act(async()=>{await Promise.all([old(),old(),old()]);});expect(api.saveQuizAnswers).toHaveBeenCalledOnce();expect(api.submitQuizAttempt).toHaveBeenCalledOnce();});
it('one-second debounce, newest edit restarts it',async()=>{await mount();await edit();await act(async()=>vi.advanceTimersByTimeAsync(900));expect(api.saveQuizAnswers).not.toHaveBeenCalled();await edit([false,true]);await act(async()=>vi.advanceTimersByTimeAsync(999));expect(api.saveQuizAnswers).not.toHaveBeenCalled();await act(async()=>vi.advanceTimersByTimeAsync(1));expect(api.saveQuizAnswers).toHaveBeenCalledOnce();expect(vi.mocked(api.saveQuizAnswers).mock.calls[0][3]).toEqual(payload([false,true]));expect(hook.saveState).toBe('Saved');});
it('slow save retains newer edits and sequences exactly one immediate follow-up',async()=>{await mount();const slow=deferred<B3Attempt>();vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(slow.promise);await edit();await act(async()=>hook.flushSavePoint());expect(api.saveQuizAnswers).toHaveBeenCalledOnce();await edit([false,true]);await act(async()=>hook.flushSavePoint());expect(api.saveQuizAnswers).toHaveBeenCalledOnce();await act(async()=>slow.resolve(masks([true,false])));expect(api.saveQuizAnswers).toHaveBeenCalledTimes(2);expect(vi.mocked(api.saveQuizAnswers).mock.calls[1][3]).toEqual(payload([false,true]));expect(hook.localAnswers[x]).toEqual([false,true]);});
it('Submit waits for an existing save then sends a separate mandatory final save',async()=>{await mount();const slow=deferred<B3Attempt>();vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(slow.promise);await edit();await act(async()=>hook.flushSavePoint());let submitting:Promise<B3AttemptResult|null>;await act(async()=>{submitting=hook.submit();});expect(api.submitQuizAttempt).not.toHaveBeenCalled();await act(async()=>{slow.resolve(masks([true,false]));await submitting!;});expect(api.saveQuizAnswers).toHaveBeenCalledTimes(2);expect(api.submitQuizAttempt).toHaveBeenCalledOnce();});
it.each([400,409,500,'network'])('failed save %s suspends and reads, never resaves differing server answers',async status=>{await mount();await edit();vi.mocked(api.saveQuizAnswers).mockRejectedValueOnce(new ApiError(status==='network'?'network':'http','failed',typeof status==='number'?status:undefined));await act(async()=>hook.flushSavePoint());expect(api.saveQuizAnswers).toHaveBeenCalledOnce();expect(api.readQuizAttempt).toHaveBeenCalledTimes(2);expect(hook.saveState).toBe('Reconcile');await act(async()=>vi.advanceTimersByTimeAsync(2000));await act(async()=>hook.submit());expect(api.saveQuizAnswers).toHaveBeenCalledOnce();expect(api.submitQuizAttempt).not.toHaveBeenCalled();expect(hook.localAnswers[x]).toEqual([true,false]);});
it('failed final save prevents submission even when read finds matching answers',async()=>{await mount();vi.mocked(api.saveQuizAnswers).mockRejectedValueOnce(new ApiError('network','unknown'));await act(async()=>hook.submit());expect(api.submitQuizAttempt).not.toHaveBeenCalled();expect(api.readQuizAttempt).toHaveBeenCalledTimes(2);expect(hook.submitError).toContain("couldn't save");});
it('edits during checking and reconciliation stay local until explicit choice',async()=>{await mount();await edit();const read=deferred<B3AttemptRead>();vi.mocked(api.readQuizAttempt).mockReturnValueOnce(read.promise);vi.mocked(api.saveQuizAnswers).mockRejectedValueOnce(new ApiError('network','unknown'));await act(async()=>hook.flushSavePoint());expect(hook.saveState).toBe('Checking');await edit([false,true]);await act(async()=>read.resolve(attempt));expect(hook.saveState).toBe('Reconcile');await edit([true,false]);expect(hook.differingIds).toEqual([x]);await act(async()=>vi.advanceTimersByTimeAsync(2000));expect(api.saveQuizAnswers).toHaveBeenCalledOnce();await act(async()=>hook.reconcileUseLocal());expect(api.saveQuizAnswers).toHaveBeenCalledTimes(2);expect(vi.mocked(api.saveQuizAnswers).mock.calls[1][3]).toEqual(payload());});
it('failed authoritative check remains suspended until Check again',async()=>{await mount();await edit();vi.mocked(api.saveQuizAnswers).mockRejectedValueOnce(new ApiError('network','unknown'));vi.mocked(api.readQuizAttempt).mockRejectedValueOnce(new ApiError('network','offline'));await act(async()=>hook.flushSavePoint());expect(hook.saveState).toBe('Check failed');await edit([false,true]);await act(async()=>vi.advanceTimersByTimeAsync(1500));expect(api.saveQuizAnswers).toHaveBeenCalledOnce();await act(async()=>hook.checkAgain());expect(hook.saveState).toBe('Reconcile');await act(async()=>hook.reconcileUseServer());expect(hook.localAnswers[x]).toEqual([false,false]);expect(hook.saveState).toBe('Saved');});
it('server overdue wins even if local deadline is in the future',async()=>{vi.mocked(api.readQuizAttempt).mockResolvedValue({...attempt,status:'overdue'});await mount();await edit();await act(async()=>hook.submit());expect(hook.saveState).toBe('Time is up');expect(api.saveQuizAnswers).not.toHaveBeenCalled();expect(api.submitQuizAttempt).not.toHaveBeenCalled();});
it('exact expiry blocks stale callbacks before any timer/render runs',async()=>{await mount();const old=hook;vi.setSystemTime(Date.parse(attempt.expiresAt));await act(async()=>{old.setAnswer(x,[true,false]);old.flushSavePoint();await old.submit();});expect(hook.saveState).toBe('Time is up');expect(api.saveQuizAnswers).not.toHaveBeenCalled();expect(api.submitQuizAttempt).not.toHaveBeenCalled();});
it('expiry during final save never dispatches POST and keeps inputs locked on late confirmation',async()=>{await mount();await edit();const slow=deferred<B3Attempt>();vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(slow.promise);let pending:Promise<unknown>;await act(async()=>{pending=hook.submit();});await act(async()=>vi.advanceTimersByTimeAsync(300000));await act(async()=>{slow.resolve(masks([true,false]));await pending!;});expect(hook.saveState).toBe('Time is up');expect(api.submitQuizAttempt).not.toHaveBeenCalled();});
it('unmounted save settles into the correct document record and remount reads exact identity',async()=>{await mount();const slow=deferred<B3Attempt>();vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(slow.promise);await edit();await act(async()=>hook.flushSavePoint());const old=hook;await act(async()=>root.render(null));await act(async()=>slow.resolve(masks([true,false])));vi.mocked(api.readQuizAttempt).mockResolvedValue(masks([true,false]));await mount();expect(hook.saveState).toBe('Saved');expect(hook.localAnswers[x]).toEqual([true,false]);expect(api.readQuizAttempt).toHaveBeenCalledTimes(2);await act(async()=>old.setAnswer(x,[false,true]));expect(hook.localAnswers[x]).toEqual([true,false]);});
it('leaving with Pending dispatches one save without waiting',async()=>{await mount();const slow=deferred<B3Attempt>();vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(slow.promise);await edit();await act(async()=>root.render(null));expect(api.saveQuizAnswers).toHaveBeenCalledOnce();await act(async()=>slow.resolve(masks([true,false])));});
it('failed save while unmounted requires explicit reconciliation on remount',async()=>{await mount();const slow=deferred<B3Attempt>();vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(slow.promise);await edit();await act(async()=>hook.flushSavePoint());await act(async()=>root.render(null));await act(async()=>slow.reject(new ApiError('network','unknown')));await mount();expect(hook.saveState).toBe('Reconcile');expect(api.saveQuizAnswers).toHaveBeenCalledOnce();});
it('logout synchronously purges private answers and old completion cannot continue submission',async()=>{await mount();await edit();const slow=deferred<B3Attempt>();vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(slow.promise);let pending:Promise<unknown>;await act(async()=>{pending=hook.submit();});await act(async()=>lifetime.abort());expect(hook.localAnswers).toEqual({});await act(async()=>{slow.resolve(masks([true,false]));await pending!;});expect(api.submitQuizAttempt).not.toHaveBeenCalled();});
it('session-generation replacement rejects callbacks before render and continuation',async()=>{await mount();await edit();const old=hook;activeGeneration++;await act(async()=>old.submit());expect(api.saveQuizAnswers).not.toHaveBeenCalled();});
it('attempt change isolates late read and local answers',async()=>{const old=deferred<B3AttemptRead>();vi.mocked(api.readQuizAttempt).mockReturnValueOnce(old.promise).mockResolvedValue({...attempt,attemptId:b});await mount();await mount(b);await act(async()=>old.resolve(attempt));expect(hook.attempt?.attemptId).toBe(b);expect(hook.localAnswers[x]).toEqual([false,false]);});
it('unknown submission outcome reads before any further deliberate write',async()=>{await mount();vi.mocked(api.submitQuizAttempt).mockRejectedValueOnce(new ApiError('network','unknown'));const read=deferred<B3AttemptRead>();vi.mocked(api.readQuizAttempt).mockReturnValueOnce(read.promise);let pending:Promise<unknown>;await act(async()=>{pending=hook.submit();});expect(hook.saveState).toBe('Checking');const count=vi.mocked(api.saveQuizAnswers).mock.calls.length;await act(async()=>hook.submit());expect(api.saveQuizAnswers).toHaveBeenCalledTimes(count);await act(async()=>{read.resolve(result);await pending!;});expect(hook.submittedResult).toEqual(result);expect(api.submitQuizAttempt).toHaveBeenCalledOnce();});
it('known atomic 500 allows only a deliberate retry with another final save',async()=>{await mount();vi.mocked(api.submitQuizAttempt).mockRejectedValueOnce(new ApiError('http','rollback',500));await act(async()=>hook.submit());expect(api.readQuizAttempt).toHaveBeenCalledOnce();expect(hook.submitError).toContain('saved answers are kept');await act(async()=>hook.submit());expect(api.saveQuizAnswers).toHaveBeenCalledTimes(2);expect(api.submitQuizAttempt).toHaveBeenCalledTimes(2);});
it.each([401,403,404])('denied save %s purges answers and never continues',async status=>{await mount();await edit();vi.mocked(api.saveQuizAnswers).mockImplementationOnce(async()=>{if(status===401)lifetime.abort();throw new ApiError('http','denied',status);});await act(async()=>hook.flushSavePoint());expect(hook.saveState).toBe('No access');expect(hook.localAnswers).toEqual({});expect(api.readQuizAttempt).toHaveBeenCalledOnce();});
it('same identity cannot extend its deadline through a later read',async()=>{await mount();vi.mocked(api.readQuizAttempt).mockResolvedValue({...attempt,expiresAt:'2026-11-29T00:06:00Z'});await act(async()=>hook.checkAgain());expect(hook.saveState).toBe('Check failed');expect(hook.attempt?.expiresAt).toBe(attempt.expiresAt);});

it('reconciliation choices cannot apply an unseen newer edit through a stale callback',async()=>{await mount();await edit();vi.mocked(api.saveQuizAnswers).mockRejectedValueOnce(new ApiError('network','unknown'));await act(async()=>hook.flushSavePoint());expect(hook.saveState).toBe('Reconcile');const stale=hook.reconcileUseServer;await edit([false,true]);await act(async()=>stale());expect(hook.saveState).toBe('Reconcile');expect(hook.localAnswers[x]).toEqual([false,true]);});
it('a submitted result including selections is purged synchronously with its session',async()=>{await mount();await act(async()=>hook.submit());expect(hook.submittedResult).not.toBeNull();await act(async()=>lifetime.abort());expect(hook.submittedResult).toBeNull();expect(hook.localAnswers).toEqual({});});
it.each([401,403,404])('a denied mandatory final save %s retains No access without another read or POST',async status=>{await mount();vi.mocked(api.saveQuizAnswers).mockImplementationOnce(async()=>{if(status===401)lifetime.abort();throw new ApiError('http','denied',status);});await act(async()=>hook.submit());expect(hook.saveState).toBe('No access');expect(hook.localAnswers).toEqual({});expect(api.readQuizAttempt).toHaveBeenCalledOnce();expect(api.submitQuizAttempt).not.toHaveBeenCalled();});
it('a terminal attempt is freshly read again on every mount instead of trusting a cached result',async()=>{vi.mocked(api.readQuizAttempt).mockResolvedValue(result);await mount();expect(hook.submittedResult).toEqual(result);await act(async()=>root.render(null));await mount();expect(api.readQuizAttempt).toHaveBeenCalledTimes(2);expect(hook.submittedResult).toEqual(result);});

it.each(['initial', 'read', 'save', 'final', 'submit'] as const)('denied %s purges question content and remains denied after expiry and stale callbacks', async stage => {
    if (stage === 'initial') vi.mocked(api.readQuizAttempt).mockRejectedValueOnce(new ApiError('http', 'denied', 403));
    await mount();
    const stale = hook;
    if (stage === 'read') { vi.mocked(api.readQuizAttempt).mockRejectedValueOnce(new ApiError('http', 'denied', 404)); await act(async () => hook.checkAgain()); }
    if (stage === 'save') { await edit(); vi.mocked(api.saveQuizAnswers).mockRejectedValueOnce(new ApiError('http', 'denied', 403)); await act(async () => hook.flushSavePoint()); }
    if (stage === 'final') { vi.mocked(api.saveQuizAnswers).mockRejectedValueOnce(new ApiError('http', 'denied', 403)); await act(async () => hook.submit()); }
    if (stage === 'submit') { vi.mocked(api.submitQuizAttempt).mockRejectedValueOnce(new ApiError('http', 'denied', 403)); await act(async () => hook.submit()); }
    expect(hook.saveState).toBe('No access'); expect(hook.attempt).toBeNull(); expect(hook.localAnswers).toEqual({});
    const writes = vi.mocked(api.saveQuizAnswers).mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(300001); stale.setAnswer(x, [true, false]); stale.flushSavePoint(); await stale.submit(); });
    expect(hook.saveState).toBe('No access'); expect(hook.attempt).toBeNull(); expect(hook.localAnswers).toEqual({});
    expect(api.saveQuizAnswers).toHaveBeenCalledTimes(writes);
    await act(async () => root.render(null));
    vi.mocked(api.readQuizAttempt).mockRejectedValueOnce(new ApiError('http', 'denied', 403));
    await mount(); expect(hook.attempt).toBeNull(); expect(hook.saveState).toBe('No access');
});

it.each(['existing save', 'final save'] as const)('returning during %s waits, reads and never invents expiry or dispatches the old Submit', async stage => {
    await mount(); await edit();
    const save = deferred<B3Attempt>(); vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(save.promise);
    if (stage === 'existing save') await act(async () => hook.flushSavePoint());
    let submitted!: Promise<unknown>; await act(async () => { submitted = hook.submit(); });
    await act(async () => root.render(null)); await mount();
    expect(hook.loading).toBe(true); expect(api.readQuizAttempt).toHaveBeenCalledOnce();
    await act(async () => { save.resolve(masks([true, false])); await submitted; });
    expect(api.readQuizAttempt).toHaveBeenCalledTimes(2); expect(hook.loading).toBe(false);
    expect(hook.saveState).toBe('Reconcile'); expect(hook.submitting).toBe(false); expect(api.submitQuizAttempt).not.toHaveBeenCalled();
    expect(api.saveQuizAnswers).toHaveBeenCalledOnce();
});

it.each(['success', '500', 'network', 'denied'] as const)('returning during POST %s is admitted only by its own exact read', async outcome => {
    await mount(); const post = deferred<B3AttemptResult>(); vi.mocked(api.submitQuizAttempt).mockReturnValueOnce(post.promise);
    let submitted!: Promise<unknown>; await act(async () => { submitted = hook.submit(); });
    expect(api.submitQuizAttempt).toHaveBeenCalledOnce();
    await act(async () => root.render(null)); await mount(); await act(async () => root.render(null)); await mount();
    const returningRead = deferred<B3AttemptRead>(); vi.mocked(api.readQuizAttempt).mockReturnValueOnce(returningRead.promise);
    expect(hook.loading).toBe(true);
    await act(async () => { if (outcome === 'success') post.resolve(result); else post.reject(new ApiError(outcome === 'network' ? 'network' : 'http', 'settled', outcome === '500' ? 500 : outcome === 'denied' ? 403 : undefined)); await submitted; });
    expect(api.readQuizAttempt).toHaveBeenCalledTimes(2); expect(hook.loading).toBe(true); expect(hook.submittedResult).toBeNull();
    await act(async () => { if (outcome === 'denied') returningRead.reject(new ApiError('http', 'denied current read', 403)); else returningRead.resolve(outcome === 'success' ? result : attempt); });
    expect(hook.loading).toBe(false); expect(hook.submitting).toBe(false); expect(api.submitQuizAttempt).toHaveBeenCalledOnce(); expect(api.saveQuizAnswers).toHaveBeenCalledOnce();
    if (outcome === 'success') expect(hook.submittedResult).toEqual(result);
    else if (outcome === 'denied') { expect(hook.saveState).toBe('No access'); expect(hook.attempt).toBeNull(); }
    else expect(hook.saveState).toBe('Saved');
});

it('uppercase route and lowercase return share the same pending full-set save queue', async () => {
    const course = c.replace(/1$/, 'a'), quiz = q.replace(/2$/, 'b'), id = a.replace(/3$/, 'c');
    attempt = { ...attempt, courseId: course, quizId: quiz, attemptId: id };
    await mount(id.toUpperCase(), course.toUpperCase(), quiz.toUpperCase());
    await edit(); const save = deferred<B3Attempt>(); vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(save.promise);
    await act(async () => hook.flushSavePoint()); await act(async () => root.render(null)); await mount(id, course, quiz);
    expect(hook.loading).toBe(true); expect(api.readQuizAttempt).toHaveBeenCalledOnce();
    await edit([false, true]); await act(async () => hook.flushSavePoint()); expect(api.saveQuizAnswers).toHaveBeenCalledOnce();
    await act(async () => save.resolve(masks([true, false])));
    expect(api.readQuizAttempt).toHaveBeenCalledTimes(2); expect(hook.saveState).toBe('Reconcile');
    expect(hook.localAnswers[x]).toEqual([true, false]); expect(api.saveQuizAnswers).toHaveBeenCalledOnce();
});

it('session ends while a returning view awaits POST: no new read, result or mutation is admitted', async () => {
    await mount(); const post = deferred<B3AttemptResult>(); vi.mocked(api.submitQuizAttempt).mockReturnValueOnce(post.promise);
    let submitted!: Promise<unknown>; await act(async () => { submitted = hook.submit(); });
    await act(async () => root.render(null)); await mount(); await act(async () => lifetime.abort());
    await act(async () => { post.resolve(result); await submitted; });
    expect(hook.submittedResult).toBeNull(); expect(hook.attempt).toBeNull(); expect(api.readQuizAttempt).toHaveBeenCalledOnce();
});
it('returning after expiry while POST settles still requires the current owner read', async () => {
    await mount(); const post = deferred<B3AttemptResult>(); vi.mocked(api.submitQuizAttempt).mockReturnValueOnce(post.promise);
    let submitted!: Promise<unknown>; await act(async () => { submitted = hook.submit(); });
    await act(async () => root.render(null)); await mount();
    await act(async () => vi.advanceTimersByTimeAsync(300001));
    vi.mocked(api.readQuizAttempt).mockResolvedValueOnce({ ...attempt, status: 'overdue' });
    await act(async () => { post.reject(new ApiError('network', 'unknown')); await submitted; });
    expect(api.readQuizAttempt).toHaveBeenCalledTimes(2); expect(hook.loading).toBe(false); expect(hook.saveState).toBe('Time is up');
    await act(async () => hook.submit()); expect(api.submitQuizAttempt).toHaveBeenCalledOnce();
});
it('a failed returning-owner GET settles loading into error recovery instead of deadlocking', async () => {
    await mount(); const post = deferred<B3AttemptResult>(); vi.mocked(api.submitQuizAttempt).mockReturnValueOnce(post.promise);
    let submitted!: Promise<unknown>; await act(async () => { submitted = hook.submit(); });
    await act(async () => root.render(null)); await mount();
    vi.mocked(api.readQuizAttempt).mockRejectedValueOnce(new ApiError('network', 'offline'));
    await act(async () => { post.reject(new ApiError('http', 'rollback', 500)); await submitted; });
    expect(hook.loading).toBe(false); expect(hook.loadErrorMessage).toBe('offline'); expect(hook.submitting).toBe(false);
    await act(async () => hook.retryLoad()); expect(hook.loadErrorMessage).toBeNull(); expect(hook.saveState).toBe('Saved');
});
it('StrictMode cancels the abandoned read intent and tears down its session timer and listener', async () => {
    const added = vi.spyOn(lifetime.signal, 'addEventListener'), removed = vi.spyOn(lifetime.signal, 'removeEventListener');
    await act(async () => root.render(<StrictMode><AuthContext.Provider value={auth}><Probe /></AuthContext.Provider></StrictMode>));
    expect(hook.attempt?.attemptId).toBe(a); expect(hook.loading).toBe(false);
    expect(vi.mocked(api.readQuizAttempt).mock.calls[0][3]?.isCurrent?.()).toBe(false);
    await act(async () => lifetime.abort());
    expect(hook.attempt).toBeNull(); expect(vi.getTimerCount()).toBe(0); expect(removed.mock.calls.length).toBe(added.mock.calls.length);
});
it.each(['pending', 'failed'])('leaving an unadmitted remount with %s GET cannot flush retained newer answers', async outcome => {
    await mount(); await edit(); const save = deferred<B3Attempt>(); vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(save.promise);
    await act(async () => hook.flushSavePoint()); await edit([false, true]);
    await act(async () => root.render(null)); await act(async () => save.resolve(masks([true, false])));
    const read = deferred<B3AttemptRead>();
    vi.mocked(api.readQuizAttempt).mockReturnValueOnce(read.promise);
    await mount(); if (outcome === 'failed') await act(async () => read.reject(new ApiError('network', 'offline')));
    await act(async () => { hook.setAnswer(x, [true, false]); hook.flushSavePoint(); await hook.submit(); });
    await act(async () => root.render(null));
    expect(api.saveQuizAnswers).toHaveBeenCalledOnce(); expect(api.submitQuizAttempt).not.toHaveBeenCalled();
    if (outcome === 'pending') await act(async () => read.resolve(attempt));
});
it('a read requested while saving preserves Checking until GET and cannot auto-save newer local edits', async () => {
    await mount(); await edit();
    const save = deferred<B3Attempt>(), read = deferred<B3AttemptRead>();
    vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(save.promise);
    await act(async () => hook.flushSavePoint()); await edit([false, true]);
    vi.mocked(api.readQuizAttempt).mockReturnValueOnce(read.promise);
    let checking!: Promise<unknown>; await act(async () => { checking = hook.checkAgain(); });
    await act(async () => save.resolve(masks([true, false])));
    expect(hook.saveState).toBe('Checking'); expect(api.saveQuizAnswers).toHaveBeenCalledOnce();
    await act(async () => { hook.flushSavePoint(); await hook.submit(); });
    expect(api.submitQuizAttempt).not.toHaveBeenCalled();
    await act(async () => { read.resolve(masks([true, false])); await checking; });
    expect(hook.saveState).toBe('Reconcile'); expect(hook.localAnswers[x]).toEqual([false, true]);
    expect(api.saveQuizAnswers).toHaveBeenCalledOnce();
});

it.each(['', 'invalid'])('missing/invalid attempt identity %j attaches no session listener; valid resolution retains one record', async id => {
    const add = vi.spyOn(lifetime.signal, 'addEventListener'), remove = vi.spyOn(lifetime.signal, 'removeEventListener');
    await mount(id); await act(async () => root.render(null)); await mount(id);
    expect(add.mock.calls.filter(([name]) => name === 'abort')).toHaveLength(0);
    expect(api.readQuizAttempt).not.toHaveBeenCalled();
    await mount(); expect(add.mock.calls.filter(([name]) => name === 'abort')).toHaveLength(1);
    await act(async () => root.render(null)); await mount(); expect(add.mock.calls.filter(([name]) => name === 'abort')).toHaveLength(1);
    await act(async () => lifetime.abort()); expect(remove.mock.calls.filter(([name]) => name === 'abort')).toHaveLength(1);
    add.mockRestore(); remove.mockRestore();
});

it.each(['old', 'committed', 'failed', 'denied'] as const)('reverted unknown save keeps unload protection until authoritative %s check', async outcome => {
    await mount(); const save = deferred<B3Attempt>(), read = deferred<B3AttemptRead>();
    vi.mocked(api.saveQuizAnswers).mockReturnValueOnce(save.promise); vi.mocked(api.readQuizAttempt).mockReturnValueOnce(read.promise);
    await edit(); await act(async () => hook.flushSavePoint()); await edit([false, false]);
    expect(hook.dirty).toBe(false); expect(hook.unloadUnsafe).toBe(true);
    await act(async () => save.reject(new ApiError('network', 'unknown')));
    expect(hook.saveState).toBe('Checking'); expect(hook.unloadUnsafe).toBe(true);
    await act(async () => {
        if (outcome === 'failed' || outcome === 'denied') read.reject(new ApiError(outcome === 'failed' ? 'network' : 'http', 'check failed', outcome === 'denied' ? 403 : undefined));
        else read.resolve(outcome === 'committed' ? masks([true, false]) : attempt);
    });
    expect(hook.unloadUnsafe).toBe(outcome === 'committed' || outcome === 'failed');
    expect(api.saveQuizAnswers).toHaveBeenCalledOnce(); expect(api.submitQuizAttempt).not.toHaveBeenCalled();
    if (outcome === 'committed') { expect(hook.saveState).toBe('Reconcile'); await act(async () => hook.reconcileUseServer()); expect(hook.unloadUnsafe).toBe(false); }
});
it.each(['course', 'quiz'] as const)('invalid %s creates no session-owned listener or API request', async identity => {
    const add = vi.spyOn(lifetime.signal, 'addEventListener');
    await mount(a, identity === 'course' ? 'bad' : c, identity === 'quiz' ? 'bad' : q);
    expect(add.mock.calls.filter(([name]) => name === 'abort')).toHaveLength(0); expect(api.readQuizAttempt).not.toHaveBeenCalled();
    expect(hook.loadErrorStatus).toBe(400); add.mockRestore();
});

it('an old-bearer 401 preserves local answers, reconciles by read and never replays save or submit', async () => {
    await mount(); await edit();
    vi.mocked(api.saveQuizAnswers).mockRejectedValueOnce(new ApiError('http', 'Authentication failed.', 401));
    await act(async () => hook.flushSavePoint());
    expect(auth.isCurrent(generation)).toBe(true); expect(lifetime.signal.aborted).toBe(false);
    expect(hook.attempt?.attemptId).toBe(a); expect(hook.localAnswers[x]).toEqual([true, false]);
    expect(hook.saveState).toBe('Reconcile'); expect(api.readQuizAttempt).toHaveBeenCalledTimes(2);
    expect(api.saveQuizAnswers).toHaveBeenCalledOnce(); expect(api.submitQuizAttempt).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(1000)); expect(api.saveQuizAnswers).toHaveBeenCalledOnce();
});

it('a superseded-bearer submission 401 is a confirmed refusal with read recovery and no replay', async () => {
    await mount(); await edit();
    vi.mocked(api.submitQuizAttempt).mockRejectedValueOnce(new ApiError('http', 'Authentication failed.', 401));
    await act(async () => hook.submit());
    expect(auth.isCurrent(generation)).toBe(true); expect(hook.localAnswers[x]).toEqual([true, false]);
    expect(hook.submitError).toContain('submission request was not authenticated');
    expect(hook.submitError).not.toContain("couldn't confirm whether"); expect(hook.submittedResult).toBeNull();
    expect(api.readQuizAttempt).toHaveBeenCalledTimes(2); expect(api.saveQuizAnswers).toHaveBeenCalledOnce();
    expect(api.submitQuizAttempt).toHaveBeenCalledOnce();
    await act(async () => vi.advanceTimersByTimeAsync(1000)); expect(api.submitQuizAttempt).toHaveBeenCalledOnce();
});
