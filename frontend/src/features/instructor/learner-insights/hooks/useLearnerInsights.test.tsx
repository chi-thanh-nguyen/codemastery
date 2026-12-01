// @vitest-environment jsdom
import { act, StrictMode, Suspense, startTransition, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import * as api from '../api/learnerInsightsApi';
import type { InsightsRequestOptions } from '../api/learnerInsightsApi';
import type { OwnedAttemptResult } from '../types/learnerInsightsTypes';
import { useCourseLearnersInsights, useLearnerDetailInsights, useInsightCourses, useInsightRead } from './useLearnerInsights';
vi.mock('../api/learnerInsightsApi', async original => ({ ...await original<typeof import('../api/learnerInsightsApi')>(),
    readCourseLearner: vi.fn(), readLearnerMasteryMap: vi.fn(), listCourseLearners: vi.fn(), listLearnerRecommendations: vi.fn(), listLearnerAttempts: vi.fn(), readOwnedAttemptResult: vi.fn(), listOwnedCoursesForInsights: vi.fn(),
}));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const c = id(1), l = id(2), q = id(3), a = id(4), other = id(5);
const at = '2026-11-30T10:00:00Z';
const learner = { learnerId: l, displayName: 'Learner A', membershipStatus: 'active' as const, completedLessons: 0, totalLessons: 1, progressPercentage: 0, masteryCounts: { unknown: 1, learning: 0, mastered: 0, weak: 0 }, currentRecommendation: null };
const attempt = { attemptId: a, quizId: q, quizTitle: 'Quiz A', quizKind: 'test' as const, attemptNumber: 1, submittedAt: at, scorePercentage: 0 };
const rec = { id: id(8), type: 'remedial' as const, targetLessonId: id(9), reason: 'Reason A', recommendedAt: at };
const result: OwnedAttemptResult = { courseId: c, quizId: q, attemptId: a, attemptNumber: 1, status: 'submitted' as const,
    startedAt: '2026-11-30T09:00:00Z', expiresAt: '2026-11-30T11:00:00Z', submittedAt: at, scorePercentage: 0,
    answers: [{ questionId: id(10), position: 1, prompt: 'Question', kind: 'single_choice', options: ['A', 'B'], selectedOptions: [false, false], correct: false }] };
const page = <T,>(content: T[], p = 0, total = content.length, size = 20) => ({ content, page: p, size, totalElements: total, totalPages: Math.ceil(total / size) });
const deferred = <T,>() => { let resolve!: (v: T) => void, reject!: (e: unknown) => void; const promise = new Promise<T>((r, j) => { resolve = r; reject = j; }); return { promise, resolve, reject }; };
let root: Root, host: HTMLDivElement, auth: AuthContextValue, detail: ReturnType<typeof useLearnerDetailInsights>, list: ReturnType<typeof useCourseLearnersInsights>;
let courseId = c, learnerId = l, mode: 'detail' | 'list' | 'courses' = 'detail', coursePage = 0, courses: ReturnType<typeof useInsightCourses>;
function Probe() {
    const d = useLearnerDetailInsights(courseId, learnerId), v = useCourseLearnersInsights(mode === 'list' ? courseId : undefined), o = useInsightCourses(coursePage);
    detail = d; list = v; courses = o;
    return <output>{mode === 'detail' ? d.learner?.displayName : JSON.stringify(v.learners)}</output>;
}
async function render() { await act(async () => root.render(<StrictMode><AuthContext.Provider value={auth}><Probe /></AuthContext.Provider></StrictMode>)); }
beforeEach(() => {
    courseId = c; learnerId = l; mode = 'detail'; coursePage = 0;
    auth = { user: { id: c, displayName: 'Teacher', role: 'Instructor' }, generation: 1, isAuthenticated: true, restoring: false,
        isCurrent: g => auth.isAuthenticated && g === auth.generation, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/teach', consumeReturn: () => '/teach' };
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    vi.mocked(api.readCourseLearner).mockImplementation(async (_, id) => ({ ...learner, learnerId: id, displayName: id === l ? 'Learner A' : 'Learner B' }));
    vi.mocked(api.readLearnerMasteryMap).mockImplementation(async (courseId, learnerId) => ({ courseId, learnerId, adaptiveEnabled: true, skills: [] }));
    vi.mocked(api.listCourseLearners).mockResolvedValue(page([learner]));
    vi.mocked(api.listLearnerRecommendations).mockResolvedValue(page([rec]));
    vi.mocked(api.listLearnerAttempts).mockResolvedValue(page([attempt, { ...attempt, attemptId: other, attemptNumber: 2 }]));
    vi.mocked(api.readOwnedAttemptResult).mockImplementation(async (_, __, id) => ({ ...result, attemptId: id, attemptNumber: id === a ? 1 : 2 }));
    vi.mocked(api.listOwnedCoursesForInsights).mockResolvedValue(page([{ id: c, title: 'Course A', description: 'Course', publicationStatus: 'published' }], 0, 1, 100));
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.resetAllMocks(); });
it('loads under StrictMode and exposes backend totals', async () => { await render(); expect(detail.learner?.displayName).toBe('Learner A'); expect(detail.attemptTotalElements).toBe(2); expect(detail.recTotalElements).toBe(1); });
it.each(['success', 'failure'] as const)('ignores superseded recommendation %s including loading (CR-02)', async outcome => {
    await render(); const first = deferred<ReturnType<typeof page<typeof rec>>>(), last = deferred<ReturnType<typeof page<typeof rec>>>();
    vi.mocked(api.listLearnerRecommendations).mockImplementation((_, __, p) => p === 1 ? first.promise : last.promise);
    await act(async () => detail.loadRecommendationsPage(1)); const opts = vi.mocked(api.listLearnerRecommendations).mock.calls.at(-1)![4]!;
    await act(async () => detail.loadRecommendationsPage(2)); expect(opts.signal?.aborted).toBe(true); expect(opts.isCurrent?.()).toBe(false);
    await act(async () => outcome === 'success' ? first.resolve(page([{ ...rec, reason: 'STALE' }], 1, 41)) : first.reject(new Error('STALE')));
    expect(detail.recLoading).toBe(true); expect(detail.recommendations).toEqual([]); expect(detail.recError).toBeNull();
    await act(async () => last.resolve(page([{ ...rec, reason: 'Latest' }], 2, 41))); expect(detail.recPage).toBe(2); expect(detail.recTotalElements).toBe(41); expect(detail.recommendations[0].reason).toBe('Latest');
});
it('preserves partial final history totals and exposes explicit retry after a page error (CR-05)', async () => {
    await render(); vi.mocked(api.listLearnerRecommendations).mockRejectedValueOnce(new Error('network'));
    await act(async () => detail.loadRecommendationsPage(1)); expect(detail.recError).toBeTruthy();
    vi.mocked(api.listLearnerRecommendations).mockResolvedValue(page([rec], 1, 21));
    await act(async () => detail.retryRecommendations()); expect(detail.recTotalElements).toBe(21); expect(detail.recPage).toBe(1);
});
it('makes attempts beyond 50 reachable (CR-04)', async () => {
    await render(); vi.mocked(api.listLearnerAttempts).mockResolvedValue(page(Array.from({ length: 11 }, (_, i) => ({ ...attempt, attemptId: id(100 + i), attemptNumber: 41 + i })), 2, 51));
    await act(async () => detail.loadAttemptsPage(2)); expect(api.listLearnerAttempts).toHaveBeenLastCalledWith(c, l, 2, 20, expect.anything()); expect(detail.attempts.at(-1)?.attemptNumber).toBe(51); expect(detail.attemptTotalElements).toBe(51);
});
it.each(['close', 'replace', 'learner', 'course', 'logout', 'session', 'unmount'] as const)('invalidates result on %s and suppresses late success/error/finally (CR-03)', async action => {
    await render(); const pending = deferred<typeof result>(); vi.mocked(api.readOwnedAttemptResult).mockReturnValueOnce(pending.promise);
    await act(async () => detail.openAttemptResult(q, a)); const opts = vi.mocked(api.readOwnedAttemptResult).mock.calls.at(-1)![3]!;
    expect(detail.resultLoading).toBe(true);
    if (action === 'close') await act(async () => detail.closeAttemptResult());
    if (action === 'replace') await act(async () => detail.openAttemptResult(q, other));
    if (action === 'learner') { learnerId = other; await render(); }
    if (action === 'course') { courseId = other; await render(); }
    if (action === 'logout') { auth = { ...auth, isAuthenticated: false, generation: 2, user: null }; await render(); }
    if (action === 'session') { auth = { ...auth, generation: 2 }; await render(); }
    if (action === 'unmount') await act(async () => root.render(null));
    expect(opts.signal?.aborted).toBe(true); expect(opts.isCurrent?.()).toBe(false);
    await act(async () => pending.resolve({ ...result, answers: [{ questionId: id(90), position: 1, prompt: 'STALE', kind: 'single_choice', options: ['A', 'B'], selectedOptions: [false, false], correct: false }] }));
    if (action !== 'unmount') { expect(detail.selectedAttemptResult?.answers).not.toEqual(expect.arrayContaining([expect.objectContaining({ prompt: 'STALE' })])); expect(detail.resultLoading).toBe(false); }
});
it('earlier result failure cannot hide newer loading or error its sheet', async () => {
    await render(); const first = deferred<typeof result>(), last = deferred<typeof result>();
    vi.mocked(api.readOwnedAttemptResult).mockReturnValueOnce(first.promise).mockReturnValueOnce(last.promise);
    await act(async () => detail.openAttemptResult(q, a)); await act(async () => detail.openAttemptResult(q, other));
    await act(async () => first.reject(new Error('OLD'))); expect(detail.resultLoading).toBe(true); expect(detail.resultError).toBeNull();
    await act(async () => last.resolve({ ...result, attemptId: other, attemptNumber: 2 })); expect(detail.selectedAttemptResult?.attemptId).toBe(other);
});
it('close and reopen of the same attempt owns a new request even in one event', async () => {
    await render(); const first = deferred<typeof result>(); vi.mocked(api.readOwnedAttemptResult).mockReturnValueOnce(first.promise);
    await act(async () => detail.openAttemptResult(q, a)); const opts = vi.mocked(api.readOwnedAttemptResult).mock.calls.at(-1)![3]!;
    await act(async () => { detail.closeAttemptResult(); detail.openAttemptResult(q, a); });
    expect(api.readOwnedAttemptResult).toHaveBeenCalledTimes(2); expect(opts.isCurrent?.()).toBe(false);
    await act(async () => first.resolve({ ...result, attemptNumber: 99 })); expect(detail.selectedAttemptResult?.attemptNumber).toBe(1);
});
it('only opens an attempt received for the current learner and rejects conflicting immutable summaries', async () => {
    await render(); await act(async () => detail.openAttemptResult(q, id(99))); expect(api.readOwnedAttemptResult).not.toHaveBeenCalled();
    vi.mocked(api.readOwnedAttemptResult).mockResolvedValueOnce({ ...result, attemptNumber: 99 }); await act(async () => detail.openAttemptResult(q, a)); expect(detail.resultError).toBeTruthy(); expect(detail.selectedAttemptResult).toBeNull();
});
it.each(['learner', 'course', 'session', 'role'] as const)('clears all detail state and ignores previous recommendation work on %s changes', async change => {
    await render(); const pending = deferred<ReturnType<typeof page<typeof rec>>>(); vi.mocked(api.listLearnerRecommendations).mockReturnValueOnce(pending.promise);
    await act(async () => detail.loadRecommendationsPage(1)); const options = vi.mocked(api.listLearnerRecommendations).mock.calls.at(-1)![4]!;
    if (change === 'learner') learnerId = other;
    if (change === 'course') courseId = other;
    if (change === 'session') auth = { ...auth, generation: 2 };
    if (change === 'role') auth = { ...auth, user: { ...auth.user!, role: 'Learner' } };
    await render(); expect(options.isCurrent?.()).toBe(false);
    await act(async () => pending.resolve(page([{ ...rec, reason: 'OLD LEARNER' }], 1, 21)));
    expect(detail.recommendations.some(r => r.reason === 'OLD LEARNER')).toBe(false); expect(detail.selectedAttempt).toBeNull(); expect(detail.recPage).toBe(0);
});
it('a late learner page cannot replace another course or clear its loading', async () => {
    mode = 'list'; const pending = deferred<ReturnType<typeof page<typeof learner>>>(), next = deferred<ReturnType<typeof page<typeof learner>>>();
    vi.mocked(api.listCourseLearners).mockReturnValueOnce(pending.promise).mockReturnValueOnce(next.promise);
    await render(); courseId = other; await render();
    await act(async () => pending.resolve(page([learner]))); expect(list.learners).toEqual([]); expect(list.loading).toBe(true);
    await act(async () => next.resolve(page([{ ...learner, displayName: 'Other course' }]))); expect(list.learners[0].displayName).toBe('Other course');
});
it('Course pages beyond 100 are reachable and old Course-page failures cannot overwrite a newer page (CR-06)', async () => {
    await render(); const pending = deferred<ReturnType<typeof page<{ id: string; title: string; description: string; publicationStatus: 'published' }>>>();
    vi.mocked(api.listOwnedCoursesForInsights).mockReturnValueOnce(pending.promise); coursePage = 1; await render();
    vi.mocked(api.listOwnedCoursesForInsights).mockResolvedValue(page([{ id: other, title: 'Course 201', description: 'Course', publicationStatus: 'published' }], 2, 201, 100)); coursePage = 2; await render();
    await act(async () => pending.reject(new Error('OLD'))); expect(courses.error).toBeNull(); expect(courses.data?.content[0].title).toBe('Course 201');
});

it.each(['success', 'failure'] as const)('a suspended transition cannot retire the committed read on %s (CR-07)', async outcome => {
    const pending = deferred<string>(), never = new Promise<void>(() => {});
    const load = vi.fn((_options: InsightsRequestOptions) => pending.promise);
    let navigate!: (key: string) => void;
    let speculativeRenders = 0;
    function Read({ scope }: { scope: string }) {
        const read = useInsightRead(scope, load);
        if (scope === 'B') { speculativeRenders++; throw never; }
        return <output>{read.loading ? 'Loading A' : read.error ? 'Error A' : read.data}</output>;
    }
    function TransitionProbe() {
        const [scope, setScope] = useState('A'); navigate = setScope;
        return <Suspense fallback={<output>Fallback</output>}><Read scope={scope} /></Suspense>;
    }
    await act(async () => root.render(<StrictMode><AuthContext.Provider value={auth}><TransitionProbe /></AuthContext.Provider></StrictMode>));
    expect(host.textContent).toBe('Loading A'); expect(load).toHaveBeenCalledTimes(1);
    const options = load.mock.calls[0]?.[0];
    await act(async () => startTransition(() => navigate('B')));
    expect(speculativeRenders).toBeGreaterThan(0); expect(host.textContent).toBe('Loading A');
    expect.soft(options?.isCurrent?.()).toBe(true);
    await act(async () => outcome === 'success' ? pending.resolve('Committed A') : pending.reject(new Error('A failed')));
    expect(host.textContent).toBe(outcome === 'success' ? 'Committed A' : 'Error A');
    // Abandon B explicitly; it must not have dispatched a private read at all.
    await act(async () => navigate('A')); expect(load).toHaveBeenCalledTimes(1);
});

it('captures a generation rather than consulting the live AuthProvider getter for old work', async () => {
    let liveGeneration = 1;
    auth = { ...auth, get generation() { return liveGeneration; }, isCurrent: g => g === liveGeneration };
    await render();
    const options = vi.mocked(api.readCourseLearner).mock.calls.at(-1)![2]!;
    expect(options.isCurrent?.()).toBe(true);
    // AuthProvider advances this ref before consumers can commit a rerender.
    liveGeneration = 2;
    expect(options.isCurrent?.()).toBe(false);
});

it.each(['success', 'failure', 'settled'] as const)('a suspended retry cannot revive its retired owner on an unrelated commit (%s)', async outcome => {
    const old = deferred<string>(), next = deferred<string>(), never = new Promise<void>(() => {});
    const load = vi.fn((_options: InsightsRequestOptions) => old.promise).mockReturnValueOnce(old.promise).mockReturnValue(next.promise);
    if (outcome === 'settled') old.resolve('Previously loaded');
    let retry!: () => void, tick!: () => void, unblock!: () => void;
    let speculative = 0;
    function Read({ blocked }: { blocked: boolean }) {
        const read = useInsightRead('same-scope', load); retry = read.reload;
        if (blocked) { speculative++; throw never; }
        return <output>{read.loading ? 'Loading' : read.error ? 'Error' : read.data}</output>;
    }
    function App() {
        const [blocked, setBlocked] = useState(false), [count, setCount] = useState(0);
        tick = () => setCount(c => c + 1); unblock = () => setBlocked(false);
        return <><span>{count}</span><button onClick={() => startTransition(() => { retry(); setBlocked(true); })}>Retry</button><Suspense fallback="Fallback"><Read blocked={blocked} /></Suspense></>;
    }
    await act(async () => root.render(<StrictMode><AuthContext.Provider value={auth}><App /></AuthContext.Provider></StrictMode>));
    expect(load).toHaveBeenCalledTimes(1); const options = load.mock.calls[0][0];
    if (outcome === 'settled') expect(host.querySelector('output')?.textContent).toBe('Previously loaded');
    await act(async () => host.querySelector('button')!.click());
    expect(speculative).toBeGreaterThan(0); expect(options.isCurrent?.()).toBe(false);
    await act(async () => tick());
    expect.soft(options.isCurrent?.(), 'retry revocation survives a commit of the old view').toBe(false);
    await act(async () => outcome === 'failure' ? old.reject(new Error('OBSOLETE')) : old.resolve('OBSOLETE'));
    expect.soft(host.querySelector('output')?.textContent).toBe('Loading');
    await act(async () => unblock());
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => next.resolve('Fresh'));
    expect(host.querySelector('output')?.textContent).toBe('Fresh');
});
