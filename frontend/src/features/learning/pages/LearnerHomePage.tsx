import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Skeleton, Typography, useMediaQuery, useTheme } from '@mui/material';
import { Link, useNavigate } from 'react-router';
import { Page } from '../../../layouts/DashboardLayout';
import { PageHeader } from '../../../shared/components/PageHeader';
import { GuidanceStack } from '../../../shared/components/GuidanceStack';
import type { GuidanceEntryData } from '../../../shared/components/GuidanceStack';
import { ProgressLine, Tile, TileTitleLink, CircleAffordance, TileLayer } from '../../../shared/components/Tile';
import { CourseMark } from '../../../shared/components/CourseMark';
import { isPlainClick } from '../../../shared/components/SidebarNav';
import { EmptyView, ErrorView, LoadingView } from '../../../shared/components/StatusViews';
import { ApiError, protocolError } from '../../../shared/types/apiTypes';
import { useAuth } from '../../auth/hooks/useAuth';
import { getMyEnrolledCourses, getMyResume, getPublishedLearningCourse, listMyCourseProgress } from '../api/learningApi';
import type { MembershipOptions } from '../api/learningApi';
import type { CourseProgressView } from '../types/learningTypes';
import { interactionTransition, radius, roles } from '../../../app/theme/theme';

export interface ContinueLessonView {
    courseTitle?: string; chapterTitle?: string; lessonTitle: string; position?: number;
    href?: string; visitedAt?: string; titlesLoading?: boolean; titleError?: boolean;
    onRetryTitles?: () => void; onResume: () => void;
}
export interface HomeCourseView {
    id: string; title: string; description?: string;
    progress?: CourseProgressView;
    /** Authoritative title from the same progress snapshot as nextLessonId. */
    nextLessonTitle?: string;
    nextLessonHref?: string;
    isComplete?: boolean;
    detail?: string; href?: string; onOpen: () => void;
}
interface ElementState { loading?: boolean; error?: string | null; onRetry?: () => void; onRefresh?: () => void }
export interface LearnerHomePageProps {
    learnerName: string; subtitle?: string; continueLesson?: ContinueLessonView; showContinue?: boolean;
    courses: HomeCourseView[];
    guidance?: GuidanceEntryData[];
    activity?: import('react').ReactNode;
    onBrowse: () => void;
    moreCourses?: { label: string; href: string; onOpen: () => void };
    coursesState?: ElementState; progressState?: ElementState; continueState?: ElementState; guidanceState?: ElementState;
    guidancePaging?: { page: number; pages: number; previous?: () => void; next?: () => void };
}

/** Caller-owned English presentation; the instant always remains available to assistive technology. */
export function relativeVisitTime(instant: string, now = Date.now()) {
    const seconds = (Date.parse(instant) - now) / 1000;
    const [unit, divisor]: [Intl.RelativeTimeFormatUnit, number] = Math.abs(seconds) < 60 ? ['second', 1]
        : Math.abs(seconds) < 3600 ? ['minute', 60] : Math.abs(seconds) < 86400 ? ['hour', 3600] : ['day', 86400];
    return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(Math.round(seconds / divisor), unit);
}
function VisitedTime({ instant }: { instant: string }) {
    const [now, setNow] = useState(Date.now());
    useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer); }, []);
    return <Typography variant="body2" sx={{ color: 'text.secondary' }}>Visited <time dateTime={instant} title={new Date(instant).toLocaleString('en-US')}>{relativeVisitTime(instant, now)}</time></Typography>;
}

/** S6 presentation shared with preview. Production only supplies the approved three owner reads. */
export function LearnerHomePage({ learnerName, subtitle = 'Pick up where you left off, or follow your next recommendation.', continueLesson, showContinue = !!continueLesson,
    courses, guidance, onBrowse, moreCourses, coursesState, progressState, continueState, guidanceState, guidancePaging, activity }: LearnerHomePageProps) {
    const stacked = !useMediaQuery(useTheme().breakpoints.up('lg'));
    const upNext = guidance !== undefined || guidanceState || activity ? <Box component="section" aria-label="Up next">
        {guidanceState?.loading ? <><Typography variant="h2" sx={{ mb: 3 }}>Up next</Typography><LoadingView message="Loading recommendations…" count={1} /></>
            : guidanceState?.error ? <><Typography variant="h2" sx={{ mb: 3 }}>Up next</Typography><ErrorView headingLevel="h3" title="Couldn't load recommendations" message={guidanceState.error} onRetry={guidanceState.onRetry} /></>
                : <GuidanceStack title="Up next" entries={guidance ?? []} emptyText={guidancePaging && guidancePaging.pages > 1 ? 'No recommendations on this page.' : 'No current recommendations.'} />}
        {guidancePaging && <Box component="nav" aria-label="Recommendation pages" sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', '& [aria-disabled="true"]': { color: 'text.disabled' } }}>
            {/* Keep endpoint controls focusable so loading and changed bounds never discard keyboard focus. */}
            <Button aria-disabled={!guidancePaging.previous} onClick={guidancePaging.previous} aria-label="Previous recommendation page">Previous</Button>
            <Typography variant="body2" role="status">{guidanceState?.loading ? `Loading page ${guidancePaging.page + 1}…`
                : guidanceState?.error ? `Page ${guidancePaging.page + 1} could not be loaded.`
                    : guidancePaging.pages === 0 ? 'No recommendation pages.' : `Page ${guidancePaging.page + 1} of ${guidancePaging.pages}`}</Typography>
            <Button aria-disabled={!guidancePaging.next} onClick={guidancePaging.next} aria-label="Next recommendation page">Next</Button>
        </Box>}
        {activity}
    </Box> : undefined;
    return <Page aside={!stacked ? upNext : undefined} asideLabel="Up next">
        <PageHeader title={`Welcome back, ${learnerName}`} subtitle={subtitle} />
        {stacked && upNext && <Box sx={{ mb: 4 }}>{upNext}</Box>}
        {(showContinue || continueState?.loading || continueState?.error) && <Box component="section" aria-labelledby="home-continue" sx={{ mb: 6 }}>
            <Typography id="home-continue" variant="h2" sx={{ mb: 2 }}>Continue learning</Typography>
            {continueState?.loading ? <LoadingView message="Loading your resume position…" count={1} />
                : continueState?.error ? <ErrorView headingLevel="h3" title="Couldn't load your resume position" message={continueState.error} onRetry={continueState.onRetry} />
                    : continueLesson ? <Tile interactive component="article" padding={{ xs: 3, sm: 4 }} sx={{ display: 'grid', gap: 1.5 }}>
                        {continueLesson.courseTitle && <Typography variant="caption" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>{continueLesson.courseTitle}{continueLesson.chapterTitle && ` · ${continueLesson.chapterTitle}`}{continueLesson.position !== undefined && ` · Lesson ${continueLesson.position}`}</Typography>}
                        {continueLesson.titlesLoading && <Skeleton aria-label="Loading lesson and course titles" width="70%" />}
                        <TileTitleLink component="h3" href={continueLesson.href} onClick={continueLesson.onResume}>{continueLesson.lessonTitle}</TileTitleLink>
                        {continueLesson.visitedAt && <VisitedTime instant={continueLesson.visitedAt} />}
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}><Typography sx={{ fontWeight: 600 }}>Resume</Typography><CircleAffordance icon="play" emphasis="primary" /></Box>
                        {continueLesson.titleError && <TileLayer><Alert severity="warning" action={<Button onClick={continueLesson.onRetryTitles}>Try again</Button>}>Couldn't load lesson titles. Try the saved lesson link.</Alert></TileLayer>}
                    </Tile> : <EmptyView compact icon="book" headingLevel="h3" title="Nothing in progress" message="Open a course to start its first lesson." />}
        </Box>}
        <Box component="section" aria-labelledby="home-courses">
            <Typography id="home-courses" variant="h2" sx={{ mb: 2 }}>Your courses</Typography>
            {progressState?.loading && <Typography role="status" sx={{ mb: 2 }}>Loading course progress…</Typography>}
            {progressState?.error && <Alert severity="warning" sx={{ mb: 2 }} action={<><Button onClick={progressState.onRetry}>Try again</Button>{progressState.onRefresh && <Button onClick={progressState.onRefresh}>Refresh courses</Button>}</>}>{progressState.error}</Alert>}
            {coursesState?.loading ? <LoadingView message="Loading your courses…" variant="rows" count={2} />
                : coursesState?.error ? <ErrorView headingLevel="h3" title="Couldn't load your courses" message={coursesState.error} onRetry={coursesState.onRetry} />
                    : courses.length === 0 ? <EmptyView icon="catalogue" headingLevel="h3" title="You haven't joined a course yet" message="Browse the catalogue to find one." /> :
                        <Box component="ul" aria-label="Your active courses" sx={{ listStyle: 'none', m: 0, p: 0, bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px`, overflow: 'hidden' }}>
                            {courses.map((course) => <Box component="li" key={course.id} sx={{
                                position: 'relative', p: { xs: 2.5, sm: 3 }, borderBottom: `1px solid ${roles.line.hairline}`,
                                display: 'grid', columnGap: 2, rowGap: 1.5, alignItems: 'center', transition: interactionTransition,
                                '&:first-child': { borderTopLeftRadius: `${radius.lg}px`, borderTopRightRadius: `${radius.lg}px` },
                                '&:last-child': { borderBottom: 0, borderBottomLeftRadius: `${radius.lg}px`, borderBottomRightRadius: `${radius.lg}px` },
                                '@media (hover: hover) and (pointer: fine)': { '&:hover': { bgcolor: roles.bg.rowHover } },
                                '& [data-tile-link]::after': { borderRadius: 0 },
                                '&:has([data-tile-link]:focus-visible)': { outline: `2px solid ${roles.focus.ring}`, outlineOffset: -2 },
                                gridTemplateColumns: { xs: '32px minmax(0, 1fr)', md: course.progress ? '32px minmax(0, 1.2fr) minmax(0, 1fr) auto' : '32px minmax(0, 1.2fr) minmax(0, 1fr)' },
                                '& > :nth-child(n+3)': { gridColumn: { xs: '2', md: 'auto' } }
                            }}>
                                <CourseMark title={course.title} description={course.description} size={32} />
                                <TileTitleLink component="h3" variant="h4" href={course.href} onClick={course.onOpen}>{course.title}</TileTitleLink>
                                {course.progress ? <>
                                    <ProgressLine completed={course.progress.completed} total={course.progress.total} percent={course.progress.percent} label={`${course.title} progress`} />
                                    <TileLayer sx={{ minWidth: 0, maxWidth: { md: 280 }, overflowWrap: 'anywhere' }}>{course.nextLessonHref
                                        ? <Button component={Link} to={course.nextLessonHref} sx={{ maxWidth: '100%', whiteSpace: 'normal', textAlign: 'left', overflowWrap: 'anywhere' }} aria-label={`Next lesson in ${course.title}${course.nextLessonTitle ? `: ${course.nextLessonTitle}` : ''}`}>{course.nextLessonTitle ? `Next: ${course.nextLessonTitle}` : 'Next lesson'}</Button>
                                        : <Typography variant="body2" sx={{ color: 'text.secondary' }}>{course.progress.total === 0 ? 'No lessons published yet' : course.isComplete ? 'All lessons completed' : course.nextLessonTitle ? `Next: ${course.nextLessonTitle}` : 'Next lesson unavailable'}</Typography>}</TileLayer>
                                </> : course.detail && <Typography variant="body2" sx={{ color: 'text.secondary', minWidth: 0, overflowWrap: 'anywhere' }}>{course.detail}</Typography>}
                            </Box>)}
                        </Box>}
            <Box sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', columnGap: 3, rowGap: 1 }}>
                {moreCourses && <Box component="a" href={moreCourses.href} onClick={(event) => { if (!isPlainClick(event)) return; event.preventDefault(); moreCourses.onOpen(); }} sx={{ color: roles.accent.linkOnTint, fontWeight: 600 }}>{moreCourses.label}</Box>}
                <Box component="a" href="/courses" onClick={(event) => { if (!isPlainClick(event)) return; event.preventDefault(); onBrowse(); }} sx={{ color: roles.accent.linkOnTint, fontWeight: 600 }}>Browse the catalogue</Box>
            </Box>
        </Box>
    </Page>;
}

class HomePopulationMismatch extends ApiError {
    constructor() { super('protocol', 'Your courses changed while progress was loading. Refresh your courses and try again.'); }
}
const failure = (error: unknown) => error instanceof ApiError ? error.message : 'The request could not be completed. Please try again.';

/** Private to Home: every read has its own owner, retry and abort lifetime, including public enrichment. */
function useHomeRead<T>(resource: string, read: ((options: MembershipOptions) => Promise<T>) | null) {
    const auth = useAuth(), generation = auth.generation;
    const [revision, setRevision] = useState(0);
    const owner = `${generation}|${auth.user?.id}|${resource}|${revision}`;
    const ownerRef = useRef(owner), work = useRef<AbortController | null>(null);
    const [state, setState] = useState<{ owner: string; data: T | null; error: unknown }>({ owner: '', data: null, error: null });
    useLayoutEffect(() => { ownerRef.current = owner; }, [owner]);
    useEffect(() => {
        if (!read || !auth.isAuthenticated || auth.user?.role !== 'Learner') return;
        const controller = new AbortController(); work.current = controller;
        const current = () => !controller.signal.aborted && work.current === controller && ownerRef.current === owner && auth.isCurrent(generation);
        const abort = () => controller.abort();
        auth.sessionSignal?.addEventListener('abort', abort, { once: true });
        if (auth.sessionSignal?.aborted) abort();
        setState({ owner, data: null, error: null });
        if (current()) void read({ signal: controller.signal, isCurrent: current }).then(data => { if (current()) setState({ owner, data, error: null }); })
            .catch((error: unknown) => { if (current()) setState({ owner, data: null, error }); });
        return () => { controller.abort(); auth.sessionSignal?.removeEventListener('abort', abort); };
    }, [owner, read]);
    const current = state.owner === owner && auth.isCurrent(generation) && auth.isAuthenticated && auth.user?.role === 'Learner';
    const data = current ? state.data : null, error = current ? state.error : null;
    const retry = () => { if (auth.isCurrent(generation)) { work.current?.abort(); setRevision(n => n + 1); } };
    return { data, error, loading: !!read && !data && !error, retry, owner };
}

/** Production CT22 reads; the route supplies Mastery's independently owned recommendation presentation. */
export function LearnerHome({ guidance, guidanceState, guidancePaging, activity }: Pick<LearnerHomePageProps, 'guidance' | 'guidanceState' | 'guidancePaging' | 'activity'>) {
    const auth = useAuth(), navigate = useNavigate();
    const readCourses = useCallback(async (options: MembershipOptions) => {
        const data = await getMyEnrolledCourses(0, 'active', options);
        const ids = data.content.map(c => c.id.toLowerCase());
        if (data.page !== 0 || data.size !== 20 || data.totalPages !== Math.ceil(data.totalElements / 20)
            || data.content.length !== Math.min(20, data.totalElements) || new Set(ids).size !== ids.length || data.content.some(c => c.status !== 'active')) throw protocolError();
        return data;
    }, []);
    const memberships = useHomeRead('memberships', readCourses);
    const ids = memberships.data?.content.map(c => c.id) ?? [];
    const population = JSON.stringify(memberships.data?.content.map(c => [c.id.toLowerCase(), c.title]) ?? []);
    const readProgress = useCallback(async (options: MembershipOptions) => {
        const result = await listMyCourseProgress(0, 100, options, ids);
        const byId = new Map(result.content.map(c => [c.courseId.toLowerCase(), c]));
        if (ids.length !== byId.size || memberships.data?.content.some(c => byId.get(c.id.toLowerCase())?.title !== c.title)) {
            throw new HomePopulationMismatch();
        }
        return byId;
    }, [population, memberships.owner]);
    const progress = useHomeRead(`progress|${memberships.owner}|${population}`, ids.length ? readProgress : null);
    const resume = useHomeRead('resume', getMyResume), position = resume.data?.position;
    const readTitles = useCallback(async (options: MembershipOptions) => {
        const course = await getPublishedLearningCourse(position!.courseId, options);
        const lesson = course.syllabus.flatMap(c => c.lessons).find(l => l.id.toLowerCase() === position!.lessonId.toLowerCase());
        if (!lesson) throw protocolError();
        return { courseTitle: course.title, lessonTitle: lesson.title };
    }, [position]);
    const titles = useHomeRead(`titles|${resume.owner}|${JSON.stringify(position)}`, position ? readTitles : null);
    const courses = (memberships.data?.content ?? []).map((course): HomeCourseView => {
        const href = `/courses/${encodeURIComponent(course.id)}`, summary = progress.data?.get(course.id.toLowerCase());
        return { id: course.id, title: course.title, description: course.description, href, onOpen: () => navigate(href),
            detail: `Instructor · ${course.instructorDisplayName ?? 'Instructor name unavailable'}`,
            progress: summary ? { completed: summary.completedLessons, total: summary.totalLessons, percent: summary.progressPercentage } : undefined,
            isComplete: summary?.isComplete,
            nextLessonTitle: summary?.nextLessonTitle ?? undefined,
            nextLessonHref: summary?.nextLessonId ? `${href}/lessons/${encodeURIComponent(summary.nextLessonId)}` : undefined };
    });
    const href = position ? `/courses/${encodeURIComponent(position.courseId)}/lessons/${encodeURIComponent(position.lessonId)}` : undefined;
    const more = memberships.data && memberships.data.totalElements > courses.length ? memberships.data.totalElements : 0;
    return <LearnerHomePage learnerName={auth.user?.displayName ?? ''} subtitle="Your active courses and where to continue."
        courses={courses} activity={activity} guidance={guidance} guidanceState={guidanceState} guidancePaging={guidancePaging}
        continueLesson={position ? { ...titles.data, lessonTitle: titles.data?.lessonTitle ?? 'Pick up where you left off', href,
            visitedAt: position.lastVisitedAt, titlesLoading: titles.loading, titleError: !!titles.error, onRetryTitles: titles.retry, onResume: () => navigate(href!) } : undefined}
        coursesState={{ loading: memberships.loading, error: memberships.error ? failure(memberships.error) : null, onRetry: memberships.retry }}
        progressState={{ loading: progress.loading, error: progress.error ? `Couldn't load course progress. ${failure(progress.error)}` : null, onRetry: progress.retry, onRefresh: progress.error instanceof HomePopulationMismatch ? memberships.retry : undefined }}
        continueState={{ loading: resume.loading, error: resume.error ? failure(resume.error) : null, onRetry: resume.retry }}
        onBrowse={() => navigate('/courses')} moreCourses={more ? { label: `See all ${more} active courses in My courses`, href: '/my-courses?status=active', onOpen: () => navigate('/my-courses?status=active') } : undefined} />;
}
