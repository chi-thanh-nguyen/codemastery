import { Fragment, useCallback, useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { Box, ButtonBase, ClickAwayListener, Divider, IconButton, ListItemIcon, Menu, MenuItem, MenuList, Paper, Popper, Tooltip, Typography, useMediaQuery, useTheme } from '@mui/material';
import { PresentationIcon } from './PresentationIcon';
import type { PresentationIconName } from './PresentationIcon';
import { BrandWordmark } from './BrandLogo';
import { isPlainClick } from './SidebarNav';
import type { NavItem } from './SidebarNav';
import { focusRingOnChrome, interactionTransition, motion, presentationTokens, radius, roles, shadow, ThemePreferenceContext, themeAnnouncement, themeButtonLabel, themeSystemDescription, identitySlot } from '../../app/theme/theme';
import type { ThemePreference } from '../../app/theme/theme';

/** Reserve only the mounted sticky header's measured height, including a wrapped Focus navigator. */
export function useStickyHeaderScrollPadding() {
    return useCallback((header: HTMLElement | null) => {
        if (!header) return;
        const style = document.documentElement.style, property = '--cm-sticky-header-clearance';
        const previous = style.getPropertyValue(property);
        let owned = '', disposed = false;
        const measure = () => {
            if (disposed) return;
            const height = header.getBoundingClientRect().height;
            owned = `${height > 0 ? height + 8 : 0}px`;
            style.setProperty(property, owned);
        };
        measure();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        observer?.observe(header);
        window.addEventListener('resize', measure);
        return () => {
            disposed = true; observer?.disconnect(); window.removeEventListener('resize', measure);
            if (style.getPropertyValue(property) === owned) {
                if (previous) style.setProperty(property, previous); else style.removeProperty(property);
            }
        };
    }, []);
}

export interface AppHeaderProps {
    /** Retained for API compatibility; the wordmark names the product. */
    title?: string;
    onMenuToggle?: () => void;
    menuOpen?: boolean;
    navItems?: NavItem[];
    selectedNavId?: string;
    onNavSelect?: (id: string) => void;
    /** Page utilities after Theme and before session actions (for example the notification bell). */
    utilities?: ReactNode;
    /** Session actions right of the Theme button: the account menu, or Sign in and Create account. */
    actions?: ReactNode;
    search?: ReactNode;
    brandHref?: string;
    onBrandSelect?: () => void;
}

const themeOptions: { value: ThemePreference; label: string; icon: PresentationIconName }[] = [
    { value: 'system', label: 'System', icon: 'device' },
    { value: 'light', label: 'Light', icon: 'sun' },
    { value: 'dark', label: 'Dark', icon: 'moon' },
];

/** Arrow keys (with wrap), Home and End over the three options; returns the target index or null. */
function optionIndexForKey(key: string, index: number) {
    const last = themeOptions.length - 1;
    if (key === 'ArrowDown' || key === 'ArrowRight') return index === last ? 0 : index + 1;
    if (key === 'ArrowUp' || key === 'ArrowLeft') return index === 0 ? last : index - 1;
    if (key === 'Home') return 0;
    if (key === 'End') return last;
    return null;
}

/** Whether focus on `element` is keyboard focus, by the browser's own `:focus-visible` heuristic. */
function isKeyboardFocus(element: Element) {
    try { return element.matches(':focus-visible'); } catch { return false; }
}

/**
 * The Theme control (DESIGN.md › Theme selector, D9-1/D10-1): one presentational control reused by
 * every shell. `button` is the 44 px on-frame button with its menu (top bar, landing header, auth
 * layout, Focus bar); `drawer` is the on-chrome segmented control of the mobile drawer footer. Both
 * read and change the one preference above the router, never the session, and each announces its
 * own change once through a polite status message that stays outside any modal's hidden siblings.
 */
export function ThemeControl({ variant = 'button' }: { variant?: 'button' | 'drawer' }) {
    const context = useContext(ThemePreferenceContext);
    const [open, setOpen] = useState(false);
    // The tooltip is controlled so that opening the menu also hides a tooltip that hover or focus had
    // already shown; it sits above the menu and would otherwise cover the menu's "Theme" caption.
    const [tooltip, setTooltip] = useState(false);
    // MUI calls onClose only while it considers the tooltip open, and it is held closed while the menu is open,
    // so its state is reset whenever the menu opens or closes (D13-5). After a close, two separate suppressions
    // apply, one per source (AUD-02/F-01): `staleHover` while the pointer still rests on the button, until it
    // genuinely enters again; `restoredFocus` for the focus that closing returns to the button, until the button
    // loses focus. Escape dismisses the tooltip until the same releases happen (`escaped`, N-01: hover when the pointer
    // genuinely enters again, focus when it leaves the button), so no pending timer brings it back. Refs, not state:
    // Tooltip calls onOpen from a timer started in an earlier render, so a stale closure must read the current values.
    const hovering = useRef(false), staleHover = useRef(false), restoredFocus = useRef(false), menuOpen = useRef(false), escaped = useRef(false);
    const [announcement, setAnnouncement] = useState('');
    const button = useRef<HTMLButtonElement>(null);
    const optionRefs = useRef<Array<HTMLElement | null>>([]);
    const menuId = useId();
    const checkedIndex = Math.max(0, themeOptions.findIndex((option) => option.value === context?.preference));
    if (!context) return null;
    const { preference, systemScheme, setPreference } = context;
    const selected = themeOptions[checkedIndex];
    const choose = (next: ThemePreference) => {
        if (next !== preference) setAnnouncement(themeAnnouncement(next, systemScheme));
        setPreference(next);
    };
    const status = <Box component="span" role="status" aria-live="polite" aria-atomic="true" className="cm-visually-hidden">{announcement}</Box>;
    const systemDescription = <span id={`${menuId}-system`} className="cm-visually-hidden">{themeSystemDescription(systemScheme)}</span>;

    if (variant === 'drawer') {
        const onRadioKeyDown = (event: KeyboardEvent<HTMLElement>, index: number) => {
            const next = optionIndexForKey(event.key, index);
            if (next === null) return;
            event.preventDefault();
            optionRefs.current[next]?.focus();
            choose(themeOptions[next].value);
        };
        return <Box data-theme-control="drawer" sx={{ minWidth: 0, containerType: 'inline-size' }}>
            <Typography id={`${menuId}-label`} component="div" sx={{ mb: 1, color: roles.text.onChromeMuted, fontSize: '0.8125rem', fontWeight: 600 }}>Theme</Typography>
            {/* At normal text size: a 44 px chrome-raised track, with three equal full-height hit areas. */}
            <Box role="radiogroup" aria-labelledby={`${menuId}-label`} sx={{ display: 'flex', height: 44, borderRadius: `${radius.pill}px`, bgcolor: roles.chrome.raised,
                // Keep the normal 44 px track. When enlarged text cannot fit three segments, retain the glyphs and
                // labels in full-width rows instead of shrinking or clipping them (G-02). rem follows the text size.
                '@container (max-width: 14rem)': { height: 'auto', flexDirection: 'column', borderRadius: `${radius.lg}px`,
                    '& > [role="radio"]': { flex: '0 0 auto', width: '100%', height: 'auto', minHeight: 44, py: .5, lineHeight: 1.2 } } }}>
                {themeOptions.map((option, index) => {
                    const active = index === checkedIndex;
                    return <ButtonBase key={option.value} ref={(element: HTMLButtonElement | null) => { optionRefs.current[index] = element; }}
                        role="radio" aria-checked={active} aria-describedby={option.value === 'system' ? `${menuId}-system` : undefined} tabIndex={active ? 0 : -1} onClick={() => choose(option.value)}
                        onKeyDown={(event) => onRadioKeyDown(event, index)}
                        sx={{ position: 'relative', zIndex: 0, flex: '1 1 0', minWidth: 0, height: 44, gap: .5, borderRadius: `${radius.pill}px`,
                            color: active ? roles.control.onChrome.text : roles.text.onChromeMuted, fontSize: '0.8125rem', fontWeight: active ? 600 : 500,
                            // The visible pill is 36 px tall, inset by the 4 px track padding.
                            '&::before': { content: '""', position: 'absolute', zIndex: -1, inset: 4, transition: interactionTransition, borderRadius: `${radius.pill}px`,
                                bgcolor: active ? roles.control.onChrome.background : 'transparent' },
                            '&:hover': active ? {} : { color: roles.text.onChrome, '&::before': { bgcolor: roles.chrome.hover } },
                            '&.Mui-focusVisible, &:focus-visible': { ...focusRingOnChrome, outlineOffset: -2 }, '& svg': { fontSize: 16, flexShrink: 0 } }}>
                        <PresentationIcon name={option.icon} />{option.label}
                    </ButtonBase>;
                })}
            </Box>
            {systemDescription}
            {status}
        </Box>;
    }

    const openMenu = () => { menuOpen.current = true; setTooltip(false); setOpen(true); };
    const close = (returnFocus: boolean) => {
        menuOpen.current = false;
        setOpen(false);
        setTooltip(false);
        staleHover.current = hovering.current;
        restoredFocus.current = returnFocus;
        if (returnFocus) button.current?.focus();
    };
    // Shows the tooltip for a genuine hover (Tooltip's delayed onOpen) or keyboard focus, never over the open menu.
    const showTooltip = (event: { type: string }) => {
        if (menuOpen.current || escaped.current || (event.type === 'focus' ? restoredFocus.current : staleHover.current)) return;
        setTooltip(true);
    };
    // Keyboard focus is handled once, at once, by the button's own onFocus. Tooltip's focus listener also starts its
    // delayed open (400 ms, or 200 ms within its hysteresis) and Escape does not cancel that timer, so its focus-driven
    // onOpen is ignored here (N-01). Its focus and blur listeners stay attached: blur still closes the tooltip through
    // Tooltip's own close, which also restarts its hysteresis timer (`disableFocusListener` would remove both).
    // That ignored focus timer still runs inside MUI: when it fires, `handleOpen` sets MUI's module-level hysteresis flag
    // and cancels the reset timer that Escape's close had started, so the flag stays set while focus stays on the button
    // and the next pointer hover would open after `enterNextDelay` (200 ms by default) instead of 400 ms (N-04). The
    // Theme tooltip therefore takes the specified 400 ms for every pointer hover (DESIGN.md › Tooltip, D13-5).
    const onTooltipOpen = (event: { type: string }) => { if (event.type !== 'focus') showTooltip(event); };
    // Tooltip closes itself on Escape (a document keydown listener while it is open); that dismissal persists (N-01).
    const onTooltipClose = (event: { type: string; key?: string }) => {
        if (event.type === 'keydown' && event.key === 'Escape') escaped.current = true;
        setTooltip(false);
    };
    // MenuList owns arrow keys (with wrap), Home, End and type-ahead; Escape returns focus to the button.
    // Tab and Shift+Tab also close the menu: focus goes back to the button before the key's default
    // action runs, so the browser continues the tab sequence from the button. The menu is portalled to
    // the end of the document, and a Tab from inside it would otherwise leave the page or wrap to its start.
    const onMenuKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
        else if (event.key === 'Tab') close(true);
    };
    return <>
        {/* While the menu is open the tooltip exits without its fade, so it never overlaps the menu's caption. */}
        <Tooltip title="Theme" enterNextDelay={400} open={tooltip && !open} onOpen={onTooltipOpen} onClose={onTooltipClose}
            slotProps={{ transition: open ? { timeout: 0 } : {} }}>
            <IconButton ref={button} aria-label={themeButtonLabel(preference, systemScheme)} data-theme-control="button"
                aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} onClick={() => (open ? close(false) : openMenu())}
                // Keyboard focus shows the tooltip at once (DESIGN.md › Tooltip, F-03); only hover keeps the 400 ms delay.
                // Tooltip runs this handler before its own, which would open it only after that delay.
                onFocus={(event) => { if (isKeyboardFocus(event.currentTarget)) showTooltip(event); }}
                onMouseEnter={() => { hovering.current = true; staleHover.current = false; escaped.current = false; }}
                onMouseLeave={() => { hovering.current = false; staleHover.current = false; }}
                onBlur={() => { restoredFocus.current = false; escaped.current = false; }}
                sx={{ flexShrink: 0, width: 44, height: 44, bgcolor: 'transparent', color: roles.text.onChromeMuted,
                    '&:hover': { bgcolor: roles.chrome.raised, color: roles.text.onChrome }, '&.Mui-focusVisible': focusRingOnChrome }}>
                <PresentationIcon name={selected.icon} sx={{ fontSize: 20 }} />
            </IconButton>
        </Tooltip>
        {status}
        {/* A non-modal popup: the rest of the page (and the Focus bar's attempt) stays exposed and unchanged. */}
        {/* role="presentation" replaces the Popper's default role="tooltip", which would wrap the menu. */}
        <Popper open={open} anchorEl={button.current} placement="bottom-end" role="presentation" sx={{ zIndex: 'modal' }}
            popperOptions={{ strategy: 'fixed' }}
            modifiers={[{ name: 'offset', options: { offset: [0, 8] } }, { name: 'preventOverflow', options: { padding: 8 } },
                // A sticky trigger uses viewport coordinates. Avoid a transformed absolute layer that must
                // counter-scroll after paint (especially in WebKit); the body portal escapes header masks.
                { name: 'computeStyles', options: { adaptive: false, gpuAcceleration: false } }]}>
            <ClickAwayListener onClickAway={(event) => { if (!button.current?.contains(event.target as Node)) close(false); }}>
                <Paper sx={{ width: 240, maxWidth: 'calc(100vw - 16px)', boxSizing: 'border-box', p: 1, bgcolor: roles.bg.raised, color: roles.text.primary,
                    borderRadius: `${radius.lg}px`, boxShadow: `${shadow.raised}, inset 0 0 0 1px ${roles.line.floating}` }}>
                    {/* Opens with focus on the chosen item; the menu stays open after a selection. */}
                    <MenuList id={menuId} component="div" aria-label="Theme" autoFocusItem={open} onKeyDown={onMenuKeyDown} sx={{ p: 0 }}>
                        <Typography aria-hidden component="div" sx={{ px: 1.5, pt: .5, pb: 1, color: roles.text.secondary, fontSize: '0.8125rem', fontWeight: 600 }}>Theme</Typography>
                        <Box role="group" aria-label="Theme">
                            {themeOptions.map((option, index) => {
                                const active = index === checkedIndex;
                                return <Fragment key={option.value}>
                                {index === 1 && <AccountMenuDivider />}
                                <MenuItem component="div" role="menuitemradio" aria-checked={active} aria-describedby={option.value === 'system' ? `${menuId}-system` : undefined} selected={active}
                                    onClick={(event) => { choose(option.value); event.currentTarget.focus(); }}
                                    sx={{ minHeight: 44, color: roles.text.primary,
                                        '&&.Mui-selected': { bgcolor: 'transparent', fontWeight: 600 },
                                        '&&:hover, &&.Mui-focusVisible, &&.Mui-selected:hover, &&.Mui-selected.Mui-focusVisible': { bgcolor: roles.bg.raisedHover, boxShadow: 'none' } }}>
                                    <ListItemIcon sx={{ minWidth: 0 }}><PresentationIcon name={option.icon} sx={{ fontSize: 20, flexShrink: 0 }} /></ListItemIcon>
                                    <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
                                        <Box component="span" sx={{ display: 'block', fontSize: 'inherit', fontWeight: 'inherit' }}>{option.label}</Box>
                                    </Box>
                                    {active && <PresentationIcon name="check" sx={{ fontSize: 20, flexShrink: 0 }} />}
                                </MenuItem></Fragment>;
                            })}
                        </Box>
                    </MenuList>
                    {systemDescription}
                </Paper>
            </ClickAwayListener>
        </Popper>
    </>;
}

const REACH = presentationTokens.reachWidth, REACH_RISE = presentationTokens.reachHeight;

/**
 * Concave curved bottom-edge indicator ("canvas reach", DESIGN.md › Top bar): the
 * navbar's lower edge bends up under the active item in one symmetric bell. The
 * profile was traced from the reference (width ≈ 6.2 × height): long concave
 * shoulders that leave the edge tangentially, an inflection near mid-height and a
 * rounded convex crest. y(u) = ((1 − cos πu) / 2)^1.2 for each half, drawn as a
 * Catmull-Rom spline converted to cubic Béziers, so it is C1-smooth with no corners.
 * The shape is mirrored point for point, so it is exactly symmetric.
 */
export function canvasReachPath(width: number, rise: number, samples = 12): string {
    const half = Array.from({ length: samples + 1 }, (_, i) => {
        const u = i / samples;
        return [u * width / 2, rise * (1 - ((1 - Math.cos(Math.PI * u)) / 2) ** 1.2)] as const;
    });
    const points = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [width - x, y] as const)];
    const f = (n: number) => Number(n.toFixed(3));
    let d = `M${f(points[0][0])} ${f(points[0][1])}`;
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
        // Ends keep a horizontal tangent so the curve meets the straight edge without a kink.
        const t1 = i === 0 ? [p2[0] - p1[0], 0] : [(p2[0] - p0[0]) / 2, (p2[1] - p0[1]) / 2];
        const t2 = i === points.length - 2 ? [p2[0] - p1[0], 0] : [(p3[0] - p1[0]) / 2, (p3[1] - p1[1]) / 2];
        d += ` C${f(p1[0] + t1[0] / 3)} ${f(p1[1] + t1[1] / 3)} ${f(p2[0] - t2[0] / 3)} ${f(p2[1] - t2[1] / 3)} ${f(p2[0])} ${f(p2[1])}`;
    }
    // Close below the edge (1 px overlap with the canvas) so no seam shows.
    return `${d} V${rise + 1} H0 Z`;
}
const REACH_PATH = canvasReachPath(REACH, REACH_RISE);
/**
 * The bell as a mask layer (88 × 15: the curve plus 1 px below the bar edge). It is subtracted from the
 * header, so the bar itself is cut and the surface underneath (the canvas, or content scrolling under the
 * sticky bar) shows through. Nothing is painted to fake the cut-out.
 */
export const REACH_MASK = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${REACH}" height="${REACH_RISE + 1}" viewBox="0 0 ${REACH} ${REACH_RISE + 1}" preserveAspectRatio="none"><path d="${REACH_PATH}"/></svg>`)}")`;

/** Where the reach sits (px from the header's left edge), whether it is raised, and whether the change animates. */
export interface ReachShape { x: number; open: boolean; animate: boolean }

/**
 * The next canvas-reach shape (DESIGN.md › Top bar › Canvas reach motion). `selected` is true when the active
 * destination changed (navigation or history). A different destination slides the raised bell; a newly active one
 * rises in place, so `rise` asks for a closed bell at the target first and the rise starts from zero height there;
 * losing the active destination sinks the bell where it is painted (`painted`: mid-slide, between two items). The
 * first placement, breakpoint and navigation-set changes and re-measurement (resize, fonts) move without motion. The
 * same destination never restarts it.
 */
export function nextReachShape(previous: ReachShape | null, target: number | null, selected: boolean, painted?: number): { shape: ReachShape | null; rise: boolean } {
    if (target === null) {
        const x = previous && painted !== undefined && Math.abs(painted - previous.x) >= .5 ? painted : previous?.x;
        return { shape: previous?.open ? { x: x!, open: false, animate: selected } : previous, rise: false };
    }
    // Back at a sinking (or sunk) bell's own item: it rises again from its current height, in place.
    if (selected && previous && !previous.open && previous.x === target) return { shape: { x: target, open: true, animate: true }, rise: false };
    if (selected && !previous?.open) return { shape: { x: target, open: false, animate: false }, rise: true };
    if (previous?.open && previous.x === target) return { shape: previous, rise: false };
    return { shape: { x: target, open: true, animate: selected && !!previous?.open }, rise: false };
}

/**
 * Freezes the bell where it is painted and returns that x (mid-slide it lies between two items), read from the mask's
 * second layer. A running slide is paused first, so the sink's transition starts from exactly this position in every
 * engine (otherwise one that applies the new style a frame later would start it further along the slide).
 */
function freezeReachX(element: HTMLElement | null): number | undefined {
    if (!element) return undefined;
    for (const animation of element.getAnimations?.() ?? [])
        // `mask-position`, `-webkit-mask-position`, or its longhands (`mask-position-x`) in Firefox.
        // Seeking right after pausing fixes the held time now; a pending pause would otherwise hold a frame later.
        if ('transitionProperty' in animation && String(animation.transitionProperty).includes('mask-position')) {
            const time = animation.currentTime;
            animation.pause();
            if (time !== null) animation.currentTime = time;
        }
    const style = getComputedStyle(element);
    const layer = (style.getPropertyValue('mask-position') || style.getPropertyValue('-webkit-mask-position')).split(',')[1]?.trim().split(/\s+/)[0];
    const x = layer?.endsWith('px') ? Number.parseFloat(layer) : Number.NaN;
    return Number.isFinite(x) ? x : undefined;
}

/** Ink top bar with the "canvas reach" under the active destination (DESIGN.md › Top bar). */
export function AppHeader({ onMenuToggle, menuOpen, navItems = [], selectedNavId, onNavSelect, utilities, actions, search, brandHref, onBrandSelect }: AppHeaderProps) {
    const theme = useTheme();
    const wide = useMediaQuery(theme.breakpoints.up('lg'));
    const desktop = useMediaQuery(theme.breakpoints.up('md'));
    // Full role sets use the existing compact spacing; brand, labels and utilities retain their sizes.
    const denseNavigation = navItems.length >= 4;
    const bar = useRef<HTMLDivElement>(null), header = useRef<HTMLElement>(null);
    const scrollPadding = useStickyHeaderScrollPadding();
    const headerRef = useCallback((element: HTMLElement | null) => { header.current = element; return scrollPadding(element); }, [scrollPadding]);
    const [reach, setReach] = useState<ReachShape | null>(null);
    const reachRef = useRef<ReachShape | null>(null), rising = useRef(false);
    // What the last placement saw: the active destination, and the navigation set and breakpoint it was measured in.
    const placedFor = useRef<{ selection: string; layout: string } | null>(null);
    const placement = { selection: selectedNavId ?? '', layout: `${navItems.map((item) => item.id).join('|')}:${desktop}` };
    const placementRef = useRef(placement);
    placementRef.current = placement;
    const place = useCallback((target: number | null) => {
        const now = placementRef.current, before = placedFor.current;
        placedFor.current = now;
        const selected = !!before && before.layout === now.layout && before.selection !== now.selection;
        // A sink freezes the bell where it is painted, so an interrupted slide does not keep moving while it sinks.
        const painted = target === null && reachRef.current?.open ? freezeReachX(header.current) : undefined;
        const { shape, rise } = nextReachShape(reachRef.current, target, selected, painted);
        rising.current = rise;
        if (shape === reachRef.current) return;
        reachRef.current = shape; setReach(shape);
    }, []);
    // A rise starts from the closed bell at its target: commit that, flush its style so it is the transition's
    // starting value, then raise it before the frame paints.
    useLayoutEffect(() => {
        if (!rising.current || !reach || reach.open) return;
        rising.current = false;
        if (header.current) void getComputedStyle(header.current).getPropertyValue('mask-size');
        const raised = { ...reach, open: true, animate: true };
        reachRef.current = raised; setReach(raised);
    }, [reach]);
    const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const reducedMotion = theme.motion?.reducedMotion === 'always' || (theme.motion?.reducedMotion !== 'never' && prefersReducedMotion);
    const [compactBrand, setCompactBrand] = useState(false);
    const [compactNavigation, setCompactNavigation] = useState(false);
    const measure = useCallback(() => {
        const host = bar.current, frame = header.current, active = host?.querySelector<HTMLElement>('[data-nav-item][aria-current="page"]');
        // The brand receives the space left by the real navigation and utility targets.
        // Measure natural text while compact so any viewport or text-size change can restore it.
        const slot = host?.querySelector<HTMLElement>('[data-brand-slot]');
        const word = slot?.querySelector<HTMLElement>('[data-wordmark]');
        const mark = slot?.querySelector('img');
        if (host && slot && word && mark && typeof document.createRange === 'function') {
            const range = document.createRange(); range.selectNodeContents(word);
            if (typeof range.getBoundingClientRect === 'function') {
                const lockup = word.parentElement!;
                const home = getComputedStyle(lockup.parentElement!);
                const required = mark.getBoundingClientRect().width + Number.parseFloat(getComputedStyle(lockup).columnGap) + range.getBoundingClientRect().width + Number.parseFloat(home.paddingLeft) + Number.parseFloat(home.paddingRight);
                const style = getComputedStyle(host);
                const siblings = [...host.children].filter((node): node is HTMLElement => node instanceof HTMLElement && node !== slot && node.getBoundingClientRect().width > 0);
                // A desktop nav flexes into spare room; its list supplies its natural budget.
                const navigation = host.querySelector<HTMLElement>('nav'), list = navigation?.querySelector<HTMLElement>('ul');
                const other = siblings.filter(node => node !== navigation);
                const navigationBudget = host.getBoundingClientRect().width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)
                    - other.reduce((sum, node) => sum + node.getBoundingClientRect().width, 0)
                    - (Number.parseFloat(style.columnGap) || 0) * siblings.length - Number.parseFloat(getComputedStyle(slot).minWidth);
                const items = list ? [...list.querySelectorAll<HTMLElement>('[data-nav-item]')] : [];
                const fullLabel = items.find(item => item.dataset.navIconOnly !== 'true');
                const fullStyle = fullLabel ? getComputedStyle(fullLabel) : null;
                const fullPadding = fullStyle ? Number.parseFloat(fullStyle.paddingLeft) + Number.parseFloat(fullStyle.paddingRight) : null;
                const fullLabels = items.reduce((sum, item) => {
                    const label = item.querySelector<HTMLElement>('[data-nav-label]');
                    if (!label) return sum + item.getBoundingClientRect().width;
                    const text = document.createRange(); text.selectNodeContents(label);
                    const icon = item.querySelector('svg'), badge = item.querySelector<HTMLElement>('[data-nav-badge]'), itemStyle = getComputedStyle(item);
                    // MUI spacing may be calc(...); read resolved padding instead of parsing that expression.
                    const padding = fullPadding ?? (Number.parseFloat(itemStyle.paddingLeft) + Number.parseFloat(itemStyle.paddingRight)) * (2 / 1.5);
                    return sum + text.getBoundingClientRect().width + padding
                        + (icon ? icon.getBoundingClientRect().width + (Number.parseFloat(itemStyle.columnGap) || 0) : 0)
                        + (badge ? badge.getBoundingClientRect().width + (Number.parseFloat(itemStyle.columnGap) || 0) : 0);
                }, 0) + (list ? (Number.parseFloat(getComputedStyle(list).columnGap) || 0) * Math.max(0, items.length - 1) : 0);
                setCompactNavigation(wide && fullLabels > navigationBudget + .5);
                const reserved = siblings.reduce((sum, node) => node.hasAttribute('data-header-spacer') ? sum : sum + (node.matches('nav') ? node.querySelector('ul') ?? node : node).getBoundingClientRect().width, 0);
                const available = host.getBoundingClientRect().width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)
                    - reserved - (Number.parseFloat(style.columnGap) || 0) * siblings.length;
                setCompactBrand(required > available + .5);
            }
        }
        if (!host || !frame || !active || active.offsetParent === null) { place(null); return; }
        // Relative to the header element, which carries the mask (the bar is centred inside it).
        const a = active.getBoundingClientRect(), h = frame.getBoundingClientRect();
        place(Math.round(a.left - h.left + a.width / 2 - REACH / 2));
    }, [wide, place]);
    useLayoutEffect(() => {
        let disposed = false;
        const update = () => { if (!disposed) measure(); };
        update();
        const host = bar.current;
        // Web fonts swap in after first paint and change item widths, so remeasure when they finish loading.
        const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
        fonts?.addEventListener?.('loadingdone', update);
        void fonts?.ready?.then(update);
        if (!host || typeof ResizeObserver === 'undefined') {
            window.addEventListener('resize', update);
            return () => { disposed = true; window.removeEventListener('resize', update); fonts?.removeEventListener?.('loadingdone', update); };
        }
        // The item list moves without resizing when a sibling changes width (for example when the
        // wordmark face swaps in), so observe the bar, every slot in it and the list itself.
        const observer = new ResizeObserver(update); observer.observe(host);
        if (header.current) observer.observe(header.current);
        for (const slot of [...host.children, ...host.querySelectorAll('nav ul, [data-wordmark], [data-wordmark-measure]')]) observer.observe(slot);
        return () => { disposed = true; observer.disconnect(); fonts?.removeEventListener?.('loadingdone', update); };
    }, [measure, selectedNavId, navItems, wide, desktop]);
    const brand = <BrandWordmark size={presentationTokens.brandMark} hideTextBelow={360} />;
    // Canvas reach: the bar's own ink is cut by the bell (mask-composite: exclude), so the shape is a real
    // opening in the header, not a painted patch. Below 900 px there is no reach (the drawer marks the page).
    // It rises and sinks by height alone: the bell scales vertically (preserveAspectRatio="none") from the bar
    // edge, keeping its tangential shoulders, and its 1 px overlap below the edge scales with it, so size and
    // position move together on one timing and the shoulders stay on the edge at every frame.
    const raised = !!reach?.open;
    const reachSize = `100% 100%, ${REACH}px ${raised ? REACH_RISE + 1 : 0}px`;
    const reachPosition = reach ? `0 0, ${reach.x}px calc(100% + ${raised ? 1 : 0}px)` : undefined;
    const cut = reach ? {
        maskImage: `linear-gradient(#000, #000), ${REACH_MASK}`, WebkitMaskImage: `linear-gradient(#000, #000), ${REACH_MASK}`,
        maskSize: reachSize, WebkitMaskSize: reachSize,
        maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat',
        maskPosition: reachPosition, WebkitMaskPosition: reachPosition,
        WebkitMaskComposite: 'xor', maskComposite: 'exclude',
        transition: reach.animate && !reducedMotion
            ? ['mask-size', 'mask-position', '-webkit-mask-size', '-webkit-mask-position'].map((property) => `${property} ${motion.reach}ms ${raised ? motion.easeIn : motion.easeOut}`).join(', ')
            : 'none',
    } : {};
    return <Box component="header" ref={headerRef} data-sticky-header data-canvas-reach={raised ? '' : undefined} data-reach-for={raised ? selectedNavId : undefined}
        data-reach-x={raised ? reach?.x : undefined}
        sx={{ position: 'sticky', top: 0, zIndex: 'appBar', bgcolor: roles.bg.frame, color: roles.text.onChrome, [theme.breakpoints.up('md')]: cut }}>
        <Box ref={bar} sx={{ position: 'relative', '--cm-mobile-header': { xs: '1', md: '0' }, display: 'flex', alignItems: 'center', gap: { xs: 1, md: denseNavigation ? 1 : 2 },
            height: { xs: presentationTokens.topBarHeightCompact, sm: presentationTokens.topBarHeight }, px: { xs: 1.5, sm: 2.5, md: denseNavigation ? 1.5 : 3 },
            maxWidth: 1600, mx: 'auto', '&& :focus-visible:not([tabindex="-1"]), && .Mui-focusVisible': focusRingOnChrome,
            // A full count can need more space than the circle. Use the existing compact lockup
            // on phones rather than abbreviating the count or shrinking neighbouring hit targets.
            '@media (max-width:599.95px)': { '&:has([data-wide-header-badge])': { gap: .5,
                '& [data-wordmark]': { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' } } },
            // FE18-HEADER-2026-11-29-r1: the complete signed-in phone header cannot
            // fit its wordmark, bell and 52px account target at 360px. Reuse the
            // existing compact lockup instead of shrinking the account hit area.
            '@media (max-width:389.95px)': { '&:has([data-header-utility]):has([data-account-menu]) [data-wordmark]': {
                position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)',
            } } }}>
            {onMenuToggle && <IconButton aria-label="Toggle navigation" aria-expanded={!!menuOpen} onClick={onMenuToggle}
                sx={{ display: { md: 'none' }, color: roles.text.onChrome, '&:hover': { bgcolor: roles.chrome.raised } }}><PresentationIcon name="menu" /></IconButton>}
            <Box data-brand-slot sx={{ flex: { xs: '1 1 0', md: '0 1 auto' }, minWidth: 44, display: 'flex',
                // Range measurement retains the natural text width while this one-pixel box prevents scroll overflow.
                ...(compactBrand ? { '& [data-wordmark]': { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' } } : {}) }}>
                {brandHref ? <ButtonBase component="a" href={brandHref} aria-label="CodeMastery home"
                    onClick={(event: MouseEvent) => { if (!onBrandSelect || !isPlainClick(event)) return; event.preventDefault(); onBrandSelect(); }}
                    sx={{ borderRadius: `${radius.sm}px`, p: .5, minWidth: 44, minHeight: 44 }}>{brand}</ButtonBase> : brand}
            </Box>
            {navItems.length > 0 && <Box component="nav" aria-label="Main navigation" sx={{ display: { xs: 'none', md: 'flex' }, flex: '1 0 auto', justifyContent: 'center', minWidth: 'max-content' }}>
                <Box component="ul" sx={{ display: 'flex', gap: denseNavigation ? 0 : .5, m: 0, p: 0, listStyle: 'none' }}>
                    {navItems.map((item) => <Box component="li" key={item.id}>
                        <TopNavItem item={item} current={item.id === selectedNavId} iconOnly={(!wide || compactNavigation) && item.id !== selectedNavId && !!item.icon} onSelect={onNavSelect} />
                    </Box>)}
                </Box>
            </Box>}
            {navItems.length === 0 && <Box data-header-spacer sx={{ display: { xs: 'none', md: 'block' }, flex: 1 }} />}
            {search && <Box sx={{ flex: '0 1 320px', minWidth: 0, display: { xs: 'none', md: 'block' } }}>{search}</Box>}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: .5, sm: denseNavigation ? .5 : 1 }, flex: '0 0 auto', minWidth: 0, ml: { xs: 'auto', md: 0 },
                ...(denseNavigation ? { '& [data-account-menu]': { pr: 1 } } : {}) }}>
                {/* DESIGN r15: Theme → page utilities → session actions, in visual and keyboard order. */}
                {desktop && <ThemeControl />}{utilities}{actions}
            </Box>
        </Box>
    </Box>;
}

function TopNavItem({ item, current, iconOnly, onSelect }: { item: NavItem; current: boolean; iconOnly: boolean; onSelect?: (id: string) => void }) {
    const content = <ButtonBase component={item.href ? 'a' : 'button'} href={item.href} data-nav-item data-nav-icon-only={iconOnly || undefined} aria-current={current ? 'page' : undefined}
        onClick={(event: MouseEvent) => {
            // A link is routed in-app only when a handler exists and the click is plain; otherwise the
            // browser follows the href natively (including Cmd/Ctrl-click into a new tab).
            if (!onSelect || (item.href && !isPlainClick(event))) return;
            if (item.href) event.preventDefault();
            onSelect(item.id);
        }}
        sx={{ position: 'relative', height: 44, minWidth: 44, px: iconOnly ? 1.5 : 2, gap: 1, borderRadius: `${radius.pill}px`, fontSize: '0.9375rem', fontWeight: current ? 600 : 500,
            color: current ? roles.text.onChrome : roles.text.onChromeMuted, whiteSpace: 'nowrap', transition: `background-color ${motion.fast}ms, color ${motion.fast}ms`,
            '&:hover': { bgcolor: roles.chrome.raised, color: roles.text.onChrome }, '& svg': { fontSize: 20 } }}>
        {item.icon}
        <Box component="span" data-nav-label className={iconOnly ? 'cm-visually-hidden' : undefined}>{item.label}</Box>
        {item.badge !== undefined && item.badge !== '' && item.badge !== 0 && <Box component="span" data-nav-badge sx={{ minWidth: 20, px: .625, borderRadius: `${radius.pill}px`,
            bgcolor: roles.brand.badge, color: roles.text.onChrome, fontSize: '0.8125rem', fontWeight: 600, lineHeight: '20px', textAlign: 'center' }}>{item.badge}</Box>}
    </ButtonBase>;
    // Keep the control mounted when measurement changes its presentation, preserving focus.
    return <Tooltip describeChild title={iconOnly ? item.label : ''}>{content}</Tooltip>;
}

export interface AccountMenuProps {
    userId?: string;
    displayName: string;
    role: string;
    /** Menu entries (rendered as MenuItem children). Receives a close callback. */
    renderItems: (close: () => void) => ReactNode;
}
/** Monogram account button with a menu. Shows only display name and role (CT16-PROFILE P2). */
export function AccountMenu({ userId, displayName, role, renderItems }: AccountMenuProps) {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    return <>
        <ButtonBase data-account-menu aria-haspopup="menu" aria-expanded={!!anchor} aria-label={`Account menu, ${displayName}, ${role}`}
            onClick={(event) => setAnchor(event.currentTarget)}
            sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: { xs: 52, md: 'min-content' }, flexShrink: { xs: 0, md: 1 }, maxWidth: '100%', height: 52, pl: .75, pr: { xs: .75, md: 1.5 }, borderRadius: `${radius.pill}px`, color: roles.text.onChrome,
                '&:hover, &[aria-expanded="true"]': { bgcolor: roles.chrome.raised } }}>
            <Monogram name={displayName} userId={userId} />
            <Box sx={{ display: { xs: 'none', md: 'block' }, textAlign: 'left', minWidth: 'min-content', maxWidth: 180, flex: '0 1 auto' }}>
                {/* Intrinsic identity width groups short names; the cap ellipsizes long names. */}
                <Typography component="span" sx={{ display: 'block', maxWidth: 180, fontSize: '0.9375rem', fontWeight: 600, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{displayName}</Typography>
                <Typography component="span" sx={{ display: 'block', fontSize: '0.8125rem', fontWeight: 500, color: roles.text.onChromeMuted, lineHeight: 1.3, whiteSpace: 'nowrap' }}>{role}</Typography>
            </Box>
            <PresentationIcon name="chevron-down" sx={{ fontSize: 16, flexShrink: 0, color: roles.text.onChromeMuted, display: { xs: 'none', md: 'block' } }} />
        </ButtonBase>
        <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            slotProps={{ paper: { sx: { minWidth: 220 } } }}>
            {renderItems(() => setAnchor(null))}
        </Menu>
    </>;
}

/** Decorative identity: the adjacent name/control supplies its accessible name. No identifier enters the DOM. */
export function Monogram({ name, userId, size = 40 }: { name: string; userId?: string | null; size?: number }) {
    const text = name.trim().normalize('NFC');
    const first = (value: string) => typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(value)[Symbol.iterator]().next().value?.segment
        : Array.from(value)[0];
    const letter = first((first(text) ?? '?').toUpperCase()) ?? '?';
    const slot = identitySlot(userId);
    return <Box component="span" aria-hidden data-monogram={slot} sx={{ width: size, height: size, borderRadius: '50%', display: 'grid', placeItems: 'center', flexShrink: 0,
        bgcolor: roles.identity[slot], color: roles.identity.text, fontSize: `${size * 0.42 / 16}rem`, lineHeight: 1, fontWeight: 600 }}>{letter}</Box>;
}

export function AccountMenuDivider() { return <Divider sx={{ my: .5 }} />; }

/** Utility button on the frame. `current` marks the page it opens (as the drawer marks its active row). */
export function HeaderIconButton({ label, icon, badge, onClick, href, current = false }: { label: string; icon: PresentationIconName; badge?: number; onClick?: (event: MouseEvent<HTMLElement>) => void; href?: string; current?: boolean }) {
    const name = badge ? `${label}, ${badge} unread` : label;
    // Four or more digits exceed the circle's free corner space. The in-flow badge
    // reserves its actual width; the interactive circle and current/hover state stay 44px.
    const wideBadge = !!badge && String(badge).length >= 4;
    const button = <Tooltip title={label}>
        <IconButton aria-label={name} aria-current={current ? 'page' : undefined} onClick={onClick} {...(href ? { component: 'a', href } : {})}
            sx={{ position: 'relative', flexShrink: 0, gridArea: 'utility', justifySelf: 'center',
                color: roles.text.onChrome, bgcolor: current ? roles.chrome.raised : undefined, '&:hover': { bgcolor: roles.chrome.raised } }}>
            <PresentationIcon name={icon} sx={wideBadge ? { fontSize: 20 } : undefined} />
            {!!badge && !wideBadge && <Box component="span" aria-hidden sx={{ position: 'absolute', top: 0, right: 0, minWidth: 20, height: 20, px: .5, borderRadius: `${radius.pill}px`,
                bgcolor: roles.brand.badge, color: roles.text.onChrome, fontSize: '0.8125rem', fontWeight: 600, lineHeight: '20px', textAlign: 'center', border: `2px solid ${roles.bg.frame}`, boxSizing: 'content-box' }}>{badge}</Box>}
        </IconButton>
    </Tooltip>;
    // Keep the anchor's ancestry stable when an asynchronous count crosses the badge threshold.
    return <Box component="span" data-header-utility data-wide-header-badge={wideBadge ? '' : undefined} sx={{ display: 'inline-grid', gridTemplateAreas: '"utility"', minWidth: 44, height: 44, flexShrink: 0 }}>
        {button}
        {/* Above the glyph, inside reserved horizontal space and the compact bar's height.
            Pointer transparency supplements containment; it is not the overlap fix. */}
        {wideBadge && <Box component="span" aria-hidden sx={{ gridArea: 'utility', alignSelf: 'start', justifySelf: 'end', transform: 'translateY(-8px)', pointerEvents: 'none',
            minWidth: 20, px: .5, borderRadius: `${radius.pill}px`, bgcolor: roles.brand.badge, color: roles.text.onChrome,
            fontSize: '0.8125rem', fontWeight: 600, lineHeight: '16px', whiteSpace: 'nowrap', border: `2px solid ${roles.bg.frame}` }}>{badge}</Box>}
    </Box>;
}
