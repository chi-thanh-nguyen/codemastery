import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { ApiError } from '../../../../shared/types/apiTypes';
import type { ReportingRequestOptions } from '../api/reportingApi';

/** One reporting screen's admission, including role-only changes within a generation. */
export function useReportingAccess() {
    const auth = useAuth(), latest = useRef(auth);
    latest.current = auth;
    const identity = JSON.stringify([auth.generation, auth.user?.id, auth.user?.role, auth.isAuthenticated]);
    const lifetime = useRef({ identity, epoch: 0 });
    if (lifetime.current.identity !== identity) lifetime.current = { identity, epoch: lifetime.current.epoch + 1 };
    const owner = `${identity}|${lifetime.current.epoch}`;
    const activeOwner = useRef(owner); activeOwner.current = owner;
    const [deniedOwner, setDeniedOwner] = useState<string | null>(null);
    const refused = useRef<string | null>(null);
    const denied = deniedOwner === owner;
    const generation = auth.generation;
    const isCurrent = useCallback(() => activeOwner.current === owner && refused.current !== owner
        && latest.current.isAuthenticated && latest.current.user?.role === 'Administrator' && latest.current.isCurrent(generation), [owner, generation]);
    const refuse = useCallback(() => {
        if (!isCurrent()) return;
        refused.current = owner; setDeniedOwner(owner);
    }, [owner, isCurrent]);
    return { owner, denied, admitted: auth.isAuthenticated && auth.user?.role === 'Administrator' && !denied, isCurrent, refuse };
}
export type ReportingAccess = ReturnType<typeof useReportingAccess>;

/** Independent request ownership for each list, detail or Actor search; render-time masking precedes cleanup. */
export function useReportingRead<T>(access: ReportingAccess, resource: string, read: (options: ReportingRequestOptions) => Promise<T>, enabled = true) {
    const identity = JSON.stringify([access.owner, resource, enabled, access.admitted]);
    const version = useRef({ identity, epoch: 0 });
    if (version.current.identity !== identity) version.current = { identity, epoch: version.current.epoch + 1 };
    const key = `${identity}|${version.current.epoch}`;
    const latest = useRef({ access, key, read, enabled }); latest.current = { access, key, read, enabled };
    const [state, setState] = useState<{ key: string; data?: T; error?: ApiError } | null>(null);
    const work = useRef<AbortController | null>(null), mounted = useRef(false);
    useLayoutEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; work.current?.abort(); };
    }, []);
    useLayoutEffect(() => () => { work.current?.abort(); }, [key, enabled, access.admitted]);
    useEffect(() => {
        if (!access.admitted || !enabled) return;
        const controller = new AbortController(); work.current = controller;
        const isCurrent = () => mounted.current && latest.current.key === key && latest.current.enabled
            && latest.current.access.isCurrent() && work.current === controller && !controller.signal.aborted;
        void (async () => {
            try {
                const data = await latest.current.read({ signal: controller.signal, isCurrent });
                if (isCurrent()) setState({ key, data });
            } catch (error) {
                if (!isCurrent()) return;
                const problem = error instanceof ApiError ? error : new ApiError('network', 'Check your connection and try again.');
                if (problem.kind === 'cancelled') return;
                if (problem.status === 403) latest.current.access.refuse();
                setState({ key, error: problem });
            }
        })();
        return () => controller.abort();
    }, [key, enabled, access.admitted]);
    const visible = enabled && access.admitted && access.isCurrent() && state?.key === key ? state : null;
    return { data: visible?.data, error: visible?.error, loading: enabled && access.admitted && !visible };
}
