import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { useInRouterContext, useLocation, useNavigate, useNavigationType } from 'react-router';
import type { Location } from 'react-router';

/**
 * In-memory history of this document's own navigations (DESIGN.md › Navigation semantics): for each history entry,
 * the in-app entry it was opened from, its presentation state and its scroll position. Nothing is written to the URL,
 * history state or storage, nothing survives a reload, and a session change clears it. It only chooses between a
 * history step and a new entry; destinations still enforce their own access and read their own data.
 */

/** A same-origin application path ("/courses/1"): never a scheme, a protocol-relative URL or a bare fragment. */
export function isAppPath(href: string | undefined): href is string {
    return !!href && href.startsWith('/') && !href.startsWith('//') && !href.startsWith('/\\');
}

/** What the router layer says about an in-app location a back link may return to. */
export interface ReturnPlace {
    /** The return link's label ("Mastery Map"). */
    label: string;
    /** Route ids from this place up to the root, the place itself first. */
    lineage: readonly string[];
    /** The resource the place belongs to (a course), if any. */
    scope?: string;
}
/** Describes a pathname the current session may return to, or null (unknown, not live for the role, or not returnable). */
export type DescribePlace = (pathname: string) => ReturnPlace | null;

interface Origin { key: string; pathname: string; search: string; hash: string; distance: number }
interface Entry { origin?: Origin; state: Map<string, unknown>; scroll?: number }
interface HistoryMemory {
    entry(key: string): Entry;
    has(key: string): boolean;
    describe: DescribePlace;
    /** The next navigation to `pathname` goes up the hierarchy, so its entry records no origin. */
    markUp(pathname: string): void;
}
const HistoryMemoryContext = createContext<HistoryMemory | null>(null);

const toTop = () => { if (window.scrollY !== 0) window.scrollTo({ top: 0, behavior: 'instant' }); };

/** How long a history restoration may wait for the page to become tall enough, and to stay settled once it is. */
const RESTORE_LIMIT_MS = 10_000, RESTORE_SETTLE_MS = 600;

/**
 * Re-applies a saved scroll position while the returning page renders (loading states first, then content): as soon
 * as the document is tall enough and again on each resize until it settles. The reader's own scrolling, keys or
 * pointer cancel it, and it gives up after a bound.
 */
function restoreScroll(target: number, done: () => void): () => void {
    let settle = 0, active = true;
    const scroller = document.scrollingElement ?? document.documentElement;
    const cancel = () => {
        if (!active) return;
        active = false;
        observer?.disconnect(); window.clearTimeout(limit); window.clearTimeout(settle);
        for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const) window.removeEventListener(event, cancel, true);
        done();
    };
    const apply = () => {
        if (!active || scroller.scrollHeight - window.innerHeight < target - 1) return;
        if (Math.abs(window.scrollY - target) > 0.5) window.scrollTo({ top: target, behavior: 'instant' });
        window.clearTimeout(settle); settle = window.setTimeout(cancel, RESTORE_SETTLE_MS);
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply);
    observer?.observe(document.body);
    for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const) window.addEventListener(event, cancel, { capture: true, passive: true });
    const limit = window.setTimeout(cancel, RESTORE_LIMIT_MS);
    apply();
    return cancel;
}

/**
 * Records each history entry's origin, presentation state and scroll position for the current session (`scope`).
 * A new page starts at the top; Back and Forward return to the saved position.
 */
export function NavigationHistoryProvider({ scope, describe, children }: { scope: string; describe: DescribePlace; children: ReactNode }) {
    const location = useLocation(), navigationType = useNavigationType();
    const entries = useRef(new Map<string, Entry>()), up = useRef<string | null>(null);
    // `recorded` is the last location whose entry was recorded (during render, so the page rendering for it already
    // sees its origin); `painted` is the last one the scroll handling ran for.
    const recorded = useRef<Location | null>(null), painted = useRef<Location | null>(null);
    const owner = useRef(scope), describeRef = useRef(describe);
    describeRef.current = describe;
    // A different session never sees this one's origins or state: reset before any child reads the memory.
    if (owner.current !== scope) { owner.current = scope; entries.current = new Map(); recorded.current = null; up.current = null; }
    const restoring = useRef<(() => void) | null>(null), current = useRef(location.key);
    const memory = useMemo<HistoryMemory>(() => ({
        entry(key) {
            let entry = entries.current.get(key);
            if (!entry) { entry = { state: new Map() }; entries.current.set(key, entry); }
            return entry;
        },
        has: (key) => entries.current.has(key),
        describe: (pathname) => describeRef.current(pathname),
        markUp(pathname) { up.current = pathname; },
    }), []);
    if (recorded.current?.key !== location.key) {
        // Recorded once per location (a repeated render finds it recorded); a POP finds its stored entry, or a fresh
        // one after a reload.
        const before = recorded.current, upTarget = up.current;
        recorded.current = location; up.current = null;
        const entry = memory.entry(location.key);
        if (before && navigationType !== 'POP') {
            const prior = entries.current.get(before.key), moved = before.pathname !== location.pathname;
            if (navigationType === 'REPLACE') {
                // The replaced entry no longer exists, so nothing may return to it; its origin carries over.
                entries.current.delete(before.key);
                entry.origin = prior?.origin;
                if (!moved && prior) for (const [name, value] of prior.state) if (!entry.state.has(name)) entry.state.set(name, value);
            } else if (upTarget === location.pathname) entry.origin = undefined;
            // A query or fragment change on the same page keeps that page's origin, one step further away.
            else if (!moved) entry.origin = prior?.origin && { ...prior.origin, distance: prior.origin.distance + 1 };
            else entry.origin = { key: before.key, pathname: before.pathname, search: before.search, hash: before.hash, distance: 1 };
        }
    }
    useLayoutEffect(() => {
        const before = painted.current;
        painted.current = location; current.current = location.key;
        restoring.current?.();
        if (!before || before.key === location.key) return;
        const moved = before.pathname !== location.pathname, entry = memory.entry(location.key);
        if (navigationType === 'POP') {
            // A known entry returns to its position; one from before a reload starts a different page at the top.
            if (entry.scroll !== undefined) restoring.current = restoreScroll(entry.scroll, () => { restoring.current = null; });
            else if (moved) toTop();
        // A fragment target scrolls itself into view (route focus); another page starts at the top.
        } else if (moved && !location.hash) toTop();
    }, [location.key]);
    useEffect(() => {
        const manual = 'scrollRestoration' in history ? history.scrollRestoration : undefined;
        // The browser would restore against the previous page before the next one renders.
        if (manual) history.scrollRestoration = 'manual';
        const save = () => { if (!restoring.current) memory.entry(current.current).scroll = window.scrollY; };
        window.addEventListener('scroll', save, { passive: true });
        return () => {
            window.removeEventListener('scroll', save);
            restoring.current?.();
            if (manual) history.scrollRestoration = manual;
        };
    }, [memory]);
    return <HistoryMemoryContext.Provider value={memory}>{children}</HistoryMemoryContext.Provider>;
}

export interface ReturnLink {
    label: string;
    href: string;
    /** Navigates in-app; undefined outside a router, where the link navigates natively. */
    go?: () => void;
}
export interface ReturnRequest {
    label: string;
    href: string;
    /** Return to the page the reader came from when that page may be returned to (a contextual return). */
    contextual?: boolean;
}
const samePlace = (href: string, origin: Origin) => {
    const url = new URL(href, 'http://app.invalid');
    return url.pathname === origin.pathname && (!url.search || url.search === origin.search);
};

/**
 * Resolves a back link (DESIGN.md › Navigation semantics). When the page the reader came from is the link's own
 * destination, or (for a contextual return) another place this page may return to, the link takes the history step
 * back to that entry, restoring its state and adding no entry. Otherwise it opens its canonical destination as an
 * upward navigation. Outside the application router the link is native.
 */
export function resolveReturn(request: ReturnRequest, memory: HistoryMemory | null, location: Location | null, navigate: ((to: string | number) => void) | null): ReturnLink {
    const { label, href } = request;
    if (!navigate || !location || !isAppPath(href)) return { label, href };
    const origin = memory?.has(location.key) ? memory.entry(location.key).origin : undefined;
    // The origin entry must still exist (a replaced entry is gone) before a history step may go to it.
    if (origin && memory?.has(origin.key)) {
        const back = () => navigate(-origin.distance);
        if (samePlace(href, origin)) return { label, href, go: back };
        if (request.contextual) {
            const place = memory.describe(origin.pathname), here = memory.describe(location.pathname);
            // Never "back" into this page's own subtree, and never across resources (another course).
            if (place && here && !place.lineage.includes(here.lineage[0]) && (!place.scope || !here.scope || place.scope === here.scope))
                return { label: place.label, href: `${origin.pathname}${origin.search}${origin.hash}`, go: back };
        }
    }
    return { label, href, go: () => { memory?.markUp(new URL(href, 'http://app.invalid').pathname); navigate(href); } };
}

function useRouterNavigation() {
    const routed = useInRouterContext();
    return routed ? { memory: useContext(HistoryMemoryContext), location: useLocation(), navigate: useNavigate() } : null;
}

/** A back link resolved for the current entry; `go` performs it (callers can run their own guard first). */
export function useReturnLink(request: ReturnRequest | undefined): ReturnLink | undefined {
    // The router context never changes for a mounted component, so the conditional hooks above keep their order.
    const routed = useRouterNavigation();
    if (!request) return undefined;
    return resolveReturn(request, routed?.memory ?? null, routed?.location ?? null,
        routed ? (to) => { void (typeof to === 'number' ? routed.navigate(to) : routed.navigate(to)); } : null);
}

/**
 * Presentation state kept with the current history entry (a view mode, tab, filter or page number): returning to
 * the entry with Back or Forward restores it; a new entry starts from `initial`. Only plain presentation values
 * belong here, never server data, permissions or mutation state.
 */
export function useEntryState<T>(name: string, initial: T | (() => T)): [T, (next: T | ((previous: T) => T)) => void] {
    const routed = useRouterNavigation();
    const store = routed?.memory?.entry(routed.location.key).state;
    const [value, setValue] = useState<T>(() => (store?.has(name) ? store.get(name) as T : typeof initial === 'function' ? (initial as () => T)() : initial));
    // A component that stays mounted across entries (the same page reached again, or a direct history jump)
    // takes the state of the entry it returns to; a new entry keeps what is on screen.
    const [owner, setOwner] = useState(store);
    if (owner !== store) { setOwner(store); if (store?.has(name)) setValue(store.get(name) as T); }
    useEffect(() => { store?.set(name, value); }, [store, name, value]);
    const set = useCallback((next: T | ((previous: T) => T)) => setValue(next), []);
    return [value, set];
}

/**
 * Navigates to `href` the way a back link does (for workflow returns such as "Back to quizzes" after a guard): a
 * history step when `href` is the page the reader came from, otherwise a new entry going up the hierarchy.
 */
export function useReturnTo(): (href: string) => void {
    const routed = useRouterNavigation();
    return (href) => {
        const link = resolveReturn({ label: '', href }, routed?.memory ?? null, routed?.location ?? null,
            routed ? (to) => { void (typeof to === 'number' ? routed.navigate(to) : routed.navigate(to)); } : null);
        if (link.go) link.go(); else window.location.assign(href);
    };
}

/**
 * A click handler for a plain anchor to `href`: a plain primary click on an in-app path navigates in the
 * application (no document load); modified and middle clicks, external links and fragments stay native.
 */
export function useAppLinkClick(href: string | undefined): ((event: ReactMouseEvent) => void) | undefined {
    const routed = useRouterNavigation();
    if (!routed || !isAppPath(href)) return undefined;
    return (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); void routed.navigate(href);
    };
}
