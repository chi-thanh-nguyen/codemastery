import { request } from '../../../../shared/api/httpClient';
import { ApiError, isRecord, protocolError } from '../../../../shared/types/apiTypes';
import { stripInput } from '../../../auth/types/authTypes';
import type { AdminUser, AdminUserChange, AdminUserPage, AdminUserSearch, AdminRoleWrite, AdminAccountStatusWrite } from '../types/userManagementTypes';

export interface AdminUserRequestOptions { signal?: AbortSignal; isCurrent?: () => boolean; onForbidden?: () => void }
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const natural = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const roles = ['Learner', 'Instructor', 'Administrator'];
const statuses = ['active', 'locked'];
function exact(value: unknown, keys: string[]): Record<string, unknown> {
    if (!isRecord(value) || Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) throw protocolError();
    return value;
}
export function decodeAdminUser(value: unknown): AdminUser {
    const row = exact(value, ['userId', 'email', 'displayName', 'role', 'accountStatus']);
    if (!uuid(row.userId) || typeof row.email !== 'string' || row.email.length === 0 || typeof row.displayName !== 'string' || !stripInput(row.displayName)
        || [...row.displayName].length > 100 || /[\u0000-\u001f\u007f-\u009f]/.test(row.displayName)
        || !roles.includes(row.role as string) || !statuses.includes(row.accountStatus as string)) throw protocolError();
    return { ...row } as unknown as AdminUser;
}
/** CT12.user/rest: the server owns filtering, counts, ordering and page membership. */
export function searchAdminUsers({ query = '', role, accountStatus, page = 0, size = 20 }: AdminUserSearch = {}, options: AdminUserRequestOptions = {}): Promise<AdminUserPage> {
    if (typeof query !== 'string' || query.includes('\0') || /[\uD800-\uDFFF]/u.test(query) || !natural(page) || page > 2147483647
        || !natural(size) || size < 1 || size > 100 || role !== undefined && !roles.includes(role) || accountStatus !== undefined && !statuses.includes(accountStatus)) {
        throw new ApiError('validation', 'Check the user search, filters and page.');
    }
    const params = new URLSearchParams({ query, page: String(page), size: String(size) });
    if (role !== undefined) params.set('role', role);
    if (accountStatus !== undefined) params.set('accountStatus', accountStatus);
    return request('/admin/users', { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200, query: params, decode: value => {
        const result = exact(value, ['content', 'page', 'size', 'totalElements', 'totalPages']);
        if (!Array.isArray(result.content) || result.page !== page || result.size !== size || !natural(result.totalElements) || !natural(result.totalPages)
            || result.totalPages !== Math.ceil(result.totalElements / size)
            || result.content.length !== Math.min(size, Math.max(0, result.totalElements - page * size))) throw protocolError();
        const content = result.content.map(decodeAdminUser);
        if (new Set(content.map(row => row.userId.toLowerCase())).size !== content.length
            || role !== undefined && content.some(row => row.role !== role)
            || accountStatus !== undefined && content.some(row => row.accountStatus !== accountStatus)) throw protocolError();
        return { content, page, size, totalElements: result.totalElements, totalPages: result.totalPages };
    } });
}
function change(userId: string, body: AdminRoleWrite | AdminAccountStatusWrite, options: AdminUserRequestOptions): Promise<AdminUserChange> {
    const roleChange = 'role' in body;
    if (!uuid(userId) || !(roleChange ? roles.includes(body.role) : statuses.includes(body.accountStatus))) throw new ApiError('validation', 'Invalid user change.');
    return request(`/admin/users/${encodeURIComponent(userId)}/${roleChange ? 'role' : 'account-status'}`, {
        ...options, method: 'PUT', auth: 'authenticated', expectedStatus: 200, body, decode: value => {
            const result = exact(value, ['user', 'changed']), user = decodeAdminUser(result.user);
            if (typeof result.changed !== 'boolean' || user.userId.toLowerCase() !== userId.toLowerCase()
                || (roleChange ? user.role !== body.role : user.accountStatus !== body.accountStatus)) throw protocolError();
            return { user, changed: result.changed };
        },
    });
}
export const changeAdminUserRole = (userId: string, role: AdminRoleWrite['role'], options: AdminUserRequestOptions = {}) => change(userId, { role }, options);
export const changeAdminUserAccountStatus = (userId: string, accountStatus: AdminAccountStatusWrite['accountStatus'], options: AdminUserRequestOptions = {}) => change(userId, { accountStatus }, options);
