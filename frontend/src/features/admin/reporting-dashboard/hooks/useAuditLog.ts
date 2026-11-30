import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { ApiError } from '../../../../shared/types/apiTypes';
import { listAuditLogs } from '../api/reportingApi';
import type { AuditLogSearchParams, B7AuditLogEntry } from '../types/reportingTypes';

export function useAuditLog(pageSize = 20) {
    const auth = useAuth();
    const [entries, setEntries] = useState<B7AuditLogEntry[]>([]);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(0);
    const [totalElements, setTotalElements] = useState(0);
    const [loading, setLoading] = useState(true);
    const [errorStatus, setErrorStatus] = useState<number | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const alive = useRef(true);
    const work = useRef<AbortController | null>(null);
    const currentParams = useRef<AuditLogSearchParams>({});

    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            work.current?.abort();
        };
    }, []);

    const loadLogs = useCallback(
        async (params: AuditLogSearchParams = {}) => {
            if (!auth.isAuthenticated || auth.user?.role !== 'Administrator') {
                setEntries([]);
                setLoading(false);
                return;
            }

            currentParams.current = params;
            const targetPage = params.page ?? 0;
            const controller = new AbortController();
            work.current?.abort();
            work.current = controller;
            const gen = auth.generation;

            setLoading(true);
            setErrorStatus(null);
            setErrorMessage(null);

            try {
                const res = await listAuditLogs(
                    { ...params, page: targetPage, size: pageSize },
                    { signal: controller.signal, isCurrent: () => alive.current && auth.generation === gen }
                );
                if (!alive.current || work.current !== controller || controller.signal.aborted) return;

                setEntries(res.content);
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
                    setErrorMessage("Couldn't load audit log.");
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
        void loadLogs({ page: 0 });
    }, [loadLogs]);

    return {
        entries,
        page,
        totalPages,
        totalElements,
        loading,
        errorStatus,
        errorMessage,
        search: (params: AuditLogSearchParams) => void loadLogs(params),
        refresh: () => void loadLogs({ ...currentParams.current, page }),
    };
}