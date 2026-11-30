import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { ApiError } from '../../../../shared/types/apiTypes';
import { listCourseMetrics, readCourseMetrics } from '../api/reportingApi';
import type { B7CourseMetrics, B7CourseMetricsDetail } from '../types/reportingTypes';

export function useReportingMetrics(pageSize = 20) {
    const auth = useAuth();
    const [courses, setCourses] = useState<B7CourseMetrics[]>([]);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(0);
    const [totalElements, setTotalElements] = useState(0);
    const [loading, setLoading] = useState(true);
    const [errorStatus, setErrorStatus] = useState<number | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const [selectedDetail, setSelectedDetail] = useState<B7CourseMetricsDetail | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState<string | null>(null);

    const alive = useRef(true);
    const work = useRef<AbortController | null>(null);

    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            work.current?.abort();
        };
    }, []);

    const loadMetrics = useCallback(
        async (targetPage: number) => {
            if (!auth.isAuthenticated || auth.user?.role !== 'Administrator') {
                setCourses([]);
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
                const res = await listCourseMetrics(targetPage, pageSize, {
                    signal: controller.signal,
                    isCurrent: () => alive.current && auth.generation === gen,
                });
                if (!alive.current || work.current !== controller || controller.signal.aborted) return;
                setCourses(res.content);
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
                    setErrorMessage("Couldn't load course metrics.");
                }
            } finally {
                if (alive.current && work.current === controller) {
                    setLoading(false);
                }
            }
        },
        [auth.isAuthenticated, auth.user?.role, auth.generation, pageSize]
    );

    useEffect(() => {
        void loadMetrics(0);
    }, [loadMetrics]);

    const loadDetail = useCallback(
        async (courseId: string) => {
            const gen = auth.generation;
            setDetailLoading(true);
            setDetailError(null);
            try {
                const res = await readCourseMetrics(courseId, {
                    isCurrent: () => alive.current && auth.generation === gen,
                });
                if (alive.current && auth.generation === gen) {
                    setSelectedDetail(res);
                }
            } catch (err: unknown) {
                if (alive.current && auth.generation === gen) {
                    setDetailError(err instanceof Error ? err.message : "Couldn't load course mastery distribution.");
                }
            } finally {
                if (alive.current) setDetailLoading(false);
            }
        },
        [auth.generation]
    );

    return {
        courses,
        page,
        totalPages,
        totalElements,
        loading,
        errorStatus,
        errorMessage,
        selectedDetail,
        detailLoading,
        detailError,
        loadPage: (p: number) => void loadMetrics(p),
        refresh: () => void loadMetrics(page),
        selectCourseDetail: (id: string) => void loadDetail(id),
        clearDetail: () => setSelectedDetail(null),
    };
}