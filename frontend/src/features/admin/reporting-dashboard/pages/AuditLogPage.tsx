import { useState } from 'react';
import { Box, MenuItem, TextField } from '@mui/material';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader } from '../../../../shared/components/PageHeader';
import { TableToolbar } from '../../../../shared/components/DataTable';
import { AuditLogTable } from '../components/AuditLogTable';
import { useEffect } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { useAuditLog } from '../hooks/useAuditLog';
import { ErrorView, LoadingView, SystemStateView } from '../../../../shared/components/StatusViews';
import type { AuditEntry, B7AuditLogEntry } from '../types/reportingTypes';

const PAGE = 8;
/** S24 Audit log: filter by actor, action and date range; read-only (US-17). Action codes are shown as stored. */
export function AuditLogPage({ entries }: { entries: AuditEntry[] }) {
    const [actor, setActor] = useState('all'), [action, setAction] = useState('all'), [from, setFrom] = useState(''), [to, setTo] = useState(''), [page, setPage] = useState(0);
    const actors = [...new Set(entries.map((entry) => entry.actor))], actions = [...new Set(entries.map((entry) => entry.action))];
    const filtered = entries.filter((entry) => (actor === 'all' || entry.actor === actor) && (action === 'all' || entry.action === action)
        && (!from || entry.atSort.slice(0, 10) >= from) && (!to || entry.atSort.slice(0, 10) <= to)).sort((a, b) => b.atSort.localeCompare(a.atSort));
    const reset = (fn: () => void) => { fn(); setPage(0); };
    return <Page>
        <PageHeader title="Audit log" subtitle="Who did what, to which record, and when." />
        <TableToolbar count={`${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'}`}>
            <TextField select label="Actor" value={actor} onChange={(event) => reset(() => setActor(event.target.value))} sx={{ minWidth: 180 }}><MenuItem value="all">All actors</MenuItem>{actors.map((item) => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>
            <TextField select label="Action" value={action} onChange={(event) => reset(() => setAction(event.target.value))} sx={{ minWidth: 200 }}><MenuItem value="all">All actions</MenuItem>{actions.map((item) => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>
            <TextField label="From" type="date" value={from} onChange={(event) => reset(() => setFrom(event.target.value))} sx={{ width: 180 }} />
            <TextField label="To" type="date" value={to} onChange={(event) => reset(() => setTo(event.target.value))} sx={{ width: 180 }} />
        </TableToolbar>
        <Box><AuditLogTable rows={filtered.slice(page * PAGE, page * PAGE + PAGE)} page={page} pageSize={PAGE} total={filtered.length} onPage={setPage} /></Box>
    </Page>;
}

/** Live S24 Audit Log Page: connects CT31 audit log search and filters. */
export function LiveAuditLogPage() {
    const auth = useAuth();
    const {
        entries,
        page,
        totalPages,
        totalElements,
        loading,
        errorStatus,
        errorMessage,
        search,
        refresh,
    } = useAuditLog(PAGE);

    const [actor, setActor] = useState('all');
    const [action, setAction] = useState('all');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');

    useEffect(() => {
        search({
            actorId: actor === 'all' ? undefined : actor,
            action: action === 'all' ? undefined : (action as any),
            occurredFrom: from ? new Date(from).toISOString() : undefined,
            occurredTo: to ? new Date(to).toISOString() : undefined,
            page: 0,
        });
    }, [actor, action, from, to, search]);

    if (errorStatus === 403) {
        return (
            <Page>
                <SystemStateView
                    icon="lock"
                    title="Access denied"
                    message="Administrator privileges are required to view the audit log."
                />
            </Page>
        );
    }

    if (errorMessage) {
        return (
            <Page>
                <ErrorView title="Couldn't load audit log" message={errorMessage} onRetry={refresh} />
            </Page>
        );
    }

    const auditRows: AuditEntry[] = entries.map((e: B7AuditLogEntry) => ({
        id: e.id,
        atLabel: new Date(e.occurredAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
        atSort: e.occurredAt,
        actor: e.actorDisplayName ?? e.actorId,
        action: e.action,
        target: `${e.targetType} (${e.targetReference})`,
    }));

    return (
        <Page>
            <PageHeader title="Audit log" subtitle="Who did what, to which record, and when." />
            <TableToolbar count={loading ? undefined : `${totalElements} ${totalElements === 1 ? 'entry' : 'entries'}`}>
                <TextField
                    select
                    label="Action"
                    value={action}
                    onChange={(e) => setAction(e.target.value)}
                    sx={{ minWidth: 200 }}
                >
                    <MenuItem value="all">All actions</MenuItem>
                    <MenuItem value="user_role_set_learner">user_role_set_learner</MenuItem>
                    <MenuItem value="user_role_set_instructor">user_role_set_instructor</MenuItem>
                    <MenuItem value="user_role_set_admin">user_role_set_admin</MenuItem>
                    <MenuItem value="user_locked">user_locked</MenuItem>
                    <MenuItem value="user_unlocked">user_unlocked</MenuItem>
                    <MenuItem value="course_hidden">course_hidden</MenuItem>
                    <MenuItem value="report_post_hidden">report_post_hidden</MenuItem>
                    <MenuItem value="report_lesson_hidden">report_lesson_hidden</MenuItem>
                    <MenuItem value="report_dismissed">report_dismissed</MenuItem>
                </TextField>
                <TextField
                    label="From"
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    sx={{ width: 160 }}
                    slotProps={{ inputLabel: { shrink: true } }}
                />
                <TextField
                    label="To"
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    sx={{ width: 160 }}
                    slotProps={{ inputLabel: { shrink: true } }}
                />
            </TableToolbar>

            {loading ? (
                <LoadingView message="Loading audit log entries…" />
            ) : (
                <AuditLogTable
                    rows={auditRows}
                    page={page}
                    pageSize={PAGE}
                    total={totalElements}
                    onPage={(p) =>
                        search({
                            action: action === 'all' ? undefined : (action as any),
                            occurredFrom: from ? new Date(from).toISOString() : undefined,
                            occurredTo: to ? new Date(to).toISOString() : undefined,
                            page: p,
                        })
                    }
                />
            )}
        </Page>
    );
}