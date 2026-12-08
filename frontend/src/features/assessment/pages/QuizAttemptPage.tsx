import { useEffect, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, ButtonBase, IconButton, Typography } from '@mui/material';
import { Page } from '../../../layouts/DashboardLayout';
import { PageHeader } from '../../../shared/components/PageHeader';
import type { Crumb } from '../../../shared/components/PageHeader';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { StatusPill } from '../../../shared/components/StatusPill';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import { ThemeControl, useStickyHeaderScrollPadding } from '../../../shared/components/AppHeader';
import { FactList, Tile } from '../../../shared/components/Tile';
import { QuestionRenderer } from '../components/QuestionRenderer';
import { QuizTimer, formatClock } from '../components/QuizTimer';
import { quizKindLabel } from '../types/assessmentTypes';
import type { QuestionView, QuizSummaryView } from '../types/assessmentTypes';
import { control, focusRingOnChrome, radius, roles } from '../../../app/theme/theme';
import { useRef } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { CircularProgress } from '@mui/material';
import { ErrorView, LoadingView, SystemStateView } from '../../../shared/components/StatusViews';
import { useAuth } from '../../auth/hooks/useAuth';
import { listAttemptHistory, startQuizAttempt } from '../api/quizApi';
import type { QuizRequestOptions } from '../api/quizApi';
import { useQuizAttempt } from '../hooks/useQuizAttempt';
import { cachedQuizSummary, currentQuizNavigation, useQuizSummary } from '../hooks/useQuizSummary';
import { isDestinationLive } from '../../../routes/routePaths';
import { rememberPlacementQuiz } from './QuizResultPage';
import type { B3AttemptSummary, B3QuizSummary, SaveMachineState } from '../types/assessmentTypes'; import { ApiError } from '../../../shared/types/apiTypes';

export interface QuizIntroViewProps { quiz: QuizSummaryView; onStart: () => void; starting?: boolean; error?: string; back?: Crumb; note?: ReactNode; title?: string; children?: ReactNode }
/** Before the timer starts: kind, length, time limit and attempt number (US-05). */
export function QuizIntroView({ quiz, onStart, starting, error, back, note, title, children }: QuizIntroViewProps) {
    return <Page width="form">
        <PageHeader title={title ?? quiz.title} subtitle={quizKindLabel[quiz.kind]} back={back} />
        <Tile padding={{ xs: 3, sm: 4 }} sx={{ maxWidth: 720 }}>
            {children}
            <FactList columns={2} items={[
                { label: 'Questions', value: quiz.questionCount }, { label: 'Time limit', value: <span className="cm-tabular">{formatClock(quiz.timeLimitSeconds)}</span> },
                { label: 'Attempt', value: `Attempt ${quiz.nextAttemptNumber}` }, { label: 'Scoring', value: 'Each question counts equally. Unanswered questions score zero.' },
            ]} />
            <Alert severity="info" sx={{ mt: 3 }}>The timer starts when you begin. When time runs out, your answers are submitted automatically.</Alert>
            {note}
            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
            <Button variant="contained" sx={{ mt: 3 }} onClick={onStart} disabled={starting}>{starting ? 'Starting…' : 'Start quiz'}</Button>
        </Tile>
    </Page>;
}

export interface QuizAttemptPageProps {
    quizTitle: string;
    questions: QuestionView[];
    answers: Record<string, string[]>;
    currentIndex: number;
    onAnswer: (questionId: string, optionIds: string[]) => void;
    onNavigate: (index: number) => void;
    remainingSeconds: number;
    totalSeconds: number;
    phase: 'answering' | 'submitting' | 'expired';
    onSubmit: () => void;
    onExit: () => void;
    submitError?: string;
    /** Prompt before the document unloads while answering (browser Back / tab close). */
    guardUnload?: boolean;
    /** Strip rendered above the frame bar (for example a preview notice). */
    banner?: ReactNode;
}

/** S11 Quiz attempt (Focus archetype): no primary navigation; timer and navigator always visible. */
export function QuizAttemptPage({ quizTitle, questions, answers, currentIndex, onAnswer, onNavigate, remainingSeconds, totalSeconds, phase, onSubmit, onExit, submitError, guardUnload, banner }: QuizAttemptPageProps) {
    const stickyHeader = useStickyHeaderScrollPadding();
    const [dialog, setDialog] = useState<'submit' | 'leave' | null>(null);
    const question = questions[currentIndex];
    const answered = questions.filter((item) => (answers[item.id] ?? []).length > 0).length;
    const locked = phase !== 'answering';
    useEffect(() => {
        if (!guardUnload || phase !== 'answering') return;
        const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); };
        window.addEventListener('beforeunload', guard);
        return () => window.removeEventListener('beforeunload', guard);
    }, [guardUnload, phase]);
    const navigator = <Box component="nav" aria-label="Questions" sx={{ minWidth: 0 }}>
        <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', flexWrap: { xs: 'nowrap', md: 'wrap' }, gap: 1, overflowX: { xs: 'auto', md: 'visible' }, py: .5, px: { xs: .5, md: 0 } }}>
            {questions.map((item, index) => {
                const done = (answers[item.id] ?? []).length > 0, current = index === currentIndex;
                return <Box component="li" key={item.id} sx={{ flexShrink: 0 }}>
                    <ButtonBase onClick={() => onNavigate(index)} aria-current={current ? 'step' : undefined} aria-label={`Question ${index + 1}, ${done ? 'answered' : 'not answered'}`}
                        sx={{
                            width: 44, height: 44, borderRadius: '50%', fontWeight: 600, fontSize: '0.9375rem', bgcolor: done ? control.primary : roles.bg.surface, color: done ? roles.control.primary.text : roles.text.primary,
                            '@media (hover: hover) and (pointer: fine)': { '&:hover': { bgcolor: done ? control.primaryHover : roles.bg.hover } },
                            border: done ? 0 : `1.5px solid ${roles.line.strong}`, boxShadow: current ? `0 0 0 3px ${roles.bg.canvas}, 0 0 0 5px ${roles.accent.progress}` : 'none'
                        }}>{index + 1}</ButtonBase>
                </Box>;
            })}
        </Box>
        <Typography variant="body2" sx={{ mt: 1.5, color: 'text.secondary' }} role="status">{answered} of {questions.length} answered</Typography>
    </Box>;
    return <Box sx={{ minHeight: '100dvh', bgcolor: roles.bg.frame, display: 'flex', flexDirection: 'column' }}>
        {banner}
        <Box component="header" ref={stickyHeader} data-sticky-header sx={{ position: 'sticky', top: 0, zIndex: 'appBar', bgcolor: roles.bg.frame, color: roles.text.onChrome, '&& :focus-visible:not([tabindex="-1"]), && .Mui-focusVisible': focusRingOnChrome }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, sm: 2 }, minHeight: { xs: 64, sm: 72 }, px: { xs: 1.5, sm: 3 }, flexWrap: 'wrap', py: { xs: 1, sm: 0 } }}>
                <IconButton aria-label="Leave quiz" onClick={() => setDialog('leave')} disabled={locked} sx={{ color: roles.text.onChrome, '&:hover': { bgcolor: roles.chrome.raised } }}><PresentationIcon name="close" /></IconButton>
                <ThemeControl />
                {/* Below 600 px the bar keeps exit, Theme, timer and Submit; title and counter move into the navigator strip (D10-1). */}
                <Typography component="p" sx={{ display: { xs: 'none', sm: 'block' }, fontWeight: 600, fontSize: '1rem', minWidth: 0, flex: { sm: '1 1 auto', md: '0 1 auto' }, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{quizTitle}</Typography>
                <Typography component="p" className="cm-tabular" sx={{ color: roles.text.onChromeMuted, flex: 1, textAlign: 'center', display: { xs: 'none', md: 'block' } }}>Question {currentIndex + 1} of {questions.length}</Typography>
                <Box sx={{ display: 'contents', '& > *': { ml: { xs: 'auto', sm: 0 } } }}><QuizTimer remainingSeconds={remainingSeconds} totalSeconds={totalSeconds} /></Box>
                <Button variant="contained" color="onChrome" size="small" onClick={() => setDialog('submit')} disabled={locked}>Submit quiz</Button>
            </Box>
            <Box sx={{ display: { md: 'none' }, px: 1.5, pb: 1.5, bgcolor: roles.bg.canvas, borderRadius: `${radius.lg}px ${radius.lg}px 0 0`, pt: 1.5, color: roles.text.primary }}>
                <Box sx={{ display: { xs: 'flex', sm: 'none' }, alignItems: 'baseline', gap: 1, px: .5, pb: 1, minWidth: 0 }}>
                    <Typography component="p" sx={{ fontWeight: 600, fontSize: '1rem', minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{quizTitle}</Typography>
                    <Typography component="p" variant="body2" className="cm-tabular" sx={{ color: 'text.secondary', flexShrink: 0 }}>Question {currentIndex + 1} of {questions.length}</Typography>
                </Box>
                {navigator}
            </Box>
        </Box>
        <Box component="main" id="main-content" tabIndex={-1} sx={{
            flex: 1, bgcolor: roles.bg.canvas, mx: { md: 1 }, mb: { md: 1 }, borderRadius: { md: `${radius.xl}px` }, display: 'grid',
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 300px' }
        }}>
            <Box sx={{ px: { xs: 2, sm: 4, lg: 6 }, py: { xs: 3, md: 6 }, maxWidth: 820, width: '100%', mx: 'auto', boxSizing: 'border-box' }}>
                <Typography variant="h1" className="cm-visually-hidden">{quizTitle}</Typography>
                {phase === 'expired' && <Alert severity="warning" role="status" sx={{ mb: 3 }}>Time is up. Submitting your answers…</Alert>}
                {phase === 'submitting' && <Alert severity="info" role="status" sx={{ mb: 3 }}>Submitting your answers…</Alert>}
                {submitError && <Alert severity="error" sx={{ mb: 3 }} action={<Button variant="text" size="small" color="inherit" onClick={onSubmit}>Try again</Button>}>{submitError}</Alert>}
                {question && <QuestionRenderer key={question.id} question={question} total={questions.length} selected={answers[question.id] ?? []} onChange={(ids) => onAnswer(question.id, ids)} disabled={locked} />}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5, mt: 4 }}>
                    <Button variant="outlined" onClick={() => onNavigate(currentIndex - 1)} disabled={currentIndex === 0 || locked} startIcon={<PresentationIcon name="arrow-left" />}>Previous</Button>
                    {currentIndex < questions.length - 1
                        ? <Button variant="contained" onClick={() => onNavigate(currentIndex + 1)} disabled={locked} endIcon={<PresentationIcon name="arrow-right" />}>Next</Button>
                        : <Button variant="contained" onClick={() => setDialog('submit')} disabled={locked}>Review and submit</Button>}
                </Box>
            </Box>
            <Box component="aside" aria-label="Question navigator" sx={{ display: { xs: 'none', md: 'block' }, bgcolor: roles.bg.fill, px: 3, py: 6, borderRadius: { md: `0 ${radius.xl}px ${radius.xl}px 0` } }}>
                <Typography component="h2" variant="h4" sx={{ mb: 2 }}>Questions</Typography>{navigator}
                <Typography variant="caption" sx={{ display: 'block', mt: 3, color: 'text.secondary' }}>Filled circles are answered. You can change answers until you submit.</Typography>
            </Box>
        </Box>
        <ConfirmDialog open={dialog === 'submit'} title="Submit quiz?" message={`You answered ${answered} of ${questions.length}. Unanswered questions score zero.`}
            confirmLabel="Submit quiz" cancelLabel="Keep answering" onCancel={() => setDialog(null)} onConfirm={() => { setDialog(null); onSubmit(); }} />
        <ConfirmDialog open={dialog === 'leave'} title="Leave the quiz?" message="The timer keeps running while you are away. Answers you have chosen are not submitted until you submit the quiz."
            confirmLabel="Leave quiz" cancelLabel="Stay" isDestructive onCancel={() => setDialog(null)} onConfirm={() => { setDialog(null); onExit(); }} />
    </Box>;
}

export function LiveQuizIntroPage({ courseId, quizId, courseTitle }: { courseId: string; quizId: string; courseTitle: string }) {
    const auth = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const navState = location.state as { courseId?: string; quizId?: string; provisionalTitle?: string; difficulty?: string; docInstance?: string; notice?: string } | null;
    const [revision, retry] = useState(0);
    const { summary, loading: summaryLoading } = useQuizSummary(courseId, quizId, revision, location.state);
    const lookupState = summaryLoading ? 'loading' : summary ? 'done' : 'missing';
    const [history, setHistory] = useState<B3AttemptSummary[] | null>(null);
    const [historyError, setHistoryError] = useState<string | null>(null);
    const [accessStatus, setAccessStatus] = useState<number | null>(null);
    const [starting, setStarting] = useState(false);
    const [startError, setStartError] = useState<string | null>(null);
    const startLock = useRef(false), mounted = useRef(false), historyPending = useRef(true);
    const [historyBusy, setHistoryBusy] = useState(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

    // Authoritative history & access check on mount (D12-1)
    useEffect(() => {
        let alive = true;
        const controller = new AbortController();
        const gen = auth.generation;
        setAccessStatus(null);
        setHistoryError(null);
        historyPending.current = true; setHistoryBusy(true);

        listAttemptHistory(courseId, quizId, 0, 20, {
            signal: controller.signal,
            isCurrent: () => alive && auth.isCurrent(gen),
        })
            .then((res) => {
                if (alive && auth.isCurrent(gen)) { setHistory(res.content); historyPending.current = false; setHistoryBusy(false); }
            })
            .catch((err: unknown) => {
                if (!alive || !auth.isCurrent(gen) || (err instanceof ApiError && err.kind === 'cancelled')) return;
                historyPending.current = false; setHistoryBusy(false);
                if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
                    setAccessStatus(err.status);
                } else {
                    setHistoryError("We couldn't check your earlier attempts.");
                }
            });

        return () => {
            alive = false;
            controller.abort();
        };
    }, [courseId, quizId, auth.generation, revision]);

    if (accessStatus === 404) {
        return (
            <Page>
                <SystemStateView
                    icon="search"
                    title="Quiz not available"
                    message="It may have been hidden by the instructor."
                    actions={
                        <Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/assessments`} variant="contained">
                            Back to assessments
                        </Button>
                    }
                />
            </Page>
        );
    }

    if (accessStatus === 403) {
        return (
            <Page>
                <SystemStateView
                    icon="lock"
                    title="Join this course to take this quiz"
                    message="Your course membership is required."
                    actions={
                        <Button component={Link} to={`/courses/${encodeURIComponent(courseId)}`} variant="contained">
                            View course details
                        </Button>
                    }
                />
            </Page>
        );
    }

    const latest = history?.[0];
    const activeAttempt = latest?.status === 'active' ? latest : null;
    const overdueAttempt = latest?.status === 'overdue' ? latest : null;
    const nextNumber = latest ? latest.attemptNumber + 1 : 1;

    const diagnosticPath = `/courses/${encodeURIComponent(courseId)}/diagnostic`;
    if (summary?.kind === 'diagnostic') return <Page><SystemStateView icon="quiz" title="Placement diagnostic" message="Start or resume the placement diagnostic from its own page." actions={isDestinationLive(diagnosticPath, 'Learner') ? <Button component={Link} to={diagnosticPath}>Open diagnostic</Button> : <Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/assessments`}>Back to assessments</Button>} /></Page>;

    const handleStart = async () => {
        if (startLock.current || historyPending.current || accessStatus || !auth.isAuthenticated) return;
        startLock.current = true;
        const generation = auth.generation;
        const current = () => mounted.current && auth.isCurrent(generation);
        setStarting(true);
        setStartError(null);
        try {
            const started = await startQuizAttempt(courseId, quizId, { isCurrent: current });
            if (!current()) return;
            navigate(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempt?attemptId=${encodeURIComponent(started.attemptId)}`, { state: { existingAttempt: started.startStatus === 200 } });
        } catch (err: unknown) {
            if (!current()) return;
            if (err instanceof ApiError && (err.status === 403 || err.status === 404)) setAccessStatus(err.status);
            else if (err instanceof ApiError && err.status === 400) setStartError('Please check the quiz link.');
            else if (err instanceof ApiError && err.status === 409) {
                historyPending.current = true; setHistoryBusy(true);
                retry((r) => r + 1);
                setStartError("This quiz can't be started right now.");
            } else {
                historyPending.current = true; setHistoryBusy(true);
                retry((r) => r + 1);
                setStartError("We couldn't confirm whether the quiz started. Check your attempt history or try again.");
            }
        } finally {
            startLock.current = false;
            if (current()) setStarting(false);
        }
    };

    const handleResume = (attId: string) => {
        navigate(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempt?attemptId=${encodeURIComponent(attId)}`);
    };

    const currentHint = currentQuizNavigation(navState, auth.generation, auth.user?.id)
        && typeof navState.courseId === 'string' && navState.courseId.toLowerCase() === courseId.toLowerCase()
        && typeof navState.quizId === 'string' && navState.quizId.toLowerCase() === quizId.toLowerCase();
    const difficulty = currentHint && ['easy', 'medium', 'hard'].includes(navState.difficulty ?? '') ? navState.difficulty : null;
    const displayTitle = summary?.title ?? (currentHint && typeof navState.provisionalTitle === 'string' && navState.provisionalTitle.trim() ? navState.provisionalTitle : null) ?? 'Quiz';

    return (
        <Page width="form">
            <PageHeader
                title={displayTitle}
                subtitle={summary ? quizKindLabel[summary.kind] : undefined}
                back={{ label: 'Assessments', href: `/courses/${encodeURIComponent(courseId)}/assessments`, contextual: true }}
                actions={
                    history && history.length > 0 && (
                        <Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/history`} variant="outlined">
                            Attempt history
                        </Button>
                    )
                }
            />
            <Tile padding={{ xs: 3, sm: 4 }} sx={{ maxWidth: 720 }}>
                {difficulty && <StatusPill tone="neutral" size="tag">{difficulty[0].toUpperCase() + difficulty.slice(1)}</StatusPill>}
                {lookupState === 'loading' && <Typography role="status" variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>Loading quiz details…</Typography>}
                {lookupState === 'missing' && (
                    <Alert severity="info" sx={{ mb: 3 }} action={<Button size="small" onClick={() => retry((r) => r + 1)}>Try again</Button>}>
                        Some quiz details couldn't be loaded. The time limit will appear when the quiz starts.
                    </Alert>
                )}
                {summary && (
                    <FactList
                        columns={2}
                        items={[
                            { label: 'Questions', value: summary.questionCount },
                            { label: 'Time limit', value: <span className="cm-tabular">{formatClock(summary.timeLimitSeconds)}</span> },
                            { label: 'Course', value: courseTitle },
                            { label: 'Attempt', value: activeAttempt ? `Attempt ${activeAttempt.attemptNumber} (Active)` : `Attempt ${nextNumber}` },
                        ]}
                    />
                )}
                <Alert severity="info" sx={{ mt: 3 }}>
                    The timer starts when you begin. Your saved answers are submitted automatically when time runs out.
                </Alert>
                {historyError && (
                    <Alert severity="warning" sx={{ mt: 2 }} action={<Button size="small" onClick={() => retry((r) => r + 1)}>Try again</Button>}>
                        {historyError} If an attempt is in progress, starting reopens it with its timer still running; otherwise a new attempt starts.
                    </Alert>
                )}
                {navState?.notice && <Alert severity="info" sx={{ mt: 2 }}>{navState.notice}</Alert>}
                {startError && <Alert severity="error" sx={{ mt: 2 }}>{startError}</Alert>}
                {overdueAttempt ? (
                    <Alert severity="warning" sx={{ mt: 3 }} action={<Button size="small" onClick={() => retry((r) => r + 1)}>Check again</Button>}>
                        Your last attempt is being submitted because time ran out.
                    </Alert>
                ) : activeAttempt ? (
                    <Button variant="contained" sx={{ mt: 3 }} onClick={() => handleResume(activeAttempt.attemptId)}>
                        Resume attempt
                    </Button>
                ) : (
                    <Button variant="contained" sx={{ mt: 3 }} onClick={() => { void handleStart(); }} disabled={starting || historyBusy}>{starting ? 'Starting…' : history && history.length > 0 ? 'Start another attempt' : 'Start quiz'}
                    </Button>
                )}
            </Tile>
        </Page>
    );
}

export function LiveQuizAttemptPage({ courseId, quizId }: { courseId: string; quizId: string }) {
    const stickyHeader = useStickyHeaderScrollPadding();
    const auth = useAuth();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const attemptId = searchParams.get('attemptId') ?? undefined;
    const [resolvingId, setResolvingId] = useState(!attemptId);

    // D12-1: Link without attemptId resolves newest history row (never starts)
    useEffect(() => {
        if (attemptId) {
            setResolvingId(false);
            return;
        }
        let alive = true;
        const controller = new AbortController();
        const generation = auth.generation;
        listAttemptHistory(courseId, quizId, 0, 1, { signal: controller.signal, isCurrent: () => alive && auth.isCurrent(generation) })
            .then((res) => {
                if (!alive) return;
                const latest = res.content[0];
                if (latest && (latest.status === 'active' || latest.status === 'overdue')) {
                    const resolved = new URLSearchParams(location.search); resolved.set('attemptId', latest.attemptId);
                    navigate({ search: '?' + resolved.toString(), hash: location.hash }, { replace: true, state: { ...location.state, quizAttemptResolution: { fromKey: location.key, generation } } });
                } else {
                    navigate(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}`, {
                        replace: true,
                        state: { notice: "You don't have an attempt in progress for this quiz." },
                    });
                }
            })
            .catch(() => {
                if (alive) navigate(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}`, { replace: true });
            })
            .finally(() => {
                if (alive) setResolvingId(false);
            });
        return () => {
            alive = false; controller.abort();
        };
    }, [auth.generation, attemptId, courseId, quizId, navigate, location.key, location.search, location.hash, location.state]);

    const {
        attempt,
        submittedResult,
        discardedNotice,
        loading,
        loadErrorStatus,
        loadErrorMessage,
        localAnswers,
        differingIds,
        saveState,
        submitting,
        submitError,
        setAnswer,
        flushSavePoint,
        checkAgain,
        reconcileUseLocal,
        reconcileUseServer,
        submit,
        retryLoad,
        dirty,
        unloadUnsafe,
    } = useQuizAttempt(courseId, quizId, attemptId);

    const [currentIndex, setCurrentIndex] = useState(0);
    const questionFrame = useRef<HTMLElement | null>(null), questionNavFocus = useRef(false);
    useLayoutEffect(() => { if (questionNavFocus.current) { questionNavFocus.current = false; questionFrame.current?.querySelector<HTMLElement>('fieldset legend')?.focus(); } }, [currentIndex]);
    const [dialog, setDialog] = useState<'submit' | 'leave' | null>(null);
    const [remainingSeconds, setRemainingSeconds] = useState(0);


    // Live countdown ticker synced strictly to server expiresAt
    useEffect(() => {
        if (!attempt) return;
        const calc = () => Math.max(0, Math.ceil((new Date(attempt.expiresAt).getTime() - Date.now()) / 1000));
        setRemainingSeconds(calc());
        const id = setInterval(() => setRemainingSeconds(calc()), 1000);
        return () => clearInterval(id);
    }, [attempt]);

    // Redirect to result route as soon as attempt is submitted
    useEffect(() => {
        if (submittedResult) {
            navigate(
                `/courses/${encodeURIComponent(courseId)}/attempts/${encodeURIComponent(submittedResult.attemptId)}?quizId=${encodeURIComponent(quizId)}`,
                { replace: true, state: { discardedNotice } }
            );
        }
    }, [submittedResult, courseId, quizId, discardedNotice, navigate]);

    // Warn on tab close/reload while unsaved changes exist
    useEffect(() => {
        if (!unloadUnsafe) return;
        const guard = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', guard);
        return () => window.removeEventListener('beforeunload', guard);
    }, [unloadUnsafe]);

    if (resolvingId || loading) {
        return <Page><LoadingView message="Loading quiz attempt…" /></Page>;
    }

    if (loadErrorStatus === 400) {
        return (
            <Page>
                <SystemStateView icon="alert" title="Invalid attempt link" message="We can't open this attempt from this link."
                    actions={<Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}`} variant="contained">Back to quiz</Button>} />
            </Page>
        );
    }

    if (loadErrorStatus === 403 || saveState === 'No access' && loadErrorStatus !== 404) {
        return (
            <Page>
                <SystemStateView icon="lock" title="Access denied" message="You no longer have access to this quiz."
                    actions={<Button component={Link} to={`/courses/${encodeURIComponent(courseId)}`} variant="contained">Back to course</Button>} />
            </Page>
        );
    }

    if (loadErrorStatus === 404) {
        return (
            <Page>
                <SystemStateView icon="search" title="Attempt not available" message="This attempt isn't available. The quiz may have been hidden, or the link may be wrong."
                    actions={<Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/assessments`} variant="contained">Back to assessments</Button>} />
            </Page>
        );
    }

    if (loadErrorMessage || !attempt) {
        return <Page><ErrorView headingLevel="h1" title="We couldn't load this attempt" message={loadErrorMessage ?? 'Please try again.'} onRetry={retryLoad} /></Page>;
    }

    const questions = attempt.questions.slice().sort((a, b) => a.position - b.position);
    const currentQ = questions[currentIndex];
    const totalSeconds = Math.max(1, Math.ceil((new Date(attempt.expiresAt).getTime() - new Date(attempt.startedAt).getTime()) / 1000));
    const locked = saveState === 'Time is up' || submitting;
    const canSubmit = (saveState === 'Saved' || saveState === 'Pending' || saveState === 'Saving') && !submitting;

    const answeredCount = questions.filter((q) => (localAnswers[q.questionId] ?? []).some(Boolean)).length;

    const saveLineMap: Record<SaveMachineState, string> = {
        Saved: 'All answers saved',
        Pending: 'Unsaved changes',
        Saving: 'Saving…',
        Checking: 'Checking your saved answers…',
        'Check failed': "We couldn't check your saved answers.",
        Reconcile: 'Your answers differ from the server.',
        'Time is up': 'Time is up.',
        'No access': 'No access.',
    };

    const toQuestionView = (q: typeof currentQ): QuestionView => ({
        id: q.questionId,
        position: currentIndex + 1,
        kind: q.kind,
        prompt: q.prompt,
        options: q.options.map((label, idx) => ({ id: String(idx), label })),
    });

    const selectedIndices = (localAnswers[currentQ?.questionId] ?? [])
        .map((val, idx) => (val ? String(idx) : null))
        .filter((v): v is string => v !== null);

    const handleSelectOption = (optionIds: string[]) => {
        const mask = currentQ.options.map((_, idx) => optionIds.includes(String(idx)));
        setAnswer(currentQ.questionId, mask);
    };

    const goQuestion = (idx: number) => {
        if (idx < 0 || idx >= questions.length) return;
        flushSavePoint(); questionNavFocus.current = true; setCurrentIndex(idx);
    };

    return (
        <Box sx={{ minHeight: '100dvh', bgcolor: roles.bg.frame, display: 'flex', flexDirection: 'column' }}>
            <Box component="header" ref={stickyHeader} data-sticky-header sx={{ position: 'sticky', top: 0, zIndex: 'appBar', bgcolor: roles.bg.frame, color: roles.text.onChrome, '&& :focus-visible:not([tabindex="-1"]), && .Mui-focusVisible': focusRingOnChrome }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, sm: 2 }, minHeight: { xs: 64, sm: 72 }, px: { xs: 1.5, sm: 3 }, flexWrap: 'wrap', py: { xs: 1, sm: 0 } }}>
                    <IconButton aria-label="Leave quiz" onClick={() => setDialog('leave')} sx={{ color: roles.text.onChrome, '&:hover': { bgcolor: roles.chrome.raised } }}>
                        <PresentationIcon name="close" />
                    </IconButton>
                    <ThemeControl />
                    <Typography component="p" sx={{ display: { xs: 'none', sm: 'block' }, fontWeight: 600, fontSize: '1rem', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: { sm: '1 1 auto', md: '0 1 auto' } }}>
                        {cachedQuizSummary(auth.generation, courseId, quizId)?.title ?? `Attempt ${attempt.attemptNumber}`}
                    </Typography>
                    <Typography component="p" className="cm-tabular" sx={{ color: roles.text.onChromeMuted, flex: 1, textAlign: 'center', display: { xs: 'none', md: 'block' } }}>
                        Question {currentIndex + 1} of {questions.length}
                    </Typography>
                    <Box sx={{ display: 'contents', '& > *': { ml: { xs: 'auto', sm: 0 } } }}>
                        <QuizTimer remainingSeconds={saveState === 'Time is up' ? 0 : remainingSeconds} totalSeconds={totalSeconds} />
                    </Box>
                    <Button variant="contained" color="onChrome" size="small" onClick={() => setDialog('submit')} disabled={!canSubmit}>
                        {submitting ? 'Submitting…' : 'Submit quiz'}
                    </Button>
                </Box>
            </Box>

            <Box sx={{ display: { md: 'none' }, bgcolor: roles.bg.canvas, px: 2, py: 1.5 }}>
                <Typography sx={{ overflowWrap: 'anywhere' }}>{cachedQuizSummary(auth.generation, courseId, quizId)?.title ?? `Attempt ${attempt.attemptNumber}`} · Question {currentIndex + 1} of {questions.length}</Typography>
                <Box component="nav" aria-label="Questions" sx={{ display: 'flex', overflowX: 'auto', gap: 1, py: 1 }}>
                    {questions.map((q, idx) => <Button key={q.questionId} aria-current={idx === currentIndex ? 'step' : undefined} aria-label={`Question ${idx + 1}, ${(localAnswers[q.questionId] ?? []).some(Boolean) ? 'answered' : 'not answered'}${differingIds.includes(q.questionId) ? ', answers differ' : ''}`} onClick={() => goQuestion(idx)} sx={{ minWidth: 44, height: 44, borderRadius: '50%' }} variant={(localAnswers[q.questionId] ?? []).some(Boolean) ? 'contained' : 'outlined'}>{idx + 1}</Button>)}
                </Box>
                <Typography variant="caption" role="status">{answeredCount} of {questions.length} answered · {saveLineMap[saveState]}</Typography>
            </Box>
            <Box ref={questionFrame} sx={{ flex: 1, bgcolor: roles.bg.canvas, mx: { md: 1 }, mb: { md: 1 }, borderRadius: { md: `${radius.xl}px` }, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 300px' } }}>
                <Box sx={{ px: { xs: 2, sm: 4, lg: 6 }, py: { xs: 3, md: 6 }, maxWidth: 820, width: '100%', mx: 'auto', boxSizing: 'border-box' }}>
                    <Typography variant="h1" className="cm-visually-hidden">Quiz Attempt {attempt.attemptNumber}</Typography>

                    {(location.state as { existingAttempt?: boolean } | null)?.existingAttempt && <Alert severity="info" sx={{ mb: 2 }}>You already had an attempt in progress. Its timer kept running.</Alert>}
                    {saveState === 'Time is up' && (
                        <Alert severity="warning" role="status" sx={{ mb: 3 }} action={
                            <Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/attempts/${encodeURIComponent(attempt.attemptId)}?quizId=${encodeURIComponent(quizId)}`} size="small" color="inherit">
                                View result
                            </Button>
                        }>
                            Time is up. Your last saved answers will be submitted automatically. {dirty && "Answers that weren't saved before time ran out can't be included."}
                        </Alert>
                    )}

                    {saveState === 'Check failed' && (
                        <Alert severity="error" sx={{ mb: 3 }} action={<Button size="small" color="inherit" onClick={() => void checkAgain()}>Check again</Button>}>
                            We couldn't check your saved answers. Your answers are still on this page, but they haven't been saved.
                        </Alert>
                    )}

                    {saveState === 'Reconcile' && (
                        <Alert severity="info" sx={{ mb: 3, flexWrap: { xs: 'wrap', sm: 'nowrap' },
                            '& .MuiAlert-message': { flex: '1 1 0', minWidth: 0 },
                            '& .MuiAlert-action': { flexBasis: { xs: '100%', sm: 'auto' }, ml: { xs: 0, sm: 'auto' }, pl: { xs: 0, sm: 2 } },
                        }} action={
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                <Button size="small" onClick={reconcileUseServer}>Use saved answers</Button>
                                <Button size="small" variant="contained" onClick={reconcileUseLocal}>Save my answers</Button>
                            </Box>
                        }>
                            Your answers on this page differ from the answers saved for this attempt.
                        </Alert>
                    )}

                    {submitError && <Alert severity="error" sx={{ mb: 3 }}>{submitError}</Alert>}

                    {currentQ && (
                        <QuestionRenderer
                            key={currentQ.questionId}
                            question={toQuestionView(currentQ)}
                            total={questions.length}
                            selected={selectedIndices}
                            onChange={handleSelectOption}
                            disabled={locked}
                        />
                    )}

                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mt: 4 }}>
                        <Button variant="outlined" onClick={() => goQuestion(currentIndex - 1)} disabled={currentIndex === 0 || locked} startIcon={<PresentationIcon name="arrow-left" />}>
                            Previous
                        </Button>
                        <Typography role="status" variant="caption" sx={{ color: 'text.secondary', order: { xs: 3, sm: 0 }, flexBasis: { xs: '100%', sm: 'auto' }, textAlign: 'center' }}>
                            {saveLineMap[saveState]}
                        </Typography>
                        {currentIndex < questions.length - 1 ? (
                            <Button variant="contained" onClick={() => goQuestion(currentIndex + 1)} disabled={locked} endIcon={<PresentationIcon name="arrow-right" />}>
                                Next
                            </Button>
                        ) : (
                            <Button variant="contained" onClick={() => setDialog('submit')} disabled={!canSubmit}>
                                Submit quiz
                            </Button>
                        )}
                    </Box>
                </Box>

                <Box component="aside" aria-label="Question navigator" sx={{ display: { xs: 'none', md: 'block' }, bgcolor: roles.bg.fill, px: 3, py: 6, borderRadius: { md: `0 ${radius.xl}px ${radius.xl}px 0` } }}>
                    <Typography component="h2" variant="h4" sx={{ mb: 2 }}>Questions</Typography>
                    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        {questions.map((q, idx) => {
                            const done = (localAnswers[q.questionId] ?? []).some(Boolean);
                            const isCur = idx === currentIndex;
                            const diff = differingIds.includes(q.questionId);
                            return (
                                <Box component="li" key={q.questionId}>
                                    <ButtonBase
                                        onClick={() => goQuestion(idx)}
                                        aria-label={`Question ${idx + 1}, ${done ? 'answered' : 'not answered'}${diff ? ', answers differ' : ''}`}
                                        aria-current={isCur ? 'step' : undefined}
                                        sx={{
                                            width: 44, height: 44, borderRadius: '50%', fontWeight: 600, fontSize: '0.9375rem',
                                            bgcolor: done ? control.primary : roles.bg.surface,
                                            color: done ? roles.control.primary.text : roles.text.primary,
                                            '@media (hover: hover) and (pointer: fine)': { '&:hover': { bgcolor: done ? control.primaryHover : roles.bg.hover } },
                                            border: diff ? `2px solid ${roles.tone.butter.strong}` : done ? 0 : `1.5px solid ${roles.line.strong}`,
                                            boxShadow: isCur ? `0 0 0 3px ${roles.bg.canvas}, 0 0 0 5px ${roles.accent.progress}` : 'none',
                                        }}
                                    >
                                        {idx + 1}
                                    </ButtonBase>
                                </Box>
                            );
                        })}
                    </Box>
                    <Typography variant="body2" sx={{ mt: 2, color: 'text.secondary' }}>{answeredCount} of {questions.length} answered</Typography>
                    <Typography role="status" variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
                        {submitting && <CircularProgress size={12} sx={{ mr: 1 }} />}
                        {saveLineMap[saveState]}
                    </Typography>
                </Box>
            </Box>

            <ConfirmDialog
                open={dialog === 'submit'}
                title="Submit quiz?"
                message={`You answered ${answeredCount} of ${questions.length}. Unanswered questions score zero.`}
                confirmLabel="Submit quiz"
                cancelLabel="Keep answering"
                onCancel={() => setDialog(null)}
                onConfirm={() => {
                    setDialog(null);
                    void submit();
                }}
            />
            <ConfirmDialog
                open={dialog === 'leave'}
                title="Leave the quiz?"
                message="The timer keeps running. Answers that aren't saved stay in this tab until you return or close it."
                confirmLabel="Leave quiz"
                cancelLabel="Stay"
                isDestructive
                onCancel={() => setDialog(null)}
                onConfirm={() => {
                    flushSavePoint();
                    setDialog(null);
                    navigate(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}`);
                }}
            />
        </Box>
    );
}

interface PlacementGuidance { placementOffered: boolean; placementQuizId: string | null }
interface DiagnosticRead { quizId: string | null; latest: B3AttemptSummary | null; historyFailed: boolean; withdrawn: boolean }
type DiagnosticRecovery = { kind: 'refused' | 'unknown'; quizId: string } | null;
const NO_LONGER_AVAILABLE = 'The placement diagnostic is no longer available.';

/**
 * S9 placement diagnostic intro (FE09 slice consumed by the FE12 offer; CT25, D12-1). The Quiz is the
 * server-chosen `placementQuizId`; the newest history row decides Resume (a read, never a start),
 * the overdue notice or Start. Skip saves nothing. Attempt, submission and result reuse FE10.
 */
export function LiveDiagnosticPage({ courseId, readGuidance }: { courseId: string; readGuidance: (course: string, options: QuizRequestOptions) => Promise<PlacementGuidance> }) {
    const auth = useAuth(), navigate = useNavigate(), generation = auth.generation, isCurrent = auth.isCurrent, lifetime = auth.sessionSignal;
    const coursePath = `/courses/${encodeURIComponent(courseId)}`, pathHref = `${coursePath}/learn`, mapHref = `${coursePath}/mastery`;
    const [revision, reload] = useState(0);
    const [read, setRead] = useState<{ revision: number; value: DiagnosticRead | null; error: unknown }>({ revision: -1, value: null, error: null });
    const [startError, setStartError] = useState<string | null>(null);
    const [starting, setStarting] = useState(false);
    const [recovery, setRecovery] = useState<DiagnosticRecovery>(null);
    const startLock = useRef(false), mounted = useRef(false);
    async function rememberAttemptedPlacement(quizId: string) {
        // The attempt already exists and freezes its Quiz definition. Confirmation belongs
        // to this session/document, so normal navigation must neither await nor discard it.
        const current = () => !lifetime?.aborted && isCurrent(generation);
        try {
            const options = { signal: lifetime, isCurrent: current };
            const confirmed = await readGuidance(courseId, options);
            if (current() && confirmed.placementOffered && confirmed.placementQuizId?.toLowerCase() === quizId.toLowerCase()) {
                rememberPlacementQuiz(generation, courseId, quizId, lifetime);
            }
        } catch { /* Optional display evidence: preserve authoritative attempt/result recovery. */ }
    }
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    useEffect(() => {
        const controller = new AbortController();
        const current = () => !controller.signal.aborted && isCurrent(generation);
        const options = { signal: controller.signal, isCurrent: current };
        const load = async (): Promise<DiagnosticRead> => {
            const guidance = await readGuidance(courseId, options);
            const quizId = guidance.placementOffered ? guidance.placementQuizId : null;
            if (!quizId) return { quizId: null, latest: null, historyFailed: false, withdrawn: false };
            try {
                const history = await listAttemptHistory(courseId, quizId, 0, 1, options);
                // A never-attempted Quiz can still be hidden and change kind. Once an attempt
                // exists its definition is frozen (CT23); confirm the placement identity after
                // that read, rather than retaining an offer that may predate an edit.
                if (history.content.length && current()) void rememberAttemptedPlacement(quizId);
                return { quizId, latest: history.content[0] ?? null, historyFailed: false, withdrawn: false };
            } catch (error) {
                // The offered Quiz disappeared between the two reads; membership refusals stay page errors.
                if (error instanceof ApiError && error.status === 404) return { quizId: null, latest: null, historyFailed: false, withdrawn: true };
                if (error instanceof ApiError && (error.status === 403 || error.kind === 'cancelled')) throw error;
                // An initial failed history read keeps Start (CT25.binding); recovery gates it below.
                return { quizId, latest: null, historyFailed: true, withdrawn: false };
            }
        };
        load().then((value) => {
            if (!current()) return;
            setRead({ revision, value, error: null });
            setRecovery(previous => {
                // A new server-chosen Quiz is a new offer. An unchanged refused offer cannot
                // prove that retrying Start is safe, even when its history is empty.
                if (value.quizId && previous?.quizId !== value.quizId.toLowerCase()) return null;
                return previous?.kind === 'unknown' && !value.historyFailed ? null : previous;
            });
            if (!value.historyFailed) setStartError(null);
        })
            .catch((error: unknown) => { if (current()) setRead({ revision, value: null, error }); });
        return () => controller.abort();
    }, [courseId, generation, revision, readGuidance, isCurrent, lifetime]);

    if (read.revision !== revision) return <Page><LoadingView message="Loading the placement diagnostic…" /></Page>;
    const { value, error } = read;
    if (error instanceof ApiError && error.status === 403) return <Page><SystemStateView icon="lock" title="Join this course to take the placement diagnostic" message="Your course membership is required."
        actions={<Button component={Link} to={coursePath} variant="contained">View course details</Button>} /></Page>;
    if (error instanceof ApiError && error.status === 404) return <Page><SystemStateView icon="search" title="Course not available" message="This course doesn't exist or isn't published."
        actions={<Button component={Link} to="/courses" variant="contained">Back to catalogue</Button>} /></Page>;
    if (error || !value) return <Page><ErrorView headingLevel="h1" title="Couldn't load the placement diagnostic" message="Please try again." onRetry={() => reload((n) => n + 1)} /></Page>;
    if (!value.quizId) return <Page><SystemStateView icon="quiz" title={recovery?.kind === 'refused' || value.withdrawn ? NO_LONGER_AVAILABLE : "The placement diagnostic isn't available for you in this course."}
        message="You can follow the lessons in course order."
        actions={<><Button component={Link} to={pathHref} variant="contained">Back to course</Button>
            {isDestinationLive(mapHref, 'Learner') && <Button component={Link} to={mapHref} variant="outlined">Open Mastery Map</Button>}</>} /></Page>;

    const quizId = value.quizId, latest = value.latest;
    const refused = recovery?.kind === 'refused' && recovery.quizId === quizId.toLowerCase();
    const attemptHref = (attemptId: string) => `${coursePath}/quizzes/${encodeURIComponent(quizId)}/attempt?attemptId=${encodeURIComponent(attemptId)}`;
    const start = async () => {
        if (startLock.current || recovery) return;
        startLock.current = true;
        const current = () => mounted.current && isCurrent(generation);
        setStarting(true); setStartError(null);
        try {
            const started = await startQuizAttempt(courseId, quizId, { isCurrent: current });
            if (!current()) return;
            // Display evidence must never consume the running attempt's answering time.
            void rememberAttemptedPlacement(quizId);
            navigate(attemptHref(started.attemptId), { state: { existingAttempt: started.startStatus === 200 } });
        } catch (err: unknown) {
            if (!current()) return;
            if (err instanceof ApiError && (err.status === 404 || err.status === 409)) { setRecovery({ kind: 'refused', quizId: quizId.toLowerCase() }); reload((n) => n + 1); }
            else if (err instanceof ApiError && err.status === 403) reload((n) => n + 1);
            else if (err instanceof ApiError && err.status === 400) setStartError('Please check the diagnostic link.');
            else { setRecovery({ kind: 'unknown', quizId: quizId.toLowerCase() }); setStartError("We couldn't confirm whether the diagnostic started. Check below before starting again."); reload((n) => n + 1); }
        } finally {
            startLock.current = false;
            if (current()) setStarting(false);
        }
    };
    return <Page width="form">
        <PageHeader title="Placement diagnostic" back={{ label: 'Course path', href: pathHref }} />
        <Tile padding={{ xs: 3, sm: 4 }} sx={{ maxWidth: 720 }}>
            <Typography sx={{ maxWidth: '65ch' }}>Answer a short quiz so CodeMastery can mark the skills you already know. Lessons that only cover those skills will count as complete. You can take it once.</Typography>
            {refused && !latest && <Alert severity="info" sx={{ mt: 3 }} action={<Button size="small" onClick={() => reload((n) => n + 1)}>Check again</Button>}>{NO_LONGER_AVAILABLE}</Alert>}
            {startError && <Alert severity="error" sx={{ mt: 3 }}>{startError}</Alert>}
            {value.historyFailed && <Alert severity="warning" sx={{ mt: 3 }} action={<Button size="small" disabled={starting} onClick={() => reload((n) => n + 1)}>Try again</Button>}>
                {recovery ? "We couldn't check for a diagnostic in progress. Check again before continuing." : "We couldn't check for a diagnostic in progress. Starting reopens one that's already in progress."}
            </Alert>}
            {latest?.status === 'overdue' && <Alert severity="warning" sx={{ mt: 3 }} action={<Button size="small" onClick={() => reload((n) => n + 1)}>Check again</Button>}>
                Your diagnostic is being submitted because time ran out.
            </Alert>}
            {latest?.status === 'submitted' && <Alert severity="info" sx={{ mt: 3 }}>You've completed the placement diagnostic.</Alert>}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mt: 3 }}>
                {latest?.status === 'active'
                    ? <Button component={Link} to={attemptHref(latest.attemptId)} variant="contained">Resume diagnostic</Button>
                    : latest?.status === 'submitted'
                        ? <Button component={Link} to={`${coursePath}/attempts/${encodeURIComponent(latest.attemptId)}?quizId=${encodeURIComponent(quizId)}`} variant="contained">View diagnostic result</Button>
                        : latest?.status !== 'overdue' && !refused && <Button variant="contained" onClick={() => { void start(); }} disabled={starting || recovery?.kind === 'unknown'}>{starting ? 'Starting…' : 'Start diagnostic'}</Button>}
                <Button component={Link} to={pathHref} variant="text" disabled={starting} onClick={(event) => { if (startLock.current) event.preventDefault(); }}>Skip and start from the beginning</Button>
            </Box>
        </Tile>
    </Page>;
}
