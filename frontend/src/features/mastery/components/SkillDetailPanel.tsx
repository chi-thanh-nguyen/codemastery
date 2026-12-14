import { Box, ButtonBase, Typography } from '@mui/material';
import { Link } from 'react-router';
import { MasteryStateChip } from './MasteryStateChip';
import { masteryMeta, StatusPill } from '../../../shared/components/StatusPill';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import type { SkillView } from '../types/masteryTypes';
import { focusRing, radius, roles } from '../../../app/theme/theme';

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

const lessonSx = { display: 'grid', justifyContent: 'stretch', justifyItems: 'start', alignContent: 'center', gap: .75, width: '100%', minWidth: 0,
    minHeight: 44, textAlign: 'left', color: roles.accent.link, borderRadius: `${radius.xs}px`,
    '&:hover [data-lesson-title]': { textDecoration: 'underline' } } as const;
export const lessonTagSx = { height: 'auto', minHeight: 28, py: .5, whiteSpace: 'normal',
    '& > span': { minWidth: 0, overflow: 'visible', textOverflow: 'clip', overflowWrap: 'anywhere' } } as const;

/** S14 selected evidence and lesson groups; secondary relationship navigation shares one disclosure. */
export function SkillDetailPanel({ skill, skillsById, onOpenLesson, lessonHref, onSelectSkill, headingLevel = 'h2', updated = false, recommendedLessonId }: SkillDetailPanelProps) {
    if (!skill) return <Box sx={{ border: `1.5px dashed ${roles.line.strong}`, borderRadius: `${radius.lg}px`, p: 3 }}>
        <Typography component={headingLevel} variant="h4">Selected skill</Typography>
        <Typography sx={{ mt: .5, color: 'text.secondary' }}>Select a skill to see related lessons and your latest score.</Typography>
    </Box>;
    const prerequisites = skill.prerequisiteIds.map((id) => skillsById.get(id)).filter((value): value is SkillView => !!value);
    const dependents = [...skillsById.values()].filter((candidate) => candidate.prerequisiteIds.includes(skill.id));
    return <Box component="section" aria-labelledby={`skill-${skill.id}-title`} sx={{ minWidth: 0, bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px`, p: 2.5, display: 'grid', gap: 2 }}>
        <Box sx={{ minWidth: 0 }}>
            <Typography component={headingLevel} variant="h4" id={`skill-${skill.id}-title`} sx={{ overflowWrap: 'anywhere' }}>{skill.name}</Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: .75, flexWrap: 'wrap', mt: 1 }}>
                <MasteryStateChip state={skill.state} />
                {updated && <StatusPill size="tag" tone={skill.state === 'mastered' ? 'mint' : 'butter'}>Updated</StatusPill>}
            </Box>
            <Typography variant="body2" sx={{ mt: .75, color: 'text.secondary' }}>{masteryMeta[skill.state].meaning}</Typography>
            {skill.description && <Typography variant="body2" sx={{ mt: 1.5, overflowWrap: 'anywhere' }}>{skill.description}</Typography>}
        </Box>
        <Box component="dl" sx={{ m: 0, minWidth: 0, display: 'grid', gap: 2,
            '& dd': { m: 0, minWidth: 0, fontSize: '0.9375rem' } }}>
            <Box sx={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 1, rowGap: .5 }}><Typography component="dt" variant="subtitle2" sx={{ color: roles.text.primary }}>Latest score</Typography><dd className="cm-tabular">
                {skill.latestScore === undefined || skill.latestScore === null
                    ? 'No quiz result yet'
                    : `${skill.latestScore}%${skill.latestAssessedAtLabel ? ` · ${skill.latestAssessedAtLabel}` : ''}`}
            </dd></Box>
            <Box sx={{ minWidth: 0, display: 'grid', gap: 1 }}><Typography component="dt" variant="subtitle2" sx={{ color: roles.text.primary }}>Related lessons</Typography><dd>
                {skill.relatedLessons.length === 0 ? 'No published lessons are mapped to this skill yet.'
                    : <Box component="ul" aria-label="Related lessons" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2, minWidth: 0 }}>
                        {skill.relatedLessons.map((lesson) => {
                            const content = <>
                                <Typography component="span" variant="body2" data-lesson-title sx={{ display: 'block', minWidth: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>{lesson.title}</Typography>
                                <Box component="span" data-lesson-status sx={{ display: 'flex', gap: .75, flexWrap: 'wrap', minWidth: 0, maxWidth: '100%' }}>
                                    {recommendedLessonId?.toLowerCase() === lesson.id.toLowerCase() && <StatusPill size="tag" tone="lilac" icon="route" sx={lessonTagSx}>Recommended</StatusPill>}
                                    <StatusPill size="tag" tone={progressTone[lesson.progress]} sx={lessonTagSx} icon={lesson.progress === 'Not started' ? 'dashed-circle' : lesson.progress === 'Mastered' ? 'skip' : 'check-circle'}>{progressText[lesson.progress]}</StatusPill>
                                </Box>
                            </>;
                            return <Box component="li" key={lesson.id} sx={{ minWidth: 0 }}>
                                {lessonHref ? <ButtonBase component={Link} to={lessonHref(lesson.id)} sx={lessonSx}>{content}</ButtonBase>
                                    : onOpenLesson ? <ButtonBase onClick={() => onOpenLesson(lesson.id)} sx={lessonSx}>{content}</ButtonBase>
                                    : <Box sx={{ ...lessonSx, color: roles.text.primary, '&:hover [data-lesson-title]': { textDecoration: 'none' } }}>{content}</Box>}
                            </Box>;
                        })}
                    </Box>}
            </dd></Box>
        </Box>
        <Box component="details" sx={{ minWidth: 0, borderTop: `1px solid ${roles.line.hairline}`, pt: .5,
            '& summary': { minHeight: 44, boxSizing: 'border-box', py: 1, cursor: 'pointer', fontSize: '0.9375rem', fontWeight: 600,
                '&:focus-visible': { ...focusRing, borderRadius: `${radius.xs}px` } } }}>
            {/* React Flow listens for Space on the document; this summary owns its native activation. */}
            <summary onKeyDown={event => { if (event.key === ' ') event.stopPropagation(); }}>Skill connections</summary>
            <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1.5, '& dt': { fontSize: '0.8125rem', fontWeight: 600, color: 'text.secondary', mb: .5 }, '& dd': { m: 0 } }}>
                <Box><dt>Prerequisites</dt><dd>{prerequisites.length === 0 ? 'None — this skill starts a path.' : <SkillLinks skills={prerequisites} onSelect={onSelectSkill} />}</dd></Box>
                <Box><dt>Builds toward</dt><dd>{dependents.length === 0 ? 'None' : <SkillLinks skills={dependents} onSelect={onSelectSkill} />}</dd></Box>
            </Box>
        </Box>
    </Box>;
}

function SkillLinks({ skills, onSelect }: { skills: SkillView[]; onSelect: (id: string) => void }) {
    return <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {skills.map((item) => <Box component="li" key={item.id}>
            <ButtonBase onClick={() => onSelect(item.id)} aria-label={`${item.name}, ${masteryMeta[item.state].label}. Select skill`}
                sx={{ gap: .75, px: 1.25, py: .5, maxWidth: '100%', minWidth: 44, minHeight: 44, textAlign: 'left', overflowWrap: 'anywhere', borderRadius: `${radius.pill}px`, bgcolor: roles.bg.fill, fontWeight: 600, fontSize: '0.9375rem', '&:hover': { bgcolor: roles.line.hairline } }}>
                <PresentationIcon name={masteryMeta[item.state].icon} sx={{ fontSize: 16, flexShrink: 0 }} /><span>{item.name}</span>
            </ButtonBase>
        </Box>)}
    </Box>;
}
