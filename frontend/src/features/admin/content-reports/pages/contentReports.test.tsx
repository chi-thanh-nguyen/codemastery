// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { ThemeProvider } from '@mui/material';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { appTheme } from '../../../../app/theme/theme';
import { bindAuthSession } from '../../../../shared/api/httpClient';
import { listContentReports, decideContentReport } from '../api/adminReportApi';
import { useReportQueue } from '../hooks/useReportQueue';
import { ContentReportQueuePage, ProductionContentReportQueuePage } from './ContentReportQueuePage';
import { ReportDetailDialog } from '../components/ReportDetailDialog';
import { reportRow } from '../types/contentReportTypes';
import type { ModerationReport, ModerationReportPage } from '../types/contentReportTypes';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002';
const row: ModerationReport = {
    reportId: id, status: 'open', reason: 'Please review\nthis report', createdAt: '2026-11-29T01:00:00.123456Z', resolvedAt: null,
    reporterId: id, reporterDisplayName: 'Reporter', targetType: 'discussion_post', postId: id,
    postContent: '<img src=x onerror=alert(1)>\n  preserved  spaces\n**plain text**', postAuthorId: id, postAuthorDisplayName: null, postHidden: true,
    lessonId: id, lessonTitle: 'Lesson context', lessonPublicationStatus: 'published', courseId: id, courseTitle: 'Course context',
};
const page = (content: ModerationReport[] = [row], number = 0, total = content.length, size = 20): ModerationReportPage =>
    ({ content, page: number, size, totalElements: total, totalPages: Math.ceil(total / size) });
const outcome = (decision = 'hide', ids = [id]) => ({ decision, resolvedReportIds: ids, status: decision === 'hide' ? 'resolved' : 'dismissed', resolvedAt: '2026-11-29T02:00:00.123456Z' });
const json = (value: unknown, status = 200, media = 'application/json') => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': media } });
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };
let root: Root, host: HTMLDivElement, fetcher: ReturnType<typeof vi.fn>, unbind: () => void, generation: number, auth: AuthContextValue;
let queue: ReturnType<typeof useReportQueue>;
function Probe() { queue = useReportQueue(); return null; }
async function mount(children = <Probe />, strict = false) {
    await act(async () => root.render(<AuthContext.Provider value={auth}><ThemeProvider theme={appTheme}>{strict ? <StrictMode>{children}</StrictMode> : children}</ThemeProvider></AuthContext.Provider>));
}
async function click(text: string, within: ParentNode = document) {
    const button = [...within.querySelectorAll<HTMLButtonElement>('button')].find(element => element.textContent === text);
    expect(button).toBeTruthy(); await act(async () => button!.click());
}
const writes = () => fetcher.mock.calls.filter(([, init]) => init?.method === 'PUT');
beforeEach(() => {
    generation = 1;
    auth = { user: { id, displayName: 'Admin', role: 'Administrator' }, get generation() { return generation; }, isAuthenticated: true, restoring: false,
        isCurrent: value => value === generation, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/courses', consumeReturn: () => '/courses' };
    unbind = bindAuthSession({ capture: () => ({ generation, accessToken: 'synthetic', expiresAt: Date.now() + 900000 }), isCurrent: value => value === generation, invalidate: () => { generation++; } });
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080');
    fetcher = vi.fn((_url: string, init: RequestInit) => Promise.resolve(json(init.method === 'PUT' ? outcome() : page())));
    vi.stubGlobal('fetch', fetcher);
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); unbind(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('CT32 authenticated runtime boundary', () => {
    it('uses exact GET and PUT paths, query, headers and JSON without replay', async () => {
        expect((await listContentReports()).content[0]).toEqual(row);
        const [url, init] = fetcher.mock.calls[0];
        expect(url).toBe('http://localhost:8080/api/admin/content-reports?status=open&page=0&size=20');
        expect(init.credentials).toBe('omit'); expect(init.headers.get('Authorization')).toBe('Bearer synthetic');
        expect(await decideContentReport(id, { decision: 'hide' })).toEqual(outcome());
        expect(writes()).toHaveLength(1); expect(writes()[0][0]).toBe(`http://localhost:8080/api/admin/content-reports/${id}/decision`);
        expect(writes()[0][1].body).toBe('{"decision":"hide"}'); expect(writes()[0][1].headers.get('Content-Type')).toBe('application/json');
    });
    it('accepts nullable Lesson context and terminal reports', async () => {
        const lesson = { ...row, targetType: 'lesson' as const, postId: null, postContent: null, postAuthorId: null, postAuthorDisplayName: null, postHidden: null,
            reporterDisplayName: null, lessonTitle: null, lessonPublicationStatus: null, courseId: null, courseTitle: null, status: 'dismissed' as const, resolvedAt: outcome().resolvedAt };
        fetcher.mockResolvedValueOnce(json(page([lesson])));
        expect((await listContentReports('dismissed')).content).toEqual([lesson]);
    });
    it.each([
        ['invalid UUID', { reportId: 'not-an-id' }], ['missing nullable property', { postHidden: undefined }], ['wrong boolean', { postHidden: 'false' }],
        ['unknown status', { status: 'closed' }], ['wrong partition', { status: 'dismissed', resolvedAt: outcome().resolvedAt }],
        ['open with decision time', { resolvedAt: outcome().resolvedAt }], ['closed without time', { status: 'resolved' }],
        ['invalid day', { createdAt: '2026-02-30T00:00:00Z' }], ['no timezone', { createdAt: '2026-11-29T00:00:00' }], ['invalid hour', { createdAt: '2026-11-29T24:00:00Z' }],
        ['blank reason', { reason: ' \n' }], ['invalid enum', { lessonPublicationStatus: 'draft' }], ['post missing body', { postContent: null }],
        ['Lesson with post fields', { targetType: 'lesson' }], ['partial context', { lessonTitle: null }], ['unexpected field', { invented: true }],
    ])('rejects %s', async (_name, patch) => {
        fetcher.mockResolvedValueOnce(json(page([{ ...row, ...patch } as ModerationReport])));
        await expect(listContentReports()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([
        { page: 1 }, { size: 50 }, { totalPages: 2 }, { totalElements: -1 }, { totalElements: 1.5 }, { totalElements: Number.MAX_SAFE_INTEGER + 1 }, { content: [row, row], totalElements: 2 }, { content: [] },
    ])('rejects inconsistent page %j', async patch => {
        fetcher.mockResolvedValueOnce(json({ ...page(), ...patch })); await expect(listContentReports()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([
        { decision: 'dismiss' }, { status: 'dismissed' }, { resolvedReportIds: [] }, { resolvedReportIds: [other] },
        { resolvedReportIds: [id, id.toUpperCase()] }, { resolvedAt: null }, { resolvedAt: '2026-02-29T01:00:00Z' },
    ])('rejects an invalid decision response %j', async patch => {
        fetcher.mockResolvedValueOnce(json({ ...outcome(), ...patch })); await expect(decideContentReport(id, { decision: 'hide' })).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('allows multi-report hide but only a single selected dismissal', async () => {
        fetcher.mockResolvedValueOnce(json(outcome('hide', [id, other]))); expect((await decideContentReport(id, { decision: 'hide' })).resolvedReportIds).toEqual([id, other]);
        fetcher.mockResolvedValueOnce(json(outcome('dismiss', [id, other]))); await expect(decideContentReport(id, { decision: 'dismiss' })).rejects.toMatchObject({ kind: 'protocol' });
        fetcher.mockResolvedValueOnce(json(outcome('dismiss'))); expect((await decideContentReport(id, { decision: 'dismiss' })).status).toBe('dismissed');
    });
    it.each([[201, 'application/json'], [200, 'text/html']])('rejects unexpected status/media %s %s', async (status, media) => {
        fetcher.mockResolvedValueOnce(json(outcome(), status, media)); await expect(decideContentReport(id, { decision: 'hide' })).rejects.toMatchObject({ kind: 'protocol' }); expect(writes()).toHaveLength(1);
    });
    it('validates request bounds before transport', async () => {
        for (const [number, size] of [[-1, 20], [0, 101], [0, 0], [2147483648, 20]]) await expect(listContentReports('open', number, size)).rejects.toMatchObject({ kind: 'validation' });
        await expect(decideContentReport('invalid', { decision: 'hide' })).rejects.toMatchObject({ kind: 'validation' }); expect(fetcher).not.toHaveBeenCalled();
    });
    it('keeps the sent decision snapshot when its caller mutates the input object', async () => {
        const response = deferred<Response>(); fetcher.mockReturnValueOnce(response.promise);
        const body: { decision: 'hide' | 'dismiss' } = { decision: 'hide' };
        const work = decideContentReport(id, body); body.decision = 'dismiss'; response.resolve(json(outcome()));
        expect((await work).decision).toBe('hide'); expect(writes()[0][1].body).toBe('{"decision":"hide"}');
    });
    it('invalidates the current session on 401 without replaying a decision', async () => {
        fetcher.mockResolvedValueOnce(json({}, 401)); await expect(decideContentReport(id, { decision: 'hide' })).rejects.toMatchObject({ status: 401 });
        expect(generation).toBe(2); expect(writes()).toHaveLength(1);
    });
    it('rejects cancelled, superseded and replaced-session reads', async () => {
        const old = deferred<Response>(); fetcher.mockReturnValueOnce(old.promise);
        const work = listContentReports(); generation++; old.resolve(json(page())); await expect(work).rejects.toMatchObject({ kind: 'cancelled' });
        await expect(listContentReports('open', 0, 20, { isCurrent: () => false })).rejects.toMatchObject({ kind: 'cancelled' });
        const abort = new AbortController(); abort.abort(); await expect(listContentReports('open', 0, 20, { signal: abort.signal })).rejects.toMatchObject({ kind: 'cancelled' });
    });
});

describe('queue ownership and authoritative reconciliation', () => {
    it('reads once under normal mounting; filters reset pages and never derive global counts', async () => {
        await mount(); expect(queue.data?.content).toEqual([row]); expect(fetcher).toHaveBeenCalledTimes(1);
        fetcher.mockResolvedValueOnce(json(page([], 0)));
        await act(async () => queue.setStatus('resolved')); expect(new URL(fetcher.mock.calls.at(-1)![0]).searchParams.get('status')).toBe('resolved'); expect(queue.query.page).toBe(0);
    });
    it('supersedes stale responses after a filter changes', async () => {
        const old = deferred<Response>(); fetcher.mockReturnValueOnce(old.promise); await mount();
        fetcher.mockResolvedValueOnce(json(page())); await act(async () => queue.refresh());
        await act(async () => old.resolve(json(page([{ ...row, reason: 'stale' }])))); expect(queue.data?.content[0].reason).toBe(row.reason);
    });
    it('reconciles an empty later page including an entirely emptied queue', async () => {
        await mount(); fetcher.mockResolvedValueOnce(json(page([], 3, 0))).mockResolvedValueOnce(json(page([])));
        await act(async () => queue.setPage(3)); expect(queue.query.page).toBe(0); expect(queue.data?.totalElements).toBe(0);
    });
    it('bounds size changes and requests a new page zero', async () => {
        await mount(); fetcher.mockResolvedValueOnce(json(page([], 0, 0, 50))); await act(async () => queue.setSize(50));
        expect(queue.query.size).toBe(50); expect(queue.data?.size).toBe(50);
    });
    it('uses a synchronous lock, keeps pending truthful and reloads after a multi-report hide', async () => {
        await mount(); await act(async () => queue.open(id)); const write = deferred<Response>(); fetcher.mockReturnValueOnce(write.promise);
        let first!: Promise<void>, second!: Promise<void>;
        await act(async () => { first = queue.decide(id, 'hide'); second = queue.decide(id, 'dismiss'); });
        expect(writes()).toHaveLength(1); expect(queue.pending).toBe(id); expect(queue.feedback).toBeNull();
        fetcher.mockResolvedValueOnce(json(page([])));
        await act(async () => { write.resolve(json(outcome('hide', [id, other]))); await Promise.all([first, second]); });
        expect(queue.data?.content).toEqual([]); expect(queue.pending).toBeNull(); expect(queue.feedback?.severity).toBe('success');
    });
    it('rejects stale confirmation ownership after another report or query is selected synchronously', async () => {
        fetcher.mockResolvedValueOnce(json(page([row, { ...row, reportId: other }]))); await mount(); await act(async () => queue.open(id));
        await act(async () => { queue.open(other); void queue.decide(id, 'hide'); }); expect(writes()).toHaveLength(0);
        await act(async () => { queue.refresh(); void queue.decide(other, 'hide'); }); expect(writes()).toHaveLength(0);
    });
    it('reloads on 409 with exact feedback', async () => {
        await mount(); await act(async () => queue.open(id)); fetcher.mockResolvedValueOnce(json({}, 409)).mockResolvedValueOnce(json(page([])));
        await act(async () => queue.decide(id, 'dismiss')); expect(queue.feedback?.message).toBe('This report was already decided.'); expect(queue.data?.content).toEqual([]);
    });
    it.each(['network', 'protocol', 'server'])('does not claim success or replay an ambiguous %s outcome', async kind => {
        await mount(); await act(async () => queue.open(id));
        if (kind === 'network') fetcher.mockRejectedValueOnce(new TypeError('network'));
        else fetcher.mockResolvedValueOnce(kind === 'protocol' ? json({ invalid: true }) : json({}, 500));
        fetcher.mockResolvedValueOnce(json(page([]))); await act(async () => queue.decide(id, 'hide'));
        expect(queue.feedback?.severity).toBe('warning'); expect(queue.feedback?.message).toContain('outcome is unknown'); expect(writes()).toHaveLength(1); expect(queue.data?.content).toEqual([]);
    });
    it.each([400, 403, 404])('shows safe HTTP %s failure and reloads without replay', async status => {
        await mount(); await act(async () => queue.open(id)); fetcher.mockResolvedValueOnce(json({ detail: 'unsafe diagnostic' }, status)).mockResolvedValueOnce(json(page()));
        await act(async () => queue.decide(id, 'dismiss')); expect(queue.feedback?.severity).toBe('error'); expect(queue.feedback?.message).not.toContain('unsafe'); expect(writes()).toHaveLength(1);
    });
    it('keeps unknown outcome distinct from a failed reconciliation and blocks stale actions', async () => {
        await mount(); await act(async () => queue.open(id));
        fetcher.mockRejectedValueOnce(new TypeError('lost response')).mockResolvedValueOnce(json({}, 500));
        await act(async () => queue.decide(id, 'hide'));
        expect(queue.feedback?.severity).toBe('warning'); expect(queue.error).toBeTruthy(); expect(queue.data).toBeUndefined();
        await act(async () => queue.decide(id, 'hide')); expect(writes()).toHaveLength(1);
        await act(async () => queue.refresh()); expect(queue.data?.content).toEqual([row]); expect(writes()).toHaveLength(1);
    });
    it('retires old session reads and writes without publishing stale feedback', async () => {
        await mount(); await act(async () => queue.open(id)); const old = deferred<Response>(); fetcher.mockReturnValueOnce(old.promise);
        let pending!: Promise<void>; await act(async () => { pending = queue.decide(id, 'hide'); });
        generation++; await mount(); await act(async () => { old.resolve(json(outcome())); await pending; });
        expect(queue.feedback).toBeNull(); expect(queue.data?.content).toEqual([row]);
    });
    it('cancels on unmount and StrictMode does not replay writes', async () => {
        await mount(<Probe />, true); await act(async () => queue.open(id)); const old = deferred<Response>(); fetcher.mockReturnValueOnce(old.promise);
        let pending!: Promise<void>; await act(async () => { pending = queue.decide(id, 'dismiss'); });
        const signal = writes()[0][1].signal; await act(async () => root.render(null)); expect(signal.aborted).toBe(true);
        await act(async () => { old.resolve(json(outcome('dismiss'))); await pending; }); expect(writes()).toHaveLength(1);
    });
    it('provides read failure and explicit retry recovery', async () => {
        fetcher.mockResolvedValueOnce(json({}, 500)); await mount(); expect(queue.error).toBeTruthy();
        await act(async () => queue.refresh()); expect(queue.error).toBeUndefined(); expect(queue.data?.content).toEqual([row]);
    });
});

describe('S24 presentation and preview containment', () => {
    it('renders the full post verbatim as plain text, reason, hidden indicator and nullable names', async () => {
        await mount(<ProductionContentReportQueuePage />); const review = document.querySelector<HTMLButtonElement>('button[aria-label^="Review report"]')!;
        await act(async () => review.click()); const sheet = document.querySelector('[role="dialog"]')!;
        expect(sheet.textContent).toContain(row.postContent); expect(sheet.querySelector('img')).toBeNull(); expect(sheet.querySelector('strong')).toBeNull();
        expect(sheet.textContent).toContain(row.reason); expect(sheet.textContent).toContain('Hidden'); expect(sheet.textContent).toContain('Name unavailable');
        expect(sheet.textContent).toContain('Lesson context'); expect(sheet.textContent).toContain('Course context');
        const content = [...sheet.querySelectorAll('p')].find(node => node.textContent === row.postContent)!; expect(content.getAttribute('class')).toBeTruthy();
    });
    it('requires an explicit hide confirmation and submits only once', async () => {
        await mount(<ProductionContentReportQueuePage />); await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label^="Review report"]')!.click());
        await click('Hide content'); expect(writes()).toHaveLength(0); const confirmation = [...document.querySelectorAll('[role="dialog"]')].at(-1)!;
        expect(confirmation.textContent).toContain('This hides the post (or lesson) from learners and resolves every open report about it.');
        expect(document.activeElement?.textContent).toBe('Cancel');
        fetcher.mockResolvedValueOnce(json(outcome())).mockResolvedValueOnce(json(page([]))); await click('Hide content', confirmation);
        expect(writes()).toHaveLength(1); expect(document.body.textContent).toContain('Content hidden.');
    });
    it('keeps a terminal Lesson report read-only and displays its decision time', async () => {
        const report = reportRow({ ...row, targetType: 'lesson', status: 'resolved', resolvedAt: outcome().resolvedAt });
        await mount(<ReportDetailDialog report={report} onClose={vi.fn()} onHide={vi.fn()} onDismiss={vi.fn()} />);
        const sheet = document.querySelector('[role="dialog"]')!; expect(sheet.textContent).toContain('Resolved'); expect(sheet.textContent).toContain('Decision time');
        expect([...sheet.querySelectorAll('button')].some(button => button.textContent === 'Hide content' || button.textContent === 'Dismiss report')).toBe(false);
    });
    it('isolates preview data/actions from moderation transport', async () => {
        const hide = vi.fn(); await mount(<ContentReportQueuePage reports={[reportRow(row)]} onHide={hide} onDismiss={vi.fn()} />);
        await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label^="Review report"]')!.click()); await click('Hide content');
        await click('Hide content', [...document.querySelectorAll('[role="dialog"]')].at(-1)!); expect(hide).toHaveBeenCalledWith(id); expect(fetcher).not.toHaveBeenCalled();
    });
});
