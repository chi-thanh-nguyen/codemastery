import { useState, type ReactNode } from 'react';
import { Alert, Box, Button, Typography, useMediaQuery, useTheme } from '@mui/material';
import { Page } from '../../../layouts/DashboardLayout';
import { PageHeader } from '../../../shared/components/PageHeader';
import { useEntryState } from '../../../shared/hooks/useNavigationHistory';
import type { Crumb } from '../../../shared/components/PageHeader';
import { RouteNavigation, ViewRail } from '../../../shared/components/ViewRail';
import { GuidanceStack } from '../../../shared/components/GuidanceStack';
import type { GuidanceEntryData } from '../../../shared/components/GuidanceStack';
import { ProgressLine, StatGroup, StatTile } from '../../../shared/components/Tile';
import { StatusPill, MasteryTag, masteryOrder } from '../../../shared/components/StatusPill';
import type { MasteryState } from '../../../shared/components/StatusPill';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import { EmptyView } from '../../../shared/components/StatusViews';
import { CourseOutline } from '../components/CourseOutline';
import type { CourseProgressView, OutlineChapterView, LearningProjection, RecommendedPractice, LearningCourseStructure } from '../types/learningTypes';
import { Link, useNavigate } from 'react-router';
import type { LearningReaders } from '../hooks/useCourseLearning';
import { useCourseLearning } from '../hooks/useCourseLearning';
import { ErrorView, LoadingView, SystemStateView } from '../../../shared/components/StatusViews';
import { isDestinationLive, learnerCourseSections } from '../../../routes/routePaths';
import { roles } from '../../../app/theme/theme';

export interface CourseLearningPageProps {
    courseTitle: string;
    primaryLabel?: string;
    resumeHref?: string;
    projectionFeedback?: ReactNode;
    complete?: boolean;
    lessonHref?: (id:string)=>string;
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
    activity?: ReactNode;
    skillCounts?: Record<MasteryState, number>;
    onOpenMap?: () => void;
    mapHref?: string;
    back?: Crumb;
}

/** S7 Course workspace — canonical path with adaptive markers; recommendations never reorder it. */
export function CourseLearningPage({ courseTitle, chapters, progress, view, onViewChange, onOpenLesson, onResume, hasResumePoint, sectionNav, diagnostic, guidance, skillCounts, onOpenMap, mapHref, back, primaryLabel, resumeHref, complete, lessonHref, projectionFeedback, activity }: CourseLearningPageProps) {
    const desktop=useMediaQuery(useTheme().breakpoints.up('lg'));
    const advice=<Box sx={{display:'grid',gridTemplateColumns:'minmax(0, 1fr)',gap:3,mb:{xs:3,lg:0}}}>{projectionFeedback}{guidance.length>0 ? <GuidanceStack title="Up next" entries={guidance} titleId="course-up-next"/> : activity ? <Typography component="h2" variant="h2">Up next</Typography> : null}{activity}</Box>;
    const aside = <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }}>
        {desktop && advice}
        {skillCounts && <Box component="section" aria-labelledby="course-skills-summary">
            <Typography id="course-skills-summary" component="h2" variant="h4" sx={{ mb: 1.5 }}>Your skills</Typography>
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1, mb: 2 }}>
                {masteryOrder.map((state) => <Box component="li" key={state} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <MasteryTag state={state} /><Typography className="cm-tabular" sx={{ fontWeight: 600 }}>{skillCounts[state]}</Typography>
                </Box>)}
            </Box>
            <Typography variant="caption" sx={{display:'block',mb:2,color:'text.secondary'}}>Mastery states reflect the latest submitted quiz evidence for each skill.</Typography>
            {mapHref ? <Button component={Link} to={mapHref} variant="outlined" fullWidth sx={{ whiteSpace: 'normal' }} startIcon={<PresentationIcon name="map" />}>Open Mastery Map</Button>
                : onOpenMap && <Button variant="outlined" fullWidth sx={{ whiteSpace: 'normal' }} onClick={onOpenMap} startIcon={<PresentationIcon name="map" />}>Open Mastery Map</Button>}
        </Box>}
    </Box>;
    return <Page aside={skillCounts || desktop && (guidance.length || projectionFeedback || activity) ? aside : undefined} asideLabel="Up next and skills">
        <PageHeader title={courseTitle} back={back}
            meta={complete && <StatusPill tone="mint" icon="check-circle">Course completed</StatusPill>}
            actions={resumeHref ? <Button component={Link} to={resumeHref} variant="contained" startIcon={<PresentationIcon name="play" />}>{primaryLabel}</Button> : onResume && <Button variant="contained" onClick={onResume} startIcon={<PresentationIcon name="play" />}>{primaryLabel ?? (hasResumePoint ? 'Resume course' : 'Start course')}</Button>} />
        {sectionNav && <Box sx={{ mb: 4 }}>{sectionNav}</Box>}
        {complete && <Alert severity="success" sx={{mb:3}}>You've completed every lesson in this course. <Box>Completing lessons doesn't change your skill mastery; quizzes do.</Box></Alert>}
        {diagnostic}
        {!desktop && advice}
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

/** Live S7 Course Workspace (Path): connects CT22 progress, resume, and canonical syllabus. */
export type NavigateGuidance = (href: string, practice?: RecommendedPractice) => void;
export function LiveCourseLearningPage({ courseId, readers, navigateGuidance, renderPlacement, activity }: { courseId: string; navigateGuidance?: NavigateGuidance; readers: LearningReaders; activity?: ReactNode; renderPlacement?: (skipHref: string | undefined, onSkip: () => void) => ReactNode }) {
    const navigate = useNavigate();
    const [diagnosticDismissed, setDiagnosticDismissed] = useState(false);
    // Path or Outline belongs to this history entry, so Back restores the reader's choice.
    const [view, setView] = useEntryState<'path' | 'outline'>('workspace.view', 'path');
    const { course, progress, resume, loading, errorStatus, errorMessage, refresh, projection, projectionError, refreshProjection, projectionLoading, practice, practiceError, practiceLoading, refreshPractice } = useCourseLearning(courseId, readers);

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
        return <Page><ErrorView headingLevel="h1" title="Couldn't load course" message={errorMessage ?? 'Please try again.'} onRetry={refresh} /></Page>;
    }

    const progressByLesson = new Map(progress.lessons.map((l) => [l.lessonId.toLowerCase(), l]));
    const chapters: OutlineChapterView[] = course.syllabus.slice().sort((a, b) => a.position - b.position).map((ch) => ({
        id: ch.id, title: ch.title, position: ch.position,
        lessons: ch.lessons.slice().sort((a, b) => a.position - b.position).map((l) => {
            const entry = progressByLesson.get(l.id.toLowerCase());
            const lessonState = entry?.masterySkipped ? 'mastered-skip' : entry?.completed ? 'completed' : 'not-started';
            return { id: l.id, title: l.title, position: l.position, progress: lessonState, isResume: resume.resumeLessonId?.toLowerCase() === l.id.toLowerCase(),
                markers: projection?.adaptiveEnabled ? [
                    ...(projection.recommendation?.lessonId.toLowerCase()===l.id.toLowerCase()?['recommended' as const]:[]),
                    ...(projection.lessons.some(row=>row.lessonId.toLowerCase()===l.id.toLowerCase() && row.unmasteredPrerequisiteSkillIds.length)?['prerequisite-gap' as const]:[]),
                ] : undefined };
        }),
    }));

    const targetLessonId = resume.resumeLessonId ?? progress.nextLessonId;
    const openLesson = (lessonId: string) => navigate(`/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`);
    const mapHref = `/courses/${encodeURIComponent(courseId)}/mastery`, mapLive = isDestinationLive(mapHref, 'Learner');
    const sections = learnerCourseSections(courseId);

    const href=(id:string)=>`/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(id)}`;
    return <CourseLearningPage
        resumeHref={targetLessonId && !progress.isComplete ? href(targetLessonId) : undefined}
        diagnostic={projection?.adaptiveEnabled && projection.placementOffered && !diagnosticDismissed
            ? renderPlacement?.(progress.nextLessonId?href(progress.nextLessonId):undefined,()=>setDiagnosticDismissed(true)) : undefined}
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
        lessonHref={id=>`/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(id)}`}
        sectionNav={<RouteNavigation label="Course sections" options={sections}
            onChange={next => { const destination = sections.find(option => option.value === next); if (destination) navigate(destination.href); }} />}
        mapHref={mapLive ? mapHref : undefined}
        back={{ label: 'My courses', href: '/my-courses', contextual: true }}
        skillCounts={projection && projection.skills.length>0?Object.fromEntries(masteryOrder.map(state=>[state,projection.skills.filter(s=>s.state===state).length])) as Record<MasteryState,number>:undefined}
        projectionFeedback={projectionLoading || projectionError || practiceLoading || practiceError ? <LearningAdviceFeedback loading={projectionLoading} error={projectionError} retry={refreshProjection}
            practiceLoading={practiceLoading} practiceError={practiceError} retryPractice={refreshPractice}/> : undefined}
        activity={activity}
        guidance={createLearningGuidance(courseId, course, projection, practice, navigateGuidance ?? (path => void navigate(path)))}
    />;
}

/** Learning-owned presentation of the route-composed advice; no client selects a target or Quiz. */
export function createLearningGuidance(courseId:string, course:LearningCourseStructure, projection:LearningProjection|null, practice:RecommendedPractice|null, navigate:NavigateGuidance, includeMasteryStatement=true):GuidanceEntryData[] {
    if(!projection) return [];
    if(!projection.adaptiveEnabled) return [{id:'adaptive-off',tone:'sky',icon:'info',type:'Adaptive guidance',body:<Typography variant="body2">Adaptive guidance is off for this course. Follow the lessons in order.</Typography>}];
    const entries:GuidanceEntryData[]=[];
    const r=projection.recommendation;
    const title=r?course.syllabus.flatMap(ch=>ch.lessons).find(l=>l.id.toLowerCase()===r.lessonId.toLowerCase())?.title:undefined;
    const statement=includeMasteryStatement ? <Typography variant="caption" sx={{display:'block',color:roles.text.strongSecondary}}>Mastery states reflect the latest submitted quiz evidence for each skill.</Typography> : null;
    if(r && title!==undefined){
        const href=`/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(r.lessonId)}`;
        entries.push({id:'current-guidance',group:'Recommendations',tone:'lilac',icon:'route',type:r.kind==='remedial'?'Remedial':'Continue',
            title, context:course.title, dateTime:r.recommendedAt, meta:new Date(r.recommendedAt).toLocaleString('en-US', { dateStyle:'medium', timeStyle:'short' }),
            body:<Box sx={{display:'grid',gap:1}}><Typography variant="body2" sx={{whiteSpace:'pre-wrap'}}>{r.reason}</Typography>
                {r.targetCompleted && <Typography variant="body2">You've completed this lesson. Reviewing it again is still recommended.</Typography>}{statement}</Box>,
            action:isDestinationLive(href,'Learner')?{label:'Open lesson',href,onClick:()=>navigate(href)}:undefined});
    }
    if(practice){
        const href=`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(practice.quizId)}`;
        entries.push({id:'recommended-practice',group:'Recommendations',tone:'lilac',icon:'quiz',type:'Recommended practice',
            title:practice.quizTitle, context:course.title,
            body:<Box sx={{display:'grid',gap:1}}>
                <Box><StatusPill tone="neutral" size="tag">{practice.difficulty[0].toUpperCase()+practice.difficulty.slice(1)}</StatusPill></Box>
                <Typography variant="body2" sx={{whiteSpace:'pre-wrap'}}>{practice.reason}</Typography>{statement}
                {!isDestinationLive(href,'Learner') && <Typography variant="body2">Practice is not available yet.</Typography>}</Box>,
            action:isDestinationLive(href,'Learner')?{label:'Start practice',href,onClick:()=>navigate(href, practice)}:undefined});
    }
    return entries;
}
export function LearningAdviceFeedback({loading,error,retry,practiceLoading,practiceError,retryPractice}:{loading:boolean;error:boolean;retry:()=>void;practiceLoading:boolean;practiceError:boolean;retryPractice:()=>void}) {
    if (!loading && !error && !practiceLoading && !practiceError) return null;
    return <Box sx={{display:'grid',gap:2}}>
        {loading && <Typography role="status" variant="body2">Loading adaptive guidance…</Typography>}
        {error && <Alert severity="warning" role="status" action={<Button onClick={retry}>Try again</Button>}>Couldn't load course skills, guidance and prerequisite advice.</Alert>}
        {practiceLoading && <Typography role="status" variant="body2">Loading recommended practice…</Typography>}
        {practiceError && <Alert severity="warning" role="status" action={<Button onClick={retryPractice}>Retry practice</Button>}>Couldn't load recommended practice.</Alert>}
    </Box>;
}
