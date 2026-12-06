import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode, Ref } from 'react';
import { Box, Button, ButtonBase, Typography, useTheme } from '@mui/material';
import { PresentationIcon } from './PresentationIcon';
import { cardHoverSx } from './Tile';
import type { PresentationIconName } from './PresentationIcon';
import { motion, radius, tones, roles, shadow } from '../../app/theme/theme';
import type { Tone } from '../../app/theme/theme';

export interface GuidanceAction { label: string; onClick?: () => void; href?: string }
export interface GuidanceEntryData {
    id: string;
    /** Explicit functional group. Only adjacent entries with this key AND the same tone share a card. */
    group?: string;
    /** Semantic family: lilac = recommendation, butter = deadline/warning, mint = result, sky = reply/info. */
    tone: Tone;
    icon: PresentationIconName;
    type: string;
    meta?: string;
    body: ReactNode;
    action?: GuidanceAction;
}

export interface GuidanceStackProps {
    title?: string;
    entries: GuidanceEntryData[];
    emptyText?: string;
    headingLevel?: 'h2' | 'h3';
    titleId?: string;
}

/** Stacked, colour-coded guidance entries for the contextual aside (DESIGN.md › Guidance Stack). */
export function GuidanceStack({ title, entries, emptyText = 'Nothing else needs your attention.', headingLevel = 'h2', titleId }: GuidanceStackProps) {
    const groups: GuidanceEntryData[][] = [];
    for (const entry of entries) {
        const prior = groups.at(-1);
        if (entry.group && prior?.[0].group === entry.group && prior[0].tone === entry.tone) prior.push(entry);
        else groups.push([entry]);
    }
    const occurrences = new Map<string, number>();
    return <Box>
        {title && <Typography component={headingLevel} variant="h2" id={titleId} sx={{ mb: 3 }}>{title}</Typography>}
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}>
            {groups.map(group => {
                const family = group[0].group ? `${group[0].group}|${group[0].tone}` : `entry|${group[0].id}`;
                const occurrence = occurrences.get(family) ?? 0; occurrences.set(family, occurrence + 1);
                return <GuidanceGroup key={`${family}|${occurrence}`} entries={group} />;
            })}
            {entries.length === 0 && <Box component="li" sx={{ border: `1.5px dashed ${roles.line.strong}`, borderRadius: `${radius.lg}px`, px: 2.5, py: 2.5, textAlign: 'center', color: 'text.secondary' }}>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>{emptyText}</Typography>
            </Box>}
        </Box>
    </Box>;
}

/** Local card navigation never reads a resource or changes its server page. No timed rotation. */
function GuidanceGroup({ entries }: { entries: GuidanceEntryData[] }) {
    const [selected, setSelected] = useState(entries[0].id);
    const index = Math.max(0, entries.findIndex(entry => entry.id === selected));
    const panelId = useId(), panel = useRef<HTMLDivElement>(null);
    const focusedControl = useRef<HTMLElement | null>(null);
    const navigation = useRef<HTMLElement>(null), removingControl = useRef<HTMLElement | null>(null);
    const navigationRef = useCallback((node: HTMLElement | null) => {
        if (!node && navigation.current?.contains(focusedControl.current)) removingControl.current = focusedControl.current;
        navigation.current = node;
    }, []);
    useLayoutEffect(() => {
        const relinquish = (event: Event) => {
            if (event.target !== focusedControl.current) focusedControl.current = null;
        };
        const blur = () => { focusedControl.current = null; };
        const relinquishBlur = (event: FocusEvent) => {
            if (event.target === focusedControl.current && focusedControl.current?.isConnected
                && removingControl.current !== focusedControl.current) focusedControl.current = null;
        };
        document.addEventListener('focusin', relinquish);
        document.addEventListener('pointerdown', relinquish, true);
        document.addEventListener('focusout', relinquishBlur, true);
        window.addEventListener('blur', blur);
        return () => {
            document.removeEventListener('focusin', relinquish);
            document.removeEventListener('pointerdown', relinquish, true);
            document.removeEventListener('focusout', relinquishBlur, true);
            window.removeEventListener('blur', blur);
        };
    }, []);
    useLayoutEffect(() => {
        if (!entries.some(entry => entry.id === selected)) setSelected(entries[0].id);
        removingControl.current = null;
        if (focusedControl.current && !focusedControl.current.isConnected) {
            focusedControl.current = null;
            if (document.hasFocus() && document.activeElement === document.body) panel.current?.focus({ preventScroll: true });
        }
    });
    return <GuidanceEntry entry={entries[index]} contentId={panelId} contentRef={panel}
        navigation={entries.length > 1 && <Box ref={navigationRef} component="nav" aria-label={`${entries[0].group} entries`}
            onFocusCapture={event => { focusedControl.current = event.target as HTMLElement; }}
            sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', mt: 1,
                '& [aria-disabled="true"]': { color: 'text.disabled' } }}>
            <Button aria-label="Previous entry" aria-controls={panelId} aria-disabled={index === 0}
                onClick={() => { if (index > 0) setSelected(entries[index - 1].id); }} startIcon={<PresentationIcon name="chevron-left" />}>Previous</Button>
            <Typography role="status" variant="caption"><span className="cm-visually-hidden">{entries[index].type}. </span>{index + 1} of {entries.length}</Typography>
            <Button aria-label="Next entry" aria-controls={panelId} aria-disabled={index === entries.length - 1}
                onClick={() => { if (index + 1 < entries.length) setSelected(entries[index + 1].id); }} endIcon={<PresentationIcon name="chevron-right" />}>Next</Button>
        </Box>} />;
}

export function GuidanceEntry({ entry, component = 'li', navigation, contentId, contentRef }: {
    entry: GuidanceEntryData; component?: 'li' | 'div'; navigation?: ReactNode; contentId?: string;
    contentRef?: Ref<HTMLDivElement>;
}) {
    const motionPolicy = useTheme().motion?.reducedMotion;
    const animate = motionPolicy !== 'always';
    const tone = tones[entry.tone];
    return <Box component={component} data-card={entry.action ? 'guidance-action' : 'guidance-info'} data-guidance-tone={entry.tone} data-guidance-surface={entry.tone} data-guidance-intensity="tint" sx={{ ...cardHoverSx(!!entry.action, motionPolicy), bgcolor: tone.tint, borderRadius: `${radius.lg}px`, p: 2, minWidth: 0 }}>
        <Box id={contentId} ref={contentRef} tabIndex={contentId ? -1 : undefined} sx={{ minWidth: 0 }}>
        {/* A long meta (a course title) wraps to its own line instead of squeezing the type label. */}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1.25, rowGap: .25, px: .5, mb: 1.5, minHeight: 28 }}>
            <PresentationIcon name={entry.icon} sx={{ fontSize: 20, color: tone.strong }} />
            <Typography component="span" sx={{ fontWeight: 600, fontSize: '0.9375rem', flex: '1 0 auto', maxWidth: 'calc(100% - 30px)' }}>{entry.type}</Typography>
            {entry.meta && <Typography component="span" sx={{ fontSize: '0.8125rem', fontWeight: 500, color: roles.text.strongSecondary, ml: 'auto', maxWidth: '100%', overflowWrap: 'anywhere' }}>{entry.meta}</Typography>}
        </Box>
        <Box data-guidance-body sx={{ bgcolor: tone.soft, borderRadius: `${radius.md}px`, px: 2, py: 1.75, overflowWrap: 'anywhere', '& p': { m: 0 } }}>{entry.body}</Box>
        {entry.action && <ButtonBase data-guidance-action component="a" href={entry.action.href ?? '#'}
            onClick={(event: MouseEvent) => {
                const action = entry.action;
                if (!action?.onClick || event.defaultPrevented) return;
                // A real destination keeps native modified clicks (for example a new tab).
                if (action.href && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
                event.preventDefault(); action.onClick();
            }}
            sx={{ mt: 1.5, width: '100%', minHeight: 44, borderRadius: `${radius.pill}px`, bgcolor: roles.bg.surface, color: roles.text.primary, fontWeight: 600, fontSize: '0.9375rem',
                gap: 1, transition: animate ? `background-color ${motion.fast}ms, transform ${motion.fast}ms, box-shadow ${motion.fast}ms` : 'none',
                '& svg': { transition: animate ? `transform ${motion.fast}ms` : 'none' },
                '@media (hover: hover) and (pointer: fine)': { '&:hover': {
                    bgcolor: roles.control.secondary.hover, boxShadow: shadow.control,
                    ...(animate ? { transform: 'translateY(-1px)', '& svg': { transform: 'translateX(2px)' } } : {}),
                } },
                '&:active': { transform: 'none' },
                ...(motionPolicy === 'never' ? {} : { '@media (prefers-reduced-motion: reduce)': {
                    transition: 'none', '& svg': { transition: 'none' },
                    '&:hover': { transform: 'none', '& svg': { transform: 'none' } },
                } }),
                '&:focus-visible': { outline: `2px solid ${roles.focus.ring}`, outlineOffset: 2 } }}>
            {entry.action.label}<PresentationIcon name="arrow-right" sx={{ fontSize: 18 }} />
        </ButtonBase>}
        </Box>
        {navigation}
    </Box>;
}
