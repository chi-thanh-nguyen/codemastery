// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { appTheme } from '../../../app/theme/theme';
import { AuthContext } from '../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../app/providers/AuthProvider';
import { ApiError } from '../../../shared/types/apiTypes';
import { DiscussionPanel, LiveDiscussion, discussionTime } from './DiscussionPanel';
import { LessonReportAction, ReportContentDialog } from './ReportContentDialog';
import * as api from '../api/discussionApi';
vi.mock('../api/discussionApi', async original => ({ ...await original<object>(), createLessonDiscussionPost: vi.fn(), listLessonDiscussion: vi.fn(), reportDiscussionPost: vi.fn(), reportLesson: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const row = { id: id(5), authorId: id(4), authorDisplayName: 'Instructor', authorRole: 'Instructor' as const, mine: true, content: 'Question', createdAt: '2026-11-29T00:00:00Z', replies: [] };
const deferred = <T,>() => { let resolve!: (x: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };
let root: Root, host: HTMLDivElement, auth: AuthContextValue;
const controls = (scope: ParentNode = document) => [...scope.querySelectorAll<HTMLElement>('button,[role="menuitem"]')];
const button = (name: string, scope: ParentNode = document) => { const found = controls(scope).find(x => x.textContent?.trim() === name || x.getAttribute('aria-label') === name); expect(found, name).toBeTruthy(); return found as HTMLButtonElement; };
async function click(name: string, scope: ParentNode = document) { await act(async () => button(name, scope).click()); }
async function type(name: string, value: string) {
    const label = [...document.querySelectorAll('label')].find(label => label.textContent?.startsWith(name))!;
    const input = document.getElementById(label.htmlFor) as HTMLTextAreaElement;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); }); return input;
}
async function mount(child: React.ReactNode) { await act(async () => root.render(<ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}>{child}</AuthContext.Provider></ThemeProvider>)); }
const modal = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
beforeEach(() => {
    vi.resetAllMocks(); host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    auth = { user: { id: id(4), displayName: 'Person', role: 'Learner' }, generation: 1, isAuthenticated: true, restoring: false, isCurrent: n => n === 1, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/home', consumeReturn: () => '/home' };
    vi.mocked(api.listLessonDiscussion).mockResolvedValue({ content: [row], page: 0, size: 20, totalElements: 1, totalPages: 1 });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
it('renders plain text, names/monograms, Instructor/You and no hidden descendants, edit/delete or nested replies', async () => {
    const post = { id: id(5), author: '', role: 'Instructor' as const, mine: true, body: '<b>literal</b>\nhttps://example.test', createdAtLabel: '1 minute ago', replies: [{ id: id(6), author: 'Reply author', role: 'Learner' as const, body: 'reply', createdAtLabel: 'now' }] };
    await mount(<DiscussionPanel lessonTitle="Lesson" canReply onReply={vi.fn()} posts={[post, { ...post, id: id(8), hidden: true, body: 'hidden parent', replies: [{ ...post.replies[0], body: 'hidden child' }] }]} />);
    expect(host.querySelector('h2')?.textContent).toBe('Questions'); expect(host.textContent).toContain('Unknown user'); expect(host.textContent).toContain('Instructor'); expect(host.textContent).toContain('You');
    expect(host.textContent).toContain(post.body); expect(host.querySelector('b,a')).toBeNull(); expect(host.textContent).not.toContain('hidden parent'); expect(host.textContent).not.toContain('hidden child');
    expect(controls().filter(x => x.textContent === 'Reply')).toHaveLength(1); expect(host.textContent).not.toMatch(/Edit post|Delete post/);
});
it('admits one composer submit and keeps a failed question draft', async () => {
    const pending = deferred<unknown>(), onAsk = vi.fn().mockReturnValueOnce(pending.promise).mockRejectedValueOnce(new ApiError('http', 'Rejected', 400));
    await mount(<DiscussionPanel lessonTitle="Lesson" canReply posts={[]} onAsk={onAsk} />);
    const input = await type('Ask a question', '  exact\nquestion  '), form = input.closest('form')!;
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); expect(onAsk).toHaveBeenCalledTimes(1);
    await act(async () => pending.resolve(undefined)); expect(input.value).toBe('');
    await type('Ask a question', 'draft'); await click('Post question'); expect(input.value).toBe('draft'); expect(host.textContent).toContain('Rejected');
});
it('catches report failure, retains exact reason and never admits repeated form submission', async () => {
    const failure = new ApiError('http', 'Report refused', 400), onSubmit = vi.fn().mockRejectedValueOnce(failure), cancel = vi.fn();
    await mount(<ReportContentDialog open targetLabel="this post" onSubmit={onSubmit} onCancel={cancel} />);
    await type('Reason', ' \n'); await click('Report', modal()); expect(onSubmit).not.toHaveBeenCalled(); expect(modal().textContent).toContain('Please enter a reason');
    const input = await type('Reason', ' reason\n<script>literal</script> '); await click('Report', modal());
    expect(input.value).toBe(' reason\n<script>literal</script> '); expect(modal().textContent).toContain('Report refused'); expect(onSubmit).toHaveBeenCalledWith(input.value);
    const pending = deferred<void>(); onSubmit.mockReturnValueOnce(pending.promise); const form = input.closest('form')!;
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onSubmit).toHaveBeenCalledTimes(2); expect(button('Reporting…', modal()).disabled).toBe(true);
    await act(async () => pending.resolve());
    expect(modal().getAttribute('aria-labelledby')).toBeTruthy(); expect(modal().getAttribute('aria-describedby')).toBeTruthy();
});
it('never leaks a post dialog or successful receipt across Lesson changes', async () => {
    const report = deferred<{ id: string; status: 'open'; createdAt: string }>(); vi.mocked(api.reportDiscussionPost).mockReturnValueOnce(report.promise);
    await mount(<LiveDiscussion courseId={id(1)} lessonId={id(2)} lessonTitle="First" />);
    await click("More actions for Instructor's post"); await click('Report post'); await type('Reason', 'first target'); await click('Report', modal());
    const options = vi.mocked(api.reportDiscussionPost).mock.calls[0][3]!;
    await mount(<LiveDiscussion courseId={id(1)} lessonId={id(3)} lessonTitle="Second" />); expect(options.isCurrent?.()).toBe(false); expect(options.signal?.aborted).toBe(true);
    await act(async () => report.resolve({ id: id(8), status: 'open', createdAt: row.createdAt }));
    expect(document.body.textContent).not.toContain('Thanks. An administrator'); expect(document.querySelector('[role="dialog"]')).toBeNull();
});
it('shows receipt only after a valid current Lesson report and never performs a discussion read for the aside', async () => {
    const report = deferred<{ id: string; status: 'open'; createdAt: string }>(); vi.mocked(api.reportLesson).mockReturnValueOnce(report.promise);
    await mount(<LessonReportAction courseId={id(1)} lessonId={id(2)} />); await click('Report lesson'); await type('Reason', 'reason'); await click('Report', modal());
    expect(document.body.textContent).not.toContain('Thanks.'); expect(api.listLessonDiscussion).not.toHaveBeenCalled();
    await act(async () => report.resolve({ id: id(8), status: 'open', createdAt: row.createdAt })); expect(document.body.textContent).toContain('Thanks. An administrator will review this report.');
});
it('keeps a lost report outcome explicit and requires deliberate permission to try again inside the focus trap', async () => {
    vi.mocked(api.reportLesson).mockRejectedValueOnce(new ApiError('network', 'network'));
    await mount(<LessonReportAction courseId={id(1)} lessonId={id(2)} />); await click('Report lesson'); const input = await type('Reason', 'retained reason'); await click('Report', modal());
    expect(input.value).toBe('retained reason'); expect(modal().textContent).toContain('report may already exist'); expect(button('Report', modal()).disabled).toBe(true);
    await click('Allow another attempt', modal()); expect(button('Report', modal()).disabled).toBe(false); expect(api.reportLesson).toHaveBeenCalledTimes(1);
});
it('offers reply posting with no deeper composer and preserves failed replies', async () => {
    const onReply = vi.fn().mockRejectedValue(new ApiError('http', 'Reply refused', 400));
    await mount(<DiscussionPanel lessonTitle="Lesson" posts={[{ id: id(5), author: 'Name', role: 'Learner', createdAtLabel: 'now', body: 'question', replies: [] }]} canReply onReply={onReply} />);
    await click('Reply'); const input = await type('Your reply', 'failed draft'); await click('Post reply'); expect(input.value).toBe('failed draft'); expect(host.textContent).toContain('Reply refused');
});
it('uses relative past and future timestamps instead of absolute locale strings', () => {
    const now = Date.parse('2026-11-29T12:00:00Z'); expect(discussionTime('2026-11-29T11:58:00Z', now)).toBe('2 minutes ago');
    expect(discussionTime('2026-11-29T13:00:00Z', now)).toBe('in 1 hour'); expect(discussionTime('2026-11-29T12:00:00Z', now)).toBe('Just now');
});

it('keeps the production reply composer mounted and its failed draft when pending ownership changes', async () => {
    vi.mocked(api.createLessonDiscussionPost).mockRejectedValueOnce(new ApiError('http','Reply refused',400));
    await mount(<LiveDiscussion courseId={id(1)} lessonId={id(2)} lessonTitle="Lesson"/>);
    await click('Reply'); const input=await type('Your reply','retained production reply'); await click('Post reply');
    expect(input.isConnected).toBe(true); expect(input.value).toBe('retained production reply'); expect(input.disabled).toBe(false);
    expect(host.textContent).toContain('Reply refused'); expect(api.createLessonDiscussionPost).toHaveBeenCalledTimes(1);
});
