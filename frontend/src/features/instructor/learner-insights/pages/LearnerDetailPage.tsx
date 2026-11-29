import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader } from '../../../../shared/components/PageHeader';
import type { Crumb } from '../../../../shared/components/PageHeader';
import { SegmentedControl } from '../../../../shared/components/ViewRail';
import { DataTable } from '../../../../shared/components/DataTable';
import { EmptyView } from '../../../../shared/components/StatusViews';
import { ProgressLine, StatGroup, StatTile, Tile } from '../../../../shared/components/Tile';
import { RecommendationLogTable } from '../components/RecommendationLogTable';
import type { LearnerRow, RecommendationLogRow, ResultRow } from '../types/learnerInsightsTypes';
import { useState } from 'react';
import { Alert, Button, Drawer, IconButton } from '@mui/material';
import { Link } from 'react-router';
import { ErrorView, LoadingView, SystemStateView } from '../../../../shared/components/StatusViews';
import { MasteryLegend, MasteryTag, StatusPill, masteryMeta } from '../../../../shared/components/StatusPill';
import { PresentationIcon } from '../../../../shared/components/PresentationIcon';
import { PaginationBar } from '../../../../shared/components/DataTable';
import { useLearnerDetailInsights } from '../hooks/useLearnerInsights';
import type { InsightMasterySkill } from '../types/learnerInsightsTypes';
import { radius, roles } from '../../../../app/theme/theme';

export type LearnerDetailView = 'progress' | 'results' | 'mastery' | 'recommendations';
export interface LearnerDetailPageProps { learner: LearnerRow; view: LearnerDetailView; onViewChange: (view: LearnerDetailView) => void; results: ResultRow[]; log: RecommendationLogRow[]; masteryMap: ReactNode; back?: Crumb; progressDetail?: ReactNode }

/** S22 Learner detail: progress, results, read-only Mastery Map and recommendation log (US-14). */
export function LearnerDetailPage({ learner, view, onViewChange, results, log, masteryMap, back, progressDetail }: LearnerDetailPageProps) {
    return <Page>
        <PageHeader title={learner.name} subtitle={learner.courseTitle} back={back} />
        <Box sx={{ mb: 4 }}><SegmentedControl label="Learner detail sections" value={view} onChange={onViewChange}
            options={[{ value: 'progress', label: 'Progress' }, { value: 'results', label: 'Results' }, { value: 'mastery', label: 'Mastery Map' }, { value: 'recommendations', label: 'Recommendation log' }]} /></Box>
        {view === 'progress' && <Box sx={{ display: 'grid', gap: 3 }}>
            <StatGroup label="Learner progress"><StatTile value={learner.progress.total} label="Lessons" tone="sky" /><StatTile value={learner.progress.completed} label="Completed" tone="mint" /><StatTile value={learner.progress.total - learner.progress.completed} label="Remaining" tone="dashed" /></StatGroup>
            <Tile><Typography variant="h4" component="h2" sx={{ mb: 1.5 }}>Course progress</Typography><ProgressLine {...learner.progress} label={`${learner.name} course progress`} /></Tile>
            {progressDetail}
        </Box>}
        {view === 'results' && <DataTable label="Quiz results" rows={results} getRowId={(row) => row.id}
            empty={<EmptyView icon="quiz" title="No quiz results yet" message="Submitted quizzes appear here." />}
            columns={[{ key: 'title', header: 'Quiz', primary: true, render: (row) => <Typography sx={{ fontWeight: 600 }}>{row.title}</Typography> }, { key: 'kind', header: 'Kind', render: (row) => row.kindLabel },
            { key: 'attempt', header: 'Attempt', align: 'right', render: (row) => row.attempt }, { key: 'submitted', header: 'Submitted', render: (row) => row.submittedAtLabel },
            { key: 'score', header: 'Score', align: 'right', render: (row) => <Typography component="span" className="cm-tabular" sx={{ fontWeight: 600 }}>{row.score}%</Typography> }]} />}
        {view === 'mastery' && masteryMap}
        {view === 'recommendations' && <RecommendationLogTable rows={log} />}
    </Page>;
}

const quizKindLabels = {
    diagnostic: 'Placement diagnostic',
    practice: 'Practice quiz',
    test: 'Test',
} as const;

/**
 * Live S22 Learner Detail Page (DESIGN.md r12 / D9-6):
 * Progress, Results (with owner attempt result side sheet, no answer keys),
 * Mastery Map (no cross-feature import from features/mastery), and Recommendation history.
 */
export function LiveLearnerDetailPage({
    courseId,
    learnerId,
    renderMasteryGraph,
}: {
    courseId: string;
    learnerId: string;
    renderMasteryGraph?: (skills: InsightMasterySkill[]) => ReactNode;
}) {
    const [view, setView] = useState<LearnerDetailView>('progress');
    const [sheetOpen, setSheetOpen] = useState(false);

    const {
        courseTitle,
        lessons,
        learner,
        masteryMap,
        attempts,
        recommendations,
        recPage,
        recTotalPages,
        loading,
        errorStatus,
        errorMessage,
        selectedAttemptResult,
        resultLoading,
        resultError,
        refresh,
        loadRecommendationsPage,
        openAttemptResult,
        closeAttemptResult,
    } = useLearnerDetailInsights(courseId, learnerId);

    if (loading) {
        return <Page><LoadingView message="Loading learner details…" /></Page>;
    }

    if (errorStatus === 403 || errorStatus === 404) {
        return (
            <Page>
                <SystemStateView
                    icon="search"
                    title="Learner not available"
                    message="This learner is not enrolled in this course, or the course is unavailable."
                    actions={
                        <Button component={Link} to={`/teach/learners?courseId=${encodeURIComponent(courseId)}`} variant="contained">
                            Back to learners
                        </Button>
                    }
                />
            </Page>
        );
    }

    if (errorMessage || !learner) {
        return (
            <Page>
                <ErrorView title="Couldn't load learner insights" message={errorMessage ?? 'Please try again.'} onRetry={refresh} />
            </Page>
        );
    }

    const lessonTitles = new Map(lessons.map((l) => [l.id, l.title]));
    const learnerName = learner.displayName ?? 'Name unavailable';

    const learnerRow: LearnerRow = {
        id: learner.learnerId,
        name: learnerName,
        courseTitle,
        membershipStatus: learner.membershipStatus,
        progress: {
            completed: learner.completedLessons,
            total: learner.totalLessons,
            percent: learner.progressPercentage,
        },
        mastery: learner.masteryCounts,
    };

    const logRows: RecommendationLogRow[] = recommendations.map((r) => ({
        id: r.id,
        atLabel: new Date(r.recommendedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
        type: r.type,
        targetLesson: lessonTitles.get(r.targetLessonId) ?? 'Lesson',
        reason: r.reason,
    }));

    const skills = masteryMap?.skills ?? [];
    const skillById = new Map(skills.map((s) => [s.id, s]));

    const masteryContent = (
        <Box sx={{ display: 'grid', gap: 3 }}>
            {skills.length === 0 ? (
                <EmptyView
                    icon="map"
                    title="This course doesn't have a skill map yet"
                    message="Skills added in the Skill Graph editor will appear here."
                />
            ) : (
                <>
                    {renderMasteryGraph && renderMasteryGraph(skills)}
                    <DataTable
                        label={`Mastery map for ${learnerName}`}
                        rows={skills}
                        getRowId={(s) => s.id}
                        columns={[
                            { key: 'skill', header: 'Skill', primary: true, render: (s) => <Typography sx={{ fontWeight: 600 }}>{s.name}</Typography> },
                            { key: 'state', header: 'State', render: (s) => <MasteryTag state={s.state} /> },
                            {
                                key: 'prerequisites',
                                header: 'Prerequisites',
                                render: (s) =>
                                    s.prerequisiteSkillIds.length === 0
                                        ? 'None'
                                        : s.prerequisiteSkillIds
                                            .map((pid) => skillById.get(pid))
                                            .filter(Boolean)
                                            .map((p) => `${p!.name} (${masteryMeta[p!.state].label})`)
                                            .join(', '),
                            },
                            {
                                key: 'score',
                                header: 'Latest score',
                                align: 'right',
                                render: (s) => <span className="cm-tabular">{s.latestScore !== null ? `${s.latestScore}%` : '—'}</span>,
                            },
                        ]}
                    />
                    <Box sx={{ display: 'grid', gap: 1 }}>
                        <MasteryLegend />
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            Mastery states reflect the latest submitted quiz evidence for each skill.
                        </Typography>
                    </Box>
                </>
            )}
        </Box>
    );

    const handleOpenResult = (quizId: string, attemptId: string) => {
        setSheetOpen(true);
        void openAttemptResult(quizId, attemptId);
    };

    const handleCloseSheet = () => {
        setSheetOpen(false);
        closeAttemptResult();
    };

    return (
        <Page>
            <PageHeader
                title={learnerName}
                subtitle={courseTitle}
                back={{ label: 'Learners', href: `/teach/learners?courseId=${encodeURIComponent(courseId)}` }}
                actions={
                    <StatusPill size="tag" tone={learner.membershipStatus === 'completed' ? 'mint' : 'neutral'}>
                        {learner.membershipStatus === 'completed' ? 'Completed' : 'Active'}
                    </StatusPill>
                }
            />

            <Box sx={{ mb: 4 }}>
                <SegmentedControl
                    label="Learner detail sections"
                    value={view}
                    onChange={setView}
                    options={[
                        { value: 'progress', label: 'Progress' },
                        { value: 'results', label: 'Results' },
                        { value: 'mastery', label: 'Mastery Map' },
                        { value: 'recommendations', label: 'Recommendation log' },
                    ]}
                />
            </Box>

            {view === 'progress' && (
                <Box sx={{ display: 'grid', gap: 3 }}>
                    <StatGroup label="Learner progress">
                        <StatTile value={learnerRow.progress.total} label="Lessons" tone="sky" />
                        <StatTile value={learnerRow.progress.completed} label="Completed" tone="mint" />
                        <StatTile value={learnerRow.progress.total - learnerRow.progress.completed} label="Remaining" tone="dashed" />
                    </StatGroup>
                    <Tile>
                        <Typography variant="h4" component="h2" sx={{ mb: 1.5 }}>
                            Course progress
                        </Typography>
                        <ProgressLine {...learnerRow.progress} label={`${learnerName} course progress`} />
                    </Tile>
                </Box>
            )}

            {view === 'results' && (
                <DataTable
                    label="Quiz results"
                    rows={attempts}
                    getRowId={(a) => a.attemptId}
                    empty={<EmptyView icon="quiz" title="No quiz results yet" message="Submitted quizzes appear here." />}
                    columns={[
                        { key: 'title', header: 'Quiz', primary: true, render: (a) => <Typography sx={{ fontWeight: 600 }}>{a.quizTitle}</Typography> },
                        { key: 'kind', header: 'Kind', render: (a) => quizKindLabels[a.quizKind] },
                        { key: 'attempt', header: 'Attempt', align: 'right', render: (a) => a.attemptNumber },
                        {
                            key: 'submitted',
                            header: 'Submitted',
                            render: (a) => new Date(a.submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
                        },
                        {
                            key: 'score',
                            header: 'Score',
                            align: 'right',
                            render: (a) => <Typography component="span" className="cm-tabular" sx={{ fontWeight: 600 }}>{a.scorePercentage}%</Typography>,
                        },
                    ]}
                    actions={(a) => (
                        <Button variant="text" size="small" onClick={() => handleOpenResult(a.quizId, a.attemptId)}>
                            View result
                        </Button>
                    )}
                />
            )}

            {view === 'mastery' && masteryContent}

            {view === 'recommendations' && (
                <Box>
                    <RecommendationLogTable rows={logRows} />
                    {recTotalPages > 1 && (
                        <PaginationBar
                            page={recPage}
                            totalPages={recTotalPages}
                            totalItems={recTotalPages * 20}
                            pageSize={20}
                            itemsOnPage={logRows.length}
                            onChange={loadRecommendationsPage}
                            noun="recommendations"
                            nounOne="recommendation"
                        />
                    )}
                </Box>
            )}

            {/* Owner attempt result side sheet (480px, D9-6: selections + correctness only, never answer keys) */}
            <Drawer
                anchor="right"
                open={sheetOpen}
                onClose={handleCloseSheet}
                slotProps={{
                    paper: {
                        sx: {
                            width: { xs: '100vw', md: 480 },
                            p: 3,
                            bgcolor: roles.bg.raised,
                            color: roles.text.primary,
                        },
                    },
                }}
            >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                    <Typography variant="h3" component="h2">Attempt result</Typography>
                    <IconButton aria-label="Close result" onClick={handleCloseSheet}>
                        <PresentationIcon name="close" />
                    </IconButton>
                </Box>

                {resultLoading ? (
                    <LoadingView message="Loading attempt result…" />
                ) : resultError ? (
                    <Alert severity="error">{resultError}</Alert>
                ) : selectedAttemptResult ? (
                    <Box sx={{ display: 'grid', gap: 2.5 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                Attempt {selectedAttemptResult.attemptNumber} · Submitted{' '}
                                {new Date(selectedAttemptResult.submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
                            </Typography>
                            <StatusPill size="tag" tone="sky">Score: {selectedAttemptResult.scorePercentage}%</StatusPill>
                        </Box>

                        <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}>
                            {selectedAttemptResult.answers
                                .slice()
                                .sort((a, b) => a.position - b.position)
                                .map((ans) => {
                                    const chosen = ans.options.filter((_, idx) => ans.selectedOptions[idx]);
                                    return (
                                        <Box
                                            component="li"
                                            key={ans.questionId}
                                            sx={{ p: 2, borderRadius: `${radius.md}px`, bgcolor: roles.bg.surface, border: `1px solid ${roles.line.hairline}` }}
                                        >
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1, mb: 1 }}>
                                                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                                    Question {ans.position}
                                                </Typography>
                                                <StatusPill size="tag" tone={ans.correct ? 'mint' : 'rose'} icon={ans.correct ? 'check-circle' : 'alert-circle'}>
                                                    {ans.correct ? 'Correct' : 'Incorrect'}
                                                </StatusPill>
                                            </Box>
                                            <Typography sx={{ fontWeight: 600, whiteSpace: 'pre-wrap', mb: 1 }}>{ans.prompt}</Typography>
                                            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                                Learner selected: <strong>{chosen.length > 0 ? chosen.join(', ') : 'Not answered'}</strong>
                                            </Typography>
                                        </Box>
                                    );
                                })}
                        </Box>
                    </Box>
                ) : null}
            </Drawer>
        </Page>
    );
}