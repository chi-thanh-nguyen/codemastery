import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Typography, useMediaQuery, useTheme } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';
import { MasteryGraph } from '../../../shared/components/MasteryGraph';
import type { GraphSkill } from '../../../shared/components/MasteryGraph';
import { MasteryLegend, MasteryTag } from '../../../shared/components/StatusPill';
import { motion, radius, roles } from '../../../app/theme/theme';

/**
 * Fixed explanatory illustration for the public landing page (DESIGN.md › S25
 * "Mastery Map"). It is scripted content, not learner data: no request, no storage,
 * and its accessible names identify it as an illustration. Loaded lazily so the
 * graph library stays out of the main bundle.
 */
const illustration: GraphSkill[] = [
    { id: 'variables', name: 'Variables', state: 'mastered', prerequisiteIds: [] },
    { id: 'expressions', name: 'Expressions', state: 'mastered', prerequisiteIds: ['variables'] },
    { id: 'output', name: 'Output', state: 'mastered', prerequisiteIds: ['variables'] },
    { id: 'conditionals', name: 'Conditionals', state: 'learning', prerequisiteIds: ['expressions'] },
    { id: 'loops', name: 'Loops', state: 'weak', prerequisiteIds: ['expressions'] },
    { id: 'functions', name: 'Functions', state: 'unknown', prerequisiteIds: ['output'] },
];
// A scripted quiz journey, not a client-side mastery calculator. Each quiz updates
// only its assessed skill; replay explicitly returns to the starting snapshot.
const journey: { skillId: string; state: GraphSkill['state']; explanation: string }[] = [
    { skillId: 'loops', state: 'weak', explanation: 'Submitted quiz evidence shows a gap to review.' },
    { skillId: 'loops', state: 'learning', explanation: 'A later submitted quiz shows some understanding, not yet mastery.' },
    { skillId: 'loops', state: 'mastered', explanation: 'The latest submitted quiz demonstrates mastery.' },
    { skillId: 'conditionals', state: 'mastered', explanation: 'New submitted quiz evidence now demonstrates mastery.' },
    { skillId: 'functions', state: 'unknown', explanation: 'Not assessed yet. This skill has no submitted quiz evidence.' },
    { skillId: 'functions', state: 'learning', explanation: 'The first submitted quiz shows some understanding, not yet mastery.' },
    { skillId: 'functions', state: 'mastered', explanation: 'A later submitted quiz demonstrates mastery.' },
];
const stepDurationMs = 5_000;
function skillsAt(step: number): GraphSkill[] {
    const states = new Map(illustration.map(skill => [skill.id, skill.state]));
    for (const update of journey.slice(0, step + 1)) states.set(update.skillId, update.state);
    return illustration.map(skill => ({ ...skill, state: states.get(skill.id)! }));
}

export default function ExampleMasteryMap() {
    const [selected, setSelected] = useState<string | null>(null);
    const theme = useTheme();
    const narrow = useMediaQuery(theme.breakpoints.down('sm'));
    const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const reducedMotion = theme.motion?.reducedMotion === 'always' || theme.motion?.reducedMotion !== 'never' && prefersReducedMotion;
    const [playback, setPlayback] = useState<'auto' | 'play' | 'pause'>('auto');
    const playing = playback === 'play' || playback === 'auto' && !reducedMotion;
    const [visible, setVisible] = useState(() => typeof document !== 'undefined' && !document.hidden);
    const root = useRef<HTMLDivElement>(null);
    const [inView, setInView] = useState(false);
    const active = playing && visible && inView;
    const [tick, setTick] = useState(0);
    const example = tick % journey.length;
    const skills = useMemo(() => skillsAt(example), [example]);
    const previous = (example + journey.length - 1) % journey.length;
    const previousSkills = skillsAt(previous);
    const changed = tick === 0 ? [] : skills.filter((skill, index) => skill.state !== previousSkills[index].state);
    const remaining = useRef(stepDurationMs);
    useEffect(() => {
        if (typeof IntersectionObserver === 'undefined') { setInView(true); return; }
        const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
        if (root.current) observer.observe(root.current);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        const visibilityChanged = () => setVisible(!document.hidden);
        document.addEventListener('visibilitychange', visibilityChanged);
        return () => document.removeEventListener('visibilitychange', visibilityChanged);
    }, []);
    useEffect(() => {
        if (!active) return;
        const started = performance.now();
        let advanced = false;
        const timer = window.setTimeout(() => {
            if (document.hidden) return;
            advanced = true;
            remaining.current = stepDurationMs;
            setTick(value => value + 1);
        }, remaining.current);
        return () => {
            window.clearTimeout(timer);
            if (!advanced) remaining.current = Math.max(0, remaining.current - (performance.now() - started));
        };
    }, [active, tick]);
    const [listView, setListView] = useState(false);
    const showList = narrow || listView;
    const heading = useRef<HTMLHeadingElement>(null), view = useRef<HTMLDivElement>(null), recoverFocus = useRef(false);
    const toggle = useRef<HTMLButtonElement>(null);
    const toggleRef = useCallback((node: HTMLButtonElement | null) => {
        if (!node && toggle.current === document.activeElement) recoverFocus.current = true;
        toggle.current = node;
    }, []);
    const viewRef = useCallback((node: HTMLDivElement | null) => {
        if (!node && view.current?.contains(document.activeElement)) recoverFocus.current = true;
        view.current = node;
    }, []);
    useLayoutEffect(() => {
        if (!recoverFocus.current) return;
        recoverFocus.current = false;
        if (document.hasFocus() && document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
    }, [showList, narrow]);
    const changedGlyphs = changed.map(skill => `& .react-flow__node[data-id="${skill.id}"] button > [aria-hidden="true"], & li[data-skill="${skill.id}"] svg`).join(', ');
    const graphMotion: SxProps<Theme> = {
        [changedGlyphs || '&:not(*)']: {
            animation: reducedMotion ? 'none' : `cmMasteryExample${tick % 2 ? 'A' : 'B'} ${motion.signature}ms ${motion.easeIn}`,
            animationPlayState: active ? 'running' : 'paused',
        },
        '@keyframes cmMasteryExampleA': { from: { transform: 'scale(.9)' }, to: { transform: 'scale(1)' } },
        '@keyframes cmMasteryExampleB': { from: { transform: 'scale(.9)' }, to: { transform: 'scale(1)' } },
    };
    return <Box ref={root} data-mastery-example={example} data-example-playing={active}>
        <Box sx={{ mb: 1.5, px: .5 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography ref={heading} tabIndex={-1} component="h2" variant="h4">Mastery Map</Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: .5 }}>
                {!narrow && <Button ref={toggleRef} size="small" onClick={() => setListView(value => !value)}>{listView ? 'Show map' : 'Show list'}</Button>}
                <Button size="small" aria-label={playing ? 'Pause illustration' : 'Play illustration'} onClick={() => setPlayback(playing ? 'pause' : 'play')}>{playing ? 'Pause' : 'Play'}</Button>
            </Box>
        </Box>
        </Box>
        <Box key={showList ? 'list' : 'map'} ref={viewRef} sx={graphMotion}>
        {showList
            // The list equivalent (DESIGN.md › S14) reads better than a clipped graph on a phone.
            ? <Box component="ul" aria-label="Example skills (illustration, not learner data)" sx={{ listStyle: 'none', m: 0, p: 0, bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px` }}>
                {skills.map((skill) => <Box component="li" key={skill.id} data-skill={skill.id} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, px: 2, py: 1.5, borderBottom: `1px solid ${roles.line.hairline}`, '&:last-child': { borderBottom: 0 } }}>
                    <Box sx={{ minWidth: 0, flex: '1 1 6rem' }}>
                        <Typography sx={{ fontWeight: 600 }}>{skill.name}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{skill.prerequisiteIds.length ? `Builds on ${illustration.filter((other) => skill.prerequisiteIds.includes(other.id)).map((other) => other.name).join(', ')}` : 'No prerequisite'}</Typography>
                    </Box>
                    <Box sx={{ width: '7rem', maxWidth: '100%', flexShrink: 0, textAlign: 'right' }}><MasteryTag state={skill.state} /></Box>
                </Box>)}
            </Box>
            : <MasteryGraph label="Example skill map (illustration, not learner data)" skills={skills} selectedId={selected} onSelect={setSelected} zoom={0.6} />}
        </Box>
        <Box sx={{ mt: 1.5 }}><MasteryLegend dense /></Box>
        <Box role="group" aria-label="Illustrative quiz journey" aria-live="off" sx={{ mt: 1.5, pt: 1.5, borderTop: `1px solid ${roles.line.hairline}` }}>
            <Box sx={{ display: 'grid', overflow: 'hidden',
                '@keyframes cmMasteryCaptionIn': { from: { transform: 'translateX(100%)' }, to: { transform: 'translateX(0)' } },
                '@keyframes cmMasteryCaptionOut': { from: { transform: 'translateX(0)', visibility: 'visible' }, to: { transform: 'translateX(-100%)', visibility: 'hidden' } },
            }}>
                {journey.map((step, index) => {
                    const skill = illustration.find(item => item.id === step.skillId)!;
                    const current = index === example;
                    const departing = tick > 0 && index === previous;
                    const animation = current ? 'cmMasteryCaptionIn' : 'cmMasteryCaptionOut';
                    return <Box key={index} data-mastery-caption={index} data-current={current} aria-hidden={!current} sx={{
                        gridArea: '1 / 1', minWidth: 0, visibility: current ? 'visible' : 'hidden',
                        animation: !reducedMotion && tick > 0 && (current || departing) ? `${animation} ${motion.signature}ms ${motion.easeIn} both` : 'none',
                        animationPlayState: active ? 'running' : 'paused',
                    }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: .75 }}>
                            <Typography component="h3" variant="body2" sx={{ fontWeight: 700 }}>{skill.name}</Typography>
                            <MasteryTag state={step.state} />
                        </Box>
                        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{step.explanation} Builds on {illustration.filter(item => skill.prerequisiteIds.includes(item.id)).map(item => item.name).join(', ')}.</Typography>
                    </Box>;
                })}
            </Box>
            <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>Mastery follows submitted quiz evidence, not lesson completion.</Typography>
            <Typography variant="caption" sx={{ display: 'block', mt: .75, color: 'text.secondary' }}>{tick > 0 && example === 0 ? 'Journey replay' : 'Illustrative quiz journey'} · {example + 1} of {journey.length}</Typography>
        </Box>
    </Box>;
}
