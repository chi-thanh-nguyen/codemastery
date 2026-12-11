import { useLayoutEffect, useRef } from 'react';
import { Box, Button, ButtonBase, ToggleButton, ToggleButtonGroup, Tooltip, useMediaQuery, useTheme } from '@mui/material';
import { isPlainClick } from './SidebarNav';
import { PresentationIcon } from './PresentationIcon';
import type { PresentationIconName } from './PresentationIcon';
import { control, focusRing, interactionTransition, radius, roles, shadow } from '../../app/theme/theme';
import { CircleAction } from './Tile';

export interface SegmentOption<T extends string> { value: T; label: string; count?: number; icon?: PresentationIconName }

export interface SegmentedControlProps<T extends string> {
    label: string;
    value: T;
    options: SegmentOption<T>[];
    onChange: (value: T) => void;
    fullWidth?: boolean;
    /** Id of the region whose content the selection replaces (aria-controls). */
    controls?: string;
}
/** Keep the active segment and its 2px/2px ring inside this track only. */
function exposeFocusedSegment(track: HTMLElement) {
    exposeSegment(track, track.ownerDocument.activeElement);
}
function exposeSegment(track: HTMLElement, button: Element | null) {
    if (button?.parentElement !== track) return;
    const target = button.getBoundingClientRect(), viewport = track.getBoundingClientRect();
    if (target.left - 4 < viewport.left) track.scrollLeft += Math.floor(target.left - 4 - viewport.left);
    else if (target.right + 4 > viewport.right) track.scrollLeft += Math.ceil(target.right + 4 - viewport.right);
}

/** Reflow reveals selection; keyboard focus takes priority without moving pointer targets. */
function useSelectionTrack(value: string, selected: string, watchItems = false) {
    const track = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const element = track.current;
        if (!element) return;
        const reveal = () => {
            const focused = element.ownerDocument.activeElement;
            const keyboardTarget = focused?.parentElement === element && focused.matches(':focus-visible') ? focused : null;
            exposeSegment(element, keyboardTarget ?? element.querySelector(selected));
        };
        // Direct links and reflow must expose the selected destination. This runs
        // after commit, so pointer-down cannot move a target before its click.
        reveal();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reveal);
        observer?.observe(element);
        // A text-size/font change may resize links while the scroll viewport stays the same size.
        if (watchItems) for (const item of element.children) observer?.observe(item);
        return () => observer?.disconnect();
    }, [value, selected, watchItems]);
    return track;
}

interface RouteNavigationProps<T extends string> {
    label: string; value?: T; options: (SegmentOption<T> & { href: string })[]; onChange: (value: T) => void;
    /** Presentation only; destinations always retain native link semantics. */
    presentation?: 'outlined' | 'pill-track';
}
/** Page destinations; the owner retains its router and unsaved-edit guard. */
export function RouteNavigation<T extends string>(props: RouteNavigationProps<T>) {
    const { label, value, options, onChange, presentation = 'outlined' } = props;
    if (presentation === 'pill-track') return <PillRouteNavigation {...props} />;
    return <Box component="nav" aria-label={label}
        sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, minWidth: 0 }}>
        {options.map(option => <Button key={option.value} component="a" href={option.href} variant="outlined"
            aria-current={option.value === value ? 'page' : undefined}
            startIcon={option.icon && <PresentationIcon name={option.icon} />}
            onClick={event => { if (!isPlainClick(event)) return; event.preventDefault(); if (option.value !== value) onChange(option.value); }}
            sx={{ maxWidth: '100%', whiteSpace: 'normal',
                // A thicker real border survives forced colours; compensate padding to keep link widths stable.
                '&[aria-current="page"], &[aria-current="page"]:hover': { bgcolor: roles.bg.fill, borderColor: roles.text.primary, borderWidth: 2, px: '19px' },
                '@media (forced-colors: active)': { '&[aria-current="page"]': { borderColor: 'CanvasText' } } }}>
            {option.label}
        </Button>)}
    </Box>;
}

/** Course Editor's pre-PR359 visual track, with links rather than local toggle controls. */
function PillRouteNavigation<T extends string>({ label, value, options, onChange }: RouteNavigationProps<T>) {
    const track = useSelectionTrack(value ?? '', '[aria-current="page"]', true);
    return <Box component="nav" ref={track} aria-label={label} data-route-presentation="pill-track"
        onFocusCapture={event => { if (event.target.matches(':focus-visible')) exposeFocusedSegment(event.currentTarget); }}
        onKeyDownCapture={event => { if (event.key === 'Enter') exposeFocusedSegment(event.currentTarget); }}
        sx={{ display: 'inline-flex', bgcolor: roles.bg.fill, gap: .5, maxWidth: '100%', minWidth: 0, overflowX: 'auto', py: 0, px: '4px',
            borderRadius: '22px', flexWrap: { xs: 'nowrap', sm: 'wrap' }, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
        {options.map(option => <ButtonBase key={option.value} component="a" href={option.href}
            aria-current={option.value === value ? 'page' : undefined}
            onClick={event => { if (!isPlainClick(event)) return; event.preventDefault(); if (option.value !== value) onChange(option.value); }}
            sx={{ position: 'relative', zIndex: 0, flexShrink: 0, minWidth: 44, minHeight: 44, py: .5, px: 2, gap: .75,
                typography: 'button', whiteSpace: 'nowrap', borderRadius: `${radius.pill}px`, color: roles.text.secondary,
                '&::before': { content: '\"\"', position: 'absolute', zIndex: -1, inset: '4px 0', transition: interactionTransition, borderRadius: `${radius.pill}px` },
                '&:hover': { '&::before': { bgcolor: roles.bg.hover } },
                '&[aria-current="page"], &[aria-current="page"]:hover': { color: roles.text.primary, '&::before': { bgcolor: roles.bg.raised, boxShadow: shadow.control } },
                '&.Mui-focusVisible, &:focus-visible': { outline: 'none', '&::before': focusRing,
                    '@media (forced-colors: active)': { '&::before': { outlineColor: 'Highlight' } } },
                '@media (forced-colors: active)': { '&[aria-current="page"]::before': { border: '2px solid CanvasText' } },
                '& svg': { fontSize: 18 } }}>
            {option.icon && <PresentationIcon name={option.icon} />}{option.label}
        </ButtonBase>)}
    </Box>;
}

/** Pill segmented control: single-select toggle group with aria-pressed items (DESIGN.md › Tabs and segmented filters). */
export function SegmentedControl<T extends string>({ label, value, options, onChange, fullWidth, controls }: SegmentedControlProps<T>) {
    const track = useSelectionTrack(value, '[aria-pressed="true"]');
    return <ToggleButtonGroup ref={track} exclusive value={value} aria-label={label} onChange={(_, next: T | null) => { if (next !== null) onChange(next); }}
        onFocusCapture={(event) => {
            // Pointer focus must not move the target between pointer-down and click.
            if (event.target.matches(':focus-visible')) exposeFocusedSegment(event.currentTarget);
        }}
        onKeyDownCapture={(event) => {
            // Native button activation also supports modified Space (for example Ctrl+Space).
            const activation = event.key === 'Enter' || event.key === ' ';
            const navigation = !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
                ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key);
            // Reflow, text updates or deliberate scrolling can hide a retained focus without
            // another focus event. Revalidate before native activation / MUI navigation;
            // navigation to a different segment is then covered by onFocusCapture.
            if (activation || navigation) exposeFocusedSegment(event.currentTarget);
        }}
        sx={{ display: fullWidth ? 'flex' : 'inline-flex', maxWidth: '100%', minWidth: 0, overflowX: 'auto', py: 0, px: '4px',
            // One row's endcap radius also leaves lower wrapped rows' focus paint unclipped.
            borderRadius: '22px', flexWrap: { xs: 'nowrap', sm: 'wrap' },
            // Overlay scrollbars must not intercept the bottom edge of the 44px targets.
            scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' },
            '& .MuiToggleButton-root': fullWidth ? { flex: '1 0 auto' } : {} }}>
        {options.map((option) => <ToggleButton key={option.value} value={option.value} disableRipple aria-controls={controls}
            sx={{ position: 'relative', zIndex: 0, flexShrink: 0, minWidth: 44, minHeight: 44, py: .5, gap: .75,
                // Full-height, non-overlapping buttons own the 44px track; only the visual pill is inset.
                '&::before': { content: '\"\"', position: 'absolute', zIndex: -1, inset: '4px 0', transition: interactionTransition, borderRadius: `${radius.pill}px` },
                '&:hover': { bgcolor: 'transparent', '&::before': { bgcolor: roles.bg.hover } },
                '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'transparent', boxShadow: 'none', '&::before': { bgcolor: roles.bg.raised, boxShadow: shadow.control } },
                // Frame the inset visible pill so the scroll track contains the entire focus ring.
                '&.Mui-focusVisible, &:focus-visible': { outline: 'none', '&::before': focusRing,
                    '@media (forced-colors: active)': { '&::before': { outlineColor: 'Highlight' } } },
                '& svg': { fontSize: 18 } }}>
            {option.icon && <PresentationIcon name={option.icon} />}
            {option.label}
            {option.count !== undefined && <Box component="span" className="cm-tabular" sx={{ ml: .25, color: roles.text.secondary, fontWeight: 500 }}>{option.count}</Box>}
        </ToggleButton>)}
    </ToggleButtonGroup>;
}

export interface RailTool { label: string; icon: PresentationIconName; onClick: () => void }
export interface ViewRailProps<T extends string> {
    label: string;
    value: T;
    options: (SegmentOption<T> & { icon: PresentationIconName })[];
    onChange: (value: T) => void;
    tools?: RailTool[];
}
/**
 * One dataset, several views. Vertical circular rail at >= 1200 px (placed in the
 * page's left gutter), horizontal segmented pill below (DESIGN.md › View Rail).
 */
export function ViewRail<T extends string>({ label, value, options, onChange, tools = [] }: ViewRailProps<T>) {
    const vertical = useMediaQuery(useTheme().breakpoints.up('lg'));
    if (!vertical) return <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
        <SegmentedControl label={label} value={value} options={options} onChange={onChange} />
        {tools.length > 0 && <Box role="group" aria-label={`${label} tools`} sx={{ display: 'flex', gap: .5 }}>{tools.map((tool) => <CircleAction key={tool.label} label={tool.label} icon={tool.icon} onClick={tool.onClick} />)}</Box>}
    </Box>;
    return <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center' }}>
        <ToggleButtonGroup exclusive orientation="vertical" value={value} aria-label={label} onChange={(_, next: T | null) => { if (next !== null) onChange(next); }}
            sx={{ width: 52, p: '4px', gap: '4px', borderRadius: `${radius.pill}px`, flexWrap: 'nowrap' }}>
            {options.map((option) => <Tooltip key={option.value} title={option.label} placement="right">
                <ToggleButton value={option.value} aria-label={option.label} disableRipple
                    sx={{ width: 44, height: 44, minHeight: 44, p: 0, borderRadius: '50% !important', color: roles.text.primary,
                        '&.Mui-selected, &.Mui-selected:hover': { bgcolor: control.primary, color: roles.control.primary.text, boxShadow: 'none' }, '& svg': { fontSize: 20 } }}>
                    <PresentationIcon name={option.icon} />
                </ToggleButton>
            </Tooltip>)}
        </ToggleButtonGroup>
        {tools.length > 0 && <Box role="group" aria-label={`${label} tools`} sx={{ display: 'flex', flexDirection: 'column', gap: .75, p: '4px', bgcolor: roles.bg.fill, borderRadius: `${radius.pill}px` }}>
            {tools.map((tool) => <CircleAction key={tool.label} label={tool.label} icon={tool.icon} onClick={tool.onClick} variant="plain" />)}
        </Box>}
    </Box>;
}
