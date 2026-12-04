import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Alert, Box, Button, MenuItem, TextField, Typography } from '@mui/material';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader } from '../../../../shared/components/PageHeader';
import { TableToolbar } from '../../../../shared/components/DataTable';
import { AuditLogTable, ReportingPagination } from '../components/AuditLogTable';
import { isUuid } from '../../../../shared/api/decodePage';
import { isApiTimestamp } from '../../../../shared/types/apiTypes';
import { auditActions, auditTargets } from '../api/reportingApi';
import type { AdminUser } from '../../user-management/types/userManagementTypes';
import { useAuditLog } from '../hooks/useAuditLog';
import { ErrorView, LoadingView, SystemStateView } from '../../../../shared/components/StatusViews';
import type { AuditEntry, AuditActionCode, AuditTargetType } from '../types/reportingTypes';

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


export interface AuditFilterDraft { action: string; targetType: string; targetReference: string; actorId: string; from: string; to: string }
const emptyDraft: AuditFilterDraft = { action: '', targetType: '', targetReference: '', actorId: '', from: '', to: '' };
/** FE23 UTC calendar days: the visible final day is inclusive; CT31's wire bound is exclusive. */
export function auditDateBounds(from: string, to: string) {
    const day = (value: string) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !isApiTimestamp(`${value}T00:00:00Z`)) throw new Error('Enter valid calendar dates.');
        return new Date(`${value}T00:00:00Z`);
    };
    const start = from ? day(from) : null, end = to ? day(to) : null;
    if (start && end && start > end) throw new Error('From must be on or before To.');
    if (end) end.setUTCDate(end.getUTCDate() + 1);
    if (end && !/^\d{4}-/.test(end.toISOString())) throw new Error('Choose an earlier To date.');
    return { occurredFrom: start?.toISOString(), occurredTo: end?.toISOString() };
}
export function LiveAuditLogPage() {
    const audit = useAuditLog(20);
    return <LiveAuditScreen key={`${audit.owner}|${audit.denied}`} audit={audit} />;
}
function LiveAuditScreen({ audit }: { audit: ReturnType<typeof useAuditLog> }) {
    const [draft, setDraft] = useState(emptyDraft), [validation, setValidation] = useState('');
    const [validationRevision, setValidationRevision] = useState(0);
    const [actorQuery, setActorQuery] = useState('');
    const auditRegion = useRef<HTMLDivElement>(null), actorRegion = useRef<HTMLDivElement>(null);
    const filterError = useRef<HTMLDivElement>(null), filterErrorId = useId();
    useLayoutEffect(() => { if (validation) filterError.current?.focus(); }, [validation, validationRevision]);
    const [pickedActor, setPickedActor] = useState<AdminUser | null>(null);
    const update = (key: keyof AuditFilterDraft, value: string) => setDraft(current => ({ ...current, [key]: value }));
    if (audit.denied || !audit.admitted) return <Page><SystemStateView icon="lock" title="You don't have access to this page" message="Administrator privileges are required. Reload CodeMastery or sign in again to update your menus." /></Page>;
    const actors = audit.actors.data, data = audit.data;
    const rows: AuditEntry[] = data?.content.map(row => ({ id: row.id, atLabel: row.occurredAt, atSort: row.occurredAt, actor: row.actorDisplayName ?? 'Unknown user', actorId: row.actorId,
        action: row.action, target: row.targetReference, targetType: auditTargets[row.targetType], targetReference: row.targetReference })) ?? [];
    const submit = () => {
        try {
            if (draft.targetReference && !isUuid(draft.targetReference)) throw new Error('Enter a valid Target UUID.');
            const dates = auditDateBounds(draft.from, draft.to);
            setValidation(''); audit.search({ action: draft.action ? draft.action as AuditActionCode : undefined,
                targetType: draft.targetType ? draft.targetType as AuditTargetType : undefined, targetReference: draft.targetReference || undefined, actorId: draft.actorId || undefined, ...dates });
        } catch (error) {
            setValidation(error instanceof Error ? error.message : 'Check your filters.');
            setValidationRevision(current => current + 1);
        }
    };
    return <Page>
        <PageHeader title="Audit log" subtitle="Who did what, to which record, and when. Times and calendar dates use UTC."
            actions={<Button variant="outlined" onClick={audit.refresh}>Refresh</Button>} />
        <Box component="form" aria-label="Audit filters" onSubmit={event => { event.preventDefault(); submit(); }}>
            <TableToolbar count={data ? `${data.totalElements} ${data.totalElements === 1 ? 'entry' : 'entries'}` : undefined}>
                <TextField select label="Action" slotProps={{ select: { displayEmpty: true } }} value={draft.action} onChange={event => update('action', event.target.value)} sx={{ minWidth: 220 }}><MenuItem value="">All actions</MenuItem>{Object.entries(auditActions).map(([code, label]) => <MenuItem key={code} value={code}>{label}</MenuItem>)}</TextField>
                <TextField select label="Target type" slotProps={{ select: { displayEmpty: true } }} value={draft.targetType} onChange={event => update('targetType', event.target.value)} sx={{ minWidth: 180 }}><MenuItem value="">All target types</MenuItem>{Object.entries(auditTargets).map(([code, label]) => <MenuItem key={code} value={code}>{label}</MenuItem>)}</TextField>
                <TextField label="Target UUID" error={!!validation && !isUuid(draft.targetReference) && !!draft.targetReference} slotProps={{ htmlInput: { 'aria-describedby': validation ? filterErrorId : undefined } }} value={draft.targetReference} onChange={event => update('targetReference', event.target.value)} sx={{ flex: '1 1 280px', minWidth: 0 }} />
                <TextField label="From (UTC)" type="date" slotProps={{ inputLabel: { shrink: true }, htmlInput: { 'aria-describedby': validation ? filterErrorId : undefined } }} value={draft.from} onChange={event => update('from', event.target.value)} />
                <TextField label="To (UTC, inclusive)" type="date" slotProps={{ inputLabel: { shrink: true }, htmlInput: { 'aria-describedby': validation ? filterErrorId : undefined } }} value={draft.to} onChange={event => update('to', event.target.value)} />
                <Button type="submit" variant="contained">Apply filters</Button>
                <Button onClick={() => { setDraft(emptyDraft); setPickedActor(null); setValidation(''); audit.search({}); }}>Clear filters</Button>
            </TableToolbar>
        </Box>
        <Box ref={actorRegion} tabIndex={-1} component="section" aria-label="Actor filter" sx={{ mb: 3, display: 'grid', gap: 1.5 }}>
            <Box component="form" role="search" aria-label="Actor search" onSubmit={event => { event.preventDefault(); audit.searchActors(actorQuery); }} sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextField label="Search users for Actor" value={actorQuery} onChange={event => setActorQuery(event.target.value)} helperText="Search by email or display name. Choose a user, then apply filters." sx={{ flex: '0 1 420px', minWidth: 0 }} />
                <Button type="submit" variant="outlined">Search users</Button>
            </Box>
            <Typography sx={{ overflowWrap: 'anywhere' }}>Actor: {pickedActor ? `${pickedActor.displayName} · ${pickedActor.email} · ${pickedActor.userId}` : 'All actors'}</Typography>
            {pickedActor && <Button sx={{ justifySelf: 'start' }} onClick={() => { setPickedActor(null); update('actorId', ''); }}>Clear Actor</Button>}
            {audit.actors.loading && <LoadingView message="Searching users…" />}
            {audit.actors.error && <ErrorView title="Couldn't search users" message={audit.actors.error.message} onRetry={() => { actorRegion.current?.focus(); audit.searchActors(audit.actorCriteria?.query ?? '', audit.actorCriteria?.page ?? 0); }} />}
            {actors && <Box>
                {actors.content.length === 0 ? <Typography>No users match this search.</Typography> : <Box component="ul" aria-label="Actor search results" sx={{ listStyle: 'none', p: 0, display: 'grid', gap: .5 }}>{actors.content.map(user => <Box component="li" key={user.userId}><Button sx={{ textAlign: 'left', overflowWrap: 'anywhere', whiteSpace: 'normal', maxWidth: '100%' }} aria-pressed={draft.actorId === user.userId} onClick={() => { setPickedActor(user); update('actorId', user.userId); }}>{user.displayName} · {user.email} · {user.userId}</Button></Box>)}</Box>}
            </Box>}
            <ReportingPagination data={actors} page={audit.actorCriteria?.page ?? 0} onPage={page => audit.searchActors(audit.actorCriteria?.query ?? '', page)} noun="users" nounOne="user" />
        </Box>
        <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>Filters combine with AND. Apply filters to update the log; page changes and retries keep the applied filters. To includes the entire selected UTC day.</Typography>
        {validation && <Alert ref={filterError} id={filterErrorId} tabIndex={-1} severity="error" sx={{ mb: 2 }}>{validation}</Alert>}
        <Box ref={auditRegion} tabIndex={-1} component="section" aria-label="Audit results"><AuditLogTable rows={rows} page={audit.criteria.page} pageSize={data?.size ?? 20} total={data?.totalElements ?? 0} onPage={audit.loadPage}
            footer={<ReportingPagination data={data} page={audit.criteria.page} onPage={audit.loadPage} noun="entries" nounOne="entry" />}
            pending={audit.error ? <ErrorView title="Couldn't load audit log" message={audit.error.message} onRetry={() => { auditRegion.current?.focus(); audit.refresh(); }} /> : audit.loading ? <LoadingView message="Loading audit log…" /> : undefined} /></Box>
    </Page>;
}
