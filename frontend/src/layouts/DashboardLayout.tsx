import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, useMediaQuery, useTheme } from '@mui/material';
import { AppHeader, ThemeControl } from '../shared/components/AppHeader';
import { SidebarNav } from '../shared/components/SidebarNav';
import type { NavItem } from '../shared/components/SidebarNav';
import { presentationTokens, radius, roles } from '../app/theme/theme';
import { useEntryScroll } from '../shared/hooks/useNavigationHistory';

export interface DashboardLayoutProps {
    /** Retained for API compatibility; the wordmark names the product. */
    headerTitle?: string;
    userDisplayName?: string;
    navItems: NavItem[];
    selectedNavId?: string;
    onNavSelect: (id: string) => void;
    /** Page utilities after Theme and before the account menu (for example the notification bell). */
    headerUtilities?: ReactNode;
    /** Session actions right of the Theme button: the account menu, or Sign in and Create account. */
    headerActions?: ReactNode;
    headerSearch?: ReactNode;
    /** Account and utility content repeated at the bottom of the mobile drawer. */
    drawerFooter?: ReactNode;
    /** Optional strip rendered at the top of the canvas (for example the preview's sample-data notice). */
    banner?: ReactNode;
    brandHref?: string;
    onBrandSelect?: () => void;
    children: ReactNode;
}

/**
 * Shell navigation guard (DESIGN.md S19 "Editor navigation and recovery"): the shell's own destinations (primary
 * navigation, the CodeMastery home link and account-menu links) ask the mounted guards before navigating. A guard
 * returns true when it takes over, that is, it shows its own "Leave without saving?" confirmation and calls
 * `proceed` only if the user chooses Leave. Only the most recently registered guard that takes over is asked, so
 * one confirmation appears. This works with the declarative router, which has no blocker API; browser Back and
 * reload are not intercepted here (A15; reload uses `beforeunload`). Sign-out and session end never ask.
 */
export type NavigationGuard = (proceed: () => void) => boolean;
export interface ShellNavigation {
    /** Runs `proceed` unless a guard takes over. */
    attempt(proceed: () => void): void;
    register(guard: NavigationGuard): () => void;
}
export const ShellNavigationContext = createContext<ShellNavigation | null>(null);

/** A stable guard registry for the component that owns the shell's navigation handlers. */
export function useShellNavigationRegistry(): ShellNavigation {
    const guards = useRef<NavigationGuard[]>([]);
    return useMemo(() => ({
        attempt(proceed) {
            for (const guard of [...guards.current].reverse()) if (guard(proceed)) return;
            proceed();
        },
        register(guard) {
            guards.current = [...guards.current, guard];
            return () => { guards.current = guards.current.filter((item) => item !== guard); };
        },
    }), []);
}

/** The surrounding shell's navigation, or null outside a shell. */
export function useShellNavigation() {
    return useContext(ShellNavigationContext);
}

/** Registers `guard` (its latest version) while the calling component is mounted. */
export function useNavigationGuard(guard: NavigationGuard) {
    const shell = useContext(ShellNavigationContext);
    const latest = useRef(guard);
    latest.current = guard;
    useEffect(() => shell?.register((proceed) => latest.current(proceed)), [shell]);
}

const RISE = presentationTokens.reachHeight;

/**
 * Outline of the canvas, which starts `rise` px under the top bar: a band across the top (hidden by the bar
 * except where the bar is cut by the canvas reach), then the visible rounded rectangle whose top corners
 * start exactly at the bar's bottom edge, so they meet it tangentially with no notch.
 */
export function canvasOutlinePath(width: number, height: number, rise: number, top: number, bottom: number): string {
    const w = Math.max(width, top * 2), h = Math.max(height, rise + top + bottom);
    const arc = (r: number, x: number, y: number) => (r > 0 ? `A${r} ${r} 0 0 1 ${x} ${y}` : `L${x} ${y}`);
    return `M${top} 0 H${w - top} V${rise} ${arc(top, w, rise + top)} V${h - bottom} ${arc(bottom, w - bottom, h)} H${bottom} ${arc(bottom, 0, h - bottom)} V${rise + top} ${arc(top, top, rise)} Z`;
}

/** Ink frame + sticky top bar + rounded canvas (DESIGN.md › Layout › Shell). */
export function DashboardLayout({ navItems, selectedNavId, onNavSelect, headerUtilities, headerActions, headerSearch, drawerFooter, banner, brandHref, onBrandSelect, children }: DashboardLayoutProps) {
    const [mobileOpen, setMobileOpen] = useState(false);
    const theme = useTheme();
    const desktop = useMediaQuery(theme.breakpoints.up('md')), inset = useMediaQuery(theme.breakpoints.up('sm'));
    const canvas = useRef<HTMLElement>(null);
    // The canvas reaches up under the bar; its own outline (clip-path) shapes the visible corners. The outline is
    // written to the element in the observer callback, which runs after layout and before paint, so a page whose
    // height changes never paints a frame clipped to the previous height (a state update renders a frame later).
    useLayoutEffect(() => {
        const element = canvas.current;
        if (!element) return;
        const top = inset ? radius.xl : radius.lg, bottom = inset ? radius.xl : 0;
        const update = () => { element.style.clipPath = `path('${canvasOutlinePath(element.offsetWidth, element.offsetHeight, RISE, top, bottom)}')`; };
        update();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(update); observer.observe(element);
        return () => observer.disconnect();
    }, [inset]);
    useEffect(() => {
        if (!desktop || !mobileOpen) return;
        setMobileOpen(false);
        // The mobile trigger becomes hidden at this breakpoint; restore focus to visible content.
        const target = document.querySelector<HTMLElement>('header nav [aria-current="page"]')
            ?? document.getElementById('main-content');
        target?.focus();
    }, [desktop, mobileOpen]);
    return <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', bgcolor: roles.bg.frame }}>
        <Box component="a" className="cm-skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}
            sx={{ position: 'absolute', left: 16, top: -80, zIndex: 'tooltip', px: 2.5, py: 1.5, borderRadius: `${radius.pill}px`, bgcolor: roles.control.onChrome.background, color: roles.control.onChrome.text,
                fontWeight: 600, textDecoration: 'none', '&:focus': { top: 12 } }}>
            Skip to main content
        </Box>
        <AppHeader navItems={navItems} selectedNavId={selectedNavId} onNavSelect={onNavSelect} utilities={headerUtilities} actions={headerActions} search={headerSearch}
            brandHref={brandHref} onBrandSelect={onBrandSelect} onMenuToggle={() => setMobileOpen((open) => !open)} menuOpen={mobileOpen && !desktop} />
        <SidebarNav items={navItems} selectedId={selectedNavId} onSelect={onNavSelect}
            footer={<Box sx={{ display: 'grid', gap: 2 }}><ThemeControl variant="drawer" />{drawerFooter}</Box>}
            mobileOpen={mobileOpen && !desktop} onMobileClose={() => setMobileOpen(false)} />
        <Box component="main" id="main-content" tabIndex={-1} ref={canvas} sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', bgcolor: roles.bg.canvas,
            mx: { xs: 0, sm: `${presentationTokens.canvasInset}px` }, mb: { xs: 0, sm: `${presentationTokens.canvasInset}px` },
            // Starts RISE px under the sticky bar (padding keeps content where it was); the bar's reach opening shows it.
            mt: `-${RISE}px`, pt: `${RISE}px`,
            borderRadius: { xs: `${radius.lg}px ${radius.lg}px 0 0`, sm: `${radius.xl}px` }, overflow: 'clip', width: { xs: '100%', sm: `calc(100% - ${presentationTokens.canvasInset * 2}px)` },
            maxWidth: { xl: 1600 - presentationTokens.canvasInset * 2 }, alignSelf: 'center', boxSizing: 'border-box' }}>
            {banner}
            {children}
        </Box>
    </Box>;
}

export interface PageProps {
    children: ReactNode;
    /** Contextual aside: a fill-150 column at >= 1200 px; stacked after the content below that. */
    aside?: ReactNode;
    asideLabel?: string;
    /**
     * Content column (DESIGN.md › Layout › Width policy): `wide` the workspace (`contentMax`), `reading` the narrow
     * page column for records and results (`narrowWidth`, 960 px; not the Lesson Reader's `readingWidth`), `form`
     * the Form archetype (`formWidth`, 720 px).
     */
    width?: 'wide' | 'reading' | 'form';
    /** Keep the aside content in view while a long main column scrolls (>= 1200 px). */
    stickyAside?: boolean;
    /**
     * Below 1200 px the aside stacks after the content. A page whose content is a centred column narrower than
     * the canvas (the Lesson reader) passes that column's width so the stacked aside shares its edges.
     */
    stackedAsideMaxWidth?: number;
}

/** Horizontal page padding in px per breakpoint (`presentationTokens.pagePadding` in 8 px units). */
const PAGE_PADDING_PX = Object.fromEntries(Object.entries(presentationTokens.pagePadding).map(([key, units]) => [key, units * 8])) as Record<keyof typeof presentationTokens.pagePadding, number>;

/** Page body with the standard padding rhythm and an optional contextual aside. */
export function Page({ children, aside, asideLabel, width = 'wide', stickyAside = true, stackedAsideMaxWidth }: PageProps) {
    const maxWidth = width === 'reading' ? presentationTokens.narrowWidth : width === 'form' ? presentationTokens.formWidth : presentationTokens.contentMax;
    const padding = { px: presentationTokens.pagePadding, pt: { xs: 3, md: 5 }, pb: { xs: 4, md: 6 } };
    // The padded box is capped at the column width plus that breakpoint's padding, so the content is exactly the
    // column width at every breakpoint and children that fill it stay centred with the header.
    const paddedMax = Object.fromEntries(Object.entries(PAGE_PADDING_PX).map(([key, px]) => [key, maxWidth + px * 2]));
    return <Box sx={{ flex: 1, display: 'grid', alignItems: 'stretch',
        // Stacked (< 1200 px), rows keep their content height: stretching them on a short page opened a gap above
        // the aside and padded the aside with empty fill. From 1200 px the single row fills the canvas height.
        alignContent: aside ? { xs: 'start', lg: 'stretch' } : undefined,
        gridTemplateColumns: aside ? { xs: 'minmax(0, 1fr)', lg: `minmax(0, 1fr) ${presentationTokens.asideWidth}px`, xl: `minmax(0, 1fr) ${presentationTokens.asideWidthWide}px` } : 'minmax(0, 1fr)' }}>
        <Box sx={{ ...padding, minWidth: 0, width: '100%', maxWidth: aside ? undefined : paddedMax, mx: aside ? 0 : 'auto', boxSizing: 'border-box',
            ...(aside && width !== 'wide' ? { '& > *': { maxWidth } } : {}) }}>{children}</Box>
        {aside && <Box component="aside" aria-label={asideLabel} sx={{ minWidth: 0, bgcolor: roles.bg.fill, boxSizing: 'border-box', '--cm-link-foreground': roles.accent.linkOnTint,
            px: { xs: 2, sm: 3 }, py: { xs: 3, lg: stickyAside ? 0 : 5 }, mx: { xs: 2, sm: 3, md: 4, lg: 0 }, mb: { xs: 4, lg: 0 },
            ...(stackedAsideMaxWidth ? { justifySelf: { xs: 'center', lg: 'stretch' }, width: { xs: `calc(100% - ${PAGE_PADDING_PX.xs * 2}px)`, sm: `calc(100% - ${PAGE_PADDING_PX.sm * 2}px)`, md: `calc(100% - ${PAGE_PADDING_PX.md * 2}px)`, lg: 'auto' }, maxWidth: { xs: stackedAsideMaxWidth, lg: 'none' } } : {}),
            borderRadius: { xs: `${radius.lg}px`, lg: 0 } }}>
            <AsideContent label={asideLabel} sticky={stickyAside}>{aside}</AsideContent>
        </Box>}
    </Box>;
}

/** The full-height family surface stays on the column; only its viewport-sized content scrolls. */
function AsideContent({ children, label, sticky }: { children: ReactNode; label?: string; sticky: boolean }) {
    const desktop = useMediaQuery(useTheme().breakpoints.up('lg'));
    const [bounded, setBounded] = useState(desktop && sticky);
    const ref = useEntryScroll(`aside-scroll:${label ?? 'context'}`, bounded);
    const [overflow, setOverflow] = useState(false);
    useLayoutEffect(() => {
        const element = ref.current;
        if (!element) return;
        const header = document.querySelector<HTMLElement>('[data-sticky-header]');
        const measure = () => {
            // If a wrapped header leaves less than two control targets, use natural document scrolling.
            const fits = desktop && sticky && innerHeight - (header?.getBoundingClientRect().height ?? 80) - 88 >= 88;
            setBounded(fits);
            setOverflow(fits && element.scrollHeight > element.clientHeight + 1);
        };
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        observer?.observe(element);
        if (element.firstElementChild) observer?.observe(element.firstElementChild);
        if (header) observer?.observe(header);
        window.addEventListener('resize', measure);
        measure();
        return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
    }, [desktop, sticky]);
    return <Box ref={ref} data-contextual-scroll tabIndex={overflow ? 0 : undefined} role={overflow ? 'region' : undefined}
        aria-label={overflow ? `${label ?? 'Contextual'} content` : undefined}
        sx={{ minWidth: 0, p: .5, m: -.5, ...(desktop && sticky ? { py: 5, my: 0 } : {}), ...(bounded ? {
            position: { lg: 'sticky' }, top: { lg: 'calc(var(--cm-sticky-header-clearance, 88px) - 8px)' },
            maxHeight: { lg: 'calc(100dvh - var(--cm-sticky-header-clearance, 88px))' }, boxSizing: 'border-box',
            overflowY: { xs: 'visible', lg: 'auto' }, overscrollBehaviorY: overflow ? 'contain' : 'auto',
            scrollbarWidth: 'thin', scrollbarColor: `${roles.line.strong} transparent`, scrollPaddingBlock: '8px',
        } : {}) }}><Box sx={{ minWidth: 0 }}>{children}</Box></Box>;
}

/** The active selection endpoint in a textarea, including soft wrapping and native internal scrolling. */
function textareaCaretRect(field: HTMLTextAreaElement): { top: number; bottom: number } | null {
    if (!field.clientWidth) return null;
    const css = getComputedStyle(field), mirror = document.createElement('div'), marker = document.createElement('span');
    // A hidden, out-of-flow text mirror lets the browser measure its own line wrapping.
    Object.assign(mirror.style, { position: 'fixed', top: '0', left: '0', visibility: 'hidden', pointerEvents: 'none',
        boxSizing: 'border-box', width: `${field.clientWidth}px`, whiteSpace: 'pre-wrap', overflowWrap: 'break-word' });
    for (const property of ['font', 'letterSpacing', 'wordSpacing', 'textIndent', 'textAlign', 'textTransform', 'direction', 'tabSize',
        'wordBreak', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'] as const) mirror.style[property] = css[property];
    const position = field.selectionDirection === 'backward' ? field.selectionStart : field.selectionEnd;
    mirror.textContent = field.value.slice(0, position);
    marker.textContent = field.value.slice(position) || '.';
    mirror.append(marker); mirror.setAttribute('aria-hidden', 'true'); document.body.append(mirror);
    try {
        const line = marker.getClientRects()[0];
        if (!line) return null;
        const top = field.getBoundingClientRect().top + field.clientTop + line.top - mirror.getBoundingClientRect().top - field.scrollTop;
        return { top, bottom: top + Math.max(line.height, Number.parseFloat(css.lineHeight) || 0) };
    } finally { mirror.remove(); }
}

/**
 * Keeps keyboard focus clear of a sticky bottom action bar (DESIGN.md › Accessibility, WCAG 2.4.11). Native focus
 * scrolling treats a control under a sticky sibling as visible, so a focused control inside the bar's containing
 * block is scrolled above the bar when focus enters it, when the bar resizes (a wrapping status or recovery
 * message), when the window resizes and after editing or moving the active caret. Tall fields keep their top in view on entry, or their active caret
 * when editing further into the text, so clearing the outline never hides an already accessible selection.
 * Returns a callback ref for the bar: listeners exist exactly while the bar is mounted.
 */
export function useStickyBarFocusClearance() {
    return useCallback((bar: HTMLElement | null) => {
        const region = bar?.parentElement;
        if (!bar || !region) return;
        let frame = 0, disposed = false;
        let caretField: HTMLTextAreaElement | null = null;
        const reveal = () => {
            frame = 0;
            const active = document.activeElement;
            // Only keyboard-reachable controls: a route focus target (tabIndex -1 heading) never moves the page.
            if (!(active instanceof HTMLElement) || active.tabIndex < 0 || !region.contains(active) || bar.contains(active)) return;
            // An outlined MUI field: its whole box (label and outline), not only the inner <input>.
            const r = (active.closest('.MuiInputBase-root') ?? active).getBoundingClientRect(), b = bar.getBoundingClientRect();
            // Only a visible bar in the control's column can obscure it.
            if (!r.width || !r.height || !b.width || !b.height || b.bottom <= 0 || b.top >= innerHeight
                || r.right <= b.left || r.left >= b.right) return;
            const header = document.querySelector<HTMLElement>('[data-sticky-header]')?.getBoundingClientRect();
            const top = header && header.bottom > 0 && header.top < innerHeight && r.right > header.left && r.left < header.right
                ? Math.min(innerHeight, header.bottom) + 8 : 8;
            const bottom = Math.min(innerHeight, b.top) - 8;
            // No usable gap: moving the document cannot fit a control between these surfaces.
            if (bottom <= top) return;
            const tall = r.height > bottom - top;
            const caret = tall && active instanceof HTMLTextAreaElement && (active === caretField || active.selectionEnd > 0)
                ? textareaCaretRect(active) : null;
            const target = caret ?? r;
            // Preserve accessible editing positions; only initial tall-field entry aligns the whole box's top.
            const delta = target.top < top || tall && !caret ? target.top - top : Math.max(0, target.bottom - bottom);
            const documentScroller = document.scrollingElement ?? document.documentElement;
            const limit = Math.max(0, documentScroller.scrollHeight - documentScroller.clientHeight);
            const adjustment = Math.max(0, Math.min(limit, window.scrollY + delta)) - window.scrollY;
            // Fractional layout/scroll rounding must not produce repeated subpixel corrections.
            if (Math.abs(adjustment) > 0.5) window.scrollBy({ top: adjustment, behavior: 'instant' });
        };
        // After the browser's own focus scrolling and layout for this change.
        const schedule = () => { if (!disposed && !frame) frame = requestAnimationFrame(reveal); };
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
        observer?.observe(bar);
        // Initial zero-position entry still exposes the label/outline; once editing starts, zero is a real caret too.
        const edit = (event: Event) => {
            const field = event.target;
            if (field instanceof HTMLTextAreaElement && !(event instanceof KeyboardEvent && event.key === 'Tab')) caretField = field;
            if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) schedule();
        };
        const selection = () => {
            const field = document.activeElement;
            if (field instanceof HTMLTextAreaElement && region.contains(field) && field.selectionEnd > 0) caretField = field;
            if ((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && region.contains(field)) schedule();
        };
        const focus = () => { caretField = null; schedule(); };
        region.addEventListener('focusin', focus);
        // Autosizing and moving a caret can obscure it without another focus or bar-resize event.
        region.addEventListener('input', edit);
        region.addEventListener('keyup', edit);
        region.addEventListener('select', edit, true);
        document.addEventListener('selectionchange', selection);
        window.addEventListener('resize', schedule);
        schedule(); // Also reveal retained focus when ResizeObserver is unavailable.
        return () => {
            disposed = true;
            observer?.disconnect(); region.removeEventListener('focusin', focus); window.removeEventListener('resize', schedule);
            region.removeEventListener('input', edit); region.removeEventListener('keyup', edit); region.removeEventListener('select', edit, true);
            document.removeEventListener('selectionchange', selection);
            if (frame) cancelAnimationFrame(frame);
        };
    }, []);
}
