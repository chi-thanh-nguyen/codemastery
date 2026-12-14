import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request, createHttpClient } from '../../../../shared/api/httpClient';
import type { HttpSend } from '../../../../shared/api/httpClient';
import { decodeCourseMetrics, decodeCourseMetricsDetail, decodeAuditLogEntry, listAuditLogs, listCourseMetrics, readCourseMetrics, auditActions } from './reportingApi';
import { searchAdminUsers } from '../../user-management/api/adminUserApi';
vi.mock('../../../../shared/api/httpClient', async original => ({ ...await original<object>(), request: vi.fn() }));
const id = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002';
const metric = (patch = {}) => ({ courseId: id, title: 'Hidden course', publicationStatus: 'hidden', activeEnrollments: 2, completedEnrollments: 1, leftEnrollments: 4, joinedLearners: 3, completedLearners: 1, completionRatePercent: 33, scoredLearnerQuizPairs: 2, averageQuizScore: 76.45, ...patch });
const detail = (patch = {}) => ({ ...metric(), masteryDistribution: [{ skillId: other, skillName: 'Skill', unknown: 1, learning: 1, mastered: 1, weak: 0 }], ...patch });
const audit = (patch = {}) => ({ id, actorId: other, actorDisplayName: null, action: 'user_locked', targetType: 'user', targetReference: id, occurredAt: '2026-12-03T12:34:56.123456Z', ...patch });
const page = (row: unknown, patch = {}) => ({ content: [row], page: 0, size: 20, totalElements: 1, totalPages: 1, ...patch });
const json = (v: unknown, status = 200, media = 'application/json') => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': media } });
let fetcher: ReturnType<typeof vi.fn>, current: boolean;
beforeEach(() => {
    current = true; fetcher = vi.fn().mockResolvedValue(json(page(metric()))); vi.stubGlobal('fetch', fetcher);
    vi.mocked(request).mockImplementation(createHttpClient('/api', { capture: () => current ? { generation: 1, accessToken: 'synthetic', expiresAt: performance.now() + 900000 } : null, isCurrent: () => current, invalidate: () => { current = false; } }, 'http://localhost') as HttpSend);
});
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
describe('FE23 CT13/CT31/CT12 read boundaries', () => {
    it('accepts a real-shaped detail including masteryDistribution (original exact-key regression)', async () => {
        fetcher.mockResolvedValue(json(detail())); expect(await readCourseMetrics(id)).toEqual(detail());
        expect(decodeCourseMetricsDetail(detail({ masteryDistribution: [] })).masteryDistribution).toEqual([]);
    });
    it('preserves undefined metrics as required nulls and decimal scores exactly', () => {
        expect(decodeCourseMetrics(metric()).averageQuizScore).toBe(76.45);
        const empty = metric({ activeEnrollments: 0, completedEnrollments: 0, joinedLearners: 0, completedLearners: 0, completionRatePercent: null, scoredLearnerQuizPairs: 0, averageQuizScore: null });
        expect(decodeCourseMetrics(empty)).toEqual(empty);
    });
    it.each([{ extra: 1 }, { courseId: '../x' }, { title: ' ' }, { joinedLearners: 4 }, { completedLearners: 4 }, { completionRatePercent: 101 }, { completionRatePercent: null }, { averageQuizScore: NaN }, { averageQuizScore: Infinity }, { averageQuizScore: null }, { activeEnrollments: -1 }, { leftEnrollments: 1.2 }, { scoredLearnerQuizPairs: Number.MAX_SAFE_INTEGER + 1 }])('rejects malformed summary %j', patch => expect(() => decodeCourseMetrics(metric(patch))).toThrow());
    it('requires nullable fields to remain present', () => { const { averageQuizScore, ...missing } = metric(); expect(() => decodeCourseMetrics(missing)).toThrow(); });
    it.each([null, [{ skillId: other, skillName: 'Skill', unknown: 3, learning: 1, mastered: 0, weak: 0 }], [{ skillId: other, skillName: 'Skill', unknown: 0, learning: 0, mastered: 0, weak: -1 }]])('rejects malformed detail distributions %j', masteryDistribution => expect(() => decodeCourseMetricsDetail(detail({ masteryDistribution }))).toThrow());
    it('rejects duplicate skills and the wrong detail identity', async () => {
        const skill = detail().masteryDistribution[0]; expect(() => decodeCourseMetricsDetail(detail({ masteryDistribution: [skill, skill] }))).toThrow();
        fetcher.mockResolvedValue(json(detail({ courseId: other }))); await expect(readCourseMetrics(id)).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('uses authenticated no-store reads and requests courses beyond the first page', async () => {
        fetcher.mockResolvedValue(json(page(metric(), { page: 2, totalElements: 41, totalPages: 3 })));
        expect((await listCourseMetrics(2)).page).toBe(2);
        const [url, init] = fetcher.mock.calls[0]; expect(new URL(url).searchParams.get('page')).toBe('2'); expect(init.method).toBe('GET'); expect(init.cache).toBe('no-store'); expect(init.headers.get('Authorization')).toBe('Bearer synthetic');
    });
    it.each([{ page: 1 }, { size: 100 }, { totalPages: 2 }, { content: [] }, { content: [metric(), metric()], totalElements: 2 }, { totalElements: -1 }, { extra: true }])('rejects incoherent page metadata %j', async patch => { fetcher.mockResolvedValue(json(page(metric(), patch))); await expect(listCourseMetrics()).rejects.toMatchObject({ kind: 'protocol' }); });
    it('allows an out-of-range empty page for shrinking-collection recovery', async () => { fetcher.mockResolvedValue(json(page(null, { content: [], page: 9, totalElements: 1 }))); expect((await listCourseMetrics(9)).content).toEqual([]); });
    it('sends every AND filter losslessly and respects microsecond bounds', async () => {
        fetcher.mockResolvedValue(json(page(audit())));
        const params = { actorId: other, action: 'user_locked' as const, targetType: 'user' as const, targetReference: id, occurredFrom: '2026-12-03T12:34:56.123456Z', occurredTo: '2026-12-03T12:34:56.123457Z' };
        expect((await listAuditLogs(params)).content[0]).toEqual(audit());
        const query = new URL(fetcher.mock.calls[0][0]).searchParams; for (const [key, value] of Object.entries(params)) expect(query.get(key)).toBe(value);
        expect(() => listAuditLogs({ ...params, occurredTo: params.occurredFrom })).toThrow();
    });
    it.each([{ occurredAt: '2026-02-30T00:00:00Z' }, { occurredAt: '2026-12-03T12:34:56.1234567Z' }, { occurredAt: 'yesterday' }, { targetReference: 'x' }, { actorId: null }, { action: 'deleted' }, { targetType: 'course' }, { actorDisplayName: 1 }, { extra: 0 }])('rejects invalid audit rows %j', patch => expect(() => decodeAuditLogEntry(audit(patch))).toThrow());
    it('accepts all nine actions and nullable actor names', () => {
        for (const action of Object.keys(auditActions)) expect(decodeAuditLogEntry(audit({ action, targetType: action.startsWith('user_') ? 'user' : action === 'course_hidden' ? 'course' : 'content_report' })).actorDisplayName).toBeNull();
    });
    it('rejects results outside the active filters, including the exclusive To instant', async () => {
        fetcher.mockResolvedValue(json(page(audit())));
        await expect(listAuditLogs({ actorId: id })).rejects.toMatchObject({ kind: 'protocol' });
        await expect(listAuditLogs({ occurredTo: audit().occurredAt })).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('shares only the read-only canonical FE20 user-search seam and preserves duplicate names as distinct IDs', async () => {
        const user = { userId: id, email: 'one@example.test', displayName: 'Same name', role: 'Administrator', accountStatus: 'active' };
        fetcher.mockResolvedValue(json(page(user, { content: [user, { ...user, userId: other, email: 'two@example.test' }], totalElements: 2 })));
        expect((await searchAdminUsers({ query: 'C++ & %_ 日本語' })).content).toHaveLength(2);
        const [url, init] = fetcher.mock.calls[0]; expect(new URL(url).pathname).toBe('/api/admin/users'); expect(new URL(url).searchParams.get('query')).toBe('C++ & %_ 日本語'); expect(init.method).toBe('GET');
        fetcher.mockResolvedValue(json(page({ ...user, passwordHash: 'forbidden' }))); await expect(searchAdminUsers()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([[201, 'application/json'], [200, 'text/html']])('rejects unexpected success status or media %s %s', async (status, media) => { fetcher.mockResolvedValue(json(page(metric()), status as number, media as string)); await expect(listCourseMetrics()).rejects.toMatchObject({ kind: 'protocol' }); });
    it('retains shared 401/cancellation ownership and refuses anonymous requests', async () => {
        await expect(listCourseMetrics(0, 20, { isCurrent: () => false })).rejects.toMatchObject({ kind: 'cancelled' }); expect(fetcher).not.toHaveBeenCalled();
        fetcher.mockResolvedValue(json({}, 401)); await expect(listCourseMetrics()).rejects.toMatchObject({ status: 401 }); expect(current).toBe(false);
        await expect(listAuditLogs()).rejects.toMatchObject({ status: 401 }); expect(fetcher).toHaveBeenCalledTimes(1);
    });
});

it.each([{ completionRatePercent: 34 }, { averageQuizScore: 76.451 }])('rejects contradictory metric precision/population %j', patch => {
    expect(() => decodeCourseMetrics(metric(patch))).toThrow();
});
it.each(['Renée', 'Rene\u0301e', '𠮷😀', '\u00a0', '\u2007', '\u202f'])('accepts producer-valid searchable names and Unicode without normalization: %s', async displayName => {
    fetcher.mockResolvedValue(json(page({ userId: id, email: 'synthetic@example.test', displayName, role: 'Learner', accountStatus: 'locked' })));
    expect((await searchAdminUsers({ query: displayName })).content[0].displayName).toBe(displayName);
});
it.each(['\0', '\ud800', '\udfff'])('rejects producer-invalid user search %j before fetching', query => {
    expect(() => searchAdminUsers({ query })).toThrow(); expect(fetcher).not.toHaveBeenCalled();
});


it('accepts producer non-breaking whitespace in titles and skill names without normalization', () => {
    expect(decodeCourseMetrics(metric({ title: '\u00a0' })).title).toBe('\u00a0');
    expect(decodeCourseMetricsDetail(detail({ masteryDistribution: [{ skillId: other, skillName: '\u2007', unknown: 3, learning: 0, mastered: 0, weak: 0 }] })).masteryDistribution[0].skillName).toBe('\u2007');
});
it.each(['time', 'tie'] as const)('rejects an audit page contradicting server-owned %s order', async kind => {
    fetcher.mockResolvedValue(json({ content: [audit(), audit({ id: 'ffffffff-ffff-ffff-ffff-ffffffffffff', occurredAt: kind === 'time' ? '2026-12-03T12:34:56.123457Z' : audit().occurredAt })], page: 0, size: 20, totalElements: 2, totalPages: 1 }));
    await expect(listAuditLogs()).rejects.toMatchObject({ kind: 'protocol' });
});


it('uses the CT01 producer limit in Unicode code points for CT12 display names', async () => {
    const user = { userId: id, email: 'synthetic@example.test', displayName: '😀'.repeat(100), role: 'Learner', accountStatus: 'active' };
    fetcher.mockResolvedValueOnce(json(page(user)));
    expect((await searchAdminUsers()).content[0].displayName).toBe(user.displayName);
    for (const displayName of ['😀'.repeat(101), 'Invalid\u0085name', 'Invalid\nname']) {
        fetcher.mockResolvedValueOnce(json(page({ ...user, displayName })));
        await expect(searchAdminUsers()).rejects.toMatchObject({ kind: 'protocol' });
    }
});
