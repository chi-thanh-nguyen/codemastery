// @vitest-environment jsdom
import { act, StrictMode, Suspense, startTransition } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { ApiError } from '../../../../shared/types/apiTypes';
import { listCourseMetrics, readCourseMetrics, listAuditLogs } from '../api/reportingApi';
import { searchAdminUsers } from '../../user-management/api/adminUserApi';
import { useReportingMetrics } from './useReportingMetrics';
import { useAuditLog } from './useAuditLog';
import { useReportingAccess, useReportingRead } from './useReportingRead';
import type { CourseMetrics, CourseMetricsDetail, CourseMetricsPage, B7AuditLogPage } from '../types/reportingTypes';
vi.mock('../api/reportingApi', () => ({ listCourseMetrics: vi.fn(), readCourseMetrics: vi.fn(), listAuditLogs: vi.fn() }));
vi.mock('../../user-management/api/adminUserApi', () => ({ searchAdminUsers: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002';
const row = (courseId = id): CourseMetrics => ({ courseId, title: `Course ${courseId}`, publicationStatus: 'hidden', activeEnrollments: 1, completedEnrollments: 0, leftEnrollments: 0, joinedLearners: 1, completedLearners: 0, completionRatePercent: 0, scoredLearnerQuizPairs: 0, averageQuizScore: null });
const page = (rows = [row(), row(other)], p = 0): CourseMetricsPage => ({ content: rows, page: p, size: 20, totalElements: rows.length, totalPages: rows.length ? 1 : 0 });
const detail = (courseId = id): CourseMetricsDetail => ({ ...row(courseId), masteryDistribution: [] });
const logs: B7AuditLogPage = { content: [{ id, actorId: other, actorDisplayName: 'Private audit', action: 'course_hidden', targetType: 'course', targetReference: id, occurredAt: '2026-12-03T00:00:00Z' }], page: 0, size: 20, totalElements: 1, totalPages: 1 };
const deferred = <T,>() => { let resolve!: (value: T) => void, reject!: (e: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { resolve, reject, promise }; };
let host: HTMLDivElement, root: Root, auth: AuthContextValue, generation: number, metrics: ReturnType<typeof useReportingMetrics>, audit: ReturnType<typeof useAuditLog>, renders: string[];
function Probe() {
    metrics = useReportingMetrics(); audit = useAuditLog();
    const visible = `${metrics.courses.map(row => row.title)}|${metrics.detail.data?.courseId ?? ''}|${audit.data?.content.map(row => row.actorDisplayName)}|${audit.actors.data?.content.map(row => row.displayName)}`;
    renders.push(visible); return <div>{visible}</div>;
}
async function render(strict = false) { await act(async () => root.render(strict ? <StrictMode><AuthContext.Provider value={{ ...auth, generation }}><Probe /></AuthContext.Provider></StrictMode> : <AuthContext.Provider value={{ ...auth, generation }}><Probe /></AuthContext.Provider>)); }
beforeEach(() => {
    vi.resetAllMocks(); generation = 1; renders = [];
    auth = { generation, user: { id, displayName: 'Admin', role: 'Administrator' }, isAuthenticated: true, restoring: false, isCurrent: g => generation === g,
        login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/admin', consumeReturn: () => '/admin' };
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    vi.mocked(listCourseMetrics).mockResolvedValue(page()); vi.mocked(readCourseMetrics).mockImplementation(async courseId => detail(courseId));
    vi.mocked(listAuditLogs).mockResolvedValue(logs); vi.mocked(searchAdminUsers).mockResolvedValue({ content: [{ userId: id, email: 'test@example.test', displayName: 'Private actor', role: 'Administrator', accountStatus: 'active' }], page: 0, size: 20, totalElements: 1, totalPages: 1 });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
describe('FE23 independent read ownership and render-time privileged isolation', () => {
    it.each([null, 'Learner', 'Instructor'] as const)('initiates no privileged request for %s', async role => {
        auth = { ...auth, isAuthenticated: !!role, user: role ? { id, displayName: 'Other', role } : null }; await render();
        expect(listCourseMetrics).not.toHaveBeenCalled(); expect(listAuditLogs).not.toHaveBeenCalled(); expect(readCourseMetrics).not.toHaveBeenCalled(); expect(searchAdminUsers).not.toHaveBeenCalled();
    });
    it('starts one list/audit read, loads only explicit detail and never loops on ordinary renders', async () => {
        await render(); await render(); expect(listCourseMetrics).toHaveBeenCalledTimes(1); expect(listAuditLogs).toHaveBeenCalledTimes(1); expect(readCourseMetrics).not.toHaveBeenCalled();
        await act(async () => metrics.selectCourseDetail(id));
        await act(async () => metrics.selectCourseDetail(other)); await render(); expect(readCourseMetrics).toHaveBeenCalledTimes(2); expect(metrics.detail.data?.courseId).toBe(other);
    });
    it('keeps every applied audit filter across pagination, refresh and retry', async () => {
        await render(); const filters = { actorId: id, action: 'user_locked' as const, targetType: 'user' as const, targetReference: other, occurredFrom: '2026-12-03T00:00:00Z', occurredTo: '2026-12-04T00:00:00Z' };
        await act(async () => audit.search(filters));
        // A later page is a genuine server page; avoid the shrinking-page recovery branch.
        vi.mocked(listAuditLogs).mockResolvedValue({ ...logs, page: 1, totalPages: 2, totalElements: 21 });
        await act(async () => audit.loadPage(1)); expect(vi.mocked(listAuditLogs).mock.calls.at(-1)?.[0]).toEqual({ ...filters, page: 1, size: 20 });
        vi.mocked(listAuditLogs).mockRejectedValueOnce(new ApiError('network', 'offline')); await act(async () => audit.refresh()); expect(audit.error?.message).toBe('offline'); expect(audit.data).toBeUndefined();
        await act(async () => audit.refresh()); expect(audit.data?.page).toBe(1); expect(vi.mocked(listAuditLogs).mock.calls.at(-1)?.[0]).toEqual({ ...filters, page: 1, size: 20 });
    });
    it('loads later course pages and recovers after the collection shrinks', async () => {
        await render(); vi.mocked(listCourseMetrics).mockResolvedValueOnce({ ...page([row(other)], 2), totalPages: 3, totalElements: 41 });
        await act(async () => metrics.loadPage(2)); expect(listCourseMetrics).toHaveBeenLastCalledWith(2, 20, expect.anything()); expect(metrics.selectedCourseId).toBe('');
        vi.mocked(listCourseMetrics).mockResolvedValueOnce({ ...page([], 2), totalElements: 0, totalPages: 0 }).mockResolvedValueOnce(page([]));
        await act(async () => metrics.refresh()); expect(metrics.data?.page).toBe(0); expect(metrics.selectedCourseId).toBe(''); expect(metrics.detail.data).toBeUndefined();
    });
    it('ignores older detail success/error and keeps newer loading independent', async () => {
        const a = deferred<CourseMetricsDetail>(), b = deferred<CourseMetricsDetail>(); vi.mocked(readCourseMetrics).mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
        await render(); await act(async () => metrics.selectCourseDetail(id)); const first = vi.mocked(readCourseMetrics).mock.calls[0][1]!; await act(async () => metrics.selectCourseDetail(other));
        expect(first.signal?.aborted).toBe(true); expect(first.isCurrent?.()).toBe(false); expect(metrics.detail.data).toBeUndefined();
        await act(async () => a.resolve(detail(id))); expect(metrics.detail.loading).toBe(true); expect(metrics.detail.data).toBeUndefined();
        await act(async () => b.resolve(detail(other))); expect(metrics.detail.data?.courseId).toBe(other);
        const stale = deferred<CourseMetricsDetail>(); vi.mocked(readCourseMetrics).mockReturnValueOnce(stale.promise);
        await act(async () => metrics.selectCourseDetail(id)); await act(async () => metrics.selectCourseDetail(other)); await act(async () => stale.reject(new ApiError('network', 'old')));
        expect(metrics.detail.data?.courseId).toBe(other); expect(metrics.detail.error).toBeUndefined();
    });
    it('clears detail, cancels its pending request and supports detail-only recovery', async () => {
        await render(); const late = deferred<CourseMetricsDetail>(); vi.mocked(readCourseMetrics).mockReturnValueOnce(late.promise);
        await act(async () => metrics.selectCourseDetail(other)); const options = vi.mocked(readCourseMetrics).mock.calls.at(-1)![1]!;
        await act(async () => metrics.clearDetail()); expect(options.signal?.aborted).toBe(true);
        await act(async () => late.resolve(detail(other))); expect(metrics.selectedCourseId).toBe(''); expect(metrics.detail.data).toBeUndefined();
        vi.mocked(readCourseMetrics).mockRejectedValueOnce(new ApiError('http', 'missing', 404)); await act(async () => metrics.selectCourseDetail(id));
        expect(metrics.detail.error?.status).toBe(404); expect(metrics.courses).toHaveLength(2);
        await act(async () => metrics.retryDetail()); expect(metrics.detail.data?.courseId).toBe(id); expect(listCourseMetrics).toHaveBeenCalledTimes(1);
    });
    it.each(['role', 'logout', 'replacement'] as const)('masks loaded state on the very first %s render and blocks all stale work', async kind => {
        await render(); await act(async () => audit.searchActors('private')); expect(host.textContent).toContain('Private actor');
        const late = deferred<CourseMetricsDetail>(); vi.mocked(readCourseMetrics).mockReturnValueOnce(late.promise); await act(async () => metrics.selectCourseDetail(other));
        const options = vi.mocked(readCourseMetrics).mock.calls.at(-1)![1]!;
        if (kind === 'role') auth = { ...auth, user: { id, displayName: 'Other', role: 'Learner' } };
        else if (kind === 'logout') { auth = { ...auth, isAuthenticated: false, user: null }; generation++; }
        else { generation++; auth = { ...auth, user: { id: other, displayName: 'New Admin', role: 'Administrator' } }; vi.mocked(listCourseMetrics).mockRejectedValue(new ApiError('network', 'offline')); vi.mocked(listAuditLogs).mockRejectedValue(new ApiError('network', 'offline')); }
        renders = []; await render(); expect(renders.every(value => !value.includes('Course') && !value.includes('Private'))).toBe(true);
        expect(options.signal?.aborted).toBe(true); expect(options.isCurrent?.()).toBe(false);
        await act(async () => late.resolve(detail(other))); expect(host.textContent).not.toContain('Course');
    });
    it('does not resurrect a role-lost snapshot after same-generation readmission', async () => {
        await render(); auth = { ...auth, user: { id, displayName: 'Lost role', role: 'Learner' } }; await render();
        auth = { ...auth, user: { id, displayName: 'Admin', role: 'Administrator' } }; vi.mocked(listCourseMetrics).mockRejectedValue(new ApiError('network', 'offline')); vi.mocked(listAuditLogs).mockRejectedValue(new ApiError('network', 'offline'));
        renders = []; await render(); expect(renders.every(value => !value.includes('Course') && !value.includes('Private'))).toBe(true);
    });
    it('revokes the whole reporting screen on a detail or Actor 403', async () => {
        await render(); vi.mocked(readCourseMetrics).mockRejectedValueOnce(new ApiError('http', 'denied', 403)); await act(async () => metrics.selectCourseDetail(other));
        expect(metrics.denied).toBe(true); expect(metrics.courses).toEqual([]); expect(metrics.detail.data).toBeUndefined();
        vi.mocked(searchAdminUsers).mockRejectedValueOnce(new ApiError('http', 'denied', 403)); await act(async () => audit.searchActors('a'));
        expect(audit.denied).toBe(true); expect(audit.data).toBeUndefined(); expect(audit.actors.data).toBeUndefined();
    });
    it('cancels superseded audit and Actor searches without cross-cancelling their owners', async () => {
        const first = deferred<B7AuditLogPage>(); vi.mocked(listAuditLogs).mockReturnValueOnce(first.promise); await render(); const options = vi.mocked(listAuditLogs).mock.calls[0][1]!;
        await act(async () => audit.searchActors('a')); expect(options.signal?.aborted).toBe(false);
        await act(async () => audit.search({ action: 'course_hidden' })); expect(options.signal?.aborted).toBe(true);
        await act(async () => first.reject(new ApiError('network', 'old'))); expect(audit.error).toBeUndefined(); expect(audit.data?.content).toHaveLength(1);
    });
    it('aborts StrictMode rehearsal and unmounted work without uncontrolled loops', async () => {
        await render(true); await act(async () => metrics.selectCourseDetail(id)); expect(listCourseMetrics).toHaveBeenCalledTimes(2); expect(listAuditLogs).toHaveBeenCalledTimes(2);
        expect(vi.mocked(listCourseMetrics).mock.calls[0][2]?.signal?.aborted).toBe(true); await render(true); await act(async () => metrics.selectCourseDetail(id)); expect(listCourseMetrics).toHaveBeenCalledTimes(2);
        await act(async () => root.unmount()); expect(vi.mocked(readCourseMetrics).mock.calls.at(-1)?.[1]?.signal?.aborted).toBe(true);
        root = createRoot(host);
    });
});


describe('FE23 committed ownership under interrupted React work', () => {
    it.each([['resource', 'success'], ['resource', 'error'], ['admission', 'success'], ['admission', 'error']] as const)('keeps a committed read live after a speculative %s render suspends: %s', async (kind, outcome) => {
        const pending = deferred<string>(), abandoned = new Promise<never>(() => {});
        const read = vi.fn(() => pending.promise), attempts: string[] = [];
        function ConcurrentProbe({ resource, suspend }: { resource: string; suspend: boolean }) {
            const access = useReportingAccess();
            const result = useReportingRead(access, resource, read);
            attempts.push(resource);
            if (suspend) throw abandoned;
            return <div>{resource}:{result.loading ? 'loading' : result.data ?? result.error?.message ?? 'empty'}</div>;
        }
        const tree = (resource: string, suspend = false, role: 'Learner' | 'Administrator' = 'Administrator') =>
            <Suspense fallback="Suspended"><AuthContext.Provider value={{ ...auth, user: { id, displayName: 'Admin', role } }}><ConcurrentProbe resource={resource} suspend={suspend} /></AuthContext.Provider></Suspense>;
        await act(async () => root.render(tree('A')));
        await act(async () => startTransition(() => root.render(tree(kind === 'resource' ? 'B' : 'A', true, kind === 'admission' ? 'Learner' : 'Administrator'))));
        expect(attempts.length).toBeGreaterThan(1); // The speculative hook invocation really happened.
        expect(host.textContent).toBe('A:loading'); // It did not commit or replace the live UI.
        await act(async () => outcome === 'success' ? pending.resolve('committed result') : pending.reject(new ApiError('network', 'committed failure')));
        expect(host.textContent).toBe(outcome === 'success' ? 'A:committed result' : 'A:committed failure');
        expect(read).toHaveBeenCalledTimes(1); // No replacement request hides a dropped completion.
        await act(async () => root.render(tree('B')));
        expect(read).toHaveBeenCalledTimes(2); // A real commit does start a new owner.
    });

    it('honors committed admission refusal while a different resource is rendering speculatively', async () => {
        const pending = deferred<string>(), suspended = new Promise<never>(() => {});
        const read = vi.fn((_options: Parameters<typeof listCourseMetrics>[2]) => pending.promise);
        const attempts: string[] = [];
        function ConcurrentProbe({ resource, suspend = false }: { resource: string; suspend?: boolean }) {
            const access = useReportingAccess(), result = useReportingRead(access, resource, read);
            attempts.push(resource);
            if (suspend) throw suspended;
            return <div>{access.denied ? 'denied' : result.data ?? 'loading'}</div>;
        }
        const tree = (resource: string, suspend = false) => <AuthContext.Provider value={auth}><Suspense fallback="suspended"><ConcurrentProbe resource={resource} suspend={suspend} /></Suspense></AuthContext.Provider>;
        await act(async () => root.render(tree('A')));
        const committed = read.mock.calls[0][0]!;
        await act(async () => startTransition(() => root.render(tree('B', true))));
        expect(attempts).toContain('B'); expect(host.textContent).toBe('loading'); expect(read).toHaveBeenCalledTimes(1);
        await act(async () => committed.onForbidden?.());
        expect(host.textContent).toBe('denied'); expect(committed.isCurrent?.()).toBe(false); expect(committed.signal?.aborted).toBe(true);
        await act(async () => pending.resolve('obsolete privileged result'));
        expect(host.textContent).toBe('denied'); expect(read).toHaveBeenCalledTimes(1);
    });
});


it('never fetches mastery without explicit selection, including paging, refresh and disappearance', async () => {
    await render(); expect(readCourseMetrics).not.toHaveBeenCalled();
    await act(async () => metrics.loadPage(0)); await act(async () => metrics.refresh());
    expect(readCourseMetrics).not.toHaveBeenCalled();
    await act(async () => metrics.selectCourseDetail(id)); expect(readCourseMetrics).toHaveBeenCalledTimes(1);
    vi.mocked(listCourseMetrics).mockResolvedValue(page([row(other)]));
    await act(async () => metrics.refresh()); expect(metrics.selectedCourseId).toBe('');
    expect(readCourseMetrics).toHaveBeenCalledTimes(1);
    await act(async () => metrics.selectCourseDetail(other)); expect(readCourseMetrics).toHaveBeenCalledTimes(2);
});

it('withdraws a screen on delivered refusal from a superseded resource, but never from a departed owner', async () => {
    await render(); await act(async () => metrics.selectCourseDetail(id));
    const old = vi.mocked(readCourseMetrics).mock.calls.at(-1)![1]!;
    await act(async () => metrics.selectCourseDetail(other));
    expect(old.signal?.aborted).toBe(true);
    await act(async () => old.onForbidden?.());
    expect(metrics.denied).toBe(true); expect(metrics.courses).toEqual([]); expect(metrics.detail.data).toBeUndefined();
    // A committed role transition starts a new owner and cannot inherit the old refusal.
    auth = { ...auth, user: { id, displayName: 'Learner', role: 'Learner' } }; await render();
    auth = { ...auth, user: { id, displayName: 'Admin', role: 'Administrator' } }; await render();
    await act(async () => old.onForbidden?.()); expect(metrics.denied).toBe(false); expect(metrics.courses).toHaveLength(2);
});

it('keeps Actor-search results independently owned across out-of-order success and failure', async () => {
    const first = deferred<Awaited<ReturnType<typeof searchAdminUsers>>>(), second = deferred<Awaited<ReturnType<typeof searchAdminUsers>>>();
    vi.mocked(searchAdminUsers).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await render(); await act(async () => audit.searchActors('old')); const old = vi.mocked(searchAdminUsers).mock.calls[0][1]!;
    await act(async () => audit.searchActors('current')); expect(old.signal?.aborted).toBe(true);
    await act(async () => second.resolve({ content: [{ userId: id, displayName: 'Current Actor', email: 'current@example.test', role: 'Learner', accountStatus: 'locked' }], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    await act(async () => first.reject(new ApiError('network', 'Old search failure')));
    expect(audit.actors.data?.content[0].displayName).toBe('Current Actor'); expect(audit.actors.error).toBeUndefined(); expect(audit.data).toEqual(logs);
});

it('does not resurrect the first A detail after a committed A → B → A transition', async () => {
    const first = deferred<CourseMetricsDetail>(), b = deferred<CourseMetricsDetail>(), last = deferred<CourseMetricsDetail>();
    vi.mocked(readCourseMetrics).mockReturnValueOnce(first.promise).mockReturnValueOnce(b.promise).mockReturnValueOnce(last.promise);
    await render(); await act(async () => metrics.selectCourseDetail(id));
    await act(async () => metrics.selectCourseDetail(other)); await act(async () => metrics.selectCourseDetail(id));
    await act(async () => first.resolve({ ...detail(id), title: 'Obsolete first A' }));
    expect(metrics.detail.data).toBeUndefined(); expect(metrics.detail.loading).toBe(true);
    await act(async () => b.resolve(detail(other))); expect(metrics.detail.data).toBeUndefined();
    await act(async () => last.resolve({ ...detail(id), title: 'Current A' }));
    expect(metrics.detail.data?.title).toBe('Current A'); expect(metrics.detail.loading).toBe(false);
});

it('does not revive an invalidated selection when page-shrink recovery finds that Course again', async () => {
    await render();
    vi.mocked(listCourseMetrics).mockResolvedValueOnce({ ...page([row(id)], 2), totalPages: 3, totalElements: 41 });
    await act(async () => metrics.loadPage(2));
    await act(async () => metrics.selectCourseDetail(id));
    expect(metrics.detail.data?.courseId).toBe(id);
    vi.mocked(listCourseMetrics)
        .mockResolvedValueOnce({ ...page([], 2), totalElements: 1, totalPages: 1 })
        .mockResolvedValueOnce(page([row(id)]));
    await act(async () => metrics.refresh());
    expect(metrics.page).toBe(0);
    expect(metrics.courses.map(course => course.courseId)).toEqual([id]);
    expect(metrics.selectedCourseId).toBe('');
    expect(metrics.detail.data).toBeUndefined();
    expect(readCourseMetrics).toHaveBeenCalledTimes(1);
    await act(async () => metrics.selectCourseDetail(id));
    expect(readCourseMetrics).toHaveBeenCalledTimes(2);
    expect(metrics.detail.data?.courseId).toBe(id);
});
