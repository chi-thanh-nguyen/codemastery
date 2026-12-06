import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Box, Button, ButtonBase, Typography, useMediaQuery, useTheme } from '@mui/material';
import { MasteryGraph } from '../../../shared/components/MasteryGraph';
import type { GraphSkill } from '../../../shared/components/MasteryGraph';
import { masteryMeta, MasteryLegend, MasteryTag } from '../../../shared/components/StatusPill';
import { radius, roles } from '../../../app/theme/theme';

/**
 * Fixed explanatory illustration for the public landing page (DESIGN.md › S25
 * "Mastery Map"). It is static content, not learner data: no request, no storage,
 * and its accessible names identify it as an illustration. Loaded lazily so the
 * graph library stays out of the main bundle.
 */
const illustration: GraphSkill[] = [
    { id: 'variables', name: 'Variables', state: 'mastered', prerequisiteIds: [] },
    { id: 'expressions', name: 'Expressions', state: 'mastered', prerequisiteIds: ['variables'] },
    { id: 'output', name: 'Output', state: 'mastered', prerequisiteIds: ['variables'] },
    { id: 'loops', name: 'Loops', state: 'weak', prerequisiteIds: ['expressions'] },
    { id: 'functions', name: 'Functions', state: 'unknown', prerequisiteIds: ['output'] },
];

export default function ExampleMasteryMap() {
    const [selected, setSelected] = useState<string | null>('loops');
    const [listView, setListView] = useState(false);
    const current = illustration.find(skill => skill.id === selected);
    const prerequisites = current?.prerequisiteIds.map(id => illustration.find(skill => skill.id === id)!.name) ?? [];
    const narrow = useMediaQuery(useTheme().breakpoints.down('md'));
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
    return <Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 1.5, px: .5 }}>
            <Typography ref={heading} tabIndex={-1} component="h2" variant="h4">Mastery Map</Typography>
            {!narrow && <Button ref={toggleRef} size="small" onClick={() => setListView(value => !value)}>{listView ? 'Show map' : 'Show list'}</Button>}
        </Box>
        <Box key={showList ? 'list' : 'map'} ref={viewRef} onKeyDown={event => {
            if (event.key === 'Escape' && selected) { event.stopPropagation(); setSelected(null); }
        }}>
        {showList
            // The list equivalent (DESIGN.md › S14) reads better than a clipped graph on a phone.
            ? <Box component="ul" aria-label="Example skills (illustration, not learner data)" sx={{ listStyle: 'none', m: 0, p: 0, bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px` }}>
                {illustration.map((skill) => <Box component="li" key={skill.id} sx={{ borderBottom: `1px solid ${roles.line.hairline}`, '&:last-child': { borderBottom: 0 } }}>
                    <ButtonBase onClick={() => setSelected(skill.id)} aria-pressed={selected === skill.id} sx={{ width: '100%', textAlign: 'left', justifyContent: 'space-between', gap: 1.5, px: 2, py: 1.5, borderRadius: `${radius.sm}px`, '&:hover': { bgcolor: roles.bg.rowHover }, '&[aria-pressed="true"]': { bgcolor: roles.bg.selected } }}>
                    <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 600 }}>{skill.name}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{skill.prerequisiteIds.length ? `Builds on ${illustration.filter((other) => skill.prerequisiteIds.includes(other.id)).map((other) => other.name).join(', ')}` : 'No prerequisite'}</Typography>
                    </Box>
                    <MasteryTag state={skill.state} />
                    </ButtonBase>
                </Box>)}
            </Box>
            : <MasteryGraph label="Example skill map (illustration, not learner data)" skills={illustration} selectedId={selected} onSelect={setSelected} compact fitOnResize zoom={0.85} height={264} />}
        </Box>
        <Box sx={{ mt: 1.5 }}><MasteryLegend dense /></Box>
        <Box role="status" aria-atomic="true" sx={{ mt: 2, pt: 2, borderTop: `1px solid ${roles.line.hairline}`, minHeight: 76 }}>
            {current ? <>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                    <Typography component="h3" variant="h4">{current.name}</Typography><MasteryTag state={current.state} />
                </Box>
                <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>{masteryMeta[current.state].meaning} {prerequisites.length ? `Builds on ${prerequisites.join(', ')}.` : 'No prerequisites in this example.'}</Typography>
            </> : <Typography variant="body2" sx={{ color: 'text.secondary' }}>Select a skill to explore its state. Arrows lead from prerequisites to the skills that build on them.</Typography>}
        </Box>
        <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>Mastery reflects submitted quiz evidence, not lesson completion.</Typography>
    </Box>;
}
