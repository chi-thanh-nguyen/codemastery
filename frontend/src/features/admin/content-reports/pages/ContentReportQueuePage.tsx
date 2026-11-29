import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, MenuItem, TextField } from '@mui/material';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader } from '../../../../shared/components/PageHeader';
import { PaginationBar } from '../../../../shared/components/DataTable';
import { ErrorView } from '../../../../shared/components/StatusViews';
import { SegmentedControl } from '../../../../shared/components/ViewRail';
import { ReportTable } from '../components/ReportTable';
import { ReportDetailDialog } from '../components/ReportDetailDialog';
import { reportRow } from '../types/contentReportTypes';
import type { ReportRow } from '../types/contentReportTypes';
import { useReportQueue } from '../hooks/useReportQueue';

const statusOptions = (['open', 'resolved', 'dismissed'] as const).map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) }));
const header = <PageHeader title="Content reports" subtitle="Review reported posts and lessons. Hiding content resolves every open report about it; dismissing closes only the selected report." />;

/** S24 production entry. No sample data or local business-state transitions. */
export function ProductionContentReportQueuePage() {
    const queue = useReportQueue(), heading = useRef<HTMLDivElement>(null), hadSelection = useRef(false);
    useEffect(() => {
        const closed = hadSelection.current && !queue.selected;
        hadSelection.current = !!queue.selected;
        if (!closed) return;
        let active = true;
        // Let the nested overlays restore a surviving trigger first. A removed row needs a stable queue target.
        queueMicrotask(() => {
            if (!active || document.activeElement !== document.body) return;
            const target = heading.current?.querySelector('h1');
            if (target?.isConnected) { target.tabIndex = -1; target.focus(); }
        });
        return () => { active = false; };
    }, [queue.selectionInstance, !!queue.selected]);
    return <Page>
        <Box ref={heading}>{header}</Box>
        {queue.feedback && <Alert severity={queue.feedback.severity} role={queue.feedback.severity === 'error' ? 'alert' : 'status'} sx={{ mb: 2 }}>{queue.feedback.message}</Alert>}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mb: 2 }}>
            <SegmentedControl label="Report status" value={queue.query.status} onChange={queue.setStatus} options={statusOptions} />
            <TextField select label="Reports per page" value={queue.query.size} onChange={event => queue.setSize(Number(event.target.value))} disabled={!!queue.pending} size="small" sx={{ minWidth: 160 }}>
                {[20, 50, 100].map(size => <MenuItem key={size} value={size}>{size}</MenuItem>)}
            </TextField>
            <Button variant="outlined" onClick={queue.refresh} disabled={!!queue.pending || queue.loading}>Refresh</Button>
        </Box>
        {queue.error ? <Box role="alert"><ErrorView title="Reports couldn't be loaded." message={queue.error} onRetry={queue.refresh} /></Box> :
            <ReportTable rows={queue.data?.content.map(reportRow) ?? []} onOpen={queue.open} selectedId={queue.selected?.reportId} loading={queue.loading}
                footer={queue.data && <PaginationBar page={queue.data.page} totalPages={queue.data.totalPages} totalItems={queue.data.totalElements}
                    pageSize={queue.data.size} itemsOnPage={queue.data.content.length} onChange={queue.setPage} noun="reports" nounOne="report" />} />}
        <ReportDetailDialog key={queue.selectionInstance ?? 'closed'} report={queue.selected ? reportRow(queue.selected) : null} onClose={queue.close}
            onHide={id => { void queue.decide(id, 'hide'); }} onDismiss={id => { void queue.decide(id, 'dismiss'); }} busy={!!queue.pending} />
    </Page>;
}

/** Network-free preview entry: all data/actions are explicitly supplied by PreviewApp. */
export function ContentReportQueuePage({ reports, onHide, onDismiss, notice }: { reports: ReportRow[]; onHide: (id: string) => void; onDismiss: (id: string) => void; notice?: ReactNode }) {
    const [status, setStatus] = useState<ReportRow['status']>('open'), [selected, setSelected] = useState<string | null>(null);
    const rows = reports.filter(report => report.status === status);
    return <Page>
        {header}{notice}
        <Box sx={{ mb: 2 }}><SegmentedControl label="Report status" value={status} onChange={value => { setStatus(value); setSelected(null); }} options={statusOptions} /></Box>
        <ReportTable rows={rows} onOpen={setSelected} selectedId={selected ?? undefined} />
        <ReportDetailDialog key={selected ?? 'closed'} report={rows.find(report => report.id === selected) ?? null} onClose={() => setSelected(null)} onHide={onHide} onDismiss={onDismiss} />
    </Page>;
}
