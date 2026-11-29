import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { ApiError } from '../../../../shared/types/apiTypes';
import {
    listCourseLearners,
    listLearnerAttempts,
    listLearnerRecommendations,
    readCourseLearner,
    readLearnerMasteryMap,
    readOwnedAttemptResult,
    readOwnedCourseLessonsForInsights,
} from '../api/learnerInsightsApi';
import type {
    CourseLearnerResponse,
    LearnerAttemptResponse,
    LearnerMasteryMapResponse,
    OwnedAttemptResult,
    OwnedCourseLessonTitle,
    RecommendationEntryResponse,
} from '../types/learnerInsightsTypes';

export function useCourseLearnersInsights(courseId: string | undefined, pageSize = 20) {
    const auth = useAuth();
    const [learners, setLearners] = useState<CourseLearnerResponse[]>([]);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(0);
    const [totalElements, setTotalElements] = useState(0);
    const [loading, setLoading] = useState(false);
    const [errorStatus, setErrorStatus] = useState<number | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const alive = useRef(true);
    const work = useRef<AbortController | null>(null);

    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            work.current?.abort();
        };
    }, []);

    const loadLearners = useCallback(
        async (targetPage: number) => {
            if (!courseId || !auth.isAuthenticated) {
                setLearners([]);
                setLoading(false);
                return;
            }
            const controller = new AbortController();
            work.current?.abort();
            work.current = controller;
            const gen = auth.generation;

            setLoading(true);
            setErrorStatus(null);
            setErrorMessage(null);

            try {
                const res = await listCourseLearners(courseId, targetPage, pageSize, {
                    signal: controller.signal,
                    isCurrent: () => alive.current && auth.generation === gen,
                });
                if (!alive.current || work.current !== controller || controller.signal.aborted) return;
                setLearners(res.content);
                setPage(res.page);
                setTotalPages(res.totalPages);
                setTotalElements(res.totalElements);
            } catch (err: unknown) {
                if (
                    !alive.current ||
                    work.current !== controller ||
                    controller.signal.aborted ||
                    (err instanceof ApiError && err.kind === 'cancelled')
                ) {
                    return;
                }
                if (err instanceof ApiError) {
                    setErrorStatus(err.status ?? null);
                    setErrorMessage(err.message);
                } else {
                    setErrorMessage("Couldn't load learners. Try again.");
                }
            } finally {
                if (alive.current && work.current === controller) {
                    setLoading(false);
                }
            }
        },
        [courseId, pageSize, auth.isAuthenticated, auth.generation]
    );

    useEffect(() => {
        void loadLearners(0);
    }, [loadLearners]);

    return {
        learners,
        page,
        totalPages,
        totalElements,
        loading,
        errorStatus,
        errorMessage,
        loadPage: (p: number) => void loadLearners(p),
        refresh: () => void loadLearners(page),
    };
}

export function useLearnerDetailInsights(
    courseId: string | undefined,
    learnerId: string | undefined
) {
    const auth = useAuth();
    const [courseTitle, setCourseTitle] = useState('');
    const [lessons, setLessons] = useState<OwnedCourseLessonTitle[]>([]);
    const [learner, setLearner] = useState<CourseLearnerResponse | null>(null);
    const [masteryMap, setMasteryMap] = useState<LearnerMasteryMapResponse | null>(null);
    const [attempts, setAttempts] = useState<LearnerAttemptResponse[]>([]);
    const [recommendations, setRecommendations] = useState<RecommendationEntryResponse[]>([]);
    const [recPage, setRecPage] = useState(0);
    const [recTotalPages, setRecTotalPages] = useState(0);
    const [loading, setLoading] = useState(true);
    const [errorStatus, setErrorStatus] = useState<number | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const [selectedAttemptResult, setSelectedAttemptResult] = useState<OwnedAttemptResult | null>(null);
    const [resultLoading, setResultLoading] = useState(false);
    const [resultError, setResultError] = useState<string | null>(null);

    const alive = useRef(true);
    const work = useRef<AbortController | null>(null);

    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            work.current?.abort();
        };
    }, []);

    const loadDetail = useCallback(async () => {
        if (!courseId || !learnerId || !auth.isAuthenticated) {
            setLoading(false);
            return;
        }

        const controller = new AbortController();
        work.current?.abort();
        work.current = controller;
        const gen = auth.generation;
        const opts = { signal: controller.signal, isCurrent: () => alive.current && auth.generation === gen };

        setLoading(true);
        setErrorStatus(null);
        setErrorMessage(null);

        try {
            const [courseRes, learnerRes, mapRes, attemptsRes, recRes] = await Promise.all([
                readOwnedCourseLessonsForInsights(courseId, opts),
                readCourseLearner(courseId, learnerId, opts),
                readLearnerMasteryMap(courseId, learnerId, opts),
                listLearnerAttempts(courseId, learnerId, 0, 50, opts),
                listLearnerRecommendations(courseId, learnerId, 0, 20, opts),
            ]);

            if (!alive.current || work.current !== controller || controller.signal.aborted) return;
            setCourseTitle(courseRes.courseTitle);
            setLessons(courseRes.lessons);
            setLearner(learnerRes);
            setMasteryMap(mapRes);
            setAttempts(attemptsRes.content);
            setRecommendations(recRes.content);
            setRecPage(recRes.page);
            setRecTotalPages(recRes.totalPages);
        } catch (err: unknown) {
            if (
                !alive.current ||
                work.current !== controller ||
                controller.signal.aborted ||
                (err instanceof ApiError && err.kind === 'cancelled')
            ) {
                return;
            }
            if (err instanceof ApiError) {
                setErrorStatus(err.status ?? null);
                setErrorMessage(err.message);
            } else {
                setErrorMessage("Couldn't load learner insights. Try again.");
            }
        } finally {
            if (alive.current && work.current === controller) {
                setLoading(false);
            }
        }
    }, [courseId, learnerId, auth.isAuthenticated, auth.generation]);

    useEffect(() => {
        void loadDetail();
    }, [loadDetail]);

    const loadRecommendationsPage = useCallback(
        async (targetPage: number) => {
            if (!courseId || !learnerId) return;
            const gen = auth.generation;
            try {
                const res = await listLearnerRecommendations(courseId, learnerId, targetPage, 20, {
                    isCurrent: () => alive.current && auth.generation === gen,
                });
                if (alive.current && auth.generation === gen) {
                    setRecommendations(res.content);
                    setRecPage(res.page);
                    setRecTotalPages(res.totalPages);
                }
            } catch {
                // Keep current page on error
            }
        },
        [courseId, learnerId, auth.generation]
    );

    const openAttemptResult = useCallback(
        async (quizId: string, attemptId: string) => {
            if (!courseId) return;
            const gen = auth.generation;
            setResultLoading(true);
            setResultError(null);
            setSelectedAttemptResult(null);
            try {
                const res = await readOwnedAttemptResult(courseId, quizId, attemptId, {
                    isCurrent: () => alive.current && auth.generation === gen,
                });
                if (alive.current && auth.generation === gen) {
                    setSelectedAttemptResult(res);
                }
            } catch (err: unknown) {
                if (alive.current && auth.generation === gen) {
                    setResultError(err instanceof Error ? err.message : "Couldn't load attempt result.");
                }
            } finally {
                if (alive.current && auth.generation === gen) {
                    setResultLoading(false);
                }
            }
        },
        [courseId, auth.generation]
    );

    const closeAttemptResult = useCallback(() => {
        setSelectedAttemptResult(null);
        setResultError(null);
    }, []);

    return {
        courseTitle,
        lessons,
        learner,
        masteryMap,
        attempts,
        recommendations,
        recPage,
        recTotalPages,
        loading,
        errorStatus,
        errorMessage,
        selectedAttemptResult,
        resultLoading,
        resultError,
        refresh: () => void loadDetail(),
        loadRecommendationsPage: (p: number) => void loadRecommendationsPage(p),
        openAttemptResult,
        closeAttemptResult,
    };
}