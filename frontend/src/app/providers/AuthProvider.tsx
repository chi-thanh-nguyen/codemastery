import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { roleStartPath } from '../../routes/routePaths';
import type { RoleStartPath } from '../../routes/routePaths';
import { bindAuthSession } from '../../shared/api/httpClient';
import { ApiError, cancelled, protocolError } from '../../shared/types/apiTypes';
import { endSession, login as apiLogin, refreshSession, registerLearner } from '../../features/auth/api/authApi';
import { accessSessionId, loginDeadline } from '../../features/auth/types/authTypes';
import type { LoginRequest, LoginResponse, PublicUser, RegisterRequest } from '../../features/auth/types/authTypes';

interface Session { user: PublicUser; accessToken: string; expiresAt: number; generation: number; controller: AbortController; signal: AbortSignal; sid: string | null }
export interface AuthContextValue {
    readonly user: PublicUser | null;
    readonly isAuthenticated: boolean;
    readonly generation: number;
    /** Session lifetime only; lets document-memory consumers purge private state synchronously. */
    readonly sessionSignal?: AbortSignal;
    /**
     * True while the provider restores a session from the HttpOnly refresh cookie (ADR014 §7).
     * Route guards wait instead of redirecting; it never authorizes anything.
     */
    readonly restoring: boolean;
    /** Receipt identifies the installed session; consumers recheck before publishing UI. */
    login(payload: LoginRequest, signal?: AbortSignal): Promise<number>;
    register(payload: RegisterRequest, signal?: AbortSignal): Promise<PublicUser>;
    logout(): void;
    isCurrent(generation: number): boolean;
    rememberProfile(leavingSession?: boolean): void;
    /**
     * Post-sign-in destination: the one-use `/profile` return when one was captured (CT16-PROFILE P1),
     * otherwise the role's start page — `/home` for a Learner, `/teach` for an Instructor (CT16.routes),
     * `/admin` for an Administrator when the reporting overview is routed.
     */
    consumeReturn(): '/profile' | RoleStartPath;
    /** Current approved start target, including a pending one-use Profile return; reading never consumes it. */
    readonly startPath: '/profile' | RoleStartPath;
}
export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Renew the access token this long before its expiry; transient failures retry at RETRY_MS. */
export const RENEW_LEAD_MS = 60_000;
/** Floor between proactive renewals for responses with a nearly exhausted budget. */
const MIN_RENEW_DELAY_MS = 30_000;
const RETRY_MS = 10_000;
const REFRESH_TIMEOUT_MS = 15_000;
const LOCK = 'codemastery-auth-session';
const CHANNEL = 'codemastery-auth';
/** Non-secret marker: a sign-out whose server revocation has not been confirmed yet. */
const PENDING_SIGN_OUT = 'codemastery.auth.pendingSignOut';

/**
 * Cookie operations (sign-in, refresh, sign-out) of every document of this origin run one at a
 * time under a Web Lock, so a tab always sends the newest rotated cookie and a late response can
 * never overwrite a newer one. Without Web Locks only this document is serialized.
 */
let documentSessionQueue: Promise<unknown> = Promise.resolve();
function withSessionLock<T>(work: () => Promise<T>): Promise<T> {
    const locks = (globalThis.navigator as Navigator | undefined)?.locks;
    if (locks?.request) return locks.request(LOCK, work) as Promise<T>;
    const operation = documentSessionQueue.then(work, work);
    // A refusal must release the queue without turning into an unhandled rejection.
    documentSessionQueue = operation.catch(() => undefined);
    return operation;
}
let wakeEpoch = 0;
/** A response crossing a known wake may have spent OS sleep outside performance.now. */
async function revalidateAfterWake(work: () => Promise<LoginResponse>, current = () => true, confirmationSignal?: AbortSignal, bindSession = false) {
    const epoch = wakeEpoch;
    const response = await work();
    if (!current()) throw cancelled();
    if (epoch === wakeEpoch) return response;
    // The caller still holds the cookie-operation lock. Confirm once using the
    // newly stored cookie; credentials and business mutations are never replayed.
    const confirmationEpoch = wakeEpoch;
    const confirmed = await refreshSession(confirmationSignal ?? AbortSignal.timeout(REFRESH_TIMEOUT_MS));
    if (!current()) throw cancelled();
    if (confirmationEpoch !== wakeEpoch || bindSession &&
        (response.user.id.toLowerCase() !== confirmed.user.id.toLowerCase() ||
            accessSessionId(response.accessToken) !== accessSessionId(confirmed.accessToken))) throw protocolError();
    return confirmed;
}
let sharedRefresh: Promise<LoginResponse> | null = null;
/** Single flight per document: React StrictMode and concurrent callers share one rotation. */
function coordinatedRefresh() {
    if (!sharedRefresh) {
        const flight: Promise<LoginResponse> = withSessionLock(() => {
            const signal = AbortSignal.timeout(REFRESH_TIMEOUT_MS);
            return revalidateAfterWake(() => refreshSession(signal), () => sharedRefresh === flight, signal);
        }).finally(() => { if (sharedRefresh === flight) sharedRefresh = null; });
        sharedRefresh = flight;
    }
    return sharedRefresh;
}
function pendingSignOut(value?: boolean) {
    try {
        if (value === undefined) return globalThis.localStorage?.getItem(PENDING_SIGN_OUT) === '1';
        if (value) globalThis.localStorage?.setItem(PENDING_SIGN_OUT, '1');
        else globalThis.localStorage?.removeItem(PENDING_SIGN_OUT);
    } catch { /* Storage can be unavailable; the server revocation is still attempted. */ }
    return false;
}
/**
 * Revokes the server session; until confirmed, a later load retries sign-out instead of restoring.
 * The request is time-bounded like refresh: it runs inside the shared Web Lock, and a hung request
 * would otherwise stall every tab's renewal and sign-in.
 */
function serverSignOut() {
    pendingSignOut(true);
    return withSessionLock(() => endSession(AbortSignal.timeout(REFRESH_TIMEOUT_MS)))
        .then(() => { pendingSignOut(false); }, () => undefined);
}
/** The server refused the refresh credential (or answered unusably): the session is over. */
const refused = (error: unknown) => error instanceof ApiError &&
    (error.kind === 'protocol' || error.kind === 'http' && (error.status === 401 || error.status === 403));

/**
 * `refreshSessions` enables the ADR014 hybrid lifecycle: restore on load from the HttpOnly refresh
 * cookie, renew before access-token expiry, server sign-out and cross-tab coordination. Without it
 * the provider keeps the memory-only behavior (used by isolated component tests).
 *
 * `restoreOnLoad` false isolates a document opened at the network-free design preview (CT14, ADR014
 * §7, DESIGN S26/A13): it never restores by itself, neither on load nor when another tab signs in
 * or out, so it sends no session request and installs no session. The value is read once, at mount;
 * a later change cannot start a restore. The isolation ends only when the person signs in
 * explicitly in this document (after leaving the preview for the sign-in page); from then on the
 * document owns a session and follows the normal lifecycle.
 */
export function AuthProvider({ children, refreshSessions = false, restoreOnLoad = true }: { children: ReactNode; refreshSessions?: boolean; restoreOnLoad?: boolean }) {
    const [restoresOnLoad] = useState(restoreOnLoad);
    /** True while this document must not restore or adopt a session on its own (see above). */
    const isolated = useRef(refreshSessions && !restoresOnLoad);
    const [snapshot, setSnapshot] = useState<Session | null>(null);
    const [restoring, setRestoring] = useState(refreshSessions && restoresOnLoad);
    const session = useRef<Session | null>(null), generation = useRef(0), attempt = useRef(0);
    const explicitLogout = useRef(false);
    const alive = useRef(true), returnPath = useRef<'/profile' | null>(null);
    const pending = useRef(new Set<AbortController>()), lastLogin = useRef<AbortController | null>(null);
    const restoreRun = useRef(0), retryTimer = useRef<number | undefined>(undefined), lastWake = useRef(-Infinity);
    const wakePending = useRef<{ generation: number } | null>(null);
    /** Settles when the latest explicit sign-in has finished, whatever its outcome (ADR014 §17, A01). */
    const loginSettled = useRef<Promise<void>>(Promise.resolve());
    const channel = useRef<BroadcastChannel | null>(null);
    const eligible = useCallback(() => session.current && performance.now() < session.current.expiresAt ? session.current : null, []);
    const broadcast = useCallback((type: 'signed-in' | 'signed-out') => { try { channel.current?.postMessage({ type }); } catch { /* closed */ } }, []);
    /**
     * Ends the installed session. `endsIntent` (sign-out here or in another tab, unmount) also cancels
     * a pending explicit sign-in: a newer sign-out wins. Expiry, a current-session 401 or a refused
     * refresh end only the old session and leave a pending sign-in to complete (ADR014 §15, F05).
     */
    const clear = useCallback((explicit = false, endsIntent = explicit) => {
        generation.current++;
        const keep = endsIntent ? null : lastLogin.current;
        if (endsIntent) attempt.current++;
        for (const controller of pending.current) if (controller !== keep) controller.abort();
        pending.current.clear(); if (keep) pending.current.add(keep);
        lastLogin.current = keep;
        session.current?.controller.abort(); session.current = null;
        window.clearTimeout(retryTimer.current);
        explicitLogout.current = explicit;
        if (explicit) returnPath.current = null;
        if (alive.current) setSnapshot(null);
    }, []);
    /**
     * Installs a response. The same user and server session (`sid`) is an in-place rotation that keeps
     * the generation, so mounted pages and their requests stay current; anything else is a replacement.
     */
    const install = useCallback((response: LoginResponse, replace: boolean, keep?: AbortController) => {
        // Preserve the request's monotonic coordinate; wall-clock changes cannot alter it.
        const expiresAt = loginDeadline(response), sid = accessSessionId(response.accessToken);
        const current = session.current;
        if (!replace && current && current.user.id === response.user.id && current.sid === sid) {
            const next = { ...current, user: response.user, accessToken: response.accessToken, expiresAt };
            session.current = next; if (alive.current) setSnapshot(next);
            return next.generation;
        }
        // Installation is atomic, including replacement with the same user UUID.
        generation.current++;
        for (const other of pending.current) if (other !== keep) other.abort();
        session.current?.controller.abort();
        window.clearTimeout(retryTimer.current);
        const lifetime = new AbortController();
        explicitLogout.current = false;
        const next = { user: response.user, accessToken: response.accessToken, expiresAt, generation: generation.current, controller: lifetime, signal: lifetime.signal, sid };
        session.current = next; if (alive.current) setSnapshot(next);
        return next.generation;
    }, []);
    /**
     * Restores (or adopts another tab's) session from the cookie; never redirects while running. Its
     * result is discarded when anything newer happened: an explicit sign-in started (`restoreRun` is
     * advanced and a sign-in is pending), a sign-out (here or broadcast), or another installation.
     */
    const restore = useCallback(async () => {
        // An isolated preview document never asks the server for a session (A13).
        if (isolated.current) return;
        const run = ++restoreRun.current, captured = generation.current;
        const stillCurrent = () => alive.current && run === restoreRun.current && captured === generation.current && !lastLogin.current;
        if (alive.current) setRestoring(true);
        try {
            if (pendingSignOut()) { await serverSignOut(); return; }
            const response = await coordinatedRefresh();
            if (stillCurrent()) install(response, false);
        } catch (error) {
            if (stillCurrent() && session.current && refused(error)) clear();
        } finally {
            if (alive.current && run === restoreRun.current) setRestoring(false);
        }
    }, [clear, install]);
    /**
     * Proactive rotation for the current generation; a refusal ends the session, other failures retry.
     * Renewal is the weakest operation (ADR014 §§15–17, N02/A01): a completed renewal waits until no
     * explicit sign-in is pending, so it can neither replace the session under that sign-in nor abort
     * it, and then decides from the outcome, independent of which finished first. A sign-in that
     * installed a session, a sign-out or an expiry advanced the generation: the result is discarded.
     * A sign-in that overlapped this renewal and left the session in place (failed or cancelled) may
     * have changed the cookie under it, so the session renews again from the current cookie — once
     * per overlapping sign-in, never in a loop.
     */
    const renew = useCallback(async (value: number) => {
        window.clearTimeout(retryTimer.current);
        const startedAttempt = attempt.current;
        let overlapped = !!lastLogin.current;
        try {
            const response = await coordinatedRefresh();
            while (lastLogin.current) { overlapped = true; await loginSettled.current; }
            if (!alive.current || value !== generation.current || !session.current) return;
            if (overlapped || startedAttempt !== attempt.current) { void renew(value); return; }
            install(response, false);
        } catch (error) {
            if (!alive.current || value !== generation.current || !session.current) return;
            if (refused(error)) { clear(); return; }
            if (performance.now() + RETRY_MS < session.current.expiresAt) retryTimer.current = window.setTimeout(() => { void renew(value); }, RETRY_MS);
        }
    }, [clear, install]);
    const expire = useCallback(() => {
        if (!session.current || eligible()) return;
        clear();
        // A sleeping device can wake after expiry: the refresh cookie may still restore the session.
        // Rate-limited so repeated expiry signals cannot loop cookie restoration.
        if (refreshSessions && performance.now() - lastWake.current >= MIN_RENEW_DELAY_MS) { lastWake.current = performance.now(); void restore(); }
    }, [clear, eligible, refreshSessions, restore]);
    const isCurrent = useCallback((value: number) => !!eligible() && generation.current === value, [eligible]);
    useLayoutEffect(() => {
        alive.current = true;
        const unbind = bindAuthSession({
            capture: () => { expire(); return eligible(); }, isCurrent,
            invalidate: (value, accessToken) => {
                if (isCurrent(value) && session.current?.accessToken === accessToken) {
                    const recoveringWake = refreshSessions && wakePending.current?.generation === value;
                    clear();
                    // The server confirmed expiry while wake validation was in flight.
                    // Adopt that same flight as restoration; never replay the refused request.
                    if (recoveringWake) void restore();
                }
            },
        });
        return () => {
            unbind(); alive.current = false;
            clear(true);
        };
    }, [clear, eligible, expire, isCurrent, refreshSessions, restore]);
    useEffect(() => {
        if (!refreshSessions) return;
        // StrictMode re-runs share the in-flight rotation through coordinatedRefresh.
        if (restoresOnLoad) void restore();
        if (typeof BroadcastChannel === 'undefined') return;
        const tabs = new BroadcastChannel(CHANNEL);
        tabs.onmessage = (event: MessageEvent<{ type?: unknown }>) => {
            // Another tab signed out: clear this tab without another server call, and discard any
            // pending restore, so a late refresh response cannot bring the old account back (F04).
            // An isolated document with nothing to end is left untouched.
            if (event.data?.type === 'signed-out') {
                if (isolated.current && !session.current && !lastLogin.current) return;
                restoreRun.current++; clear(false, true);
                if (alive.current) setRestoring(false);
            }
            // Another tab signed in (its sign-in revoked any previous cookie session): adopt it,
            // except in an isolated preview document (A13); restore() checks that too.
            else if (event.data?.type === 'signed-in' && !isolated.current) void restore();
        };
        channel.current = tabs;
        return () => { tabs.close(); if (channel.current === tabs) channel.current = null; };
    }, [clear, refreshSessions, restoresOnLoad, restore]);
    useEffect(() => {
        const wake = () => {
            if (document.visibilityState === 'hidden') return;
            wakeEpoch++;
            expire();
            // Some platforms pause performance.now during OS sleep. Ask the server on
            // resume even when the local budget remains; overlapping wake signals share work.
            const current = eligible();
            if (!refreshSessions || !current || wakePending.current?.generation === current.generation) return;
            const wake = { generation: current.generation };
            wakePending.current = wake;
            void renew(current.generation).finally(() => { if (wakePending.current === wake) wakePending.current = null; });
        };
        window.addEventListener('focus', wake);
        window.addEventListener('pageshow', wake);
        document.addEventListener('visibilitychange', wake);
        const timer = snapshot ? window.setTimeout(expire, Math.max(0, snapshot.expiresAt - performance.now())) : undefined;
        const renewal = snapshot && refreshSessions
            ? window.setTimeout(() => { void renew(snapshot.generation); }, Math.max(MIN_RENEW_DELAY_MS, snapshot.expiresAt - RENEW_LEAD_MS - performance.now()))
            : undefined;
        return () => {
            window.removeEventListener('focus', wake);
            window.removeEventListener('pageshow', wake);
            document.removeEventListener('visibilitychange', wake);
            window.clearTimeout(timer); window.clearTimeout(renewal);
        };
    }, [snapshot, eligible, expire, refreshSessions, renew]);
    const operation = useCallback((signal?: AbortSignal) => {
        const controller = new AbortController();
        const abort = () => controller.abort();
        if (signal?.aborted) controller.abort();
        else signal?.addEventListener('abort', abort, { once: true });
        pending.current.add(controller);
        return { controller, finish: () => { pending.current.delete(controller); signal?.removeEventListener('abort', abort); } };
    }, []);
    /**
     * Explicit sign-in. It supersedes a pending restore (whose result is discarded) and is itself
     * superseded only by a newer sign-in or a sign-out, never by a restore or by the old session
     * ending while it waits for the shared Web Lock (ADR014 §15, F05).
     */
    const login = useCallback(async (payload: LoginRequest, signal?: AbortSignal) => {
        expire();
        const id = ++attempt.current;
        lastLogin.current?.abort();
        const { controller, finish } = operation(signal);
        lastLogin.current = controller;
        let settle!: () => void;
        loginSettled.current = new Promise<void>((done) => { settle = done; });
        if (refreshSessions) { restoreRun.current++; if (alive.current) setRestoring(false); }
        const ownsAttempt = () => alive.current && id === attempt.current;
        const current = () => ownsAttempt() && !controller.signal.aborted;
        let credentialsAccepted = false;
        const exchange = async () => {
            const response = await apiLogin(payload, controller.signal, current);
            credentialsAccepted = true;
            return response;
        };
        try {
            const response = await (refreshSessions
                ? withSessionLock(() => revalidateAfterWake(exchange, current, undefined, true))
                : apiLogin(payload, controller.signal, current));
            expire();
            if (!current()) throw cancelled();
            // A refresh started before this accepted sign-in cannot serve the new session.
            if (refreshSessions) { sharedRefresh = null; wakePending.current = null; }
            const installed = install(response, true, controller);
            // An explicit sign-in in this document ends the preview isolation: it now owns a session.
            isolated.current = false;
            if (refreshSessions) {
                pendingSignOut(false);
                restoreRun.current++; if (alive.current) setRestoring(false);
                broadcast('signed-in');
            }
            return installed;
        } catch (error) {
            // A successful exchange may already have replaced the cookie. If confirmation
            // fails or is cancelled, do not turn that refusal into background sign-in.
            if (refreshSessions && credentialsAccepted && ownsAttempt()) {
                sharedRefresh = null; wakePending.current = null;
                clear(false, false);
            }
            // A failed credential exchange retains the established restoration precedence.
            else if (refreshSessions && current() && !(error instanceof ApiError && error.kind === 'cancelled')) {
                lastLogin.current = null;
                if (!session.current) void restore();
            }
            throw error;
        } finally { finish(); if (lastLogin.current === controller) lastLogin.current = null; settle(); }
    }, [broadcast, clear, expire, install, operation, refreshSessions, restore]);
    const register = useCallback(async (payload: RegisterRequest, signal?: AbortSignal) => {
        expire();
        const captured = generation.current, { controller, finish } = operation(signal);
        const current = () => alive.current && !controller.signal.aborted && captured === generation.current;
        try {
            const user = await registerLearner(payload, controller.signal, current);
            expire(); if (!current()) throw cancelled();
            return user;
        } finally { finish(); }
    }, [expire, operation]);
    const logout = useCallback(() => {
        // The browser state clears at once (offline too); revocation follows and is retried on a later load.
        clear(true);
        if (!refreshSessions) return;
        restoreRun.current++; if (alive.current) setRestoring(false);
        broadcast('signed-out');
        void serverSignOut();
    }, [broadcast, clear, refreshSessions]);
    const value = useMemo<AuthContextValue>(() => ({
        get user() { return eligible()?.user ?? null; },
        get isAuthenticated() { return !!eligible(); },
        get generation() { return generation.current; },
        get sessionSignal() { return eligible()?.signal; },
        restoring,
        get startPath() { return returnPath.current ?? roleStartPath(eligible()?.user.role); },
        login, register, logout, isCurrent,
        rememberProfile: (leavingSession = false) => { if (!leavingSession || !explicitLogout.current) returnPath.current = '/profile'; },
        consumeReturn: () => {
            const path = returnPath.current;
            returnPath.current = null;
            const role = eligible()?.user.role;
            return path ?? roleStartPath(role);
        },
    }), [snapshot, restoring, eligible, login, register, logout, isCurrent]);
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
