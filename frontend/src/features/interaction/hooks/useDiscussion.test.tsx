// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../app/providers/AuthProvider';
import { ApiError } from '../../../shared/types/apiTypes';
import { useDiscussion } from './useDiscussion';
import * as api from '../api/discussionApi';
import type { DiscussionPage, DiscussionThread } from '../types/interactionTypes';
vi.mock('../api/discussionApi', async original => ({ ...await original<object>(), createLessonDiscussionPost: vi.fn(), listLessonDiscussion: vi.fn(), reportDiscussionPost: vi.fn(), reportLesson: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const row = (n = 5): DiscussionThread => ({ id: id(n), authorId: id(4), authorDisplayName: 'Person', authorRole: 'Learner', mine: true, content: `Question ${n}`, createdAt: '2026-11-29T00:00:00Z', replies: [] });
const page = (content = [row()], totalElements = content.length, index = 0): DiscussionPage => ({ content, page: index, size: 2, totalElements, totalPages: Math.ceil(totalElements / 2) });
const created = (lessonId = id(1), parentPostId: string | null = null) => ({ ...row(9), lessonId, parentPostId });
const deferred = <T,>() => { let resolve!: (value: T) => void, reject!: (error: unknown) => void; const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; }); return { promise, resolve, reject }; };
let root: Root, host: HTMLDivElement, auth: AuthContextValue, authority: number, lesson: string | undefined, course: string, read: boolean;
let state: ReturnType<typeof useDiscussion>;
function Probe() { state = useDiscussion(lesson, 2, course, read); return <div>{state.threads.map(row => row.content)}{state.error}</div>; }
async function render(strict = false) { await act(async () => root.render(<AuthContext.Provider value={auth}>{strict ? <StrictMode><Probe /></StrictMode> : <Probe />}</AuthContext.Provider>)); }
beforeEach(() => {
    vi.resetAllMocks(); authority = 1; lesson = id(1); course = id(2); read = true;
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    // generation is a frozen render snapshot, not a getter: this catches the historical stale closure.
    auth = { user: { id: id(4), displayName: 'Person', role: 'Learner' }, generation: 1, isCurrent: n => n === authority,
        isAuthenticated: true, restoring: false, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/home', consumeReturn: () => '/home' };
    vi.mocked(api.listLessonDiscussion).mockResolvedValue(page()); vi.mocked(api.createLessonDiscussionPost).mockResolvedValue(created());
    vi.mocked(api.reportLesson).mockResolvedValue({ id: id(8), status: 'open', createdAt: row().createdAt });
    vi.mocked(api.reportDiscussionPost).mockResolvedValue({ id: id(8), status: 'open', createdAt: row().createdAt });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
describe('FE13 asynchronous ownership', () => {
    it('consults live session authority before stale read success/error/finally even without a provider render', async () => {
        const request = deferred<DiscussionPage>(); vi.mocked(api.listLessonDiscussion).mockReturnValueOnce(request.promise); await render();
        const options = vi.mocked(api.listLessonDiscussion).mock.calls[0][3]!;
        authority = 2; expect(auth.generation).toBe(1); expect(options.isCurrent?.()).toBe(false);
        await act(async () => request.resolve(page([row(77)]))); expect(host.textContent).not.toContain('77'); expect(state.loading).toBe(true);
    });
    it.each(['lesson', 'course', 'session'] as const)('discards stale writes and old finally after %s replacement', async kind => {
        await render(); const old = deferred<ReturnType<typeof created>>(); vi.mocked(api.createLessonDiscussionPost).mockReturnValueOnce(old.promise);
        let first!: Promise<unknown>; await act(async () => { first = state.askQuestion('Old').catch(error => error); });
        const options = vi.mocked(api.createLessonDiscussionPost).mock.calls[0][2]!;
        if (kind === 'lesson') lesson = id(3); else if (kind === 'course') course = id(3); else { authority = 2; auth = { ...auth, generation: 2 }; }
        await render(); expect(options.isCurrent?.()).toBe(false); expect(options.signal?.aborted).toBe(true); expect(state.pending).toBeNull();
        const next = deferred<ReturnType<typeof created>>(); vi.mocked(api.createLessonDiscussionPost).mockReturnValueOnce(next.promise);
        let second!: Promise<unknown>; await act(async () => { second = state.askQuestion('New').catch(error => error); });
        await act(async () => { old.resolve(created()); expect(await first).toMatchObject({ kind: 'cancelled' }); }); expect(state.posting).toBe(true);
        await act(async () => { next.resolve(created(lesson)); await second; }); expect(state.pending).toBeNull(); expect(host.textContent).not.toContain('Old');
    });
    it('serializes competing mutation controls synchronously and never clears the first pending owner', async () => {
        await render(); const write = deferred<ReturnType<typeof created>>(); vi.mocked(api.createLessonDiscussionPost).mockReturnValueOnce(write.promise);
        let first!: Promise<unknown>, duplicate!: Promise<unknown>;
        await act(async () => { first = state.askQuestion('one'); duplicate = state.replyToQuestion(id(5), 'two').catch(error => error); });
        expect(await duplicate).toMatchObject({ kind: 'validation' }); expect(api.createLessonDiscussionPost).toHaveBeenCalledTimes(1); expect(state.posting).toBe(true);
        await expect(state.submitPostReport(id(5), 'report')).rejects.toMatchObject({ kind: 'validation' }); expect(api.reportDiscussionPost).not.toHaveBeenCalled();
        await act(async () => { write.resolve(created()); await first; }); expect(state.pending).toBeNull();
    });
    it('cancels old reads and rejects late failures without clearing a newer read', async () => {
        const old = deferred<DiscussionPage>(), fresh = deferred<DiscussionPage>(); vi.mocked(api.listLessonDiscussion).mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
        await render(); await act(async () => { void state.refresh(); }); expect(state.loading).toBe(true);
        await act(async () => old.reject(new ApiError('http', 'Old failure', 404))); expect(state.error).toBeNull(); expect(state.loading).toBe(true);
        await act(async () => fresh.resolve(page([row(22)]))); expect(state.threads[0].id).toBe(id(22)); expect(state.loading).toBe(false);
    });
    it('has one live read after StrictMode replay and aborts all work on unmount', async () => {
        await render(true); expect(state.threads).toHaveLength(1);
        expect(vi.mocked(api.listLessonDiscussion).mock.calls.filter(([, , , options]) => !options?.signal?.aborted)).toHaveLength(1);
        const write = deferred<ReturnType<typeof created>>(); vi.mocked(api.createLessonDiscussionPost).mockReturnValueOnce(write.promise);
        let pending!: Promise<unknown>; await act(async () => { pending = state.askQuestion('draft').catch(error => error); });
        const options = vi.mocked(api.createLessonDiscussionPost).mock.calls[0][2]!;
        await act(async () => root.render(null)); expect(options.signal?.aborted).toBe(true); expect(options.isCurrent?.()).toBe(false);
        const reads = vi.mocked(api.listLessonDiscussion).mock.calls.length;
        await act(async () => { write.resolve(created()); await pending; }); expect(api.listLessonDiscussion).toHaveBeenCalledTimes(reads);
    });
    it('drops data immediately on logout and never dispatches with absent Lesson', async () => {
        await render(); auth = { ...auth, isAuthenticated: false, user: null }; authority++; await render(); expect(state.threads).toEqual([]);
        await expect(state.askQuestion('x')).rejects.toMatchObject({ kind: 'cancelled' });
        lesson = undefined; await render(); expect(state.loading).toBe(false); expect(api.createLessonDiscussionPost).not.toHaveBeenCalled();
    });
    it.each(['network', 'protocol', 'cancelled'] as const)('keeps unknown %s outcomes blocked until deliberate recovery, without replay', async kind => {
        await render(); vi.mocked(api.createLessonDiscussionPost).mockRejectedValueOnce(new ApiError(kind, 'lost response'));
        await act(async () => { await expect(state.askQuestion('draft')).rejects.toMatchObject({ kind: 'unknown-outcome' }); });
        expect(state.uncertain).toBe(true); expect(state.pending).toBeNull();
        await expect(state.askQuestion('draft')).rejects.toMatchObject({ kind: 'validation' });
        await act(async () => { await state.refresh(); }); expect(state.uncertain).toBe(true); expect(api.createLessonDiscussionPost).toHaveBeenCalledTimes(1);
        await act(async () => state.allowAnotherAttempt()); expect(state.uncertain).toBe(false);
        await act(async () => { await state.askQuestion('deliberate'); }); expect(api.createLessonDiscussionPost).toHaveBeenCalledTimes(2);
    });
    it('preserves a definitive refusal, clears stale posts and re-admits after moderation', async () => {
        await render(); vi.mocked(api.createLessonDiscussionPost).mockRejectedValueOnce(new ApiError('http', 'Resource unavailable', 404));
        vi.mocked(api.listLessonDiscussion).mockResolvedValueOnce(page([]));
        await act(async () => { await expect(state.replyToQuestion(id(5), 'draft')).rejects.toMatchObject({ status: 404 }); });
        expect(state.threads).toEqual([]); expect(state.uncertain).toBe(false); expect(api.createLessonDiscussionPost).toHaveBeenCalledTimes(1);
    });
    it('never fetches a redundant discussion list for the aside report owner; serializes reports', async () => {
        read = false; await render(); expect(api.listLessonDiscussion).not.toHaveBeenCalled();
        const report = deferred<{ id: string; status: 'open'; createdAt: string }>(); vi.mocked(api.reportLesson).mockReturnValueOnce(report.promise);
        let first!: Promise<unknown>; await act(async () => { first = state.submitLessonReport('reason'); });
        await expect(state.submitLessonReport('again')).rejects.toMatchObject({ kind: 'validation' }); expect(api.reportLesson).toHaveBeenCalledTimes(1);
        await act(async () => { report.resolve({ id: id(8), status: 'open', createdAt: row().createdAt }); await first; });
        expect(api.listLessonDiscussion).not.toHaveBeenCalled(); expect(state.pending).toBeNull();
    });
});
describe('CT30 offset pagination reconciliation', () => {
    it('re-reads from zero after successful mutations, invalidates an older read and updates hasMore', async () => {
        vi.mocked(api.listLessonDiscussion).mockResolvedValueOnce(page([row(5), row(4)], 2)); await render(); expect(state.hasMore).toBe(false);
        const stale = deferred<DiscussionPage>(); vi.mocked(api.listLessonDiscussion).mockReturnValueOnce(stale.promise); await act(async () => { void state.refresh(); });
        vi.mocked(api.listLessonDiscussion).mockResolvedValueOnce(page([row(9), row(5)], 3));
        await act(async () => { await state.askQuestion('new'); }); expect(state.totalElements).toBe(3); expect(state.hasMore).toBe(true); expect(state.threads.map(row => row.id)).toEqual([id(9), id(5)]);
        await act(async () => stale.resolve(page([]))); expect(state.threads).toHaveLength(2);
        vi.mocked(api.listLessonDiscussion).mockResolvedValueOnce(page([row(9), row(5)], 3)).mockResolvedValueOnce(page([row(4)], 3, 1));
        await act(async () => { await state.loadMore(); }); expect(state.threads.map(row => row.id)).toEqual([id(9), id(5), id(4)]); expect(state.hasMore).toBe(false);
        expect(vi.mocked(api.listLessonDiscussion).mock.calls.slice(-2).map(([, index]) => index)).toEqual([0, 1]);
    });
    it.each(['count', 'duplicate'])('rejects observable %s movement across offset reads', async movement => {
        vi.mocked(api.listLessonDiscussion).mockResolvedValueOnce(page([row(5), row(4)], 4)); await render();
        vi.mocked(api.listLessonDiscussion).mockResolvedValueOnce(page([row(5), row(4)], 4)).mockResolvedValueOnce(page([row(movement === 'count' ? 3 : 4)], movement === 'count' ? 3 : 4, 1));
        await act(async () => { await state.loadMore(); }); expect(state.threads).toEqual([]); expect(state.error).toContain('Questions changed');
    });
    it('admits one load-more flight and stops naturally when moderation shrinks the prefix', async () => {
        vi.mocked(api.listLessonDiscussion).mockResolvedValueOnce(page([row(5), row(4)], 4)); await render();
        const pending = deferred<DiscussionPage>(); vi.mocked(api.listLessonDiscussion).mockReturnValueOnce(pending.promise);
        let first!: Promise<boolean>; await act(async () => { first = state.loadMore(); void state.loadMore(); }); expect(api.listLessonDiscussion).toHaveBeenCalledTimes(2);
        await act(async () => { pending.resolve(page([row(5)], 1)); await first; }); expect(state.threads).toHaveLength(1); expect(state.hasMore).toBe(false);
    });
});

it('does not classify a confirmed 201 as unknown when only its reconciliation read is stopped', async () => {
    await render();
    vi.mocked(api.listLessonDiscussion).mockImplementationOnce((_id,_page,_size,options)=>new Promise((_done,fail)=>{
        options!.signal!.addEventListener('abort',()=>fail(new ApiError('cancelled','read stopped')),{once:true});
    }));
    let pending!: Promise<unknown>; await act(async()=>{pending=state.askQuestion('confirmed');});
    expect(state.posting).toBe(true);
    await act(async()=>{state.stopWaiting();expect(await pending).toMatchObject({id:id(9)});});
    expect(state.uncertain).toBe(false); expect(state.pending).toBeNull(); expect(state.loading).toBe(false); expect(state.error).toContain('Your post was saved');
    expect(api.createLessonDiscussionPost).toHaveBeenCalledTimes(1);
});

it('rejects a repeated reply identity across independently decoded offset pages', async () => {
    const first = row(5), second = row(4), last = row(3);
    const reply = {...row(8),parentPostId:first.id};
    first.replies=[reply]; last.replies=[{...reply,parentPostId:last.id}];
    vi.mocked(api.listLessonDiscussion).mockResolvedValueOnce(page([first,second],3)); await render();
    vi.mocked(api.listLessonDiscussion).mockResolvedValueOnce(page([first,second],3)).mockResolvedValueOnce(page([last],3,1));
    await act(async()=>{await state.loadMore();}); expect(state.threads).toEqual([]); expect(state.error).toContain('Questions changed');
});
