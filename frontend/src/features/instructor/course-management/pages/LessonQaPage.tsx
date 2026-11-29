import { useAuth } from '../../../auth/hooks/useAuth';
import { useCourseEditorContext } from '../hooks/useCourseEditor';
import { LiveDiscussion } from '../../../interaction/components/DiscussionPanel';
import { LessonReportAction } from '../../../interaction/components/ReportContentDialog';
import { LoadingView } from '../../../../shared/components/StatusViews';
import type { ReactNode } from 'react';
import {
    Alert,
    Box,
    ButtonBase,
    FormControl,
    InputLabel,
    MenuItem,
    Select,
    Typography,
} from '@mui/material';
import { useSearchParams } from 'react-router';
import { StatusPill } from '../../../../shared/components/StatusPill';
import { radius, roles } from '../../../../app/theme/theme';

export interface QaLessonSummary {
    id: string;
    title: string;
    open: number;
    total: number;
}

export interface LessonQaPageProps {
    lessons: QaLessonSummary[];
    selectedId: string;
    onSelect: (lessonId: string) => void;
    discussion: ReactNode;
}

/** Preview S18 Lesson Q&A for Instructors (preserved for /preview compatibility). */
export function LessonQaPage({ lessons, selectedId, onSelect, discussion }: LessonQaPageProps) {
    return (
        <Box
            sx={{
                display: 'grid',
                gap: 3,
                gridTemplateColumns: { xs: 'minmax(0,1fr)', md: '280px minmax(0, 1fr)' },
                alignItems: 'start',
            }}
        >
            <Box
                component="nav"
                aria-label="Lessons with questions"
                sx={{ bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px`, p: 1 }}
            >
                <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                    {lessons.map((lesson) => (
                        <Box component="li" key={lesson.id}>
                            <ButtonBase
                                onClick={() => onSelect(lesson.id)}
                                aria-current={lesson.id === selectedId ? 'page' : undefined}
                                sx={{
                                    width: '100%',
                                    justifyContent: 'space-between',
                                    gap: 1,
                                    textAlign: 'left',
                                    px: 1.5,
                                    py: 1.25,
                                    minHeight: 48,
                                    borderRadius: `${radius.md}px`,
                                    bgcolor: lesson.id === selectedId ? roles.bg.selected : 'transparent',
                                    '&:hover': {
                                        bgcolor: lesson.id === selectedId ? roles.bg.selected : roles.bg.rowHover,
                                    },
                                }}
                            >
                                <Typography sx={{ fontWeight: lesson.id === selectedId ? 600 : 500, minWidth: 0 }}>
                                    {lesson.title}
                                </Typography>
                                {lesson.open > 0 ? (
                                    <StatusPill size="tag" tone="sky">
                                        {lesson.open} open
                                    </StatusPill>
                                ) : (
                                    <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                                        {lesson.total} total
                                    </Typography>
                                )}
                            </ButtonBase>
                        </Box>
                    ))}
                </Box>
            </Box>
            <Box sx={{ minWidth: 0 }}>{discussion}</Box>
        </Box>
    );
}

/** S18c consumes the shell's authoritative owned Course tree; no second Course read. */
export function LiveLessonQaPage() {
    const { courseId, course } = useCourseEditorContext()!;
    const auth = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    if (course.loading) return <LoadingView message="Loading lessons…" />;
    if (course.error || !course.data) return <Alert severity="warning">Lessons couldn't be loaded. Use Try again above to refresh the course.</Alert>;
    const lessons = course.data.chapters.flatMap(chapter => chapter.lessons);
    if (lessons.length === 0) return <Alert severity="info">This course has no lessons yet.</Alert>;
    // Absent query selects the first canonical Lesson. A supplied invalid/duplicate query never
    // silently selects another Lesson, nor dispatches a discussion request with an unadmitted ID.
    const values = searchParams.getAll('lessonId');
    const selected = values.length === 0 ? lessons[0] : values.length === 1
        ? lessons.find(lesson => lesson.id.toLowerCase() === values[0].toLowerCase()) : undefined;
    const select = (id: string) => {
        const params = new URLSearchParams(searchParams); params.set('lessonId', id);
        setSearchParams(params); // deliberate selection participates in Back/Forward
    };
    return <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: 3 }}>
            <FormControl sx={{ flex: '1 1 240px', minWidth: 0, maxWidth: '100%' }}>
                <InputLabel id="qa-lesson-label">Lesson</InputLabel>
                <Select labelId="qa-lesson-label" label="Lesson" value={selected?.id ?? ''} onChange={event => select(event.target.value)}>
                    {lessons.map(lesson => <MenuItem key={lesson.id} value={lesson.id} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                        {lesson.title}{lesson.publicationStatus === 'hidden' ? ' (hidden)' : ''}
                    </MenuItem>)}
                </Select>
            </FormControl>
            {selected && <LessonReportAction key={`${courseId}:${selected.id}:${auth.generation}`} courseId={courseId} lessonId={selected.id} />}
        </Box>
        {selected ? <LiveDiscussion key={`${courseId}:${selected.id}:${auth.generation}`} courseId={courseId} lessonId={selected.id} lessonTitle={selected.title} instructor />
            : <Alert severity="warning">This lesson isn't available in this course. Choose a lesson above.</Alert>}
    </Box>;
}
