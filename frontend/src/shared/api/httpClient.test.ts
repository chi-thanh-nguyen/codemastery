// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient } from './httpClient';
import type { AuthSessionAccess, HttpSession, MetadataRequestOptions, NoContentRequestOptions, RequestOptions, ResponseWithMetadata } from './httpClient';
import { decodePublicUser } from '../../features/auth/types/authTypes';
import { ApiError } from '../types/apiTypes';
const user = { id: '00000000-0000-4000-8000-000000000001', displayName: 'Learner', role: 'Learner' };
const json = (value: unknown, status = 200, media = 'application/json') => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': media } });
const operation = (extra: Partial<RequestOptions<typeof user>> = {}): RequestOptions<typeof user> => ({ method: 'GET', auth: 'public', expectedStatus: 200, decode: (value) => decodePublicUser(value), ...extra });
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => { fetcher = vi.fn().mockImplementation(async () => json(user)); vi.stubGlobal('fetch', fetcher); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });
function sessionAccess() {
    let session: HttpSession | null = { generation: 1, accessToken: 'synthetic-session', expiresAt: performance.now() + 10000 };
    const access: AuthSessionAccess = { capture: () => session, isCurrent: (id) => session?.generation === id, invalidate: vi.fn(() => { session = null; }) };
    return { access, replace: () => { session = { generation: 2, accessToken: 'synthetic-next', expiresAt: performance.now() + 10000 }; }, logout: () => { session = null; } };
}
describe('CT16 HTTP boundary', () => {
    it.each(['before dispatch', 'after dispatch'] as const)('handles caller abort %s without inventing an undelivered refusal', async stage => {
        const { access } = sessionAccess(), controller = new AbortController();
        let finish!: (response: Response) => void;
        fetcher.mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve; }));
        if (stage === 'before dispatch') controller.abort();
        const pending = createHttpClient('https://api.test', access)('/courses', operation({ auth: 'authenticated', signal: controller.signal })).catch(error => error);
        if (stage === 'after dispatch') {
            expect(fetcher).toHaveBeenCalledOnce(); controller.abort();
            const response = json({}, 401, 'application/problem+json'), body = vi.spyOn(response, 'json'); finish(response);
            expect(await pending).toMatchObject({ kind: 'cancelled' }); expect(body).not.toHaveBeenCalled();
            expect(access.invalidate).toHaveBeenCalledExactlyOnceWith(1, 'synthetic-session');
        } else {
            expect(await pending).toMatchObject({ kind: 'cancelled' }); expect(fetcher).not.toHaveBeenCalled(); expect(access.invalidate).not.toHaveBeenCalled();
        }
    });
    it.each(['public', 'authenticated'] as const)('notifies only an authenticated 403 owner; mode=%s', async auth => {
        const { access } = sessionAccess(), onForbidden = vi.fn(); fetcher.mockResolvedValueOnce(json({}, 403));
        await expect(createHttpClient('https://api.test', access)('/courses', operation({ auth, onForbidden }))).rejects.toMatchObject({ kind: 'http', status: 403, message: 'Access is denied.' });
        expect(onForbidden.mock.calls).toEqual(auth === 'authenticated' ? [[]] : []); expect(access.invalidate).not.toHaveBeenCalled();
    });
    it.each(['replacement', 'abort'] as const)('rechecks data ownership after a synchronous 403 callback causes %s', async action => {
        const { access, replace } = sessionAccess(), controller = new AbortController();
        const response = json({}, 403, 'application/problem+json'), body = vi.spyOn(response, 'json').mockReturnValue(new Promise(() => {}));
        fetcher.mockResolvedValueOnce(response);
        const onForbidden = vi.fn(() => { if (action === 'replacement') replace(); else controller.abort(); });
        await expect(createHttpClient('https://api.test', access)('/courses', operation({ auth: 'authenticated', signal: controller.signal, onForbidden }))).rejects.toMatchObject({ kind: 'cancelled' });
        expect(onForbidden.mock.calls).toEqual([[]]); expect(body).not.toHaveBeenCalled(); expect(access.invalidate).not.toHaveBeenCalled();
    });
    it.each(['logout', 'expiry', 'replacement'] as const)('does not notify a 403 callback after session %s', async boundary => {
        vi.useFakeTimers(); const { access, logout, replace } = sessionAccess(), onForbidden = vi.fn();
        let finish!: (response: Response) => void; fetcher.mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve; }));
        const pending = createHttpClient('https://api.test', access)('/courses', operation({ auth: 'authenticated', onForbidden })).catch(error => error);
        expect(fetcher).toHaveBeenCalledOnce();
        if (boundary === 'logout') logout(); else if (boundary === 'replacement') replace(); else vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 10001);
        finish(json({}, 403)); expect(await pending).toMatchObject({ kind: 'cancelled' }); expect(onForbidden).not.toHaveBeenCalled();
    });
    it.each(['', ' ', '//outside.test', 'https://api.test/api', 'https://a:b@api.test', 'https://api.test?x=1', 'https://api.test/#x', 'http://outside.test', '/other', 'https://api.test/../', 'https://api.test\\evil'])('rejects invalid API configuration %s before fetch', (base) => {
        expect(() => createHttpClient(base)).toThrow(ApiError); expect(fetcher).not.toHaveBeenCalled();
    });
    it.each(['http://localhost:8080', 'http://localhost:8080/'])('resolves absolute API root once for %s', async (base) => {
        await createHttpClient(base)('/courses', operation({ query: new URLSearchParams({ page: '0', q: 'a & b' }) }));
        expect(fetcher.mock.calls[0][0]).toBe('http://localhost:8080/api/courses?page=0&q=a+%26+b');
    });
    it.each(['/api', '/api/'])('resolves same-origin configuration %s', async (base) => {
        await createHttpClient(base, undefined, 'https://app.test')('/courses/caf%C3%A9', operation());
        expect(fetcher.mock.calls[0][0]).toBe('https://app.test/api/courses/caf%C3%A9');
    });
    it.each(['https://outside.test/data', '//outside.test/data', '/api/courses', '/API/courses', '/../secret', '/a/./b', '/a/%2e%2e/b', '/a/%252e%252e/b', '/a/%2fb', '/a/%5cb', '/a\\b', '/a?token=x', '/a#x', '/a//b', 'courses', '/a/%ZZ', '/a/%00'])('rejects unsafe endpoint %s', async (path) => {
        await expect(createHttpClient('https://api.test')(path, operation())).rejects.toMatchObject({ kind: 'configuration' }); expect(fetcher).not.toHaveBeenCalled();
    });
    it.each([new Headers({ 'X-Trace': 'one' }), [['X-Trace', 'one']] as [string, string][], { 'X-Trace': 'one' }])('normalizes every HeadersInit form', async (headers) => {
        await createHttpClient('https://api.test')('/courses', operation({ headers }));
        const init = fetcher.mock.calls[0][1]; expect(init.headers.get('X-Trace')).toBe('one');
        expect(init.headers.get('Accept')).toBe('application/json, application/problem+json');
        expect(init.headers.has('Content-Type')).toBe(false); expect(init.credentials).toBe('omit'); expect(init.redirect).toBe('error');
    });
    it.each(['Authorization', 'Cookie', 'Proxy-Authorization', 'Accept', 'Content-Type'])('rejects caller-controlled %s', async (header) => {
        await expect(createHttpClient('https://api.test')('/courses', operation({ headers: { [header]: 'unsafe' } }))).rejects.toMatchObject({ kind: 'configuration' }); expect(fetcher).not.toHaveBeenCalled();
    });
    it('public calls omit bearer; private calls capture eligible provider credentials with no request-option bypass', async () => {
        const { access } = sessionAccess(), send = createHttpClient('https://api.test', access);
        await send('/auth/register', operation({ method: 'POST', body: { public: true }, ...({ credentials: 'include', redirect: 'follow', token: 'caller-token' } as object) }));
        expect(fetcher.mock.calls[0][1].headers.has('Authorization')).toBe(false);
        expect(fetcher.mock.calls[0][1]).toMatchObject({ credentials: 'omit', redirect: 'error', cache: 'no-store' });
        expect(fetcher.mock.calls[0][1].headers.get('Content-Type')).toBe('application/json');
        await send('/courses', operation({ auth: 'authenticated' }));
        expect(fetcher.mock.calls[1][1].headers.get('Authorization')).toBe('Bearer synthetic-session');
        expect(fetcher.mock.calls[1][1].cache).toBe('no-store');
    });
    it('absent or expired credentials cannot send a protected request', async () => {
        await expect(createHttpClient('https://api.test')('/courses', operation({ auth: 'authenticated' }))).rejects.toMatchObject({ status: 401 });
        const { access } = sessionAccess(); vi.spyOn(access, 'capture').mockReturnValue({ generation: 1, accessToken: 'expired', expiresAt: 0 });
        await expect(createHttpClient('https://api.test', access)('/courses', operation({ auth: 'authenticated' }))).rejects.toMatchObject({ kind: 'cancelled' }); expect(fetcher).not.toHaveBeenCalled();
    });
    it.each([201, 202, 204])('rejects operation-incompatible success status %s', async (status) => {
        fetcher.mockResolvedValue(status === 204 ? new Response(null, { status }) : json(user, status));
        await expect(createHttpClient('https://api.test')('/auth/login', operation())).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each(['text/html', '', 'application/problem+json'])('rejects success media %s', async (media) => {
        fetcher.mockResolvedValue(json(user, 200, media)); await expect(createHttpClient('https://api.test')('/courses', operation())).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([null, {}, [], { ...user, role: 'Owner' }, { ...user, id: 'not-uuid' }, { ...user, email: 'private' }])('requires a valid decoded DTO %#', async (value) => {
        fetcher.mockResolvedValue(json(value)); await expect(createHttpClient('https://api.test')('/courses', operation())).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each(['', '<html>PRIVATE SENTINEL</html>', '{invalid'])('rejects empty/malformed success without disclosing body', async (body) => {
        fetcher.mockResolvedValue(new Response(body, { headers: { 'Content-Type': 'application/json' } }));
        const error = await createHttpClient('https://api.test')('/courses', operation()).catch((e) => e);
        expect(error).toMatchObject({ kind: 'protocol' }); expect(String(error)).not.toContain('SENTINEL');
    });
    it.each([null, { status: 401 }, { type: 'about:blank', title: 'Private', status: 401, detail: 'password=SENTINEL', instance: '/courses' }])('retains actual HTTP status for malformed problem %#', async (value) => {
        fetcher.mockResolvedValue(json(value, 503, 'application/problem+json'));
        const error = await createHttpClient('https://api.test')('/courses', operation()).catch((e) => e);
        expect(error).toMatchObject({ kind: 'http', status: 503 }); expect(JSON.stringify(error)).not.toContain('SENTINEL');
    });
    it('sanitizes valid field errors and uses approved field/code order', async () => {
        fetcher.mockResolvedValue(json({ type: 'about:blank', title: 'Bad Request', status: 400, detail: 'SENTINEL', instance: '/api/auth/register', errors: [
            { field: 'password', code: 'StrongPassword', message: 'SENTINEL' }, { field: 'email', code: 'Pattern', message: '<img onerror=SENTINEL>' }, { field: 'secret', code: 'Oops', message: 'SENTINEL' },
        ] }, 400, 'application/problem+json; charset=utf-8'));
        const error = await createHttpClient('https://api.test')('/auth/register', operation()).catch((e) => e);
        expect(error.fields).toEqual({ email: 'Please check this field.', password: 'Please check this field.' });
        expect(error.problem.errors.map((entry: { field: string }) => entry.field)).toEqual(['email', 'password']); expect(JSON.stringify(error)).not.toContain('SENTINEL');
    });
    it.each([401, 403, 404, 405, 409, 415, 500, 503])('preserves status %s with HTML or empty error', async (status) => {
        fetcher.mockResolvedValue(new Response('<html>private</html>', { status, headers: { 'Content-Type': 'text/html' } }));
        await expect(createHttpClient('https://api.test')('/courses', operation())).rejects.toMatchObject({ kind: 'http', status });
    });
    it('classifies network failure and never retries mutations', async () => {
        fetcher.mockRejectedValue(new Error('sensitive network diagnostics'));
        const error = await createHttpClient('https://api.test')('/auth/login', operation({ method: 'POST', body: {} })).catch((e) => e);
        expect(error).toMatchObject({ kind: 'network' }); expect(String(error)).not.toContain('sensitive'); expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('forwards abort and suppresses even a successful response from an abort-ignoring transport', async () => {
        let resolve!: (response: Response) => void; fetcher.mockImplementation(() => new Promise<Response>((done) => { resolve = done; }));
        const controller = new AbortController(), promise = createHttpClient('https://api.test')('/courses', operation({ signal: controller.signal })).catch((e) => e);
        expect(fetcher.mock.calls[0][1].signal).toBe(controller.signal); controller.abort(); resolve(json(user));
        expect(await promise).toMatchObject({ kind: 'cancelled' });
    });
    it.each([200, 401, 403])('suppresses stale private response %s after replacement', async (status) => {
        let resolve!: (response: Response) => void; fetcher.mockImplementation(() => new Promise<Response>((done) => { resolve = done; }));
        const { access, replace } = sessionAccess(); const promise = createHttpClient('https://api.test', access)('/courses', operation({ auth: 'authenticated' })).catch((e) => e);
        replace(); resolve(json(user, status)); expect(await promise).toMatchObject({ kind: 'cancelled' }); expect(access.invalidate).not.toHaveBeenCalled();
    });
    it.each(['response', 'body'] as const)('keeps a renewed session current across captured token expiry during %s', async stage => {
        vi.useFakeTimers(); const now = performance.now(), lifetime = new AbortController();
        let session: HttpSession = { generation: 1, accessToken: 'synthetic-old', expiresAt: now + 1000, signal: lifetime.signal };
        const access: AuthSessionAccess = { capture: () => session, isCurrent: g => g === session.generation, invalidate: vi.fn() };
        let finishResponse!: (value: Response) => void, finishBody!: (value: unknown) => void;
        const response = json(user), decode = vi.fn(decodePublicUser);
        if (stage === 'response') fetcher.mockReturnValueOnce(new Promise<Response>(resolve => { finishResponse = resolve; }));
        else {
            vi.spyOn(response, 'json').mockReturnValue(new Promise(resolve => { finishBody = resolve; }));
            fetcher.mockResolvedValueOnce(response);
        }
        const pending = createHttpClient('https://api.test', access)('/courses', operation({ auth: 'authenticated', decode }));
        await Promise.resolve();
        session = { ...session, accessToken: 'synthetic-renewed', expiresAt: now + 60000 };
        vi.spyOn(performance, 'now').mockReturnValue(now + 2000);
        if (stage === 'response') finishResponse(response); else finishBody(user);
        await expect(pending).resolves.toEqual(user);
        expect(decode).toHaveBeenCalledOnce(); expect(access.invalidate).not.toHaveBeenCalled();
        expect(fetcher).toHaveBeenCalledOnce(); expect(fetcher.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer synthetic-old');
    });
    it.each(['logout', 'replacement', 'expiry', 'session abort', 'feature abort', 'superseded'] as const)(
        'rejects a renewed response after %s, including transports that ignore abort', async boundary => {
            vi.useFakeTimers(); const now = performance.now(), lifetime = new AbortController(), feature = new AbortController();
            let session: HttpSession | null = { generation: 1, accessToken: 'synthetic-old', expiresAt: now + 1000, signal: lifetime.signal }, featureCurrent = true;
            const access: AuthSessionAccess = { capture: () => session, isCurrent: g => session?.generation === g, invalidate: vi.fn() };
            let finish!: (value: Response) => void; fetcher.mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve; }));
            const decode = vi.fn(decodePublicUser);
            const pending = createHttpClient('https://api.test', access)('/courses', operation({ auth: 'authenticated', decode, signal: feature.signal, isCurrent: () => featureCurrent }));
            session = { ...session, accessToken: 'synthetic-renewed', expiresAt: now + 60000 };
            vi.spyOn(performance, 'now').mockReturnValue(now + 2000);
            if (boundary === 'logout') session = null;
            else if (boundary === 'replacement') session = { ...session, generation: 2 };
            else if (boundary === 'expiry') vi.spyOn(performance, 'now').mockReturnValue(session.expiresAt);
            else if (boundary === 'session abort') lifetime.abort();
            else if (boundary === 'feature abort') feature.abort();
            else featureCurrent = false;
            finish(json(user));
            await expect(pending).rejects.toMatchObject({ kind: 'cancelled' });
            expect(decode).not.toHaveBeenCalled(); expect(access.invalidate).not.toHaveBeenCalled(); expect(fetcher).toHaveBeenCalledOnce();
        });
    it('suppresses stale feature operations and invalidates only current authenticated 401', async () => {
        const { access } = sessionAccess(); fetcher.mockResolvedValue(json(null, 401));
        await expect(createHttpClient('https://api.test', access)('/courses', operation())).rejects.toMatchObject({ status: 401 }); expect(access.invalidate).not.toHaveBeenCalled();
        await expect(createHttpClient('https://api.test', access)('/courses', operation({ auth: 'authenticated' }))).rejects.toMatchObject({ status: 401 }); expect(access.invalidate).toHaveBeenCalledExactlyOnceWith(1, 'synthetic-session');
        await expect(createHttpClient('https://api.test')('/courses', operation({ isCurrent: () => false }))).rejects.toMatchObject({ kind: 'cancelled' }); expect(fetcher).toHaveBeenCalledTimes(2);
    });
});

describe('ADR014 refresh-cookie transport', () => {
    it.each(['/auth/login', '/auth/refresh', '/auth/logout'])('includes credentials only for the cookie operation %s', async (path) => {
        fetcher.mockResolvedValue(path === '/auth/logout' ? new Response(null, { status: 204 }) : json(user));
        const { access } = sessionAccess();
        await createHttpClient('https://api.test', access)(path, operation({ method: 'POST', ...(path === '/auth/logout' ? { expectedStatus: 204, decode: () => user } : {}) }));
        const init = fetcher.mock.calls[0][1];
        expect(init).toMatchObject({ credentials: 'include', redirect: 'error', cache: 'no-store' });
        expect(init.headers.has('Authorization')).toBe(false); expect(init.headers.has('Cookie')).toBe(false);
        expect(Boolean(init.keepalive)).toBe(path === '/auth/logout');
    });
    it.each([
        ['/auth/register', 'POST', 'public'], ['/auth/password-reset-requests', 'POST', 'public'], ['/courses', 'GET', 'public'],
        ['/me/courses', 'GET', 'authenticated'], ['/auth/refresh', 'GET', 'public'], ['/auth/refresh', 'POST', 'authenticated'],
    ] as const)('omits credentials for %s %s (%s)', async (path, method, auth) => {
        const { access } = sessionAccess();
        await createHttpClient('https://api.test', access)(path, operation({ method, auth })).catch(() => undefined);
        expect(fetcher.mock.calls[0][1].credentials).toBe('omit');
    });
    it('returns a 204 without reading a body and rejects an unexpected 204', async () => {
        const body = vi.fn();
        fetcher.mockResolvedValue({ ok: true, status: 204, headers: new Headers(), json: body });
        const decode = vi.fn(() => user);
        await expect(createHttpClient('https://api.test')('/auth/logout', operation({ method: 'POST', expectedStatus: 204, decode }))).resolves.toBe(user);
        expect(body).not.toHaveBeenCalled(); expect(decode).toHaveBeenCalledWith(undefined);
        fetcher.mockResolvedValue(new Response(null, { status: 204 }));
        await expect(createHttpClient('https://api.test')('/courses', operation())).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('a refused refresh is a public 401 that never invalidates the in-memory session', async () => {
        const { access } = sessionAccess(); fetcher.mockResolvedValue(json(null, 401));
        await expect(createHttpClient('https://api.test', access)('/auth/refresh', operation({ method: 'POST' }))).rejects.toMatchObject({ kind: 'http', status: 401 });
        expect(access.invalidate).not.toHaveBeenCalled();
    });
});

it('suppresses session replacement during JSON decoding, not only during fetch', async () => {
    let finish!: (value: unknown) => void; const body = new Promise<unknown>((done) => { finish = done; });
    fetcher.mockResolvedValue({ ok: true, status: 200, headers: new Headers({ 'Content-Type': 'application/json' }), json: () => body });
    const { access, replace } = sessionAccess(); const result = createHttpClient('https://api.test', access)('/courses', operation({ auth: 'authenticated' })).catch((e) => e);
    await Promise.resolve(); replace(); finish(user); expect(await result).toMatchObject({ kind: 'cancelled' });
});

it('malformed ProblemDetail missing its title retains status with no field diagnostics', async () => {
    fetcher.mockResolvedValue(json({ type: 'about:blank', status: 400, detail: 'PRIVATE SENTINEL', instance: '/api/auth/register', errors: [{ field: 'email', code: 'Email', message: 'PRIVATE SENTINEL' }] }, 400, 'application/problem+json'));
    const result = await createHttpClient('https://api.test')('/auth/register', operation()).catch((e) => e);
    expect(result).toMatchObject({ kind: 'http', status: 400, fields: {} }); expect(result.problem).toBeUndefined(); expect(JSON.stringify(result)).not.toContain('PRIVATE SENTINEL');
});

// ---- A14 / CT16-B1-NO-CONTENT-2026-11-09-r1 / CT14 B1-O19 (ADR005 §§16.2–16.3) ----
describe('explicit no-content mode', () => {
    const noContent = (extra: Partial<NoContentRequestOptions> = {}): NoContentRequestOptions => ({ method: 'DELETE', auth: 'public', expectedStatus: 204, responseMode: 'no-content', ...extra });
    it.each([['PUT', undefined], ['DELETE', undefined], ['PUT', 'application/json'], ['DELETE', 'text/html']] as const)('resolves an exact %s 204 (Content-Type %s) to undefined without reading a body', async (method, media) => {
        const response = new Response(null, { status: 204, headers: media ? { 'Content-Type': media } : {} });
        const json = vi.spyOn(response, 'json'), text = vi.spyOn(response, 'text');
        fetcher.mockResolvedValue(response);
        await expect(createHttpClient('https://api.test')('/courses/a/skills/b', noContent({ method }))).resolves.toBeUndefined();
        expect(json).not.toHaveBeenCalled(); expect(text).not.toHaveBeenCalled();
        expect(fetcher.mock.calls[0][1]).toMatchObject({ method, credentials: 'omit', redirect: 'error' });
    });
    it.each([200, 201, 202])('treats an unexpected %s success as a protocol failure, never as void success', async (status) => {
        fetcher.mockResolvedValue(json({}, status));
        await expect(createHttpClient('https://api.test')('/courses/a', noContent())).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([
        ['a decoder', { decode: () => undefined }],
        ['a non-204 status', { expectedStatus: 200 }],
        ['an unknown mode', { responseMode: 'empty' }],
        ['metadata on POST', { responseMode: 'json-with-metadata', method: 'POST', expectedStatus: 200, decode: (value: unknown) => value }],
    ])('rejects %s before fetch, including untyped callers', async (_name, extra) => {
        const send = createHttpClient('https://api.test') as unknown as (path: string, options: object) => Promise<unknown>;
        await expect(send('/courses/a', { ...noContent(), ...extra })).rejects.toMatchObject({ kind: 'configuration' });
        expect(fetcher).not.toHaveBeenCalled();
    });
    it('keeps JSON callers strict: no decoder is a configuration error and a 204 is a protocol failure', async () => {
        const send = createHttpClient('https://api.test') as unknown as (path: string, options: object) => Promise<unknown>;
        await expect(send('/courses', { method: 'GET', auth: 'public', expectedStatus: 200 })).rejects.toMatchObject({ kind: 'configuration' });
        fetcher.mockResolvedValue(new Response(null, { status: 204 }));
        await expect(createHttpClient('https://api.test')('/courses', operation())).rejects.toMatchObject({ kind: 'protocol' });
        fetcher.mockResolvedValue(new Response('', { status: 200, headers: { 'Content-Type': 'application/json' } }));
        await expect(createHttpClient('https://api.test')('/courses', operation())).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([400, 401, 403, 404, 409, 412, 428, 500, 503])('keeps HTTP %s as an error in no-content mode, with valid or unusable problem bodies', async (status) => {
        const reason: Record<number, string> = { 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 409: 'Conflict', 412: 'Precondition Failed', 428: 'Precondition Required', 500: 'Internal Server Error', 503: 'Service Unavailable' };
        fetcher.mockResolvedValueOnce(json({ type: 'about:blank', title: reason[status], status, detail: 'server text', instance: '/api/courses/a' }, status, 'application/problem+json'));
        await expect(createHttpClient('https://api.test')('/courses/a', noContent())).rejects.toMatchObject({ kind: 'http', status });
        for (const body of [new Response('<html>x</html>', { status, headers: { 'Content-Type': 'text/html' } }), new Response('', { status, headers: { 'Content-Type': 'application/problem+json' } })]) {
            fetcher.mockResolvedValueOnce(body);
            await expect(createHttpClient('https://api.test')('/courses/a', noContent())).rejects.toMatchObject({ kind: 'http', status });
        }
    });
    it('gives 412 and 428 safe titles and local messages, never the server text', async () => {
        for (const [status, title] of [[412, 'Precondition Failed'], [428, 'Precondition Required']] as const) {
            fetcher.mockResolvedValueOnce(json({ type: 'about:blank', title, status, detail: 'PRIVATE SENTINEL', instance: '/api/courses/a/adaptive-settings' }, status, 'application/problem+json'));
            const error = await createHttpClient('https://api.test')('/courses/a/adaptive-settings', noContent({ method: 'PUT' })).catch((caught: unknown) => caught) as ApiError;
            expect(error.problem?.title).toBe(title); expect(error.message).not.toContain('PRIVATE'); expect(error.problem?.detail).not.toContain('PRIVATE');
        }
    });
    it('invalidates only a current authenticated 401 and keeps every current check through the return', async () => {
        const { access, logout } = sessionAccess(), send = createHttpClient('https://api.test', access);
        fetcher.mockResolvedValueOnce(new Response(null, { status: 401 }));
        await expect(send('/courses/a', noContent({ auth: 'authenticated' }))).rejects.toMatchObject({ status: 401 });
        expect(access.invalidate).toHaveBeenCalledWith(1, 'synthetic-session');
        const second = sessionAccess(); let finish!: (response: Response) => void;
        fetcher.mockReturnValueOnce(new Promise<Response>((done) => { finish = done; }));
        const pending = createHttpClient('https://api.test', second.access)('/courses/a', noContent({ auth: 'authenticated' }));
        second.logout(); finish(new Response(null, { status: 204 }));
        await expect(pending).rejects.toMatchObject({ kind: 'cancelled' });
        const controller = new AbortController(); let settle!: (response: Response) => void;
        fetcher.mockReturnValueOnce(new Promise<Response>((done) => { settle = done; }));
        const aborted = createHttpClient('https://api.test')('/courses/a', noContent({ signal: controller.signal }));
        controller.abort(); settle(new Response(null, { status: 204 }));
        await expect(aborted).rejects.toMatchObject({ kind: 'cancelled' });
        let superseded = false; fetcher.mockResolvedValueOnce(new Response(null, { status: 204 }));
        const obsolete = createHttpClient('https://api.test')('/courses/a', noContent({ isCurrent: () => !superseded }));
        superseded = true;
        await expect(obsolete).rejects.toMatchObject({ kind: 'cancelled' });
        void logout; expect(fetcher).toHaveBeenCalledTimes(4); // no retries
    });
});
describe('GET response metadata (A14)', () => {
    const withMetadata = (extra: Partial<MetadataRequestOptions<typeof user>> = {}): MetadataRequestOptions<typeof user> =>
        ({ method: 'GET', auth: 'public', expectedStatus: 200, decode: (value) => decodePublicUser(value), responseMode: 'json-with-metadata', ...extra });
    it('returns the decoded body with its ETag verbatim, or null when absent', async () => {
        fetcher.mockResolvedValueOnce(new Response(JSON.stringify(user), { status: 200, headers: { 'Content-Type': 'application/json', ETag: '"v1-strong"' } }));
        await expect(createHttpClient('https://api.test')('/courses/a/adaptive-settings', withMetadata())).resolves.toEqual({ body: user, etag: '"v1-strong"' });
        fetcher.mockResolvedValueOnce(json(user));
        await expect(createHttpClient('https://api.test')('/courses/a/adaptive-settings', withMetadata())).resolves.toEqual({ body: user, etag: null });
    });
    it('never exposes a tag for a failed status, media, decoding or obsolete response', async () => {
        const tagged = (body: string, status: number, media: string) => new Response(body, { status, headers: { 'Content-Type': media, ETag: '"leak"' } });
        fetcher.mockResolvedValueOnce(tagged(JSON.stringify({ wrong: true }), 200, 'application/json'));
        await expect(createHttpClient('https://api.test')('/x', withMetadata())).rejects.toMatchObject({ kind: 'protocol' });
        fetcher.mockResolvedValueOnce(tagged(JSON.stringify(user), 201, 'application/json'));
        await expect(createHttpClient('https://api.test')('/x', withMetadata())).rejects.toMatchObject({ kind: 'protocol' });
        fetcher.mockResolvedValueOnce(tagged(JSON.stringify(user), 200, 'text/plain'));
        await expect(createHttpClient('https://api.test')('/x', withMetadata())).rejects.toMatchObject({ kind: 'protocol' });
        fetcher.mockResolvedValueOnce(tagged('{}', 404, 'application/problem+json'));
        await expect(createHttpClient('https://api.test')('/x', withMetadata())).rejects.toMatchObject({ kind: 'http', status: 404 });
        let current = true; fetcher.mockResolvedValueOnce(tagged(JSON.stringify(user), 200, 'application/json'));
        const late = createHttpClient('https://api.test')('/x', withMetadata({ isCurrent: () => current })); current = false;
        await expect(late).rejects.toMatchObject({ kind: 'cancelled' });
    });
    it('sends a caller If-Match unchanged and keeps credential headers managed by the client', async () => {
        fetcher.mockResolvedValueOnce(new Response(null, { status: 204 }));
        await createHttpClient('https://api.test')('/courses/a/adaptive-settings', { method: 'PUT', auth: 'public', expectedStatus: 204, responseMode: 'no-content', headers: { 'If-Match': '"v1-strong"' }, body: { enabled: true } });
        expect(fetcher.mock.calls[0][1].headers.get('If-Match')).toBe('"v1-strong"');
    });
});
// Compile-time overload checks (typecheck runs over test files).
async function typeChecks() {
    const send = createHttpClient('https://api.test');
    const nothing: void = await send('/a', { method: 'DELETE', auth: 'public', expectedStatus: 204, responseMode: 'no-content' });
    const pair: ResponseWithMetadata<number> = await send('/a', { method: 'GET', auth: 'public', expectedStatus: 200, decode: () => 1, responseMode: 'json-with-metadata' });
    const plain: number = await send('/a', { method: 'GET', auth: 'public', expectedStatus: 200, decode: () => 1 });
    // @ts-expect-error no-content takes no decoder
    await send('/a', { method: 'DELETE', auth: 'public', expectedStatus: 204, responseMode: 'no-content', decode: () => 1 });
    // @ts-expect-error no-content requires 204
    await send('/a', { method: 'DELETE', auth: 'public', expectedStatus: 200, responseMode: 'no-content' });
    // @ts-expect-error metadata is only for GET
    await send('/a', { method: 'POST', auth: 'public', expectedStatus: 200, decode: () => 1, responseMode: 'json-with-metadata' });
    return [nothing, pair, plain];
}
void typeChecks;

describe('CT09 file transport', () => {
    it('sends the original File and explicit Blob filename without setting the boundary', async () => {
        const { access } = sessionAccess(), send = createHttpClient('https://api.test', access);
        const body = new FormData(), bytes = new Uint8Array([37, 80, 68, 70, 45, 0, 255]);
        body.append('file', new File([bytes], 'slides.pdf')); body.append('title', 'Slides');
        await send('/materials', { ...operation(), method: 'POST', auth: 'authenticated', bodyFormat: 'multipart', body });
        const init = fetcher.mock.calls[0][1]; expect(init.body).toBe(body); expect(init.headers.has('Content-Type')).toBe(false);
        expect(init.headers.get('Authorization')).toBe('Bearer synthetic-session'); expect(init.credentials).toBe('omit');
        expect((init.body.get('file') as File).name).toBe('slides.pdf'); expect((init.body.get('file') as File).size).toBe(bytes.length);
        const blob = new FormData(); blob.append('file', new Blob([bytes]), 'explicit.pdf');
        await send('/materials', { ...operation(), method: 'PUT', auth: 'authenticated', bodyFormat: 'multipart', body: blob });
        expect(fetcher.mock.calls[1][1].body.get('file').name).toBe('explicit.pdf');
    });
    it.each([500, 503])('classifies %s upload as unknown without retry or invalidation', async (status) => {
        const { access } = sessionAccess(); fetcher.mockResolvedValue(json({}, status));
        await expect(createHttpClient('https://api.test', access)('/materials', { ...operation(), method: 'POST', auth: 'authenticated', bodyFormat: 'multipart', body: new FormData() })).rejects.toMatchObject({ kind: 'unknown-outcome', status });
        expect(fetcher).toHaveBeenCalledTimes(1); expect(access.invalidate).not.toHaveBeenCalled();
    });
    it('classifies network upload failure as unknown and refuses text before sending', async () => {
        const { access } = sessionAccess(), send = createHttpClient('https://api.test', access); fetcher.mockRejectedValue(new Error('unsafe'));
        await expect(send('/materials', { ...operation(), method: 'POST', auth: 'authenticated', bodyFormat: 'multipart', body: new FormData() })).rejects.toMatchObject({ kind: 'unknown-outcome' });
        fetcher.mockClear();
        await expect(send('/materials', { ...operation(), method: 'POST', auth: 'authenticated', bodyFormat: 'multipart', body: 'base64' })).rejects.toMatchObject({ kind: 'configuration' }); expect(fetcher).not.toHaveBeenCalled();
    });
    it('downloads a Blob with the UTF-8 filename and no token in the URL', async () => {
        const { access } = sessionAccess();
        fetcher.mockResolvedValue(new Response(new Uint8Array([37,80,68,70,45,0,255]), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': "attachment; filename=\"fallback.pdf\"; filename*=UTF-8''B%C3%A0i.pdf" } }));
        const result = await createHttpClient('https://api.test', access)('/materials/file', { method: 'GET', auth: 'authenticated', expectedStatus: 200, responseMode: 'binary' });
        expect(result.filename).toBe('Bài.pdf'); expect(result.blob.size).toBe(7); expect(fetcher.mock.calls[0][0]).not.toContain('synthetic-session');
    });
    it('recognizes 413 ProblemDetail without invalidating the session', async () => {
        const { access } = sessionAccess();
        fetcher.mockResolvedValue(json({ type:'about:blank',status:413,title:'Content Too Large',detail:'unsafe',instance:'/api/materials' },413,'application/problem+json'));
        await expect(createHttpClient('https://api.test',access)('/materials',{...operation(),method:'POST',auth:'authenticated',bodyFormat:'multipart',body:new FormData()})).rejects.toMatchObject({kind:'http',status:413,problem:{title:'Content Too Large'}}); expect(access.invalidate).not.toHaveBeenCalled();
    });
});

it('CO09-R01: a lost successful upload response body is unknown, with no automatic replay', async () => {
    const { access } = sessionAccess();
    const response = json({}, 201); vi.spyOn(response, 'json').mockRejectedValue(new TypeError('connection reset'));
    fetcher.mockResolvedValue(response);
    await expect(createHttpClient('https://api.test', access)('/materials', { ...operation(), method: 'POST', auth: 'authenticated', expectedStatus: 201, bodyFormat: 'multipart', body: new FormData() })).rejects.toMatchObject({ kind: 'unknown-outcome', status: 201 });
    expect(fetcher).toHaveBeenCalledTimes(1); expect(access.invalidate).not.toHaveBeenCalled();
});

const authoringCourse = '00000000-0000-4000-8000-000000000001';
const settingsPath = `/courses/${authoringCourse}/adaptive-settings`;
const public409 = 'Adaptive mode cannot be enabled: Course has no skills; Course has no published lessons.';
describe('FE18 N7 bounded authoring public details', () => {
    const failure = async (detail: string, path = settingsPath, method: 'GET' | 'PUT' | 'DELETE' = 'PUT', extra = {}, status = 409) => {
        fetcher.mockResolvedValue(json({ type: 'about:blank', title: status === 400 ? 'Bad Request' : 'Conflict', status, instance: `/api${path}`, detail, ...extra }, status, 'application/problem+json'));
        return createHttpClient('https://api.test', sessionAccess().access)(path, operation({ method, auth: 'authenticated' })).catch(e => e);
    };
    it.each([public409, 'Adaptive mode cannot be enabled: 2 published lesson(s) have no skill mapping; 3 skill(s) have fewer than 4 question(s).', 'Adaptive thresholds cannot be changed after attempts have been submitted.', 'Adaptive thresholds cannot be changed when mastery records already exist.', 'Course configuration is busy. Reload settings before trying again.'])('admits actual AD08 grammar %s', async detail => {
        const error = await failure(detail); expect(error.message).toBe(detail); expect(error.problem.detail).toBe(detail);
    });
    it.each(['SQL password=PRIVATE', `${public409} PRIVATE`, public409.replace('no skills', '<script>'), 'Adaptive mode cannot be enabled: 0 skill(s) have fewer than 2 question(s).', 'Adaptive mode cannot be enabled: 1 skill(s) have fewer than 2147483648 question(s).', 'Adaptive mode cannot be enabled: Course has no skills; Course has no skills.', 'Adaptive mode cannot be enabled: Course has no published lessons; Course has no skills.', 'Adaptive mode cannot be enabled: .'])('isolates unadmitted detail %s', async detail => {
        expect((await failure(detail)).message).toBe('The request conflicts with existing information.');
    });
    it('isolates unrelated consumers, methods, status and extensions', async () => {
        for (const [path, method] of [[settingsPath, 'GET'], ['/courses', 'PUT'], [`/courses/${authoringCourse}/quizzes`, 'PUT']] as const) expect((await failure(public409, path, method)).message).toBe('The request conflicts with existing information.');
        expect((await failure(public409, settingsPath, 'PUT', {}, 400)).message).toBe('Please check the supplied information.');
        const error = await failure(public409, settingsPath, 'PUT', { stack: 'PRIVATE', sql: 'PRIVATE', errors: [{ field: 'threshold', code: 'Unsafe', message: 'PRIVATE' }] });
        expect(error.message).toBe(public409); expect(JSON.stringify(error)).not.toContain('PRIVATE'); expect(error.fields).toEqual({});
        expect((await failure(public409, settingsPath, 'PUT', { instance: '/wrong' })).message).toBe('The request conflicts with existing information.');
    });
    it('admits only the relevant graph cycle/self-edge/delete operations', async () => {
        const skillPath = `/courses/${authoringCourse}/skills/${authoringCourse}`, edgePath = `${skillPath}/prerequisites/${authoringCourse}`;
        expect((await failure('This prerequisite would create a cycle.', edgePath)).message).toBe('This prerequisite would create a cycle.');
        expect((await failure('A skill cannot be its own prerequisite.', edgePath, 'PUT', {}, 400)).message).toBe('A skill cannot be its own prerequisite.');
        expect((await failure('A referenced skill cannot be deleted.', skillPath, 'DELETE')).message).toBe('A referenced skill cannot be deleted.');
        expect((await failure('This prerequisite would create a cycle.', skillPath)).message).toBe('The request conflicts with existing information.');
    });
});


describe('FE18 independent N7 adversarial boundary', () => {
    const detailFor = (condition: string) => `Adaptive mode cannot be enabled: ${condition}.`;
    const problem = (detail: string, extra = {}) => ({ type: 'about:blank', title: 'Conflict', status: 409, instance: `/api${settingsPath}`, detail, ...extra });
    const errorFor = async (value: unknown, extra: Partial<RequestOptions<typeof user>> = {}, media = 'application/problem+json') => {
        fetcher.mockResolvedValue(json(value, 409, media));
        return createHttpClient('https://api.test', sessionAccess().access)(settingsPath, operation({ method: 'PUT', auth: 'authenticated', ...extra })).catch(error => error);
    };
    it.each([
        '9223372036854775807 published lesson(s) have no skill mapping',
        '9223372036854775807 skill(s) have fewer than 2147483647 question(s)',
        'Course has no skills; Course has no published lessons; 1 published lesson(s) have no skill mapping; 1 skill(s) have fewer than 1 question(s)',
    ])('admits only positive bounded counts and ordered conditions: %s', async condition => {
        const detail = detailFor(condition); expect((await errorFor(problem(detail))).message).toBe(detail);
    });
    it.each([
        '9223372036854775808 published lesson(s) have no skill mapping',
        '10000000000000000000 published lesson(s) have no skill mapping',
        '01 published lesson(s) have no skill mapping', '0 published lesson(s) have no skill mapping',
        '-1 published lesson(s) have no skill mapping', '1.0 published lesson(s) have no skill mapping',
        '1 skill(s) have fewer than 0 question(s)', '1 skill(s) have fewer than -1 question(s)',
        '1 skill(s) have fewer than 2147483648 question(s)', '1 skill(s) have fewer than 01 question(s)',
        '1 skill(s) have fewer than 2 question(s); 1 published lesson(s) have no skill mapping',
        'Course has no skills; Course has no skills', 'Course has no skills; Unknown condition',
        'Course has no skills; ', ' Course has no skills', 'Course has no skills ',
        ...['\n', '\r', '\u2028', '\u2029', '\t'].map(separator => `Course has no skills${separator}`),
        'x'.repeat(401), 'Course has no skills; SQLSTATE 23503 constraint fk_private PRIVATE',
        'Course has no skills; <script>PRIVATE</script>',
    ])('rejects malformed or untrusted readiness condition %j', async condition => {
        const error = await errorFor(problem(detailFor(condition)));
        expect(error.message).toBe('The request conflicts with existing information.');
        expect(JSON.stringify(error)).not.toContain('PRIVATE');
    });
    it.each([
        { type: 'https://private.test/problem' }, { title: 'Private title' }, { status: 400 },
        { instance: settingsPath }, { instance: `/api${settingsPath}/extra` },
        { errors: {} }, { errors: [{ field: 'policy', code: 1, message: 'PRIVATE' }] },
    ])('rejects an invalid ProblemDetail envelope %#', async extra => {
        expect((await errorFor(problem(public409, extra))).message).toBe('The request conflicts with existing information.');
    });
    it.each(['application/json', 'text/html', ''])('does not admit detail through media %s', async media => {
        expect((await errorFor(problem(public409), {}, media)).message).toBe('The request conflicts with existing information.');
    });
    it('requires an authenticated operation and isolates all untrusted error extensions', async () => {
        expect((await errorFor(problem(public409), { auth: 'public' })).message).toBe('The request conflicts with existing information.');
        const error = await errorFor(problem(public409, { sql: 'PRIVATE', trace: ['PRIVATE'], rejectedValue: 'PRIVATE', errors: [{ field: 'password', code: 'StrongPassword', message: 'PRIVATE' }] }));
        expect(error.message).toBe(public409); expect(JSON.stringify(error)).not.toContain('PRIVATE');
        expect(error.fields).toEqual({ password: 'Please check this field.' });
    });
    it.each(['replace', 'abort'] as const)('suppresses admitted error detail after %s during body consumption', async action => {
        let finish!: (value: unknown) => void;
        const body = new Promise(resolve => { finish = resolve; });
        const session = sessionAccess(), controller = new AbortController();
        fetcher.mockResolvedValue({ ok: false, status: 409, headers: new Headers({ 'Content-Type': 'application/problem+json' }), json: () => body });
        const result = createHttpClient('https://api.test', session.access)(settingsPath, operation({ method: 'PUT', auth: 'authenticated', signal: controller.signal })).catch(error => error);
        await Promise.resolve(); if (action === 'replace') session.replace(); else controller.abort();
        finish(problem(public409)); expect(await result).toMatchObject({ kind: 'cancelled' });
    });
    it('binds every fixed graph detail to method, route and actual status', async () => {
        const skill = `/courses/${authoringCourse}/skills/${authoringCourse}`, edge = `${skill}/prerequisites/${authoringCourse}`;
        for (const [path, method, detail] of [
            [skill, 'PUT', 'A referenced skill cannot be deleted.'], [edge, 'DELETE', 'This prerequisite would create a cycle.'],
            [settingsPath, 'PUT', 'This prerequisite would create a cycle.'], [edge.replace(authoringCourse, 'not-a-uuid'), 'PUT', 'This prerequisite would create a cycle.'],
        ] as const) {
            fetcher.mockResolvedValue(json(problem(detail, { instance: `/api${path}` }), 409, 'application/problem+json'));
            const error = await createHttpClient('https://api.test', sessionAccess().access)(path, operation({ method, auth: 'authenticated' })).catch(error => error);
            expect(error.message).toBe('The request conflicts with existing information.');
        }
        fetcher.mockResolvedValue(json({ type: 'about:blank', title: 'Bad Request', status: 400, instance: `/api${edge}`, detail: 'A skill cannot be its own prerequisite.' }, 400, 'application/problem+json'));
        const error = await createHttpClient('https://api.test', sessionAccess().access)(edge, operation({ method: 'DELETE', auth: 'authenticated' })).catch(error => error);
        expect(error.message).toBe('A skill cannot be its own prerequisite.');
    });
});

it.each([200,201])('explicit json-with-status returns validated actual status %s',async status=>{
    const fetcher=vi.fn().mockResolvedValue(new Response('{"id":"received"}',{status,headers:{'Content-Type':'application/json'}}));
    vi.stubGlobal('fetch',fetcher);
    const client=createHttpClient('https://api.test');
    expect(await client('/courses',{method:'POST',auth:'public',expectedStatus:[200,201],responseMode:'json-with-status',decode:value=>value})).toEqual({body:{id:'received'},status});
    expect(fetcher).toHaveBeenCalledOnce();
});

// FE23: delivered authorization refusals belong to the session/screen, not a resource's body.
describe('reporting refusal observer', () => {
    it.each(['pending-body', 'superseded', 'aborted'] as const)('observes a delivered same-session 403 at headers when %s', async scenario => {
        const { access } = sessionAccess(), onForbidden = vi.fn();
        let deliver!: (response: Response) => void, current = true;
        const controller = new AbortController();
        fetcher.mockImplementation(() => new Promise<Response>(resolve => { deliver = resolve; }));
        const result = createHttpClient('https://api.test', access)('/admin/audit-logs', operation({ auth: 'authenticated', signal: controller.signal, isCurrent: () => current, onForbidden })).catch(error => error);
        if (scenario === 'superseded') current = false;
        if (scenario === 'aborted') controller.abort();
        let finish!: () => void;
        const body = new ReadableStream({ start(stream) { finish = () => { stream.enqueue(new TextEncoder().encode('{}')); stream.close(); }; } });
        deliver(new Response(body, { status: 403, headers: { 'Content-Type': 'application/problem+json' } }));
        // Header observation happens even while the body remains unresolved.
        await Promise.resolve(); expect(onForbidden).toHaveBeenCalledOnce();
        finish(); const error = await result;
        expect(error.kind).toBe(scenario === 'pending-body' ? 'http' : 'cancelled');
        expect(access.invalidate).not.toHaveBeenCalled();
    });
    it.each(['replacement', 'logout', 'public'] as const)('does not observe an unrelated %s refusal', async scenario => {
        const session = sessionAccess(), onForbidden = vi.fn();
        let deliver!: (response: Response) => void;
        fetcher.mockImplementation(() => new Promise<Response>(resolve => { deliver = resolve; }));
        const pending = createHttpClient('https://api.test', session.access)('/admin/users', operation({ auth: scenario === 'public' ? 'public' : 'authenticated', onForbidden })).catch(error => error);
        if (scenario === 'replacement') session.replace();
        if (scenario === 'logout') session.logout();
        deliver(json({}, 403, 'application/problem+json')); await pending;
        expect(onForbidden).not.toHaveBeenCalled();
    });
});
