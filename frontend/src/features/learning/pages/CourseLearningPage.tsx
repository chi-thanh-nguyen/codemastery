import { useState, type ReactNode } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { Page } from '../../../layouts/DashboardLayout';
import { PageHeader } from '../../../shared/components/PageHeader';
import type { Crumb } from '../../../shared/components/PageHeader';
import { ViewRail } from '../../../shared/components/ViewRail';
import { GuidanceStack } from '../../../shared/components/GuidanceStack';
import type { GuidanceEntryData } from '../../../shared/components/GuidanceStack';
import { ProgressLine, StatGroup, StatTile } from '../../../shared/components/Tile';
import { StatusPill, MasteryTag, masteryOrder } from '../../../shared/components/StatusPill';
import type { MasteryState } from '../../../shared/components/StatusPill';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import { EmptyView } from '../../../shared/components/StatusViews';
import { CourseOutline } from '../components/CourseOutline';
import type { CourseProgressView, OutlineChapterView } from '../types/learningTypes';
import { Link, useNavigate } from 'react-router';
import type { LearningReaders } from '../hooks/useCourseLearning';
import { useCourseLearning } from '../hooks/useCourseLearning';
import { ErrorView, LoadingView, SystemStateView } from '../../../shared/components/StatusViews';
import { useEffect } from 'react';
import { getCourseAdaptiveGuidance, getLessonPracticeRecommendation } from '../api/learningApi';
import { PlacementPrompt } from '../../mastery/components/PlacementPrompt';
import type { AdaptiveGuidance, RecommendedPractice } from '../types/learningTypes';

export interface CourseLearningPageProps {
    courseTitle: string;
    primaryLabel?: string;
    projectionFeedback?: ReactNode;
    complete?: boolean;
    lessonHref?: (id: string) => string;
    chapters: OutlineChapterView[];
    progress?: CourseProgressView;
    view: 'path' | 'outline';
    onViewChange: (view: 'path' | 'outline') => void;
    onOpenLesson: (lessonId: string) => void;
    onResume?: () => void;
    hasResumePoint?: boolean;
    sectionNav?: ReactNode;
    /** Placement diagnostic offer (US-03), when applicable. */
    diagnostic?: ReactNode;
    guidance: GuidanceEntryData[];
    skillCounts?: Record<MasteryState, number>;
    onOpenMap?: () => void;
    back?: Crumb;
}

/** S7 Course workspace — canonical path with adaptive markers; recommendations never reorder it. */
export function CourseLearningPage({ courseTitle, chapters, progress, view, onViewChange, onOpenLesson, onResume, hasResumePoint, sectionNav, diagnostic, guidance, skillCounts, onOpenMap, back, primaryLabel, complete, lessonHref, projectionFeedback }: CourseLearningPageProps) {
    const aside = <Box sx={{ display: 'grid', gap: 4 }}>
        {projectionFeedback}
        {guidance.length > 0 && <GuidanceStack title="Up next" entries={guidance} titleId="course-up-next" />}
        {skillCounts && <Box component="section" aria-labelledby="course-skills-summary">
            <Typography id="course-skills-summary" component="h2" variant="h4" sx={{ mb: 1.5 }}>Your skills</Typography>
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1, mb: 2 }}>
                {masteryOrder.map((state) => <Box component="li" key={state} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <MasteryTag state={state} /><Typography className="cm-tabular" sx={{ fontWeight: 600 }}>{skillCounts[state]}</Typography>
                </Box>)}
            </Box>
            {onOpenMap && <Button variant="outlined" fullWidth onClick={onOpenMap} startIcon={<PresentationIcon name="map" />}>Open Mastery Map</Button>}
        </Box>}
    </Box>;
    return <Page aside={guidance.length || skillCounts || projectionFeedback ? aside : undefined} asideLabel="Up next and skills">
        <PageHeader title={courseTitle} back={back}
            meta={complete && <StatusPill tone="mint" icon="check-circle">Course completed</StatusPill>}
            actions={onResume && <Button variant="contained" onClick={onResume} startIcon={<PresentationIcon name="play" />}>{primaryLabel ?? (hasResumePoint ? 'Resume course' : 'Start course')}</Button>} />
        {sectionNav && <Box sx={{ mb: 4 }}>{sectionNav}</Box>}
        {complete && <Alert severity="success" sx={{ mb: 3 }}>You've completed every lesson in this course. <Box>Completing lessons doesn't change your skill mastery; quizzes do.</Box></Alert>}
        {diagnostic}
        {progress && <Box sx={{ mb: 5 }}>
            <Box sx={{ display: { xs: 'none', sm: 'block' }, mb: 2 }}>
                <StatGroup label="Course progress">
                    <StatTile value={progress.total} label="Lessons" tone="sky" />
                    <StatTile value={progress.completed} label="Completed" tone="mint" />
                    <StatTile value={progress.total - progress.completed} label="Remaining" tone="dashed" />
                </StatGroup>
            </Box>
            <ProgressLine completed={progress.completed} total={progress.total} percent={progress.percent} />
        </Box>}
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '52px minmax(0, 1fr)' }, alignItems: 'start' }}>
            <ViewRail label="Course view" value={view} onChange={onViewChange}
                options={[{ value: 'path', label: 'Path', icon: 'path' }, { value: 'outline', label: 'Outline', icon: 'list' }]} />
            <Box sx={{ minWidth: 0 }}>
                {chapters.every(ch => ch.lessons.length === 0) ? <EmptyView icon="book" title="No lessons published yet" message="Lessons will appear here in course order when the instructor publishes them." />
                    : <CourseOutline chapters={chapters} lessonHref={lessonHref} view={view} onOpenLesson={onOpenLesson} />}
            </Box>
        </Box>
    </Page>;
}

/** Live S7 Course Workspace (Path): connects CT22 progress, resume, canonical syllabus, and FE09 adaptive guidance. */
export function LiveCourseLearningPage({ courseId, readers }: { courseId: string; readers: LearningReaders }) {
    const navigate = useNavigate();
    const [view, setView] = useState<'path' | 'outline'>('path');
    const { course, progress, resume, loading, errorStatus, errorMessage, refresh, projection, projectionError, refreshProjection } = useCourseLearning(courseId, readers);

    const [guidance, setGuidance] = useState<AdaptiveGuidance | null>(null);
    const [practice, setPractice] = useState<RecommendedPractice | null>(null);
    const [diagnosticDismissed, setDiagnosticDismissed] = useState(false);

    useEffect(() => {
        if (!courseId) return;
        let alive = true;
        const controller = new AbortController();

        // Check if API base URL is configured before fetching adaptive data
        if (!import.meta.env.VITE_API_BASE_URL && process.env.NODE_ENV === 'test') {
            return;
        }

        getCourseAdaptiveGuidance(courseId, { signal: controller.signal })
            .then((res) => {
                if (!alive) return;
                setGuidance(res);
                const targetId = res.currentRecommendation?.targetLessonId ?? resume?.nextLessonId;
                if (res.adaptiveEnabled && targetId) {
                    void getLessonPracticeRecommendation(courseId, targetId, { signal: controller.signal })
                        .then((pRes) => {
                            if (alive) setPractice(pRes.recommendation);
                        })
                        .catch(() => { });
                }
            })
            .catch(() => {
                // Non-blocking fallback for environments without adaptive backend or test mocks
            });

        return () => {
            alive = false;
            controller.abort();
        };
    }, [courseId, resume?.nextLessonId]);

    if (loading) {
        return <Page><LoadingView message="Loading course path…" variant="tiles" count={3} /></Page>;
    }

    if (errorStatus === 403) {
        return <Page><SystemStateView icon="lock" title="Join this course to see your path" message="You need an active or completed membership to view this course workspace." actions={<Button component={Link} to={`/courses/${encodeURIComponent(courseId)}`} variant="contained">View course details</Button>} /></Page>;
    }

    if (errorStatus === 404) {
        return <Page><SystemStateView icon="search" title="Course not available" message="This course doesn't exist or isn't published." actions={<Button component={Link} to="/courses" variant="contained">Back to catalogue</Button>} /></Page>;
    }

    if (errorMessage || !course || !progress || !resume) {
        return <Page><ErrorView title="Couldn't load course" message={errorMessage ?? 'Please try again.'} onRetry={refresh} /></Page>;
    }

    const progressByLesson = new Map(progress.lessons.map((l) => [l.lessonId.toLowerCase(), l]));
    const recommendedTargetId = guidance?.currentRecommendation?.targetLessonId.toLowerCase() ?? null;
    const lessonTitles = new Map(course.syllabus.flatMap((c) => c.lessons.map((l) => [l.id.toLowerCase(), l.title])));

    const chapters: OutlineChapterView[] = course.syllabus.slice().sort((a, b) => a.position - b.position).map((ch) => ({
        id: ch.id, title: ch.title, position: ch.position,
        lessons: ch.lessons.slice().sort((a, b) => a.position - b.position).map((l) => {
            const entry = progressByLesson.get(l.id.toLowerCase());
            const lessonState = entry?.masterySkipped ? 'mastered-skip' : entry?.completed ? 'completed' : 'not-started';
            const markers: NonNullable<OutlineChapterView['lessons'][number]['markers']> = [];
            if (recommendedTargetId === l.id.toLowerCase() && guidance?.currentRecommendation) {
                markers.push(guidance.currentRecommendation.type === 'remedial' ? 'remedial' : 'recommended');
            }
            if (projection?.adaptiveEnabled && projection.lessons.some(row => row.lessonId.toLowerCase() === l.id.toLowerCase() && row.unmasteredPrerequisiteSkillIds.length)) {
                markers.push('prerequisite-gap');
            }
            return {
                id: l.id, title: l.title, position: l.position, progress: lessonState,
                isResume: resume.resumeLessonId?.toLowerCase() === l.id.toLowerCase(),
                markers: markers.length > 0 ? markers : undefined,
            };
        }),
    }));

    const targetLessonId = resume.resumeLessonId ?? progress.nextLessonId;
    const openLesson = (lessonId: string) => navigate(`/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`);

    const guidanceEntries: GuidanceEntryData[] = [];
    if (guidance && !guidance.adaptiveEnabled) {
        guidanceEntries.push({
            id: 'adaptive-off',
            tone: 'sky',
            icon: 'info',
            type: 'Adaptive guidance',
            body: <Typography variant="body2">Adaptive guidance is off for this course. Follow the lessons in order.</Typography>,
        });
    } else if (guidance?.currentRecommendation) {
        const rec = guidance.currentRecommendation;
        const targetTitle = lessonTitles.get(rec.targetLessonId.toLowerCase()) ?? 'Recommended lesson';
        guidanceEntries.push({
            id: rec.targetLessonId,
            tone: 'lilac',
            icon: 'route',
            type: rec.type === 'remedial' ? 'Remedial' : 'Continue',
            meta: new Date(rec.recommendedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            body: (
                <Box sx={{ display: 'grid', gap: 0.75 }}>
                    <Typography sx={{ fontWeight: 600 }}>{targetTitle}</Typography>
                    <Typography variant="body2">{rec.reason}</Typography>
                    {rec.targetCompleted && (
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            You've completed this lesson. Reviewing it again is still recommended.
                        </Typography>
                    )}
                </Box>
            ),
            action: { label: 'Open lesson', onClick: () => openLesson(rec.targetLessonId) },
        });
    }

    if (practice) {
        guidanceEntries.push({
            id: `practice-${practice.quizId}`,
            tone: 'lilac',
            icon: 'quiz',
            type: 'Recommended practice',
            meta: practice.difficulty.charAt(0).toUpperCase() + practice.difficulty.slice(1),
            body: (
                <Box sx={{ display: 'grid', gap: 0.75 }}>
                    <Typography sx={{ fontWeight: 600 }}>{practice.quizTitle}</Typography>
                    <Typography variant="body2">{practice.reason}</Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        Mastery states reflect the latest submitted quiz evidence for each skill.
                    </Typography>
                </Box>
            ),
            action: { label: 'Start practice', onClick: () => navigate(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(practice.quizId)}`) },
        });
    }

    const showDiagnostic = Boolean(guidance?.placementOffered && !diagnosticDismissed);

    return <CourseLearningPage
        courseTitle={course.title}
        chapters={chapters}
        progress={{ completed: progress.completedLessons, total: progress.totalLessons, percent: progress.progressPercentage }}
        view={view}
        onViewChange={setView}
        onOpenLesson={openLesson}
        hasResumePoint={Boolean(resume.resumeLessonId)}
        onResume={targetLessonId && !(progress.isComplete && !progress.nextLessonId) ? () => openLesson(targetLessonId) : undefined}
        primaryLabel={resume.resumeLessonId ? 'Resume' : progress.completedLessons > 0 ? 'Continue course' : 'Start course'}
        complete={progress.isComplete && !progress.nextLessonId}
        lessonHref={id => `/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(id)}`}
        sectionNav={<Button component={Link} to={`/courses/${encodeURIComponent(courseId)}/assessments`} variant="outlined">Assessments</Button>}
        back={{ label: 'My courses', href: '/my-courses' }}
        onOpenMap={() => navigate(`/courses/${encodeURIComponent(courseId)}/mastery`)}
        skillCounts={projection && projection.skills.length > 0 ? Object.fromEntries(masteryOrder.map(state => [state, projection.skills.filter(s => s.state === state).length])) as Record<MasteryState, number> : undefined}
        projectionFeedback={projectionError ? <Alert severity="warning" action={<Button onClick={refreshProjection}>Try again</Button>}>Couldn't load course skills and prerequisite advice.</Alert> : undefined}
        diagnostic={showDiagnostic ? <PlacementPrompt onStart={() => navigate(`/courses/${encodeURIComponent(courseId)}/diagnostic`)} onSkip={() => setDiagnosticDismissed(true)} /> : undefined}
        guidance={guidanceEntries}
    />;
}
