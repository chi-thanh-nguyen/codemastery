import { useEffect, useState } from 'react';
import { listAuditLogs } from '../api/reportingApi';
import { searchAdminUsers } from '../../user-management/api/adminUserApi';
import type { AuditLogSearchParams } from '../types/reportingTypes';
import { useReportingAccess, useReportingRead } from './useReportingRead';

type Filters = Omit<AuditLogSearchParams, 'page' | 'size'>;
export function useAuditLog(pageSize = 20) {
    const access = useReportingAccess();
    const first = { owner: access.owner, filters: {} as Filters, page: 0, revision: 0 };
    const [selection, setSelection] = useState(first);
    const criteria = selection.owner === access.owner ? selection : first;
    const logs = useReportingRead(access, JSON.stringify([criteria, pageSize]), options => listAuditLogs({ ...criteria.filters, page: criteria.page, size: pageSize }, options));
    const [actorSearch, setActorSearch] = useState<{ owner: string; query: string; page: number; revision: number } | null>(null);
    const actorCriteria = actorSearch?.owner === access.owner ? actorSearch : null;
    const actors = useReportingRead(access, `actors|${JSON.stringify(actorCriteria)}`, options => searchAdminUsers({ query: actorCriteria?.query, page: actorCriteria?.page }, options), !!actorCriteria);
    const change = (patch: Partial<typeof criteria>) => { if (access.isCurrent()) setSelection({ ...criteria, ...patch }); };
    useEffect(() => {
        if (logs.data && criteria.page > 0 && criteria.page >= logs.data.totalPages) change({ page: Math.max(0, logs.data.totalPages - 1) });
    }, [logs.data]);
    useEffect(() => {
        if (actorCriteria && actors.data && actorCriteria.page > 0 && actorCriteria.page >= actors.data.totalPages)
            setActorSearch({ ...actorCriteria, page: Math.max(0, actors.data.totalPages - 1) });
    }, [actors.data]);
    return { ...logs, owner: access.owner, admitted: access.admitted, denied: access.denied, criteria, actors, actorCriteria,
        search: (filters: Filters) => change({ filters, page: 0, revision: criteria.revision + 1 }),
        loadPage: (page: number) => change({ page }), refresh: () => change({ revision: criteria.revision + 1 }),
        searchActors: (query: string, page = 0) => { if (access.isCurrent()) setActorSearch({ owner: access.owner, query, page, revision: (actorCriteria?.revision ?? 0) + 1 }); },
    };
}
