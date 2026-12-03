import { Box, ButtonBase, Typography } from '@mui/material';
import { Link } from 'react-router';
import { MasteryStateChip } from './MasteryStateChip';
import { masteryMeta, StatusPill } from '../../../shared/components/StatusPill';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import type { SkillView } from '../types/masteryTypes';
import { radius, roles } from '../../../app/theme/theme';

export interface SkillDetailPanelProps {
    skill: SkillView | null;
    skillsById: Map<string, SkillView>;
    onOpenLesson?: (lessonId: string) => void;
    lessonHref?: (lessonId: string) => string;
    onSelectSkill: (skillId: string) => void;
    headingLevel?: 'h2' | 'h3';
    /** The skill's state changed since the previous read in this session (D8-14). */
    updated?: boolean;
    /** Target Lesson of the visible current recommendation: the only tagged Lesson (D12-4). */
    recommendedLessonId?: string;
}

const progressTone = { 'Not started': 'dashed', Completed: 'mint', Mastered: 'mint' } as const;
const progressText = { 'Not started': 'Not started', Completed: 'Completed', Mastered: 'Mastered · Counted as complete' } as const;

/** Selected skill: state and meaning, latest score, prerequisites, related lessons (US-07 / DESIGN.md › S14). */
export function SkillDetailPanel({ skill, skillsById, onOpenLesson, lessonHref, onSelectSkill, headingLevel = 'h2', updated = false, recommendedLessonId }: SkillDetailPanelProps) {
    if (!skill) return <Box sx={{ border: `1.5px dashed ${roles.line.strong}`, borderRadius: `${radius.lg}px`, p: 3 }}>
        <Typography component={headingLevel} variant="h4">Selected skill</Typography>
        <Typography sx={{ mt: .5, color: 'text.secondary' }}>Select a skill to see related lessons and your latest score.</Typography>
    </Box>;
    const prerequisites = skill.prerequisiteIds.map((id) => skillsById.get(id)).filter((value): value is SkillView => !!value);
    const dependents = [...skillsById.values()].filter((candidate) => candidate.prerequisiteIds.includes(skill.id));
    return <Box component="section" aria-labelledby={`skill-${skill.id}-title`} sx={{ bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px`, p: 3 }}>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>Selected skill</Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mt: .5 }}>
            <Typography component={headingLevel} variant="h3" id={`skill-${skill.id}-title`} sx={{ overflowWrap: 'anywhere' }}>{skill.name}</Typography>
            <MasteryStateChip state={skill.state} />
            {updated && <StatusPill size="tag" tone={skill.state === 'mastered' ? 'mint' : 'butter'}>Updated</StatusPill>}
        </Box>
        <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>{masteryMeta[skill.state].meaning}</Typography>
        {skill.description && <Typography sx={{ mt: 1.5 }}>{skill.description}</Typography>}
        <Box component="dl" sx={{ m: 0, mt: 2.5, display: 'grid', rowGap: 2.5, '& dt': { fontSize: '0.8125rem', fontWeight: 600, color: 'text.secondary', mb: .75 }, '& dd': { m: 0 } }}>
            <Box><dt>Latest score</dt><dd className="cm-tabular">
                {skill.latestScore === undefined || skill.latestScore === null
                    ? 'No quiz result yet'
                    : `${skill.latestScore}%${skill.latestAssessedAtLabel ? ` · ${skill.latestAssessedAtLabel}` : ''}`}
            </dd></Box>
            <Box><dt>Prerequisites</dt><dd>{prerequisites.length === 0 ? 'None — this skill starts a path.' : <SkillLinks skills={prerequisites} onSelect={onSelectSkill} />}</dd></Box>
            {dependents.length > 0 && <Box><dt>Builds toward</dt><dd><SkillLinks skills={dependents} onSelect={onSelectSkill} /></dd></Box>}
            <Box><dt>Related lessons</dt><dd>
                {skill.relatedLessons.length === 0 ? 'No published lessons are mapped to this skill yet.'
                    : <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }}>
                        {skill.relatedLessons.map((lesson) => <Box component="li" key={lesson.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', justifyContent: 'space-between' }}>
                            {lessonHref ? <ButtonBase component={Link} to={lessonHref(lesson.id)} sx={{ fontWeight: 600, color: roles.accent.link, textAlign: 'left', minWidth: 44, minHeight: 44, borderRadius: `${radius.xs}px`, '&:hover': { textDecoration: 'underline' } }}>{lesson.title}</ButtonBase>
                                : onOpenLesson ? <ButtonBase onClick={() => onOpenLesson(lesson.id)} sx={{ fontWeight: 600, color: roles.accent.link, textAlign: 'left', minWidth: 44, minHeight: 44, borderRadius: `${radius.xs}px`, '&:hover': { textDecoration: 'underline' } }}>{lesson.title}</ButtonBase>
                                : <Typography sx={{ fontWeight: 600 }}>{lesson.title}</Typography>}
                            <Box sx={{ display: 'flex', gap: .75, flexWrap: 'wrap' }}>
                                {recommendedLessonId?.toLowerCase() === lesson.id.toLowerCase() && <StatusPill size="tag" tone="lilac" icon="route">Recommended</StatusPill>}
                                <StatusPill size="tag" tone={progressTone[lesson.progress]} icon={lesson.progress === 'Not started' ? 'dashed-circle' : lesson.progress === 'Mastered' ? 'skip' : 'check-circle'}>{progressText[lesson.progress]}</StatusPill>
                            </Box>
                        </Box>)}
                    </Box>}
            </dd></Box>
        </Box>
    </Box>;
}

function SkillLinks({ skills, onSelect }: { skills: SkillView[]; onSelect: (id: string) => void }) {
    return <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {skills.map((item) => <Box component="li" key={item.id}>
            <ButtonBase onClick={() => onSelect(item.id)} aria-label={`${item.name}, ${masteryMeta[item.state].label}. Select skill`}
                sx={{ gap: .75, px: 1.25, minWidth: 44, minHeight: 44, borderRadius: `${radius.pill}px`, bgcolor: roles.bg.fill, fontWeight: 600, fontSize: '0.9375rem', '&:hover': { bgcolor: roles.line.hairline } }}>
                <PresentationIcon name={masteryMeta[item.state].icon} sx={{ fontSize: 16 }} />{item.name}
            </ButtonBase>
        </Box>)}
    </Box>;
}
