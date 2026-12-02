// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appTheme } from '../../../../app/theme/theme';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { ApiError } from '../../../../shared/types/apiTypes';
import { changeAdminUserAccountStatus, changeAdminUserRole, searchAdminUsers } from '../api/adminUserApi';
import type { AdminUser, AdminUserChange } from '../types/userManagementTypes';
import { ProductionUserManagementPage, USER_SEARCH_DELAY_MS, UserManagementPage } from './UserManagementPage';
vi.mock('../api/adminUserApi', () => ({ searchAdminUsers: vi.fn(), changeAdminUserRole: vi.fn(), changeAdminUserAccountStatus: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const actor = '00000000-0000-4000-8000-000000000099', id = '00000000-0000-4000-8000-000000000001';
const row: AdminUser = { userId: id, displayName: 'User <plain>', email: 'synthetic@example.test', role: 'Learner', accountStatus: 'active' };
const self: AdminUser = { ...row, userId: actor, displayName: 'Current Administrator', role: 'Administrator' };
const locked: AdminUser = { ...row, userId: '00000000-0000-4000-8000-000000000002', displayName: 'Locked user', accountStatus: 'locked' };
const page = { content: [row, self, locked], page: 0, size: 20, totalElements: 3, totalPages: 1 };
let root: Root, host: HTMLDivElement, auth: AuthContextValue;
const button = (name: string, scope: ParentNode = document) => [...scope.querySelectorAll<HTMLButtonElement>('button,[role="menuitem"]')].find(b => b.textContent === name || b.getAttribute('aria-label') === name)!;
async function press(name: string, scope?: ParentNode) { const node = button(name, scope); expect(node).toBeTruthy(); await act(async () => node.click()); }
async function render(preview = false) { await act(async () => root.render(<ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}>{preview
    ? <UserManagementPage users={[{ id: 'sample', displayName: 'Sample user', role: 'Learner', status: 'active' }]} onRoleChange={vi.fn()} onLockChange={vi.fn()} showEmail={false} /> : <ProductionUserManagementPage />}</AuthContext.Provider></ThemeProvider>)); }
async function action(name: string) { await press(`Actions for ${row.displayName}`); await press(name); }
beforeEach(() => {
    vi.resetAllMocks(); vi.mocked(searchAdminUsers).mockResolvedValue(page);
    vi.mocked(changeAdminUserRole).mockResolvedValue({ user: { ...row, role: 'Instructor' }, changed: true });
    vi.mocked(changeAdminUserAccountStatus).mockResolvedValue({ user: { ...row, accountStatus: 'locked' }, changed: true });
    auth = { generation: 1, user: { id: actor, displayName: 'Admin', role: 'Administrator' }, isAuthenticated: true, restoring: false, isCurrent: () => true,
        login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/courses', consumeReturn: () => '/courses' };
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); });
describe('FE20 S24 production presentation and isolated preview', () => {
    it('shows decoded English columns, email, status and counts, and omits self modification actions', async () => {
        await render(); expect([...host.querySelectorAll('thead th')].map(h => h.textContent)).toEqual(['Display name', 'Email', 'Role', 'Status', 'Actions']);
        expect(host.textContent).toContain(row.email); expect(host.textContent).toContain('Showing 1–3 of 3 users'); expect(host.querySelector('plain')).toBeNull();
        expect(button('Actions for Current Administrator')).toBeUndefined(); expect(button('View user: Current Administrator')).toBeTruthy();
    });
    it('opens the read-only decoded record side sheet without a detail request and returns focus', async () => {
        await render(); await act(async () => button(`View user: ${row.displayName}`).focus()); await press(`View user: ${row.displayName}`);
        const detail = document.querySelector('[role="dialog"]')!; expect(detail.textContent).toContain('User details'); expect(detail.textContent).toContain(row.email); expect(detail.textContent).toContain(id);
        expect(detail.textContent).not.toMatch(/Password|Created at|Last login/); expect(searchAdminUsers).toHaveBeenCalledTimes(1);
        await press('Close user details'); expect(document.activeElement?.getAttribute('aria-label')).toBe(`View user: ${row.displayName}`);
    });
    it('debounces search once, supports Enter, and clears draft and applied filters', async () => {
        vi.useFakeTimers(); await render(); const input = host.querySelector<HTMLInputElement>('input[aria-label="Search users"]')!;
        await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'C++ %_'); input.dispatchEvent(new Event('input', { bubbles: true })); });
        expect(searchAdminUsers).toHaveBeenCalledTimes(1); await act(async () => vi.advanceTimersByTimeAsync(USER_SEARCH_DELAY_MS));
        expect(searchAdminUsers).toHaveBeenCalledTimes(2); expect(vi.mocked(searchAdminUsers).mock.calls.at(-1)?.[0]?.query).toBe('C++ %_');
        await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); expect(searchAdminUsers).toHaveBeenCalledTimes(2);
        await press('Clear search users'); await act(async () => vi.advanceTimersByTimeAsync(USER_SEARCH_DELAY_MS)); expect(input.value).toBe(''); expect(document.activeElement).toBe(input); expect(searchAdminUsers).toHaveBeenCalledTimes(3);
    });
    it('passes server role/status filters and page selection, and resets them together', async () => {
        vi.mocked(searchAdminUsers).mockResolvedValue({ ...page, totalElements: 21, totalPages: 2 }); await render();
        await press('Go to page 2'); expect(vi.mocked(searchAdminUsers).mock.calls.at(-1)?.[0]?.page).toBe(1);
        await press('Locked', host.querySelector('[aria-label="Account status"]')!); await press('Instructors');
        expect(vi.mocked(searchAdminUsers).mock.calls.at(-1)?.[0]).toMatchObject({ role: 'Instructor', accountStatus: 'locked', page: 0 });
        await press('Clear filters'); expect(vi.mocked(searchAdminUsers).mock.calls.at(-1)?.[0]).toEqual({ query: '', role: undefined, accountStatus: undefined, page: 0 });
    });
    it('presents all three roles and both exact D12-5 consequence sentences without session termination', async () => {
        await render(); await action('Change role'); const dialog = document.querySelector('[role="dialog"]')!;
        expect([...dialog.querySelectorAll('input[type="radio"]')].map(i => (i as HTMLInputElement).value)).toEqual(['Learner', 'Instructor', 'Administrator']);
        await act(async () => (dialog.querySelector('input[value="Instructor"]') as HTMLInputElement).click());
        expect(dialog.textContent).toContain('They get Instructor permissions from their next request.'); expect(dialog.textContent).toContain("Until then, pages for their previous role show an access message.");
        expect(dialog.textContent).toContain('after they reload CodeMastery or sign in again'); expect(dialog.textContent).not.toContain('sessions end');
        await press('Change role', dialog); expect(changeAdminUserRole).toHaveBeenCalledWith(id, 'Instructor', expect.anything()); expect(host.textContent).toContain('Role changed.');
    });
    it.each(['lock', 'unlock'] as const)('uses exact %s consequences and correct status write', async mode => {
        await render(); const target = mode === 'lock' ? row : locked;
        await press(`Actions for ${target.displayName}`); await press(mode === 'lock' ? 'Lock account' : 'Unlock account');
        const dialog = document.querySelector('[role="dialog"]')!;
        expect(dialog.textContent).toContain(mode === 'lock' ? 'Their signed-in sessions end at their next request.' : "Sessions that ended when the account was locked don't resume.");
        if (mode === 'lock') expect(document.activeElement?.textContent).toBe('Cancel');
        await press(mode === 'lock' ? 'Lock account' : 'Unlock account', dialog);
        expect(changeAdminUserAccountStatus).toHaveBeenCalledWith(target.userId, mode === 'lock' ? 'locked' : 'active', expect.anything());
    });
    it('makes Cancel read/write-free and disables every confirmation action while pending', async () => {
        await render(); await action('Lock account'); await press('Cancel'); expect(changeAdminUserAccountStatus).not.toHaveBeenCalled(); expect(searchAdminUsers).toHaveBeenCalledTimes(1);
        const pending = new Promise<AdminUserChange>(() => {}); vi.mocked(changeAdminUserRole).mockReturnValueOnce(pending);
        await action('Change role'); await press('Change role');
        const dialog = document.querySelector('[role="dialog"]')!; expect(button('Change role', dialog).disabled).toBe(true); expect(button('Cancel', dialog).disabled).toBe(true);
        expect([...dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]')].every(r => r.disabled)).toBe(true); expect(dialog.textContent).toContain('Saving change');
    });
    it('keeps unknown feedback and blocks actions until a successful read is explicitly reviewed', async () => {
        await render(); await action('Lock account'); vi.mocked(changeAdminUserAccountStatus).mockRejectedValueOnce(new ApiError('network', 'lost'));
        vi.mocked(searchAdminUsers).mockRejectedValueOnce(new ApiError('network', 'offline')); await press('Lock account');
        expect(host.textContent).toContain('may have completed'); expect(button("I've reviewed current users").disabled).toBe(true); expect(host.textContent).toContain('Users could not be loaded');
        await press('Try again'); expect(host.textContent).toContain('could not be confirmed'); expect(button(`Actions for ${row.displayName}`).disabled).toBe(true);
        await press("I've reviewed current users"); expect(button(`Actions for ${row.displayName}`).disabled).toBe(false); expect(host.textContent).toContain('remains unconfirmed'); expect(changeAdminUserAccountStatus).toHaveBeenCalledTimes(1);
    });
    it('shows loading, empty, read-error and access-refusal states without stale records', async () => {
        vi.mocked(searchAdminUsers).mockReturnValueOnce(new Promise(() => {})); await render(); expect(host.textContent).toContain('Loading users'); expect(host.textContent).not.toContain(row.email);
        vi.mocked(searchAdminUsers).mockResolvedValueOnce({ ...page, content: [], totalElements: 0, totalPages: 0 }); await press('Refresh users'); expect(host.textContent).toContain('No users match');
        vi.mocked(searchAdminUsers).mockRejectedValueOnce(new ApiError('http', 'denied', 403)); await press('Refresh users'); expect(host.textContent).toContain("You don't have access to this page"); expect(host.textContent).not.toContain(row.email); expect(host.querySelector('form')).toBeNull();
    });
    it('keeps fixture preview network-free and functional', async () => {
        await render(true); expect(host.textContent).toContain('Sample user'); await press('Actions for Sample user'); await press('Change role');
        expect(document.querySelector('[role="dialog"]')).not.toBeNull(); expect(searchAdminUsers).not.toHaveBeenCalled(); expect(changeAdminUserRole).not.toHaveBeenCalled(); expect(changeAdminUserAccountStatus).not.toHaveBeenCalled();
    });
});
