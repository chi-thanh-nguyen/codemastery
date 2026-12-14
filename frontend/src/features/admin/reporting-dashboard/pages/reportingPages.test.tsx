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
import { auditTimeParts } from '../components/AuditLogTable';
import { auditActions, listAuditLogs, listCourseMetrics, readCourseMetrics } from '../api/reportingApi';
import { searchAdminUsers } from '../../user-management/api/adminUserApi';
import { AuditLogPage, LiveAuditLogPage, auditDateBounds } from './AuditLogPage';
import { ReportingDashboardPage, LiveReportingDashboardPage } from './ReportingDashboardPage';
vi.mock('../api/reportingApi', async original => ({ ...await original<object>(), listAuditLogs: vi.fn(), listCourseMetrics: vi.fn(), readCourseMetrics: vi.fn() }));
vi.mock('../../user-management/api/adminUserApi', () => ({ searchAdminUsers: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002';
const row = { courseId: id, title: 'A hidden course', publicationStatus: 'hidden' as const, activeEnrollments: 0, completedEnrollments: 0, leftEnrollments: 1, joinedLearners: 0, completedLearners: 0, completionRatePercent: null, averageQuizScore: null, scoredLearnerQuizPairs: 0 };
const page = { content: [row, { ...row, courseId: other, title: 'Scored course', activeEnrollments: 1, joinedLearners: 1, completionRatePercent: 0, averageQuizScore: 87.45, scoredLearnerQuizPairs: 1 }], page: 0, size: 20, totalPages: 1, totalElements: 2 };
const logs = { content: [{ id, actorId: other, actorDisplayName: null, action: 'course_hidden' as const, targetType: 'course' as const, targetReference: id, occurredAt: '2026-12-03T12:34:56.123456Z' }], page: 0, size: 20, totalPages: 1, totalElements: 1 };
let host: HTMLDivElement, root: Root, auth: AuthContextValue;
async function render(screen: 'metrics' | 'audit' | 'preview' = 'metrics') { await act(async () => root.render(<ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}>{screen === 'metrics' ? <LiveReportingDashboardPage /> : screen === 'audit' ? <LiveAuditLogPage /> : <><ReportingDashboardPage courses={[]} selectedCourseId="" onCourseChange={vi.fn()} distribution={[]} /><AuditLogPage entries={[]} /></>}</AuthContext.Provider></ThemeProvider>)); }
const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === name || b.getAttribute('aria-label') === name)!;
async function press(name: string) { expect(button(name)).toBeTruthy(); await act(async () => button(name).click()); }
const input = (label: string) => { const el = [...host.querySelectorAll('label')].find(el => el.textContent === label)!; expect(el).toBeTruthy(); return document.getElementById(el.htmlFor) as HTMLInputElement; };
async function fill(label: string, value: string) { await act(async () => { const el = input(label); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); }); }
async function submit(label: string) { await act(async () => host.querySelector(`form[aria-label="${label}"]`)!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); }
beforeEach(() => {
    vi.resetAllMocks();
    auth = { generation: 1, user: { id, displayName: 'Admin', role: 'Administrator' }, isAuthenticated: true, restoring: false, isCurrent: () => true, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/admin', consumeReturn: () => '/admin' };
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    vi.mocked(listCourseMetrics).mockResolvedValue(page); vi.mocked(readCourseMetrics).mockResolvedValue({ ...row, masteryDistribution: [{ skillId: other, skillName: 'No learners skill', unknown: 0, learning: 0, mastered: 0, weak: 0 }] });
    vi.mocked(listAuditLogs).mockResolvedValue(logs); vi.mocked(searchAdminUsers).mockResolvedValue({ content: [], page: 0, size: 20, totalPages: 0, totalElements: 0 });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
describe('FE23 S23/S24 presentation and correction paths', () => {
    it('renders the complete course table, hidden markers, definitions, null reasons and score precision', async () => {
        await render(); const table = host.querySelector('section[aria-label="Per-course metrics"]')!;
        expect([...table.querySelectorAll('thead th')].map(el => el.textContent)).toEqual(['Course', 'Joined learners', 'Active', 'Completed', 'Left', 'Completion rate', 'Average quiz score', 'Scored learner–quiz pairs']);
        expect(table.textContent).toContain('Hidden'); expect(table.textContent).toContain('— · No joined learners'); expect(table.textContent).toContain('— · No scored quizzes'); expect(table.textContent).toContain('87.45%'); expect(table.textContent).toContain('placement diagnostics are excluded');
        expect(table.querySelectorAll('thead [tabindex="0"]')).toHaveLength(8);
        expect(host.textContent).toContain('Joined learners by course'); expect(host.textContent).not.toContain('Average quiz score by course'); expect(host.textContent).toContain('No joined learners');
        expect(listCourseMetrics).toHaveBeenCalledTimes(1); expect(readCourseMetrics).not.toHaveBeenCalled();
    });
    it('reserves empty charts for a successful empty page and preserves chart choices across a failed refresh', async () => {
        await render();
        await press('Show as table');
        let fail!: (error: Error) => void;
        vi.mocked(listCourseMetrics).mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
        await press('Refresh');
        expect(host.textContent).toContain('Loading course metrics…');
        expect(host.textContent).not.toContain('No data for this selection.');
        expect(host.textContent).not.toContain('Joined learners by course');
        await act(async () => fail(new ApiError('network', 'offline')));
        expect(host.textContent).toContain("Couldn't load metrics");
        expect(host.textContent).not.toContain('No data for this selection.');
        await press('Try again');
        expect(host.querySelector('caption')?.textContent).toBe('Joined learners by course');
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Per-course metrics');
    });
    it('offers equivalent numbers for both charts and four-state mastery', async () => {
        await render(); await press('A hidden course'); const toggles = [...host.querySelectorAll<HTMLButtonElement>('button')].filter(b => b.textContent === 'Show as table'); expect(toggles).toHaveLength(3);
        await act(async () => { for (const toggle of toggles) toggle.click(); });
        expect([...host.querySelectorAll('caption')].map(el => el.textContent)).toEqual(expect.arrayContaining(['Joined learners by course', 'Completion rate by course', 'Mastery distribution by skill']));
        expect(host.textContent).toContain('Unknown'); expect(host.textContent).toContain('Learning'); expect(host.textContent).toContain('Mastered'); expect(host.textContent).toContain('Weak');
    });
    it('shows detail-specific failure and retries only detail', async () => {
        vi.mocked(readCourseMetrics).mockRejectedValueOnce(new ApiError('network', 'offline')); await render(); await press('A hidden course'); expect(host.textContent).toContain("Couldn't load course mastery"); expect(host.textContent).toContain('A hidden course');
        await press('Try again'); expect(document.activeElement?.getAttribute('aria-label')).toBe('Selected course mastery'); expect(readCourseMetrics).toHaveBeenCalledTimes(2); expect(listCourseMetrics).toHaveBeenCalledTimes(1);
    });
    it('reports no skills and no courses as separate empty states', async () => {
        vi.mocked(readCourseMetrics).mockResolvedValue({ ...row, masteryDistribution: [] }); await render(); await press('A hidden course'); expect(host.textContent).toContain('No skills in this course.');
        vi.mocked(listCourseMetrics).mockResolvedValue({ ...page, content: [], totalPages: 0, totalElements: 0 }); await press('Refresh'); expect(host.textContent).toContain('No courses yet'); expect(host.textContent?.match(/No data for this selection\./g)).toHaveLength(2); expect(host.textContent).not.toContain('Course for mastery distribution');
    });
    it('preserves full audit precision, the approved fallback, labels and code typography', async () => {
        await render('audit'); expect(host.textContent).toContain('Unknown user'); expect(host.querySelector('time')?.textContent).toBe('2026-12-03T12:34:56.123456Z');
        expect(host.textContent).toContain('Course hidden'); expect([...host.querySelectorAll('code')].map(el => el.textContent)).toEqual(['course_hidden', `Course${id}`]);
        expect(host.textContent).toContain(other); expect(input('Target UUID')).toBeTruthy();
        expect([...host.querySelectorAll('time > span')].map(el => el.textContent)).toEqual(['2026-12-03', 'T12:34:56.123456Z']);
        expect(host.querySelector('time')?.getAttribute('datetime')).toBe(logs.content[0].occurredAt);
        expect(host.textContent).toContain('Showing 1 of 1 entry'); expect(host.textContent).not.toContain('1 entries');
    });
    it('keeps all correction controls after validation errors and request failures', async () => {
        await render('audit'); await fill('Target UUID', 'invalid'); await submit('Audit filters'); expect(host.textContent).toContain('Enter a valid Target UUID.'); expect(document.activeElement).toBe(host.querySelector('[role="alert"]')); expect(input('Target UUID').getAttribute('aria-describedby')).toBe(document.activeElement?.id); expect(listAuditLogs).toHaveBeenCalledTimes(1);
        await fill('Target UUID', id); vi.mocked(listAuditLogs).mockRejectedValueOnce(new ApiError('network', 'offline')); await submit('Audit filters'); expect(host.textContent).toContain("Couldn't load audit log"); expect(input('Target UUID').value).toBe(id); expect(input('From (UTC)')).toBeTruthy();
        await press('Try again'); expect(document.activeElement?.getAttribute('aria-label')).toBe('Audit results'); expect(vi.mocked(listAuditLogs).mock.calls.at(-1)?.[0]?.targetReference).toBe(id); expect(host.textContent).toContain('Unknown user');
    });
    it.each(['uuid', 'dates'] as const)('refocuses every invalid %s submission, preserves the draft and accepts a correction', async kind => {
        await render('audit');
        if (kind === 'uuid') await fill('Target UUID', 'invalid');
        else { await fill('From (UTC)', '2026-12-04'); await fill('To (UTC, inclusive)', '2026-12-03'); }
        const message = kind === 'uuid' ? 'Enter a valid Target UUID.' : 'From must be on or before To.';
        for (let attempt = 0; attempt < 2; attempt++) {
            button('Apply filters').focus(); await submit('Audit filters');
            const summaries = host.querySelectorAll('[role="alert"]'); expect(summaries).toHaveLength(1);
            expect(summaries[0].textContent).toContain(message); expect(document.activeElement).toBe(summaries[0]);
            expect(input(kind === 'uuid' ? 'Target UUID' : 'From (UTC)').getAttribute('aria-describedby')).toBe(summaries[0].id);
            expect(input(kind === 'uuid' ? 'Target UUID' : 'From (UTC)').value).toBe(kind === 'uuid' ? 'invalid' : '2026-12-04');
            expect(listAuditLogs).toHaveBeenCalledTimes(1);
        }
        if (kind === 'uuid') await fill('Target UUID', id);
        else await fill('To (UTC, inclusive)', '2026-12-04');
        button('Apply filters').focus(); await submit('Audit filters');
        expect(host.querySelector('[role="alert"]')).toBeNull(); expect(document.activeElement).toBe(button('Apply filters'));
        expect(listAuditLogs).toHaveBeenCalledTimes(2);
        expect(vi.mocked(listAuditLogs).mock.calls.at(-1)?.[0]).toMatchObject(kind === 'uuid' ? { targetReference: id }
            : { occurredFrom: '2026-12-04T00:00:00.000Z', occurredTo: '2026-12-05T00:00:00.000Z' });
    });
    it('clears repeated validation without retaining an error or stale filters', async () => {
        await render('audit'); await fill('Target UUID', 'invalid');
        button('Apply filters').focus(); await submit('Audit filters');
        button('Apply filters').focus(); await submit('Audit filters');
        button('Clear filters').focus(); await press('Clear filters');
        expect(host.querySelector('[role="alert"]')).toBeNull(); expect(input('Target UUID').value).toBe('');
        expect(input('Target UUID').hasAttribute('aria-describedby')).toBe(false);
        expect(document.activeElement).toBe(button('Clear filters'));
        expect(vi.mocked(listAuditLogs).mock.calls.at(-1)?.[0]).not.toHaveProperty('targetReference');
    });
    it('selects Actors by UUID, disambiguates equal names and applies the selected user', async () => {
        const user = { userId: id, displayName: 'Same name', email: 'one@example.test', role: 'Administrator' as const, accountStatus: 'active' as const };
        vi.mocked(searchAdminUsers).mockResolvedValue({ content: [user, { ...user, userId: other, email: 'two@example.test' }], page: 0, size: 20, totalPages: 1, totalElements: 2 });
        await render('audit'); await fill('Search users for Actor', 'Same'); await submit('Actor search');
        await press(`Same name · two@example.test · ${other}`); await submit('Audit filters'); expect(vi.mocked(listAuditLogs).mock.calls.at(-1)?.[0]?.actorId).toBe(other);
        expect(host.textContent).toContain(`Actor: Same name · two@example.test · ${other}`); expect(searchAdminUsers).toHaveBeenCalledTimes(1);
    });
    it('keeps preview rendering isolated from reporting and user APIs', async () => { await render('preview'); expect(listCourseMetrics).not.toHaveBeenCalled(); expect(listAuditLogs).not.toHaveBeenCalled(); expect(searchAdminUsers).not.toHaveBeenCalled(); });
    it('exposes exactly nine approved action labels in the live selector', async () => {
        await render('audit'); const select = host.querySelector('[role="combobox"]')!;
        await act(async () => select.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })));
        const labels = [...document.querySelectorAll('[role="option"]')].map(el => el.textContent); expect(labels).toEqual(['All actions', ...Object.values(auditActions)]);
    });
});
describe('FE23 UTC calendar boundary decision', () => {
    it.each([
        ['2026-12-03', '2026-12-03', '2026-12-03T00:00:00.000Z', '2026-12-04T00:00:00.000Z'],
        ['2028-02-29', '2028-02-29', '2028-02-29T00:00:00.000Z', '2028-03-01T00:00:00.000Z'],
        ['2026-12-31', '2026-12-31', '2026-12-31T00:00:00.000Z', '2027-01-01T00:00:00.000Z'],
        ['2026-03-08', '2026-03-08', '2026-03-08T00:00:00.000Z', '2026-03-09T00:00:00.000Z'],
    ])('includes the final UTC day %s–%s independently of DST', (from, to, occurredFrom, occurredTo) => expect(auditDateBounds(from, to)).toEqual({ occurredFrom, occurredTo }));
    it('supports one-sided and empty ranges', () => { expect(auditDateBounds('', '')).toEqual({ occurredFrom: undefined, occurredTo: undefined }); expect(auditDateBounds('', '2026-12-03').occurredTo).toBe('2026-12-04T00:00:00.000Z'); });
    it.each([['2026-12-04', '2026-12-03'], ['2026-02-29', ''], ['invalid', ''], ['', '9999-12-31']])('rejects malformed/reversed/unrepresentable range %s %s', (from, to) => expect(() => auditDateBounds(from, to)).toThrow());
});

it.each(['metrics', 'actors'] as const)('keeps retry focus on a stable named region for %s', async kind => {
    if (kind === 'metrics') {
        vi.mocked(listCourseMetrics).mockRejectedValueOnce(new ApiError('network', 'offline'));
        await render(); await press('Try again');
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Per-course metrics');
        expect(listCourseMetrics).toHaveBeenCalledTimes(2);
    } else {
        vi.mocked(searchAdminUsers).mockRejectedValueOnce(new ApiError('network', 'offline'));
        await render('audit'); await fill('Search users for Actor', 'Current draft'); await submit('Actor search'); await press('Try again');
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Actor filter');
        expect(input('Search users for Actor').value).toBe('Current draft');
        expect(searchAdminUsers).toHaveBeenCalledTimes(2);
    }
});


describe('Audit timestamp readable boundary', () => {
    it.each([
        '2026-12-03T12:34:56.123456Z', '2026-12-03T12:34:56Z',
        '2026-01-01T00:02:03.000007+07:00', '2026-12-03T12:34:56.999999-05:30',
        '2026-12-03t12:34:56.123456z',
    ])('preserves exact timestamp precision and offset for %s', value => {
        const parts = auditTimeParts(value)!;
        expect(parts.date).toHaveLength(10); expect(parts.date + parts.time).toBe(value);
    });
    it('keeps caller-formatted preview labels unchanged', () => expect(auditTimeParts('3 Dec 2026, 12:34 UTC')).toBeNull());
});
