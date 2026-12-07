// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindAuthSession } from '../../../shared/api/httpClient';
import { countUnreadNotifications, listMyNotifications, markAllNotificationsRead, markNotificationRead } from './notificationApi';

const id = '00000000-0000-3000-8000-000000000001';
const row = { id, message: 'New content in "Course".\n<script>plain text</script>', read: false, createdAt: '2026-11-26T08:01:02.123456Z' };
const page = (content: unknown[] = [row], extra = {}) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: content.length ? 1 : 0, ...extra });
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
let fetcher: ReturnType<typeof vi.fn>, unbind: () => void, generation: number, invalidate: ReturnType<typeof vi.fn<(generation: number) => void>>;
beforeEach(() => {
    generation = 1; invalidate = vi.fn(); fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher); vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080');
    unbind = bindAuthSession({ capture: () => ({ generation, accessToken: 'synthetic', expiresAt: performance.now() + 60000 }), isCurrent: (value) => value === generation, invalidate: (value) => { invalidate(value); } });
});
afterEach(() => { unbind(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('CT11 consumption', () => {
    it('uses exactly the four authenticated operations without bodies or mutation replay', async () => {
        fetcher.mockResolvedValueOnce(json(page())).mockResolvedValueOnce(json({ unreadCount: 3 }))
            .mockResolvedValueOnce(json({ ...row, read: true })).mockResolvedValueOnce(json({ markedCount: 2 }));
        expect((await listMyNotifications()).content).toEqual([row]);
        expect(await countUnreadNotifications()).toEqual({ unreadCount: 3 });
        expect((await markNotificationRead(id)).read).toBe(true);
        expect(await markAllNotificationsRead()).toEqual({ markedCount: 2 });
        expect(fetcher.mock.calls.map(([url, init]) => [new URL(url).pathname + new URL(url).search, init.method])).toEqual([
            ['/api/me/notifications?unreadOnly=false&page=0&size=20', 'GET'], ['/api/me/notifications/unread-count', 'GET'],
            [`/api/me/notifications/${id}/read`, 'PUT'], ['/api/me/notifications/read-all', 'PUT'],
        ]);
        for (const [, init] of fetcher.mock.calls) {
            expect(init.headers.get('Authorization')).toBe('Bearer synthetic'); expect(init.body).toBeUndefined();
            expect(init.cache).toBe('no-store'); expect(init.credentials).toBe('omit'); expect(init.redirect).toBe('error');
        }
    });
    it.each(['2026-02-29T00:00:00Z', '2026-04-31T00:00:00Z', '2026-11-26', 'yesterday', '2026-11-26T24:00:00Z', '2026-11-26T12:00:00+24:00', '2026-11-26T12:00:00'])('rejects invalid timestamp %s', async (createdAt) => {
        fetcher.mockResolvedValue(json(page([{ ...row, createdAt }]))); await expect(listMyNotifications()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each(['2024-02-29t23:59:59.123456z', '2026-11-26T08:00:00+07:00', '2026-11-26T08:00:00Z'])('accepts an approved instant %s', async (createdAt) => {
        fetcher.mockResolvedValue(json(page([{ ...row, createdAt }]))); expect((await listMyNotifications()).content[0].createdAt).toBe(createdAt);
    });
    it.each([{ ...row, id: 'bad' }, { ...row, message: ' \n' }, { ...row, type: 'deadline' }, { ...row, read: 1 }, { ...row, createdAt: null }])('rejects malformed/extended rows', async (value) => {
        fetcher.mockResolvedValue(json(page([value]))); await expect(listMyNotifications()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([page([row], { page: 1 }), page([row], { size: 10 }), page([row], { totalPages: 3 }), page([row], { totalElements: -1 }), page([row], { totalElements: 20 }), page([row, row]), { ...page(), sort: 'id' }])('rejects incoherent pages', async (value) => {
        fetcher.mockResolvedValue(json(value)); await expect(listMyNotifications()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('accepts an empty out-of-range page and binds unread filtering to server data', async () => {
        fetcher.mockResolvedValueOnce(json(page([], { page: 4, totalElements: 1, totalPages: 1 })));
        expect((await listMyNotifications(false, 4)).content).toEqual([]);
        fetcher.mockResolvedValueOnce(json(page([{ ...row, read: true }])));
        await expect(listMyNotifications(true)).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([-1, 1.5, Number.MAX_SAFE_INTEGER, NaN])('rejects invalid page %s before fetch', async (index) => {
        await expect(listMyNotifications(false, index)).rejects.toMatchObject({ kind: 'validation' }); expect(fetcher).not.toHaveBeenCalled();
    });
    it.each([0, 101, 1.5])('rejects invalid size %s before fetch', async (size) => {
        await expect(listMyNotifications(false, 0, size)).rejects.toMatchObject({ kind: 'validation' }); expect(fetcher).not.toHaveBeenCalled();
    });
    it.each([-1, 1.5, '2', Number.MAX_SAFE_INTEGER + 1])('rejects invalid count %s', async (value) => {
        fetcher.mockResolvedValueOnce(json({ unreadCount: value })).mockResolvedValueOnce(json({ markedCount: value }));
        await expect(countUnreadNotifications()).rejects.toMatchObject({ kind: 'protocol' }); await expect(markAllNotificationsRead()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('rejects wrong-identity/read-state mutation responses and invalid input', async () => {
        fetcher.mockResolvedValueOnce(json(row)).mockResolvedValueOnce(json({ ...row, id: '00000000-0000-3000-8000-000000000002', read: true }));
        await expect(markNotificationRead(id)).rejects.toMatchObject({ kind: 'protocol' }); await expect(markNotificationRead(id)).rejects.toMatchObject({ kind: 'protocol' });
        await expect(markNotificationRead('../read-all')).rejects.toMatchObject({ kind: 'validation' }); expect(fetcher).toHaveBeenCalledTimes(2);
    });
    it('cancels an obsolete session response and does not replay a lost write', async () => {
        fetcher.mockImplementationOnce(async () => { generation++; return json(page()); });
        await expect(listMyNotifications()).rejects.toMatchObject({ kind: 'cancelled' });
        fetcher.mockRejectedValueOnce(new TypeError('offline')); await expect(markAllNotificationsRead()).rejects.toMatchObject({ kind: 'network' }); expect(fetcher).toHaveBeenCalledTimes(2);
    });
    it('honors explicit cancellation and current-session 401 invalidation', async () => {
        const controller = new AbortController(); controller.abort(); await expect(countUnreadNotifications({ signal: controller.signal })).rejects.toMatchObject({ kind: 'cancelled' });
        expect(fetcher).not.toHaveBeenCalled(); fetcher.mockResolvedValueOnce(new Response('', { status: 401 }));
        await expect(markAllNotificationsRead()).rejects.toMatchObject({ status: 401 }); expect(invalidate).toHaveBeenCalledWith(1); expect(fetcher).toHaveBeenCalledTimes(1);
    });
});

it.each(['COURSE', 'LESSON', 'ASSIGNMENT', 'QUIZ_RESULT', 'DISCUSSION'])('decodes the authoritative %s destination without inspecting message text', async kind => {
    const destination = { kind, courseId: id, resourceId: kind === 'COURSE' ? null : '00000000-0000-4000-8000-000000000002', ...(kind === 'QUIZ_RESULT' ? { quizId: id } : {}) };
    fetcher.mockResolvedValueOnce(json(page([{ ...row, destination }]))).mockResolvedValueOnce(json({ ...row, read: true, destination }));
    expect((await listMyNotifications()).content[0].destination).toEqual(destination);
    expect((await markNotificationRead(id)).destination).toEqual(destination);
});
it.each([
    { kind: 'QUIZ_RESULT', courseId: id, resourceId: id },
    { kind: 'QUIZ_RESULT', courseId: id, resourceId: id, quizId: 'bad' },
    null, {}, { kind: 'URL', courseId: id, resourceId: id },
    { kind: 'LESSON', courseId: '//evil.test', resourceId: id },
    { kind: 'LESSON', courseId: id, resourceId: '../other' },
    { kind: 'LESSON', courseId: id, resourceId: null },
    { kind: 'COURSE', courseId: id, resourceId: id },
    { kind: 'LESSON', courseId: id, resourceId: id, url: 'https://evil.test' },
])('refuses malformed destination metadata without a link or message-based fallback: %j', async destination => {
    fetcher.mockResolvedValue(json(page([{ ...row, destination }])));
    await expect(listMyNotifications()).rejects.toMatchObject({ kind: 'protocol' });
});

import { readNotificationActivity } from './notificationApi';

describe('typed owner activity contract', () => {
    const courseId = '10000000-0000-4000-8000-000000000001';
    const destination = { kind: 'ASSIGNMENT', courseId, resourceId: id };
    it('reads one unfiltered owner page and preserves classification; never marks read', async () => {
        fetcher.mockResolvedValue(json(page([{ ...row, type: 'DEADLINE', destination }], { size: 5 })));
        const result = await readNotificationActivity();
        expect(result.content[0]).toMatchObject({ type: 'DEADLINE', destination, read: false });
        expect(fetcher).toHaveBeenCalledTimes(1);
        const url = new URL(fetcher.mock.calls[0][0]);
        expect(url.pathname).toBe('/api/me/notifications/activity');
        expect([...url.searchParams.keys()].sort()).toEqual(['page', 'size']);
        expect(fetcher.mock.calls[0][1].method).toBe('GET');
    });
    it.each([
        { ...row }, { ...row, type: 'DEADLINE' }, { ...row, type: 'DEADLINE', destination, read: true },
        { ...row, type: 'RESULT', destination: { kind: 'DISCUSSION', courseId, resourceId: id } },
        { ...row, type: 'RECOMMENDATION', destination: { kind: 'LESSON', courseId, resourceId: id } },
    ])('fails closed on legacy, read or mismatched activity rows', async value => {
        fetcher.mockResolvedValue(json(page([value], { size: 5 })));
        await expect(readNotificationActivity()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('rejects an invalid page without a request', async () => {
        await expect(readNotificationActivity(-1)).rejects.toMatchObject({ kind: 'validation' });
        expect(fetcher).not.toHaveBeenCalled();
    });
    it('supports exact QUIZ and GRADING targets but rejects orphan Quiz context', async () => {
        for (const kind of ['QUIZ', 'GRADING']) {
            fetcher.mockResolvedValue(json(page([{ ...row, type: kind === 'QUIZ' ? 'CONTENT' : 'GRADING', destination: { kind, courseId, resourceId: id } }], { size: 5 })));
            expect((await readNotificationActivity()).content[0].destination?.kind).toBe(kind);
        }
        fetcher.mockResolvedValue(json(page([{ ...row, type: 'CONTENT', destination: { kind: 'QUIZ', courseId, resourceId: id, quizId: id } }], { size: 5 })));
        await expect(readNotificationActivity()).rejects.toMatchObject({ kind: 'protocol' });
    });
});
