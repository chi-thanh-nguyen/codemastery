import { stripInput } from '../../../auth/types/authTypes';
import { request } from '../../../../shared/api/httpClient';
import { decodePage, exactObject, isUuid, validatePage } from '../../../../shared/api/decodePage';
import { ApiError, protocolError } from '../../../../shared/types/apiTypes';
import type { AdminUser, AdminUserPage, AdminUserSearch } from '../types/userManagementTypes';

export interface AdminUserRequestOptions { signal?: AbortSignal; isCurrent?: () => boolean; onForbidden?: () => void }
export function decodeAdminUser(value: unknown): AdminUser {
    const row = exactObject(value, ['userId', 'email', 'displayName', 'role', 'accountStatus']);
    if (!isUuid(row.userId) || typeof row.email !== 'string' || !row.email || typeof row.displayName !== 'string' || !stripInput(row.displayName)
        || [...row.displayName].length > 100 || /[\u0000-\u001f\u007f-\u009f]/.test(row.displayName)
        || !['Learner', 'Instructor', 'Administrator'].includes(row.role as string) || !['active', 'locked'].includes(row.accountStatus as string)) throw protocolError();
    return row as unknown as AdminUser;
}
/** Read-only CT12.rest seam, shared with FE20. No user mutations belong to FE23. */
export function searchAdminUsers({ query = '', role, accountStatus, page = 0, size = 20 }: AdminUserSearch = {}, options: AdminUserRequestOptions = {}): Promise<AdminUserPage> {
    validatePage(page, size);
    if (typeof query !== 'string' || query.includes('\0') || /[\uD800-\uDFFF]/u.test(query)
        || role !== undefined && !['Learner', 'Instructor', 'Administrator'].includes(role)
        || accountStatus !== undefined && !['active', 'locked'].includes(accountStatus)) throw new ApiError('validation', 'Check the user search and filters.');
    const params = new URLSearchParams({ query, page: String(page), size: String(size) });
    if (role !== undefined) params.set('role', role);
    if (accountStatus !== undefined) params.set('accountStatus', accountStatus);
    return request('/admin/users', { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200, query: params, decode: value => {
        const result = decodePage(value, page, size, decodeAdminUser, row => row.userId);
        if (result.content.some(row => role !== undefined && row.role !== role || accountStatus !== undefined && row.accountStatus !== accountStatus)) throw protocolError();
        return result;
    } });
}
