import { Component, useId, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode, Ref } from 'react';
import { Box, ButtonBase, IconButton, Typography, useTheme } from '@mui/material';
import { PresentationIcon } from './PresentationIcon';
import { cardHoverSx } from './Tile';
import type { PresentationIconName } from './PresentationIcon';
import { control, motion, radius, tones, roles, shadow } from '../../app/theme/theme';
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
    /** Header event time only. A deadline's meta is explicitly prefixed with "Due". */
    dateTime?: string;
    title?: string;
    context?: string;
    body: ReactNode;
    action?: GuidanceAction;
}

export interface GuidanceStackProps {
    title?: string;
    entries: GuidanceEntryData[];
    emptyText?: ReactNode;
    headingLevel?: 'h2' | 'h3';
    /** Compact peer sections in the Lesson details aside use the existing Title step. */
    headingVariant?: 'h2' | 'h4';
    titleId?: string;
}

interface Group { key: number; entries: GuidanceEntryData[]; selected: string }

/** Match surviving entries, never the ordinal of a repeated family or its first row. */
function reconcileGroups(previous: Group[], entries: GuidanceEntryData[], nextKey: number, focused?: number) {
    const runs: GuidanceEntryData[][] = [];
    for (const entry of entries) {
        const prior = runs.at(-1);
        if (entry.group && prior?.[0].group === entry.group && prior[0].tone === entry.tone) prior.push(entry);
        else runs.push([entry]);
    }
    const candidates = runs.flatMap((run, next) => previous.flatMap((group, old) => {
        const first = run[0], before = group.entries[0];
        if (first.group !== before.group || first.tone !== before.tone || (!first.group && first.id !== before.id)) return [];
        const ids = new Set(group.entries.map(entry => entry.id));
        const overlap = run.filter(entry => ids.has(entry.id)).length;
        return overlap ? [{ next, old, overlap, position: run.findIndex(entry => ids.has(entry.id)), selected: run.some(entry => entry.id === group.selected), focused: group.key === focused }] : [];
    }));
    // A split follows the selection; a merge retains the focused group's selection first.
    candidates.sort((a, b) => Number(b.focused) - Number(a.focused) || Number(b.selected) - Number(a.selected)
        || a.position - b.position || b.overlap - a.overlap || a.old - b.old || a.next - b.next);
    const matches = new Map<number, Group>(), used = new Set<number>();
    for (const candidate of candidates) {
        if (matches.has(candidate.next) || used.has(candidate.old)) continue;
        matches.set(candidate.next, previous[candidate.old]); used.add(candidate.old);
    }
    const groups = runs.map((run, index) => {
        const prior = matches.get(index);
        return { key: prior?.key ?? nextKey++, entries: run,
            selected: run.some(entry => entry.id === prior?.selected) ? prior!.selected : run[0].id };
    });
    return { entries, groups, nextKey };
}

type FocusSnapshot = { control: Element; group: string | null } | null;
/** React's pre-mutation snapshot also covers a connected node blurred by a DOM move/removal. */
class GuidanceList extends Component<{ children: ReactNode; label: string }, object, FocusSnapshot> {
    private readonly list = { current: null as HTMLUListElement | null };
    focusedGroup() {
        const active = document.activeElement;
        return this.list.current?.contains(active) ? active?.closest('[data-guidance-group]')?.getAttribute('data-guidance-group') : undefined;
    }
    getSnapshotBeforeUpdate(): FocusSnapshot {
        const control = document.activeElement;
        return control && this.list.current?.contains(control) && this.focusedGroup() != null
            ? { control, group: this.focusedGroup() ?? null } : null;
    }
    componentDidUpdate(_props: unknown, _state: unknown, snapshot: FocusSnapshot) {
        if (!snapshot || !document.hasFocus() || document.activeElement !== document.body) return;
        const list = this.list.current;
        const group = [...list?.querySelectorAll<HTMLElement>('[data-guidance-group]') ?? []]
            .find(node => node.dataset.guidanceGroup === snapshot.group);
        const target = snapshot.control instanceof HTMLElement && list?.contains(snapshot.control)
            ? snapshot.control : group?.querySelector<HTMLElement>('[data-guidance-content]')
                ?? list?.querySelector<HTMLElement>('[data-guidance-content]') ?? list;
        target?.focus({ preventScroll: true });
    }
    render() {
        return <Box ref={this.list} component="ul" tabIndex={-1} aria-label={this.props.label}
            sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}>{this.props.children}</Box>;
    }
}

/** Stacked, colour-coded guidance entries for the contextual aside (DESIGN.md › Guidance Stack). */
export function GuidanceStack({ title, entries, emptyText = 'Nothing else needs your attention.', headingLevel = 'h2', headingVariant = 'h2', titleId }: GuidanceStackProps) {
    const list = useRef<GuidanceList>(null);
    const [snapshot, setSnapshot] = useState(() => reconcileGroups([], entries, 0));
    let current = snapshot;
    if (snapshot.entries !== entries) {
        const focused = list.current?.focusedGroup();
        current = reconcileGroups(snapshot.groups, entries, snapshot.nextKey, focused == null ? undefined : Number(focused));
        setSnapshot(current);
    }
    return <Box>
        {title && <Typography component={headingLevel} variant={headingVariant} id={titleId} sx={{ mb: headingVariant === 'h4' ? 1.5 : 3, overflowWrap: 'anywhere' }}>{title}</Typography>}
        <GuidanceList ref={list} label={title ?? 'Guidance'}>
            {current.groups.map(group => <GuidanceGroup key={group.key} group={group} onSelect={selected => {
                setSnapshot(value => ({ ...value, groups: value.groups.map(item => item.key === group.key ? { ...item, selected } : item) }));
            }} />)}
            {entries.length === 0 && <Box component="li" sx={typeof emptyText === 'string' ? { minWidth: 0, overflowWrap: 'anywhere', border: `1.5px dashed ${roles.line.strong}`, borderRadius: `${radius.lg}px`, px: 2.5, py: 2.5, textAlign: 'center', color: 'text.secondary' } : { minWidth: 0 }}>
                {typeof emptyText === 'string' ? <Typography variant="body2" sx={{ color: 'text.secondary' }}>{emptyText}</Typography> : emptyText}
            </Box>}
        </GuidanceList>
    </Box>;
}

/** Reserve prior cards' maximum plus current-card geometry; taller unseen content can grow naturally. */
export function GuidanceViewport({ children, reserve }: { children: ReactNode; reserve: boolean }) {
    const content = useRef<HTMLDivElement>(null);
    const [minimum, setMinimum] = useState(0);
    useLayoutEffect(() => {
        const element = content.current;
        if (!reserve || !element) { setMinimum(0); return; }
        let width = 0, height = 0, priorHeight = 0, selected = '', typography = '';
        const measure = () => {
            const rect = element.getBoundingClientRect();
            if (!rect.width) return;
            const style = getComputedStyle(element), font = `${getComputedStyle(document.documentElement).fontSize}|${style.fontSize}|${style.fontFamily}|${style.lineHeight}`;
            const entry = element.querySelector('[data-guidance-entry]')?.getAttribute('data-guidance-entry') ?? '';
            if (Math.abs(rect.width - width) > .5 || font !== typography) { width = rect.width; typography = font; priorHeight = 0; }
            else if (entry !== selected) priorHeight = Math.max(priorHeight, height);
            selected = entry;
            // Same-card reflow can settle over multiple frames; do not pin its transient height.
            height = Math.ceil(rect.height);
            const minimum = Math.max(priorHeight, height);
            setMinimum(value => value === minimum ? value : minimum);
        };
        measure();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        observer?.observe(element);
        const fontsChanged = () => { height = 0; priorHeight = 0; measure(); };
        document.fonts?.addEventListener('loadingdone', fontsChanged);
        return () => { observer?.disconnect(); document.fonts?.removeEventListener('loadingdone', fontsChanged); };
    }, [reserve]);
    return <Box sx={{ minHeight: reserve ? minimum : undefined }}><Box ref={content} sx={{ display: 'flow-root' }}>{children}</Box></Box>;
}

const navigationButtonSx = { ...control.secondary, width: 44, height: 44, borderRadius: '50%', flexShrink: 0,
    '&[aria-disabled="true"]': { color: roles.control.disabled.text, '&:hover': { backgroundColor: roles.control.secondary.background } },
    '& svg': { fontSize: 20 } };

/** One compact, focusable pair below the card; resource owners supply boundary reads when needed. */
export function GuidanceNavigation({ label, status, previous, next, controls, navRef }: {
    label: string; status: string; previous?: () => void; next?: () => void; controls?: string; navRef?: Ref<HTMLElement>;
}) {
    return <Box ref={navRef} component="nav" aria-label={label} sx={{ display: 'flex', alignItems: 'center', width: 'fit-content', maxWidth: '100%', mx: 'auto', gap: 1, mt: 1.5 }}>
        <IconButton aria-label="Previous entry" aria-controls={controls} aria-disabled={!previous}
            sx={navigationButtonSx} onClick={() => previous?.()}><PresentationIcon name="chevron-left" /></IconButton>
        <Typography role="status" variant="caption" sx={{ minWidth: 0, textAlign: 'center', fontVariantNumeric: 'tabular-nums', color: 'text.secondary' }}>{status}</Typography>
        <IconButton aria-label="Next entry" aria-controls={controls} aria-disabled={!next}
            sx={navigationButtonSx} onClick={() => next?.()}><PresentationIcon name="chevron-right" /></IconButton>
    </Box>;
}

/** Local groups retain their own selection and never read resources. No timed rotation. */
function GuidanceGroup({ group, onSelect }: { group: Group; onSelect: (id: string) => void }) {
    const { entries, selected } = group, panelId = useId();
    const index = Math.max(0, entries.findIndex(entry => entry.id === selected));
    return <Box component="li" data-guidance-group={group.key} sx={{ minWidth: 0 }}>
        <GuidanceViewport reserve={entries.length > 1}><GuidanceEntry component="div" entry={entries[index]} contentId={panelId} /></GuidanceViewport>
        {entries.length > 1 && <GuidanceNavigation label={`${entries[0].group} entries`} controls={panelId}
            status={`${index + 1} of ${entries.length}`}
            previous={index > 0 ? () => onSelect(entries[index - 1].id) : undefined}
            next={index + 1 < entries.length ? () => onSelect(entries[index + 1].id) : undefined} />}
    </Box>;
}

export function GuidanceEntry({ entry, component = 'li', contentId }: {
    entry: GuidanceEntryData; component?: 'li' | 'div'; contentId?: string;
}) {
    const motionPolicy = useTheme().motion?.reducedMotion;
    const animate = motionPolicy !== 'always';
    const tone = tones[entry.tone];
    return <Box component={component} data-guidance-entry={entry.id} data-card={entry.action ? 'guidance-action' : 'guidance-info'} data-guidance-tone={entry.tone} data-guidance-surface={entry.tone} data-guidance-intensity="tint" sx={{ ...cardHoverSx(!!entry.action, motionPolicy), bgcolor: tone.tint, borderRadius: `${radius.lg}px`, p: 2, minWidth: 0, '--cm-link-foreground': roles.accent.linkOnTint }}>
        <Box id={contentId} data-guidance-content={contentId ? true : undefined} tabIndex={contentId ? -1 : undefined} sx={{ minWidth: 0 }}>
        <Box data-guidance-header sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, rowGap: .5, px: .5, mb: 1.5, minHeight: 28 }}>
            <PresentationIcon name={entry.icon} sx={{ fontSize: 20, color: 'inherit', flexShrink: 0 }} />
            <Typography component="span" sx={{ fontWeight: 600, fontSize: '0.9375rem', flex: '1 1 auto', maxWidth: 'calc(100% - 28px)', overflowWrap: 'anywhere' }}>{entry.type}</Typography>
            {entry.meta && <Typography component={entry.dateTime ? 'time' : 'span'} dateTime={entry.dateTime} sx={{ fontSize: '0.8125rem', fontWeight: 500, color: roles.text.strongSecondary, ml: 'auto', maxWidth: '100%', overflowWrap: 'anywhere' }}>{entry.meta}</Typography>}
        </Box>
        <Box data-guidance-body sx={{ bgcolor: tone.soft, borderRadius: `${radius.md}px`, px: 2, py: 1.75, overflowWrap: 'anywhere', display: 'grid', gap: 1 }}>
            {entry.title && <Typography data-guidance-title sx={{ fontSize: '1.125rem', fontWeight: 600, lineHeight: 1.35 }}>{entry.title}</Typography>}
            {entry.context && entry.context !== entry.title && <Typography variant="caption" sx={{ color: roles.text.strongSecondary }}>{entry.context}</Typography>}
            {entry.body != null && <Box sx={{ display: 'grid', gap: 1, fontSize: '.9375rem', color: roles.text.strongSecondary, '& > p': { m: 0 } }}>{entry.body}</Box>}
        </Box>
        {entry.action && <ButtonBase key={entry.id} data-guidance-action component="a" href={entry.action.href ?? '#'}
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
    </Box>;
}
