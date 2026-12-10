import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { UNSAFE_NavigationContext, useInRouterContext, useLocation, useNavigate, useNavigationType } from 'react-router';
import type { Location } from 'react-router';
import { useShellNavigation } from '../../layouts/DashboardLayout';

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

interface Origin { key: string; pathname: string; search: string; hash: string; distance: number; index?: number }
interface Entry { origin?: Origin; state: Map<string, unknown>; scroll?: number; index?: number }
interface HistoryMemory {
    entry(key: string): Entry;
    has(key: string): boolean;
    describe: DescribePlace;
    /** Whether `pathname` is an application route (so a plain click may open it without a document load). */
    routable(pathname: string): boolean;
    /** The next navigation to `pathname` goes up the hierarchy, so its entry records no origin. */
    markUp(pathname: string): void;
    /** The session this memory belongs to. */
    scope(): string;
    /** The location on screen now (a navigation performed later, such as after a confirmation, checks it). */
    current(): Location | null;
    position(key: string): number | undefined;
    stepping(): boolean;
    claimStep(): boolean;
    active(): boolean;
}
const HistoryMemoryContext = createContext<HistoryMemory | null>(null);

/**
 * The browser's index for the history entry `key`, as React Router records it in `history.state`, when that entry is
 * the current one; otherwise undefined. Missing or invalid indices never authorize a native history step.
 */
function nativeIndex(key: string): number | undefined {
    const state: unknown = window.history.state;
    if (!state || typeof state !== 'object') return undefined;
    const { key: stateKey, idx } = state as { key?: unknown; idx?: unknown };
    return (stateKey ?? 'default') === key && typeof idx === 'number' && Number.isSafeInteger(idx) && idx >= 0 ? idx : undefined;
}

const toTop = () => { if (window.scrollY !== 0) window.scrollTo({ top: 0, behavior: 'instant' }); };

/** How long a history restoration may wait for the page to become tall enough, and to stay settled once it is. */
const RESTORE_LIMIT_MS = 10_000, RESTORE_SETTLE_MS = 600;

/**
 * Re-applies a saved scroll position while the returning page renders (loading states first, then content): as soon
 * as the document is tall enough and again on each resize until it settles. The reader's own scrolling, keys or
 * pointer cancel it, and it gives up after a bound.
 */
function restoreScroll(target: number, done: () => void, element?: HTMLElement, isCurrent = () => true): () => void {
    let settle = 0, active = true;
    const scroller = element ?? document.scrollingElement ?? document.documentElement;
    const cancel = () => {
        if (!active) return;
        active = false;
        observer?.disconnect(); window.clearTimeout(limit); window.clearTimeout(settle);
        for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const) window.removeEventListener(event, cancel, true);
        done();
    };
    const apply = () => {
        if (!isCurrent()) { cancel(); return; }
        if (!active || scroller.scrollHeight - (element ? element.clientHeight : window.innerHeight) < target - 1) return;
        if (Math.abs((element ? element.scrollTop : window.scrollY) - target) > 0.5) {
            if (element) element.scrollTop = target; else window.scrollTo({ top: target, behavior: 'instant' });
        }
        window.clearTimeout(settle); settle = window.setTimeout(cancel, RESTORE_SETTLE_MS);
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply);
    observer?.observe(element?.firstElementChild ?? document.body);
    if (element) observer?.observe(element);
    for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const) window.addEventListener(event, cancel, { capture: true, passive: true });
    const limit = window.setTimeout(cancel, RESTORE_LIMIT_MS);
    apply();
    return cancel;
}

/**
 * Records each history entry's origin, presentation state and scroll position for the current session (`scope`).
 * A new page starts at the top; Back and Forward return to the saved position.
 */
export function NavigationHistoryProvider({ scope, sessionSignal, sessionCurrent = () => true, describe, routable = () => false, children }: { scope: string; sessionSignal?: AbortSignal; sessionCurrent?: () => boolean; describe: DescribePlace; routable?: (pathname: string) => boolean; children: ReactNode }) {
    const location = useLocation(), navigationType = useNavigationType();
    const { navigator } = useContext(UNSAFE_NavigationContext);
    // The pinned router's MemoryRouter exposes its synchronous position; BrowserRouter uses native history.
    // Neither a rendered location nor history.length proves the browser's current position.
    const position = (key: string) => 'index' in navigator && 'location' in navigator
        ? (navigator.location as Location).key === key && typeof navigator.index === 'number' ? navigator.index : undefined
        : nativeIndex(key);
    const entries = useRef(new Map<string, Entry>()), up = useRef<string | null>(null);
    // `recorded` is the last location whose entry was recorded (during render, so the page rendering for it already
    // sees its origin); `painted` is the last one the scroll handling ran for.
    const recorded = useRef<Location | null>(null), painted = useRef<Location | null>(null);
    const paintedScope = useRef(scope), pendingStep = useRef(false), active = useRef(true);
    const owner = useRef(scope), describeRef = useRef(describe), routableRef = useRef(routable);
    const sessionCurrentRef = useRef(sessionCurrent);
    describeRef.current = describe; routableRef.current = routable; sessionCurrentRef.current = sessionCurrent;
    // A different session never sees this one's origins or state: reset before any child reads the memory.
    if (owner.current !== scope) { owner.current = scope; entries.current = new Map(); recorded.current = null; up.current = null; pendingStep.current = false; }
    const restoring = useRef<(() => void) | null>(null);
    const memory = useMemo<HistoryMemory>(() => ({
        entry(key) {
            let entry = entries.current.get(key);
            if (!entry) { entry = { state: new Map() }; entries.current.set(key, entry); }
            return entry;
        },
        has: (key) => entries.current.has(key),
        describe: (pathname) => describeRef.current(pathname),
        routable: (pathname) => routableRef.current(pathname),
        markUp(pathname) { up.current = pathname; },
        scope: () => owner.current,
        current: () => painted.current,
        position,
        stepping: () => pendingStep.current,
        claimStep() { if (pendingStep.current) return false; pendingStep.current = true; return true; },
        active: () => active.current && !sessionSignal?.aborted && sessionCurrentRef.current(),
    // A new value per session, so pages that stay mounted re-render and drop the previous session's state.
    }), [scope]);
    // Native fragment entries can reuse "default" without an index; they cannot inherit an old entry's proof.
    memory.entry(location.key).index = memory.position(location.key);
    if (recorded.current?.key !== location.key) {
        // Recorded once per location (a repeated render finds it recorded); a POP finds its stored entry, or a fresh
        // one after a reload.
        const before = recorded.current, upTarget = up.current;
        recorded.current = location; up.current = null;
        const entry = memory.entry(location.key), index = entry.index;
        if (before && navigationType !== 'POP') {
            const prior = entries.current.get(before.key), moved = before.pathname !== location.pathname;
            // Read before children commit a loading state that can shorten the document. A query entry starts
            // where the reader is looking even if the browser emits no scroll event for the transition.
            if (!moved && paintedScope.current === scope && painted.current?.pathname === location.pathname && !location.hash)
                entry.scroll = restoring.current && prior?.scroll !== undefined ? prior.scroll : window.scrollY;
            // A new entry discards the browser's forward entries: nothing can return to them, so forget them.
            if (navigationType === 'PUSH' && index !== undefined)
                for (const [key, other] of entries.current) if (key !== location.key && other.index !== undefined && other.index >= index) entries.current.delete(key);
            if (navigationType === 'REPLACE') {
                // The replaced entry no longer exists, so nothing may return to it; its origin carries over.
                entries.current.delete(before.key);
                entry.origin = prior?.origin;
                if (!moved && prior) for (const [name, value] of prior.state) if (!entry.state.has(name)) entry.state.set(name, value);
            } else if (upTarget === location.pathname) entry.origin = undefined;
            // A query or fragment change on the same page keeps that page's origin, one step further away.
            else if (!moved) entry.origin = prior?.origin && { ...prior.origin, distance: prior.origin.distance + 1 };
            else entry.origin = { key: before.key, pathname: before.pathname, search: before.search, hash: before.hash, distance: 1, index: prior?.index };
        }
    }
    useLayoutEffect(() => {
        const before = paintedScope.current === scope ? painted.current : null;
        paintedScope.current = scope;
        painted.current = location;
        pendingStep.current = false;
        restoring.current?.();
        const entry = memory.entry(location.key);
        entry.index ??= memory.position(location.key);
        if (!before || before.key === location.key) return;
        const moved = before.pathname !== location.pathname;
        if (navigationType === 'POP' || !moved && !location.hash) {
            // A known entry returns to its position; one from before a reload starts a different page at the top.
            if (entry.scroll !== undefined) restoring.current = restoreScroll(entry.scroll, () => { restoring.current = null; });
            else if (moved) toTop();
        // A fragment target scrolls itself into view (route focus); another page starts at the top.
        } else if (moved && !location.hash) toTop();
    }, [location.key, scope]);
    useLayoutEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    useLayoutEffect(() => {
        const end = () => { restoring.current?.(); entries.current.clear(); up.current = null; };
        sessionSignal?.addEventListener('abort', end, { once: true });
        return () => sessionSignal?.removeEventListener('abort', end);
    }, [sessionSignal]);
    // A session change stops a restoration still running for the previous session's page.
    useLayoutEffect(() => () => restoring.current?.(), [scope]);
    useEffect(() => {
        const manual = 'scrollRestoration' in history ? history.scrollRestoration : undefined;
        // The browser would restore against the previous page before the next one renders.
        if (manual) history.scrollRestoration = 'manual';
        const save = () => { if (memory.active() && !restoring.current && painted.current) memory.entry(painted.current.key).scroll = window.scrollY; };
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
/** In-app navigation: a history step (`step(-2)`) or a new entry (`open(href)`). */
export interface Navigation { step(delta: number): void; open(href: string): void }
/** Resolves application paths only; the base is never navigated to. */
const APP_BASE = 'https://app.invalid';
const samePlace = (href: string, origin: Origin) => {
    const url = new URL(href, APP_BASE);
    return url.pathname === origin.pathname && (!url.search || url.search === origin.search) && (!url.hash || url.hash === origin.hash);
};

/**
 * The entry the current one was opened from, when a history step can still reach it: the entry exists (a replaced
 * one is forgotten) and its verified index is exactly the recorded distance behind the current native entry.
 */
function reachableOrigin(memory: HistoryMemory, location: Location): Origin | undefined {
    const entry = memory.has(location.key) ? memory.entry(location.key) : undefined, origin = entry?.origin;
    if (!origin || !memory.has(origin.key)) return undefined;
    if (entry.index === undefined || origin.index === undefined || entry.index - origin.index !== origin.distance
        || memory.entry(origin.key).index !== origin.index || memory.position(location.key) !== entry.index) return undefined;
    return origin;
}

/**
 * Resolves a back link (DESIGN.md › Navigation semantics). When the page the reader came from is the link's own
 * destination, or (for a contextual return) another place this page may return to, the link takes the history step
 * back to that entry, restoring its state and adding no entry. Otherwise it opens its canonical destination as an
 * upward navigation. Outside the application router the link is native. `go` runs later than the render (after a
 * click or a confirmation): another entry uses the canonical `href`, and a changed session drops the callback.
 */
export function resolveReturn(request: ReturnRequest, memory: HistoryMemory | null, location: Location | null, navigation: Navigation | null): ReturnLink {
    const { label, href } = request;
    if (!navigation || !location || !isAppPath(href)) return { label, href };
    const scope = memory?.scope();
    const live = () => !memory || memory.active() && memory.scope() === scope;
    const open = (target: string) => { if (!live() || memory?.stepping()) return; memory?.markUp(new URL(target, APP_BASE).pathname); navigation.open(target); };
    const origin = memory ? reachableOrigin(memory, location) : undefined;
    const stepTo = (): ReturnLink['go'] => () => {
        if (!live() || memory?.stepping()) return;
        const now = memory?.current();
        if (origin && now?.key === location.key && reachableOrigin(memory!, location)?.key === origin.key) {
            if (memory!.claimStep()) navigation.step(-origin.distance);
        } else open(href);
    };
    if (origin && memory) {
        const target = `${origin.pathname}${origin.search}${origin.hash}`;
        if (samePlace(href, origin)) return { label, href: target, go: stepTo() };
        if (request.contextual && new URL(href, APP_BASE).pathname !== origin.pathname) {
            const place = memory.describe(origin.pathname), here = memory.describe(location.pathname);
            // Never "back" into this page's own subtree, and never across resources (another course).
            if (place && here && !place.lineage.includes(here.lineage[0]) && (!place.scope || !here.scope || place.scope === here.scope)) {
                return { label: place.label, href: target, go: stepTo() };
            }
        }
    }
    return { label, href, go: () => open(href) };
}

function useRouterNavigation() {
    const routed = useInRouterContext();
    // The router context never changes for a mounted component, so these conditional hooks keep their order.
    if (!routed) return null;
    const memory = useContext(HistoryMemoryContext), location = useLocation(), navigate = useNavigate();
    const navigation: Navigation = { step: (delta) => { void navigate(delta); }, open: (href) => { void navigate(href); } };
    return { memory, location, navigation };
}

/**
 * A back link resolved for the current entry. Its `go` is a link activation: a mounted editor with unsaved edits is
 * asked first (the shell navigation guard); callers that confirm on their own pass `onClick` to `PageHeader` instead.
 */
export function useReturnLink(request: ReturnRequest | undefined): ReturnLink | undefined {
    const routed = useRouterNavigation(), shell = useShellNavigation();
    if (!request) return undefined;
    const link = resolveReturn(request, routed?.memory ?? null, routed?.location ?? null, routed?.navigation ?? null);
    const go = link.go;
    return go && shell ? { ...link, go: () => shell.attempt(go) } : link;
}

/**
 * Presentation state kept with the current history entry (a view mode, tab, filter or page number): returning to
 * the entry with Back or Forward restores it; a new entry starts from what is on screen, and a new session from
 * `initial`. Only plain presentation values belong here, never server data, permissions or mutation state.
 */
export function useEntryState<T>(name: string, initial: T | (() => T)): [T, (next: T | ((previous: T) => T)) => void] {
    const routed = useRouterNavigation(), memory = routed?.memory;
    const store = memory?.entry(routed!.location.key).state, scope = memory?.scope();
    const start = () => (typeof initial === 'function' ? (initial as () => T)() : initial);
    const [held, setHeld] = useState(() => ({ store, scope, value: store?.has(name) ? store.get(name) as T : start() }));
    let current = held;
    // A component that stays mounted across entries (the same page reached again, or a direct history jump) takes
    // the state of the entry it returns to, in this very render, so render-time checks see the restored value.
    if (held.store !== store) {
        current = { store, scope, value: store?.has(name) ? store.get(name) as T : held.scope === scope ? held.value : start() };
        setHeld(current);
    }
    const value = current.value;
    useEffect(() => { store?.set(name, value); }, [store, name, value]);
    const set = useCallback((next: T | ((previous: T) => T)) => setHeld((previous) => {
        if (previous.store !== store || previous.scope !== scope || memory && (!memory.active() || memory.scope() !== scope)) return previous;
        return { ...previous, value: typeof next === 'function' ? (next as (previous: T) => T)(previous.value) : next };
    }), [store, scope, memory]);
    return [value, set];
}

/** Native nested scrolling uses the same session/history memory and bounded restoration as the document. */
export function useEntryScroll(name: string, enabled: boolean) {
    const routed = useRouterNavigation(), memory = routed?.memory;
    const store = memory?.entry(routed!.location.key).state;
    const ref = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const element = ref.current;
        if (!element) return;
        element.scrollTop = 0;
        if (!enabled || !store || !memory?.active()) return;
        let restoring = false;
        const target = store.get(name);
        const cancel = typeof target === 'number' && target > 0
            ? (restoring = true, restoreScroll(target, () => { restoring = false; }, element, memory.active)) : undefined;
        const save = () => { if (!restoring && memory.active()) store.set(name, element.scrollTop); };
        element.addEventListener('scroll', save, { passive: true });
        // Layout reflow may already have clamped the DOM offset; retain the last scroll event's value.
        return () => { cancel?.(); element.removeEventListener('scroll', save); };
    }, [store, memory, name, enabled]);
    return ref;
}

/**
 * Navigates to `href` the way a back link does, for workflow returns such as "Back to quizzes" that run after their
 * own unsaved-edit confirmation: a history step when `href` is the page the reader came from, otherwise a new entry
 * going up the hierarchy.
 */
export function useReturnTo(): (href: string) => void {
    const routed = useRouterNavigation();
    const scope = routed?.memory?.scope();
    return (href) => {
        if (routed?.memory && (!routed.memory.active() || routed.memory.scope() !== scope)) return;
        const link = resolveReturn({ label: '', href }, routed?.memory ?? null, routed?.location ?? null, routed?.navigation ?? null);
        if (link.go) link.go(); else window.location.assign(href);
    };
}

/**
 * A click handler for a plain anchor to `href`: a plain primary click on an application route navigates in the
 * application (no document load), after asking a mounted editor with unsaved edits; modified and middle clicks,
 * external links, fragments and other same-origin paths (API, files, assets) stay native.
 */
export function useAppLinkClick(href: string | undefined): ((event: ReactMouseEvent) => void) | undefined {
    const routed = useRouterNavigation(), shell = useShellNavigation();
    if (!routed?.memory || !isAppPath(href) || !routed.memory.routable(new URL(href, APP_BASE).pathname)) return undefined;
    const { navigation } = routed;
    const scope = routed.memory.scope(), key = routed.location.key;
    const go = () => {
        if (routed.memory?.active() && routed.memory.scope() === scope && routed.memory.current()?.key === key) navigation.open(href);
    };
    return (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (shell) shell.attempt(go); else go();
    };
}
