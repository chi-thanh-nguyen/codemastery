// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { ApiError } from '../../../../shared/types/apiTypes';
import { changeAdminUserAccountStatus, changeAdminUserRole, searchAdminUsers } from '../api/adminUserApi';
import type { AdminUser, AdminUserChange, AdminUserPage } from '../types/userManagementTypes';
import { useUserManagement, USER_REQUEST_DEADLINE_MS } from './useUserManagement';
vi.mock('../api/adminUserApi', () => ({ searchAdminUsers: vi.fn(), changeAdminUserRole: vi.fn(), changeAdminUserAccountStatus: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const actor = '00000000-0000-4000-8000-000000000099', id = '00000000-0000-4000-8000-000000000001';
const row: AdminUser = { userId: id, displayName: 'Current user', email: 'synthetic@example.test', role: 'Learner', accountStatus: 'active' };
const page = (patch = {}): AdminUserPage => ({ content: [row], page: 0, size: 20, totalElements: 1, totalPages: 1, ...patch });
const deferred = <T,>() => { let resolve!: (v: T) => void, reject!: (e: unknown) => void; const promise = new Promise<T>((a,b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
let root: Root, host: HTMLDivElement, auth: AuthContextValue, generation: number, output: ReturnType<typeof useUserManagement>;
function Probe() { output = useUserManagement(); return <div>{output.data?.content.map(r => r.displayName)}{output.notice?.message}</div>; }
async function render(strict = false) { await act(async () => root.render(<AuthContext.Provider value={{ ...auth, generation }}>{strict ? <StrictMode><Probe /></StrictMode> : <Probe />}</AuthContext.Provider>)); }
async function select(action: 'role' | 'status' = 'role') { await act(async () => output.select(id, action)); }
beforeEach(() => {
    vi.resetAllMocks(); generation = 1;
    auth = { generation, user: { id: actor, displayName: 'Administrator', role: 'Administrator' }, isAuthenticated: true, restoring: false,
        isCurrent: g => g === generation, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/courses', consumeReturn: () => '/courses' };
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    vi.mocked(searchAdminUsers).mockResolvedValue(page()); vi.mocked(changeAdminUserRole).mockResolvedValue({ user: { ...row, role: 'Instructor' }, changed: true });
    vi.mocked(changeAdminUserAccountStatus).mockResolvedValue({ user: { ...row, accountStatus: 'locked' }, changed: true });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); });
describe('FE20 independent read/write and session ownership', () => {
    it.each(['anonymous', 'restoring', 'Learner', 'Instructor'])('never loads private records for %s', async mode => {
        auth = { ...auth, isAuthenticated: mode === 'Learner' || mode === 'Instructor', restoring: mode === 'restoring', user: mode === 'Learner' || mode === 'Instructor' ? { id: actor, displayName: mode, role: mode } : null };
        await render(); expect(searchAdminUsers).not.toHaveBeenCalled(); expect(output.data).toBeUndefined();
    });
    it('keeps callback identity and bounded requests through response renders and Strict Mode', async () => {
        await render(true); const search = output.search;
        await render(true); expect(output.search).toBe(search); expect(searchAdminUsers).toHaveBeenCalledTimes(1);
        await act(async () => output.search('')); expect(searchAdminUsers).toHaveBeenCalledTimes(1);
        await act(async () => output.search('name')); expect(searchAdminUsers).toHaveBeenCalledTimes(2);
        await render(true); expect(searchAdminUsers).toHaveBeenCalledTimes(2);
    });
    it('passes server search, role, status and pagination and clears all filters', async () => {
        await render(); await act(async () => output.setPage(1)); await act(async () => output.search('email %_'));
        await act(async () => output.roleFilter('Instructor')); await act(async () => output.statusFilter('locked'));
        expect(vi.mocked(searchAdminUsers).mock.calls.at(-1)?.[0]).toEqual({ query: 'email %_', role: 'Instructor', accountStatus: 'locked', page: 0 });
        await act(async () => output.clearFilters()); expect(output.criteria).toEqual({ query: '', role: 'all', accountStatus: 'all', page: 0 });
    });
    it('ignores out-of-order successes and failures; changing filters revokes old actions synchronously', async () => {
        const old = deferred<AdminUserPage>(), middle = deferred<AdminUserPage>();
        vi.mocked(searchAdminUsers).mockReturnValueOnce(old.promise).mockReturnValueOnce(middle.promise);
        await render(); const first = vi.mocked(searchAdminUsers).mock.calls[0][1]!;
        await act(async () => output.search('B')); expect(first.isCurrent?.()).toBe(false); expect(first.signal?.aborted).toBe(true);
        await act(async () => output.statusFilter('active'));
        await act(async () => { old.resolve(page({ content: [{ ...row, displayName: 'Private stale' }] })); middle.reject(new ApiError('network', 'stale')); });
        expect(host.textContent).toBe(row.displayName);
        await act(async () => { output.search('new'); output.select(id, 'role'); }); expect(output.target).toBeNull();
    });
    it('recovers an emptied last page and then an empty collection from server counts', async () => {
        await render(); vi.mocked(searchAdminUsers).mockResolvedValueOnce(page({ page: 3, content: [], totalElements: 21, totalPages: 2 })).mockResolvedValueOnce(page({ page: 1, totalElements: 21, totalPages: 2 }));
        await act(async () => output.setPage(3)); expect(output.criteria.page).toBe(1); expect(output.data?.page).toBe(1);
        vi.mocked(searchAdminUsers).mockResolvedValueOnce(page({ page: 1, content: [], totalElements: 0, totalPages: 0 })).mockResolvedValueOnce(page({ content: [], totalElements: 0, totalPages: 0 }));
        await act(async () => output.reload()); expect(output.criteria.page).toBe(0); expect(output.data?.content).toEqual([]);
    });
    it('uses only the current decoded row for details and rejects own-row modifications', async () => {
        vi.mocked(searchAdminUsers).mockResolvedValue(page({ content: [row, { ...row, userId: actor, displayName: 'Self' }] })); await render();
        await act(async () => output.openDetail(id)); expect(output.detail).toEqual(row);
        await act(async () => output.select(actor, 'role')); expect(output.target).toBeNull(); expect(output.notice?.message).toBe("You can't change your own role or status.");
        await act(async () => output.reload()); expect(output.detail).toBeNull();
    });
    it.each(['role', 'status'] as const)('synchronously gates duplicate %s confirmations and preserves admitted ownership through filter changes', async action => {
        await render(); await select(action); const pending = deferred<AdminUserChange>();
        const api = action === 'role' ? changeAdminUserRole : changeAdminUserAccountStatus; vi.mocked(api).mockReturnValueOnce(pending.promise);
        let operation!: Promise<void>; await act(async () => { operation = output.confirm('Instructor'); void output.confirm('Instructor'); output.cancel(); output.select(id, 'status'); });
        expect(api).toHaveBeenCalledTimes(1); expect(output.target?.action).toBe(action); expect(output.busy).toBe(true);
        const options = vi.mocked(api).mock.calls[0][2]!;
        await act(async () => { output.statusFilter('locked'); output.setPage(1); }); expect(options.signal?.aborted).toBe(false); expect(options.isCurrent?.()).toBe(true); expect(searchAdminUsers).toHaveBeenCalledTimes(1);
        vi.mocked(searchAdminUsers).mockResolvedValueOnce(page({ content: [], page: 1, totalElements: 0, totalPages: 0 })).mockResolvedValueOnce(page({ content: [], totalElements: 0, totalPages: 0 }));
        await act(async () => { pending.resolve({ user: { ...row, role: 'Instructor', accountStatus: 'locked' }, changed: true }); await operation; });
        expect(output.busy).toBe(false); expect(output.target).toBeNull(); expect(output.data?.totalElements).toBe(0); expect(output.criteria.accountStatus).toBe('locked'); expect(api).toHaveBeenCalledTimes(1);
    });
    it('prevents a pre-mutation read from publishing over reconciliation', async () => {
        await render(); await select(); const old = deferred<AdminUserPage>(); vi.mocked(searchAdminUsers).mockReturnValueOnce(old.promise);
        // A read refresh invalidates a previously selected dialog before it can write.
        const staleConfirm = output.confirm; await act(async () => output.reload()); await act(async () => staleConfirm('Instructor')); expect(changeAdminUserRole).not.toHaveBeenCalled();
        await act(async () => { old.resolve(page()); }); await select();
        await act(async () => output.confirm('Instructor')); expect(searchAdminUsers).toHaveBeenCalledTimes(3);
        expect(output.notice?.message).toBe('Role changed.');
    });
    it('does not let an exited dialog handler submit or dismiss a newer confirmation', async () => {
        await render(); await select(); const stale = { confirm: output.confirm, cancel: output.cancel };
        await act(async () => output.cancel()); await select('status'); await act(async () => { stale.cancel(); void stale.confirm('Instructor'); });
        expect(output.target?.action).toBe('status'); expect(changeAdminUserRole).not.toHaveBeenCalled();
    });
    it.each([true, false])('reconciles the complete list after confirmed changed=%s', async changed => {
        await render(); await select(); vi.mocked(changeAdminUserRole).mockResolvedValueOnce({ user: { ...row, role: 'Instructor' }, changed });
        vi.mocked(searchAdminUsers).mockResolvedValueOnce(page({ content: [], totalElements: 0, totalPages: 0 }));
        await act(async () => output.confirm('Instructor')); expect(output.notice?.message).toBe(changed ? 'Role changed.' : 'No change was needed.'); expect(output.data?.content).toEqual([]);
    });
    it.each(['network', 'protocol', 'unknown-outcome', 'cancelled', 'server'] as const)('preserves %s uncertainty across failed reconciliation, filter changes and read-only retries', async kind => {
        await render(); await select(); vi.mocked(changeAdminUserRole).mockRejectedValueOnce(new ApiError(kind === 'server' ? 'http' : kind, 'raw secret', kind === 'server' ? 500 : undefined));
        vi.mocked(searchAdminUsers).mockRejectedValueOnce(new ApiError('network', 'offline'));
        await act(async () => output.confirm('Instructor')); expect(output.unknown).toBe(true); expect(output.canAcknowledge).toBe(false); expect(output.notice?.message).toContain('could not be confirmed'); expect(output.notice?.message).not.toContain('secret');
        await act(async () => { output.select(id, 'role'); void output.confirm('Instructor'); output.acknowledge(); }); expect(changeAdminUserRole).toHaveBeenCalledTimes(1); expect(output.unknown).toBe(true);
        await act(async () => output.statusFilter('locked')); expect(output.unknown).toBe(true); expect(output.data).toBeDefined();
        await act(async () => output.select(id, 'role')); expect(output.target).toBeNull();
        await act(async () => output.reload()); expect(output.canAcknowledge).toBe(true); expect(output.notice?.severity).toBe('warning');
        await act(async () => output.acknowledge()); expect(output.unknown).toBe(false); expect(output.notice?.message).toContain('remains unconfirmed'); expect(changeAdminUserRole).toHaveBeenCalledTimes(1);
        await select(); expect(output.target).not.toBeNull(); expect(changeAdminUserRole).toHaveBeenCalledTimes(1);
    });
    it.each([['self', "You can't change your own role or status."], ['last', 'CodeMastery needs at least one active Administrator.'], ['other', 'Unrecognized private conflict']])('distinguishes %s refusal and reconciles', async (_type, detail) => {
        await render(); await select(); vi.mocked(changeAdminUserRole).mockRejectedValueOnce(new ApiError('http', 'conflict', 409, { type: 'about:blank', title: 'Conflict', status: 409, detail, instance: `/api/admin/users/${id}/role` }));
        await act(async () => output.confirm('Instructor')); expect(output.unknown).toBe(false); expect(output.notice?.message).toBe(detail.includes('private') ? 'The change was refused. Review the refreshed users before trying again.' : detail); expect(searchAdminUsers).toHaveBeenCalledTimes(2);
    });
    it.each(['read', 'write'])('withdraws all private data/actions on authoritative %s 403 while keeping Auth session', async side => {
        if (side === 'read') vi.mocked(searchAdminUsers).mockRejectedValueOnce(new ApiError('http', 'denied', 403));
        await render(); if (side === 'write') { await select(); vi.mocked(changeAdminUserRole).mockRejectedValueOnce(new ApiError('http', 'denied', 403)); await act(async () => output.confirm('Instructor')); }
        expect(output.denied).toBe(true); expect(output.data).toBeUndefined(); expect(output.detail).toBeNull(); expect(output.target).toBeNull(); expect(auth.logout).not.toHaveBeenCalled();
        await act(async () => output.reload()); expect(searchAdminUsers).toHaveBeenCalledTimes(1);
    });
    it('leaves current 401 invalidation to transport; old-bearer 401 does not clear the renewed session', async () => {
        await render(); await select(); vi.mocked(changeAdminUserRole).mockRejectedValueOnce(new ApiError('http', 'unauthorized', 401)); await act(async () => output.confirm('Instructor'));
        expect(auth.logout).not.toHaveBeenCalled(); expect(output.notice?.message).toContain('not authorized'); expect(output.data).toBeDefined();
    });
    it.each(['success', 'failure'] as const)('rejects late %s from a replaced session and clears private state', async outcome => {
        await render(); await select(); const old = deferred<AdminUserChange>(); vi.mocked(changeAdminUserRole).mockReturnValueOnce(old.promise);
        let operation!: Promise<void>; await act(async () => { operation = output.confirm('Instructor'); });
        const oldOptions = vi.mocked(changeAdminUserRole).mock.calls[0][2]!;
        generation = 2; vi.mocked(searchAdminUsers).mockResolvedValueOnce(page({ content: [], totalElements: 0, totalPages: 0 })); await render();
        await act(async () => { outcome === 'success' ? old.resolve({ user: row, changed: true }) : old.reject(new ApiError('http', 'denied', 403)); await operation; });
        expect(oldOptions.isCurrent?.()).toBe(false); expect(oldOptions.signal?.aborted).toBe(true); expect(output.data?.content).toEqual([]); expect(output.notice).toBeNull(); expect(output.denied).toBe(false); expect(output.unknown).toBe(false);
    });
    it('times out a stalled write as unknown, reconciles with GET and never replays', async () => {
        vi.useFakeTimers(); await render(); await select(); vi.mocked(changeAdminUserRole).mockReturnValueOnce(new Promise(() => {}));
        await act(async () => { void output.confirm('Instructor'); }); await act(async () => vi.advanceTimersByTimeAsync(USER_REQUEST_DEADLINE_MS));
        expect(output.unknown).toBe(true); expect(output.busy).toBe(false); expect(changeAdminUserRole).toHaveBeenCalledTimes(1); expect(searchAdminUsers).toHaveBeenCalledTimes(2);
    });
    it('retains a private-data-free departure receipt and forces a post-deadline entry read before review', async () => {
        vi.useFakeTimers(); await render(); await select(); vi.mocked(changeAdminUserRole).mockReturnValueOnce(new Promise(() => {}));
        await act(async () => { void output.confirm('Instructor'); });
        await act(async () => root.render(<div>Other route</div>)); await render();
        expect(output.unknown).toBe(true); expect(output.canAcknowledge).toBe(false); await act(async () => output.acknowledge()); expect(output.unknown).toBe(true);
        await act(async () => vi.advanceTimersByTimeAsync(USER_REQUEST_DEADLINE_MS)); expect(output.canAcknowledge).toBe(true);
        await act(async () => output.acknowledge()); expect(output.unknown).toBe(false); expect(changeAdminUserRole).toHaveBeenCalledTimes(1);
    });
});
