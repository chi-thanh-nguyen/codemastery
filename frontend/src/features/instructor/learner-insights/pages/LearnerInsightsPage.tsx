import { useState } from 'react';
import { Box, MenuItem, TextField } from '@mui/material';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader, SearchPill } from '../../../../shared/components/PageHeader';
import { TableToolbar } from '../../../../shared/components/DataTable';
import { LearnerTable } from '../components/LearnerTable';
import type { LearnerRow } from '../types/learnerInsightsTypes';
import { useEffect } from 'react';
import { Button } from '@mui/material';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { PaginationBar } from '../../../../shared/components/DataTable';
import { EmptyView, ErrorView, LoadingView, SystemStateView } from '../../../../shared/components/StatusViews';
import { useAuth } from '../../../auth/hooks/useAuth';
import { listOwnedCoursesForInsights } from '../api/learnerInsightsApi';
import { useCourseLearnersInsights } from '../hooks/useLearnerInsights';
import { LiveLearnerTable } from '../components/LearnerTable';
import type { OwnedCourseOption } from '../types/learnerInsightsTypes';
import { ApiError } from '../../../../shared/types/apiTypes';

/** S22 Learner insights: enrolled learners in owned courses with progress, scores, states and recommendations. */
export function LearnerInsightsPage({ rows, courses, onOpen }: { rows: LearnerRow[]; courses: string[]; onOpen: (id: string) => void }) {
    const [course, setCourse] = useState(courses[0] ?? ''), [query, setQuery] = useState('');
    const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' }>({ key: 'name', direction: 'asc' });
    const value = (row: LearnerRow) => sort.key === 'progress' ? row.progress.percent : sort.key === 'score' ? row.latestScore ?? -1 : row.name.toLowerCase();
    const visible = rows.filter((row) => row.courseTitle === course && row.name.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => { const x = value(a), y = value(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort.direction === 'asc' ? 1 : -1); });
    return <Page>
        <PageHeader title="Learners" subtitle="Progress, results, skill states and recommendation history for learners enrolled in your courses." />
        <TableToolbar count={`${visible.length} ${visible.length === 1 ? 'learner' : 'learners'}`}>
            <TextField select label="Course" value={course} onChange={(event) => setCourse(event.target.value)} sx={{ minWidth: 240 }}>{courses.map((item) => <MenuItem key={item} value={item}>{item}</MenuItem>)}</TextField>
            <Box sx={{ flex: '1 1 220px', maxWidth: 340, alignSelf: 'flex-end' }}><SearchPill label="Search learners" value={query} onChange={setQuery} onClear={() => setQuery('')} /></Box>
        </TableToolbar>
        <LearnerTable rows={visible} onOpen={onOpen} sort={{ ...sort, onChange: (key) => setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' })) }} />
    </Page>;
}

/** Live S22 Learner Insights Page: choose an owned course and inspect enrolled learners (CT33). */
export function LiveLearnerInsightsPage() {
    const auth = useAuth();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const selectedCourseId = searchParams.get('courseId') ?? undefined;

    const [courses, setCourses] = useState<OwnedCourseOption[]>([]);
    const [coursesLoading, setCoursesLoading] = useState(true);
    const [coursesError, setCoursesError] = useState<string | null>(null);
    const [courseRetry, setCourseRetry] = useState(0);

    useEffect(() => {
        let alive = true;
        const controller = new AbortController();
        const gen = auth.generation;
        setCoursesLoading(true);
        setCoursesError(null);

        listOwnedCoursesForInsights(0, 100, {
            signal: controller.signal,
            isCurrent: () => alive && auth.generation === gen,
        })
            .then((res) => {
                if (!alive || auth.generation !== gen) return;
                setCourses(res.content);
                if (!selectedCourseId && res.content.length > 0) {
                    setSearchParams({ courseId: res.content[0].id }, { replace: true });
                }
            })
            .catch((err: unknown) => {
                if (!alive || auth.generation !== gen || (err instanceof ApiError && err.kind === 'cancelled')) return;
                setCoursesError(err instanceof Error ? err.message : "Couldn't load your courses.");
            })
            .finally(() => {
                if (alive && auth.generation === gen) setCoursesLoading(false);
            });

        return () => {
            alive = false;
            controller.abort();
        };
    }, [auth.generation, courseRetry, selectedCourseId, setSearchParams]);

    const activeCourse = courses.find((c) => c.id === selectedCourseId) ?? courses[0];
    const {
        learners,
        page,
        totalPages,
        totalElements,
        loading: learnersLoading,
        errorStatus,
        errorMessage,
        loadPage,
        refresh,
    } = useCourseLearnersInsights(activeCourse?.id);

    if (coursesLoading) {
        return <Page><LoadingView message="Loading your courses…" /></Page>;
    }

    if (coursesError) {
        return (
            <Page>
                <ErrorView title="Couldn't load courses" message={coursesError} onRetry={() => setCourseRetry((r) => r + 1)} />
            </Page>
        );
    }

    if (courses.length === 0) {
        return (
            <Page>
                <PageHeader title="Learners" subtitle="Inspect learner progress, results, skill mastery and recommendation history." />
                <EmptyView
                    icon="book"
                    title="You haven't created a course yet"
                    message="Create a course in Teaching first to view enrolled learners."
                    action={<Button component={Link} to="/teach" variant="contained">Go to Teaching</Button>}
                />
            </Page>
        );
    }

    const rows: LearnerRow[] = learners.map((l) => ({
        id: l.learnerId,
        name: l.displayName ?? 'Name unavailable',
        courseTitle: activeCourse?.title ?? '',
        membershipStatus: l.membershipStatus,
        progress: {
            completed: l.completedLessons,
            total: l.totalLessons,
            percent: l.progressPercentage,
        },
        mastery: l.masteryCounts,
        lastRecommendation: l.currentRecommendation
            ? {
                type: l.currentRecommendation.type,
                atLabel: new Date(l.currentRecommendation.recommendedAt).toLocaleString('en-US', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                }),
            }
            : undefined,
    }));

    return (
        <Page>
            <PageHeader
                title="Learners"
                subtitle="Progress, results, skill states and recommendation history for learners enrolled in your courses."
            />
            <TableToolbar count={learnersLoading ? undefined : `${totalElements} ${totalElements === 1 ? 'learner' : 'learners'}`}>
                <TextField
                    select
                    label="Course"
                    value={activeCourse?.id ?? ''}
                    onChange={(e) => setSearchParams({ courseId: e.target.value }, { replace: true })}
                    sx={{ minWidth: 260 }}
                >
                    {courses.map((c) => (
                        <MenuItem key={c.id} value={c.id}>
                            {c.title}
                        </MenuItem>
                    ))}
                </TextField>
            </TableToolbar>

            {errorStatus === 403 || errorStatus === 404 ? (
                <SystemStateView
                    icon="lock"
                    title="Course not accessible"
                    message="You don't have access to view learners in this course."
                />
            ) : learnersLoading ? (
                <LoadingView message="Loading enrolled learners…" />
            ) : errorMessage ? (
                <ErrorView title="Couldn't load learners" message={errorMessage} onRetry={refresh} />
            ) : (
                <>
                    <LiveLearnerTable
                        rows={rows}
                        onOpen={(learnerId) =>
                            navigate(`/teach/courses/${encodeURIComponent(activeCourse!.id)}/learners/${encodeURIComponent(learnerId)}`)
                        }
                    />
                    {totalElements > 0 && (
                        <PaginationBar
                            page={page}
                            totalPages={totalPages}
                            totalItems={totalElements}
                            pageSize={20}
                            itemsOnPage={learners.length}
                            onChange={loadPage}
                            noun="learners"
                            nounOne="learner"
                        />
                    )}
                </>
            )}
        </Page>
    );
}