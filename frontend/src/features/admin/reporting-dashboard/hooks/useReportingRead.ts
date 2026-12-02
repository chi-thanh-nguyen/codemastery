import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { ApiError } from '../../../../shared/types/apiTypes';
import type { ReportingRequestOptions } from '../api/reportingApi';

/** React owns identity epochs so interrupted renders cannot mutate a committed lifetime. */
function useLifetime(identity: string) {
    const [previous, setPrevious] = useState({ identity, epoch: 0 });
    const lifetime = previous.identity === identity ? previous : { identity, epoch: previous.epoch + 1 };
    if (lifetime !== previous) setPrevious(lifetime);
    return `${identity}|${lifetime.epoch}`;
}

/** One reporting screen's admission, including role-only changes within a generation. */
export function useReportingAccess() {
    const auth = useAuth();
    const owner = useLifetime(JSON.stringify([auth.generation, auth.user?.id, auth.user?.role, auth.isAuthenticated]));
    const [deniedOwner, setDeniedOwner] = useState<string | null>(null);
    const committed = useRef({ auth, owner, mounted: false, refused: null as string | null });
    useLayoutEffect(() => {
        committed.current = { ...committed.current, auth, owner, mounted: true };
    });
    useLayoutEffect(() => () => { committed.current.mounted = false; }, []);
    const generation = auth.generation;
    const isCurrent = useCallback(() => {
        const live = committed.current;
        return live.mounted && live.owner === owner && live.refused !== owner
            && live.auth.isAuthenticated && live.auth.user?.role === 'Administrator' && live.auth.isCurrent(generation);
    }, [owner, generation]);
    const refuse = useCallback(() => {
        if (!isCurrent()) return;
        committed.current.refused = owner;
        setDeniedOwner(owner);
    }, [owner, isCurrent]);
    const denied = deniedOwner === owner;
    return { owner, denied, admitted: auth.isAuthenticated && auth.user?.role === 'Administrator' && !denied, isCurrent, refuse };
}
export type ReportingAccess = ReturnType<typeof useReportingAccess>;

/** Render masks by React-owned identity; only committed metadata controls asynchronous publication. */
export function useReportingRead<T>(access: ReportingAccess, resource: string, read: (options: ReportingRequestOptions) => Promise<T>, enabled = true) {
    const key = useLifetime(JSON.stringify([access.owner, resource, enabled, access.admitted]));
    const latest = useRef({ access, key, read, enabled });
    useLayoutEffect(() => { latest.current = { access, key, read, enabled }; });
    const [state, setState] = useState<{ key: string; data?: T; error?: ApiError } | null>(null);
    const work = useRef<AbortController | null>(null), mounted = useRef(false);
    useLayoutEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; work.current?.abort(); };
    }, []);
    useLayoutEffect(() => () => { work.current?.abort(); }, [key]);
    useEffect(() => {
        if (!access.admitted || !enabled) return;
        const controller = new AbortController(); work.current = controller;
        const isCurrent = () => mounted.current && latest.current.key === key && latest.current.enabled
            && latest.current.access.isCurrent() && work.current === controller && !controller.signal.aborted;
        void (async () => {
            try {
                const data = await latest.current.read({ signal: controller.signal, isCurrent, onForbidden: access.refuse });
                if (isCurrent()) setState({ key, data });
            } catch (error) {
                if (!isCurrent()) return;
                const problem = error instanceof ApiError ? error : new ApiError('network', 'Check your connection and try again.');
                if (problem.kind === 'cancelled') return;
                if (problem.status === 403) access.refuse();
                setState({ key, error: problem });
            }
        })();
        return () => controller.abort();
    }, [key, enabled, access.admitted]);
    // Never consult mutable request/auth refs during render. Owner/key changes mask before cleanup.
    const visible = enabled && access.admitted && state?.key === key ? state : null;
    return { data: visible?.data, error: visible?.error, loading: enabled && access.admitted && !visible };
}
