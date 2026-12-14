import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient, request } from '../../../../shared/api/httpClient';
import type { HttpSend } from '../../../../shared/api/httpClient';
import { decodeAdminCourse, hideAdminCourse, listAdminCourses } from './adminCourseApi';
vi.mock('../../../../shared/api/httpClient', async original => ({ ...await original<typeof import('../../../../shared/api/httpClient')>(), request: vi.fn() }));
const id = 'a0000000-0000-4000-8000-000000000001', instructorId = '00000000-0000-4000-8000-000000000002';
const row = (patch = {}) => ({ courseId: id, instructorId, title: 'Course <plain>', publicationStatus: 'published', instructorDisplayName: null, ...patch });
const page = (patch = {}) => ({ content: [row()], page: 0, size: 20, totalElements: 1, totalPages: 1, ...patch });
const json = (value: unknown, status = 200, media = 'application/json') => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': media } });
let fetcher: ReturnType<typeof vi.fn>, active: boolean, invalidate: ReturnType<typeof vi.fn<(generation: number) => void>>;
beforeEach(() => {
    active = true; invalidate = vi.fn((_generation: number) => { active = false; }); fetcher = vi.fn().mockResolvedValue(json(page())); vi.stubGlobal('fetch', fetcher);
    const client = createHttpClient('/api', { capture: () => active ? { generation: 1, accessToken: 'synthetic', expiresAt: performance.now() + 900000 } : null,
        isCurrent: g => active && g === 1, invalidate }, 'http://localhost');
    vi.mocked(request).mockImplementation(client as HttpSend);
});
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
describe('FE21 approved REST transport and runtime boundaries', () => {
    it('uses authenticated no-store transport and lossless query encoding without client filtering', async () => {
        const query = '  C++ & 50%_ / 日本語 😀  ';
        const result = await listAdminCourses({ query });
        const [url, init] = fetcher.mock.calls[0];
        expect(new URL(url).pathname).toBe('/api/admin/courses'); expect(new URL(url).searchParams.get('query')).toBe(query);
        expect(new URL(url).searchParams.get('page')).toBe('0'); expect(new URL(url).searchParams.get('size')).toBe('20');
        expect(new URL(url).searchParams.has('publicationStatus')).toBe(false);
        expect(init.method).toBe('GET'); expect(init.credentials).toBe('omit'); expect(init.cache).toBe('no-store');
        expect(init.headers.get('Authorization')).toBe('Bearer synthetic'); expect(result.content[0].instructorDisplayName).toBeNull();
    });
    it('passes the publication filter and allows an out-of-range empty page for recovery', async () => {
        fetcher.mockResolvedValue(json(page({ content: [], page: 9, size: 100, totalElements: 21, totalPages: 1 })));
        const result = await listAdminCourses({ publicationStatus: 'hidden', page: 9, size: 100 });
        expect(new URL(fetcher.mock.calls[0][0]).searchParams.get('publicationStatus')).toBe('hidden'); expect(result.content).toEqual([]);
    });
    it.each([true, false])('sends only the hide write and accepts changed=%s', async changed => {
        const value = { course: row({ publicationStatus: 'hidden' }), changed }; fetcher.mockResolvedValue(json(value));
        expect(await hideAdminCourse(id.toUpperCase())).toEqual(value);
        const [url, init] = fetcher.mock.calls[0]; expect(new URL(url).pathname).toBe(`/api/admin/courses/${id.toUpperCase()}/publication`);
        expect(init.method).toBe('PUT'); expect(JSON.parse(init.body)).toEqual({ publicationStatus: 'hidden' }); expect(init.headers.get('Content-Type')).toBe('application/json');
        expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it.each([null, [], {}, { ...row(), extra: 1 }, row({ courseId: '../x' }), row({ instructorId: '' }), row({ title: ' ' }), row({ publicationStatus: 'draft' }), row({ instructorDisplayName: 4 }), (() => { const { instructorDisplayName, ...rest } = row(); return rest; })()])('rejects malformed or expanded rows %j', value => expect(() => decodeAdminCourse(value)).toThrow());
    it.each(['', '  ', '<script>plain</script>'])('retains a contract-valid Instructor string verbatim %j', name => expect(decodeAdminCourse(row({ instructorDisplayName: name })).instructorDisplayName).toBe(name));
    it.each([
        { extra: 1 }, { content: null }, { page: 1 }, { size: 10 }, { totalElements: -1 }, { totalPages: 2 }, { totalPages: 1.5 },
        { content: [] }, { content: [row(), row()], totalElements: 2 }, { totalElements: Number.MAX_SAFE_INTEGER + 1 },
    ])('rejects incoherent/expanded pages %j', async patch => { fetcher.mockResolvedValue(json(page(patch))); await expect(listAdminCourses()).rejects.toMatchObject({ kind: 'protocol' }); });
    it('rejects a row outside the requested publication filter', async () => { await expect(listAdminCourses({ publicationStatus: 'hidden' })).rejects.toMatchObject({ kind: 'protocol' }); });
    it.each([
        { course: row(), changed: true }, { course: row({ courseId: instructorId, publicationStatus: 'hidden' }), changed: true },
        { course: row({ publicationStatus: 'hidden' }), changed: 'false' }, { course: row({ publicationStatus: 'hidden' }), changed: true, extra: 1 }, {},
    ])('rejects an invalid hide outcome %j without replay', async value => { fetcher.mockResolvedValue(json(value)); await expect(hideAdminCourse(id)).rejects.toMatchObject({ kind: 'protocol' }); expect(fetcher).toHaveBeenCalledTimes(1); });
    it.each([{ page: -1 }, { page: 0.5 }, { page: 2147483648 }, { size: 0 }, { size: 101 }, { query: '\0' }, { query: '\uD800' }])('rejects invalid search before transport %j', input => { expect(() => listAdminCourses(input)).toThrow(); expect(fetcher).not.toHaveBeenCalled(); });
    it.each(['a/b', '%2F', '..', 'bad?query'])('rejects malformed path identity %s', courseId => { expect(() => hideAdminCourse(courseId)).toThrow(); expect(fetcher).not.toHaveBeenCalled(); });
    it.each([[201, 'application/json'], [200, 'text/html']])('rejects unexpected success status/media %s %s', async (status, media) => { fetcher.mockResolvedValue(json(page(), status as number, media as string)); await expect(listAdminCourses()).rejects.toMatchObject({ kind: 'protocol' }); });
    it('rejects malformed JSON and non-JSON empty successes', async () => {
        fetcher.mockResolvedValueOnce(new Response('{', { status: 200, headers: { 'Content-Type': 'application/json' } })).mockResolvedValueOnce(new Response(null, { status: 204 }));
        await expect(listAdminCourses()).rejects.toMatchObject({ kind: 'protocol' }); await expect(hideAdminCourse(id)).rejects.toMatchObject({ kind: 'protocol' }); expect(fetcher).toHaveBeenCalledTimes(2);
    });
    it.each([400, 403, 404, 415, 500])('keeps safe status %s without exposing diagnostics or replaying', async status => {
        fetcher.mockResolvedValue(json({ detail: 'private database diagnostic' }, status, 'application/problem+json'));
        await expect(hideAdminCourse(id)).rejects.toMatchObject({ kind: 'http', status }); expect(invalidate).not.toHaveBeenCalled(); expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('invalidates only a current 401 and refuses anonymous requests', async () => {
        fetcher.mockResolvedValue(json({}, 401)); await expect(listAdminCourses()).rejects.toMatchObject({ status: 401 }); expect(invalidate).toHaveBeenCalledWith(1, 'synthetic');
        await expect(hideAdminCourse(id)).rejects.toMatchObject({ status: 401 }); expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('suppresses late old-generation responses and cancelled caller reads', async () => {
        let resolve!: (v: Response) => void; fetcher.mockReturnValueOnce(new Promise<Response>(r => { resolve = r; }));
        const pending = listAdminCourses(); active = false; resolve(json(page())); await expect(pending).rejects.toMatchObject({ kind: 'cancelled' });
        active = true; const controller = new AbortController(); controller.abort(); await expect(listAdminCourses({}, { signal: controller.signal })).rejects.toMatchObject({ kind: 'cancelled' }); expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('rejects a superseded operation before transport', async () => { await expect(listAdminCourses({}, { isCurrent: () => false })).rejects.toMatchObject({ kind: 'cancelled' }); expect(fetcher).not.toHaveBeenCalled(); });
});
