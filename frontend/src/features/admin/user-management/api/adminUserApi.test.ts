import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient, request } from '../../../../shared/api/httpClient';
import type { HttpSend } from '../../../../shared/api/httpClient';
import { ApiError } from '../../../../shared/types/apiTypes';
import { changeAdminUserAccountStatus, changeAdminUserRole, decodeAdminUser, searchAdminUsers } from './adminUserApi';
vi.mock('../../../../shared/api/httpClient', async original => ({ ...await original<typeof import('../../../../shared/api/httpClient')>(), request: vi.fn() }));
const id = 'a0000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002';
const row = (patch = {}) => ({ userId: id, email: 'synthetic@example.test', displayName: 'User <plain>', role: 'Learner', accountStatus: 'active', ...patch });
const page = (patch = {}) => ({ content: [row()], page: 0, size: 20, totalElements: 1, totalPages: 1, ...patch });
const json = (value: unknown, status = 200, media = 'application/json') => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': media } });
let fetcher: ReturnType<typeof vi.fn>, active: boolean, invalidate: ReturnType<typeof vi.fn<(generation: number, accessToken: string) => void>>;
beforeEach(() => {
    active = true; invalidate = vi.fn((_generation: number, _accessToken: string) => { active = false; }); fetcher = vi.fn().mockResolvedValue(json(page())); vi.stubGlobal('fetch', fetcher);
    vi.mocked(request).mockImplementation(createHttpClient('/api', { capture: () => active ? { generation: 1, accessToken: 'synthetic', expiresAt: performance.now() + 900000 } : null,
        isCurrent: g => active && g === 1, invalidate }, 'http://localhost') as HttpSend);
});
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
describe('FE20 CT12 operations through the actual shared transport', () => {
    it('uses lossless server search, role/status/page filters, bearer and no-store', async () => {
        const query = ' C++ %_ & 日本語 😀 ';
        await searchAdminUsers({ query, role: 'Learner', accountStatus: 'active' });
        const [url, init] = fetcher.mock.calls[0], params = new URL(url).searchParams;
        expect(new URL(url).pathname).toBe('/api/admin/users'); expect(Object.fromEntries(params)).toEqual({ query, role: 'Learner', accountStatus: 'active', page: '0', size: '20' });
        expect(init.method).toBe('GET'); expect(init.credentials).toBe('omit'); expect(init.cache).toBe('no-store'); expect(init.headers.get('Authorization')).toBe('Bearer synthetic');
    });
    it('omits All filters and accepts out-of-range empty pages for recovery', async () => {
        fetcher.mockResolvedValue(json(page({ content: [], page: 9, totalElements: 1 })));
        expect((await searchAdminUsers({ page: 9 })).content).toEqual([]);
        expect(new URL(fetcher.mock.calls[0][0]).searchParams.has('role')).toBe(false);
        expect(new URL(fetcher.mock.calls[0][0]).searchParams.has('accountStatus')).toBe(false);
    });
    it.each(['Learner', 'Instructor', 'Administrator'] as const)('writes only canonical role %s and binds the returned target', async role => {
        fetcher.mockResolvedValue(json({ user: row({ role }), changed: true }));
        expect((await changeAdminUserRole(id.toUpperCase(), role)).user.role).toBe(role);
        const [url, init] = fetcher.mock.calls[0]; expect(new URL(url).pathname).toBe(`/api/admin/users/${id.toUpperCase()}/role`);
        expect(init.method).toBe('PUT'); expect(JSON.parse(init.body)).toEqual({ role }); expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it.each([['active', false], ['locked', true]] as const)('writes status %s with changed=%s', async (accountStatus, changed) => {
        fetcher.mockResolvedValue(json({ user: row({ accountStatus }), changed }));
        expect((await changeAdminUserAccountStatus(id, accountStatus)).changed).toBe(changed);
        const [url, init] = fetcher.mock.calls[0]; expect(new URL(url).pathname).toBe(`/api/admin/users/${id}/account-status`); expect(JSON.parse(init.body)).toEqual({ accountStatus });
    });
    it.each([null, [], {}, { ...row(), passwordHash: 'forbidden' }, row({ userId: 'x' }), row({ email: '' }), row({ displayName: ' ' }), row({ role: 'admin' }), row({ accountStatus: 'deleted' })])('rejects malformed or credential-expanded rows %j', value => expect(() => decodeAdminUser(value)).toThrow());
    it.each([{ extra: 1 }, { content: [] }, { content: null }, { page: 1 }, { size: 10 }, { totalElements: -1 }, { totalPages: 2 }, { totalPages: 1.5 }, { content: [row(), row()], totalElements: 2 }, { totalElements: Number.MAX_SAFE_INTEGER + 1 }])('rejects incoherent pages %j', async patch => {
        fetcher.mockResolvedValue(json(page(patch))); await expect(searchAdminUsers()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([{ role: 'Instructor' as const }, { accountStatus: 'locked' as const }])('rejects response membership outside requested filter %j', async filter => await expect(searchAdminUsers(filter)).rejects.toMatchObject({ kind: 'protocol' }));
    it.each([{ user: row({ userId: other }), changed: true }, { user: row({ role: 'Instructor' }), changed: false }, { user: row(), changed: 'false' }, { user: row(), changed: true, extra: 1 }, {}])('rejects mismatched/malformed role outcomes without replay %j', async value => {
        fetcher.mockResolvedValue(json(value)); await expect(changeAdminUserRole(id, 'Learner')).rejects.toMatchObject({ kind: 'protocol' }); expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('rejects a status outcome that does not match the write', async () => {
        fetcher.mockResolvedValue(json({ user: row(), changed: true })); await expect(changeAdminUserAccountStatus(id, 'locked')).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([{ page: -1 }, { page: 0.5 }, { page: 2147483648 }, { size: 0 }, { size: 101 }, { query: '\0' }, { query: '\uD800' }])('rejects invalid search before dispatch %j', input => { expect(() => searchAdminUsers(input)).toThrow(); expect(fetcher).not.toHaveBeenCalled(); });
    it.each(['a/b', '%2F', '..', 'bad?query'])('rejects malformed UUID %s', userId => { expect(() => changeAdminUserRole(userId, 'Learner')).toThrow(); expect(fetcher).not.toHaveBeenCalled(); });
    it.each([[201, 'application/json'], [200, 'text/html']])('rejects unexpected successful status/media %s %s', async (status, media) => {
        fetcher.mockResolvedValue(json(page(), status as number, media as string)); await expect(searchAdminUsers()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('rejects lost/empty/malformed successful responses without replay', async () => {
        fetcher.mockResolvedValueOnce(new Response('{', { status: 200, headers: { 'Content-Type': 'application/json' } })).mockResolvedValueOnce(new Response(null, { status: 204 })).mockRejectedValueOnce(new TypeError('offline'));
        await expect(changeAdminUserRole(id, 'Learner')).rejects.toMatchObject({ kind: 'protocol' });
        await expect(changeAdminUserAccountStatus(id, 'locked')).rejects.toMatchObject({ kind: 'protocol' });
        await expect(changeAdminUserRole(id, 'Instructor')).rejects.toMatchObject({ kind: 'network' }); expect(fetcher).toHaveBeenCalledTimes(3);
    });
    it.each([400, 403, 404, 415, 500])('retains safe HTTP status %s without raw diagnostics', async status => {
        fetcher.mockResolvedValue(json({ detail: 'private database diagnostic' }, status, 'application/problem+json'));
        try { await changeAdminUserRole(id, 'Learner'); expect.fail(); } catch (error) { expect(error).toMatchObject({ kind: 'http', status }); expect((error as Error).message).not.toContain('private'); }
        expect(fetcher).toHaveBeenCalledTimes(1); expect(invalidate).not.toHaveBeenCalled();
    });
    it.each([['Cannot change your own account', "You can't change your own role or status."], ['An active Administrator must remain', 'CodeMastery needs at least one active Administrator.']])('distinguishes validated CT12 refusal %s', async (detail, message) => {
        const instance = `/api/admin/users/${id}/role`;
        fetcher.mockResolvedValue(json({ type: 'about:blank', title: 'Conflict', status: 409, detail, instance }, 409, 'application/problem+json'));
        await expect(changeAdminUserRole(id, 'Learner')).rejects.toMatchObject({ message, problem: { detail: message } });
    });
    it.each([{ detail: 'unknown private refusal' }, { instance: '/api/other' }, { title: 'wrong' }, { status: 400 }])('keeps unrecognized/invalid 409 details generic %j', async patch => {
        fetcher.mockResolvedValue(json({ type: 'about:blank', title: 'Conflict', status: 409, detail: 'An active Administrator must remain', instance: `/api/admin/users/${id}/role`, ...patch }, 409, 'application/problem+json'));
        await expect(changeAdminUserRole(id, 'Learner')).rejects.toMatchObject({ message: 'The request conflicts with existing information.' });
    });
    it('never expands the refusal allowlist to other operations', async () => {
        const path = `/admin/courses/${id}/publication`;
        fetcher.mockResolvedValue(json({ type: 'about:blank', title: 'Conflict', status: 409, detail: 'An active Administrator must remain', instance: `/api${path}` }, 409, 'application/problem+json'));
        await expect(request(path, { method: 'PUT', auth: 'authenticated', expectedStatus: 200, decode: v => v })).rejects.toMatchObject({ message: 'The request conflicts with existing information.' });
    });
    it('preserves current 401 invalidation, anonymous refusal and old-generation suppression', async () => {
        fetcher.mockResolvedValueOnce(json({}, 401)); await expect(searchAdminUsers()).rejects.toMatchObject({ status: 401 }); expect(invalidate).toHaveBeenCalledWith(1, 'synthetic');
        await expect(changeAdminUserRole(id, 'Learner')).rejects.toMatchObject({ status: 401 }); expect(fetcher).toHaveBeenCalledTimes(1);
        active = true; let resolve!: (value: Response) => void; fetcher.mockReturnValueOnce(new Promise<Response>(r => { resolve = r; }));
        const pending = searchAdminUsers(); active = false; resolve(json(page())); await expect(pending).rejects.toMatchObject({ kind: 'cancelled' });
    });
    it('rejects caller cancellation or supersession before dispatch', async () => {
        const controller = new AbortController(); controller.abort();
        await expect(searchAdminUsers({}, { signal: controller.signal })).rejects.toMatchObject({ kind: 'cancelled' });
        await expect(changeAdminUserRole(id, 'Learner', { isCurrent: () => false })).rejects.toMatchObject({ kind: 'cancelled' }); expect(fetcher).not.toHaveBeenCalled();
    });
});

it.each(['\u00a0', '\u2007', '\u202f', '\ufeff'])('admits producer-valid Unicode display name %j without normalization', displayName => {
    expect(decodeAdminUser(row({ displayName })).displayName).toBe(displayName);
});
it.each(['a'.repeat(101), '😀'.repeat(101), 'name\u0000', 'name\u001f', 'name\u007f', 'name\u0085', 'name\u009f'])('rejects producer-disallowed display name %#', displayName => {
    expect(() => decodeAdminUser(row({ displayName }))).toThrowError(expect.objectContaining({ kind: 'protocol' }));
});
it.each(['😀'.repeat(100), '\u{10ffff}', '\u200b', 'e\u0301', '\u00a0name\ufeff'])('preserves valid scalar and exact display-name boundaries %#', displayName => {
    expect(decodeAdminUser(row({ displayName })).displayName).toBe(displayName);
});
it.each(['', ' ', '\t\n', '\u1680\u2000\u2028\u3000', null, 1, {}])('rejects blank or malformed display name %#', displayName => {
    expect(() => decodeAdminUser(row({ displayName }))).toThrowError(expect.objectContaining({ kind: 'protocol' }));
});

const protectionPath = `/admin/users/${id}/role`;
it.each([
    { media: 'application/problem+json; broken' }, { media: 'application/problem+json; charset="unterminated' }, { media: 'application/problem+json; charset=iso-8859-1' },
    { media: 'application/problem+json; charset=utf-8; charset=utf-8' }, { media: 'application/problem+json; charset=utf-8; charset=iso-8859-1' },
    { media: 'application/problem+json; charset="utf-8"junk' }, { media: 'application/problem+json; charset="utf-8;"' },
    { media: 'application/problem+json; charset=utf-8; private=value' }, { media: 'application/problem+json;' },
    { media: 'text/html' }, { media: 'application/problem+jsonx' }, { media: '' },
    { patch: { type: 'https://untrusted.test/problem' } }, { patch: { title: null } },
    { patch: { status: '409' } }, { patch: { instance: `/api/admin/users/${other}/role` } },
    { patch: { errors: [{ field: 'email', code: 1, message: 'PRIVATE_SENTINEL' }] } },
    { path: '/admin/users/not-a-uuid/role' }, { path: `/admin/users/${id}/role/extra` },
    { path: `/admin/users/${id}/account-status-extra` }, { method: 'GET' as const }, { auth: 'public' as const }, { status: 400 },
])('keeps an untrusted protection envelope generic %#', async input => {
    const path = input.path ?? protectionPath, status = input.status ?? 409;
    fetcher.mockResolvedValue(json({ type: 'about:blank', title: 'Conflict', status: 409,
        detail: 'Cannot change your own account', instance: `/api${path}`, ...input.patch }, status, input.media ?? 'application/problem+json'));
    const error = await request(path, { method: input.method ?? 'PUT', auth: input.auth ?? 'authenticated', expectedStatus: 200, decode: v => v }).catch(e => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'http', status, message: status === 400 ? 'Please check the supplied information.' : 'The request conflicts with existing information.' });
    expect(fetcher).toHaveBeenCalledOnce(); expect(JSON.stringify(error)).not.toContain('PRIVATE_SENTINEL');
});
it('isolates arbitrary protection-envelope extensions and private field diagnostics', async () => {
    fetcher.mockResolvedValue(json({ type: 'about:blank', title: 'Conflict', status: 409, detail: 'Cannot change your own account', instance: `/api${protectionPath}`,
        debug: 'PRIVATE_SENTINEL', errors: [{ field: 'email', code: 'Email', message: 'PRIVATE_SENTINEL', debug: 'PRIVATE_SENTINEL' }] }, 409, 'application/problem+json'));
    const error = await changeAdminUserRole(id, 'Learner').catch(e => e);
    expect(error.message).toBe("You can't change your own role or status."); expect(JSON.stringify(error)).not.toContain('PRIVATE_SENTINEL');
});
it.each(['role', 'account-status'] as const)('admits both code-owned protections and UTF-8 variants for %s', async operation => {
    for (const media of ['application/problem+json', 'application/problem+json; charset=UTF-8', 'APPLICATION/PROBLEM+JSON; charset="utf-8"', 'application/problem+json ; charset = "UTF-8"']) {
        for (const [detail, message] of [['Cannot change your own account', "You can't change your own role or status."], ['An active Administrator must remain', 'CodeMastery needs at least one active Administrator.']]) {
            fetcher.mockResolvedValueOnce(json({ type: 'about:blank', title: 'Conflict', status: 409, detail, instance: `/api/admin/users/${id}/${operation}` }, 409, media));
            await expect(operation === 'role' ? changeAdminUserRole(id, 'Learner') : changeAdminUserAccountStatus(id, 'locked')).rejects.toMatchObject({ kind: 'http', status: 409, message, problem: { detail: message } });
        }
    }
});
