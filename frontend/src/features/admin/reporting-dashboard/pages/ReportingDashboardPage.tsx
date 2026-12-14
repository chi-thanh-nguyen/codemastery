import { Box, Button, MenuItem, TextField, Typography } from '@mui/material';
import { useRef } from 'react';
import type { ReactNode, Ref } from 'react';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader } from '../../../../shared/components/PageHeader';
import { DataTable } from '../../../../shared/components/DataTable';
import { EmptyView, ErrorView, LoadingView, SystemStateView } from '../../../../shared/components/StatusViews';
import { StatusPill } from '../../../../shared/components/StatusPill';
import { ReportingPagination } from '../components/AuditLogTable';
import { EnrolmentChart } from '../components/EnrolmentChart';
import { MasteryDistributionChart } from '../components/MasteryDistributionChart';
import { useReportingMetrics } from '../hooks/useReportingMetrics';
import type { CourseMetricRow, CourseMetrics, SkillDistributionRow } from '../types/reportingTypes';

const definitions = {
    joined: 'Joined learners: active plus completed enrolments.',
    completion: 'Completion rate: joined learners who completed every published lesson, rounded down.',
    score: "Average quiz score: mean of each joined learner's latest practice or test attempt per quiz; placement diagnostics are excluded.",
};
export interface ReportingDashboardPageProps {
    courses: CourseMetricRow[]; selectedCourseId: string; onCourseChange: (courseId: string) => void; distribution: SkillDistributionRow[];
    notice?: ReactNode; metrics?: CourseMetrics[]; footer?: ReactNode; detailState?: ReactNode; listState?: ReactNode; listRef?: Ref<HTMLDivElement>; detailRef?: Ref<HTMLDivElement>;
}
/** S23 presentation. Only the live adapter below owns fetching; previews supply isolated view models. */
export function ReportingDashboardPage({ courses, selectedCourseId, onCourseChange, distribution, notice, metrics, footer, detailState, listState, listRef, detailRef }: ReportingDashboardPageProps) {
    return <Page>
        <PageHeader title="Platform overview" subtitle="Per-course snapshots, including hidden courses. Charts show the current page of courses. Left learners are excluded from rates."
            actions={notice} />
        <Box sx={{ display: 'grid', gap: 3, minWidth: 0, gridTemplateColumns: 'minmax(0,1fr)' }}>
            <Box sx={{ display: listState == null ? 'grid' : 'none', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', xl: 'minmax(0,1fr) minmax(0,1fr)' } }}>
                <EnrolmentChart headingId="metric-enrolments" title="Joined learners by course" definition={definitions.joined} valueHeader="Joined learners"
                    data={listState == null ? courses.map(row => ({ id: row.courseId, label: row.courseTitle, value: row.enrolments })) : null} format={String} />
                <EnrolmentChart headingId="metric-completion" title="Completion rate by course" definition={definitions.completion} valueHeader="Completion rate" max={100}
                    data={listState == null ? courses.map(row => ({ id: row.courseId, label: row.courseTitle, value: row.completionRate })) : null} format={value => `${value}%`} />
            </Box>
            {metrics && <Box ref={listRef} tabIndex={-1} component="section" aria-label="Per-course metrics" sx={{ minWidth: 0 }}>
                {listState ?? <DataTable label="Per-course metrics" rows={metrics} getRowId={row => row.courseId} selectedId={selectedCourseId}
                    empty={<EmptyView icon="chart" title="No courses yet" message="Course metrics will appear here when courses are available." />}
                    columns={[
                        { key: 'course', header: 'Course', description: 'All courses, including hidden courses.', primary: true, render: row => <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}><Button aria-pressed={row.courseId === selectedCourseId} onClick={() => onCourseChange(row.courseId)} sx={{ textAlign: 'left', overflowWrap: 'anywhere', whiteSpace: 'normal', maxWidth: '100%' }}>{row.title}</Button>{row.publicationStatus === 'hidden' && <StatusPill size="tag">Hidden</StatusPill>}</Box> },
                        { key: 'joined', header: 'Joined learners', description: definitions.joined, align: 'right', render: row => row.joinedLearners },
                        { key: 'active', header: 'Active', description: 'Count of stored active enrolments.', align: 'right', render: row => row.activeEnrollments },
                        { key: 'completed', header: 'Completed', description: 'Count of stored completed enrolments; distinct from completion based on current lessons.', align: 'right', render: row => row.completedEnrollments },
                        { key: 'left', header: 'Left', description: 'Count of stored left enrolments, excluded from joined learners.', align: 'right', render: row => row.leftEnrollments },
                        { key: 'completion', header: 'Completion rate', description: definitions.completion, align: 'right', render: row => row.completionRatePercent === null ? '— · No joined learners' : `${row.completionRatePercent}%` },
                        { key: 'score', header: 'Average quiz score', description: definitions.score, align: 'right', render: row => row.averageQuizScore === null ? '— · No scored quizzes' : `${row.averageQuizScore.toFixed(2)}%` },
                        { key: 'pairs', header: 'Scored learner–quiz pairs', description: 'Joined learner–quiz pairs with a submitted practice or test attempt, including hidden quizzes; diagnostics excluded.', align: 'right', render: row => row.scoredLearnerQuizPairs },
                    ]} />}{footer}
                <Box sx={{ mt: 2, display: 'grid', gap: .75 }}>
                    {Object.values(definitions).map(text => <Typography key={text} variant="body2" sx={{ color: 'text.secondary' }}>{text}</Typography>)}
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>Active, Completed and Left count stored enrolment statuses. Completion uses currently published lessons; a course with no published lessons completes nobody. Scored pairs include hidden practice and test quizzes. Scores are rounded half-up to two decimal places by the server.</Typography>
                </Box>
            </Box>}
            {courses.length > 0 && <Box ref={detailRef} tabIndex={-1} role="region" aria-label="Selected course mastery" sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
                <TextField select label="Course for mastery distribution" value={selectedCourseId} onChange={event => onCourseChange(event.target.value)} sx={{ maxWidth: 420, width: '100%', minWidth: 0 }}>
                    {!selectedCourseId && <MenuItem value="">Select a course</MenuItem>}
                    {courses.map(row => <MenuItem key={row.courseId} value={row.courseId} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{row.courseTitle}</MenuItem>)}
                </TextField>
                {detailState ?? <MasteryDistributionChart key={selectedCourseId} rows={distribution} definition="Counts of joined learners in each skill state for the selected course. Missing mastery records count as Unknown." />}
            </Box>}
        </Box>
    </Page>;
}
export function LiveReportingDashboardPage() {
    const metrics = useReportingMetrics();
    const listRegion = useRef<HTMLDivElement>(null), detailRegion = useRef<HTMLDivElement>(null);
    if (metrics.denied || !metrics.admitted) return <Page><SystemStateView icon="lock" title="You don't have access to this page" message="Administrator privileges are required. Reload CodeMastery or sign in again to update your menus." /></Page>;
    const detail = metrics.detail.data;
    const distribution: SkillDistributionRow[] = detail?.masteryDistribution.map(row => ({ skillId: row.skillId, skillName: row.skillName, counts: { unknown: row.unknown, learning: row.learning, mastered: row.mastered, weak: row.weak } })) ?? [];
    const data = metrics.data;
    return <ReportingDashboardPage courses={metrics.courses.map(row => ({ courseId: row.courseId, courseTitle: `${row.title}${row.publicationStatus === 'hidden' ? ' · Hidden' : ''}`, enrolments: row.joinedLearners, completionRate: row.completionRatePercent, averageQuizScore: row.averageQuizScore }))}
        listRef={listRegion} detailRef={detailRegion} metrics={metrics.courses} selectedCourseId={metrics.selectedCourseId} onCourseChange={metrics.selectCourseDetail} distribution={distribution}
        notice={<Button variant="outlined" onClick={metrics.refresh}>Refresh</Button>}
        listState={metrics.loading ? <LoadingView message="Loading course metrics…" /> : metrics.error ? <ErrorView title="Couldn't load metrics" message={metrics.error.message} onRetry={() => { listRegion.current?.focus(); metrics.refresh(); }} /> : undefined}
        footer={<ReportingPagination key={metrics.owner} data={data} page={metrics.page} onPage={metrics.loadPage} noun="courses" nounOne="course" />}
        detailState={metrics.detail.loading ? <LoadingView message="Loading selected course mastery…" /> : metrics.detail.error ? <ErrorView title="Couldn't load course mastery" message={metrics.detail.error.status === 404 ? 'This course is no longer available. Refresh the course list or choose another course.' : metrics.detail.error.message} onRetry={() => { detailRegion.current?.focus(); metrics.retryDetail(); }} /> : !metrics.selectedCourseId ? <Typography>Select a course to view mastery.</Typography> : undefined} />;
}
