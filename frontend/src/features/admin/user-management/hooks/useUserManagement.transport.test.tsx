// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { bindAuthSession } from '../../../../shared/api/httpClient';
import type { HttpSession } from '../../../../shared/api/httpClient';
import { useUserManagement, USER_REQUEST_DEADLINE_MS } from './useUserManagement';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const actor = '00000000-0000-4000-8000-000000000099', id = '00000000-0000-4000-8000-000000000001';
const row = { userId: id, displayName: 'Private target', email: 'synthetic@example.test', role: 'Learner', accountStatus: 'active' };
const page = (content = [row]) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: content.length ? 1 : 0 });
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
const deferred = <T,>() => { let resolve!: (v: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; };
let root: Root, host: HTMLDivElement, auth: AuthContextValue, session: HttpSession | null;
let output: ReturnType<typeof useUserManagement>, fetcher: ReturnType<typeof vi.fn>, invalidate: ReturnType<typeof vi.fn<(generation: number, accessToken: string) => void>>, unbind: () => void;
function Probe() { output = useUserManagement(); return <div>{output.data?.content.map(r => r.displayName)}{output.notice?.message}</div>; }
async function render() { await act(async () => root.render(<AuthContext.Provider value={auth}><Probe /></AuthContext.Provider>)); }
async function startWrite() { await act(async () => output.select(id, 'role')); await act(async () => { void output.confirm('Instructor'); }); }
beforeEach(() => {
    vi.stubEnv('VITE_API_BASE_URL', '/api');
    session = { generation: 1, accessToken: 'synthetic-old', expiresAt: Date.now() + 900000 };
    invalidate = vi.fn((g: number, bearer: string) => { if (session?.generation === g && session.accessToken === bearer) session = null; });
    unbind = bindAuthSession({ capture: () => session, isCurrent: g => session?.generation === g, invalidate });
    auth = { generation: 1, user: { id: actor, displayName: 'Administrator', role: 'Administrator' }, isAuthenticated: true, restoring: false,
        isCurrent: g => session?.generation === g, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/courses', consumeReturn: () => '/courses' };
    fetcher = vi.fn().mockImplementation(async () => json(page())); vi.stubGlobal('fetch', fetcher);
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); unbind(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });
it.each(['superseded read', 'write admission', 'deadline'] as const)('honors same-session 403 headers after %s even when fetch ignores abort', async boundary => {
    await render(); const old = deferred<Response>();
    if (boundary === 'write admission') { fetcher.mockReturnValueOnce(old.promise); await startWrite(); }
    else {
        if (boundary === 'deadline') vi.useFakeTimers();
        fetcher.mockReturnValueOnce(old.promise); await act(async () => output.reload());
        if (boundary === 'deadline') await act(async () => vi.advanceTimersByTimeAsync(USER_REQUEST_DEADLINE_MS));
        else await act(async () => output.search('new'));
    }
    await act(async () => old.resolve(json({}, 403)));
    expect(output.denied).toBe(true); expect(output.data).toBeUndefined(); expect(output.target).toBeNull(); expect(output.notice).toBeNull();
    expect(session?.generation).toBe(1); expect(invalidate).not.toHaveBeenCalled();
});
it.each(['read', 'write'] as const)('withdraws %s 403 at headers without waiting for an untrusted body', async kind => {
    await render(); const response = new Response('{}', { status: 403, headers: { 'Content-Type': 'application/problem+json' } }); vi.spyOn(response, 'json').mockReturnValue(new Promise(() => {})); fetcher.mockResolvedValueOnce(response);
    if (kind === 'read') await act(async () => output.reload()); else await startWrite();
    expect(output.denied).toBe(true); expect(output.data).toBeUndefined(); expect(output.target).toBeNull();
});
it.each([false, true])('current-bearer 401 survives read supersession; renewed bearer=%s stays installed', async renewed => {
    await render(); const old = deferred<Response>(); fetcher.mockReturnValueOnce(old.promise); await act(async () => output.reload());
    await act(async () => output.search('new')); if (renewed) session = { ...session!, accessToken: 'synthetic-renewed' };
    await act(async () => old.resolve(json({}, 401)));
    expect(invalidate).toHaveBeenCalledWith(1, 'synthetic-old'); expect(session?.accessToken ?? null).toBe(renewed ? 'synthetic-renewed' : null);
});
it.each([401, 403])('a replaced generation never consumes old authorization refusal %s', async status => {
    await render(); const old = deferred<Response>(); fetcher.mockReturnValueOnce(old.promise); await act(async () => output.reload());
    session = { ...session!, generation: 2, accessToken: 'replacement' }; auth = { ...auth, generation: 2 }; await render();
    await act(async () => old.resolve(json({}, status))); expect(output.denied).toBe(false); expect(output.data?.content).toEqual([row]); expect(invalidate).not.toHaveBeenCalled();
});
it('requires a post-departure-floor snapshot even before an overdue timer is serviced', async () => {
    vi.useFakeTimers(); await render(); fetcher.mockReturnValueOnce(new Promise(() => {})); await startWrite();
    await act(async () => root.render(<div>Other route</div>)); await render(); expect(output.canAcknowledge).toBe(false);
    vi.setSystemTime(Date.now() + USER_REQUEST_DEADLINE_MS + 1);
    await act(async () => output.acknowledge()); expect(output.unknown).toBe(true);
    await act(async () => vi.advanceTimersByTimeAsync(USER_REQUEST_DEADLINE_MS)); expect(output.canAcknowledge).toBe(true);
});
it('a pre-commit GET and explicit acknowledgment never prove a timed-out transaction terminal', async () => {
    vi.useFakeTimers(); await render(); const old = deferred<Response>(); let stored = row;
    fetcher.mockImplementation(async (_url: string, options: RequestInit) => options.method === 'PUT' ? old.promise : json(page([stored])));
    await startWrite(); await act(async () => vi.advanceTimersByTimeAsync(USER_REQUEST_DEADLINE_MS));
    expect(output.unknown).toBe(true); expect(output.data?.content[0].role).toBe('Learner'); await act(async () => output.acknowledge());
    expect(output.notice?.message).toContain('remains unconfirmed');
    stored = { ...row, role: 'Instructor' }; await act(async () => old.resolve(json({ user: stored, changed: true })));
    expect(output.data?.content[0].role).toBe('Learner'); expect(output.notice?.message).not.toBe('Role changed.');
    await act(async () => output.reload()); expect(output.data?.content[0].role).toBe('Instructor');
    expect(fetcher.mock.calls.filter(([, o]) => o.method === 'PUT')).toHaveLength(1);
});
it.each(['same target', 'unrelated target'] as const)('records the ordering limit after an excluded-row recovery and new intent for %s', async selection => {
    vi.useFakeTimers(); await render(); const first = deferred<Response>();
    let stored = { ...row }, puts = 0;
    const other = { ...row, userId: '00000000-0000-4000-8000-000000000002', displayName: 'Other target' };
    fetcher.mockImplementation(async (url: string, options: RequestInit) => {
        if (options.method === 'PUT') {
            if (++puts === 1) return first.promise;
            const target = url.includes(other.userId) ? other : stored;
            Object.assign(target, JSON.parse(options.body as string)); return json({ user: target, changed: true });
        }
        return json(page(new URL(url).searchParams.get('query') === 'exclude' ? [other] : [stored, other]));
    });
    await startWrite(); await act(async () => output.search('exclude'));
    await act(async () => vi.advanceTimersByTimeAsync(USER_REQUEST_DEADLINE_MS));
    expect(output.data?.content.map(r => r.userId)).toEqual([other.userId]);
    await act(async () => output.acknowledge()); expect(output.notice?.message).toContain('remains unconfirmed');
    if (selection === 'same target') await act(async () => output.search(''));
    await act(async () => output.select(selection === 'same target' ? id : other.userId, 'role'));
    await act(async () => output.confirm('Administrator')); expect(puts).toBe(2);
    // Independent server settlement: no response/GET/deadline can impose dispatch ordering.
    stored = { ...stored, role: 'Instructor' }; await act(async () => first.resolve(json({ user: stored, changed: true })));
    await act(async () => output.search('')); await act(async () => output.reload());
    expect(output.data?.content.find(r => r.userId === id)?.role).toBe('Instructor'); expect(puts).toBe(2);
});
it('keeps uncertainty across a stalled reconciliation and repeated departures without extending its floor', async () => {
    vi.useFakeTimers(); await render(); fetcher.mockReturnValueOnce(new Promise(() => {})); await startWrite();
    await act(async () => root.render(<div>Other route</div>)); await render();
    await act(async () => vi.advanceTimersByTimeAsync(USER_REQUEST_DEADLINE_MS / 2));
    await act(async () => root.render(<div>Other route again</div>)); await render();
    fetcher.mockReturnValueOnce(new Promise(() => {}));
    await act(async () => vi.advanceTimersByTimeAsync(USER_REQUEST_DEADLINE_MS / 2));
    expect(output.unknown).toBe(true); expect(output.canAcknowledge).toBe(false);
    await act(async () => vi.advanceTimersByTimeAsync(USER_REQUEST_DEADLINE_MS)); expect(output.error?.kind).toBe('network');
    await act(async () => output.reload()); expect(output.canAcknowledge).toBe(true);
    await act(async () => root.render(<div>Depart after deadline</div>)); await render(); expect(output.unknown).toBe(true);
    await act(async () => output.acknowledge()); expect(output.unknown).toBe(false);
});
it('withdraws access during uncertain recovery and discards the receipt for a replacement session', async () => {
    vi.useFakeTimers(); await render(); fetcher.mockReturnValueOnce(new Promise(() => {})); await startWrite();
    await act(async () => vi.advanceTimersByTimeAsync(USER_REQUEST_DEADLINE_MS)); expect(output.unknown).toBe(true);
    fetcher.mockResolvedValueOnce(json({}, 403)); await act(async () => output.reload());
    expect(output.denied).toBe(true); expect(output.data).toBeUndefined(); expect(output.notice).toBeNull();
    session = { ...session!, generation: 2, accessToken: 'replacement' }; auth = { ...auth, generation: 2 }; await render();
    expect(output.denied).toBe(false); expect(output.unknown).toBe(false); expect(output.data).toBeDefined();
});
it('server commit with response loss remains unknown until read review, without replay', async () => {
    await render(); let stored = { ...row };
    fetcher.mockImplementation(async (_url: string, options: RequestInit) => {
        if (options.method === 'PUT') { stored = { ...row, role: 'Instructor' }; throw new TypeError('response lost'); }
        return json(page([stored]));
    });
    await startWrite(); expect(output.unknown).toBe(true); expect(output.data?.content[0].role).toBe('Instructor');
    expect(output.notice?.severity).toBe('warning'); await act(async () => output.acknowledge());
    expect(output.notice?.message).toContain('remains unconfirmed'); expect(fetcher.mock.calls.filter(([, o]) => o.method === 'PUT')).toHaveLength(1);
});
