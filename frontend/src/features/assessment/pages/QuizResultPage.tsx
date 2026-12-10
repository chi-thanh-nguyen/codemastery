import { cachedQuizSummary } from '../hooks/useQuizSummary';
import { isDestinationLive } from '../../../routes/routePaths';
import type { QuizRequestOptions } from '../api/quizApi';
import type { ReactNode } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { Page } from '../../../layouts/DashboardLayout';
import { PageHeader, useCrumbLink } from '../../../shared/components/PageHeader';
import type { Crumb } from '../../../shared/components/PageHeader';
import { StatGroup, StatTile, Tile } from '../../../shared/components/Tile';
import { MasteryTag, StatusPill } from '../../../shared/components/StatusPill';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import { CodeBlock } from '../../../shared/components/CodeBlock';
import type { ReviewItemView, SkillChangeView } from '../types/assessmentTypes';
import { radius, roles } from '../../../app/theme/theme';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert } from '@mui/material';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ErrorView, LoadingView, SystemStateView } from '../../../shared/components/StatusViews';
import { useAuth } from '../../auth/hooks/useAuth';
import { readAttemptResult } from '../api/quizApi';
import { quizKindLabel } from '../types/assessmentTypes';
import type { B3AttemptResult } from '../types/assessmentTypes';
import { ApiError } from '../../../shared/types/apiTypes';

export interface QuizResultPageProps {
    quizTitle: string;
    kindLabel: string;
    score: number;
    correct: number;
    total: number;
    attemptNumber: number;
    submittedAtLabel: string;
    review: ReviewItemView[];
    /** Only when the owning contract returns them; never computed in the client. */
    skillChanges?: SkillChangeView[];
    recommendation?: ReactNode;
    onBack: () => void;
    onHistory?: () => void;
    onOpenMap?: () => void;
    courseHref?: string;
    historyHref?: string;
    mapHref?: string;
    back?: Crumb;
    notice?: ReactNode;
}

/** S12 Quiz result: score, per-question correctness, skill changes and the next step (US-05/US-07). */
export function QuizResultPage({ quizTitle, kindLabel, score, correct, total, attemptNumber, submittedAtLabel, review, skillChanges, recommendation, onBack, onHistory, onOpenMap, courseHref, historyHref, mapHref, back, notice }: QuizResultPageProps) {
    const courseLink = useCrumbLink(courseHref ? { label: 'Back to course', href: courseHref, onClick: onBack } : undefined);
    const historyLink = useCrumbLink(historyHref ? { label: 'Attempt history', href: historyHref, onClick: onHistory } : undefined);
    const mapLink = useCrumbLink(mapHref ? { label: 'Open Mastery Map', href: mapHref, onClick: onOpenMap } : undefined);
    return <Page width="reading">
        <PageHeader title={quizTitle} subtitle={`${kindLabel} · Submitted ${submittedAtLabel}`} back={back}
            actions={<>{onHistory && (historyLink ? <Button component="a" variant="outlined" href={historyLink.href} onClick={historyLink.onClick}>Attempt history</Button> : <Button variant="outlined" onClick={onHistory}>Attempt history</Button>)}
                {courseLink ? <Button component="a" variant="contained" href={courseLink.href} onClick={courseLink.onClick}>Back to course</Button> : <Button variant="contained" onClick={onBack}>Back to course</Button>}</>} />
        {notice}
        <Box sx={{ mb: 5 }}><StatGroup label="Result">
            <StatTile value={<>{score}<Box component="span" sx={{ fontSize: '1.5rem' }}>%</Box></>} label="Score" tone="sky" />
            <StatTile value={`${correct}/${total}`} label="Correct" tone="mint" />
            <StatTile value={attemptNumber} label="Attempt" tone="white" />
        </StatGroup></Box>
        {skillChanges && skillChanges.length > 0 && <Box component="section" aria-labelledby="result-skills" sx={{ mb: 5 }}>
            <Typography id="result-skills" variant="h2" sx={{ mb: 2 }}>Skills updated</Typography>
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px`, overflow: 'hidden' }}>
                {skillChanges.map((change) => <Box component="li" key={change.skillId} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, px: 3, py: 2, borderBottom: `1px solid ${roles.line.hairline}`, '&:last-child': { borderBottom: 0 } }}>
                    <Typography sx={{ fontWeight: 600, flex: '1 1 160px' }}>{change.name}</Typography>
                    <MasteryTag state={change.before} /><PresentationIcon name="arrow-right" aria-label="changed to" sx={{ fontSize: 18, color: 'text.secondary' }} /><MasteryTag state={change.after} />
                </Box>)}
            </Box>
            {onOpenMap && (mapLink ? <Button component="a" variant="text" sx={{ mt: 1.5 }} href={mapLink.href} onClick={mapLink.onClick} endIcon={<PresentationIcon name="arrow-right" />}>Open Mastery Map</Button>
                : <Button variant="text" sx={{ mt: 1.5 }} onClick={onOpenMap} endIcon={<PresentationIcon name="arrow-right" />}>Open Mastery Map</Button>)}
        </Box>}
        {recommendation && <Box component="section" aria-labelledby="result-next" sx={{ mb: 5, maxWidth: 560 }}>
            <Typography id="result-next" variant="h2" sx={{ mb: 2 }}>Next step</Typography>{recommendation}
        </Box>}
        <Box component="section" aria-labelledby="result-review">
            <Typography id="result-review" variant="h2" sx={{ mb: 2 }}>Question review</Typography>
            <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}>
                {review.map((item) => <Tile key={item.questionId} component="li">
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap', justifyContent: 'space-between' }}>
                        <Box sx={{ minWidth: 0, flex: '1 1 320px' }}>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>Question {item.position}</Typography>
                            <Typography variant="h4" component="h3" sx={{ mt: .5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.prompt}</Typography>
                        </Box>
                        <StatusPill size="tag" tone={item.correct ? 'mint' : 'rose'} icon={item.correct ? 'check-circle' : 'alert-circle'}>{item.correct ? 'Correct' : 'Incorrect'}</StatusPill>
                    </Box>
                    {item.code && <CodeBlock code={item.code} />}
                    <Typography variant="body2" sx={{ mt: 1.5, maxWidth: '70ch', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><Box component="span" sx={{ color: 'text.secondary' }}>Your answer: </Box>{item.selectedLabels.length ? item.selectedLabels.join(', ') : 'Not answered'}</Typography>
                    {item.correctLabels && !item.correct && <Typography variant="body2" sx={{ mt: .5, maxWidth: '70ch', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><Box component="span" sx={{ color: 'text.secondary' }}>Correct answer: </Box>{item.correctLabels.join(', ')}</Typography>}
                </Tile>)}
            </Box>
        </Box>
    </Page>;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * S9 handoff without a lookup: placement Quiz identities that this session read from authoritative
 * CT33 guidance (`placementQuizId`) confirmed after an attempt exists and freezes its Quiz kind.
 * Document memory only, scoped to session generation and course,
 * purged when the session ends. A new document holds nothing, so S12 then keeps its generic handoff.
 */
const placementQuizzes = new Map<string, Set<string>>();
const placementListeners = new Set<() => void>();
const notifyPlacement = () => placementListeners.forEach(listener => listener());
const subscribePlacement = (listener: () => void) => {
    placementListeners.add(listener);
    return () => { placementListeners.delete(listener); };
};
const placementKey = (generation: number, course: string) => `${generation}|${course.toLowerCase()}`;
export function rememberPlacementQuiz(generation: number, course: string, quiz: string, lifetime?: AbortSignal) {
    if (lifetime?.aborted) return;
    const key = placementKey(generation, course);
    let quizzes = placementQuizzes.get(key);
    if (!quizzes) {
        quizzes = new Set(); placementQuizzes.set(key, quizzes);
        lifetime?.addEventListener('abort', () => { placementQuizzes.delete(key); notifyPlacement(); }, { once: true });
    }
    if (!quizzes.has(quiz.toLowerCase())) {
        quizzes.add(quiz.toLowerCase());
        notifyPlacement();
    }
}

/** Live S12 Quiz Result: reads `?quizId=`, displays own selections + correctness only (answer keys withheld per ADR007 §11). */
interface ResultGuidance { adaptiveEnabled: boolean; currentRecommendation: { type: 'continue' | 'remedial'; targetLessonId: string; reason: string; targetCompleted: boolean } | null }
export function LiveQuizResultPage({ courseId, attemptId, readGuidance, onResultRead }: { courseId: string; attemptId: string; readGuidance: (course: string, options: QuizRequestOptions) => Promise<ResultGuidance>; onResultRead?: () => void }) {
    const auth = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const quizId = searchParams.get('quizId');
    // A non-blocking S9 confirmation may finish after this result has already rendered.
    const rememberedPlacement = useSyncExternalStore(subscribePlacement,
        () => !!quizId && (placementQuizzes.get(placementKey(auth.generation, courseId))?.has(quizId.toLowerCase()) ?? false));
    const navState = location.state as { discardedNotice?: boolean; quizTitle?: string } | null;

    const [guidance, setGuidance] = useState<ResultGuidance | null>(null);
    const [guidanceError, setGuidanceError] = useState(false);
    const [guidanceRevision, retryGuidance] = useState(0);
    const [result, setResult] = useState<B3AttemptResult | null>(null);
    const [loading, setLoading] = useState(true);
    const [errorStatus, setErrorStatus] = useState<number | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [revision, retry] = useState(0);

    const validQuizId = quizId && uuidPattern.test(quizId) && uuidPattern.test(courseId) && uuidPattern.test(attemptId) ? quizId : null;

    useEffect(() => {
        if (!validQuizId) {
            setLoading(false);
            return;
        }
        let alive = true;
        const controller = new AbortController();
        const gen = auth.generation;
        setLoading(true);
        setErrorStatus(null);
        setErrorMessage(null);

        readAttemptResult(courseId, validQuizId, attemptId, {
            signal: controller.signal,
            isCurrent: () => alive && auth.isCurrent(gen),
        })
            .then((res) => {
                if (alive && auth.isCurrent(gen)) { setResult(res); onResultRead?.(); }
            })
            .catch((err: unknown) => {
                if (!alive || !auth.isCurrent(gen) || (err instanceof ApiError && err.kind === 'cancelled')) return;
                if (err instanceof ApiError) {
                    setErrorStatus(err.status ?? null);
                    setErrorMessage(err.message);
                } else {
                    setErrorMessage("Couldn't load this result.");
                }
            })
            .finally(() => {
                if (alive && auth.isCurrent(gen)) setLoading(false);
            });

        return () => {
            alive = false;
            controller.abort();
        };
    }, [courseId, validQuizId, attemptId, auth.generation, revision]);

    useEffect(() => {
        if (!result) return;
        let active = true; const controller = new AbortController(), generation = auth.generation;
        setGuidance(null); setGuidanceError(false);
        readGuidance(courseId, { signal: controller.signal, isCurrent: () => active && auth.isCurrent(generation) }).then(value => {
            if (active && auth.isCurrent(generation)) setGuidance(value);
        }).catch(() => { if (active && auth.isCurrent(generation)) setGuidanceError(true); });
        return () => { active = false; controller.abort(); };
    }, [result, courseId, auth.generation, guidanceRevision, readGuidance]);

    if (!validQuizId) {
        return (
            <Page>
                <SystemStateView
                    icon="search"
                    title="We can't show this result from this link"
                    message="This link is missing a valid quiz or attempt identifier."
                    actions={
                        <Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/assessments`} variant="contained">
                            Go to assessments
                        </Button>
                    }
                />
            </Page>
        );
    }

    if (loading) return <Page><LoadingView message="Loading quiz result…" /></Page>;

    if (errorStatus === 409) {
        return (
            <Page>
                <SystemStateView
                    icon="clock"
                    title="Result not ready yet"
                    message="Your result isn't ready yet. Try again in a moment."
                    actions={
                        <Box sx={{ display: 'flex', gap: 1.5 }}>
                            <Button variant="outlined" onClick={() => retry((r) => r + 1)}>Try again</Button>
                            <Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(validQuizId)}/attempt?attemptId=${encodeURIComponent(attemptId)}`} variant="contained">
                                Back to attempt
                            </Button>
                        </Box>
                    }
                />
            </Page>
        );
    }

    if (errorStatus === 403) return <Page><SystemStateView icon="lock" title="Access denied" message="Rejoin this course to see your results." actions={<Button component={Link} to={`/courses/${encodeURIComponent(courseId)}`}>Back to course</Button>} /></Page>;

    if (errorStatus === 404) {
        return (
            <Page>
                <SystemStateView
                    icon="search"
                    title="Result not available"
                    message="This attempt doesn't exist or isn't available."
                    actions={<Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/assessments`} variant="contained">Go to assessments</Button>}
                />
            </Page>
        );
    }

    if (errorMessage || !result) {
        return <Page><ErrorView headingLevel="h1" title="Couldn't load result" message={errorMessage ?? 'Please try again.'} onRetry={() => retry((r) => r + 1)} /></Page>;
    }

    const autoSubmitted = result.submittedAt === result.expiresAt;
    // S12 starts no list lookup: kind/title come only from a summary already held in this document.
    const summary = cachedQuizSummary(auth.generation, courseId, validQuizId);
    const diagnostic = summary ? summary.kind === 'diagnostic' : rememberedPlacement;
    const mapPath = `/courses/${encodeURIComponent(courseId)}/mastery`;
    const rec = guidance?.currentRecommendation;
    const lessonPath = rec ? `/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(rec.targetLessonId)}` : '';
    const recommendation = <Box>
        {guidanceError ? <Alert severity="warning" action={<Button onClick={() => retryGuidance(n => n + 1)}>Try again</Button>}>Couldn't load adaptive guidance.</Alert> : !guidance ? <Typography role="status">Loading next step…</Typography> : !guidance.adaptiveEnabled ? <Typography>Adaptive guidance is off for this course. Follow the lessons in order.</Typography> : rec ? <><Typography variant="h3">{rec.type === 'remedial' ? 'Recommended review' : 'Continue learning'}</Typography><Typography sx={{ whiteSpace: 'pre-wrap' }}>{rec.reason}</Typography>{rec.targetCompleted && <Typography>You've completed this lesson. Reviewing it again is still recommended.</Typography>}{isDestinationLive(lessonPath, 'Learner') && <Button component={Link} to={lessonPath}>Open lesson</Button>}</> : <Typography>No current recommendation.</Typography>}
        {/* S9: a diagnostic result leads with the map, where the covered skills now have states. */}
        {isDestinationLive(mapPath, 'Learner') ? <Button component={Link} to={mapPath} variant={diagnostic ? 'contained' : undefined}>{diagnostic ? 'See your Mastery Map' : 'Open Mastery Map'}</Button> : <Typography variant="body2" sx={{ mt: 2 }}>Mastery Map is not available yet.</Typography>}
    </Box>;
    const correctCount = result.answers.filter((a) => a.correct).length;
    const reviewItems: ReviewItemView[] = result.answers
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((ans, index) => ({
            questionId: ans.questionId,
            position: index + 1,
            prompt: ans.prompt,
            selectedLabels: ans.options.filter((_, idx) => ans.selectedOptions[idx]),
            correct: ans.correct,
        }));

    const notice = (
        <>
            {navState?.discardedNotice && (
                <Alert severity="info" sx={{ mb: 2 }}>
                    This attempt was already submitted, so answers on this page that weren't saved couldn't be included.
                </Alert>
            )}
            {autoSubmitted && (
                <Alert severity="info" sx={{ mb: 2 }}>
                    Submitted automatically when time ran out.
                </Alert>
            )}
            <Typography variant="caption" sx={{ display: 'block', mb: 3, color: 'text.secondary' }}>
                Mastery states reflect the latest submitted quiz evidence for each skill.
            </Typography>
        </>
    );

    return (
        <QuizResultPage
            quizTitle={summary?.title ?? 'Quiz result'}
            kindLabel={summary ? quizKindLabel[summary.kind] : 'Quiz'}
            recommendation={recommendation}
            score={result.scorePercentage}
            correct={correctCount}
            total={result.answers.length}
            attemptNumber={result.attemptNumber}
            submittedAtLabel={new Date(result.submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
            review={reviewItems}
            notice={notice}
            courseHref={`/courses/${encodeURIComponent(courseId)}/learn`}
            historyHref={`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(validQuizId)}/history`}
            onBack={() => navigate(`/courses/${encodeURIComponent(courseId)}/learn`)}
            onHistory={() => navigate(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(validQuizId)}/history`)}
            back={{ label: 'Assessments', href: `/courses/${encodeURIComponent(courseId)}/assessments`, contextual: true }}
        />
    );
}
