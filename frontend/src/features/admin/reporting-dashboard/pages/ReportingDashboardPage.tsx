import { Box, MenuItem, TextField } from '@mui/material';
import type { ReactNode } from 'react';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader } from '../../../../shared/components/PageHeader';
import { EnrolmentChart } from '../components/EnrolmentChart';
import { MasteryDistributionChart } from '../components/MasteryDistributionChart';
import { useEffect, useState } from 'react';
import { Button } from '@mui/material';
import { ErrorView, LoadingView, SystemStateView } from '../../../../shared/components/StatusViews';
import { useAuth } from '../../../auth/hooks/useAuth';
import { useReportingMetrics } from '../hooks/useReportingMetrics';
import { readCourseMetrics } from '../api/reportingApi';
import type { CourseMetricRow, SkillDistributionRow } from '../types/reportingTypes';

export interface ReportingDashboardPageProps { courses: CourseMetricRow[]; selectedCourseId: string; onCourseChange: (courseId: string) => void; distribution: SkillDistributionRow[]; notice?: ReactNode }

/** S23 Platform overview: enrolments, completion, average quiz score and mastery distribution (US-17). No KPI cards or trends. */
export function ReportingDashboardPage({ courses, selectedCourseId, onCourseChange, distribution, notice }: ReportingDashboardPageProps) {
    const percent = (value: number) => `${Math.round(value)}%`;
    return <Page>
        <PageHeader title="Platform overview" subtitle="Learning outcomes across published courses. Each metric states its definition." />
        {notice}
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', xl: '1fr 1fr' } }}>
            <EnrolmentChart headingId="metric-enrolments" title="Enrolments by course" definition="Learners with an active or completed membership in each published course." valueHeader="Enrolments"
                data={courses.map((course) => ({ id: course.courseId, label: course.courseTitle, value: course.enrolments }))} format={(value) => String(value)} />
            <EnrolmentChart headingId="metric-completion" title="Completion rate by course" definition="Share of enrolled learners whose course status is Completed." valueHeader="Completion rate" max={100}
                data={courses.map((course) => ({ id: course.courseId, label: course.courseTitle, value: course.completionRate }))} format={percent} />
            <EnrolmentChart headingId="metric-score" title="Average quiz score by course" definition="Mean score of submitted quiz attempts in each course." valueHeader="Average score" max={100}
                data={courses.filter((course) => course.averageQuizScore !== null).map((course) => ({ id: course.courseId, label: course.courseTitle, value: course.averageQuizScore! }))} format={percent} />
            <Box sx={{ display: 'grid', gap: 2, alignContent: 'start' }}>
                <TextField select label="Course for mastery distribution" value={selectedCourseId} onChange={(event) => onCourseChange(event.target.value)} sx={{ maxWidth: 360 }}>
                    {courses.map((course) => <MenuItem key={course.courseId} value={course.courseId}>{course.courseTitle}</MenuItem>)}
                </TextField>
                <MasteryDistributionChart rows={distribution} definition="Number of enrolled learners in each skill state for the selected course." />
            </Box>
        </Box>
    </Page>;
}

/** Live S23 Platform Overview Dashboard: connects CT13 course metrics and skill mastery distributions. */
export function LiveReportingDashboardPage() {
    const auth = useAuth();
    const {
        courses,
        loading,
        errorStatus,
        errorMessage,
        selectedDetail,
        selectCourseDetail,
        refresh,
    } = useReportingMetrics(50);

    const [courseDist, setCourseDist] = useState<SkillDistributionRow[]>([]);

    // Default to first course
    const firstCourseId = courses[0]?.courseId;
    const [selectedId, setSelectedId] = useState<string>('');

    useEffect(() => {
        if (!selectedId && firstCourseId) {
            setSelectedId(firstCourseId);
        }
    }, [selectedId, firstCourseId]);

    useEffect(() => {
        if (selectedId) {
            void selectCourseDetail(selectedId);
        }
    }, [selectedId, selectCourseDetail]);

    useEffect(() => {
        if (selectedDetail && selectedDetail.masteryDistribution) {
            const distRows: SkillDistributionRow[] = selectedDetail.masteryDistribution.map((m) => ({
                skillId: m.skillId,
                skillName: m.skillName,
                counts: {
                    unknown: m.unknown,
                    learning: m.learning,
                    mastered: m.mastered,
                    weak: m.weak,
                },
            }));
            setCourseDist(distRows);
        } else {
            setCourseDist([]);
        }
    }, [selectedDetail]);

    if (loading) {
        return <Page><LoadingView message="Loading metrics dashboard…" /></Page>;
    }

    if (errorStatus === 403) {
        return (
            <Page>
                <SystemStateView
                    icon="lock"
                    title="Access denied"
                    message="Administrator privileges are required to view reporting metrics."
                />
            </Page>
        );
    }

    if (errorMessage) {
        return (
            <Page>
                <ErrorView title="Couldn't load metrics" message={errorMessage} onRetry={refresh} />
            </Page>
        );
    }

    const metricRows: CourseMetricRow[] = courses.map((c) => ({
        courseId: c.courseId,
        courseTitle: c.title,
        enrolments: c.joinedLearners,
        completionRate: c.completionRatePercent ?? 0,
        averageQuizScore: c.averageQuizScore,
    }));

    return (
        <ReportingDashboardPage
            courses={metricRows}
            selectedCourseId={selectedId || firstCourseId || ''}
            onCourseChange={(id) => setSelectedId(id)}
            distribution={courseDist}
        />
    );
}