// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { ApiError } from '../../../../shared/types/apiTypes';
import { hideAdminCourse, listAdminCourses } from '../api/adminCourseApi';
import type { AdminCourseChange, AdminCoursePage } from '../types/adminCourseTypes';
import { useAdminCourses } from './useAdminCourses';
vi.mock('../api/adminCourseApi', () => ({ listAdminCourses: vi.fn(), hideAdminCourse: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = '00000000-0000-4000-8000-000000000001';
const row = { courseId: id, instructorId: id, title: 'Current course', publicationStatus: 'published' as const, instructorDisplayName: null };
const page = (title = row.title): AdminCoursePage => ({ content: [{ ...row, title }], page: 0, size: 20, totalElements: 1, totalPages: 1 });
const deferred = <T,>() => { let resolve!: (v: T) => void, reject!: (e: unknown) => void; const promise = new Promise<T>((a,b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
let root: Root, host: HTMLDivElement, auth: AuthContextValue, generation: number, output: ReturnType<typeof useAdminCourses>;
function Probe() { output = useAdminCourses(); return <div>{output.data?.content.map(r => r.title)}{output.notice?.message}</div>; }
async function render(strict = false) { await act(async () => root.render(<AuthContext.Provider value={{ ...auth, generation }}>{strict ? <StrictMode><Probe /></StrictMode> : <Probe />}</AuthContext.Provider>)); }
beforeEach(() => {
    vi.resetAllMocks(); generation = 1;
    auth = { generation, user: { id, displayName: 'Administrator', role: 'Administrator' }, isAuthenticated: true, restoring: false,
        isCurrent: g => g === generation, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/courses', consumeReturn: () => '/courses' };
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    vi.mocked(listAdminCourses).mockResolvedValue(page()); vi.mocked(hideAdminCourse).mockResolvedValue({ course: { ...row, publicationStatus: 'hidden' }, changed: true });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
async function select() { await act(async () => output.select(id)); }
describe('FE21 session-owned state and mutation reconciliation', () => {
    it('loads only after Administrator admission', async () => {
        auth = { ...auth, isAuthenticated: false, user: null }; await render(); expect(listAdminCourses).not.toHaveBeenCalled();
        auth = { ...auth, isAuthenticated: true, user: { id, displayName: 'Learner', role: 'Learner' } }; await render(); expect(listAdminCourses).not.toHaveBeenCalled();
    });
    it('exposes loading and settles an empty server collection', async () => {
        const load = deferred<AdminCoursePage>(); vi.mocked(listAdminCourses).mockReturnValueOnce(load.promise); await render(); expect(output.loading).toBe(true); expect(output.data).toBeUndefined();
        await act(async () => load.resolve({ ...page(), content: [], totalElements: 0, totalPages: 0 })); expect(output.loading).toBe(false); expect(output.data?.content).toEqual([]);
    });
    it('submits server search and filtering with zero-based page reset', async () => {
        await render(); await act(async () => output.setPage(1)); await act(async () => output.search('C++ %_'));
        expect(vi.mocked(listAdminCourses).mock.calls.at(-1)?.[0]).toEqual({ query: 'C++ %_', publicationStatus: undefined, page: 0 });
        await act(async () => output.filter('hidden')); expect(vi.mocked(listAdminCourses).mock.calls.at(-1)?.[0]).toEqual({ query: 'C++ %_', publicationStatus: 'hidden', page: 0 });
    });
    it('cancels superseded reads and ignores both out-of-order success and failure', async () => {
        const old = deferred<AdminCoursePage>(), middle = deferred<AdminCoursePage>(); vi.mocked(listAdminCourses).mockReturnValueOnce(old.promise).mockReturnValueOnce(middle.promise);
        await render(); const options = vi.mocked(listAdminCourses).mock.calls[0][1]!;
        await act(async () => output.search('B')); expect(options.signal?.aborted).toBe(true); expect(options.isCurrent?.()).toBe(false);
        await act(async () => output.filter('published')); await act(async () => { old.resolve(page('Private stale')); middle.reject(new ApiError('network', 'stale')); });
        expect(host.textContent).toBe('Current course'); expect(output.error).toBeUndefined();
    });
    it('revokes stale-row admission synchronously before a search render commits', async () => {
        await render(); await act(async () => { output.search('new'); output.select(id); }); expect(output.target).toBeNull(); expect(hideAdminCourse).not.toHaveBeenCalled();
    });
    it('recovers a shrunken last page and then an empty collection', async () => {
        await render(); vi.mocked(listAdminCourses).mockResolvedValueOnce({ ...page(), page: 3, content: [], totalElements: 21, totalPages: 2 }).mockResolvedValueOnce({ ...page(), page: 1, totalElements: 21, totalPages: 2 });
        await act(async () => output.setPage(3)); expect(output.criteria.page).toBe(1); expect(output.data?.page).toBe(1);
        vi.mocked(listAdminCourses).mockResolvedValueOnce({ ...page(), page: 1, content: [], totalElements: 0, totalPages: 0 }).mockResolvedValueOnce({ ...page(), content: [], totalElements: 0, totalPages: 0 });
        await act(async () => output.reload()); expect(output.criteria.page).toBe(0); expect(output.data?.content).toEqual([]);
    });
    it('retries only the failed read and never exposes old rows on errors', async () => {
        await render(); vi.mocked(listAdminCourses).mockRejectedValueOnce(new ApiError('network', 'offline')); await act(async () => output.reload()); expect(output.data).toBeUndefined(); expect(output.error?.kind).toBe('network');
        await act(async () => output.reload()); expect(output.data?.content).toHaveLength(1); expect(hideAdminCourse).not.toHaveBeenCalled();
    });
    it.each([true, false])('serializes rapid confirmation and refreshes actual changed=%s', async changed => {
        await render(); await select(); const write = deferred<AdminCourseChange>(); vi.mocked(hideAdminCourse).mockReturnValueOnce(write.promise);
        let operation!: Promise<void>; await act(async () => { operation = output.confirmHide(); void output.confirmHide(); output.cancel(); }); expect(hideAdminCourse).toHaveBeenCalledTimes(1); expect(output.busy).toBe(true); expect(output.target).not.toBeNull();
        const options = vi.mocked(hideAdminCourse).mock.calls[0][1]!;
        await act(async () => output.filter('published')); expect(options.signal?.aborted).toBe(false); expect(listAdminCourses).toHaveBeenCalledTimes(1);
        vi.mocked(listAdminCourses).mockResolvedValueOnce({ ...page(), content: [], totalElements: 0, totalPages: 0 });
        await act(async () => { write.resolve({ course: { ...row, publicationStatus: 'hidden' }, changed }); await operation; });
        expect(output.notice?.message).toBe(changed ? 'Course hidden.' : 'No change was needed.'); expect(output.data?.content).toEqual([]); expect(output.target).toBeNull(); expect(output.busy).toBe(false); expect(listAdminCourses).toHaveBeenCalledTimes(2);
    });
    it.each(['network', 'protocol', 'unknown-outcome'] as const)('reconciles %s without claiming success, inferring absence or replaying', async kind => {
        await render(); await select(); vi.mocked(hideAdminCourse).mockRejectedValueOnce(new ApiError(kind, 'private raw detail'));
        vi.mocked(listAdminCourses).mockResolvedValueOnce({ ...page(), content: [], totalElements: 0, totalPages: 0 });
        await act(async () => output.confirmHide()); expect(output.notice?.severity).toBe('warning'); expect(output.notice?.message).toContain('could not be confirmed'); expect(output.notice?.message).not.toContain('private'); expect(hideAdminCourse).toHaveBeenCalledTimes(1); expect(listAdminCourses).toHaveBeenCalledTimes(2);
    });
    it('retains uncertainty when reconciliation fails; Try again is GET only', async () => {
        await render(); await select(); vi.mocked(hideAdminCourse).mockRejectedValueOnce(new ApiError('network', 'lost')); vi.mocked(listAdminCourses).mockRejectedValueOnce(new ApiError('network', 'offline'));
        await act(async () => output.confirmHide()); expect(output.notice?.severity).toBe('warning'); expect(output.data).toBeUndefined();
        await act(async () => { output.select(id); void output.confirmHide(); }); expect(hideAdminCourse).toHaveBeenCalledTimes(1);
        await act(async () => output.reload()); expect(output.data).toBeDefined(); expect(output.notice?.severity).toBe('warning'); expect(hideAdminCourse).toHaveBeenCalledTimes(1);
    });
    it.each([400, 404, 415, 500])('handles mutation status %s and reconciles without replay', async status => {
        await render(); await select(); vi.mocked(hideAdminCourse).mockRejectedValueOnce(new ApiError('http', 'raw', status)); await act(async () => output.confirmHide()); expect(hideAdminCourse).toHaveBeenCalledTimes(1); expect(listAdminCourses).toHaveBeenCalledTimes(2); expect(output.notice?.severity).toBe(status >= 500 ? 'warning' : 'error');
    });
    it.each(['read', 'write'])('withdraws data/actions on current %s 403 without logging out', async side => {
        if (side === 'read') vi.mocked(listAdminCourses).mockRejectedValueOnce(new ApiError('http', 'denied', 403));
        await render(); if (side === 'write') { await select(); vi.mocked(hideAdminCourse).mockRejectedValueOnce(new ApiError('http', 'denied', 403)); await act(async () => output.confirmHide()); }
        expect(output.denied).toBe(true); expect(output.data).toBeUndefined(); expect(output.target).toBeNull(); expect(auth.logout).not.toHaveBeenCalled();
    });
    it('refuses hidden-row admission and makes cancel read/write-free', async () => {
        vi.mocked(listAdminCourses).mockResolvedValueOnce({ ...page(), content: [{ ...row, publicationStatus: 'hidden' }] }); await render(); await select(); expect(output.target).toBeNull();
        await act(async () => output.reload()); await select(); await act(async () => output.cancel()); await act(async () => output.confirmHide()); expect(hideAdminCourse).not.toHaveBeenCalled(); expect(listAdminCourses).toHaveBeenCalledTimes(2);
    });
    it('replaces session state and ignores late old-session mutation/reconciliation', async () => {
        await render(); await act(async () => output.search('private search')); await select(); const write = deferred<AdminCourseChange>(); vi.mocked(hideAdminCourse).mockReturnValueOnce(write.promise);
        let operation!: Promise<void>; await act(async () => { operation = output.confirmHide(); }); const old = vi.mocked(hideAdminCourse).mock.calls[0][1]!;
        generation = 2; vi.mocked(listAdminCourses).mockResolvedValueOnce(page('Session B')); await render(); expect(old.signal?.aborted).toBe(true); expect(old.isCurrent?.()).toBe(false); expect(output.criteria.query).toBe(''); expect(output.busy).toBe(false); expect(output.target).toBeNull();
        await act(async () => { write.resolve({ course: { ...row, publicationStatus: 'hidden' }, changed: true }); await operation; }); expect(output.notice).toBeNull(); expect(host.textContent).toBe('Session B');
        await select(); await act(async () => output.confirmHide()); expect(hideAdminCourse).toHaveBeenCalledTimes(2);
    });
    it('clears visible data after logout or role replacement', async () => {
        await render(); auth = { ...auth, user: null, isAuthenticated: false }; generation++; await render(); expect(output.data).toBeUndefined(); expect(output.notice).toBeNull();
        auth = { ...auth, isAuthenticated: true, user: { id, displayName: 'Instructor', role: 'Instructor' } }; generation++; await render(); expect(output.data).toBeUndefined(); expect(listAdminCourses).toHaveBeenCalledTimes(1);
    });
    it('aborts owned reads/writes on unmount without post-unmount reconciliation', async () => {
        await render(); await select(); const write = deferred<AdminCourseChange>(); vi.mocked(hideAdminCourse).mockReturnValueOnce(write.promise);
        let operation!: Promise<void>; await act(async () => { operation = output.confirmHide(); }); const old = vi.mocked(hideAdminCourse).mock.calls[0][1]!;
        await act(async () => root.render(null)); expect(old.signal?.aborted).toBe(true);
        await act(async () => { write.resolve({ course: { ...row, publicationStatus: 'hidden' }, changed: true }); await operation; }); expect(listAdminCourses).toHaveBeenCalledTimes(1);
    });
    it('settles under StrictMode with one current read', async () => {
        await render(true); expect(output.data?.content).toHaveLength(1); expect(vi.mocked(listAdminCourses).mock.calls.filter(([, o]) => !o?.signal?.aborted)).toHaveLength(1);
    });
});

it('cancellation revokes confirmation synchronously before React commits the close', async () => {
    await render(); await select(); await act(async () => { output.cancel(); void output.confirmHide(); });
    expect(hideAdminCourse).not.toHaveBeenCalled(); expect(output.target).toBeNull();
});
it('hide reconciliation recovers the last Published page without fabricating a row or replaying', async () => {
    await render(); await act(async () => output.filter('published'));
    vi.mocked(listAdminCourses).mockResolvedValueOnce({ ...page(), page: 1, totalElements: 21, totalPages: 2 });
    await act(async () => output.setPage(1)); await select();
    vi.mocked(listAdminCourses).mockResolvedValueOnce({ ...page(), page: 1, content: [], totalElements: 20, totalPages: 1 }).mockResolvedValueOnce({ ...page('Remaining server course'), totalElements: 20, totalPages: 1 });
    await act(async () => output.confirmHide()); expect(output.criteria.page).toBe(0); expect(output.data?.content[0].title).toBe('Remaining server course'); expect(hideAdminCourse).toHaveBeenCalledTimes(1);
});

it('an explicit repeated search refreshes the authoritative list instead of retaining a cached snapshot', async () => {
    await render(); vi.mocked(listAdminCourses).mockResolvedValueOnce(page('Fresh server course'));
    await act(async () => output.search('')); expect(listAdminCourses).toHaveBeenCalledTimes(2); expect(output.data?.content[0].title).toBe('Fresh server course');
});

// FE21-IR-01: each confirmation owns its callback and the authoritative read snapshot.
it.each(['reload', 'repeated search'])('revokes confirmation on %s before commit', async action => {
    await render(); await select(); const oldConfirm = output.confirmHide;
    const load = deferred<AdminCoursePage>(); vi.mocked(listAdminCourses).mockReturnValueOnce(load.promise);
    await act(async () => { if (action === 'reload') output.reload(); else output.search(''); void oldConfirm(); });
    expect(hideAdminCourse).not.toHaveBeenCalled(); expect(output.target).toBeNull();
    await act(async () => load.resolve(page()));
});
it('cancel/reopen of the same row does not revive the previous confirmation callback', async () => {
    await render(); await select(); const oldConfirm = output.confirmHide;
    await act(async () => { output.cancel(); output.select(id); });
    await act(async () => oldConfirm()); expect(hideAdminCourse).not.toHaveBeenCalled();
});
it('an old cancel callback cannot dismiss a newer row selection', async () => {
    const other = { ...row, courseId: '00000000-0000-4000-8000-000000000002', title: 'Other' };
    vi.mocked(listAdminCourses).mockResolvedValue({ ...page(), content: [row, other], totalElements: 2 });
    await render(); await select(); const oldCancel = output.cancel;
    await act(async () => { output.cancel(); output.select(other.courseId); });
    await act(async () => oldCancel()); expect(output.target?.courseId).toBe(other.courseId);
});

it('refresh during an admitted PUT preserves its dialog and independent write gate', async () => {
    await render(); await select(); const write = deferred<AdminCourseChange>(); vi.mocked(hideAdminCourse).mockReturnValueOnce(write.promise);
    let operation!: Promise<void>; await act(async () => { operation = output.confirmHide(); });
    await act(async () => { output.reload(); void output.confirmHide(); output.cancel(); });
    expect(output.target?.courseId).toBe(id); expect(output.busy).toBe(true); expect(hideAdminCourse).toHaveBeenCalledTimes(1);
    expect(vi.mocked(hideAdminCourse).mock.calls[0][1]?.signal?.aborted).toBe(false);
    await act(async () => { write.resolve({ course: { ...row, publicationStatus: 'hidden' }, changed: true }); await operation; });
    expect(output.busy).toBe(false); expect(output.target).toBeNull();
});
it('late old-session completion cannot release a newer pending write gate', async () => {
    await render(); await select(); const old = deferred<AdminCourseChange>(), next = deferred<AdminCourseChange>();
    vi.mocked(hideAdminCourse).mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    let first!: Promise<void>, second!: Promise<void>; await act(async () => { first = output.confirmHide(); });
    generation = 2; await render(); await select(); await act(async () => { second = output.confirmHide(); });
    await act(async () => { old.resolve({ course: { ...row, publicationStatus: 'hidden' }, changed: true }); await first; });
    expect(output.busy).toBe(true); expect(output.target?.courseId).toBe(id); expect(output.notice).toBeNull();
    await act(async () => { void output.confirmHide(); output.cancel(); }); expect(hideAdminCourse).toHaveBeenCalledTimes(2);
    await act(async () => { next.resolve({ course: { ...row, publicationStatus: 'hidden' }, changed: true }); await second; });
    expect(output.busy).toBe(false); expect(output.notice?.message).toBe('Course hidden.');
});

// FE21-IR-03/04: independent counterexamples preserved before authorized remediation.
it.each(['search', 'filter', 'page'] as const)('retains admitted confirmation across %s changes', async kind => {
    await render(); await select(); const confirmation = output.target;
    const write = deferred<AdminCourseChange>(); vi.mocked(hideAdminCourse).mockReturnValueOnce(write.promise);
    let operation!: Promise<void>; await act(async () => { operation = output.confirmHide(); });
    await act(async () => { if (kind === 'search') output.search('next'); else if (kind === 'filter') output.filter('published'); else output.setPage(1); output.cancel(); void output.confirmHide(); });
    const pending = { target: output.target, busy: output.busy, requests: vi.mocked(listAdminCourses).mock.calls.length, writes: vi.mocked(hideAdminCourse).mock.calls.length, aborted: vi.mocked(hideAdminCourse).mock.calls[0][1]?.signal?.aborted };
    if (kind === 'page') vi.mocked(listAdminCourses).mockResolvedValueOnce({ ...page(), page: 1, totalElements: 21, totalPages: 2 });
    await act(async () => { write.resolve({ course: { ...row, publicationStatus: 'hidden' }, changed: true }); await operation; });
    expect(pending).toEqual({ target: confirmation, busy: true, requests: 1, writes: 1, aborted: false });
    expect(output.target).toBeNull(); expect(output.busy).toBe(false); expect(output.notice?.message).toBe('Course hidden.');
    expect(hideAdminCourse).toHaveBeenCalledTimes(1); expect(listAdminCourses).toHaveBeenCalledTimes(2);
    expect(vi.mocked(listAdminCourses).mock.calls.at(-1)?.[0]).toMatchObject(kind === 'search' ? { query: 'next' } : kind === 'filter' ? { publicationStatus: 'published' } : { page: 1 });
});
it.each(['search', 'filter', 'page', 'reload'] as const)('ignores retained old-session %s without revoking a new confirmation', async kind => {
    await render(); const old = output; generation = 2; await render(); await act(async () => output.search('session B')); await select();
    const confirmation = output.target; const options = vi.mocked(listAdminCourses).mock.calls.at(-1)![1]!; const reads = vi.mocked(listAdminCourses).mock.calls.length;
    await act(async () => { if (kind === 'search') old.search('session A'); else if (kind === 'filter') old.filter('hidden'); else if (kind === 'page') old.setPage(2); else old.reload(); });
    expect(output.criteria).toEqual({ query: 'session B', publicationStatus: 'all', page: 0 }); expect(output.target).toBe(confirmation);
    expect(options.signal?.aborted).toBe(false); expect(listAdminCourses).toHaveBeenCalledTimes(reads);
});
it('same response object reopened after a committed close admits only the fresh confirm', async () => {
    vi.mocked(listAdminCourses).mockResolvedValue({ ...page(), content: [row] });
    await render(); await select(); const old = output; await act(async () => output.cancel()); await select();
    expect(output.target).toBe(row); await act(async () => { old.cancel(); void old.confirmHide(); });
    expect(output.target).toBe(row); expect(hideAdminCourse).not.toHaveBeenCalled();
    await act(async () => output.confirmHide()); expect(hideAdminCourse).toHaveBeenCalledTimes(1);
});
it('old-session confirm, cancel and select cannot affect the new session', async () => {
    await render(); await select(); const old = output; generation = 2; await render(); await select(); const target = output.target;
    await act(async () => { old.cancel(); old.select(id); void old.confirmHide(); }); expect(output.target).toBe(target); expect(hideAdminCourse).not.toHaveBeenCalled();
});

it('an owned old-bearer 401 is a refused hide, keeps the current session and reconciles without replay', async () => {
    await render(); await select();
    vi.mocked(hideAdminCourse).mockRejectedValueOnce(new ApiError('http', 'Authentication failed.', 401));
    await act(async () => output.confirmHide());
    expect(auth.isCurrent(generation)).toBe(true); expect(output.notice?.message).toBe('Authentication failed.');
    expect(host.textContent).not.toContain('Your session ended'); expect(output.notice?.severity).toBe('error');
    expect(output.busy).toBe(false); expect(output.data?.content[0]).toEqual(row);
    expect(hideAdminCourse).toHaveBeenCalledOnce(); expect(listAdminCourses).toHaveBeenCalledTimes(2);
});
