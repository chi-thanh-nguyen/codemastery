import { useEffect, useId, useRef, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Snackbar, TextField, Typography } from '@mui/material';
import { roles } from '../../../app/theme/theme';
import { ApiError } from '../../../shared/types/apiTypes';
import { useAuth } from '../../auth/hooks/useAuth';
import { useDiscussion } from '../hooks/useDiscussion';
import { isDiscussionText } from '../api/discussionApi';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';

export interface ReportContentDialogProps {
    open: boolean;
    targetLabel: string;
    targetType?: 'post' | 'lesson';
    onSubmit: (reason: string) => void | Promise<void>;
    onCancel: () => void;
    busy?: boolean;
    uncertain?: boolean;
    onAllowAnotherAttempt?: () => void;
    onStopWaiting?: () => void;
}

/** CT30: exact plain text, synchronous form admission, visible failures and retained failed drafts. */
export function ReportContentDialog({ open, targetLabel, targetType = 'post', onSubmit, onCancel, busy = false,
    uncertain = false, onAllowAnotherAttempt, onStopWaiting }: ReportContentDialogProps) {
    const [reason, setReason] = useState(''), [error, setError] = useState<string | null>(null), [submitting, setSubmitting] = useState(false);
    const flight = useRef<object | null>(null), mounted = useRef(false), input = useRef<HTMLInputElement>(null);
    const titleId = useId(), descriptionId = useId();
    const locked = busy || submitting;
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; flight.current = null; }; }, []);
    useEffect(() => { if (open) { setReason(''); setError(null); } }, [open]);
    const title = targetType === 'lesson' ? 'Report lesson' : 'Report post';
    return <Dialog open={open} onClose={locked ? undefined : onCancel} maxWidth="sm" fullWidth aria-labelledby={titleId} aria-describedby={descriptionId}>
        <form noValidate onSubmit={async event => {
            event.preventDefault();
            if (flight.current || busy || uncertain) return;
            if (!isDiscussionText(reason)) { setError('Please enter a reason for reporting this content.'); input.current?.focus(); return; }
            const token = {}; flight.current = token; setSubmitting(true); setError(null);
            try { await onSubmit(reason); }
            catch (failure) {
                if (mounted.current && flight.current === token && !(failure instanceof ApiError && failure.kind === 'cancelled')) {
                    setError(failure instanceof ApiError ? failure.message : "Couldn't submit this report. Check your connection and try again.");
                }
            } finally {
                if (mounted.current && flight.current === token) { flight.current = null; setSubmitting(false); }
            }
        }}>
            <DialogTitle id={titleId} sx={{ pb: 1 }}>{title}</DialogTitle>
            <DialogContent sx={{ display: 'grid', gap: 2 }}>
                <Typography id={descriptionId} variant="body2" sx={{ color: roles.text.secondary }}>
                    An administrator will review {targetLabel}. Please describe why you are reporting it.
                </Typography>
                {error && <Alert severity="error">{error}</Alert>}
                {uncertain && <Alert severity="warning">
                    The report may already exist. You can't check submitted reports here. Another attempt may create a duplicate.
                    <Button onClick={() => { onAllowAnotherAttempt?.(); setError(null); }}>Allow another attempt</Button>
                </Alert>}
                <TextField name="reason" label="Reason (required)" multiline minRows={3} fullWidth autoFocus required
                    disabled={locked} inputRef={input} value={reason} onChange={event => setReason(event.target.value)}
                    error={!!error} helperText={error ? 'Your reason is kept. Review the message above.' : undefined} />
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 3, gap: 1, flexWrap: 'wrap' }}>
                {locked && onStopWaiting && <Button onClick={onStopWaiting}>Stop waiting</Button>}
                <Button variant="outlined" onClick={onCancel} disabled={locked}>Cancel</Button>
                <Button type="submit" variant="contained" disabled={locked || uncertain}>{locked ? 'Reporting…' : 'Report'}</Button>
            </DialogActions>
        </form>
    </Dialog>;
}

/** Aside action has its own report owner and never starts a redundant discussion GET. */
export function LessonReportAction(props: { courseId: string; lessonId: string }) {
    const auth = useAuth();
    return <ReportOwner key={`${props.courseId}:${props.lessonId}:${auth.generation}`} {...props} />;
}
function ReportOwner({ courseId, lessonId }: { courseId: string; lessonId: string }) {
    const state = useDiscussion(lessonId, 20, courseId, false);
    const [open, setOpen] = useState(false), [receipt, setReceipt] = useState(false);
    const mounted = useRef(false);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    return <>
        <Button variant="text" startIcon={<PresentationIcon name="flag" />} onClick={() => setOpen(true)}>Report lesson</Button>
        <ReportContentDialog open={open} targetLabel="this lesson" targetType="lesson" busy={state.reporting}
            uncertain={state.uncertain} onAllowAnotherAttempt={state.allowAnotherAttempt} onStopWaiting={state.stopWaiting}
            onCancel={() => setOpen(false)} onSubmit={async reason => {
                await state.submitLessonReport(reason);
                if (mounted.current && state.isCurrent()) { setOpen(false); setReceipt(true); }
            }} />
        <Snackbar open={receipt} autoHideDuration={6000} onClose={() => setReceipt(false)}>
            <Alert severity="success" role="status" onClose={() => setReceipt(false)}>Thanks. An administrator will review this report.</Alert>
        </Snackbar>
    </>;
}
