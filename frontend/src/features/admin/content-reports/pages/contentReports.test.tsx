// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { ThemeProvider } from '@mui/material';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { AuthContext, AuthProvider } from '../../../../app/providers/AuthProvider';
import { useAuth } from '../../../auth/hooks/useAuth';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { appTheme } from '../../../../app/theme/theme';
import { bindAuthSession } from '../../../../shared/api/httpClient';
import { listContentReports, decideContentReport } from '../api/adminReportApi';
import { REPORT_REQUEST_DEADLINE_MS, useReportQueue } from '../hooks/useReportQueue';
import { ContentReportQueuePage, ProductionContentReportQueuePage } from './ContentReportQueuePage';
import { ReportDetailDialog } from '../components/ReportDetailDialog';
import { reportRow } from '../types/contentReportTypes';
import type { ModerationReport, ModerationReportPage } from '../types/contentReportTypes';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = 'abcdefab-cdef-4abc-8def-abcdefabcdef', other = '00000000-0000-4000-8000-000000000002';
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
    unbind = bindAuthSession({ capture: () => ({ generation, accessToken: 'synthetic', expiresAt: performance.now() + 900000 }), isCurrent: value => value === generation, invalidate: () => { generation++; } });
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080');
    fetcher = vi.fn((_url: string, init: RequestInit) => Promise.resolve(json(init.method === 'PUT' ? outcome() : page())));
    vi.stubGlobal('fetch', fetcher);
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); unbind(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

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
        const hideButton = (root: ParentNode) => [...root.querySelectorAll('button')].find(node => node.textContent === 'Hide content')!;
        expect(hideButton(document).classList.contains('MuiButton-outlined')).toBe(true);
        await click('Hide content'); expect(writes()).toHaveLength(0); const confirmation = [...document.querySelectorAll('[role="dialog"]')].at(-1)!;
        expect(hideButton(confirmation).classList.contains('MuiButton-contained')).toBe(true);
        expect(hideButton(confirmation).classList.contains('MuiButton-colorError')).toBe(true);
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

const observed = vi.hoisted(() => ({ confirmation: null as import('../../../../shared/components/ConfirmDialog').ConfirmDialogProps | null }));
vi.mock('../../../../shared/components/ConfirmDialog', async original => {
    const actual = await original<typeof import('../../../../shared/components/ConfirmDialog')>();
    return { ConfirmDialog: (props: import('../../../../shared/components/ConfirmDialog').ConfirmDialogProps) => {
        observed.confirmation = props;
        return <actual.ConfirmDialog {...props} />;
    } };
});
const confirmation = () => observed.confirmation!;
async function openReport() {
    await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label^="Review report"]')!.click());
}
describe('independent retained callback probes', () => {
    it.each(['hide', 'dismiss'])('cancelled Hide callback cannot authorize reopened %s confirmation', async decision => {
        await mount(<ProductionContentReportQueuePage />); await openReport(); await click('Hide content');
        const obsolete = confirmation(); await act(async () => obsolete.onCancel());
        await click(decision === 'hide' ? 'Hide content' : 'Dismiss report');
        await act(async () => obsolete.onConfirm()); expect(writes()).toHaveLength(0);
    });
    it('cancelled confirmation callback cannot close its replacement', async () => {
        await mount(<ProductionContentReportQueuePage />); await openReport(); await click('Hide content');
        const obsolete = confirmation(); await act(async () => obsolete.onCancel()); await click('Dismiss report');
        await act(async () => obsolete.onCancel()); expect(confirmation().open).toBe(true);
    });
    it('retained close cannot close a reopened selection of the same report', async () => {
        await mount(); await act(async () => queue.open(id)); const obsolete = queue.close;
        await act(async () => queue.close()); await act(async () => queue.open(id));
        await act(async () => obsolete()); expect(queue.selected?.reportId).toBe(id);
    });
    it('retained close cannot close a different report', async () => {
        fetcher.mockResolvedValueOnce(json(page([row, { ...row, reportId: other }])));
        await mount(); await act(async () => queue.open(id)); const obsolete = queue.close;
        await act(async () => queue.open(other)); await act(async () => obsolete()); expect(queue.selected?.reportId).toBe(other);
    });
    it('retained mutation callback cannot authorize reopened same-report selection', async () => {
        await mount(); await act(async () => queue.open(id)); const obsolete = queue.decide;
        await act(async () => queue.close()); await act(async () => queue.open(id));
        await act(async () => obsolete(id, 'hide')); expect(writes()).toHaveLength(0);
    });
    it('retained close cannot affect a replacement session', async () => {
        await mount(); await act(async () => queue.open(id)); const obsolete = queue.close;
        generation++; await mount(); await act(async () => queue.open(id)); await act(async () => obsolete()); expect(queue.selected?.reportId).toBe(id);
    });
    it('accepts the producer-valid zero width no-break reason verbatim', async () => {
        fetcher.mockResolvedValueOnce(json(page([{ ...row, reason: '\uFEFF' }])));
        expect((await listContentReports()).content[0].reason).toBe('\uFEFF');
    });
    it('invalidates confirm synchronously when Cancel and retained Confirm run in one turn', async () => {
        await mount(<ProductionContentReportQueuePage />); await openReport(); await click('Hide content');
        const obsolete = confirmation();
        await act(async () => { obsolete.onCancel(); obsolete.onConfirm(); });
        expect(writes()).toHaveLength(0);
    });
    it('keeps the newly opened decision when obsolete cancellation runs in the same turn', async () => {
        await mount(<ProductionContentReportQueuePage />); await openReport(); await click('Hide content');
        const obsolete = confirmation(); await act(async () => obsolete.onCancel());
        await act(async () => {
            [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Dismiss report')!.click();
            obsolete.onCancel(); obsolete.onConfirm();
        });
        expect(confirmation().open).toBe(true); expect(confirmation().confirmLabel).toBe('Dismiss report'); expect(writes()).toHaveLength(0);
        fetcher.mockResolvedValueOnce(json(outcome('dismiss'))).mockResolvedValueOnce(json(page([])));
        await act(async () => confirmation().onConfirm());
        expect(writes()).toHaveLength(1); expect(writes()[0][1].body).toBe('{"decision":"dismiss"}');
    });
    it('retires callbacks across detail unmount and same-report reopen', async () => {
        await mount(<ProductionContentReportQueuePage />); await openReport(); await click('Hide content'); const obsolete = confirmation();
        await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="Close report details"]')!.click());
        await openReport(); await click('Dismiss report');
        await act(async () => { obsolete.onConfirm(); obsolete.onCancel(); });
        expect(writes()).toHaveLength(0); expect(confirmation().open).toBe(true);
    });
    it('retires nested confirmation when Refresh replaces the authoritative queue snapshot', async () => {
        await mount(<ProductionContentReportQueuePage />); await openReport(); await click('Hide content'); const obsolete = confirmation();
        await click('Refresh'); await openReport(); await click('Dismiss report');
        await act(async () => { obsolete.onConfirm(); obsolete.onCancel(); });
        expect(writes()).toHaveLength(0); expect(confirmation().open).toBe(true);
    });
    it('rejects retained open/close/decide during same-turn snapshot invalidation', async () => {
        await mount(); await act(async () => queue.open(id)); const obsolete = queue;
        await act(async () => { queue.refresh(); obsolete.open(id); obsolete.close(); void obsolete.decide(id, 'hide'); });
        expect(queue.selected).toBeNull(); expect(writes()).toHaveLength(0);
        await act(async () => queue.open(id)); await act(async () => obsolete.decide(id, 'hide')); expect(writes()).toHaveLength(0);
    });
    it('does not let old-session completion release a newer write reservation', async () => {
        await mount(); await act(async () => queue.open(id)); const old = deferred<Response>(), next = deferred<Response>();
        fetcher.mockReturnValueOnce(old.promise); let oldWork!: Promise<void>;
        await act(async () => { oldWork = queue.decide(id, 'hide'); });
        generation++; await mount(); await act(async () => queue.open(id)); fetcher.mockReturnValueOnce(next.promise); let nextWork!: Promise<void>;
        await act(async () => { nextWork = queue.decide(id, 'dismiss'); });
        await act(async () => { old.resolve(json(outcome())); await oldWork; });
        expect(queue.pending).toBe(id); expect(queue.feedback).toBeNull();
        await act(async () => queue.decide(id, 'hide')); expect(writes()).toHaveLength(2);
        fetcher.mockResolvedValueOnce(json(page([]))); await act(async () => { next.resolve(json(outcome('dismiss'))); await nextWork; });
        expect(queue.pending).toBeNull(); expect(queue.feedback?.message).toContain('Report dismissed.');
    });
    it('preserves an admitted write across refresh/filter/close attempts', async () => {
        await mount(); await act(async () => queue.open(id)); const response = deferred<Response>(); fetcher.mockReturnValueOnce(response.promise);
        let work!: Promise<void>; await act(async () => { work = queue.decide(id, 'hide'); queue.refresh(); queue.setStatus('dismissed'); queue.close(); });
        expect(queue.pending).toBe(id); expect(queue.query.status).toBe('open'); expect(writes()[0][1].signal.aborted).toBe(false);
        fetcher.mockResolvedValueOnce(json(page([]))); await act(async () => { response.resolve(json(outcome())); await work; });
        expect(queue.feedback?.severity).toBe('success'); expect(writes()).toHaveLength(1);
    });
    it('does not enable follow-up actions after acknowledged success and failed reconciliation', async () => {
        await mount(); await act(async () => queue.open(id)); const obsolete = queue;
        fetcher.mockResolvedValueOnce(json(outcome())).mockResolvedValueOnce(json({}, 500));
        await act(async () => queue.decide(id, 'hide'));
        expect(queue.feedback?.severity).toBe('success'); expect(queue.error).toBeTruthy(); expect(queue.data).toBeUndefined();
        await act(async () => { obsolete.open(id); void obsolete.decide(id, 'dismiss'); }); expect(writes()).toHaveLength(1);
    });
    it('recovers focus to the queue heading when reconciliation removes the trigger', async () => {
        await mount(<ProductionContentReportQueuePage />); await openReport(); await click('Hide content');
        fetcher.mockResolvedValueOnce(json(outcome())).mockResolvedValueOnce(json(page([])));
        await act(async () => confirmation().onConfirm());
        expect(document.activeElement?.tagName).toBe('H1'); expect(document.activeElement?.textContent).toBe('Content reports');
    });
    it('retains component-instance safety under StrictMode and route unmount', async () => {
        await mount(<ProductionContentReportQueuePage />, true); await openReport(); await click('Hide content'); const obsolete = confirmation();
        await act(async () => root.render(null)); await mount(<ProductionContentReportQueuePage />, true); await openReport(); await click('Dismiss report');
        await act(async () => { obsolete.onConfirm(); obsolete.onCancel(); }); expect(writes()).toHaveLength(0); expect(confirmation().open).toBe(true);
    });
    it.each(['\u0085', '\u001c\u001f', '\u2007\u202f', 'text\u0000', '\ud800', '\udc00', 'x\ud800', '\udc00x', 'x\ud800y', 'x\udc00y', '\ud800\ud800', '\udc00\udc00', '\u0000\udc00'])('rejects non-producer reason %j', async reason => {
        fetcher.mockResolvedValueOnce(json(page([{ ...row, reason }]))); await expect(listContentReports()).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each(['\ufeff', ' \ufeff\n', '\u200b', 'Reported \ud83d\ude00', 'x\ud800\udc00y', 'x'.repeat(100000)])('accepts producer scalar reason %j without normalization', async reason => {
        fetcher.mockResolvedValueOnce(json(page([{ ...row, reason }]))); expect((await listContentReports()).content[0].reason).toBe(reason);
    });
    it.each(['00000000-0000-0000-0000-000000000000', 'ABCDEFAB-ABCD-ABCD-ABCD-ABCDEFABCDEF'])('accepts contract-valid UUID %s without version assumptions', async reportId => {
        fetcher.mockResolvedValueOnce(json(page([{ ...row, reportId }]))); expect((await listContentReports()).content[0].reportId).toBe(reportId);
    });
    it.each(['2026-11-29t01:00:00.123456z', '2026-11-29T03:00:00.123456+02:00', '2024-02-29T00:00:00Z'])('accepts valid timestamp %s', async createdAt => {
        fetcher.mockResolvedValueOnce(json(page([{ ...row, createdAt }]))); expect((await listContentReports()).content[0].createdAt).toBe(createdAt);
    });
});


describe('CodeRabbit lifecycle regressions through the actual CT16 transport', () => {
    function rotatingSession() {
        unbind();
        const signal = new AbortController().signal, expiresAt = performance.now() + 1000;
        let token = { generation, accessToken: 'token-A', expiresAt, signal };
        unbind = bindAuthSession({ capture: () => token, isCurrent: value => value === generation, invalidate: (value, bearer) => { if (value === generation && token.accessToken === bearer) generation++; } });
        return () => { token = { ...token, accessToken: 'token-B', expiresAt: expiresAt + 900000 }; };
    }
    it.each(['read', 'write'])('token A expiry after same-session renewal admits an acknowledged owned %s response', async kind => {
        vi.useFakeTimers(); const renew = rotatingSession();
        const response = deferred<Response>();
        let work: Promise<void> | undefined;
        if (kind === 'read') { fetcher.mockReturnValueOnce(response.promise); await mount(); }
        else {
            await mount(); await act(async () => queue.open(id)); fetcher.mockReturnValueOnce(response.promise);
            await act(async () => { work = queue.decide(id, 'hide'); });
        }
        const request = fetcher.mock.calls.at(-1)![1];
        expect(request.headers.get('Authorization')).toBe('Bearer token-A');
        renew(); await act(async () => vi.advanceTimersByTimeAsync(1001));
        expect(generation).toBe(1); expect(auth.isCurrent(1)).toBe(true); expect(request.signal.aborted).toBe(false);
        const acknowledged = page([{ ...row, reason: 'Acknowledged renewed-session snapshot' }]);
        const reconciled = page([{ ...row, reportId: other, reason: 'Authoritative post-decision snapshot' }]);
        fetcher.mockResolvedValueOnce(json(reconciled));
        await act(async () => { response.resolve(json(kind === 'read' ? acknowledged : outcome())); await work; });
        expect(queue.loading).toBe(false); expect(queue.pending).toBeNull();
        if (kind === 'read') {
            expect(queue.error).toBeUndefined(); expect(queue.data).toEqual(acknowledged);
            expect(fetcher).toHaveBeenCalledOnce();
            await act(async () => queue.refresh()); expect(queue.error).toBeUndefined();
            expect(queue.data).toEqual(reconciled); expect(fetcher).toHaveBeenCalledTimes(2);
        } else {
            expect(queue.feedback?.severity).toBe('success'); expect(queue.feedback?.message).toContain('Content hidden.');
            expect(queue.feedback?.message).not.toContain('outcome is unknown');
            expect(writes()).toHaveLength(1); expect(queue.data).toEqual(reconciled); expect(fetcher).toHaveBeenCalledTimes(3);
        }
        expect(fetcher.mock.calls.at(-1)![1].headers.get('Authorization')).toBe('Bearer token-B');
        expect(vi.getTimerCount()).toBe(0);
    });
    it.each(['read', 'write'])('true captured-bearer expiry without renewal still rejects owned %s completion', async kind => {
        vi.useFakeTimers(); rotatingSession();
        const response = deferred<Response>(); let work: Promise<void> | undefined;
        if (kind === 'read') { fetcher.mockReturnValueOnce(response.promise); await mount(); }
        else { await mount(); await act(async () => queue.open(id)); fetcher.mockReturnValueOnce(response.promise); await act(async () => { work = queue.decide(id, 'hide'); }); }
        await act(async () => vi.advanceTimersByTimeAsync(1001));
        await act(async () => { response.resolve(json(kind === 'read' ? page() : outcome())); await work; });
        expect(queue.loading).toBe(false); expect(queue.pending).toBeNull(); expect(queue.data).toBeUndefined();
        if (kind === 'read') expect(queue.error).toContain('interrupted');
        else { expect(queue.feedback?.severity).toBe('warning'); expect(queue.feedback?.message).toContain('outcome is unknown'); expect(writes()).toHaveLength(1); }
        expect(vi.getTimerCount()).toBe(0);
    });
    it('a superseded-bearer decision 401 is a refusal, preserves renewal and reconciles with B without replay', async () => {
        vi.useFakeTimers(); const renew = rotatingSession(); await mount(); await act(async () => queue.open(id));
        const response = deferred<Response>(); fetcher.mockReturnValueOnce(response.promise); let work!: Promise<void>;
        await act(async () => { work = queue.decide(id, 'hide'); });
        renew(); await act(async () => vi.advanceTimersByTimeAsync(1001));
        await act(async () => { response.resolve(json(null, 401)); await work; });
        expect(generation).toBe(1); expect(queue.feedback?.severity).toBe('error');
        expect(queue.feedback?.message).not.toContain('outcome is unknown'); expect(queue.data).toEqual(page());
        expect(writes()).toHaveLength(1); expect(fetcher).toHaveBeenCalledTimes(3);
        expect(fetcher.mock.calls.at(-1)![1].headers.get('Authorization')).toBe('Bearer token-B');
        expect(queue.loading).toBe(false); expect(queue.pending).toBeNull(); expect(vi.getTimerCount()).toBe(0);
    });
    it('a superseded read cancellation cannot replace the new snapshot or retry state', async () => {
        vi.useFakeTimers(); const renew = rotatingSession(), old = deferred<Response>(); fetcher.mockReturnValueOnce(old.promise);
        await mount(); renew(); await act(async () => queue.refresh()); const current = queue.data;
        await act(async () => { await vi.advanceTimersByTimeAsync(1001); old.resolve(json(page())); });
        expect(queue.data).toBe(current); expect(queue.error).toBeUndefined(); expect(vi.getTimerCount()).toBe(0);
    });
    it.each(['fetch', 'body'])('stalled write %s has one deadline, unknown outcome and one authoritative reconciliation without replay', async stage => {
        vi.useFakeTimers(); await mount(); await act(async () => queue.open(id));
        const late = deferred<Response>(); let stream!: ReadableStreamDefaultController<Uint8Array>;
        const response = stage === 'fetch' ? late.promise : Promise.resolve(new Response(new ReadableStream({ start(controller) { stream = controller; } }), { headers: { 'Content-Type': 'application/json' } }));
        fetcher.mockReturnValueOnce(response); let work!: Promise<void>;
        await act(async () => { work = queue.decide(id, 'hide'); });
        expect(queue.pending).toBe(id); expect(vi.getTimerCount()).toBe(1);
        const signal = writes()[0][1].signal; fetcher.mockResolvedValueOnce(json(page([])));
        await act(async () => { await vi.advanceTimersByTimeAsync(REPORT_REQUEST_DEADLINE_MS); await work; });
        expect(signal.aborted).toBe(true); expect(queue.pending).toBeNull(); expect(queue.feedback?.severity).toBe('warning');
        expect(queue.data?.content).toEqual([]); expect(fetcher).toHaveBeenCalledTimes(3); expect(writes()).toHaveLength(1); expect(vi.getTimerCount()).toBe(0);
        const data = queue.data, feedback = queue.feedback;
        await act(async () => {
            if (stage === 'fetch') late.resolve(json(outcome()));
            else { stream.enqueue(new TextEncoder().encode(JSON.stringify(outcome()))); stream.close(); }
        });
        expect(queue.data).toBe(data); expect(queue.feedback).toBe(feedback); expect(fetcher).toHaveBeenCalledTimes(3);
    });
    it('a successful response before the deadline clears timer and transport resources', async () => {
        vi.useFakeTimers(); await mount(); await act(async () => queue.open(id));
        await act(async () => queue.decide(id, 'hide'));
        const feedback = queue.feedback; expect(feedback?.severity).toBe('success'); expect(vi.getTimerCount()).toBe(0);
        expect(writes()[0][1].signal.aborted).toBe(true);
        await act(async () => vi.advanceTimersByTimeAsync(REPORT_REQUEST_DEADLINE_MS));
        expect(queue.feedback).toBe(feedback); expect(writes()).toHaveLength(1);
    });
    it.each(['fetch', 'body'])('stalled reconciliation %s releases loading to an explicit recoverable retry', async stage => {
        vi.useFakeTimers(); await mount(); await act(async () => queue.open(id));
        fetcher.mockResolvedValueOnce(json(outcome())).mockReturnValueOnce(stage === 'fetch' ? new Promise(() => {}) : Promise.resolve(new Response(new ReadableStream(), { headers: { 'Content-Type': 'application/json' } })));
        await act(async () => queue.decide(id, 'hide')); expect(queue.loading).toBe(true);
        const signal = fetcher.mock.calls.at(-1)![1].signal;
        await act(async () => vi.advanceTimersByTimeAsync(REPORT_REQUEST_DEADLINE_MS));
        expect(queue.loading).toBe(false); expect(queue.error).toContain('timed out'); expect(queue.feedback?.severity).toBe('success');
        expect(signal.aborted).toBe(true); expect(vi.getTimerCount()).toBe(0);
        await act(async () => queue.refresh()); expect(queue.data).toBeDefined(); expect(writes()).toHaveLength(1);
    });
    it('late completion after timeout cannot clear a newer write or overwrite its feedback', async () => {
        vi.useFakeTimers(); await mount(); await act(async () => queue.open(id));
        const old = deferred<Response>(), next = deferred<Response>(); fetcher.mockReturnValueOnce(old.promise); let first!: Promise<void>, second!: Promise<void>;
        await act(async () => { first = queue.decide(id, 'hide'); });
        await act(async () => { await vi.advanceTimersByTimeAsync(REPORT_REQUEST_DEADLINE_MS); await first; });
        await act(async () => queue.open(id)); fetcher.mockReturnValueOnce(next.promise);
        await act(async () => { second = queue.decide(id, 'dismiss'); });
        await act(async () => old.resolve(json(outcome()))); expect(queue.pending).toBe(id); expect(queue.feedback).toBeNull();
        await act(async () => { next.resolve(json(outcome('dismiss'))); await second; });
        expect(queue.feedback?.message).toContain('Report dismissed.'); expect(writes()).toHaveLength(2); expect(vi.getTimerCount()).toBe(0);
    });
    it.each(['replacement', 'logout', 'unmount'])('owner %s clears the deadline and suppresses obsolete timeout/feedback', async change => {
        vi.useFakeTimers(); await mount(); await act(async () => queue.open(id));
        const old = deferred<Response>(); fetcher.mockReturnValueOnce(old.promise); let work!: Promise<void>;
        await act(async () => { work = queue.decide(id, 'hide'); }); const signal = writes()[0][1].signal;
        if (change === 'unmount') await act(async () => root.render(null));
        else { generation++; if (change === 'logout') auth = { ...auth, isCurrent: () => false }; await mount(); }
        await act(async () => work); expect(signal.aborted).toBe(true); expect(vi.getTimerCount()).toBe(0);
        await act(async () => { await vi.advanceTimersByTimeAsync(REPORT_REQUEST_DEADLINE_MS); old.resolve(json(outcome())); });
        expect(queue.feedback).toBeNull(); expect(writes()).toHaveLength(1);
    });
    it('cancelled admission from a stale selection dispatches no PUT', async () => {
        vi.useFakeTimers(); await mount(); await act(async () => queue.open(id)); const old = queue.decide;
        await act(async () => queue.refresh()); await act(async () => old(id, 'hide'));
        expect(writes()).toHaveLength(0); expect(queue.feedback).toBeNull(); expect(vi.getTimerCount()).toBe(0);
    });
});

describe('CodeRabbit Unicode and UUID regression integrity', () => {
    it.each([
        ['a'.repeat(99) + '😀', 'a'.repeat(99) + '😀'],
        ['a'.repeat(100), 'a'.repeat(100)],
        ['a'.repeat(101), 'a'.repeat(100) + '…'],
        ['a'.repeat(99) + '😀x', 'a'.repeat(99) + '😀…'],
        ['😀'.repeat(101), '😀'.repeat(100) + '…'],
    ])('preserves scalar boundaries and full detail for presentation %#', (text, label) => {
        const result = reportRow({ ...row, postContent: text }); expect(result.targetLabel).toBe(label); expect(result.excerpt).toBe(text);
        expect(Array.from(result.targetLabel).some(c => c.codePointAt(0)! >= 0xd800 && c.codePointAt(0)! <= 0xdfff)).toBe(false);
    });
    it('accepts case-equivalent requested-ID membership but rejects mixed-case resolved-ID duplicates', async () => {
        expect(id.toUpperCase()).not.toBe(id);
        fetcher.mockResolvedValueOnce(json(outcome('hide', [id.toUpperCase()])));
        expect((await decideContentReport(id, { decision: 'hide' })).resolvedReportIds).toEqual([id.toUpperCase()]);
        fetcher.mockResolvedValueOnce(json(outcome('hide', [id, id.toUpperCase()])));
        await expect(decideContentReport(id, { decision: 'hide' })).rejects.toMatchObject({ kind: 'protocol' });
    });
});


describe('CodeRabbit same-session route departure recovery', () => {
    it('warns on return-before-commit, blocks duplicate admission, and reads again at the original deadline', async () => {
        vi.useFakeTimers(); await mount(); await act(async () => queue.open(id));
        const late = deferred<Response>(); fetcher.mockReturnValueOnce(late.promise); let work!: Promise<void>;
        await act(async () => { work = queue.decide(id, 'hide'); });
        const signal = writes()[0][1].signal;
        await act(async () => { await vi.advanceTimersByTimeAsync(5000); root.render(null); }); await work;
        expect(signal.aborted).toBe(true); expect(vi.getTimerCount()).toBe(0);
        // The server has admitted the write but has not committed: entry GET still says open.
        await mount(); expect(queue.data?.content).toEqual([row]); expect(queue.feedback?.severity).toBe('warning'); expect(queue.pending).toBe('reconciling');
        await act(async () => { queue.open(id); void queue.decide(id, 'dismiss'); queue.refresh(); });
        expect(queue.selected).toBeNull(); expect(writes()).toHaveLength(1);
        // Server commits after re-entry, before the original deadline. This is not a PUT replay.
        fetcher.mockResolvedValueOnce(json(page([])));
        await act(async () => vi.advanceTimersByTimeAsync(25000));
        expect(queue.pending).toBeNull(); expect(queue.data?.content).toEqual([]); expect(queue.feedback?.severity).toBe('warning');
        expect(fetcher).toHaveBeenCalledTimes(4); expect(writes()).toHaveLength(1); expect(vi.getTimerCount()).toBe(0);
        const data = queue.data, feedback = queue.feedback;
        await act(async () => late.resolve(json(outcome()))); expect(queue.data).toBe(data); expect(queue.feedback).toBe(feedback);
    });
    it('a departed write receipt does not cross replacement with the same user', async () => {
        vi.useFakeTimers(); await mount(); await act(async () => queue.open(id));
        fetcher.mockReturnValueOnce(new Promise(() => {})); let work!: Promise<void>;
        await act(async () => { work = queue.decide(id, 'hide'); });
        await act(async () => root.render(null)); await work; generation++;
        await mount(); expect(queue.pending).toBeNull(); expect(queue.feedback).toBeNull(); expect(vi.getTimerCount()).toBe(0);
        await act(async () => queue.open(id)); fetcher.mockResolvedValueOnce(json(outcome('dismiss'))); await act(async () => queue.decide(id, 'dismiss'));
        expect(writes()).toHaveLength(2); expect(queue.feedback?.message).toContain('Report dismissed.');
    });
    it('a second departure preserves the original deadline, and re-entry after it is bounded', async () => {
        vi.useFakeTimers(); await mount(); await act(async () => queue.open(id));
        fetcher.mockReturnValueOnce(new Promise(() => {})); let work!: Promise<void>;
        await act(async () => { work = queue.decide(id, 'hide'); });
        await act(async () => root.render(null)); await work; await mount();
        await act(async () => { await vi.advanceTimersByTimeAsync(10000); root.render(null); }); expect(vi.getTimerCount()).toBe(0);
        await act(async () => vi.advanceTimersByTimeAsync(25000));
        await mount(); await act(async () => vi.advanceTimersByTimeAsync(0));
        expect(queue.pending).toBeNull(); expect(queue.feedback?.severity).toBe('warning'); expect(queue.loading).toBe(false); expect(vi.getTimerCount()).toBe(0);
        expect(writes()).toHaveLength(1);
    });
});

it('route cleanup before dispatch creates no PUT and no unknown-outcome departure receipt', async () => {
    vi.useFakeTimers(); await mount(); await act(async () => queue.open(id)); let work!: Promise<void>;
    await act(async () => { work = queue.decide(id, 'hide'); flushSync(() => root.render(null)); }); await work;
    expect(writes()).toHaveLength(0); expect(vi.getTimerCount()).toBe(0);
    await mount(); expect(queue.feedback).toBeNull(); expect(queue.pending).toBeNull(); expect(queue.loading).toBe(false);
});


it('CR-03 real AuthProvider admits the delayed response after A expires and explicit Refresh uses B', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-29T09:00:00Z'));
    unbind();
    let live!: AuthContextValue, reads = 0, renewals = 0;
    const renewal = deferred<Response>(), staleRead = deferred<Response>();
    const encode = (value: unknown) => btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    const signed = (signature: string) => {
        const iat = Math.floor(Date.now() / 1000);
        return { accessToken: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id, sid: other, iss: 'codemastery', aud: 'codemastery-api', iat, exp: iat + 900 })}.${signature.repeat(42)}A`,
            tokenType: 'Bearer', expiresIn: 900, user: { id, displayName: 'Synthetic Administrator', role: 'Administrator' } };
    };
    const tokenA = signed('A');
    fetcher.mockImplementation((url: string) => {
        const path = new URL(url).pathname;
        if (path === '/api/auth/login') return Promise.resolve(json(tokenA));
        if (path === '/api/auth/refresh') {
            // Existing provider retry policy reaches a renewal near A's expiry. Do not
            // shorten token lifetime or mock an ApiError/cancelled result at the queue.
            renewals++;
            return renewals <= 5 ? Promise.reject(new TypeError('synthetic transient refresh failure')) : renewal.promise;
        }
        if (path === '/api/admin/content-reports') return ++reads === 2 ? staleRead.promise : Promise.resolve(json(page()));
        throw new Error(`Unexpected request: ${path}`);
    });
    function RealPage() { live = useAuth(); return <ProductionContentReportQueuePage />; }
    await mount(<AuthProvider refreshSessions restoreOnLoad={false}><RealPage /></AuthProvider>);
    await act(async () => { await live.login({ email: 'admin@example.com', password: 'SyntheticPassword1!' }); });
    const owner = live.generation;
    expect(document.querySelector('button[aria-label^="Review report"]')).not.toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(890000));
    expect(renewals).toBe(6); expect(live.generation).toBe(owner);
    await click('Refresh');
    const getA = fetcher.mock.calls.filter(([url]) => new URL(url).pathname === '/api/admin/content-reports').at(-1)![1];
    expect(getA.headers.get('Authorization')).toBe(`Bearer ${tokenA.accessToken}`);
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    const tokenB = signed('B');
    await act(async () => renewal.resolve(json(tokenB)));
    expect(live.generation).toBe(owner); expect(live.isCurrent(owner)).toBe(true);
    await act(async () => vi.advanceTimersByTimeAsync(6000));
    expect(getA.signal.aborted).toBe(false); expect(live.isCurrent(owner)).toBe(true);
    const delayed = page([{ ...row, postContent: 'Delayed same-session report snapshot' }]);
    const timers = vi.getTimerCount();
    await act(async () => staleRead.resolve(json(delayed)));
    expect(host.textContent).toContain('Delayed same-session report snapshot');
    expect(host.textContent).not.toContain('The request was interrupted. Please try again.');
    expect(host.textContent).not.toContain('Loading content reports');
    const refresh = [...host.querySelectorAll<HTMLButtonElement>('button')].find(n => n.textContent === 'Refresh')!;
    expect(refresh.disabled).toBe(false);
    expect([...host.querySelectorAll<HTMLButtonElement>('button')].find(n => n.textContent === 'Try again')).toBeUndefined();
    expect(live.generation).toBe(owner); expect(reads).toBe(2); expect(renewals).toBe(6);
    // The queue deadline settles; only the provider's expiry/renewal timers remain.
    expect(vi.getTimerCount()).toBe(timers - 1);
    await click('Refresh');
    const refreshed = fetcher.mock.calls.filter(([url]) => new URL(url).pathname === '/api/admin/content-reports').at(-1)![1];
    expect(refreshed.headers.get('Authorization')).toBe(`Bearer ${tokenB.accessToken}`);
    expect(reads).toBe(3); expect(writes()).toHaveLength(0);
    expect(document.querySelector('button[aria-label^="Review report"]')).not.toBeNull();
    expect(live.generation).toBe(owner); expect(live.isCurrent(owner)).toBe(true); expect(renewals).toBe(6);
});
