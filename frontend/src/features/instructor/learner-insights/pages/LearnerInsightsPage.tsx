import { useEffect, useState } from 'react';
import { Box, Button, MenuItem, TextField, Typography } from '@mui/material';
import { generatePath, Link, Outlet, useNavigate, useOutletContext, useParams } from 'react-router';
import { ROUTE_PATHS } from '../../../../routes/routePaths';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader, SearchPill } from '../../../../shared/components/PageHeader';
import { PaginationBar, TableToolbar } from '../../../../shared/components/DataTable';
import { EmptyView, ErrorView, LoadingView, SystemStateView } from '../../../../shared/components/StatusViews';
import { LearnerTable, LiveLearnerTable } from '../components/LearnerTable';
import { useCourseLearnersInsights, useInsightCourses, useInsightRead } from '../hooks/useLearnerInsights';
import { useCourseEditorContext } from '../../course-management/hooks/useCourseEditor';
import { getOwnedCourse } from '../../course-management/api/instructorCourseApi';
import type { OwnedCourse } from '../../course-management/api/instructorCourseApi';
import { courseRefused, errorMessage } from '../../course-management/pages/QuestionBankPage';
import { isInsightId } from '../api/learnerInsightsApi';
import { LiveLearnerDetailPage } from './LearnerDetailPage';
import type { LearnerRow } from '../types/learnerInsightsTypes';
import { useEntryState } from '../../../../shared/hooks/useNavigationHistory';

/** S22 Learner insights: enrolled learners in owned courses with progress, states and recommendations. */
export function LearnerInsightsPage({ rows, courses, onOpen, learnerHref }: { rows: LearnerRow[]; courses: string[]; onOpen: (id: string) => void; learnerHref?: (id: string) => string }) {
    const [course, setCourse] = useState(courses[0] ?? ''), [query, setQuery] = useState('');
    const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' }>({ key: 'name', direction: 'asc' });
    const value = (row: LearnerRow) => sort.key === 'progress' ? row.progress.percent : row.name.toLowerCase();
    const visible = rows.filter((row) => row.courseTitle === course && row.name.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => { const x = value(a), y = value(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort.direction === 'asc' ? 1 : -1); });
    return <Page>
        <PageHeader title="Learners" subtitle="Progress, results, skill states and recommendation history for learners enrolled in your courses." />
        <Typography sx={{ mb: 2, color: 'text.secondary' }}>Mastery states reflect the latest submitted quiz evidence for each skill.</Typography>
        <TableToolbar count={`${visible.length} ${visible.length === 1 ? 'learner' : 'learners'}`}>
            <TextField select label="Course" value={course} onChange={(event) => setCourse(event.target.value)} sx={{ minWidth: 240 }}>{courses.map((item) => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>
            <Box sx={{ flex: '1 1 220px', maxWidth: 340, alignSelf: 'flex-end' }}><SearchPill label="Search learners" value={query} onChange={setQuery} onClear={() => setQuery('')} /></Box>
        </TableToolbar>
        <LearnerTable rows={visible} onOpen={onOpen} learnerHref={learnerHref} sort={{ ...sort, onChange: (key) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' })) }} />
    </Page>;
}

interface LearnerWorkspace {
    courseId?: string;
    course: { data: OwnedCourse | null; error: unknown; loading: boolean; reload: () => void };
}

/** Global inspection owns one Course read across its list/detail, without mounting authoring or skill-editor reads. */
export function LiveLearnerWorkspace() {
    const { courseId, learnerId } = useParams();
    if (courseId && !isInsightId(courseId) || learnerId && !isInsightId(learnerId)) return <Page>
        <ErrorView headingLevel="h1" title="We can't open learners from this link." message="Choose a course to continue."
            action={<Button component={Link} to={ROUTE_PATHS.TEACH_LEARNERS}>Back to learners</Button>} />
    </Page>;
    return <OwnedLearnerWorkspace courseId={courseId?.toLowerCase()} />;
}
function OwnedLearnerWorkspace({ courseId }: { courseId?: string }) {
    const course = useInsightRead(courseId ? `insight-owned-course|${courseId}` : null, options => getOwnedCourse(courseId!, options));
    if (courseRefused(course.error)) return <Page><SystemStateView icon="lock" title="Learners not available"
        message="This course is unavailable, or you don't have access to its learners."
        actions={<Button component={Link} to={ROUTE_PATHS.TEACH_LEARNERS}>Back to learners</Button>} /></Page>;
    return <Outlet context={{ courseId, course } satisfies LearnerWorkspace} />;
}

/** S22 global workspace: selection stays under Learners; Teaching retains its separate Course section. */
export function LiveLearnerInsightsPage() {
    const navigate = useNavigate();
    const { courseId, course } = useOutletContext<LearnerWorkspace>();
    const [page, setPage] = useEntryState('insights.coursePage', 0);
    const courses = useInsightCourses(page);
    const correctingPage = !!courses.data && page > Math.max(0, courses.data.totalPages - 1);
    useEffect(() => {
        if (correctingPage) setPage(Math.max(0, courses.data!.totalPages - 1));
    }, [correctingPage, courses.data, setPage]);
    const options = [...(courses.data?.content ?? [])];
    if (course.data && !options.some(option => option.id.toLowerCase() === courseId)) options.push(course.data);
    return <Page>
        <PageHeader title="Learners" subtitle="Choose one of your courses to inspect learner progress, results, skill mastery and recommendation history." />
        <Box sx={{ display: 'grid', gap: 3, minWidth: 0 }}>
            {courses.loading || correctingPage ? <LoadingView message="Loading your courses…" /> : courses.error ?
                <ErrorView title="Couldn't load courses" message="We couldn't load your courses. Try again." onRetry={courses.reload} /> :
                courses.data?.totalElements === 0 && !courseId ? <EmptyView icon="book" title="You haven't created a course yet"
                    message="Create a course in Teaching first to view enrolled learners."
                    action={<Button component={Link} to="/teach" variant="contained">Go to Teaching</Button>} /> : <Box sx={{ display: 'grid', gap: 1.5, maxWidth: 560, minWidth: 0 }}>
                    <TextField select label="Course" value={courseId ?? ''} onChange={event => navigate(generatePath(ROUTE_PATHS.TEACH_LEARNER_COURSE, { courseId: event.target.value }))} fullWidth
                        slotProps={{ select: { displayEmpty: true, SelectDisplayProps: { style: { whiteSpace: 'normal', overflowWrap: 'anywhere' } } }, inputLabel: { shrink: true } }}>
                        <MenuItem value="" disabled>Choose a course</MenuItem>
                        {courseId && !options.some(option => option.id.toLowerCase() === courseId) && <MenuItem value={courseId} disabled>
                            {course.loading ? 'Loading selected course…' : 'Selected course unavailable'}
                        </MenuItem>}
                        {options.map(option => <MenuItem key={option.id} value={option.id.toLowerCase()} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{option.title}</MenuItem>)}
                    </TextField>
                    {courses.data && <PaginationBar page={page} totalPages={courses.data.totalPages} totalItems={courses.data.totalElements}
                        pageSize={courses.data.size} itemsOnPage={courses.data.content.length} onChange={setPage} noun="courses" nounOne="course" />}
                </Box>}
            {!courseId && !!courses.data?.totalElements && !courses.loading && !correctingPage && !courses.error && <EmptyView icon="users" title="Start with a course"
                message="Choose a course above to see its enrolled learners. Open a learner to inspect their progress and learning evidence." />}
            {courseId && (course.loading ? <LoadingView message="Loading selected course…" /> : course.error ?
                    <ErrorView title="Couldn't load this course" message={errorMessage(course.error)} onRetry={course.reload} /> : course.data &&
                    <CourseLearnerList courseId={courseId} courseTitle={course.data.title}
                        learnersPath={generatePath(ROUTE_PATHS.TEACH_LEARNER_COURSE, { courseId })} heading="Enrolled learners" />)}
        </Box>
    </Page>;
}

export function GlobalLearnerDetailPage() {
    const { learnerId = '' } = useParams();
    const { courseId, course } = useOutletContext<LearnerWorkspace>();
    return <LiveLearnerDetailPage key={`${courseId}:${learnerId}`} courseId={courseId!} learnerId={learnerId} course={course}
        learnersPath={generatePath(ROUTE_PATHS.TEACH_LEARNER_COURSE, { courseId: courseId! })} />;
}

/** Mounted only under FE14's CourseEditorFrame; it consumes the existing Course tree without another GET. */
export function CourseLearnersPage() {
    const { courseId, course } = useCourseEditorContext()!;
    return <CourseLearnerList courseId={courseId} courseTitle={course.data!.title}
        learnersPath={generatePath(ROUTE_PATHS.TEACH_COURSE_LEARNERS, { courseId })} />;
}

/** Both workspaces consume the same decoded, Course-bound list and paging lifecycle. */
function CourseLearnerList({ courseId, courseTitle, learnersPath, heading = 'Learners' }: {
    courseId: string; courseTitle: string; learnersPath: string; heading?: string;
}) {
    const navigate = useNavigate();
    const { learners, page, totalPages, totalElements, loading, errorStatus, errorMessage, loadPage, refresh } = useCourseLearnersInsights(courseId);
    const rows: LearnerRow[] = learners.map(l => ({
        id: l.learnerId, name: l.displayName ?? 'Name unavailable', courseTitle,
        membershipStatus: l.membershipStatus,
        progress: { completed: l.completedLessons, total: l.totalLessons, percent: l.progressPercentage }, mastery: l.masteryCounts,
        lastRecommendation: l.currentRecommendation ? { type: l.currentRecommendation.type,
            atLabel: new Date(l.currentRecommendation.recommendedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) } : undefined,
    }));
    return <Box sx={{ display: 'grid', gap: 2.5, minWidth: 0 }}>
        <Typography variant="h3" component="h2">{heading}</Typography>
        <Typography sx={{ color: 'text.secondary' }}>Mastery states reflect the latest submitted quiz evidence for each skill.</Typography>
        {errorStatus === 403 || errorStatus === 404 ? <ErrorView title="Learners not available"
            message="This course is unavailable, or you don't have access to its learners." onRetry={refresh} /> :
            loading ? <LoadingView message="Loading enrolled learners…" /> : errorMessage ? <ErrorView title="Couldn't load learners" message={errorMessage} onRetry={refresh} /> : <>
                <LiveLearnerTable rows={rows} learnerHref={learnerId => `${learnersPath}/${encodeURIComponent(learnerId)}`}
                    onOpen={learnerId => navigate(`${learnersPath}/${encodeURIComponent(learnerId)}`)} />
                {(rows.length > 0 || page === 0) && <PaginationBar page={page} totalPages={totalPages} totalItems={totalElements} pageSize={20} itemsOnPage={rows.length}
                    onChange={loadPage} noun="learners" nounOne="learner" />}
                {!rows.length && page > 0 && <Button onClick={() => loadPage(0)}>First page</Button>}
            </>}
    </Box>;
}
