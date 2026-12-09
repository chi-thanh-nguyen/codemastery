import { Button, Typography } from '@mui/material';
import { Page } from '../../../layouts/DashboardLayout';
import { PageHeader } from '../../../shared/components/PageHeader';
import type { Crumb } from '../../../shared/components/PageHeader';
import { DataTable, PaginationBar } from '../../../shared/components/DataTable';
import { EmptyView } from '../../../shared/components/StatusViews';
import type { AttemptView } from '../types/assessmentTypes';
import { useEffect, useState, type MouseEvent } from 'react';
import { Link } from 'react-router';
import { ErrorView, LoadingView, SystemStateView } from '../../../shared/components/StatusViews';
import { StatusPill } from '../../../shared/components/StatusPill';
import { useAuth } from '../../auth/hooks/useAuth';
import { listAttemptHistory } from '../api/quizApi';
import type { B3AttemptSummary } from '../types/assessmentTypes';
import { ApiError } from '../../../shared/types/apiTypes';
import { useEntryState } from '../../../shared/hooks/useNavigationHistory';
import { isPlainClick } from '../../../shared/components/SidebarNav';

/** S12 Attempt history: attempt number, submitted time and score, newest first (US-05). */
export function AttemptHistoryPage({ quizTitle, attempts, onView, onStart, viewHref, startHref, back }: { quizTitle: string; attempts: AttemptView[]; onView: (attemptId: string) => void; onStart?: () => void; viewHref?: (id: string) => string; startHref?: string; back?: Crumb }) {
    return <Page width="reading">
        <PageHeader title="Attempt history" subtitle={quizTitle} back={back} actions={onStart && <Button component={startHref ? 'a' : 'button'} href={startHref} variant="contained" onClick={(event: MouseEvent<HTMLElement>) => { if (startHref && !isPlainClick(event)) return; event.preventDefault(); onStart(); }}>Start new attempt</Button>} />
        <DataTable label={`Attempts for ${quizTitle}`} rows={[...attempts].sort((a, b) => b.attemptNumber - a.attemptNumber)} getRowId={(attempt) => attempt.id}
            empty={<EmptyView icon="quiz" title="No attempts yet" message="Your submitted attempts and their scores will appear here." />}
            columns={[
                { key: 'attempt', header: 'Attempt', primary: true, render: (attempt) => `Attempt ${attempt.attemptNumber}` },
                { key: 'submitted', header: 'Submitted', render: (attempt) => attempt.submittedAtLabel },
                { key: 'correct', header: 'Correct', align: 'right', render: (attempt) => <span className="cm-tabular">{attempt.correct} of {attempt.total}</span> },
                { key: 'score', header: 'Score', align: 'right', render: (attempt) => <Typography component="span" className="cm-tabular" sx={{ fontWeight: 600 }}>{attempt.score}%</Typography> },
            ]}
            actions={(attempt) => <Button component={viewHref ? 'a' : 'button'} href={viewHref?.(attempt.id)} variant="text" size="small" onClick={(event: MouseEvent<HTMLElement>) => { if (viewHref && !isPlainClick(event)) return; event.preventDefault(); onView(attempt.id); }}>View result</Button>} />
    </Page>;
}

/** Live S12 Attempt History: re-reads on mount, shows Active/Being submitted/Submitted rows, newest first. */
export function LiveAttemptHistoryPage({ courseId, quizId, quizTitle = 'Quiz' }: { courseId: string; quizId: string; quizTitle?: string }) {
    const auth = useAuth();
    const [attempts, setAttempts] = useState<B3AttemptSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorStatus, setErrorStatus] = useState<number | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [revision, retry] = useState(0);
    const [page, setPage] = useEntryState('attempt-history.page', 0);
    const [totals, setTotals] = useState({ totalPages: 0, totalElements: 0 });

    useEffect(() => {
        let alive = true, correcting = false;
        const controller = new AbortController();
        const gen = auth.generation;
        setLoading(true);
        setErrorStatus(null);
        setErrorMessage(null);

        listAttemptHistory(courseId, quizId, page, 20, {
            signal: controller.signal,
            isCurrent: () => alive && auth.isCurrent(gen),
        })
            .then((res) => {
                if (alive && auth.isCurrent(gen)) {
                    if (page > 0 && page >= res.totalPages) { correcting = true; setPage(Math.max(0, res.totalPages - 1)); return; }
                    setAttempts(res.content); setTotals(res);
                }
            })
            .catch((err: unknown) => {
                if (!alive || !auth.isCurrent(gen) || (err instanceof ApiError && err.kind === 'cancelled')) return;
                if (err instanceof ApiError) {
                    setErrorStatus(err.status ?? null);
                    setErrorMessage(err.message);
                } else {
                    setErrorMessage("Couldn't load attempt history.");
                }
            })
            .finally(() => {
                if (alive && auth.isCurrent(gen) && !correcting) setLoading(false);
            });

        return () => {
            alive = false;
            controller.abort();
        };
    }, [courseId, quizId, auth.generation, revision, page]);

    if (loading) return <Page><LoadingView message="Loading attempt history…" /></Page>;
    if (errorStatus === 403) return <Page><SystemStateView icon="lock" title="Access denied" message="Rejoin this course to see your attempts." actions={<Button component={Link} to={`/courses/${encodeURIComponent(courseId)}`}>Back to course</Button>} /></Page>;
    if (errorStatus === 404) {
        return <Page><SystemStateView icon="search" title="Quiz not available" message="This quiz may have been hidden." actions={<Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/assessments`} variant="contained">Back to assessments</Button>} /></Page>;
    }
    if (errorMessage) {
        return <Page><ErrorView headingLevel="h1" title="Couldn't load attempt history" message={errorMessage} onRetry={() => retry((r) => r + 1)} /></Page>;
    }

    return (
        <Page width="reading">
            <PageHeader
                title="Attempt history"
                subtitle={quizTitle}
                back={{ label: quizTitle, href: `/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}` }}
            />
            <DataTable
                label={`Attempts for ${quizTitle}`}
                footer={<PaginationBar page={page} totalPages={totals.totalPages} totalItems={totals.totalElements} pageSize={20} itemsOnPage={attempts.length} onChange={setPage} noun="attempts" nounOne="attempt" />}
                rows={attempts}
                getRowId={(a) => a.attemptId}
                empty={<EmptyView icon="quiz" title="No attempts yet" message="Your submitted attempts and their scores will appear here." />}
                columns={[
                    { key: 'attempt', header: 'Attempt', primary: true, render: (a) => `Attempt ${a.attemptNumber}` },
                    { key: 'started', header: 'Started', render: (a) => new Date(a.startedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) },
                    { key: 'submitted', header: 'Submitted', render: (a) => a.submittedAt ? new Date(a.submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—' },
                    {
                        key: 'status',
                        header: 'Status',
                        render: (a) => a.status === 'submitted'
                            ? <StatusPill size="tag" tone="mint">Submitted</StatusPill>
                            : a.status === 'overdue'
                                ? <StatusPill size="tag" tone="butter">Being submitted</StatusPill>
                                : <StatusPill size="tag" tone="sky">Active</StatusPill>,
                    },
                    {
                        key: 'score',
                        header: 'Score',
                        align: 'right',
                        render: (a) => <Typography component="span" className="cm-tabular" sx={{ fontWeight: 600 }}>{a.scorePercentage !== null ? `${a.scorePercentage}%` : '—'}</Typography>,
                    },
                ]}
                actions={(a) => a.status === 'submitted' ? (
                    <Button variant="text" size="small" component={Link} to={`/courses/${encodeURIComponent(courseId)}/attempts/${encodeURIComponent(a.attemptId)}?quizId=${encodeURIComponent(quizId)}`}>
                        View result
                    </Button>
                ) : a.status === 'active' ? (
                    <Button variant="contained" size="small" component={Link} to={`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempt?attemptId=${encodeURIComponent(a.attemptId)}`}>
                        Resume attempt
                    </Button>
                ) : (
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>Being submitted</Typography>
                )}
            />
        </Page>
    );
}
