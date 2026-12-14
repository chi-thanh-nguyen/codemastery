import { useEntryState } from '../../../../shared/hooks/useNavigationHistory';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, Drawer, IconButton, Typography } from '@mui/material';
import { Link } from 'react-router';
import { Page } from '../../../../layouts/DashboardLayout';
import { FencedText } from '../../../../shared/components/CodeBlock';
import { PageHeader } from '../../../../shared/components/PageHeader';
import type { Crumb } from '../../../../shared/components/PageHeader';
import { SegmentedControl, ViewRail } from '../../../../shared/components/ViewRail';
import { DataTable, PaginationBar } from '../../../../shared/components/DataTable';
import { EmptyView, ErrorView, LoadingView, SystemStateView } from '../../../../shared/components/StatusViews';
import { ProgressLine, StatGroup, StatTile, Tile } from '../../../../shared/components/Tile';
import { MasteryLegend, MasteryTag, StatusPill } from '../../../../shared/components/StatusPill';
import { MasteryGraph } from '../../../../shared/components/MasteryGraph';
import type { MasteryGraphHandle } from '../../../../shared/components/MasteryGraph';
import { PresentationIcon } from '../../../../shared/components/PresentationIcon';
import { RecommendationLogTable } from '../components/RecommendationLogTable';
import { useLearnerDetailInsights } from '../hooks/useLearnerInsights';
import type { LearnerRow, RecommendationLogRow, ResultRow } from '../types/learnerInsightsTypes';
import type { OwnedCourse } from '../../course-management/api/instructorCourseApi';
import { CourseRefreshAlert } from '../../course-management/pages/CourseEditorPage';
import { CourseUnavailable, courseRefused, errorMessage } from '../../course-management/pages/QuestionBankPage';
import { failureStatus } from '../../course-management/hooks/useAssessmentEditor';
import { radius, roles } from '../../../../app/theme/theme';

export type LearnerDetailView = 'progress' | 'results' | 'mastery' | 'recommendations';
export interface LearnerDetailPageProps { learner: LearnerRow; view: LearnerDetailView; onViewChange: (view: LearnerDetailView) => void; results: ResultRow[]; log: RecommendationLogRow[]; masteryMap: ReactNode; back?: Crumb; progressDetail?: ReactNode }

/** S22 Learner detail: progress, results, read-only Mastery Map and recommendation log (US-14). */
export function LearnerDetailPage({ learner, view, onViewChange, results, log, masteryMap, back, progressDetail }: LearnerDetailPageProps) {
    return <Page>
        <PageHeader title={learner.name} subtitle={learner.courseTitle} back={back} />
        <Box sx={{ mb: 4 }}><SegmentedControl label="Learner detail sections" value={view} onChange={onViewChange}
            options={[{ value: 'progress', label: 'Progress' }, { value: 'results', label: 'Results' }, { value: 'mastery', label: 'Mastery Map' }, { value: 'recommendations', label: 'Recommendation history' }]} /></Box>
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

const quizKindLabels = { diagnostic: 'Placement diagnostic', practice: 'Practice quiz', test: 'Test' } as const;
const time = (value: string) => new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const masteryStatement = 'Mastery states reflect the latest submitted quiz evidence for each skill.';
interface CourseSource { data: OwnedCourse | null; error: unknown; reload: () => void }

/** The owning workspace supplies one Course read, including on direct detail links and reloads. */
export function LiveLearnerDetailPage({ courseId, learnerId, course, learnersPath = `/teach/courses/${encodeURIComponent(courseId)}/learners` }: { courseId: string; learnerId: string; course: CourseSource; learnersPath?: string }) {
    if (course.error && courseRefused(course.error)) return <Page><CourseUnavailable status={failureStatus(course.error)} /></Page>;
    if (!course.data) return <Page>{course.error ? <ErrorView headingLevel="h1" title="We couldn't load this course." message={errorMessage(course.error)} onRetry={course.reload} /> : <LoadingView message="Loading course…" />}</Page>;
    return <LearnerDetail key={`${courseId}:${learnerId}`} courseId={courseId} learnerId={learnerId} course={course} learnersPath={learnersPath} />;
}
function LearnerDetail({ courseId, learnerId, course, learnersPath }: { courseId: string; learnerId: string; course: CourseSource; learnersPath: string }) {
    const [view, setView] = useEntryState<LearnerDetailView>('learner-detail.view', 'progress');
    const [mapView, setMapView] = useEntryState<'graph' | 'list'>('learner-detail.map-view', 'graph');
    const [selectedSkill, selectSkill] = useState<string | null>(null);
    const graph = useRef<MasteryGraphHandle>(null);
    const sheetTitle = useId(), sectionId = useId();
    const insights = useLearnerDetailInsights(courseId, learnerId);
    const resultTrigger = useRef<string | null>(null), sheetOpen = useRef(false), closeResult = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => { sheetOpen.current = insights.selectedAttempt !== null; }, [insights.selectedAttempt]);
    const triggerId = (attemptId: string) => `${sheetTitle}-open-${attemptId}`;
    const { learner, masteryMap } = insights;
    const back = learnersPath;
    // A refusal in any learner-scoped read hides the entire personal view, including an open sheet.
    if (insights.errorStatus === 403 || insights.errorStatus === 404) return <Page><SystemStateView icon="search" title="Learner not available"
        message="This learner is not enrolled in this course, or the course is unavailable."
        actions={<><Button component={Link} to={back} variant="contained">Back to learners</Button><Button onClick={insights.refresh}>Try again</Button></>} /></Page>;
    if (insights.loading) return <Page><LoadingView message="Loading learner details…" /></Page>;
    if (insights.errorMessage || !learner || !masteryMap) return <Page><ErrorView headingLevel="h1" title="Couldn't load learner insights" message={insights.errorMessage ?? 'Please try again.'} onRetry={insights.refresh} /></Page>;
    const name = learner.displayName ?? 'Name unavailable';
    const lessonTitles = new Map(course.data!.chapters.flatMap(ch => ch.lessons.map(l => [l.id.toLowerCase(), l.title] as const)));
    const title = (id: string) => lessonTitles.get(id.toLowerCase()) ?? 'Lesson unavailable';
    const skills = masteryMap.skills;
    const byId = new Map(skills.map(s => [s.id.toLowerCase(), s]));
    const chosenSkill = selectedSkill ? byId.get(selectedSkill.toLowerCase()) : null;
    const log = insights.recommendations.map(r => ({ id: r.id, atLabel: time(r.recommendedAt), type: r.type, targetLesson: title(r.targetLessonId), reason: r.reason }));
    const missingLesson = skills.some(s => s.relatedLessonIds.some(id => !lessonTitles.has(id.toLowerCase()))) || insights.recommendations.some(r => !lessonTitles.has(r.targetLessonId.toLowerCase()));
    return <Page>
        <Box sx={{ overflowWrap: 'anywhere' }}><PageHeader title={name} subtitle={course.data!.title} back={{ label: 'Learners', href: back, contextual: true }}
            meta={<StatusPill size="tag" tone={learner.membershipStatus === 'completed' ? 'mint' : 'neutral'}>{learner.membershipStatus === 'completed' ? 'Completed' : 'Active'}</StatusPill>}
            actions={<Button onClick={insights.refresh}>Refresh insights</Button>} /></Box>
        <CourseRefreshAlert course={course} />
        <Box sx={{ mb: 4 }}><SegmentedControl label="Learner detail sections" value={view} onChange={setView} controls={sectionId}
            options={[{ value: 'progress', label: 'Progress' }, { value: 'results', label: 'Results' }, { value: 'mastery', label: 'Mastery Map' }, { value: 'recommendations', label: 'Recommendation history' }]} /></Box>
        <Box role="region" id={sectionId} aria-label={`${view === 'mastery' ? 'Mastery Map' : view} section`} sx={{ minWidth: 0 }}>
            {view === 'progress' && <Box sx={{ display: 'grid', gap: 3 }}>
                <StatGroup label="Learner progress"><StatTile value={learner.totalLessons} label="Lessons" tone="sky" /><StatTile value={learner.completedLessons} label="Completed" tone="mint" /><StatTile value={learner.totalLessons - learner.completedLessons} label="Remaining" tone="dashed" /></StatGroup>
                <Tile><Typography variant="h4" component="h2" sx={{ mb: 1.5 }}>Course progress</Typography>
                    <ProgressLine completed={learner.completedLessons} total={learner.totalLessons} percent={learner.progressPercentage} label={`${name} course progress`} /></Tile>
            </Box>}
            {view === 'results' && <Box sx={{ display: 'grid', gap: 2.5 }}>
                {insights.attemptsLoading ? <LoadingView message="Loading quiz results…" /> : insights.attemptsError ? <ErrorView title="Couldn't load quiz results" message={insights.attemptsError} onRetry={insights.retryAttempts} /> : <>
                    <DataTable label="Quiz results" rows={insights.attempts} getRowId={a => a.attemptId}
                        empty={<EmptyView icon="quiz" title="No quiz results on this page" message="Submitted quizzes appear here. If the list changed, return to the first page." />}
                        columns={[
                            { key: 'title', header: 'Quiz', primary: true, render: a => <Typography sx={{ fontWeight: 600 }}>{a.quizTitle}</Typography> },
                            { key: 'kind', header: 'Kind', render: a => quizKindLabels[a.quizKind] },
                            { key: 'attempt', header: 'Attempt', align: 'right', render: a => a.attemptNumber },
                            { key: 'submitted', header: 'Submitted', render: a => time(a.submittedAt) },
                            { key: 'score', header: 'Score', align: 'right', render: a => <span className="cm-tabular">{a.scorePercentage}%</span> },
                        ]} actions={a => <Button id={triggerId(a.attemptId)} variant="text" size="small" aria-label={`View result for ${a.quizTitle}, attempt ${a.attemptNumber}`} onClick={() => {
                            resultTrigger.current = triggerId(a.attemptId); insights.openAttemptResult(a.quizId, a.attemptId);
                        }}>View result</Button>} />
                    {(insights.attempts.length > 0 || insights.attemptPage === 0) && <PaginationBar page={insights.attemptPage} totalPages={insights.attemptTotalPages} totalItems={insights.attemptTotalElements}
                        pageSize={20} itemsOnPage={insights.attempts.length} onChange={insights.loadAttemptsPage} noun="attempts" nounOne="attempt" />}
                    {!insights.attempts.length && insights.attemptPage > 0 && <Button onClick={() => insights.loadAttemptsPage(0)}>First page</Button>}
                </>}
            </Box>}
            {view === 'mastery' && <Box sx={{ display: 'grid', gap: 3 }}>
                {!masteryMap.adaptiveEnabled && <Alert severity="info">Adaptive mode is off. Recorded mastery and quiz evidence are still shown.</Alert>}
                {!skills.length ? <EmptyView icon="map" title="This course doesn't have a skill map yet" message="Skills added in the Skill Graph editor will appear here." /> : <>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '52px minmax(0, 1fr)' }, gap: 2 }}>
                        <ViewRail label="Mastery Map views" value={mapView} onChange={setMapView} options={[{ value: 'graph', label: 'Graph', icon: 'map' }, { value: 'list', label: 'List', icon: 'list' }]}
                            tools={mapView === 'graph' ? [{ label: 'Zoom in', icon: 'zoom-in', onClick: () => graph.current?.zoomIn() }, { label: 'Zoom out', icon: 'zoom-out', onClick: () => graph.current?.zoomOut() }, { label: 'Fit map', icon: 'fit', onClick: () => graph.current?.fit() }] : []} />
                        {mapView === 'graph' ? <MasteryGraph ref={graph} skills={skills.map(s => ({ id: s.id.toLowerCase(), name: s.name, state: s.state, prerequisiteIds: s.prerequisiteSkillIds.map(id => id.toLowerCase()) }))}
                            selectedId={selectedSkill} onSelect={selectSkill} label={`Mastery map for ${name}`} /> : <DataTable label={`Mastery skills for ${name}`} rows={skills} getRowId={s => s.id}
                            columns={[
                                { key: 'name', header: 'Skill', primary: true, render: s => <Typography sx={{ fontWeight: 600 }}>{s.name}</Typography> },
                                { key: 'state', header: 'State', render: s => <MasteryTag state={s.state} /> },
                                { key: 'prerequisites', header: 'Prerequisites', render: s => s.prerequisiteSkillIds.map(id => byId.get(id.toLowerCase())!.name).join(', ') || 'None' },
                                { key: 'lessons', header: 'Related lessons', render: s => s.relatedLessonIds.map(title).join(', ') || 'None' },
                                { key: 'score', header: 'Latest score', render: s => s.latestScore === null ? 'No quiz evidence' : `${s.latestScore}%` },
                                { key: 'time', header: 'Latest assessment', render: s => s.latestAssessedAt === null ? 'Not assessed yet' : time(s.latestAssessedAt) },
                            ]} />}
                    </Box>
                    {mapView === 'graph' && chosenSkill && <Box role="region" aria-label="Selected skill" sx={{ display: 'grid', gap: 1, overflowWrap: 'anywhere' }}>
                        <Typography variant="h3" component="h2">{chosenSkill.name}</Typography><MasteryTag state={chosenSkill.state} />
                        {chosenSkill.description && <Typography sx={{ whiteSpace: 'pre-wrap' }}>{chosenSkill.description}</Typography>}
                        <Typography>Prerequisites: {chosenSkill.prerequisiteSkillIds.map(id => byId.get(id.toLowerCase())!.name).join(', ') || 'None'}</Typography>
                        <Typography>Related lessons: {chosenSkill.relatedLessonIds.map(title).join(', ') || 'None'}</Typography>
                        <Typography>{chosenSkill.latestScore === null ? 'No quiz evidence' : `Latest score: ${chosenSkill.latestScore}%`}{chosenSkill.latestAssessedAt ? ` · ${time(chosenSkill.latestAssessedAt)}` : ''}</Typography>
                    </Box>}
                </>}
                <MasteryLegend /><Typography sx={{ color: 'text.secondary' }}>Arrow: from a prerequisite to the skill that builds on it.</Typography>
                <Typography sx={{ color: 'text.secondary' }}>{masteryStatement}</Typography>
            </Box>}
            {view === 'recommendations' && <Box sx={{ display: 'grid', gap: 2.5 }}>
                {insights.recLoading ? <LoadingView message="Loading recommendation history…" /> : insights.recError ? <ErrorView title="Couldn't load recommendation history" message={insights.recError} onRetry={insights.retryRecommendations} /> : <>
                    <RecommendationLogTable rows={log} />
                    {(log.length > 0 || insights.recPage === 0) && <PaginationBar page={insights.recPage} totalPages={insights.recTotalPages} totalItems={insights.recTotalElements}
                        pageSize={20} itemsOnPage={log.length} onChange={insights.loadRecommendationsPage} noun="recommendations" nounOne="recommendation" />}
                    {!log.length && insights.recPage > 0 && <Button onClick={() => insights.loadRecommendationsPage(0)}>First page</Button>}
                </>}
            </Box>}
        </Box>
        {missingLesson && (view === 'mastery' || view === 'recommendations') && <Alert severity="warning" sx={{ mt: 2 }} action={<Button onClick={course.reload}>Refresh course titles</Button>}>Some lesson titles are unavailable. The course may have changed.</Alert>}
        <Drawer anchor="right" open={insights.selectedAttempt !== null} onClose={insights.closeAttemptResult}
            disableRestoreFocus onTransitionExited={() => {
                // Responsive Results rows can remount while the sheet is open. Restore
                // the current equivalent control rather than MUI's detached DOM node.
                if (!sheetOpen.current && resultTrigger.current) document.getElementById(resultTrigger.current)?.focus();
            }}
            slotProps={{ paper: { role: 'dialog', 'aria-modal': true, 'aria-labelledby': sheetTitle,
                sx: { width: { xs: '100%', sm: 480 }, maxWidth: '100vw', p: 3, bgcolor: roles.bg.raised, color: roles.text.primary, overflowWrap: 'anywhere' } } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 3 }}>
                <Typography id={sheetTitle} variant="h3" component="h2">Attempt result</Typography>
                <IconButton ref={closeResult} autoFocus aria-label="Close result" onClick={insights.closeAttemptResult}><PresentationIcon name="close" /></IconButton>
            </Box>
            <Typography sx={{ mb: 2, fontWeight: 600 }}>{insights.selectedAttempt?.quizTitle}</Typography>
            {insights.resultLoading ? <LoadingView message="Loading attempt result…" /> : insights.resultError ? <ErrorView title="Couldn't load attempt result" message={insights.resultError} onRetry={() => {
                // Retry removes its own button. Keep keyboard focus on a persistent
                // dialog control so Escape and traversal continue to reach the sheet.
                closeResult.current?.focus(); insights.retryResult();
            }} /> : insights.selectedAttemptResult && <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2.5 }}>
                <Typography>Attempt {insights.selectedAttemptResult.attemptNumber} · Submitted {time(insights.selectedAttemptResult.submittedAt)}</Typography>
                <StatusPill size="tag" tone="sky">Score: {insights.selectedAttemptResult.scorePercentage}%</StatusPill>
                <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}>
                    {insights.selectedAttemptResult.answers.map(answer => <Box component="li" key={answer.questionId}
                        sx={{ minWidth: 0, p: 2, borderRadius: `${radius.md}px`, bgcolor: roles.bg.surface }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1 }}>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>Question {answer.position}</Typography>
                            <StatusPill size="tag" tone={answer.correct ? 'mint' : 'rose'} icon={answer.correct ? 'check-circle' : 'alert-circle'}>{answer.correct ? 'Correct' : 'Incorrect'}</StatusPill>
                        </Box>
                        <FencedText source={answer.prompt}>{lead =>
                            <Typography sx={{ fontWeight: 600, whiteSpace: 'pre-wrap', mb: 1 }}>{lead}</Typography>
                        }</FencedText>
                        <Typography sx={{ whiteSpace: 'pre-wrap' }}>Learner selected: <strong>{answer.options.filter((_, i) => answer.selectedOptions[i]).join(', ') || 'Not answered'}</strong></Typography>
                    </Box>)}
                </Box>
            </Box>}
        </Drawer>
    </Page>;
}
