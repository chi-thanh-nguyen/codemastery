// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appTheme } from '../../../../app/theme/theme';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { ApiError } from '../../../../shared/types/apiTypes';
import { hideAdminCourse, listAdminCourses } from '../api/adminCourseApi';
import type { AdminCourseChange } from '../types/adminCourseTypes';
import { AdminCoursesPage, ProductionAdminCoursesPage } from './AdminCoursesPage';
vi.mock('../api/adminCourseApi', () => ({ listAdminCourses: vi.fn(), hideAdminCourse: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = '00000000-0000-4000-8000-000000000001';
const row = { courseId: id, instructorId: id, title: 'A <plain> course', publicationStatus: 'published' as const, instructorDisplayName: null };
const hidden = { ...row, courseId: '00000000-0000-4000-8000-000000000002', title: 'Hidden course', publicationStatus: 'hidden' as const };
const page = { content: [row, hidden], page: 0, size: 20, totalElements: 2, totalPages: 1 };
let root: Root, host: HTMLDivElement, auth: AuthContextValue;
const button = (name: string, scope: ParentNode = document) => [...scope.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === name || b.getAttribute('aria-label') === name)!;
async function press(name: string, scope?: ParentNode) { const b = button(name, scope); expect(b).toBeTruthy(); await act(async () => b.click()); }
async function render(preview = false, onHide = vi.fn()) { await act(async () => root.render(<ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}>{preview
    ? <AdminCoursesPage courses={[{ id: 'sample', title: 'Sample course', publication: 'published', instructorName: null }]} onHide={onHide} /> : <ProductionAdminCoursesPage />}</AuthContext.Provider></ThemeProvider>)); }
beforeEach(() => {
    vi.resetAllMocks(); vi.mocked(listAdminCourses).mockResolvedValue(page); vi.mocked(hideAdminCourse).mockResolvedValue({ course: { ...row, publicationStatus: 'hidden' }, changed: true });
    auth = { generation: 1, user: { id, displayName: 'Admin', role: 'Administrator' }, isAuthenticated: true, restoring: false, isCurrent: () => true,
        login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/courses', consumeReturn: () => '/courses' };
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
describe('FE21 S24 production and preview presentation', () => {
    it('renders only approved columns, literal server text and the exact nullable-name fallback', async () => {
        await render(); expect(host.textContent).toContain('A <plain> course'); expect(host.textContent).toContain('Name unavailable');
        expect([...host.querySelectorAll('thead th')].map(h => h.textContent)).toEqual(['Title', 'Instructor', 'Publication', 'Actions']);
        expect(host.textContent).not.toContain('Enrolments'); expect(host.textContent).not.toContain('Publish course');
        expect(host.querySelectorAll('button[aria-label^="Hide course:"]')).toHaveLength(1); expect(host.querySelector('plain')).toBeNull(); expect(host.textContent).toContain('Showing 1–2 of 2 courses');
    });
    it('keeps draft search local until explicit submit and submits clearing to the server', async () => {
        await render(); const input = host.querySelector<HTMLInputElement>('input[aria-label="Search courses"]')!;
        await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'C++ %_'); input.dispatchEvent(new Event('input', { bubbles: true })); }); expect(listAdminCourses).toHaveBeenCalledTimes(1);
        await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); expect(vi.mocked(listAdminCourses).mock.calls.at(-1)?.[0]?.query).toBe('C++ %_');
        await press('Clear search courses'); expect(input.value).toBe(''); expect(document.activeElement).toBe(input); expect(vi.mocked(listAdminCourses).mock.calls.at(-1)?.[0]?.query).toBe('');
    });
    it('uses a server publication filter and server pagination controls', async () => {
        vi.mocked(listAdminCourses).mockResolvedValue({ ...page, totalElements: 21, totalPages: 2 }); await render();
        await press('Go to page 2'); expect(vi.mocked(listAdminCourses).mock.calls.at(-1)?.[0]?.page).toBe(1);
        await press('Hidden'); expect(vi.mocked(listAdminCourses).mock.calls.at(-1)?.[0]).toMatchObject({ page: 0, publicationStatus: 'hidden' });
    });
    it('confirms the exact destructive consequences with Cancel focused, and cancel never writes', async () => {
        await render(); await act(async () => button('Hide course: A <plain> course').focus()); await press('Hide course: A <plain> course');
        const dialog = document.querySelector('[role="dialog"]')!; expect(dialog.textContent).toContain('Learners will no longer see this course. Only its instructor can publish it again.');
        expect(document.activeElement?.textContent).toBe('Cancel'); await press('Cancel', dialog); expect(hideAdminCourse).not.toHaveBeenCalled();
    });
    it('locks an admitted hide against duplicate activation and dismissal while announcing progress', async () => {
        let resolve!: (result: AdminCourseChange) => void; vi.mocked(hideAdminCourse).mockReturnValueOnce(new Promise(r => { resolve = r; }));
        await render(); await press('Hide course: A <plain> course'); await press('Hide course');
        expect(button('Hide course').disabled).toBe(true); expect(button('Cancel').disabled).toBe(true); expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Hiding course');
        await act(async () => { button('Hide course').click(); resolve({ course: { ...row, publicationStatus: 'hidden' }, changed: true }); });
        expect(hideAdminCourse).toHaveBeenCalledTimes(1); expect(host.textContent).toContain('Course hidden.');
    });
    it.each([true, false])('presents actual changed=%s feedback and authoritative refreshed rows', async changed => {
        await render(); vi.mocked(listAdminCourses).mockResolvedValueOnce({ ...page, content: [{ ...row, publicationStatus: 'hidden' }, hidden] });
        vi.mocked(hideAdminCourse).mockResolvedValueOnce({ course: { ...row, publicationStatus: 'hidden' }, changed }); await press('Hide course: A <plain> course'); await press('Hide course');
        expect(host.textContent).toContain(changed ? 'Course hidden.' : 'No change was needed.'); expect(host.querySelector('[aria-label^="Hide course:"]')).toBeNull();
    });
    it.each([false, true])('distinguishes empty collection from filtered empty=%s', async filtered => {
        vi.mocked(listAdminCourses).mockResolvedValue({ ...page, content: [], totalElements: 0, totalPages: 0 }); await render(); if (filtered) await press('Hidden');
        expect(host.textContent).toContain(filtered ? 'No courses match' : 'No courses yet'); expect(host.textContent).toContain('0 courses');
    });
    it('shows safe read failures with a read-only retry', async () => {
        vi.mocked(listAdminCourses).mockRejectedValueOnce(new ApiError('network', 'private diagnostic')); await render(); expect(host.textContent).toContain('Courses could not be loaded'); expect(host.textContent).not.toContain('private diagnostic');
        await press('Try again'); expect(host.textContent).toContain(row.title); expect(hideAdminCourse).not.toHaveBeenCalled();
    });
    it('renders backend denial and removes management controls', async () => {
        vi.mocked(listAdminCourses).mockRejectedValueOnce(new ApiError('http', 'private', 403)); await render(); expect(host.textContent).toContain("You don't have access to this page"); expect(host.querySelector('form')).toBeNull();
    });
    it('preview stays fixture-only and reuses the approved hide confirmation', async () => {
        const onHide = vi.fn(); await render(true, onHide); await press('Hide course: Sample course'); expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Only its instructor can publish it again.'); await press('Hide course');
        expect(onHide).toHaveBeenCalledWith('sample'); expect(listAdminCourses).not.toHaveBeenCalled(); expect(hideAdminCourse).not.toHaveBeenCalled();
    });
});

it('an exited dialog recovery frame cannot steal focus from a reopened dialog or a new page', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.push(callback); return frames.length; });
    try {
        await render(); await press('Hide course: A <plain> course'); await press('Cancel');
        await act(async () => vi.advanceTimersByTime(300)); expect(frames.length).toBeGreaterThan(0);
        await press('Hide course: A <plain> course'); const cancel = button('Cancel'); expect(document.activeElement).toBe(cancel);
        await act(async () => { frames.splice(0).forEach(callback => callback(0)); }); expect(document.activeElement).toBe(cancel);
        await press('Cancel'); await act(async () => vi.advanceTimersByTime(300)); expect(frames.length).toBeGreaterThan(0);
        await act(async () => root.render(<h1 tabIndex={-1}>Next page</h1>)); const heading = host.querySelector('h1')!; heading.focus();
        await act(async () => { frames.splice(0).forEach(callback => callback(0)); }); expect(document.activeElement).toBe(heading);
    } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
});
