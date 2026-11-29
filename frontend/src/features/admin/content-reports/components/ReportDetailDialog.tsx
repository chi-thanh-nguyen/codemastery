import { useId, useRef, useState } from 'react';
import { Box, Button, Drawer, IconButton, Typography, useMediaQuery, useTheme } from '@mui/material';
import { PresentationIcon } from '../../../../shared/components/PresentationIcon';
import { StatusPill } from '../../../../shared/components/StatusPill';
import { FactList } from '../../../../shared/components/Tile';
import { ConfirmDialog } from '../../../../shared/components/ConfirmDialog';
import { reportStatus } from './ReportTable';
import type { ReportRow } from '../types/contentReportTypes';
import { radius, roles, shadow } from '../../../../app/theme/theme';

/** Plain-text side sheet, shared with the network-free preview. The parent keys it by report/session. */
export function ReportDetailDialog({ report, onClose, onHide, onDismiss, busy = false }: {
    report: ReportRow | null; onClose: () => void; onHide: (id: string) => void; onDismiss: (id: string) => void; busy?: boolean;
}) {
    const full = useMediaQuery(useTheme().breakpoints.down('md')), titleId = useId();
    const [confirm, setConfirm] = useState<{ id: string; decision: 'hide' | 'dismiss' } | null>(null);
    const admitted = useRef(false);
    const close = () => { if (!busy && !admitted.current) { setConfirm(null); onClose(); } };
    const submit = () => {
        if (busy || admitted.current || !report || report.status !== 'open' || confirm?.id !== report.id) return;
        admitted.current = true;
        const choice = confirm; setConfirm(null);
        if (choice.decision === 'hide') onHide(choice.id); else onDismiss(choice.id);
        // The feature hook owns the durable lock. This also protects isolated preview callbacks in the same event turn.
        queueMicrotask(() => { admitted.current = false; });
    };
    return <Drawer anchor="right" open={!!report} onClose={close} slotProps={{ paper: { role: 'dialog', 'aria-modal': true, 'aria-labelledby': titleId,
        sx: { width: full ? '100%' : 480, maxWidth: '100%', bgcolor: roles.bg.raised, color: roles.text.primary, boxShadow: `${shadow.overlay}, inset 0 0 0 1px ${roles.line.floating}`,
            borderRadius: full ? 0 : `${radius.lg}px 0 0 ${radius.lg}px`, p: 3, overflow: 'hidden', overflowWrap: 'anywhere' } } as object }}>
        {report && <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1, minHeight: 0 }} aria-busy={busy || undefined}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, flexShrink: 0 }}>
                <Typography id={titleId} variant="h3" component="h2">Report details</Typography>
                <IconButton aria-label="Close report details" onClick={close} disabled={busy}><PresentationIcon name="close" /></IconButton>
            </Box>
            <Box sx={{ display: 'grid', alignContent: 'start', gap: 3, flex: 1, minHeight: 0, overflowY: 'auto' }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    <StatusPill tone={reportStatus[report.status].tone} icon={reportStatus[report.status].icon}>{reportStatus[report.status].label}</StatusPill>
                    {report.postHidden && <StatusPill tone="neutral" icon="eye-off">Hidden</StatusPill>}
                </Box>
                {report.reason !== undefined && <Box><Typography component="h3" variant="h4">Report reason</Typography><Typography sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>{report.reason}</Typography></Box>}
                <Box sx={{ bgcolor: roles.bg.canvas, borderRadius: `${radius.md}px`, p: 2 }}>
                    <Typography component="h3" variant="h4">{report.targetType === 'Post' ? 'Reported post' : 'Reported lesson'}</Typography>
                    <Typography sx={{ mt: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{report.excerpt}</Typography>
                </Box>
                <FactList items={[
                    { label: 'Type', value: report.targetType },
                    ...(report.postAuthor !== undefined ? [{ label: 'Post author', value: report.postAuthor }] : []),
                    ...(report.lessonTitle !== undefined ? [{ label: 'Lesson', value: report.lessonTitle }] : []),
                    { label: 'Course', value: report.courseTitle }, { label: 'Reporter', value: report.reporter }, { label: 'Reported at', value: report.reportedAtLabel },
                    ...(report.resolvedAtLabel ? [{ label: 'Decision time', value: report.resolvedAtLabel }] : []),
                ]} />
            </Box>
            {report.status === 'open' ? <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', flexShrink: 0 }}>
                <Button variant="contained" color="error" disabled={busy} onClick={() => setConfirm({ id: report.id, decision: 'hide' })} startIcon={<PresentationIcon name="eye-off" />}>Hide content</Button>
                <Button variant="outlined" disabled={busy} onClick={() => setConfirm({ id: report.id, decision: 'dismiss' })}>Dismiss report</Button>
            </Box> : <Typography sx={{ color: 'text.secondary' }}>This report is closed.</Typography>}
        </Box>}
        {busy && <Typography role="status" sx={{ mt: 2 }}>Saving decision…</Typography>}
        <ConfirmDialog open={!!report && report.status === 'open' && confirm?.id === report.id} isDestructive={confirm?.decision === 'hide'} busy={busy}
            title={confirm?.decision === 'hide' ? 'Hide this content?' : 'Dismiss this report?'}
            message={confirm?.decision === 'hide' ? 'This hides the post (or lesson) from learners and resolves every open report about it.' : 'This closes only this report. It does not hide the content.'}
            confirmLabel={confirm?.decision === 'hide' ? 'Hide content' : 'Dismiss report'} onCancel={() => { if (!busy) setConfirm(null); }} onConfirm={submit} />
    </Drawer>;
}
