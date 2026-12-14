import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { ApiError, protocolError } from '../../../../shared/types/apiTypes';
import {
    listCourseLearners, listLearnerAttempts, listLearnerRecommendations, listOwnedCoursesForInsights,
    readCourseLearner, readLearnerMasteryMap, readOwnedAttemptResult,
} from '../api/learnerInsightsApi';
import type { InsightsRequestOptions } from '../api/learnerInsightsApi';
import type { LearnerAttemptResponse } from '../types/learnerInsightsTypes';
import { useEntryState } from '../../../../shared/hooks/useNavigationHistory';

/** CT16 owner-read pattern, with render-time identity masking and an operation token.
 * Each effect owns success, error and loading together; cleanup invalidates even a mock ignoring abort.
 * Current identity is checked before the HTTP client can act on an obsolete error (including 401).
 */
export function useInsightRead<T>(key: string | null, load: (options: InsightsRequestOptions) => Promise<T>) {
    const auth = useAuth();
    const generation = auth.generation;
    const identity = auth.isAuthenticated && auth.user?.role === 'Instructor' && key !== null ? `${generation}|${key}` : null;
    const [revision, setRevision] = useState(0);
    const owner = useMemo(() => ({ identity, revision, retired: false }), [identity, revision]);
    const latest = useRef<{ owner: typeof owner; load: typeof load } | null>(null);
    // Only a committed render may change request ownership or the loader. A suspended
    // transition still masks its own data without retiring the view left on screen.
    useLayoutEffect(() => { latest.current = owner.retired ? null : { owner, load }; });
    useLayoutEffect(() => () => {
        if (latest.current?.owner === owner) latest.current = null;
    }, [owner]);
    const [state, setState] = useState<{ owner: typeof owner; data?: T; error?: unknown } | null>(null);
    useEffect(() => {
        if (identity === null) return;
        const controller = new AbortController();
        let live = true;
        const current = () => live && !controller.signal.aborted && latest.current?.owner === owner && auth.isCurrent(generation);
        // Invoke in a promise so input-validation throws follow the same owned failure path.
        void Promise.resolve().then(() => {
            if (!current()) return;
            return latest.current!.load({ signal: controller.signal, isCurrent: current });
        }).then(data => {
            if (current() && data !== undefined) setState({ owner, data });
        }, error => {
            if (current() && !(error instanceof ApiError && error.kind === 'cancelled')) setState({ owner, error });
        });
        return () => { live = false; controller.abort(); };
    }, [identity, owner, generation, auth.isCurrent]);
    const matches = identity !== null && !owner.retired && state?.owner === owner;
    const reload = useCallback(() => {
        // A suspended retry may leave this view committed. Its later layout effects
        // must never republish the operation that the retry already revoked.
        if (latest.current) latest.current.owner.retired = true;
        latest.current = null;
        setRevision(r => r + 1);
    }, []);
    return { data: matches ? state.data ?? null : null, error: matches ? state.error ?? null : null,
        loading: identity !== null && !matches, reload };
}

/** Selector paging stays server-owned; all pages are reachable without an unbounded eager scan. */
export function useInsightCourses(page: number) {
    return useInsightRead(`insight-courses|${page}`, options => listOwnedCoursesForInsights(page, 100, options));
}
const status = (error: unknown) => error instanceof ApiError ? error.status ?? null : null;
const message = (error: unknown) => error ? error instanceof ApiError ? error.message : "We couldn't load this data. Try again." : null;

export function useCourseLearnersInsights(courseId: string | undefined, pageSize = 20) {
    const auth = useAuth();
    const scope = `${auth.generation}|${auth.isAuthenticated}|${auth.user?.role}|${courseId}`;
    // Kept with the history entry; the page applies only within the same session, role and course.
    const [selection, select] = useEntryState('courseLearners.selection', { scope, page: 0 });
    const page = selection.scope === scope ? selection.page : 0;
    const read = useInsightRead(courseId ? `insight-learners|${courseId}|${page}|${pageSize}` : null,
        options => listCourseLearners(courseId!, page, pageSize, options));
    return { learners: read.data?.content ?? [], page, totalPages: read.data?.totalPages ?? 0, totalElements: read.data?.totalElements ?? 0,
        loading: read.loading, errorStatus: status(read.error), errorMessage: message(read.error),
        loadPage: (page: number) => select({ scope, page }), refresh: read.reload };
}

export function useLearnerDetailInsights(courseId: string, learnerId: string) {
    const auth = useAuth();
    const [revision, setRevision] = useState(0);
    const scope = `${auth.generation}|${auth.isAuthenticated}|${auth.user?.role}|${courseId}|${learnerId}|${revision}`;
    const [recSelection, selectRec] = useState({ scope, page: 0 });
    const [attemptSelection, selectAttempt] = useState({ scope, page: 0 });
    const resultRequest = useRef(0);
    const [selected, selectResult] = useState<{ scope: string; request: number; attempt: LearnerAttemptResponse } | null>(null);
    const recPage = recSelection.scope === scope ? recSelection.page : 0;
    const attemptPage = attemptSelection.scope === scope ? attemptSelection.page : 0;
    const selectedAttempt = selected?.scope === scope ? selected.attempt : null;
    const detail = useInsightRead(`insight-detail|${scope}`, async options => {
        const [learner, masteryMap] = await Promise.all([
            readCourseLearner(courseId, learnerId, options), readLearnerMasteryMap(courseId, learnerId, options),
        ]);
        return { learner, masteryMap };
    });
    const rec = useInsightRead(`insight-history|${scope}|${recPage}`, options => listLearnerRecommendations(courseId, learnerId, recPage, 20, options));
    const attempts = useInsightRead(`insight-attempts|${scope}|${attemptPage}`, options => listLearnerAttempts(courseId, learnerId, attemptPage, 20, options));
    const result = useInsightRead(selectedAttempt ? `insight-result|${scope}|${selectedAttempt.attemptId}|${selected!.request}` : null, async options => {
        const a = selectedAttempt!;
        const request = selected!.request;
        const body = await readOwnedAttemptResult(courseId, a.quizId, a.attemptId, { ...options,
            isCurrent: () => resultRequest.current === request && !!options.isCurrent?.() });
        // The owner result has no learner field. Only a row received for this learner may open it.
        // Bind every immutable summary field that both operations actually represent.
        if (body.attemptNumber !== a.attemptNumber || body.submittedAt !== a.submittedAt || body.scorePercentage !== a.scorePercentage) throw protocolError();
        return body;
    });
    const denial = [detail.error, rec.error, attempts.error, result.error].find(e => status(e) === 403 || status(e) === 404);
    return {
        learner: detail.data?.learner ?? null, masteryMap: detail.data?.masteryMap ?? null,
        loading: detail.loading, errorStatus: status(denial ?? detail.error), errorMessage: message(detail.error),
        attempts: attempts.data?.content ?? [], attemptPage, attemptTotalPages: attempts.data?.totalPages ?? 0, attemptTotalElements: attempts.data?.totalElements ?? 0,
        attemptsLoading: attempts.loading, attemptsError: message(attempts.error), retryAttempts: attempts.reload,
        recommendations: rec.data?.content ?? [], recPage, recTotalPages: rec.data?.totalPages ?? 0, recTotalElements: rec.data?.totalElements ?? 0,
        recLoading: rec.loading, recError: message(rec.error), retryRecommendations: rec.reload,
        selectedAttempt, selectedAttemptResult: result.data, resultLoading: result.loading, resultError: message(result.error), retryResult: result.reload,
        refresh: () => { selectResult(null); setRevision(r => r + 1); },
        loadRecommendationsPage: (page: number) => selectRec({ scope, page }),
        loadAttemptsPage: (page: number) => { selectResult(null); selectAttempt({ scope, page }); },
        openAttemptResult: (quizId: string, attemptId: string) => {
            const attempt = attempts.data?.content.find(a => a.attemptId === attemptId && a.quizId === quizId);
            if (attempt) selectResult({ scope, request: ++resultRequest.current, attempt });
        },
        closeAttemptResult: () => { resultRequest.current++; selectResult(null); },
    };
}
