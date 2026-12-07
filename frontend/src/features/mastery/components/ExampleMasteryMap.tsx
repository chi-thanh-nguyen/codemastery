import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Typography, useMediaQuery, useTheme } from '@mui/material';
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
// Independent examples, not a learner timeline or a simulation of mastery arithmetic.
const exampleStates: GraphSkill['state'][] = ['unknown', 'learning', 'mastered', 'weak'];
const exampleCount = exampleStates.length + 1;
const exampleIntervalMs = 4_000;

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
    const example = tick % exampleCount;
    const skills = useMemo(() => example === 0 ? illustration
        : illustration.map(skill => ({ ...skill, state: exampleStates[example - 1] })), [example]);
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
        const timer = window.setInterval(() => {
            if (!document.hidden) setTick(value => value + 1);
        }, exampleIntervalMs);
        return () => window.clearInterval(timer);
    }, [active]);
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
    return <Box ref={root} data-mastery-example={example} data-example-playing={active}>
        <Box sx={{ mb: 1.5, px: .5 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography ref={heading} tabIndex={-1} component="h2" variant="h4">Mastery Map</Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: .5 }}>
                {!narrow && <Button ref={toggleRef} size="small" onClick={() => setListView(value => !value)}>{listView ? 'Show map' : 'Show list'}</Button>}
                <Button size="small" aria-label={playing ? 'Pause illustration' : 'Play illustration'} onClick={() => setPlayback(playing ? 'pause' : 'play')}>{playing ? 'Pause' : 'Play'}</Button>
            </Box>
        </Box>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>Illustration · not learner data</Typography>
        </Box>
        <Box key={showList ? 'list' : 'map'} ref={viewRef} sx={{
            '& .react-flow__node button > [aria-hidden="true"], & li svg': {
                animation: tick === 0 || reducedMotion ? 'none' : `cmMasteryExample${tick % 2 ? 'A' : 'B'} ${motion.standard}ms ${motion.easeIn}`,
            },
            '@keyframes cmMasteryExampleA': { from: { transform: 'scale(.9)' }, to: { transform: 'scale(1)' } },
            '@keyframes cmMasteryExampleB': { from: { transform: 'scale(.9)' }, to: { transform: 'scale(1)' } },
        }}>
        {showList
            // The list equivalent (DESIGN.md › S14) reads better than a clipped graph on a phone.
            ? <Box component="ul" aria-label="Example skills (illustration, not learner data)" sx={{ listStyle: 'none', m: 0, p: 0, bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px` }}>
                {skills.map((skill) => <Box component="li" key={skill.id} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, px: 2, py: 1.5, borderBottom: `1px solid ${roles.line.hairline}`, '&:last-child': { borderBottom: 0 } }}>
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
        <Typography variant="caption" aria-live="off" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>Independent example {example + 1} of {exampleCount}</Typography>
    </Box>;
}
