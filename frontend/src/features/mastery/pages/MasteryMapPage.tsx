import { useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, ButtonBase, Typography, useMediaQuery, useTheme } from '@mui/material';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Page } from '../../../layouts/DashboardLayout';
import { PageHeader } from '../../../shared/components/PageHeader';
import { useEntryState } from '../../../shared/hooks/useNavigationHistory';
import type { Crumb } from '../../../shared/components/PageHeader';
import { SegmentedControl, ViewRail } from '../../../shared/components/ViewRail';
import { DataTable } from '../../../shared/components/DataTable';
import { EmptyView, ErrorView, LoadingView, SystemStateView } from '../../../shared/components/StatusViews';
import { MasteryLegend, masteryMeta, masteryOrder, StatusPill } from '../../../shared/components/StatusPill';
import { GuidanceEntry } from '../../../shared/components/GuidanceStack';
import { MasteryGraph } from '../../../shared/components/MasteryGraph';
import type { MasteryGraphHandle } from '../../../shared/components/MasteryGraph';
import { masteryGraphLayout, orderedSkillIds } from '../../../shared/utils/masteryGraphLayout';
import { MasteryStateChip } from '../components/MasteryStateChip';
import { SkillDetailPanel } from '../components/SkillDetailPanel';
import { PlacementPrompt } from '../components/PlacementPrompt';
import { recommendationEntry } from '../components/NextRecommendedCard';
import { useMasteryMap } from '../hooks/useMasteryMap';
import type { MasteryMapReaders, RecommendationView, SkillView } from '../types/masteryTypes';
import { isDestinationLive } from '../../../routes/routePaths';
import { pathLine, radius, roles } from '../../../app/theme/theme';

export type MasteryView = 'graph' | 'list';
export interface MasteryMapPageProps {
    courseTitle: string;
    skills: SkillView[];
    view: MasteryView;
    onViewChange: (view: MasteryView) => void;
    selectedId: string | null;
    onSelect: (id: string | null) => void;
    /** The visible current recommendation; its target Lesson is the only tagged Lesson (D12-4). */
    recommendation?: RecommendationView;
    updatedIds?: string[];
    onOpenLesson?: (lessonId: string) => void;
    lessonHref?: (lessonId: string) => string;
    sectionNav?: ReactNode;
    back?: Crumb;
    notice?: ReactNode;
    embedded?: boolean;
    title?: string;
}

const sameId = (a: string | undefined, b: string) => a !== undefined && a.toLowerCase() === b.toLowerCase();

/** S14 Mastery Map: four states, prerequisite edges, list equivalent, legend and skill detail (US-07 / DESIGN.md r12). */
export function MasteryMapPage({ courseTitle, skills, view, onViewChange, selectedId, onSelect, recommendation, updatedIds, onOpenLesson, lessonHref, sectionNav, back, notice, embedded, title }: MasteryMapPageProps) {
    const graph = useRef<MasteryGraphHandle>(null);
    const byId = useMemo(() => new Map(skills.map((skill) => [skill.id, skill])), [skills]);
    const ordered = useMemo(() => orderedSkillIds(masteryGraphLayout(skills)).map((id) => byId.get(id)!), [skills, byId]);
    const selected = selectedId ? byId.get(selectedId) ?? null : null;
    const updated = new Set(updatedIds);
    const targetLessonId = recommendation?.targetLessonId;
    const counts = masteryOrder.map((state) => ({ state, count: skills.filter((skill) => skill.state === state).length }));
    const legend = <Box sx={{ mt: 2.5, display: 'grid', gap: 1 }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center', justifyContent: 'space-between' }}>
            <MasteryLegend dense={embedded} />
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box component="svg" aria-hidden viewBox="0 0 40 10" sx={{ width: 40, height: 10 }}><path d="M2 5h30" stroke={roles.line.strong} strokeWidth="2" strokeDasharray={pathLine.dasharray} /><path d="m30 1 6 4-6 4Z" fill={roles.line.strong} /></Box>
                Arrow: from a prerequisite to the skill that builds on it
            </Typography>
        </Box>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            Mastery states reflect the latest submitted quiz evidence for each skill.
        </Typography>
    </Box>;
    const body = skills.length === 0
        ? <Box><EmptyView icon="map" title="This course doesn't have a skill map yet" message="The instructor hasn't published skills for this course. Lessons are still available in course order." />{legend}</Box>
        : <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '52px minmax(0, 1fr)' }, alignItems: 'start' }}>
            <ViewRail label="Map view" value={view} onChange={onViewChange}
                options={[{ value: 'graph', label: 'Graph view', icon: 'graph' }, { value: 'list', label: 'List view', icon: 'list' }]}
                tools={view === 'graph' ? [{ label: 'Zoom in', icon: 'zoom-in', onClick: () => graph.current?.zoomIn() }, { label: 'Zoom out', icon: 'zoom-out', onClick: () => graph.current?.zoomOut() }, { label: 'Fit map to screen', icon: 'fit', onClick: () => graph.current?.fit() }] : []} />
            {/* Escape clears the selection in both views (the graph handles its own canvas). */}
            <Box sx={{ minWidth: 0 }} onKeyDown={(event) => { if (view === 'list' && event.key === 'Escape' && selectedId) { event.stopPropagation(); onSelect(null); } }}>
                {view === 'graph'
                    ? <MasteryGraph ref={graph} label={`Skill map for ${courseTitle}`} skills={skills} selectedId={selectedId} onSelect={onSelect} updatedIds={updatedIds} />
                    : <DataTable label={`Skills in ${courseTitle}`} rows={ordered} getRowId={(skill) => skill.id} selectedId={selectedId ?? undefined}
                        columns={[
                            {
                                key: 'skill', header: 'Skill', primary: true, render: (skill) => <ButtonBase onClick={() => onSelect(skill.id === selectedId ? null : skill.id)} aria-pressed={skill.id === selectedId}
                                    sx={{ fontWeight: 600, fontSize: '0.9375rem', textAlign: 'left', borderRadius: `${radius.xs}px`, color: roles.text.primary, minWidth: 44, minHeight: 44, '&:hover': { textDecoration: 'underline' } }}>{skill.name}</ButtonBase>
                            },
                            { key: 'state', header: 'State', render: (skill) => <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}><MasteryStateChip state={skill.state} />{updated.has(skill.id) && <StatusPill size="tag" tone={skill.state === 'mastered' ? 'mint' : 'butter'}>Updated</StatusPill>}</Box> },
                            {
                                key: 'prerequisites', header: 'Prerequisites', render: (skill) => {
                                    const prerequisites = skill.prerequisiteIds.map((id) => byId.get(id)).filter((value): value is SkillView => !!value);
                                    return prerequisites.length === 0 ? <Typography variant="body2" sx={{ color: 'text.secondary' }}>None</Typography>
                                        : <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>{prerequisites.map((prerequisite) => <Box key={prerequisite.id} component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: .5 }}>
                                            <span>{prerequisite.name}</span><MasteryStateChip state={prerequisite.state} />
                                        </Box>)}</Box>;
                                }
                            },
                            {
                                key: 'lessons', header: 'Related lessons', render: (skill) => skill.relatedLessons.length === 0 ? '—' : <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                    {skill.relatedLessons.map((lesson) => <Box key={lesson.id} component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: .5 }}>
                                        <span>{lesson.title}</span>
                                        {sameId(targetLessonId, lesson.id) && <StatusPill size="tag" tone="lilac" icon="route">Recommended</StatusPill>}
                                    </Box>)}
                                </Box>
                            },
                            { key: 'score', header: 'Latest score', align: 'right', render: (skill) => <span className="cm-tabular">{skill.latestScore === undefined || skill.latestScore === null ? '—' : `${skill.latestScore}%`}</span> },
                        ]} />}
                {legend}
            </Box>
        </Box>;
    const aside = <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
        {recommendation && <Box sx={{ minWidth: 0 }}><Typography component="h2" variant="h2" sx={{ mb: 2, overflowWrap: 'anywhere' }}>Next recommended</Typography><GuidanceEntry component="div" entry={recommendationEntry(recommendation, onOpenLesson, lessonHref)} /></Box>}
        <SkillDetailPanel skill={selected} skillsById={byId} updated={!!selected && updated.has(selected.id)} recommendedLessonId={targetLessonId}
            onOpenLesson={onOpenLesson} lessonHref={lessonHref} onSelectSkill={(id) => onSelect(id)} />
        <Box component="section" aria-labelledby="mastery-summary">
            <Typography id="mastery-summary" component="h2" variant="h4" sx={{ mb: 1.5 }}>Skills by state</Typography>
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }}>
                {counts.map(({ state, count }) => <Box component="li" key={state} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <MasteryStateChip state={state} /><Typography className="cm-tabular" sx={{ fontWeight: 600 }}>{count}</Typography>
                </Box>)}
            </Box>
        </Box>
    </Box>;
    if (embedded) return <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', xl: 'minmax(0, 1fr) 340px' } }}><Box sx={{ minWidth: 0 }}>{body}</Box>{skills.length > 0 && aside}</Box>;
    return <Page aside={skills.length > 0 ? aside : undefined} asideLabel="Skill details">
        <PageHeader title={title ?? 'Mastery Map'} subtitle={`${courseTitle} · Your skills, their prerequisites and what to study next.`} back={back} />
        {sectionNav && <Box sx={{ mb: 4 }}>{sectionNav}</Box>}
        {notice}
        {body}
    </Page>;
}

type CourseSection = 'path' | 'mastery' | 'assessments';

/** Live S14 at `/courses/:courseId/mastery`: CT33 map and guidance with the route-composed course and progress reads. */
export function LiveMasteryMapPage({ courseId, readers }: { courseId: string; readers: MasteryMapReaders }) {
    const theme = useTheme(), navigate = useNavigate(), [searchParams] = useSearchParams();
    // The List view is the default below 900 px; read the width before the first render so no graph mounts needlessly.
    const narrow = useMediaQuery(theme.breakpoints.down('md'), { noSsr: true });
    const { data, loading, errorStatus, errorMessage, refresh } = useMasteryMap(courseId, readers);
    // Graph or List belongs to this history entry, so Back restores the reader's choice.
    const [view, setView] = useEntryState<MasteryView | null>('mastery.view', null);
    // `?skill=` (route-local, FE12) preselects a skill, for example from a prerequisite warning; it is ignored unless the map returns it.
    const [selection, setSelection] = useState<{ query: string; id: string | null } | null>(null);
    const coursePath = `/courses/${encodeURIComponent(courseId)}`;

    if (loading) return <Page><LoadingView message="Loading your Mastery Map…" /></Page>;
    if (errorStatus === 403) return <Page><SystemStateView icon="lock" title="Join this course to see your Mastery Map" message="You need an active or completed membership to view your skills in this course."
        actions={<Button component={Link} to={coursePath} variant="contained">View course details</Button>} /></Page>;
    if (errorStatus === 404) return <Page><SystemStateView icon="search" title="Course not available" message="This course doesn't exist or isn't published."
        actions={<Button component={Link} to="/courses" variant="contained">Back to catalogue</Button>} /></Page>;
    if (errorMessage || !data) return <Page><ErrorView headingLevel="h1" title="Couldn't load your Mastery Map" message={errorMessage ?? 'Please try again.'} onRetry={refresh} /></Page>;

    const requested = searchParams.get('skill');
    const preselected = requested ? data.skills.find((skill) => sameId(requested, skill.id))?.id ?? null : null;
    const selectedId = selection?.query === searchParams.toString() ? selection.id : preselected;
    const diagnosticPath = `${coursePath}/diagnostic`;
    const sections = ([['path', 'Path', 'path', `${coursePath}/learn`], ['mastery', 'Mastery Map', 'map', `${coursePath}/mastery`], ['assessments', 'Assessments', 'quiz', `${coursePath}/assessments`]] as const)
        .filter(([, , , href]) => isDestinationLive(href, 'Learner'));
    const notice = <>
        {!data.adaptiveEnabled && <Alert severity="info" sx={{ mb: 3 }}>Adaptive guidance is off for this course. Follow the lessons in order.</Alert>}
        {data.placementOffered && isDestinationLive(diagnosticPath, 'Learner')
            && <PlacementPrompt startHref={diagnosticPath} skipHref={`${coursePath}/learn`} onStart={() => navigate(diagnosticPath)} onSkip={() => navigate(`${coursePath}/learn`)} />}
    </>;
    return <MasteryMapPage
        courseTitle={data.courseTitle}
        skills={data.skills}
        view={view ?? (narrow ? 'list' : 'graph')}
        onViewChange={setView}
        selectedId={selectedId}
        onSelect={(id) => setSelection({ query: searchParams.toString(), id })}
        recommendation={data.recommendation ?? undefined}
        updatedIds={data.updatedIds}
        notice={notice}
        lessonHref={(lessonId) => `${coursePath}/lessons/${encodeURIComponent(lessonId)}`}
        onOpenLesson={(lessonId) => navigate(`${coursePath}/lessons/${encodeURIComponent(lessonId)}`)}
        sectionNav={<SegmentedControl<CourseSection> label="Course sections" value="mastery" onChange={(next) => { const target = sections.find(([value]) => value === next); if (target && next !== 'mastery') navigate(target[3]); }}
            options={sections.map(([value, label, icon]) => ({ value, label, icon }))} />}
        back={{ label: data.courseTitle, href: `${coursePath}/learn`, contextual: true }}
    />;
}
