import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bindAuthSession } from '../../../shared/api/httpClient';
import { listLearnerQuizzes, listAttemptHistory, startQuizAttempt, readQuizAttempt, saveQuizAnswers, submitQuizAttempt, readAttemptResult } from './quizApi';
const c='00000000-0000-4000-8000-000000000001',q='00000000-0000-4000-8000-000000000002',a='00000000-0000-4000-8000-000000000003',x='00000000-0000-4000-8000-000000000004';
const question={questionId:x,position:1,prompt:'Question\n  code',kind:'single_choice',options:['A','B'],selectedOptions:[false,false]};
const attempt={courseId:c,quizId:q,attemptId:a,attemptNumber:1,startedAt:'2026-11-29T00:00:00.123456Z',expiresAt:'2026-11-29T00:05:00.123456Z',status:'active',questions:[question]};
const result={courseId:c,quizId:q,attemptId:a,attemptNumber:1,startedAt:attempt.startedAt,expiresAt:attempt.expiresAt,status:'submitted',submittedAt:'2026-11-29T00:01:00Z',scorePercentage:0,answers:[{...question,correct:false}]};
const summary={courseId:c,quizId:q,attemptId:a,attemptNumber:1,startedAt:attempt.startedAt,expiresAt:attempt.expiresAt,status:'active',submittedAt:null,scorePercentage:null};
const payload={answers:[{questionId:x,selectedOptions:[false,false]}]};
const page=(content:unknown[])=>({content,page:0,size:20,totalElements:content.length,totalPages:content.length?1:0});
const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
let fetcher:ReturnType<typeof vi.fn>,unbind:()=>void;
beforeEach(()=>{vi.stubEnv('VITE_API_BASE_URL','https://api.test');fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);unbind=bindAuthSession({capture:()=>({generation:1,accessToken:'synthetic',expiresAt:performance.now()+60000}),isCurrent:()=>true,invalidate:vi.fn()});});
afterEach(()=>{unbind();vi.unstubAllEnvs();vi.unstubAllGlobals();});
it.each([200,201])('start returns actual status %s and preserves server deadline',async status=>{fetcher.mockResolvedValue(json(attempt,status));expect(await startQuizAttempt(c,q)).toEqual({...attempt,startStatus:status});expect(fetcher).toHaveBeenCalledOnce();expect(fetcher.mock.calls[0][1].body).toBeUndefined();expect(fetcher.mock.calls[0][1].credentials).toBe('omit');});
it.each([202,204])('unexpected start success %s is not accepted or replayed',async status=>{fetcher.mockResolvedValue(status===204?new Response(null,{status}):json(attempt,status));await expect(startQuizAttempt(c,q)).rejects.toMatchObject({kind:'protocol'});expect(fetcher).toHaveBeenCalledOnce();});
it.each([400,401,403,404,409,500])('start rejection %s is not replayed',async status=>{fetcher.mockResolvedValue(new Response('',{status}));await expect(startQuizAttempt(c,q)).rejects.toMatchObject({status});expect(fetcher).toHaveBeenCalledOnce();});
it.each([
 {courseId:q},{quizId:c},{attemptId:'bad'},{attemptNumber:0},{attemptNumber:2147483648},{startedAt:'bad'},{expiresAt:attempt.startedAt},{expiresAt:'2026-02-30T01:00:00Z'},{status:'submitted'},{extra:true},{questions:[]},
 {questions:[{...question,correctOptions:[true,false]}]},{questions:[{...question,prompt:' '}]},{questions:[{...question,options:['','B']}]},{questions:[{...question,position:0}]},{questions:[question,question]},
 {questions:[{...question,selectedOptions:[true,true]}]},{questions:[{...question,selectedOptions:[true]}]},{questions:[{...question,selectedOptions:[1,0]}]},{questions:[{...question,kind:'true_false'}]},
])('rejects active identity/temporal/closed/semantic invariant %#',async patch=>{fetcher.mockResolvedValue(json({...attempt,...patch}));await expect(readQuizAttempt(c,q,a)).rejects.toMatchObject({kind:'protocol'});});
it('read is bound to exact requested attempt',async()=>{fetcher.mockResolvedValue(json({...attempt,attemptId:x}));await expect(readQuizAttempt(c,q,a)).rejects.toMatchObject({kind:'protocol'});});
it.each(['single_choice','multiple_choice','true_false'])('accepts contract question kind %s',async kind=>{const row={...attempt,questions:[{...question,kind,options:kind==='true_false'?['True','False']:question.options,selectedOptions:kind==='multiple_choice'?[true,true]:[true,false]}]};fetcher.mockResolvedValue(json(row));expect(await readQuizAttempt(c,q,a)).toEqual(row);});
it('read decodes submitted discriminant and result endpoint exact identity',async()=>{fetcher.mockImplementation(async()=>json(result));expect(await readQuizAttempt(c,q,a)).toEqual(result);expect(await readAttemptResult(c,q,a)).toEqual(result);});
it.each([{scorePercentage:null},{scorePercentage:101},{scorePercentage:-1},{scorePercentage:'50'},{submittedAt:null},{submittedAt:'2026-11-28T00:00:00Z'},{submittedAt:'2026-11-29T00:06:00Z'},{status:'active'},{answers:[{...question,correct:null}]},{answers:[{...question,correct:false,correctOptions:[true,false]}]},{quizId:c},{attemptId:x}])('rejects result invariant %#',async patch=>{fetcher.mockResolvedValue(json({...result,...patch}));await expect(readAttemptResult(c,q,a)).rejects.toMatchObject({kind:'protocol'});});
it('save verifies returned selections; submit returns stored result even if another tab already submitted',async()=>{fetcher.mockResolvedValue(json(attempt));expect(await saveQuizAnswers(c,q,a,payload)).toEqual(attempt);fetcher.mockResolvedValue(json({...attempt,questions:[{...question,selectedOptions:[true,false]}]}));await expect(saveQuizAnswers(c,q,a,payload)).rejects.toMatchObject({kind:'protocol'});fetcher.mockResolvedValue(json(result));expect(await submitQuizAttempt(c,q,a,payload)).toEqual(result);});
it.each([{answers:[]},{answers:[...payload.answers,...payload.answers]},{answers:[{questionId:'bad',selectedOptions:[false,false]}]},{answers:[{...payload.answers[0],correct:true}]}])('invalid full-set body never dispatches %#',async body=>{expect(()=>saveQuizAnswers(c,q,a,body)).toThrow();expect(fetcher).not.toHaveBeenCalled();});
it.each([{page:1},{size:50},{totalElements:2},{totalPages:3},{content:[{...summary,courseId:q}]},{content:[{...summary,status:'active',submittedAt:result.submittedAt}]},{content:[{...summary,status:'submitted'}]}])('history enforces request page/count/discriminant/identity %#',async patch=>{fetcher.mockResolvedValue(json({...page([summary]),...patch}));await expect(listAttemptHistory(c,q)).rejects.toMatchObject({kind:'protocol'});});
it('history exposes requested later page with descending attempt numbers',async()=>{fetcher.mockResolvedValue(json({content:[{...summary,attemptNumber:1}],page:1,size:20,totalElements:21,totalPages:2}));expect((await listAttemptHistory(c,q,1)).page).toBe(1);expect(fetcher.mock.calls[0][0]).toContain('page=1&size=20');});
it.each([{courseId:q},{published:false},{timeLimitSeconds:0},{questionCount:-1},{extra:'key'}])('preserves strongest merged quiz summary invariant %#',async patch=>{fetcher.mockResolvedValue(json(page([{id:q,courseId:c,title:'Quiz',kind:'practice',timeLimitSeconds:300,published:true,questionCount:1,...patch}])));await expect(listLearnerQuizzes(c)).rejects.toMatchObject({kind:'protocol'});});
it('cancelled and superseded operations never dispatch',async()=>{const controller=new AbortController();controller.abort();await expect(readQuizAttempt(c,q,a,{signal:controller.signal})).rejects.toMatchObject({kind:'cancelled'});await expect(startQuizAttempt(c,q,{isCurrent:()=>false})).rejects.toMatchObject({kind:'cancelled'});expect(fetcher).not.toHaveBeenCalled();});
it('no unknown network mutation is automatically replayed',async()=>{fetcher.mockRejectedValue(new TypeError('offline'));await expect(submitQuizAttempt(c,q,a,payload)).rejects.toMatchObject({kind:'network'});expect(fetcher).toHaveBeenCalledOnce();});
it('compares microsecond ordering without millisecond truncation',async()=>{fetcher.mockResolvedValue(json({...result,startedAt:'2026-11-29T00:00:00.123456Z',submittedAt:'2026-11-29T00:00:00.123455Z'}));await expect(readAttemptResult(c,q,a)).rejects.toMatchObject({kind:'protocol'});});
it('rejects score/correctness mismatch instead of displaying inconsistent evidence',async()=>{fetcher.mockResolvedValue(json({...result,scorePercentage:100}));await expect(readAttemptResult(c,q,a)).rejects.toMatchObject({kind:'protocol'});});
it('preserves positive increasing captured positions with gaps, as the actual producer does', async () => {
    const questions = [question, { ...question, questionId: q, position: 3 }];
    fetcher.mockResolvedValue(json({ ...attempt, questions }));
    expect((await readQuizAttempt(c, q, a)).status).toBe('active');
    fetcher.mockResolvedValue(json({ ...result, answers: questions.map(row => ({ ...row, correct: false })) }));
    expect((await readAttemptResult(c, q, a)).answers.map(row => row.position)).toEqual([1, 3]);
});
it.each([[1, 1], [3, 1], [0, 3]])('rejects invalid captured position order %j', async (first, second) => {
    fetcher.mockResolvedValue(json({ ...attempt, questions: [{ ...question, position: first }, { ...question, questionId: q, position: second }] }));
    await expect(readQuizAttempt(c, q, a)).rejects.toMatchObject({ kind: 'protocol' });
});

it('history rejects duplicate IDs independently of page counts and attempt ordering', async () => {
    fetcher.mockResolvedValue(json(page([{ ...summary, attemptNumber: 2 }, summary])));
    await expect(listAttemptHistory(c, q)).rejects.toMatchObject({ kind: 'protocol' });
});
it.each([1, 2])('history rejects non-descending numbers %s with distinct valid IDs', async attemptNumber => {
    fetcher.mockResolvedValue(json(page([summary, { ...summary, attemptId: x, attemptNumber }])));
    await expect(listAttemptHistory(c, q)).rejects.toMatchObject({ kind: 'protocol' });
});
it('history accepts distinct IDs and descending numbers with valid counts', async () => {
    const rows = [{ ...summary, attemptNumber: 2 }, { ...summary, attemptId: x }];
    fetcher.mockResolvedValue(json(page(rows)));
    expect((await listAttemptHistory(c, q)).content).toEqual(rows);
});
