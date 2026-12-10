import { useState } from 'react';
import { Box, Button, MenuItem, TextField, Typography } from '@mui/material';
import { Link, useNavigate } from 'react-router';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader, SearchPill } from '../../../../shared/components/PageHeader';
import { PaginationBar, TableToolbar } from '../../../../shared/components/DataTable';
import { EmptyView, ErrorView, LoadingView, SystemStateView } from '../../../../shared/components/StatusViews';
import { LearnerTable, LiveLearnerTable } from '../components/LearnerTable';
import { useCourseLearnersInsights, useInsightCourses } from '../hooks/useLearnerInsights';
import { useCourseEditorContext } from '../../course-management/hooks/useCourseEditor';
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

/** S22 production entry: a paged owned-Course selector. Selection navigates to the canonical Course route. */
export function LiveLearnerInsightsPage() {
    const navigate = useNavigate();
    const [page, setPage] = useEntryState('insights.coursePage', 0);
    const courses = useInsightCourses(page);
    return <Page>
        <PageHeader title="Learners" subtitle="Choose one of your courses to inspect learner progress, results, skill mastery and recommendation history." />
        {courses.loading ? <LoadingView message="Loading your courses…" /> : courses.error ?
            <ErrorView title="Couldn't load courses" message="We couldn't load your courses. Try again." onRetry={courses.reload} /> :
            courses.data?.totalElements === 0 ? <EmptyView icon="book" title="You haven't created a course yet"
                message="Create a course in Teaching first to view enrolled learners."
                action={<Button component={Link} to="/teach" variant="contained">Go to Teaching</Button>} /> : <Box sx={{ display: 'grid', gap: 3 }}>
                <TextField select label="Course" value="" onChange={event => navigate(`/teach/courses/${encodeURIComponent(event.target.value)}/learners`)} fullWidth
                    slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
                    <MenuItem value="" disabled>Choose a course</MenuItem>
                    {courses.data?.content.map(course => <MenuItem key={course.id} value={course.id} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{course.title}</MenuItem>)}
                </TextField>
                {courses.data && (courses.data.content.length > 0 || page === 0) && <PaginationBar page={page} totalPages={courses.data.totalPages} totalItems={courses.data.totalElements}
                    pageSize={100} itemsOnPage={courses.data.content.length} onChange={setPage} noun="courses" nounOne="course" />}
                {courses.data?.content.length === 0 && <EmptyView icon="book" title="This course page is empty" message="The course list may have changed. Return to the first page."
                    action={<Button onClick={() => setPage(0)}>First page</Button>} />}
            </Box>}
    </Page>;
}

/** Mounted only under FE14's CourseEditorFrame; it consumes the existing Course tree without another GET. */
export function CourseLearnersPage() {
    const { courseId, course } = useCourseEditorContext()!;
    const navigate = useNavigate();
    const { learners, page, totalPages, totalElements, loading, errorStatus, errorMessage, loadPage, refresh } = useCourseLearnersInsights(courseId);
    const rows: LearnerRow[] = learners.map(l => ({
        id: l.learnerId, name: l.displayName ?? 'Name unavailable', courseTitle: course.data!.title,
        membershipStatus: l.membershipStatus,
        progress: { completed: l.completedLessons, total: l.totalLessons, percent: l.progressPercentage }, mastery: l.masteryCounts,
        lastRecommendation: l.currentRecommendation ? { type: l.currentRecommendation.type,
            atLabel: new Date(l.currentRecommendation.recommendedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) } : undefined,
    }));
    return <Box sx={{ display: 'grid', gap: 2.5, minWidth: 0 }}>
        <Typography variant="h3" component="h2">Learners</Typography>
        <Typography sx={{ color: 'text.secondary' }}>Mastery states reflect the latest submitted quiz evidence for each skill.</Typography>
        {errorStatus === 403 || errorStatus === 404 ? <SystemStateView icon="lock" title="Learners not available"
            message="This course is unavailable, or you don't have access to its learners." actions={<Button onClick={refresh}>Try again</Button>} /> :
            loading ? <LoadingView message="Loading enrolled learners…" /> : errorMessage ? <ErrorView title="Couldn't load learners" message={errorMessage} onRetry={refresh} /> : <>
                <LiveLearnerTable rows={rows} learnerHref={learnerId => `/teach/courses/${encodeURIComponent(courseId)}/learners/${encodeURIComponent(learnerId)}`}
                    onOpen={learnerId => navigate(`/teach/courses/${encodeURIComponent(courseId)}/learners/${encodeURIComponent(learnerId)}`)} />
                {(rows.length > 0 || page === 0) && <PaginationBar page={page} totalPages={totalPages} totalItems={totalElements} pageSize={20} itemsOnPage={rows.length}
                    onChange={loadPage} noun="learners" nounOne="learner" />}
                {!rows.length && page > 0 && <Button onClick={() => loadPage(0)}>First page</Button>}
            </>}
    </Box>;
}
