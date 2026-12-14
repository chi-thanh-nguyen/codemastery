// @vitest-environment jsdom
import { act as reactAct, useState } from 'react';
import { createTestActHarness } from '../../../../shared/utils/testActHarness';
import type { TestActScope } from '../../../../shared/utils/testActHarness';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useParams } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { ApiError } from '../../../../shared/types/apiTypes';
import {
    createAssignment, createQuestion, createQuiz, deleteUnusedHiddenQuiz, deleteUnusedQuestion, listOwnedAssignments, listOwnedQuizzes,
    listQuestions, readOwnedAssignment, readOwnedQuiz, readQuestion, replaceAssignment, replaceUnusedHiddenQuiz, replaceUnusedQuestion,
    setAssignmentPublication, setQuizPublication,
} from '../api/assessmentAuthoringApi';
import type { B3Question, B3QuestionPage, B3QuizOwned, B3QuizOwnedPage, B5OwnedAssignment, B5OwnedAssignmentPage } from '../api/assessmentAuthoringApi';
import { createOwnedCourse, getOwnedCourse, listOwnedCourses, setOwnedCoursePublication, updateOwnedCourse } from '../api/instructorCourseApi';
import type { OwnedCourse } from '../api/instructorCourseApi';
import { AssessmentsPage, formatDeadlineDisplay, formatTimeLimit } from './QuestionBankPage';
import { QuizEditor, difficultySummary, timeLimitSeconds } from './QuizEditorPage';
import { AssignmentEditor } from './AssignmentEditorPage';
import { QuestionEditorSheet } from '../components/QuestionForm';
import type { SkillSource } from '../components/QuestionForm';
import { ShellNavigationContext, useShellNavigationRegistry } from '../../../../layouts/DashboardLayout';
import { AppRouter } from '../../../../routes';
import { NavigationHistoryProvider } from '../../../../shared/hooks/useNavigationHistory';
import { getCourseAdaptiveSettings, replaceCourseAdaptiveSettings, addCoursePrerequisite, createCourseSkill, getOwnedSkillGraph, mapCourseLessonSkill, removeCoursePrerequisite, unmapCourseLessonSkill, updateCourseSkill } from '../../skill-graph-editor/api/skillGraphApi';
import type { OwnedSkillGraph } from '../../skill-graph-editor/api/skillGraphApi';
import { listLessonDiscussion } from '../../../interaction/api/discussionApi';
import { instantMicros, localInputToRfc3339, resolveDeadlineIso, sameAssignment, sameInstant, toLocalDateTimeInput } from './AssignmentEditorPage';

import type { SharedCourseContextState } from '../hooks/useCourseEditor';
let sharedProbe: SharedCourseContextState;
// Observe the real owner without replacing its state or scheduling algorithm.
let causalReads: { reads: number; success: number; floor?: number; refusal?: 403 | 404; blocked: boolean }[] | null = null;
vi.mock('../hooks/useCourseEditor', async original => {
    const actual = await original<typeof import('../hooks/useCourseEditor')>();
    return { ...actual, useSharedCourseState: (courseId: string) => {
        const state = actual.useSharedCourseState(courseId); sharedProbe = state;
        causalReads?.push({ reads: vi.mocked(getOwnedCourse).mock.calls.length, success: state.course.successfulRead,
            floor: state.settingsAcknowledgment?.reconcileAfter, refusal: state.course.assignmentRefusal,
            blocked: state.course.assignmentWritesBlocked!() });
        return state;
    } };
});
// Simulates an independent consumer/read while a write is pending, without bypassing the new write barrier.
const refreshSharedCourse = () => act(async () => { sharedProbe.course.reload(); });

vi.mock('../api/assessmentAuthoringApi', async (original) => ({
    ...await original<object>(), listQuestions: vi.fn(), createQuestion: vi.fn(), readQuestion: vi.fn(), replaceUnusedQuestion: vi.fn(), deleteUnusedQuestion: vi.fn(),
    listOwnedQuizzes: vi.fn(), createQuiz: vi.fn(), readOwnedQuiz: vi.fn(), replaceUnusedHiddenQuiz: vi.fn(), deleteUnusedHiddenQuiz: vi.fn(), setQuizPublication: vi.fn(),
    listOwnedAssignments: vi.fn(), createAssignment: vi.fn(), readOwnedAssignment: vi.fn(), replaceAssignment: vi.fn(), setAssignmentPublication: vi.fn(),
}));
vi.mock('../api/instructorCourseApi', async (original) => ({
    ...await original<object>(), getOwnedCourse: vi.fn(), listOwnedCourses: vi.fn(), createOwnedCourse: vi.fn(), updateOwnedCourse: vi.fn(),
    setOwnedCoursePublication: vi.fn(),
}));
vi.mock('../../skill-graph-editor/api/skillGraphApi', async (original) => ({
    ...await original<object>(), getCourseAdaptiveSettings: vi.fn(), replaceCourseAdaptiveSettings: vi.fn(), getOwnedSkillGraph: vi.fn(), createCourseSkill: vi.fn(), updateCourseSkill: vi.fn(), addCoursePrerequisite: vi.fn(),
    removeCoursePrerequisite: vi.fn(), mapCourseLessonSkill: vi.fn(), unmapCourseLessonSkill: vi.fn(),
}));
vi.mock('../../../interaction/api/discussionApi', async original => ({
    ...await original<object>(), listLessonDiscussion: vi.fn(),
}));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const courseId = '00000000-0000-4000-8000-0000000000c1';
const loops = { id: '00000000-0000-4000-8000-0000000000a1', name: 'Loops', description: 'for and while' };
const arrays = { id: '00000000-0000-4000-8000-0000000000a2', name: 'Arrays', description: null };
const q = (n: number, patch: Partial<B3Question> = {}): B3Question => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, skillId: loops.id, prompt: `Question ${n}`,
    kind: 'single_choice', difficulty: 'easy', options: ['A', 'B'], correctOptions: [true, false], ...patch });
const quizId = '00000000-0000-4000-8000-0000000000f1';
const quiz = (patch: Partial<B3QuizOwned> = {}): B3QuizOwned => ({ id: quizId, courseId, title: 'Loops check', kind: 'practice', timeLimitSeconds: 95, published: false, questionCount: 2,
    questions: [{ position: 1, question: q(1) }, { position: 2, question: q(2) }], ...patch });
const questionPage = (content: B3Question[], patch: Partial<B3QuestionPage> = {}): B3QuestionPage => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: content.length ? 1 : 0, ...patch });
const quizPage = (content: B3QuizOwned[], patch: Partial<B3QuizOwnedPage> = {}): B3QuizOwnedPage => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: content.length ? 1 : 0, ...patch });
const lessonOneId = '00000000-0000-4000-8000-0000000000b1';
const lessonHiddenId = '00000000-0000-4000-8000-0000000000b2';
const assignmentId = '00000000-0000-4000-8000-0000000000d1';
const assignment = (patch: Partial<B5OwnedAssignment> = {}): B5OwnedAssignment => ({
    id: assignmentId,
    courseId,
    lessonId: lessonHiddenId,
    title: 'Loops Lab',
    instructions: '  # Lab instructions\nSubmit a ZIP.\n',
    deadlineAt: '2026-12-01T12:00:00.123456Z',
    publicationStatus: 'hidden',
    submissionCount: 4,
    gradedCount: 2,
    ...patch,
});
const assignmentPage = (content: B5OwnedAssignment[], patch: Partial<B5OwnedAssignmentPage> = {}): B5OwnedAssignmentPage => ({
    content, page: 0, size: 20, totalElements: content.length, totalPages: content.length ? 1 : 0, ...patch,
});
const ownedCourseFixture = (patch: Partial<OwnedCourse> = {}): OwnedCourse => ({
    id: courseId,
    title: 'Python Foundations',
    description: 'Variables, loops and functions.',
    publicationStatus: 'hidden',
    prerequisiteDescription: null,
    chapters: [{
        id: '00000000-0000-4000-8000-0000000000e1',
        title: 'Control Flow',
        position: 1,
        lessons: [
            { id: lessonOneId, chapterId: '00000000-0000-4000-8000-0000000000e1', title: 'For Loops', contentMarkdown: null, position: 1, publicationStatus: 'published', materials: [] },
            { id: lessonHiddenId, chapterId: '00000000-0000-4000-8000-0000000000e1', title: 'While Loops', contentMarkdown: null, position: 2, publicationStatus: 'hidden', materials: [] },
        ],
    }],
    ...patch,
});
const http = (status: number, message = 'The request conflicts with existing information.', fields?: Record<string, string>) =>
    new ApiError('http', message, status, undefined, fields);

let host: HTMLDivElement, root: Root, auth: AuthContextValue, skills: SkillSource, location = '';
let testActScope: TestActScope;
const { act, pause, admitTestScope, finishTestScope } = createTestActHarness(() => testActScope);
const scopedAct = act;
beforeEach(context => {
    admitTestScope();
    testActScope = { signal: context.signal, closed: false, pending: new Set(), timers: new Set() };
    vi.stubGlobal('ResizeObserver', class { observe() { /* jsdom */ } unobserve() { /* jsdom */ } disconnect() { /* jsdom */ } });
    vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    auth = { user: { id: loops.id, displayName: 'Instructor', role: 'Instructor' }, generation: 1, isAuthenticated: true, restoring: false,
        isCurrent: (generation) => generation === 1, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/teach', consumeReturn: () => '/teach' };
    skills = { status: 'ready', skills: [loops, arrays], reload: vi.fn() };
    vi.mocked(listQuestions).mockResolvedValue(questionPage([q(2), q(1, { skillId: arrays.id, difficulty: 'hard', kind: 'true_false', options: ['True', 'False'] })]));
    vi.mocked(listOwnedQuizzes).mockResolvedValue(quizPage([quiz(), quiz({ id: '00000000-0000-4000-8000-0000000000f2', title: 'Final test', kind: 'test', published: true, timeLimitSeconds: 600 })]));
    vi.mocked(listOwnedAssignments).mockResolvedValue(assignmentPage([assignment(), assignment({ id: '00000000-0000-4000-8000-0000000000d2', title: 'Final Project', lessonId: null, publicationStatus: 'published', submissionCount: 0, gradedCount: 0 })]));
    vi.mocked(getOwnedCourse).mockResolvedValue(ownedCourseFixture());
});
afterEach(() => finishTestScope(async () => {
    await reactAct(async () => root.unmount()); host.remove(); document.body.innerHTML = '';
    vi.unstubAllGlobals(); vi.resetAllMocks();
}));

let navigateProbe: ReturnType<typeof useNavigate>;
function Where() { const value = useLocation(); navigateProbe = useNavigate(); location = `${value.pathname}${value.search}`; return null; }
async function mount(path: string, courseContext: { status: 'ready' | 'error' | 'loading'; data: OwnedCourse | null; reload: () => void } = { status: 'ready', data: ownedCourseFixture(), reload: vi.fn() }) {
    await act(async () => root.render(<MemoryRouter initialEntries={[path]}><AuthContext.Provider value={auth}><Where /><Routes>
        <Route path="/teach/courses/:courseId/assessments" element={<AssessmentsPage courseId={courseId} skills={skills} courseContext={courseContext} />} />
        <Route path="/teach/courses/:courseId/quizzes/:quizId" element={<QuizRoute />} />
        <Route path="/teach/courses/:courseId/assignments/:assignmentId" element={<AssignmentRoute courseContext={courseContext} />} />
    </Routes></AuthContext.Provider></MemoryRouter>));
}
function QuizRoute() { const id = useParams().quizId!; return <QuizEditor key={id} courseId={courseId} quizId={id} skills={skills} />; }
function AssignmentRoute({ courseContext }: { courseContext: { status: 'loading' | 'ready' | 'error'; data: OwnedCourse | null; reload: () => void } }) {
    const id = useParams().assignmentId!;
    return <AssignmentEditor key={id} courseId={courseId} assignmentId={id} courseContext={courseContext} />;
}
const flush = () => pause(0);
const buttons = (scope: ParentNode = document) => [...scope.querySelectorAll<HTMLElement>('button,a,[role="button"]')];
function find(text: string, scope: ParentNode = document) {
    const node = buttons(scope).find((item) => item.textContent?.trim() === text || item.getAttribute('aria-label') === text);
    if (!node) throw new Error(`No control "${text}" in: ${buttons(scope).map((item) => item.textContent?.trim() || item.getAttribute('aria-label')).join(' | ')}`);
    return node;
}
const click = async (text: string, scope: ParentNode = document) => { await scopedAct(async () => find(text, scope).click()); await flush(); };
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]:not([aria-hidden="true"])')!;
const dialogs = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')];
const confirmDialog = (title: string) => dialogs().find((item) => item.textContent?.includes(title))!;
function field(label: string, scope: ParentNode = document) {
    const labelNode = [...scope.querySelectorAll('label')].find((item) => item.textContent?.replaceAll('*', '').trim() === label);
    const input = labelNode ? document.getElementById(labelNode.getAttribute('for') ?? '') as HTMLInputElement | HTMLTextAreaElement | null : scope.querySelector<HTMLInputElement | HTMLTextAreaElement>(`input[aria-label="${label}"], textarea[aria-label="${label}"]`);
    if (!input) throw new Error(`No field "${label}"`);
    return input;
}
function setFieldValue(label: string, value: string, scope: ParentNode = document) {
    const input = field(label, scope);
    const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
}
async function type(label: string, value: string, scope: ParentNode = document) {
    await scopedAct(async () => setFieldValue(label, value, scope));
}
async function choose(label: string, option: string, scope: ParentNode = document) {
    // MUI renders a select's label as a div with the InputLabel class.
    const labelNode = [...scope.querySelectorAll('.MuiInputLabel-root')].find((item) => item.textContent?.replaceAll('*', '').trim() === label)!;
    const combo = scope.querySelector<HTMLElement>(`[role="combobox"][aria-labelledby~="${labelNode.id}"]`)!;
    await scopedAct(async () => { combo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); });
    const item = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((node) => node.textContent?.startsWith(option))!;
    await scopedAct(async () => item.click()); await flush();
}
const text = () => document.body.textContent ?? '';

describe('FE16 complete Assignment authoring', () => {
    it('rejects a DST gap and preserves exact unchanged instants on either side of a DST fold', () => {
        const previous = process.env.TZ;
        try {
            process.env.TZ = 'America/New_York';
            expect(localInputToRfc3339('2026-03-08T02:30')).toBeNull();
            expect(localInputToRfc3339('2026-11-01T01:30')).toBe('2026-11-01T05:30:00.000Z');
            for (const iso of ['2026-11-01T05:30:00.123456Z', '2026-11-01T06:30:00.987654Z']) {
                const input = toLocalDateTimeInput(iso);
                expect(input).toBe('2026-11-01T01:30');
                expect(resolveDeadlineIso(input, { input, iso })).toBe(iso);
            }
        } finally {
            if (previous === undefined) delete process.env.TZ;
            else process.env.TZ = previous;
        }
    });

    it.each([403, 404])('protects a retained read-only creation draft on departure after %s', async status => {
        vi.mocked(createAssignment).mockRejectedValue(http(status));
        await mount(`/teach/courses/${courseId}/assignments/new`);
        await type('Assignment title', 'Keep creation'); await type('Instructions', '# Retain'); await type('Deadline', '2027-01-02T12:30');
        await click('Create assignment');
        const unload = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(unload);
        expect(unload.defaultPrevented).toBe(true);
        await click('Back to catalogue');
        expect(confirmDialog('Leave without saving?')).toBeTruthy();
        await click('Stay', confirmDialog('Leave without saving?'));
        expect(field('Instructions').value).toBe('# Retain');
        expect(location).toContain('/assignments/new');
        await click('Back to catalogue'); await click('Leave', confirmDialog('Leave without saving?'));
        expect(location).toBe('/courses'); expect(createAssignment).toHaveBeenCalledTimes(1);
    });

    it('locks pending recovery, then lets a newer deliberate save replace the old unconfirmed result', async () => {
        let resolve!: (body: B5OwnedAssignment) => void;
        const pending = new Promise<B5OwnedAssignment>(done => { resolve = done; });
        vi.mocked(readOwnedAssignment).mockResolvedValueOnce(assignment()).mockReturnValueOnce(pending);
        vi.mocked(replaceAssignment).mockRejectedValueOnce(http(503)).mockImplementationOnce(async (_c, _a, write) => assignment(write));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Assignment title', 'Unknown earlier write'); await click('Save changes');
        expect(field('Assignment title').disabled).toBe(true);
        await click('Save changes'); expect(replaceAssignment).toHaveBeenCalledTimes(1);
        await act(async () => resolve(assignment()));
        expect(text()).toContain('Current version: Loops Lab');
        await type('Assignment title', 'New deliberate write'); await click('Save changes');
        expect(text()).not.toContain("We couldn't confirm whether your changes were saved.");
        expect(field('Assignment title').value).toBe('New deliberate write');
        expect(replaceAssignment).toHaveBeenCalledTimes(2); expect(readOwnedAssignment).toHaveBeenCalledTimes(2);
    });

    it('keeps unknown Hide drafts and their exact deadline through repeated failed recovery reads', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValueOnce(assignment({ publicationStatus: 'published' }))
            .mockRejectedValueOnce(http(503)).mockRejectedValueOnce(new ApiError('network', 'Unavailable'))
            .mockResolvedValueOnce(assignment({ deadlineAt: '2026-12-02T13:00:00.987654Z' }));
        vi.mocked(setAssignmentPublication).mockRejectedValue(http(503));
        vi.mocked(replaceAssignment).mockImplementation(async (_c, _a, write) => assignment(write));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Assignment title', 'Retained across recovery');
        await click('Hide assignment'); await click('Hide assignment', confirmDialog('Hide assignment?'));
        await click('Try again'); expect(text()).not.toContain("This assignment isn't available.");
        await click('Try again'); expect(text()).toContain('Assignment hidden.');
        await click('Save changes');
        expect(vi.mocked(replaceAssignment).mock.calls[0][2].deadlineAt).toBe('2026-12-01T12:00:00.123456Z');
        expect(setAssignmentPublication).toHaveBeenCalledTimes(1); expect(readOwnedAssignment).toHaveBeenCalledTimes(4);
    });

    it('cannot settle a departed recovery into another Assignment editor', async () => {
        let resolve!: (body: B5OwnedAssignment) => void;
        const pending = new Promise<B5OwnedAssignment>(done => { resolve = done; });
        vi.mocked(readOwnedAssignment).mockResolvedValueOnce(assignment()).mockReturnValueOnce(pending)
            .mockResolvedValueOnce(assignment({ id: loops.id, title: 'Current resource' }));
        vi.mocked(replaceAssignment).mockRejectedValue(http(503));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Assignment title', 'Departed write'); await click('Save changes');
        const options = vi.mocked(readOwnedAssignment).mock.calls[1][2]!;
        await act(async () => root.unmount()); root = createRoot(host);
        await mount(`/teach/courses/${courseId}/assignments/${loops.id}`);
        expect(options.signal?.aborted).toBe(true); expect(options.isCurrent?.()).toBe(false);
        await act(async () => resolve(assignment({ title: 'Departed write' })));
        expect(field('Assignment title').value).toBe('Current resource');
        expect(text()).not.toContain('Saved');
    });

    it.each([false, true])('advances a confirmed recovery deadline baseline before a later explicit date edit (newer draft: %s)', async newer => {
        const original = assignment();
        const oldInput = toLocalDateTimeInput(original.deadlineAt);
        const nextInput = '2027-01-02T12:30';
        const saved = assignment({ title: 'Earlier write', deadlineAt: localInputToRfc3339(nextInput)! });
        vi.mocked(readOwnedAssignment).mockResolvedValueOnce(original)
            .mockRejectedValueOnce(new ApiError('network', 'Unavailable')).mockResolvedValueOnce(saved);
        vi.mocked(replaceAssignment).mockRejectedValueOnce(http(503))
            .mockImplementationOnce(async (_c, _a, write) => assignment(write));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Assignment title', 'Earlier write'); await type('Deadline', nextInput); await click('Save changes');
        if (newer) await type('Instructions', 'Newer unsent instructions');
        await click('Try again');
        expect(field('Deadline').value).toBe(nextInput);
        if (newer) expect(field('Instructions').value).toBe('Newer unsent instructions');
        await type('Deadline', oldInput); await click('Save changes');
        expect(vi.mocked(replaceAssignment).mock.calls[1][2].deadlineAt).toBe(localInputToRfc3339(oldInput));
        expect(vi.mocked(replaceAssignment).mock.calls[1][2].deadlineAt).not.toBe(original.deadlineAt);
        expect(replaceAssignment).toHaveBeenCalledTimes(2);
    });

    it('retains a creation draft read-only after a definitive Course 404 with no related lesson', async () => {
        vi.mocked(createAssignment).mockRejectedValue(http(404));
        await mount(`/teach/courses/${courseId}/assignments/new`);
        await type('Assignment title', 'Keep creation'); await type('Instructions', '# Retain'); await type('Deadline', '2027-01-02T12:30');
        await click('Create assignment');
        expect(field('Instructions').value).toBe('# Retain');
        expect(field('Instructions').disabled).toBe(true);
        expect(text()).toContain("This course isn't available.");
        expect(createAssignment).toHaveBeenCalledTimes(1);
    });

    it('uses arrow focus and explicit activation for Instructions/Preview without changing the draft', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Instructions', '# Keyboard draft');
        await act(async () => {
            find('Instructions').focus();
            find('Instructions').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        });
        expect(document.activeElement).toBe(find('Preview'));
        expect(find('Instructions').getAttribute('aria-pressed')).toBe('true');
        await click('Preview');
        expect(find('Preview').getAttribute('aria-pressed')).toBe('true');
        await act(async () => find('Preview').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true })));
        expect(document.activeElement).toBe(find('Instructions'));
        await click('Instructions');
        expect(field('Instructions').value).toBe('# Keyboard draft');
    });
    it('keeps the related lesson unchanged when the course context failed', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        vi.mocked(replaceAssignment).mockImplementation(async (_c, _a, write) => assignment(write));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`, { status: 'error', data: null, reload: vi.fn() });
        expect(text()).toContain("Lessons couldn't be loaded.");
        await type('Assignment title', 'Context unavailable'); await click('Save changes');
        expect(replaceAssignment).toHaveBeenCalledWith(courseId, assignmentId, expect.objectContaining({ lessonId: lessonHiddenId }), expect.anything());
    });

    it('re-reads a missing lesson once and keeps its identity until the user chooses another', async () => {
        const reload = vi.fn();
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment({ lessonId: loops.id }));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`, { status: 'ready', data: ownedCourseFixture(), reload });
        expect(reload).toHaveBeenCalledTimes(1); expect(text()).toContain('Lesson unavailable');
        await click('Preview'); await click('Instructions'); await type('Assignment title', 'Still missing');
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it('keeps an unknown creation in place without a replay, including its Preview', async () => {
        vi.mocked(createAssignment).mockRejectedValue(new ApiError('network', 'Unavailable'));
        await mount(`/teach/courses/${courseId}/assignments/new`);
        await type('Assignment title', 'Unknown creation'); await type('Instructions', '# Keep creation'); await type('Deadline', '2020-01-02T12:30');
        await click('Preview'); await click('Create assignment');
        expect(location).toContain('/assignments/new');
        expect(text()).toContain("We couldn't confirm whether the assignment was created.");
        expect(host.querySelector('[aria-label="Instructions preview"] h2')?.textContent).toBe('Keep creation');
        expect(createAssignment).toHaveBeenCalledTimes(1); expect(readOwnedAssignment).not.toHaveBeenCalled();
        const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); expect(event.defaultPrevented).toBe(true);
    });

    it('previews the current draft safely, and switches back without changing its bytes or deadline', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        const markdown = '# Draft\n\n**Bold**\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n```js\nalert(1)\n```\n\n<script>evil()</script>\n\n![Remote](https://example.test/image.png) [Unsafe](javascript:evil)';
        const deadline = field('Deadline').value;
        await type('Instructions', markdown);
        await click('Preview');
        const region = host.querySelector('[aria-label="Instructions preview"]')!;
        expect(region.querySelector('h2')?.textContent).toBe('Draft');
        expect(region.querySelector('strong')?.textContent).toBe('Bold');
        expect(region.querySelector('table')).not.toBeNull();
        expect(region.querySelector('pre')?.textContent).toContain('alert(1)');
        expect(region.textContent).toContain('<script>evil()</script>');
        expect(region.querySelector('script,img,[onclick],a[href^="javascript:"]')).toBeNull();
        expect(region.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer');
        expect(find('Preview').getAttribute('aria-pressed')).toBe('true');
        expect(find('Preview').getAttribute('aria-controls')).toBe(region.id);
        await click('Instructions');
        expect(field('Instructions').value).toBe(markdown);
        expect(field('Deadline').value).toBe(deadline);
        expect(text()).toContain('Unsaved changes');
        expect(replaceAssignment).not.toHaveBeenCalled();
    });

    it('returns to Instructions on validation failure, focuses the field, and preserves the preview draft', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Instructions', '   ');
        await click('Preview');
        expect(text()).toContain('No instructions yet.');
        await click('Save changes');
        expect(field('Instructions').value).toBe('   ');
        expect(field('Instructions').getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(field('Instructions'));
        expect(text()).toContain('Check the highlighted fields.');
        expect(replaceAssignment).not.toHaveBeenCalled();
    });

    it.each([400, 403, 404])('keeps the draft and safe preview after a real-shaped %s refusal', async status => {
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        vi.mocked(replaceAssignment).mockRejectedValue(http(status, 'Please check the supplied information.'));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Instructions', '# Keep this draft');
        await click('Preview');
        await click('Save changes');
        expect(host.querySelector('[aria-label="Instructions preview"] h2')?.textContent).toBe('Keep this draft');
        await click('Instructions');
        expect(field('Instructions').value).toBe('# Keep this draft');
        expect(field('Instructions').disabled).toBe(status !== 400);
        expect(text()).not.toContain('Saved');
        expect(replaceAssignment).toHaveBeenCalledTimes(1);
    });

    it.each(['network', 'http'] as const)('reconciles an unknown %s save without replaying or discarding Preview', async kind => {
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        vi.mocked(replaceAssignment).mockRejectedValue(new ApiError(kind, 'Unavailable', kind === 'http' ? 503 : undefined));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Instructions', '# Unsaved draft');
        await click('Preview');
        await click('Save changes');
        expect(text()).toContain("We couldn't confirm whether your changes were saved.");
        expect(host.querySelector('[aria-label="Instructions preview"] h2')?.textContent).toBe('Unsaved draft');
        expect(readOwnedAssignment).toHaveBeenCalledTimes(2);
        expect(replaceAssignment).toHaveBeenCalledTimes(1);
    });

    it('retains the original microseconds of a dirty draft after Hide returns a concurrent deadline', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment({ publicationStatus: 'published' }));
        vi.mocked(setAssignmentPublication).mockResolvedValue(assignment({ deadlineAt: '2026-12-02T13:00:00.987654Z' }));
        vi.mocked(replaceAssignment).mockImplementation(async (_c, _a, write) => assignment(write));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Assignment title', 'Retained draft');
        await click('Hide assignment');
        await click('Hide assignment', confirmDialog('Hide assignment?'));
        await click('Save changes');
        expect(replaceAssignment).toHaveBeenCalledWith(courseId, assignmentId, expect.objectContaining({ title: 'Retained draft', deadlineAt: '2026-12-01T12:00:00.123456Z' }), expect.anything());
    });

    it('does not call newer edits saved when a later reconciliation confirms the earlier unknown write', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValueOnce(assignment())
            .mockRejectedValueOnce(new ApiError('network', 'Unavailable'))
            .mockResolvedValueOnce(assignment({ title: 'Earlier write' }));
        vi.mocked(replaceAssignment).mockRejectedValue(http(503));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Assignment title', 'Earlier write'); await click('Save changes');
        await type('Assignment title', 'Newer unsent edit'); await click('Try again');
        expect(field('Assignment title').value).toBe('Newer unsent edit');
        expect((find('Save changes') as HTMLButtonElement).disabled).toBe(false);
        expect(text()).toContain('Earlier changes were saved. Your current edits are not saved.');
        expect(replaceAssignment).toHaveBeenCalledTimes(1);
    });

    it('does not invent deletion when lesson refusal reconciliation cannot reach the server', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValueOnce(assignment()).mockRejectedValueOnce(new ApiError('network', 'Unavailable'));
        vi.mocked(replaceAssignment).mockRejectedValue(http(404));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await choose('Related lesson', 'For Loops');
        await click('Save changes');
        expect(text()).toContain('The save was refused. We could not refresh the assignment. Your edits are still here.');
        expect(field('Instructions').disabled).toBe(false);
        expect(text()).not.toContain("This assignment isn't available.");
    });

    it('protects the grading handoff while a draft is previewed', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Instructions', '# Keep draft'); await click('Preview');
        expect(find('Open grading').getAttribute('href')).toBe(`/teach/grading?courseId=${courseId}&assignmentId=${assignmentId}`);
        await click('Open grading');
        expect(confirmDialog('Leave without saving?')).toBeTruthy();
        await click('Stay', confirmDialog('Leave without saving?'));
        expect(location).toContain(`/assignments/${assignmentId}`);
        expect(host.querySelector('[aria-label="Instructions preview"] h2')?.textContent).toBe('Keep draft');
    });

    it('keeps a valid native date unchanged and refuses calendar normalization', () => {
        expect(localInputToRfc3339('2026-02-30T12:00')).toBeNull();
        expect(localInputToRfc3339('2026-12-01T12:00:00')).not.toBeNull();
        expect(toLocalDateTimeInput(localInputToRfc3339('2026-12-01T12:00')!)).toBe('2026-12-01T12:00');
        expect(toLocalDateTimeInput('0001-06-01T12:30:00Z')).toMatch(/^0001-/);
    });
});

describe('Assessments page (S19, D12-2)', () => {
    it('opens Questions for a missing or unknown view and shows rows in API order with graph skill names', async () => {
        await mount(`/teach/courses/${courseId}/assessments?view=unknown`);
        expect(document.querySelector('h1')?.textContent).toBe('Assessments');
        expect(listQuestions).toHaveBeenCalledWith(courseId, 0, 20, expect.objectContaining({ signal: expect.any(AbortSignal) }));
        const rows = [...document.querySelectorAll('tbody tr')].map((row) => row.textContent);
        expect(rows[0]).toContain('Question 2'); expect(rows[0]).toContain('Loops'); expect(rows[0]).toContain('Single choice');
        expect(rows[1]).toContain('Question 1'); expect(rows[1]).toContain('Arrays'); expect(rows[1]).toContain('True/false'); expect(rows[1]).toContain('Hard');
        expect(text()).toContain('Assignments'); expect(text()).not.toContain('Search');
        expect(listOwnedQuizzes).not.toHaveBeenCalled();
        expect(listOwnedAssignments).not.toHaveBeenCalled();
    });
    it('opens Assignments for ?view=assignments and renders lesson labels, submission counts and actions', async () => {
        await mount(`/teach/courses/${courseId}/assessments?view=assignments`);
        expect(listOwnedAssignments).toHaveBeenCalledWith(courseId, 0, 20, expect.anything());
        expect(find('New assignment').getAttribute('href')).toBe(`/teach/courses/${courseId}/assignments/new`);
        const rows = [...document.querySelectorAll('tbody tr')].map((row) => row.textContent);
        expect(rows[0]).toContain('Loops Lab');
        expect(rows[0]).toContain('While Loops (hidden)');
        expect(rows[0]).toContain('Hidden');
        expect(rows[1]).toContain('Final Project');
        expect(rows[1]).toContain('—');
        expect(rows[1]).toContain('Published');
        expect(find('Open assignment: Loops Lab').getAttribute('href')).toBe(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        expect(document.querySelectorAll(`tbody a[href="/teach/courses/${courseId}/assignments/${assignmentId}"]`)).toHaveLength(1);
    });
    it('switches views by replacing the URL and reads each view from its first page', async () => {
        vi.mocked(listQuestions).mockResolvedValue(questionPage([q(1)], { totalElements: 21, totalPages: 2 }));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('Go to page 2'); expect(vi.mocked(listQuestions).mock.lastCall?.slice(0, 2)).toEqual([courseId, 1]);
        await click('Quizzes'); expect(location).toBe(`/teach/courses/${courseId}/assessments?view=quizzes`);
        expect(listOwnedQuizzes).toHaveBeenCalledWith(courseId, 0, 20, expect.anything());
        const rows = [...document.querySelectorAll('tbody tr')].map((row) => row.textContent);
        expect(rows[0]).toContain('Loops check'); expect(rows[0]).toContain('Practice'); expect(rows[0]).toContain('1 min 35 s'); expect(rows[0]).toContain('Hidden');
        expect(rows[1]).toContain('Final test'); expect(rows[1]).toContain('10 min'); expect(rows[1]).toContain('Published');
        expect(find('Open quiz: Loops check').getAttribute('href')).toBe(`/teach/courses/${courseId}/quizzes/${quizId}`);
        expect(document.querySelectorAll(`tbody a[href="/teach/courses/${courseId}/quizzes/${quizId}"]`)).toHaveLength(1);
        expect(find('New quiz').getAttribute('href')).toBe(`/teach/courses/${courseId}/quizzes/new`);
        await click('Questions'); expect(location).toBe(`/teach/courses/${courseId}/assessments`); expect(vi.mocked(listQuestions).mock.lastCall?.[1]).toBe(0);
    });
    it('shows empty and failure states, retries the read and maps a concealed course to the F14 state', async () => {
        vi.mocked(listQuestions).mockResolvedValueOnce(questionPage([]));
        await mount(`/teach/courses/${courseId}/assessments`);
        expect(text()).toContain('No questions yet'); expect(text()).toContain('Each question is tagged with a skill and a difficulty.');
        vi.mocked(listOwnedQuizzes).mockRejectedValueOnce(new ApiError('http', 'x', 500));
        await click('Quizzes'); expect(text()).toContain("Quizzes couldn't be loaded."); expect(text()).toContain('Something went wrong on our side.');
        await click('Try again'); expect(text()).toContain('Loops check');
        vi.mocked(listQuestions).mockRejectedValueOnce(http(404, 'The requested resource is unavailable.'));
        await click('Questions'); expect(text()).toContain('Course not available'); expect(find('Back to catalogue').getAttribute('href')).toBe('/courses');
    });
    it('shows "Skill unavailable" when the graph read failed and re-reads a stale graph once per missing skill', async () => {
        skills = { status: 'error', skills: [], reload: vi.fn() };
        await mount(`/teach/courses/${courseId}/assessments`);
        expect(text()).toContain("Skills couldn't be loaded."); expect([...document.querySelectorAll('tbody tr')][0].textContent).toContain('Skill unavailable');
        await click('Try again'); expect(skills.reload).toHaveBeenCalledTimes(1);
        await act(async () => root.unmount()); root = createRoot(host);
        skills = { status: 'ready', skills: [loops], reload: vi.fn() };
        await mount(`/teach/courses/${courseId}/assessments`);
        expect(skills.reload).toHaveBeenCalledTimes(1);
        // The re-read returned a graph still without that skill: no further re-read for it.
        skills = { ...skills, skills: [loops] };
        await mount(`/teach/courses/${courseId}/assessments`);
        expect(skills.reload).toHaveBeenCalledTimes(1); expect([...document.querySelectorAll('tbody tr')][1].textContent).toContain('Skill unavailable');
    });
});

describe('Question form (S19, D10-4)', () => {
    it('creates a tagged question without a code-snippet field and reports the saved status', async () => {
        vi.mocked(createQuestion).mockResolvedValue(q(9));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('New question');
        const sheet = dialog();
        expect(sheet.textContent).toContain('New question'); expect(sheet.textContent).not.toMatch(/code snippet/i);
        await click('Save question', sheet);
        expect(sheet.textContent).toContain('Enter the question.'); expect(sheet.textContent).toContain('Choose the skill this question checks.'); expect(sheet.textContent).toContain('Choose a difficulty.');
        expect(createQuestion).not.toHaveBeenCalled();
        await type('Question', 'x = 2\nprint(x * 2)', sheet); await type('Option 1', '4', sheet); await type('Option 2', '22', sheet);
        await act(async () => sheet.querySelector<HTMLInputElement>('input[type="radio"]')!.click());
        await choose('Skill', 'Arrays', sheet); await choose('Difficulty', 'Medium', sheet);
        await click('Save question', sheet);
        expect(createQuestion).toHaveBeenCalledWith(courseId, { skillId: arrays.id, prompt: 'x = 2\nprint(x * 2)', kind: 'single_choice', difficulty: 'medium', options: ['4', '22'], correctOptions: [true, false] }, expect.anything());
        expect(text()).toContain('Question saved.'); expect(listQuestions).toHaveBeenCalledTimes(2);
    });
    it('keeps fence markers out of bank labels but preserves source and multiline options on write', async () => {
        const prompt = 'Output?\r\n```python\r\nprint(4)\r\n```';
        const options = ['first\r\n  second\rthird', '`value`'];
        const question = q(2, { prompt, options });
        vi.mocked(listQuestions).mockResolvedValue(questionPage([question]));
        vi.mocked(readQuestion).mockResolvedValue(question);
        vi.mocked(replaceUnusedQuestion).mockResolvedValue(question);
        await mount(`/teach/courses/${courseId}/assessments`);
        expect(text()).toContain('Output? print(4)');
        expect(text()).not.toContain('```');
        await click('Edit question: Output? print(4)');
        const sheet = dialog();
        expect(field('Question', sheet).value).toBe(prompt.replaceAll('\r\n', '\n'));
        expect(sheet.textContent).toContain('```python');
        expect(field('Option 1', sheet).value).toBe('first\n  second\nthird');
        await type('Option 2', '  A\n    B', sheet);
        await click('Save question', sheet);
        expect(replaceUnusedQuestion).toHaveBeenCalledWith(courseId, question.id,
            expect.objectContaining({ prompt, options: [options[0], '  A\n    B'] }), expect.anything());
    });
    it('gives a code-only bank row a visible label even after leading blank lines', async () => {
        const prompt = '```c\n' + '\n'.repeat(50) + '  int value;\n```';
        vi.mocked(listQuestions).mockResolvedValue(questionPage([q(1, { prompt })]));
        await mount(`/teach/courses/${courseId}/assessments`);
        expect(find('Edit question: int value;')).toBeTruthy();
    });
    it('keeps distinct programs with identical prose and metadata visible before and after selection', async () => {
        const prose = 'What will the following program print when this function runs?';
        const programs = ['if ready:\n    print("yes")', 'if ready:\n    print("no")'];
        const questions = programs.map((code, index) => q(index + 1, { prompt: [prose, '```python', code, '```'].join('\n') }));
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz({ questionCount: 0, questions: [] }));
        vi.mocked(listQuestions).mockResolvedValue(questionPage(questions));
        await mount(`/teach/courses/${courseId}/quizzes/${quizId}`);
        await click('Add questions');
        const picker = confirmDialog('Add questions');
        const rows = [...picker.querySelectorAll('li')];
        expect(rows.map(row => row.querySelector('code')?.textContent)).toEqual(programs);
        expect(picker.querySelector('label button, label pre')).toBeNull();
        await act(async () => rows[1].querySelector('input')!.click());
        await click('Add questions', picker.querySelector('.MuiDialogActions-root')!);
        expect(document.querySelector('ol li code')?.textContent).toBe(programs[1]);
    });
    it('retains code-only questions in the ordered editor and picker without nested interactive panels', async () => {
        const question = q(1, { prompt: '```c\nint n;\n```' });
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz({ questionCount: 1, questions: [{ position: 1, question }] }));
        vi.mocked(listQuestions).mockResolvedValue(questionPage([question]));
        await mount(`/teach/courses/${courseId}/quizzes/${quizId}`);
        expect(text()).toContain('int n;');
        await click('Add questions');
        expect(dialog().textContent).toContain('int n;');
        expect(text()).not.toContain('```');
        expect(document.querySelector('pre')).toBeNull();
    });
    it('lists skills alphabetically, and blocks saving without skills', async () => {
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('New question');
        const labelNode = [...dialog().querySelectorAll('.MuiInputLabel-root')].find((item) => item.textContent?.startsWith('Skill'))!;
        await act(async () => { dialog().querySelector<HTMLElement>(`[aria-labelledby~="${labelNode.id}"]`)!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); });
        expect([...document.querySelectorAll('[role="option"]')].map((item) => item.textContent)).toEqual(['Arrays', 'Loopsfor and while']);
        await act(async () => root.unmount()); root = createRoot(host); document.body.innerHTML = ''; host = document.createElement('div'); document.body.append(host); root = createRoot(host);
        skills = { status: 'ready', skills: [], reload: vi.fn() };
        vi.mocked(listQuestions).mockResolvedValue(questionPage([]));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('New question');
        expect(dialog().textContent).toContain('This course has no skills yet. Add a skill in the Skills tab first.');
        expect(find('Save question', dialog()).hasAttribute('disabled')).toBe(true);
    });
    it('reads an existing question on opening, keeps the draft on 409 and saves it explicitly as a new question', async () => {
        vi.mocked(readQuestion).mockResolvedValue(q(2, { prompt: 'Question 2 (latest)' }));
        vi.mocked(replaceUnusedQuestion).mockRejectedValue(http(409));
        vi.mocked(createQuestion).mockResolvedValue(q(10));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('Edit question: Question 2');
        expect(readQuestion).toHaveBeenCalledWith(courseId, q(2).id, expect.anything());
        expect((field('Question', dialog()) as HTMLTextAreaElement).value).toBe('Question 2 (latest)');
        await type('Question', 'Edited prompt', dialog()); await click('Save question', dialog());
        expect(dialog().textContent).toContain("This question can't be changed, for example because learners have answered it. Your edits are still here.");
        expect((field('Question', dialog()) as HTMLTextAreaElement).value).toBe('Edited prompt');
        expect(createQuestion).not.toHaveBeenCalled();
        await click('Save as a new question', dialog());
        expect(createQuestion).toHaveBeenCalledWith(courseId, expect.objectContaining({ prompt: 'Edited prompt', skillId: loops.id }), expect.anything());
        expect(replaceUnusedQuestion).toHaveBeenCalledTimes(1); expect(text()).toContain('Question saved.');
    });
    it('re-reads after an unknown save outcome and offers another save only after the read', async () => {
        vi.mocked(readQuestion).mockResolvedValueOnce(q(2)).mockResolvedValueOnce(q(2, { prompt: 'Changed elsewhere' }));
        vi.mocked(replaceUnusedQuestion).mockRejectedValue(new ApiError('network', 'Unable to connect. Please try again.'));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('Edit question: Question 2'); await type('Question', 'Mine', dialog()); await click('Save question', dialog());
        expect(readQuestion).toHaveBeenCalledTimes(2); expect(replaceUnusedQuestion).toHaveBeenCalledTimes(1);
        expect(dialog().textContent).toContain("We couldn't confirm whether your changes were saved."); expect(dialog().textContent).toContain('Changed elsewhere');
        expect((field('Question', dialog()) as HTMLTextAreaElement).value).toBe('Mine');
        expect(find('Save question', dialog()).hasAttribute('disabled')).toBe(false);
    });
    it('treats a re-read equal to the draft as a committed save', async () => {
        vi.mocked(readQuestion).mockResolvedValueOnce(q(2)).mockResolvedValueOnce(q(2, { prompt: 'Mine' }));
        vi.mocked(replaceUnusedQuestion).mockRejectedValue(new ApiError('http', 'x', 500));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('Edit question: Question 2'); await type('Question', 'Mine', dialog()); await click('Save question', dialog());
        expect(text()).toContain('Question saved.');
    });
    it('deletes after confirmation and shows a 409 refusal without changing anything', async () => {
        vi.mocked(readQuestion).mockResolvedValue(q(2));
        vi.mocked(deleteUnusedQuestion).mockRejectedValueOnce(http(409)).mockResolvedValueOnce(q(2));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('Edit question: Question 2'); await click('Delete question', dialog());
        expect(deleteUnusedQuestion).not.toHaveBeenCalled();
        await click('Delete question', confirmDialog('Delete this question?'));
        expect(text()).toContain("This question can't be deleted, for example because it is in a quiz or has been answered.");
        await click('Delete question', dialogs().find((item) => item.textContent?.includes('Edit question'))!);
        await click('Delete question', confirmDialog('Delete this question?'));
        expect(text()).toContain('Question deleted.');
    });
    it('asks before discarding edits and offers a new question when the original is gone', async () => {
        vi.mocked(readQuestion).mockResolvedValue(q(2));
        vi.mocked(replaceUnusedQuestion).mockRejectedValue(http(404, 'The requested resource is unavailable.'));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('Edit question: Question 2'); await type('Question', 'Draft', dialog());
        await click('Cancel', dialog()); expect(confirmDialog('Discard your changes?')).toBeTruthy();
        await click('Keep editing', confirmDialog('Discard your changes?'));
        await click('Save question', dialog());
        expect(dialog().textContent).toContain('This question is no longer available.');
        expect(find('Save as a new question', dialog())).toBeTruthy(); expect(text()).not.toContain('Delete question');
        await click('Back to the question bank', dialog());
        await click('Keep editing', confirmDialog('Discard your changes?'));
        expect(field('Question', dialog()).value).toBe('Draft');
        await click('Back to the question bank', dialog()); await click('Discard', confirmDialog('Discard your changes?'));
        expect(dialog()).toBeNull();
    });
});

describe('Quiz editor (S19)', () => {
    it('creates a hidden quiz with an exact time limit and replaces the URL', async () => {
        vi.mocked(createQuiz).mockResolvedValue(quiz({ questionCount: 0, questions: [] }));
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz({ questionCount: 0, questions: [] }));
        await mount(`/teach/courses/${courseId}/quizzes/new`);
        expect(document.querySelector('h1')?.textContent).toBe('New quiz');
        await click('Create quiz');
        expect(text()).toContain('Enter a quiz title.'); expect(text()).toContain('Choose a quiz kind.'); expect(text()).toContain('Enter a time limit of at least 1 second');
        await type('Quiz title', 'Loops check'); await choose('Quiz kind', 'Practice'); await type('Minutes', '1'); await type('Seconds', '35');
        await click('Create quiz');
        expect(createQuiz).toHaveBeenCalledWith(courseId, { title: 'Loops check', kind: 'practice', timeLimitSeconds: 95, questionIds: [] }, expect.anything());
        expect(location).toBe(`/teach/courses/${courseId}/quizzes/${quizId}`);
        expect(readOwnedQuiz).toHaveBeenCalledWith(courseId, quizId, expect.anything());
        expect(text()).toContain('Quiz created. It stays hidden until you publish it.');
    });
    it('reads a hidden quiz on entry, reorders, removes and appends picked questions, and saves the exact order', async () => {
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz());
        vi.mocked(listQuestions).mockResolvedValue(questionPage([q(1), q(3, { difficulty: 'medium' }), q(4)]));
        vi.mocked(replaceUnusedHiddenQuiz).mockImplementation(async (_course, _id, write) => quiz({ questionCount: write.questionIds.length,
            questions: write.questionIds.map((id, index) => ({ position: index + 1, question: [q(1), q(2), q(3, { difficulty: 'medium' }), q(4)].find((item) => item.id === id)! })) }));
        await mount(`/teach/courses/${courseId}/quizzes/${quizId}`);
        expect((field('Minutes') as HTMLInputElement).value).toBe('1'); expect((field('Seconds') as HTMLInputElement).value).toBe('35');
        expect(text()).toContain('All questions are Easy. Learners can be recommended this quiz as Easy practice.');
        await click('Move question 2 up');
        await click('Add questions');
        const picker = confirmDialog('Add questions');
        const rows = [...picker.querySelectorAll('li')];
        expect(rows[0].textContent).toContain('In this quiz'); expect(rows[0].querySelector('input')!.disabled).toBe(true);
        await act(async () => rows[2].querySelector('input')!.click()); await act(async () => rows[1].querySelector('input')!.click());
        await click('Add questions', picker.querySelector('.MuiDialogActions-root')!);
        expect(text()).toContain('Mixed difficulty. This quiz is never recommended as practice, but learners can still take it.');
        await click('Remove question 1 from the quiz');
        expect(text()).toContain('Unsaved changes');
        await click('Save changes');
        expect(replaceUnusedHiddenQuiz).toHaveBeenCalledWith(courseId, quizId, { title: 'Loops check', kind: 'practice', timeLimitSeconds: 95, questionIds: [q(1).id, q(4).id, q(3).id] }, expect.anything());
        expect(text()).toContain('Saved');
    });
    it('opens a published quiz read-only and hides it after confirmation', async () => {
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz({ published: true }));
        vi.mocked(setQuizPublication).mockResolvedValue(quiz({ published: false }));
        await mount(`/teach/courses/${courseId}/quizzes/${quizId}`);
        expect(text()).toContain("Hide this quiz to edit it. Quizzes that learners have already started can't be edited, even when hidden.");
        expect((field('Quiz title') as HTMLInputElement).disabled).toBe(true); expect(text()).not.toContain('Add questions'); expect(text()).not.toContain('Delete quiz');
        await click('Hide quiz'); expect(setQuizPublication).not.toHaveBeenCalled();
        await click('Hide quiz', confirmDialog('Learners can no longer start this quiz.'));
        expect(setQuizPublication).toHaveBeenCalledWith(courseId, quizId, false, expect.anything());
        expect((field('Quiz title') as HTMLInputElement).disabled).toBe(false); expect(text()).toContain('Quiz hidden.'); expect(text()).toContain('Publish quiz');
    });
    it('shows the server refusal of publishing and offers a new quiz after a refused save', async () => {
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz({ questionCount: 0, questions: [] }));
        vi.mocked(setQuizPublication).mockRejectedValue(http(409));
        vi.mocked(replaceUnusedHiddenQuiz).mockRejectedValue(http(409));
        vi.mocked(createQuiz).mockResolvedValue(quiz({ id: '00000000-0000-4000-8000-0000000000f9', questionCount: 0, questions: [] }));
        await mount(`/teach/courses/${courseId}/quizzes/${quizId}`);
        await click('Publish quiz'); await click('Publish quiz', confirmDialog('Learners in this course will see this quiz'));
        expect(text()).toContain('The request conflicts with existing information.'); expect(readOwnedQuiz).toHaveBeenCalledTimes(2);
        await type('Quiz title', 'Renamed'); await click('Save changes');
        expect(text()).toContain("This quiz can't be changed, for example because learners have started it. Your edits are still here.");
        expect((field('Quiz title') as HTMLInputElement).value).toBe('Renamed');
        await click('Create a new quiz from these settings');
        expect(createQuiz).toHaveBeenCalledWith(courseId, expect.objectContaining({ title: 'Renamed' }), expect.anything());
        expect(location).toBe(`/teach/courses/${courseId}/quizzes/00000000-0000-4000-8000-0000000000f9`);
    });
    it('deletes a hidden quiz after confirmation and returns to the Quizzes view with the notice', async () => {
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz());
        vi.mocked(deleteUnusedHiddenQuiz).mockResolvedValue(quiz());
        await mount(`/teach/courses/${courseId}/quizzes/${quizId}`);
        await click('Delete quiz'); await click('Delete quiz', confirmDialog('Delete this quiz?'));
        expect(location).toBe(`/teach/courses/${courseId}/assessments?view=quizzes`); expect(text()).toContain('Quiz deleted.');
    });
    it('keeps an unknown creation as a deliberate retry and asks before leaving with edits', async () => {
        vi.mocked(createQuiz).mockRejectedValue(new ApiError('network', 'Unable to connect. Please try again.'));
        await mount(`/teach/courses/${courseId}/quizzes/new`);
        await type('Quiz title', 'T'); await choose('Quiz kind', 'Test'); await type('Seconds', '30');
        await click('Create quiz');
        expect(text()).toContain("We couldn't confirm whether the quiz was created. Check the quiz list before creating it again."); expect(createQuiz).toHaveBeenCalledTimes(1);
        await click('Back to quizzes'); expect(location).toBe(`/teach/courses/${courseId}/quizzes/new`);
        await click('Stay', confirmDialog('Leave without saving?')); expect(location).toBe(`/teach/courses/${courseId}/quizzes/new`);
        await click('Back to quizzes'); await click('Leave', confirmDialog('Leave without saving?'));
        expect(location).toBe(`/teach/courses/${courseId}/assessments?view=quizzes`);
    });
    it.each([[404, "This quiz isn't available. It may have been deleted."], [400, "We can't open this quiz from this link."]])('shows the %s entry state', async (status, message) => {
        vi.mocked(readOwnedQuiz).mockRejectedValue(http(status, 'x'));
        await mount(`/teach/courses/${courseId}/quizzes/${quizId}`);
        expect(text()).toContain(message); expect(find('Back to quizzes').getAttribute('href')).toBe(`/teach/courses/${courseId}/assessments?view=quizzes`);
    });
});

describe('time limits and difficulty mix', () => {
    it('stores minutes and seconds as exact seconds within the contract bounds', () => {
        expect(timeLimitSeconds('1', '35')).toBe(95); expect(timeLimitSeconds('', '1')).toBe(1); expect(timeLimitSeconds('35791394', '7')).toBe(2147483647);
        expect(timeLimitSeconds('0', '0')).toBeNull(); expect(timeLimitSeconds('1', '60')).toBeNull(); expect(timeLimitSeconds('1.5', '')).toBeNull();
        expect(timeLimitSeconds('35791394', '8')).toBeNull(); expect(timeLimitSeconds('', '')).toBeNull();
        expect(formatTimeLimit(95)).toBe('1 min 35 s'); expect(formatTimeLimit(45)).toBe('45 s'); expect(formatTimeLimit(600)).toBe('10 min');
    });
    it('summarizes practice difficulty only', () => {
        expect(difficultySummary('practice', [q(1, { difficulty: 'hard' })])).toBe('All questions are Hard. Learners can be recommended this quiz as Hard practice.');
        expect(difficultySummary('test', [q(1)])).toBeNull(); expect(difficultySummary('practice', [])).toBeNull();
    });
});

describe('production routes and shared course shell (CT16.routes, D12-3)', () => {
    it('wraps Assessments, Skills, Quiz editor and Assignment editor in one CourseEditorShell sharing getOwnedCourse and getOwnedSkillGraph', async () => {
        vi.mocked(getOwnedCourse).mockResolvedValue(ownedCourseFixture());
        vi.mocked(getOwnedSkillGraph).mockResolvedValue({ courseId, skills: [loops], prerequisites: [], mappings: [] });
        vi.mocked(listQuestions).mockResolvedValue(questionPage([q(1)]));
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz());
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());

        await act(async () => root.render(<MemoryRouter initialEntries={[`/teach/courses/${courseId}/assessments`]}><AuthContext.Provider value={auth}><Where /><AppRouter /></AuthContext.Provider></MemoryRouter>));
        await flush();
        expect(document.querySelector('main h1')?.textContent).toBe('Python Foundations');
        expect(document.querySelector('#assessments-title')?.textContent).toBe('Assessments');
        expect(getOwnedCourse).toHaveBeenCalledTimes(1);
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(1);
        expect(listQuestions).toHaveBeenCalledTimes(1);

        // Switching to Skills and back to Assessments reuses the shell's shared reads without duplicating requests.
        await click('Skills');
        expect(location).toBe(`/teach/courses/${courseId}/skills`);
        expect(getOwnedCourse).toHaveBeenCalledTimes(1);
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(1);

        await click('Assessments');
        await click('Quizzes');
        await click('Open quiz: Loops check');
        expect(location).toBe(`/teach/courses/${courseId}/quizzes/${quizId}`);
        expect(document.querySelector('main h1')?.textContent).toBe('Loops check');
        expect(getOwnedCourse).toHaveBeenCalledTimes(1);
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(1);

        await click('Back to quizzes');
        await click('Assignments');
        await click('Open assignment: Loops Lab');
        expect(location).toBe(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        expect(document.querySelector('main h1')?.textContent).toBe('Loops Lab');
        expect(text()).toContain('Submitted 4 · Graded 2');
        expect(getOwnedCourse).toHaveBeenCalledTimes(1);
    });

    it('creates, edits and publishes an assignment while preserving untouched microsecond deadlines', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        vi.mocked(replaceAssignment).mockImplementation(async (_course, _id, write) => assignment({
            title: write.title, instructions: write.instructions, deadlineAt: write.deadlineAt, lessonId: write.lessonId,
        }));
        vi.mocked(setAssignmentPublication).mockResolvedValue(assignment({ publicationStatus: 'published' }));

        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Assignment title', 'Updated Loops Lab');
        await click('Save changes');
        // Untouched deadline preserves exact microsecond ISO string from server.
        expect(replaceAssignment).toHaveBeenCalledWith(courseId, assignmentId, expect.objectContaining({
            title: 'Updated Loops Lab',
            deadlineAt: '2026-12-01T12:00:00.123456Z',
            lessonId: lessonHiddenId,
        }), expect.anything());
        expect(text()).toContain('Saved');

        await click('Publish assignment');
        await click('Publish assignment', confirmDialog('Publish assignment?'));
        expect(setAssignmentPublication).toHaveBeenCalledWith(courseId, assignmentId, 'published', expect.anything());
        expect(text()).toContain('Assignment published.');

        vi.mocked(createAssignment).mockResolvedValue(assignment({ id: '00000000-0000-4000-8000-0000000000d9' }));
        await act(async () => root.unmount()); root = createRoot(host);
        await mount(`/teach/courses/${courseId}/assignments/new`);
        await type('Assignment title', 'New Lab');
        await type('Instructions', 'Write tests.');
        await type('Deadline', '2026-12-20T14:30');
        await click('Create assignment');
        expect(createAssignment).toHaveBeenCalledTimes(1);
        expect(location).toBe('/teach/courses/00000000-0000-4000-8000-0000000000c1/assignments/00000000-0000-4000-8000-0000000000d9');
    });

    it('shows a production 400 (no field errors) at form level, and 404 skill rejection and 403 read-only lock in QuestionEditorSheet', async () => {
        // The CT23 backend answers 400 with a generic detail and no `errors[]`, and the shared client keeps no
        // field errors for these operations: the form-level alert is the production behavior.
        vi.mocked(createQuestion)
            .mockRejectedValueOnce(http(400, 'Please check the supplied information.'))
            .mockRejectedValueOnce(http(400, 'Please check the supplied information.', { prompt: 'Prompt invalid.' }))
            .mockRejectedValueOnce(http(404, 'The requested resource is unavailable.'))
            .mockRejectedValueOnce(http(403, 'You do not have permission to perform this action.'));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('New question');
        const sheet = dialog();
        await type('Question', 'Q?', sheet); await type('Option 1', 'A', sheet); await type('Option 2', 'B', sheet);
        await act(async () => sheet.querySelector<HTMLInputElement>('input[type="radio"]')!.click());
        await choose('Skill', 'Arrays', sheet); await choose('Difficulty', 'Easy', sheet);

        await click('Save question', sheet);
        expect(sheet.textContent).toContain('Please check the supplied information.');
        expect(sheet.textContent).not.toContain('Prompt invalid.');

        // HYPOTHETICAL, not production evidence: field mapping is kept for a future contract that returns
        // decoded field errors; no current CT23 response produces this ApiError.
        await click('Save question', sheet);
        expect(sheet.textContent).toContain('Prompt invalid.');

        await type('Question', 'Q2?', sheet);
        await click('Save question', sheet);
        expect(skills.reload).toHaveBeenCalledTimes(1);
        expect(sheet.textContent).toContain('This skill is no longer available. Choose another skill.');

        await choose('Skill', 'Loops', sheet);
        await click('Save question', sheet);
        expect(sheet.textContent).toContain("You don't have access to this course.");
        expect(find('Save question', sheet).hasAttribute('disabled')).toBe(true);
    });

    it('denies other roles before any assessment or course request', async () => {
        auth = { ...auth, user: { id: loops.id, displayName: 'Learner', role: 'Learner' } };
        await act(async () => root.render(<MemoryRouter initialEntries={[`/teach/courses/${courseId}/quizzes/new`]}><AuthContext.Provider value={auth}><AppRouter /></AuthContext.Provider></MemoryRouter>));
        expect(text()).toContain("You don't have access to this page");
        expect(getOwnedCourse).not.toHaveBeenCalled();
        expect(getOwnedSkillGraph).not.toHaveBeenCalled();
        expect(listQuestions).not.toHaveBeenCalled();
    });
});

// --- PR #273 audit remediation regressions (N1–N6, N10) ---

const variables = { id: '00000000-0000-4000-8000-0000000000a3', name: 'Variables', description: null };
const graphOf = (patch: Partial<OwnedSkillGraph> = {}): OwnedSkillGraph => ({ courseId, skills: [loops, variables], prerequisites: [{ skillId: loops.id, prerequisiteSkillId: variables.id }], mappings: [], ...patch });
async function mountApp(path: string) {
    // Destinations outside this feature are stubbed: the catalogue through AppRouter's own slot, Teaching's list by its client.
    vi.mocked(listOwnedCourses).mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    await act(async () => root.render(<MemoryRouter initialEntries={[path]}><AuthContext.Provider value={auth}><Where />
        <AppRouter catalogue={<p>Catalogue stub</p>} /></AuthContext.Provider></MemoryRouter>));
    await flush();
}
/** Several macrotask turns: a render/effect/reload loop would keep issuing requests across them. */
const settle = async (turns = 25) => { for (let index = 0; index < turns; index += 1) await flush(); };
const navLink = (name: string) => [...document.querySelectorAll<HTMLElement>('header a, nav a')].find((item) => item.textContent?.trim() === name || item.getAttribute('aria-label') === name)!;

describe('N1: the skill graph read is never retried automatically inside the course editor shell', () => {
    it('makes one read under a persistent 500, and "Try again" makes exactly one more', async () => {
        vi.mocked(getOwnedSkillGraph).mockRejectedValue(new ApiError('http', 'x', 500));
        vi.mocked(listQuestions).mockResolvedValue(questionPage([q(1)]));
        await mountApp(`/teach/courses/${courseId}/assessments`);
        await settle();
        expect(text()).toContain("Skills couldn't be loaded.");
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(1);

        // Switching views re-renders the shell and the page; neither reads again.
        await click('Quizzes'); await click('Questions'); await settle();
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(1);

        await click('Try again');
        await settle();
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(2);
        expect(text()).toContain("Skills couldn't be loaded.");
    });

    it('re-reads a graph that an S20 change left stale once when the Questions view opens, not continuously', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValueOnce(graphOf()).mockRejectedValue(new ApiError('network', 'down'));
        vi.mocked(createCourseSkill).mockRejectedValue(new ApiError('network', 'down'));
        vi.mocked(listQuestions).mockResolvedValue(questionPage([q(1)]));
        await mountApp(`/teach/courses/${courseId}/skills`);
        await click('Add skill');
        await type('Skill name', 'Arrays');
        await act(async () => find('Add skill', document.querySelector('form')!).click()); await settle();
        // The unknown creation re-reads the graph once (S20); that read fails.
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(2);

        await click('Assessments'); await settle();
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(3);
        await click('Quizzes'); await settle();
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(3);
    });
});

describe('N3/N4: skill saves report exactly what CT05 committed, and no invented question count', () => {
    async function openSkill(name: string) {
        const chip = [...document.querySelectorAll<HTMLElement>('[aria-label="Course skills"] [role="button"]')].find((item) => item.textContent === name)!;
        await act(async () => chip.click()); await flush();
    }
    async function addPrerequisite(name: string) {
        await type('Prerequisites', name);
        const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === name)!;
        await act(async () => option.click()); await flush();
    }

    it('shows no question count in the graph although CT05 returns none', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        await mountApp(`/teach/courses/${courseId}/skills`);
        const node = document.querySelector<HTMLElement>('[aria-label^="Variables,"]')!;
        expect(node.getAttribute('aria-label')).toBe('Variables, 0 prerequisites');
        expect(document.querySelector('[aria-label^="Loops,"]')!.getAttribute('aria-label')).toBe('Loops, 1 prerequisite');
        expect(text()).not.toMatch(/\d+ questions?/);
    });

    it('runs edge additions first, so a cycle refusal saves nothing, keeps the draft and re-reads the graph', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(addCoursePrerequisite).mockRejectedValue(http(409, 'The request conflicts with existing information.'));
        await mountApp(`/teach/courses/${courseId}/skills`);
        await openSkill('Variables');
        await type('Skill name', 'Variables renamed');
        await addPrerequisite('Loops');
        await click('Save skill');
        expect(addCoursePrerequisite).toHaveBeenCalledWith(courseId, variables.id, loops.id, expect.anything());
        expect(updateCourseSkill).not.toHaveBeenCalled();
        expect(text()).toContain('Nothing was saved. Loops can\'t be a prerequisite of Variables renamed, because it would create a cycle of prerequisites. 1 other change was not attempted. Your edits are still here.');
        expect(text()).not.toContain('Skill saved.');
        expect(field('Skill name').value).toBe('Variables renamed');
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(2);
    });

    it('names a committed step when a later step fails', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf({ prerequisites: [] }));
        vi.mocked(addCoursePrerequisite).mockResolvedValue(undefined);
        vi.mocked(updateCourseSkill).mockRejectedValue(http(400, 'Please check the supplied information.'));
        await mountApp(`/teach/courses/${courseId}/skills`);
        await openSkill('Variables');
        await type('Skill name', 'Variables renamed');
        await addPrerequisite('Loops');
        await click('Save skill');
        expect(text()).toContain("Saved: Loops as a prerequisite. The name and description couldn't be saved. Your edits are still here.");
        expect(text()).not.toContain('Skill saved.');
    });

    it('keeps a created skill bound to the form when its prerequisite is refused, so saving again edits instead of duplicating', async () => {
        const arraysSkill = { id: '00000000-0000-4000-8000-0000000000a4', name: 'Arrays', description: null };
        vi.mocked(getOwnedSkillGraph).mockResolvedValueOnce(graphOf()).mockResolvedValue(graphOf({ skills: [loops, variables, arraysSkill] }));
        vi.mocked(createCourseSkill).mockResolvedValue(arraysSkill);
        vi.mocked(addCoursePrerequisite).mockRejectedValueOnce(http(404, 'The requested resource is unavailable.')).mockResolvedValue(undefined);
        await mountApp(`/teach/courses/${courseId}/skills`);
        await click('Add skill');
        await type('Skill name', 'Arrays');
        await addPrerequisite('Variables');
        await act(async () => find('Add skill', document.querySelector('form')!).click()); await settle();
        expect(createCourseSkill).toHaveBeenCalledTimes(1);
        expect(text()).toContain("Saved: the skill Arrays. Variables couldn't be added as a prerequisite. A skill it needs is no longer available. Your edits are still here.");
        expect(field('Skill name').value).toBe('Arrays');

        await click('Save skill');
        expect(createCourseSkill).toHaveBeenCalledTimes(1);
        expect(addCoursePrerequisite).toHaveBeenLastCalledWith(courseId, arraysSkill.id, variables.id, expect.anything());
        expect(text()).toContain('Skill saved.');
    // Full-shell multi-step journey: hosted execution can exceed the default 5s budget.
    }, 15000);
});

describe('N5: shell navigation asks before an editor with unsaved edits is left', () => {
    it('asks on Teaching from a dirty assignment editor; Stay keeps the route and draft, Leave navigates once', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        await mountApp(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Assignment title', 'Unsaved title');
        await act(async () => navLink('Teaching').click()); await flush();
        expect(confirmDialog('Leave without saving?')).toBeTruthy();
        expect(location).toBe(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await click('Stay', confirmDialog('Leave without saving?'));
        expect(location).toBe(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        expect(field('Assignment title').value).toBe('Unsaved title');

        await act(async () => navLink('Teaching').click()); await flush();
        expect(dialogs().filter((item) => item.textContent?.includes('Leave without saving?'))).toHaveLength(1);
        await click('Leave', confirmDialog('Leave without saving?'));
        expect(location).toBe('/teach');
    });

    it('asks on the home link from a dirty quiz editor, and not at all once nothing is unsaved', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz());
        vi.mocked(replaceUnusedHiddenQuiz).mockResolvedValue(quiz({ title: 'Renamed quiz' }));
        await mountApp(`/teach/courses/${courseId}/quizzes/${quizId}`);
        await type('Quiz title', 'Renamed quiz');
        await act(async () => navLink('CodeMastery home').click()); await flush();
        expect(confirmDialog('Leave without saving?')).toBeTruthy();
        await click('Stay', confirmDialog('Leave without saving?'));
        await click('Save changes');
        await act(async () => navLink('Catalogue').click()); await flush();
        expect(dialogs().some((item) => item.textContent?.includes('Leave without saving?'))).toBe(false);
        expect(location).toBe('/courses');
    });
});

describe('N6: keyboard focus stays in the lesson row after mapping and unmapping', () => {
    it('returns focus to the row instead of <body>', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValueOnce(graphOf())
            .mockResolvedValueOnce(graphOf({ mappings: [{ lessonId: lessonOneId, skillId: loops.id }] }))
            .mockResolvedValue(graphOf());
        vi.mocked(mapCourseLessonSkill).mockResolvedValue(undefined);
        vi.mocked(unmapCourseLessonSkill).mockResolvedValue(undefined);
        await mountApp(`/teach/courses/${courseId}/skills`);
        await click('Lesson mapping');
        const row = () => [...document.querySelectorAll<HTMLElement>('li')].find((item) => item.querySelector('[data-mapping-title]')?.textContent === 'For Loops')!;
        await act(async () => find('Add skill', row()).click()); await flush();
        const option = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent === 'Loops')!;
        await act(async () => option.click()); await settle();
        expect(mapCourseLessonSkill).toHaveBeenCalledWith(courseId, lessonOneId, loops.id, expect.anything());
        expect(document.activeElement).not.toBe(document.body);
        expect(row().contains(document.activeElement)).toBe(true);

        await act(async () => find('Remove Loops from For Loops', row()).click()); await settle();
        expect(unmapCourseLessonSkill).toHaveBeenCalledTimes(1);
        expect(row().contains(document.activeElement)).toBe(true);
        expect(document.activeElement?.textContent).toContain('Add skill');
    });
});

describe('N10: assignment instants are compared to the microsecond', () => {
    it('distinguishes sub-millisecond differences and accepts equivalent representations', () => {
        expect(sameInstant('2026-12-01T10:00:00.123456Z', '2026-12-01T10:00:00.123999Z')).toBe(false);
        expect(sameInstant('2026-12-01T10:00:00.000400Z', '2026-12-01T10:00:00Z')).toBe(false);
        expect(sameInstant('2026-12-01T10:00:00.123456Z', '2026-12-01T17:00:00.1234560+07:00')).toBe(true);
        expect(sameInstant('2026-12-01T10:00:00Z', '2026-12-01t10:00:00.000z')).toBe(true);
        expect(sameInstant('2026-12-01T00:30:00-02:30', '2026-12-01T03:00:00Z')).toBe(true);
        expect(instantMicros('2026-12-01T10:00:00.1234567Z')).toBeNull();
        expect(new Date(instantMicros('0050-01-01T00:00:00Z')!.seconds * 1000).getUTCFullYear()).toBe(50);
    });

    it('confirms an unknown-outcome save only when the deadline matches to the microsecond', () => {
        const draft = { title: 'Lab', instructions: 'Do it.', deadlineInput: '2026-12-01T17:00', lessonId: null };
        const baseline = { input: '2026-12-01T17:00', iso: '2026-12-01T10:00:00.123456Z' };
        const current = assignment({ title: 'Lab', instructions: 'Do it.', lessonId: null, deadlineAt: '2026-12-01T10:00:00.123456Z' });
        expect(sameAssignment(draft, baseline, current)).toBe(true);
        expect(sameAssignment(draft, baseline, { ...current, deadlineAt: '2026-12-01T10:00:00.123999Z' })).toBe(false);
        expect(sameAssignment(draft, baseline, { ...current, deadlineAt: '2026-12-01T17:00:00.123456+07:00' })).toBe(true);
    });
});

// --- PR #273 ultrareview remediation regressions (U2–U5) ---

describe('U2: a failed background re-read keeps the course editor, its drafts and an explicit refresh failure', () => {
    it('keeps the Settings draft through a 500 re-read, says the copy is not current, and recovers with "Try again"', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture())
            .mockRejectedValueOnce(new ApiError('http', 'x', 500))
            .mockResolvedValueOnce(ownedCourseFixture({ publicationStatus: 'published' }));
        vi.mocked(setOwnedCoursePublication).mockResolvedValue(ownedCourseFixture({ publicationStatus: 'published' }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Description', 'An unsaved description');
        const input = field('Description');

        // The publication change succeeds; the shell's re-read of the course fails with an unknown outcome.
        await click('Publish course');
        await click('Publish course', confirmDialog('Publish course?'));
        await settle();
        expect(getOwnedCourse).toHaveBeenCalledTimes(2);
        expect(text()).toContain("We couldn't load this course. The last loaded version is shown.");
        expect(document.querySelector('main h1')?.textContent).toBe('Python Foundations');
        expect(field('Description')).toBe(input);
        expect(field('Description').value).toBe('An unsaved description');
        expect(text()).toContain('Unsaved changes');
        // Nothing is retried on its own.
        await settle();
        expect(getOwnedCourse).toHaveBeenCalledTimes(2);

        await click('Try again');
        await settle();
        expect(getOwnedCourse).toHaveBeenCalledTimes(3);
        expect(text()).not.toContain('The last loaded version is shown.');
        expect(text()).toContain('Published');
        expect(field('Description').value).toBe('An unsaved description');
    });

    it('keeps the copy through a network failure but discards it on a 404 re-read (F14 state, no stale editor)', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture())
            .mockRejectedValueOnce(new ApiError('network', 'down'))
            .mockRejectedValueOnce(http(404, 'The requested resource is unavailable.'));
        vi.mocked(setOwnedCoursePublication).mockResolvedValue(ownedCourseFixture({ publicationStatus: 'published' }));
        await mountApp(`/teach/courses/${courseId}`);
        await click('Publish course');
        await click('Publish course', confirmDialog('Publish course?'));
        await settle();
        expect(text()).toContain('The last loaded version is shown.');
        expect(text()).toContain('Control Flow');

        await click('Try again');
        await settle();
        expect(text()).toContain('Course not available');
        expect(text()).not.toContain('Control Flow');
        expect(text()).not.toContain('Python Foundations');
    });

    it('keeps the open skill draft when the graph re-read after an unknown skill save fails', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValueOnce(graphOf()).mockRejectedValue(new ApiError('network', 'down'));
        vi.mocked(createCourseSkill).mockRejectedValue(new ApiError('network', 'down'));
        await mountApp(`/teach/courses/${courseId}/skills`);
        await click('Add skill');
        await type('Skill name', 'Arrays');
        await act(async () => find('Add skill', document.querySelector('form')!).click()); await settle();
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(2);
        expect(text()).toContain("Skills couldn't be loaded.");
        expect(field('Skill name').value).toBe('Arrays');
        expect(text()).toContain('Variables');
    });
});

describe('U3: Create course takes part in shell navigation', () => {
    it('announces and focuses invalid course creation, including a repeated submit', async () => {
        await mountApp('/teach/courses/new');
        await click('Create course');
        const summary = document.activeElement;
        expect(summary?.getAttribute('role')).toBe('alert');
        expect(summary?.textContent).toContain('Fix the highlighted fields');
        const title = field('Course title');
        expect(title.getAttribute('aria-invalid')).toBe('true');
        expect(document.getElementById(title.getAttribute('aria-describedby')!)?.textContent).toBe('Enter a course title.');
        title.focus();
        await click('Create course');
        expect(document.activeElement).toBe(summary);
        expect(createOwnedCourse).not.toHaveBeenCalled();
        await type('Course title', 'A valid title');
        expect(document.body.contains(summary)).toBe(false);
    });

    it('announces invalid course Settings without dispatching a replacement', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', '');
        await click('Save changes');
        expect(document.activeElement?.getAttribute('role')).toBe('alert');
        expect(document.activeElement?.textContent).toContain('Fix the highlighted fields');
        expect(field('Course title').getAttribute('aria-invalid')).toBe('true');
        expect(updateOwnedCourse).not.toHaveBeenCalled();
    });

    it('asks once on Teaching and the home link; Stay keeps the draft, Leave navigates exactly once', async () => {
        await mountApp('/teach/courses/new');
        await type('Course title', 'Draft course');
        await act(async () => navLink('Teaching').click()); await flush();
        expect(dialogs().filter((item) => item.textContent?.includes('Leave without saving?'))).toHaveLength(1);
        await click('Stay', confirmDialog('Leave without saving?'));
        expect(location).toBe('/teach/courses/new');
        expect(field('Course title').value).toBe('Draft course');

        await act(async () => navLink('CodeMastery home').click()); await flush();
        expect(dialogs().filter((item) => item.textContent?.includes('Leave without saving?'))).toHaveLength(1);
        await click('Leave', confirmDialog('Leave without saving?'));
        expect(location).not.toBe('/teach/courses/new');
        expect(dialogs().some((item) => item.textContent?.includes('Leave without saving?'))).toBe(false);
    });

    it('asks on Catalogue, never once nothing is unsaved, and never blocks a successful creation', async () => {
        vi.mocked(createOwnedCourse).mockResolvedValue(ownedCourseFixture());
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        await mountApp('/teach/courses/new');
        await act(async () => navLink('Catalogue').click()); await flush();
        expect(location).toBe('/courses');

        await act(async () => root.unmount()); root = createRoot(host);
        await mountApp('/teach/courses/new');
        await type('Course title', 'New course');
        await act(async () => navLink('Catalogue').click()); await flush();
        expect(confirmDialog('Leave without saving?')).toBeTruthy();
        await click('Stay', confirmDialog('Leave without saving?'));
        await type('Description', 'Basics');
        await click('Create course');
        await settle();
        expect(location).toBe(`/teach/courses/${courseId}`);
        expect(dialogs().some((item) => item.textContent?.includes('Leave without saving?'))).toBe(false);
    });

    it('keeps the draft after an unknown creation outcome and still asks before leaving', async () => {
        vi.mocked(createOwnedCourse).mockRejectedValue(new ApiError('network', 'down'));
        await mountApp('/teach/courses/new');
        await type('Course title', 'Maybe created'); await type('Description', 'Basics');
        await click('Create course');
        expect(text()).toContain("We couldn't confirm whether the course was created.");
        expect(field('Course title').value).toBe('Maybe created');
        await act(async () => navLink('Teaching').click()); await flush();
        expect(confirmDialog('Leave without saving?')).toBeTruthy();
        await click('Leave', confirmDialog('Leave without saving?'));
        expect(location).toBe('/teach');
    });
});

describe('PR338 authoring validation recovery', () => {
    it('keeps question option and correctness errors visible and associated with their controls', async () => {
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('New question');
        await type('Question', 'Choose one', dialog());
        await click('Save question', dialog());
        expect(document.activeElement?.getAttribute('role')).toBe('alert');
        const option = field('Option 1', dialog());
        expect(option.getAttribute('aria-invalid')).toBe('true');
        expect(document.getElementById(option.getAttribute('aria-describedby')!)?.textContent).toBe('Every option needs text.');
        const correct = dialog().querySelector<HTMLInputElement>('input[type="radio"]')!;
        expect(correct.getAttribute('aria-invalid')).toBe('true');
        expect(document.getElementById(correct.getAttribute('aria-describedby')!)?.textContent).toBe('Mark exactly one correct option.');
        expect(createQuestion).not.toHaveBeenCalled();
    });

    it('focuses quiz validation and links both time controls to their error', async () => {
        await mount(`/teach/courses/${courseId}/quizzes/new`);
        await type('Quiz title', 'A quiz');
        await type('Minutes', '0'); await type('Seconds', '0');
        await click('Create quiz');
        expect(document.activeElement?.getAttribute('role')).toBe('alert');
        const minutes = field('Minutes'), seconds = field('Seconds');
        expect(minutes.getAttribute('aria-invalid')).toBe('true');
        expect(seconds.getAttribute('aria-describedby')).toBe(minutes.getAttribute('aria-describedby'));
        expect(document.getElementById(minutes.getAttribute('aria-describedby')!)?.textContent).toContain('time limit');
        expect(createQuiz).not.toHaveBeenCalled();
    });

    it('announces an invalid skill name before any graph mutation', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        await mountApp(`/teach/courses/${courseId}/skills`);
        await click('Add skill');
        await act(async () => find('Add skill', document.querySelector('form')!).click()); await flush();
        expect(document.activeElement?.getAttribute('role')).toBe('alert');
        const input = field('Skill name');
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toBe('Enter a skill name.');
        expect(createCourseSkill).not.toHaveBeenCalled();
    });
});

describe('D32 restored authoring pagination', () => {
    const views = ['questions', 'quizzes', 'assignments'] as const;
    let total: number;
    function responses() {
        const bounds = (page: number) => ({ page, totalElements: total, totalPages: Math.ceil(total / 20) });
        const ids = (page: number) => Array.from({ length: Math.max(0, Math.min(20, total - page * 20)) }, (_, i) => page * 20 + i + 1);
        vi.mocked(listQuestions).mockImplementation(async (_course, page = 0) => questionPage(ids(page).map(n => q(n)), bounds(page)));
        vi.mocked(listOwnedQuizzes).mockImplementation(async (owner, page = 0) => quizPage(ids(page).map(n => quiz({ id: q(n).id, courseId: owner, title: `Quiz ${n}` })), bounds(page)));
        vi.mocked(listOwnedAssignments).mockImplementation(async (owner, page = 0) => assignmentPage(ids(page).map(n => assignment({ id: q(n).id, courseId: owner, title: `Assignment ${n}` })), bounds(page)));
    }
    const reads = (view: typeof views[number]) => view === 'questions' ? vi.mocked(listQuestions).mock.calls : view === 'quizzes' ? vi.mocked(listOwnedQuizzes).mock.calls : vi.mocked(listOwnedAssignments).mock.calls;
    const renderHistory = () => root.render(<MemoryRouter initialEntries={[`/teach/courses/${courseId}/assessments?view=${historyView}`]}>
        <AuthContext.Provider value={auth}><NavigationHistoryProvider scope={String(auth.generation)} describe={() => null}>
            <Where /><Routes><Route path="/teach/courses/:courseId/assessments" element={<HistoryAssessments />} /><Route path="/away" element={<p>Away</p>} /></Routes>
        </NavigationHistoryProvider></AuthContext.Provider></MemoryRouter>);
    let historyView: typeof views[number];
    function HistoryAssessments() { const id = useParams().courseId!; return <AssessmentsPage key={id} courseId={id} skills={skills} />; }
    async function open(view: typeof views[number], count: number, page: number) {
        historyView = view; total = count; responses();
        await act(async () => renderHistory());
        await click(`Go to page ${page + 1}`);
        expect(reads(view).map(call => call[1])).toEqual([0, page]);
        await act(async () => navigateProbe('/away'));
    }
    it.each(views)('preserves a valid restored %s page and rereads on Back and Forward', async view => {
        await open(view, 61, 2);
        await act(async () => navigateProbe(-1));
        expect(reads(view).map(call => call[1])).toEqual([0, 2, 2]);
        expect(text()).toContain('Showing 41–60 of 61');
        await act(async () => navigateProbe(1));
        expect(text()).toBe('Away');
        await act(async () => navigateProbe(-1));
        expect(reads(view).map(call => call[1])).toEqual([0, 2, 2, 2]);
    });
    for (const [scenario, initial, restored, remaining, corrected] of [
        ['deleted final record', 21, 1, 20, 0], ['multiple pages removed', 81, 4, 21, 1], ['all records removed', 41, 2, 0, 0],
    ] as const) it.each(views)(`reconciles %s after ${scenario} without a false empty state or read loop`, async view => {
        await open(view, initial, restored);
        total = remaining;
        const observations: string[] = [];
        const observer = new MutationObserver(records => {
            observations.push(text(), ...records.flatMap(record => [...record.addedNodes].map(node => node.textContent ?? '')));
        }); observer.observe(host, { childList: true, subtree: true });
        try {
            await act(async () => navigateProbe(-1));
            expect(reads(view).map(call => call[1])).toEqual([0, restored, restored, corrected]);
            if (remaining) {
                expect(text()).toContain(`of ${remaining} ${view}`);
                expect(observations.some(value => value.includes(`No ${view} yet`))).toBe(false);
            } else expect(text()).toContain(`No ${view} yet`);
            for (const value of observations) for (const match of value.matchAll(/Showing (\d+)–(\d+) of (\d+)/g)) {
                expect(Number(match[1])).toBeLessThanOrEqual(Number(match[2]));
                expect(Number(match[2])).toBeLessThanOrEqual(Number(match[3]));
            }
            await settle(); expect(reads(view)).toHaveLength(4);
            await act(async () => navigateProbe('/away')); await act(async () => navigateProbe(-1));
            expect(reads(view).at(-1)?.[1]).toBe(corrected);
            expect(reads(view)).toHaveLength(5);
        } finally { observer.disconnect(); }
    });
    for (const boundary of ['course', 'session'] as const) it.each(views)(`discards an aborted %s restoration before a different ${boundary}`, async view => {
        await open(view, 61, 2);
        let release!: () => void;
        const held = new Promise<void>(done => { release = done; });
        if (view === 'questions') vi.mocked(listQuestions).mockImplementationOnce(async () => { await held; return questionPage([], { page: 2, totalElements: 20, totalPages: 1 }); });
        if (view === 'quizzes') vi.mocked(listOwnedQuizzes).mockImplementationOnce(async () => { await held; return quizPage([], { page: 2, totalElements: 20, totalPages: 1 }); });
        if (view === 'assignments') vi.mocked(listOwnedAssignments).mockImplementationOnce(async () => { await held; return assignmentPage([], { page: 2, totalElements: 20, totalPages: 1 }); });
        await act(async () => navigateProbe(-1));
        const old = reads(view).at(-1)![3]!;
        const other = boundary === 'course' ? q(999).id : courseId;
        if (boundary === 'course') await act(async () => navigateProbe(`/teach/courses/${other}/assessments?view=${view}`));
        else {
            const nextGeneration = auth.generation + 1;
            auth = { ...auth, generation: nextGeneration, isCurrent: generation => generation === nextGeneration };
            await act(async () => renderHistory());
        }
        expect(old.signal?.aborted).toBe(true); expect(old.isCurrent?.()).toBe(false);
        expect(reads(view).at(-1)?.slice(0, 2)).toEqual([other, 0]);
        const count = reads(view).length;
        await act(async () => release());
        expect(reads(view)).toHaveLength(count); expect(text()).toContain('Showing 1–20 of 61');
    });
    it.each(views)('keeps %s loading during correction and requires deliberate retry after a failed corrected read', async view => {
        await open(view, 21, 1); total = 20;
        let release!: () => void;
        const held = new Promise<void>(done => { release = done; });
        if (view === 'questions') vi.mocked(listQuestions).mockImplementationOnce(async () => questionPage([], { page: 1, totalElements: 20, totalPages: 1 }))
            .mockImplementationOnce(async () => { await held; throw http(503); });
        if (view === 'quizzes') vi.mocked(listOwnedQuizzes).mockImplementationOnce(async () => quizPage([], { page: 1, totalElements: 20, totalPages: 1 }))
            .mockImplementationOnce(async () => { await held; throw http(503); });
        if (view === 'assignments') vi.mocked(listOwnedAssignments).mockImplementationOnce(async () => assignmentPage([], { page: 1, totalElements: 20, totalPages: 1 }))
            .mockImplementationOnce(async () => { await held; throw http(503); });
        await act(async () => navigateProbe(-1));
        expect(text()).toContain(`Loading ${view}`); expect(text()).not.toContain(`No ${view} yet`);
        expect(reads(view).map(call => call[1])).toEqual([0, 1, 1, 0]);
        await act(async () => release());
        expect(text()).toContain("couldn't be loaded."); expect(text()).not.toContain(`No ${view} yet`);
        await settle(); expect(reads(view)).toHaveLength(4);
        await click('Try again');
        expect(reads(view).map(call => call[1])).toEqual([0, 1, 1, 0, 0]);
        expect(text()).toContain(`Showing 1–20 of 20 ${view}`);
    });
});

describe('U4: deleting the only question on the last page moves to the last page the server reports', () => {
    it('reads the last remaining page once, keeps the notice, and shows the real empty state only when the bank is empty', async () => {
        const second = questionPage([q(21)], { page: 1, totalElements: 21, totalPages: 2 });
        const first = questionPage(Array.from({ length: 20 }, (_, index) => q(index + 1)), { totalElements: 21, totalPages: 2 });
        vi.mocked(listQuestions).mockImplementation(async (_course, page) => (page === 0 ? first : second));
        vi.mocked(readQuestion).mockResolvedValue(q(21));
        vi.mocked(deleteUnusedQuestion).mockResolvedValue(q(21));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('Go to page 2');
        expect(text()).toContain('Question 21');

        // After the deletion the server answers page 1 empty, with 20 questions on one page.
        const afterDelete = questionPage(Array.from({ length: 20 }, (_, index) => q(index + 1)), { totalElements: 20, totalPages: 1 });
        vi.mocked(listQuestions).mockImplementation(async (_course, page) => (page === 0 ? afterDelete
            : questionPage([], { page, totalElements: 20, totalPages: 1 })));
        await click('Edit question: Question 21'); await click('Delete question', dialog());
        await click('Delete question', confirmDialog('Delete this question?'));
        await settle();
        expect(text()).toContain('Question deleted.');
        expect(text()).not.toContain('No questions yet');
        expect(text()).toContain('Question 20');
        const pages = vi.mocked(listQuestions).mock.calls.map((call) => call[1]);
        expect(pages.slice(-2)).toEqual([1, 0]);
        await settle();
        expect(vi.mocked(listQuestions).mock.calls.map((call) => call[1]).slice(-2)).toEqual([1, 0]);
    });

    it('shows "No questions yet" when the last question of the whole bank is deleted on page 0', async () => {
        vi.mocked(listQuestions).mockResolvedValueOnce(questionPage([q(1)])).mockResolvedValue(questionPage([]));
        vi.mocked(readQuestion).mockResolvedValue(q(1));
        vi.mocked(deleteUnusedQuestion).mockResolvedValue(q(1));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('Edit question: Question 1'); await click('Delete question', dialog());
        await click('Delete question', confirmDialog('Delete this question?'));
        await settle();
        expect(text()).toContain('No questions yet');
        expect(document.activeElement).toBe(find('New question'));
        expect(vi.mocked(listQuestions).mock.calls.map((call) => call[1])).toEqual([0, 0]);
    });

    it.each(['exit first', 'write first', 'interrupted'])('returns focus to the sheet trigger after a refused DELETE (%s)', async order => {
        vi.mocked(readQuestion).mockResolvedValue(q(1));
        let refuse!: () => void;
        vi.mocked(deleteUnusedQuestion).mockImplementationOnce(() => new Promise((_, reject) => { refuse = () => reject(http(409)); }));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('Edit question: Question 1');
        const sheet = dialog(), trigger = find('Delete question', sheet);
        // Model the drawer's focus containment when MUI cannot refocus its disabled trigger.
        await act(async () => sheet.focus());
        await click('Delete question', sheet);
        const confirm = confirmDialog('Delete this question?');
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
            await act(async () => find('Delete question', confirm).click());
            if (order === 'write first') await act(async () => refuse());
            expect(document.activeElement).not.toBe(trigger);
            await act(async () => vi.runOnlyPendingTimersAsync());
            expect(confirm.isConnected).toBe(false);
            if (order !== 'write first') {
                await act(async () => sheet.focus());
                if (order === 'interrupted') await act(async () => { window.dispatchEvent(new Event('blur')); });
                await act(async () => refuse());
            }
            expect(deleteUnusedQuestion).toHaveBeenCalledOnce();
            expect(text()).toContain("This question can't be deleted");
            expect(document.activeElement).toBe(order === 'interrupted' ? sheet : trigger);
        } finally { vi.useRealTimers(); }
    });

    it('rejects a second click during dialog exit after an unknown DELETE and retries only the read', async () => {
        vi.mocked(listQuestions).mockResolvedValueOnce(questionPage([q(1)])).mockResolvedValue(questionPage([]));
        vi.mocked(readQuestion).mockResolvedValueOnce(q(1)).mockRejectedValueOnce(http(503)).mockRejectedValueOnce(http(404));
        vi.mocked(deleteUnusedQuestion).mockRejectedValue(http(500));
        await mount(`/teach/courses/${courseId}/assessments`);
        await click('Edit question: Question 1');
        const sheet = dialog();
        await click('Delete question', sheet);
        const confirm = find('Delete question', confirmDialog('Delete this question?'));
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
            await act(async () => confirm.click());
            expect(text()).toContain("We couldn't confirm whether your changes were saved.");
            expect(confirm.isConnected).toBe(true);
            await act(async () => confirm.click());
            expect(deleteUnusedQuestion).toHaveBeenCalledOnce();
            expect(readQuestion).toHaveBeenCalledTimes(2);
            await act(async () => vi.runOnlyPendingTimersAsync());
        } finally { vi.useRealTimers(); }
        await click('Try again', sheet);
        expect(readQuestion).toHaveBeenCalledTimes(3);
        expect(deleteUnusedQuestion).toHaveBeenCalledOnce();
        expect(document.activeElement).toBe(find('New question'));
    });

    it.each(['slow delete', 'retry read', 'window blur'])('respects focus while the last question is being deleted (%s)', async scenario => {
        vi.mocked(listQuestions).mockResolvedValueOnce(questionPage([q(1)])).mockResolvedValue(questionPage([]));
        vi.mocked(readQuestion).mockResolvedValueOnce(q(1));
        let complete!: () => void;
        if (scenario === 'retry read') {
            vi.mocked(deleteUnusedQuestion).mockRejectedValueOnce(http(500));
            vi.mocked(readQuestion).mockRejectedValueOnce(http(503))
                .mockImplementationOnce(() => new Promise((_, reject) => { complete = () => reject(http(404)); }));
        } else {
            vi.mocked(deleteUnusedQuestion).mockImplementationOnce(() => new Promise(resolve => { complete = () => resolve(q(1)); }));
        }
        await mount(`/teach/courses/${courseId}/assessments`);
        const edit = find('Edit question: Question 1');
        edit.focus();
        await click('Edit question: Question 1');
        const sheet = dialog();
        await click('Delete question', sheet);
        await click('Delete question', confirmDialog('Delete this question?'));
        if (scenario === 'retry read') await click('Try again', sheet);
        // Model MUI's automatic focus containment after the inner dialog exits.
        await act(async () => { sheet.blur(); sheet.focus(); });
        expect(document.activeElement).toBe(sheet);
        if (scenario === 'window blur') await act(async () => { window.dispatchEvent(new Event('blur')); });
        await act(async () => complete());
        expect(text()).toContain('No questions yet');
        expect(deleteUnusedQuestion).toHaveBeenCalledTimes(1);
        expect(document.activeElement === find('New question')).toBe(scenario !== 'window blur');
    });
});


const saveStatuses = () => [...document.querySelectorAll('[role="status"]')].map((node) => node.textContent);
const refreshingSettings = 'Settings saved. Refreshing course…';
const unrefreshedSettings = "Settings saved, but the current values couldn't be loaded.";
const pendingCourse = () => {
    let resolve!: (value: OwnedCourse) => void, reject!: (error: unknown) => void;
    const promise = new Promise<OwnedCourse>((done, fail) => { resolve = done; reject = fail; });
    return { promise, resolve, reject };
};

describe('D1-R1: acknowledged Settings wait for an eligible shared read', () => {
    const cases = ['GET-before-commit', 'restored-original', 'original-D1'] as const;
    const failures = ['network', 'protocol', '503'] as const;
    it.each(cases.flatMap((sequence) => failures.map((failure) => ({ sequence, failure }))))(
        '$sequence with $failure: pending, failed and retried reconciliation remain explicit', async ({ sequence, failure }) => {
            vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
            const original = ownedCourseFixture();
            const acknowledged = ownedCourseFixture({ title: 'Acknowledged A', description: 'Acknowledged description A', prerequisiteDescription: 'Acknowledged prerequisites A' });
            const observed = ownedCourseFixture({ title: sequence === 'restored-original' ? original.title : 'Observed B', publicationStatus: 'published' });
            const reconciled = sequence === 'GET-before-commit' ? { ...acknowledged, publicationStatus: 'published' as const } : observed;
            const write = pendingCourse(), refresh = pendingCourse(), retry = pendingCourse();
            vi.mocked(updateOwnedCourse).mockReturnValueOnce(write.promise);
            vi.mocked(setOwnedCoursePublication).mockResolvedValueOnce(observed);
            vi.mocked(getOwnedCourse).mockResolvedValueOnce(original).mockResolvedValueOnce(observed)
                .mockReturnValueOnce(refresh.promise).mockReturnValueOnce(retry.promise);
            await mountApp(`/teach/courses/${courseId}/settings`);
            const input = field('Course title');
            await type('Course title', acknowledged.title);
            await type('Description', acknowledged.description);
            await type('Prerequisites (optional)', acknowledged.prerequisiteDescription!);
            await click('Save changes');
            // Same frontend order, different possible commits: B before A; A then B; or A then restored X.
            await refreshSharedCourse();
            expect(document.querySelector('main h1')?.textContent).toBe(observed.title);
            await act(async () => write.resolve(acknowledged));
            expect(field('Course title')).toBe(input);
            expect(input.value).toBe(acknowledged.title);
            expect(field('Description').value).toBe(acknowledged.description);
            expect(field('Prerequisites (optional)').value).toBe(acknowledged.prerequisiteDescription);
            expect(saveStatuses()).toContain(refreshingSettings);
            expect(saveStatuses()).not.toContain('Saved');
            expect(find('Save changes').hasAttribute('disabled')).toBe(true);
            expect(text()).not.toContain('Unsaved changes');
            expect(getOwnedCourse).toHaveBeenCalledTimes(3);
            const error = failure === '503' ? new ApiError('http', 'Unavailable', 503) : new ApiError(failure, 'Read failed');
            await act(async () => refresh.reject(error));
            expect(input.value).toBe(acknowledged.title);
            expect(field('Description').value).toBe(acknowledged.description);
            expect(field('Prerequisites (optional)').value).toBe(acknowledged.prerequisiteDescription);
            expect(saveStatuses()).toContain(unrefreshedSettings);
            expect(saveStatuses()).not.toContain('Saved');
            expect(text()).toContain('The last loaded version is shown.');
            expect(getOwnedCourse).toHaveBeenCalledTimes(3);
            expect(updateOwnedCourse).toHaveBeenCalledTimes(1);
            await click('Try again');
            expect(saveStatuses()).toContain(refreshingSettings);
            expect(input.value).toBe(acknowledged.title);
            expect(field('Description').value).toBe(acknowledged.description);
            expect(field('Prerequisites (optional)').value).toBe(acknowledged.prerequisiteDescription);
            // Reuse the exact object for B/X too: read completion, not object identity, is the evidence.
            await act(async () => retry.resolve(reconciled));
            expect(field('Course title')).toBe(input);
            expect(input.value).toBe(reconciled.title);
            expect(field('Description').value).toBe(reconciled.description);
            expect(field('Prerequisites (optional)').value).toBe(reconciled.prerequisiteDescription ?? '');
            expect(document.querySelector('main h1')?.textContent).toBe(reconciled.title);
            expect(saveStatuses()).toContain('Saved');
            expect(saveStatuses()).not.toContain(unrefreshedSettings);
            expect(updateOwnedCourse).toHaveBeenCalledTimes(1);
            expect(getOwnedCourse).toHaveBeenCalledTimes(4);
        // Match the existing long Settings journeys without changing shared helpers or assertions.
        }, 15000);

    it('ignores a pre-acknowledgment shared read resolving after the Settings reload', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const write = pendingCourse(), publicationRead = pendingCourse(), refresh = pendingCourse();
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture())
            .mockReturnValueOnce(publicationRead.promise).mockReturnValueOnce(refresh.promise);
        vi.mocked(updateOwnedCourse).mockReturnValueOnce(write.promise);
        vi.mocked(setOwnedCoursePublication).mockResolvedValueOnce(ownedCourseFixture({ publicationStatus: 'published' }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'A'); await click('Save changes');
        await refreshSharedCourse();
        await act(async () => write.resolve(ownedCourseFixture({ title: 'A' })));
        expect(vi.mocked(getOwnedCourse).mock.calls[1][1]?.signal?.aborted).toBe(true);
        await act(async () => publicationRead.resolve(ownedCourseFixture({ title: 'Stale B' })));
        expect(field('Course title').value).toBe('A');
        expect(saveStatuses()).toContain(refreshingSettings);
        await act(async () => refresh.resolve(ownedCourseFixture({ title: 'Eligible C' })));
        expect(field('Course title').value).toBe('Eligible C');
        expect(saveStatuses()).toContain('Saved');
        expect(getOwnedCourse).toHaveBeenCalledTimes(3);
    });

    it('allows a post-acknowledgment shared read to supersede the Settings read', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const oldRead = pendingCourse(), publicationRead = pendingCourse();
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture())
            .mockReturnValueOnce(oldRead.promise).mockReturnValueOnce(publicationRead.promise);
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(ownedCourseFixture({ title: 'A' }));
        vi.mocked(setOwnedCoursePublication).mockResolvedValueOnce(ownedCourseFixture({ title: 'B', publicationStatus: 'published' }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'A'); await click('Save changes');
        await refreshSharedCourse();
        await act(async () => oldRead.resolve(ownedCourseFixture({ title: 'Abandoned A' })));
        expect(field('Course title').value).toBe('A');
        expect(saveStatuses()).toContain(refreshingSettings);
        await act(async () => publicationRead.resolve(ownedCourseFixture({ title: 'B', publicationStatus: 'published' })));
        expect(field('Course title').value).toBe('B');
        expect(saveStatuses()).toContain('Saved');
        expect(getOwnedCourse).toHaveBeenCalledTimes(3);
    });

    it('waits for first-save recovery before a second acknowledgment and preserves its draft', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const firstRead = pendingCourse(), secondWrite = pendingCourse(), secondRead = pendingCourse(), retry = pendingCourse();
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture())
            .mockReturnValueOnce(firstRead.promise).mockReturnValueOnce(secondRead.promise).mockReturnValueOnce(retry.promise);
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(ownedCourseFixture({ title: 'A' })).mockReturnValueOnce(secondWrite.promise);
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'A'); await click('Save changes');
        await type('Course title', 'C'); await click('Save changes');
        expect(updateOwnedCourse).toHaveBeenCalledTimes(1);
        await act(async () => firstRead.resolve(ownedCourseFixture({ title: 'Older B' })));
        await click('Save changes');
        expect(field('Course title').value).toBe('C');
        await act(async () => secondWrite.resolve(ownedCourseFixture({ title: 'C' })));
        expect(field('Course title').value).toBe('C');
        expect(saveStatuses()).toContain(refreshingSettings);
        await act(async () => secondRead.reject(new ApiError('http', 'Unavailable', 503)));
        expect(field('Course title').value).toBe('C');
        expect(saveStatuses()).toContain(unrefreshedSettings);
        await click('Try again'); await act(async () => retry.resolve(ownedCourseFixture({ title: 'Observed after C' })));
        expect(field('Course title').value).toBe('Observed after C');
        expect(saveStatuses()).toContain('Saved');
        expect(updateOwnedCourse).toHaveBeenCalledTimes(2);
    // Two acknowledgments plus failed/retried reconciliation share the existing 15s journey budget.
    }, 15000);

    it('requires first-save recovery before the second save and keeps its later result', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const firstRead = pendingCourse(), secondRead = pendingCourse();
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture())
            .mockReturnValueOnce(firstRead.promise).mockReturnValueOnce(secondRead.promise);
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(ownedCourseFixture({ title: 'A' }))
            .mockResolvedValueOnce(ownedCourseFixture({ title: 'C' }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'A'); await click('Save changes');
        await type('Course title', 'C'); await click('Save changes');
        expect(updateOwnedCourse).toHaveBeenCalledTimes(1);
        await act(async () => firstRead.resolve(ownedCourseFixture({ title: 'A' })));
        await click('Save changes');
        expect(field('Course title').value).toBe('C');
        expect(saveStatuses()).toContain(refreshingSettings);
        await act(async () => secondRead.resolve(ownedCourseFixture({ title: 'C' })));
        expect(field('Course title').value).toBe('C');
        expect(saveStatuses()).toContain('Saved');
    });

    it('does not guard navigation solely because acknowledged metadata could not be reconciled', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockRejectedValueOnce(new ApiError('network', 'Offline'));
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(ownedCourseFixture({ title: 'A' }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'A'); await click('Save changes');
        expect(saveStatuses()).toContain(unrefreshedSettings);
        await act(async () => navLink('Teaching').click()); await flush();
        expect(location).toBe('/teach');
        expect(confirmDialog('Leave without saving?')).toBeUndefined();
    });

    it.each(['course', 'session'] as const)('discards unresolved reconciliation after a %s replacement', async (boundary) => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const refresh = pendingCourse();
        let generation = 1;
        auth = { ...auth, isCurrent: (value) => value === generation };
        const nextId = boundary === 'course' ? '00000000-0000-4000-8000-0000000000c2' : courseId;
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(refresh.promise)
            .mockResolvedValueOnce(ownedCourseFixture({ id: nextId, title: 'New context' }));
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(ownedCourseFixture({ title: 'A' }));
        function SwitchCourse() { const navigate = useNavigate(); return <button onClick={() => navigate(`/teach/courses/${nextId}/settings`)}>Switch course probe</button>; }
        const tree = () => <MemoryRouter initialEntries={[`/teach/courses/${courseId}/settings`]}>
            <AuthContext.Provider value={auth}><SwitchCourse /><Where /><AppRouter catalogue={<p>Catalogue stub</p>} /></AuthContext.Provider>
        </MemoryRouter>;
        await act(async () => root.render(tree()));
        await type('Course title', 'A'); await click('Save changes');
        expect(saveStatuses()).toContain(refreshingSettings);
        if (boundary === 'course') await click('Switch course probe');
        else { generation = 2; auth = { ...auth, generation, user: { ...auth.user!, id: arrays.id } }; await act(async () => root.render(tree())); }
        await settle();
        expect(vi.mocked(getOwnedCourse).mock.calls[1][1]?.signal?.aborted).toBe(true);
        await act(async () => refresh.resolve(ownedCourseFixture({ title: 'Old acknowledged context' })));
        expect(field('Course title').value).toBe('New context');
        expect(saveStatuses()).not.toContain('Saved');
        expect(saveStatuses()).not.toContain(refreshingSettings);
    });

    it.each([403, 404])('discards acknowledged fields after a confirmed reconciliation refusal %s', async (status) => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockRejectedValueOnce(http(status));
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(ownedCourseFixture({ title: 'A' }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'A'); await click('Save changes');
        expect(document.querySelector('input')).toBeNull();
        expect(saveStatuses()).not.toContain('Saved');
        expect(saveStatuses()).not.toContain(unrefreshedSettings);
    });
});

describe('U5: Course Settings keeps "Saved" and drafts across re-reads', () => {
    it.each(['course', 'session'] as const)('D1: discards a delayed save after a %s change', async (boundary) => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        let generation = 1;
        auth = { ...auth, isCurrent: (value) => value === generation };
        const nextId = boundary === 'course' ? '00000000-0000-4000-8000-0000000000c2' : courseId;
        const next = ownedCourseFixture({ id: nextId, title: 'New context' });
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockResolvedValue(next);
        let resolveSave!: (value: OwnedCourse) => void;
        vi.mocked(updateOwnedCourse).mockReturnValue(new Promise<OwnedCourse>((resolve) => { resolveSave = resolve; }));
        function SwitchCourse() {
            const navigate = useNavigate();
            return <button onClick={() => navigate(`/teach/courses/${nextId}/settings`)}>Switch course probe</button>;
        }
        const tree = () => <MemoryRouter initialEntries={[`/teach/courses/${courseId}/settings`]}>
            <AuthContext.Provider value={auth}><SwitchCourse /><Where /><AppRouter catalogue={<p>Catalogue stub</p>} /></AuthContext.Provider>
        </MemoryRouter>;
        await act(async () => root.render(tree()));
        await type('Course title', 'Old draft'); await click('Save changes');
        if (boundary === 'course') await click('Switch course probe');
        else {
            generation = 2;
            auth = { ...auth, generation, user: { ...auth.user!, id: arrays.id } };
            await act(async () => root.render(tree()));
        }
        await settle();
        expect(field('Course title').value).toBe('New context');
        expect(vi.mocked(updateOwnedCourse).mock.calls[0][2]?.signal?.aborted).toBe(true);
        await act(async () => resolveSave(ownedCourseFixture({ title: 'Old reply' })));
        expect(field('Course title').value).toBe('New context');
        expect(text()).not.toContain('Saved');
        expect(getOwnedCourse).toHaveBeenCalledTimes(2);
    });

    it('D1: reconciles the delayed-response race only after the post-acknowledgment read succeeds', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        let resolveSave!: (value: OwnedCourse) => void;
        const pendingSave = new Promise<OwnedCourse>((resolve) => { resolveSave = resolve; });
        const refresh = pendingCourse();
        const saved = ownedCourseFixture({ title: 'My saved version' });
        const newer = ownedCourseFixture({ title: 'Newer external commit', publicationStatus: 'published' });
        vi.mocked(updateOwnedCourse).mockReturnValue(pendingSave);
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockResolvedValueOnce(newer).mockReturnValueOnce(refresh.promise);
        vi.mocked(setOwnedCoursePublication).mockResolvedValue(newer);
        await mountApp(`/teach/courses/${courseId}/settings`);
        const input = field('Course title');
        await type('Course title', 'My saved version');
        await click('Save changes');
        expect(input.disabled).toBe(true);
        // A committed first; its reply is delayed. A later writer commits B, which this shared read sees.
        await refreshSharedCourse();
        await settle();
        expect(document.querySelector('main h1')?.textContent).toBe('Newer external commit');
        await act(async () => resolveSave(saved));
        await settle();
        expect(field('Course title')).toBe(input);
        expect(input.value).toBe('My saved version');
        expect(saveStatuses()).toContain(refreshingSettings);
        expect(saveStatuses()).not.toContain('Saved');
        await act(async () => refresh.resolve(newer));
        expect(field('Course title')).toBe(input);
        expect(input.value).toBe('Newer external commit');
        expect(saveStatuses()).toContain('Saved');
        expect(getOwnedCourse).toHaveBeenCalledTimes(3);
        expect(updateOwnedCourse).toHaveBeenCalledTimes(1);
        await act(async () => navLink('Teaching').click()); await flush();
        expect(location).toBe('/teach');
        expect(confirmDialog('Leave without saving?')).toBeUndefined();
    });

    it('D1: keeps the acknowledged fields while the ordinary post-save read is pending or fails', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        let rejectRead!: (error: unknown) => void;
        const pendingRead = new Promise<OwnedCourse>((_resolve, reject) => { rejectRead = reject; });
        const saved = ownedCourseFixture({ title: 'Acknowledged title' });
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(pendingRead)
            .mockResolvedValueOnce({ ...saved });
        vi.mocked(updateOwnedCourse).mockResolvedValue(saved);
        await mountApp(`/teach/courses/${courseId}/settings`);
        const input = field('Course title');
        await type('Course title', 'Acknowledged title');
        await click('Save changes');
        expect(input.value).toBe('Acknowledged title');
        expect(saveStatuses()).toContain(refreshingSettings);
        expect(document.querySelector('main h1')?.textContent).toBe('Python Foundations');
        await act(async () => rejectRead(new ApiError('http', 'unavailable', 503)));
        expect(input.value).toBe('Acknowledged title');
        expect(text()).toContain('The last loaded version is shown.');
        expect(saveStatuses()).toContain(unrefreshedSettings);
        expect(saveStatuses()).not.toContain('Saved');
        await click('Try again'); await settle();
        expect(field('Course title')).toBe(input);
        expect(input.value).toBe('Acknowledged title');
        expect(text()).toContain('Saved');
        expect(getOwnedCourse).toHaveBeenCalledTimes(3);
    });

    it('D1: does not revert to a newly read pre-save snapshot while the post-save read waits', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        let resolveSave!: (value: OwnedCourse) => void, resolveRead!: (value: OwnedCourse) => void;
        vi.mocked(updateOwnedCourse).mockReturnValue(new Promise<OwnedCourse>((resolve) => { resolveSave = resolve; }));
        const published = ownedCourseFixture({ publicationStatus: 'published' });
        vi.mocked(setOwnedCoursePublication).mockResolvedValue(published);
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockResolvedValueOnce(published)
            .mockReturnValueOnce(new Promise<OwnedCourse>((resolve) => { resolveRead = resolve; }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'Acknowledged title'); await click('Save changes');
        await refreshSharedCourse();
        await act(async () => resolveSave(ownedCourseFixture({ title: 'Acknowledged title' })));
        expect(field('Course title').value).toBe('Acknowledged title');
        expect(saveStatuses()).toContain(refreshingSettings);
        expect(saveStatuses()).not.toContain('Saved');
        await act(async () => resolveRead(ownedCourseFixture({ title: 'Acknowledged title', publicationStatus: 'published' })));
        expect(field('Course title').value).toBe('Acknowledged title');
        expect(getOwnedCourse).toHaveBeenCalledTimes(3);
    });

    it('D1: adopts a fresh post-save read even when another writer restores the pre-save values', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const original = ownedCourseFixture();
        let resolveRead!: (value: OwnedCourse) => void;
        const pendingRead = new Promise<OwnedCourse>((resolve) => { resolveRead = resolve; });
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(original).mockReturnValueOnce(pendingRead);
        vi.mocked(updateOwnedCourse).mockResolvedValue(ownedCourseFixture({ title: 'Acknowledged title' }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'Acknowledged title');
        await click('Save changes');
        expect(field('Course title').value).toBe('Acknowledged title');
        // A decoded GET is a new snapshot, even when its metadata equals an older read's metadata.
        await act(async () => resolveRead({ ...original }));
        expect(field('Course title').value).toBe(original.title);
        expect(text()).toContain('Saved');
    });

    it('D1: preserves a new dirty draft when the post-save read finishes', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        let resolveRead!: (value: OwnedCourse) => void;
        const pendingRead = new Promise<OwnedCourse>((resolve) => { resolveRead = resolve; });
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(pendingRead);
        vi.mocked(updateOwnedCourse).mockResolvedValue(ownedCourseFixture({ title: 'Saved title' }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'Saved title'); await click('Save changes');
        await type('Description', 'My next unsaved draft');
        await act(async () => resolveRead(ownedCourseFixture({ title: 'Other writer', description: 'Other description' })));
        expect(field('Course title').value).toBe('Saved title');
        expect(field('Description').value).toBe('My next unsaved draft');
        expect(text()).toContain('Unsaved changes');
        await act(async () => navLink('Teaching').click()); await flush();
        expect(confirmDialog('Leave without saving?')).toBeTruthy();
        await click('Stay', confirmDialog('Leave without saving?'));
        expect(field('Description').value).toBe('My next unsaved draft');
    });

    it('keeps "Saved" and the mounted form after the post-save re-read returns the new metadata', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const saved = ownedCourseFixture({ title: 'Python Basics', description: 'Variables, loops and functions.' });
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockResolvedValue(saved);
        vi.mocked(updateOwnedCourse).mockResolvedValue(saved);
        await mountApp(`/teach/courses/${courseId}/settings`);
        const input = field('Course title');
        await type('Course title', '  Python Basics  ');
        await click('Save changes');
        await settle();
        expect(getOwnedCourse).toHaveBeenCalledTimes(2);
        expect(document.querySelector('main h1')?.textContent).toBe('Python Basics');
        expect(field('Course title')).toBe(input);
        expect(field('Course title').value).toBe('Python Basics');
        expect(text()).toContain('Saved');
        expect(text()).not.toContain('Unsaved changes');
    });

    it('never reports "Saved" for an unknown outcome and keeps the draft over a newer committed copy', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture())
            .mockResolvedValue(ownedCourseFixture({ title: 'Renamed elsewhere' }));
        vi.mocked(updateOwnedCourse).mockRejectedValue(new ApiError('network', 'down'));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'My draft title');
        await click('Save changes');
        await settle();
        expect(text()).toContain("We couldn't confirm whether your changes were saved.");
        expect(text()).not.toMatch(/(^|[^d ])Saved/);
        expect(document.querySelector('main h1')?.textContent).toBe('Renamed elsewhere');
        expect(field('Course title').value).toBe('My draft title');
        expect(text()).toContain('Unsaved changes');
    });

    it('takes over another writer\'s committed metadata only while the form is clean', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture())
            .mockResolvedValue(ownedCourseFixture({ publicationStatus: 'published', description: 'Changed by another tab.' }));
        vi.mocked(setOwnedCoursePublication).mockResolvedValue(ownedCourseFixture({ publicationStatus: 'published' }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await refreshSharedCourse();
        await settle();
        expect(field('Description').value).toBe('Changed by another tab.');
        expect(text()).not.toContain('Unsaved changes');
    });
});

// D1-R2: acknowledged metadata belongs to the course/session owner; drafts belong to the tab.
describe('D1-R2: Settings acknowledgment survives tab replacement', () => {
    const acknowledged = () => ownedCourseFixture({ title: 'Acknowledged A', description: 'Description A', prerequisiteDescription: 'Prerequisites A' });
    const expectMetadata = (value: OwnedCourse) => {
        expect(field('Course title').value).toBe(value.title);
        expect(field('Description').value).toBe(value.description);
        expect(field('Prerequisites (optional)').value).toBe(value.prerequisiteDescription ?? '');
    };

    it.each(['pending', '503', 'network', 'protocol'] as const)('%s remount preserves all acknowledged fields and the next full replacement', async (outcome) => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const firstRead = pendingCourse(), secondRead = pendingCourse();
        const saved = acknowledged();
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture())
            .mockReturnValueOnce(firstRead.promise);
        if (outcome !== 'pending') vi.mocked(getOwnedCourse).mockResolvedValueOnce(saved);
        vi.mocked(getOwnedCourse).mockReturnValueOnce(secondRead.promise);
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(saved)
            .mockResolvedValueOnce({ ...saved, description: 'Description C' });
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', saved.title); await type('Description', saved.description);
        await type('Prerequisites (optional)', saved.prerequisiteDescription!); await click('Save changes');
        if (outcome !== 'pending') await act(async () => firstRead.reject(outcome === '503' ? http(503) : new ApiError(outcome, 'Failed read')));
        await click('Content');
        expect(confirmDialog('Leave without saving?')).toBeUndefined();
        await click('Settings');
        expectMetadata(saved);
        expect(saveStatuses()).toContain(outcome === 'pending' ? refreshingSettings : unrefreshedSettings);
        expect(saveStatuses()).not.toContain('Saved');
        if (outcome !== 'pending') expect(find('Try again')).toBeTruthy();
        expect(getOwnedCourse).toHaveBeenCalledTimes(2);
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(1);
        expect(updateOwnedCourse).toHaveBeenCalledTimes(1);
        await type('Description', 'Description C'); await click('Save changes');
        expect(updateOwnedCourse).toHaveBeenCalledTimes(1);
        if (outcome === 'pending') await act(async () => firstRead.resolve(saved));
        else await click('Try again');
        await click('Save changes');
        expect(vi.mocked(updateOwnedCourse).mock.calls[1][1]).toEqual({
            title: saved.title, description: 'Description C', prerequisiteDescription: saved.prerequisiteDescription,
        });
        expect(getOwnedCourse).toHaveBeenCalledTimes(outcome === 'pending' ? 3 : 4);
        expectMetadata({ ...saved, description: 'Description C' });
        expect(saveStatuses()).toContain(refreshingSettings);
        await act(async () => secondRead.resolve({ ...saved, title: 'Eligible after C', description: 'Description C' }));
        expectMetadata({ ...saved, title: 'Eligible after C', description: 'Description C' });
        expect(saveStatuses()).toContain('Saved');
        expect(updateOwnedCourse).toHaveBeenCalledTimes(2);
    // Hosted Node22 exceeded 5s; the same journey completes with all original oracles.
    }, 15000);

    it('retries a failed reconciliation once after remount without replaying PUT', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const retry = pendingCourse();
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockRejectedValueOnce(http(503)).mockReturnValueOnce(retry.promise);
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(acknowledged());
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'Acknowledged A'); await click('Save changes');
        await click('Content'); await click('Settings');
        expectMetadata(acknowledged()); expect(saveStatuses()).toContain(unrefreshedSettings);
        await click('Try again');
        expectMetadata(acknowledged()); expect(saveStatuses()).toContain(refreshingSettings);
        expect(getOwnedCourse).toHaveBeenCalledTimes(3); expect(updateOwnedCourse).toHaveBeenCalledTimes(1);
        await act(async () => retry.resolve(ownedCourseFixture({ title: 'Observed after retry' })));
        expectMetadata(ownedCourseFixture({ title: 'Observed after retry' }));
        expect(saveStatuses()).toContain('Saved');
    });

    it.each(['acknowledged', 'another-writer', 'restored-original'] as const)('adopts %s metadata when the eligible read completes outside Settings', async (value) => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const refresh = pendingCourse(), saved = acknowledged();
        const observed = value === 'acknowledged' ? saved : value === 'restored-original' ? ownedCourseFixture() : ownedCourseFixture({ title: 'Writer B' });
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(refresh.promise);
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(saved);
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', saved.title); await click('Save changes'); await click('Content');
        await act(async () => refresh.resolve(observed));
        await click('Settings');
        expectMetadata(observed);
        expect(saveStatuses()).not.toContain(refreshingSettings); expect(saveStatuses()).not.toContain(unrefreshedSettings);
        expect(getOwnedCourse).toHaveBeenCalledTimes(2);
    });

    it('survives repeated tabs and quiz/Assignment routes without additional shared reads', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf({ skills: [loops, variables, arrays] }));
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz());
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(pendingCourse().promise);
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(acknowledged());
        let navigate!: ReturnType<typeof useNavigate>;
        function NavigationProbe() { navigate = useNavigate(); return null; }
        await act(async () => root.render(<MemoryRouter initialEntries={[`/teach/courses/${courseId}/settings`]}>
            <AuthContext.Provider value={auth}><NavigationProbe /><Where /><AppRouter catalogue={<p>Catalogue stub</p>} /></AuthContext.Provider>
        </MemoryRouter>));
        await type('Course title', 'Acknowledged A'); await click('Save changes');
        for (const path of ['', '/skills', '/assessments', `/quizzes/${quizId}`, `/assignments/${assignmentId}`, '']) {
            await act(async () => navigate(`/teach/courses/${courseId}${path}`)); await flush();
            await act(async () => navigate(`/teach/courses/${courseId}/settings`)); await flush();
            expectMetadata(acknowledged()); expect(saveStatuses()).toContain(refreshingSettings);
        }
        expect(getOwnedCourse).toHaveBeenCalledTimes(2); expect(getOwnedSkillGraph).toHaveBeenCalledTimes(1);
        expect(updateOwnedCourse).toHaveBeenCalledTimes(1);
    }, 15000);

    it('discards an actual draft while preserving its earlier acknowledged baseline', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const refresh = pendingCourse();
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(refresh.promise);
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(acknowledged());
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'Acknowledged A'); await click('Save changes');
        await type('Course title', 'Discard this draft'); await type('Prerequisites (optional)', 'Discard prerequisites');
        await click('Content'); await click('Stay', confirmDialog('Leave without saving?'));
        expect(field('Course title').value).toBe('Discard this draft');
        await click('Content'); await click('Leave', confirmDialog('Leave without saving?')); await click('Settings');
        expectMetadata(acknowledged()); expect(saveStatuses()).toContain(refreshingSettings);
        expect(find('Save changes').hasAttribute('disabled')).toBe(true);
        await act(async () => refresh.resolve(ownedCourseFixture({ title: 'Observed B' })));
        expectMetadata(ownedCourseFixture({ title: 'Observed B' }));
    });

    it.each(['refused', 'unknown'] as const)('a later %s mutation does not replace acknowledged metadata with its discarded draft', async (outcome) => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const firstRead = pendingCourse(), unknownRead = pendingCourse();
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(firstRead.promise).mockReturnValueOnce(unknownRead.promise);
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(acknowledged())
            .mockRejectedValueOnce(outcome === 'refused' ? http(400, 'Invalid metadata') : new ApiError('network', 'Unknown write'));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'Acknowledged A'); await click('Save changes');
        await act(async () => firstRead.resolve(acknowledged()));
        await type('Course title', 'Unconfirmed C'); await click('Save changes');
        expect(field('Course title').value).toBe('Unconfirmed C'); expect(saveStatuses()).toContain('Unsaved changes');
        if (outcome === 'unknown') expect(text()).toContain("We couldn't confirm whether your changes were saved.");
        await click('Content'); await click('Leave', confirmDialog('Leave without saving?')); await click('Settings');
        expectMetadata(acknowledged());
        if (outcome === 'unknown') expect(sharedProbe.course.revalidating).toBe(true);
        const eligible = unknownRead;
        if (outcome === 'refused') await refreshSharedCourse();
        expectMetadata(acknowledged());
        await act(async () => eligible.resolve(ownedCourseFixture({ title: 'Observed actual state' })));
        expectMetadata(ownedCourseFixture({ title: 'Observed actual state' }));
        expect(updateOwnedCourse).toHaveBeenCalledTimes(2);
    }, 15000);

    it.each(['pending', 'failed'] as const)('drops %s acknowledgment across logout and same-Course authentication replacement', async (state) => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        const refresh = pendingCourse();
        let generation = 1;
        auth = { ...auth, isCurrent: value => value === generation };
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(refresh.promise)
            .mockResolvedValueOnce(ownedCourseFixture({ title: 'Replacement session' }));
        vi.mocked(updateOwnedCourse).mockResolvedValueOnce(acknowledged());
        const tree = () => <MemoryRouter initialEntries={[`/teach/courses/${courseId}/settings`]}>
            <AuthContext.Provider value={auth}><Where /><AppRouter catalogue={<p>Catalogue stub</p>} /></AuthContext.Provider>
        </MemoryRouter>;
        await act(async () => root.render(tree()));
        await type('Course title', 'Acknowledged A'); await click('Save changes');
        if (state === 'failed') await act(async () => refresh.reject(http(503)));
        generation++; auth = { ...auth, generation, user: null, isAuthenticated: false };
        await act(async () => root.render(tree()));
        expect(document.querySelector('input')?.getAttribute('value')).not.toBe('Acknowledged A');
        // Recreate only the test router so it enters the same Course under the replacement authentication.
        await act(async () => root.unmount()); root = createRoot(host);
        generation++; auth = { ...auth, generation, user: { id: arrays.id, displayName: 'Replacement', role: 'Instructor' }, isAuthenticated: true };
        await act(async () => root.render(tree()));
        if (state === 'pending') await act(async () => refresh.resolve(acknowledged()));
        expectMetadata(ownedCourseFixture({ title: 'Replacement session' }));
        expect(saveStatuses()).not.toContain(refreshingSettings); expect(saveStatuses()).not.toContain(unrefreshedSettings);
    });
});


// Targeted independent-review remediation: payload and production shared-context boundaries.
describe('FE16-IR deadline intent', () => {
    const clocks = [
        ['UTC', '2026-12-01T12:00:00.123456Z'],
        ['UTC', '2026-12-01T12:00:00.123999Z'],
        ['America/New_York', '2026-11-01T05:30:00.123456Z'],
        ['America/New_York', '2026-11-01T06:30:00.123456Z'],
    ];
    it.each(clocks.flatMap(([timezone, original]) => ['original', 'changed', 'sent'].map(intent => ({ timezone, original, intent }))))(
        'keeps $intent unsent intent through confirmation ($timezone, $original)', async ({ timezone, original: deadlineAt, intent }) => {
            const previous = process.env.TZ;
            try {
                process.env.TZ = timezone;
                const original = assignment({ deadlineAt });
                const sentInput = '2027-01-02T12:30';
                const sentIso = localInputToRfc3339(sentInput)!;
                const confirmed = assignment({ title: 'Earlier write', deadlineAt: sentIso });
                vi.mocked(readOwnedAssignment).mockResolvedValueOnce(original).mockRejectedValueOnce(http(503)).mockResolvedValueOnce(confirmed);
                vi.mocked(replaceAssignment).mockRejectedValueOnce(http(503)).mockImplementationOnce(async (_c, _a, write) => assignment(write));
                await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
                await type('Assignment title', 'Earlier write'); await type('Deadline', sentInput); await click('Save changes');
                expect(vi.mocked(replaceAssignment).mock.calls[0][2].deadlineAt).toBe(sentIso);
                const newerInput = intent === 'original' ? toLocalDateTimeInput(deadlineAt) : intent === 'changed' ? '2028-06-01T08:09' : sentInput;
                if (intent !== 'sent') await type('Deadline', newerInput);
                await type('Instructions', 'Newer unsent instructions');
                await click('Try again');
                expect(field('Deadline').value).toBe(newerInput);
                expect(text()).toContain('Earlier changes were saved. Your current edits are not saved.');
                expect((find('Save changes') as HTMLButtonElement).disabled).toBe(false);
                await click('Save changes');
                const payload = vi.mocked(replaceAssignment).mock.calls[1][2];
                expect(payload.instructions).toBe('Newer unsent instructions');
                expect(payload.deadlineAt).toBe(intent === 'original' ? deadlineAt : localInputToRfc3339(newerInput));
                expect(replaceAssignment).toHaveBeenCalledTimes(2);
                expect(readOwnedAssignment).toHaveBeenCalledTimes(3);
            } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
        });

    it.each(['different-microsecond', 'unknown'])('keeps intent when recovery is %s', async result => {
        const original = assignment();
        vi.mocked(readOwnedAssignment).mockResolvedValueOnce(original).mockRejectedValueOnce(http(503));
        if (result === 'unknown') vi.mocked(readOwnedAssignment).mockRejectedValueOnce(new ApiError('network', 'Unavailable'));
        else vi.mocked(readOwnedAssignment).mockResolvedValueOnce(assignment({ title: 'Earlier write', deadlineAt: '2026-12-01T12:00:00.123999Z' }));
        vi.mocked(replaceAssignment).mockRejectedValueOnce(http(503)).mockImplementationOnce(async (_c, _a, write) => assignment(write));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await type('Assignment title', 'Earlier write'); await click('Save changes');
        await type('Instructions', 'Newer unsent instructions'); await click('Try again');
        expect(text()).toContain("We couldn't confirm whether your changes were saved.");
        expect(text()).not.toContain('Earlier changes were saved.');
        await click('Save changes');
        expect(vi.mocked(replaceAssignment).mock.calls[1][2].deadlineAt).toBe(original.deadlineAt);
        expect(replaceAssignment).toHaveBeenCalledTimes(2);
    });
});

describe('FE16-IR Course refusal in production composition', () => {
    async function createWithLesson() {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        await mountApp(`/teach/courses/${courseId}/assignments/new`);
        // These independent inputs can share one render; preserve their real DOM input events.
        await act(async () => {
            for (const [label, value] of [['Assignment title', 'Private creation'], ['Instructions', '# Private draft'], ['Deadline', '2027-01-02T12:30']]) {
                setFieldValue(label, value);
            }
        });
        await choose('Related lesson', 'While Loops');
        await click('Create assignment');
    }
    it.each([403, 404])('retains a protected read-only draft after the Course GET returns %s', async status => {
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockRejectedValueOnce(http(status));
        vi.mocked(createAssignment).mockRejectedValue(http(404));
        await createWithLesson(); await settle(3);
        expect(getOwnedCourse).toHaveBeenCalledTimes(2);
        expect(field('Instructions').value).toBe('# Private draft'); expect(field('Instructions').disabled).toBe(true);
        expect(text()).toContain(status === 403 ? "You don't have access to this course." : "This course isn't available.");
        expect(buttons().some(node => node.textContent === 'Create assignment')).toBe(false);
        expect(text()).not.toContain('The selected lesson is no longer available');
        const unload = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(unload); expect(unload.defaultPrevented).toBe(true);
        await click('Back to catalogue'); await click('Stay', confirmDialog('Leave without saving?'));
        expect(field('Instructions').value).toBe('# Private draft');
        await click('Back to catalogue'); await click('Leave', confirmDialog('Leave without saving?'));
        expect(location).toBe('/courses'); expect(createAssignment).toHaveBeenCalledTimes(1);
    });
    it.each(['missing', 'present', 'network', 'protocol', '503'])('classifies a %s Course reread without inventing refusal', async outcome => {
        const reread = pendingCourse();
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(reread.promise);
        vi.mocked(createAssignment).mockRejectedValue(http(404));
        await createWithLesson();
        expect(getOwnedCourse).toHaveBeenCalledTimes(2); expect(createAssignment).toHaveBeenCalledTimes(1);
        expect((find('Create assignment') as HTMLButtonElement).disabled).toBe(true);
        // Settle the actual recovery read, rather than guessing how many timer turns it needs.
        await act(async () => {
            if (outcome === 'missing') reread.resolve(ownedCourseFixture({ chapters: [] }));
            else if (outcome === 'present') reread.resolve(ownedCourseFixture());
            else reread.reject(outcome === '503' ? http(503) : new ApiError(outcome as 'network' | 'protocol', 'Unavailable'));
        });
        expect(field('Instructions').disabled).toBe(false); expect(field('Instructions').value).toBe('# Private draft');
        expect(text()).not.toContain("This course isn't available."); expect(text()).not.toContain("You don't have access");
        if (outcome === 'missing') {
            expect(text()).toContain('The selected lesson is no longer available');
            await choose('Related lesson', 'No related lesson');
        } else if (outcome !== 'present') expect(text()).toContain('We could not refresh the course.');
        else expect(text()).not.toContain('The selected lesson is no longer available');
        await click('Create assignment');
        expect(createAssignment).toHaveBeenCalledTimes(2); // transient failure is not a permanent lock
        expect(vi.mocked(createAssignment).mock.calls[1][1].lessonId).toBe(outcome === 'missing' ? null : lessonHiddenId);
    });
    it('guards the mutation handler during the shared Course refresh and never replays on settlement', async () => {
        let settleRead!: (body: OwnedCourse) => void;
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(new Promise(resolve => { settleRead = resolve; }));
        vi.mocked(createAssignment).mockRejectedValue(http(404));
        await createWithLesson();
        expect(sharedProbe.course.loading).toBe(true);
        const button = find('Create assignment') as HTMLButtonElement;
        expect(button.disabled).toBe(true);
        await click('Create assignment'); await click('Create assignment');
        expect(createAssignment).toHaveBeenCalledTimes(1);
        await act(async () => settleRead(ownedCourseFixture()));
        expect((find('Create assignment') as HTMLButtonElement).disabled).toBe(false);
        expect(createAssignment).toHaveBeenCalledTimes(1); expect(getOwnedCourse).toHaveBeenCalledTimes(2);
    });
    it.each(['course', 'session', 'sign-out'])('suppresses an obsolete refusal after %s replacement', async boundary => {
        let rejectRead!: (error: unknown) => void;
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockReturnValueOnce(new Promise((_resolve, reject) => { rejectRead = reject; }))
            .mockResolvedValue(ownedCourseFixture());
        vi.mocked(createAssignment).mockRejectedValue(http(404));
        await createWithLesson();
        const options = vi.mocked(getOwnedCourse).mock.calls[1][1]!;
        if (boundary === 'course') { await act(async () => root.unmount()); root = createRoot(host); }
        if (boundary !== 'course') auth = { ...auth, generation: 2, isAuthenticated: boundary !== 'sign-out', user: boundary === 'sign-out' ? null : auth.user, isCurrent: generation => generation === 2 };
        const nextCourse = boundary === 'course' ? loops.id : courseId;
        vi.mocked(getOwnedCourse).mockResolvedValue(ownedCourseFixture({ id: nextCourse }));
        await mountApp(`/teach/courses/${nextCourse}/assignments/new`);
        await act(async () => rejectRead(http(403)));
        expect(options.isCurrent?.()).toBe(false); expect(options.signal?.aborted).toBe(true);
        expect(text()).not.toContain('# Private draft'); expect(text()).not.toContain("You don't have access");
        if (boundary !== 'sign-out') { expect(field('Assignment title').value).toBe(''); expect(field('Instructions').disabled).toBe(false); }
        expect(createAssignment).toHaveBeenCalledTimes(1);
    });
});

describe('FE16-IR native boundary representation', () => {
    const boundaries = [
        ['UTC', '0000-01-01T00:00:00Z', true],
        ['UTC', '0000-06-01T12:00:00.123456Z', true],
        ['America/New_York', '0000-01-01T00:00:00.123456Z', true],
        ['America/New_York', '0001-01-01T00:00:00.123456Z', true],
        ['Pacific/Kiritimati', '9999-12-31T23:59:59.999999Z', true],
        ['UTC', '0001-01-01T00:00:00.123456Z', false],
        ['UTC', '0050-06-01T12:00:01.123456Z', false],
        ['America/New_York', '9999-12-31T23:59:59.999999Z', false],
    ] as const;
    it.each(boundaries)('keeps %s / %s exact through unrelated Save and Hide (fallback %s)', async (timezone, deadlineAt, fallback) => {
        const previous = process.env.TZ;
        try {
            process.env.TZ = timezone;
            vi.mocked(readOwnedAssignment).mockResolvedValue(assignment({ deadlineAt, publicationStatus: 'published' }));
            vi.mocked(replaceAssignment).mockImplementation(async (_c, _a, write) => assignment({ ...write, publicationStatus: 'published' }));
            vi.mocked(setAssignmentPublication).mockResolvedValue(assignment({ deadlineAt: '2028-01-01T00:00:00Z' }));
            await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
            if (fallback) { expect(text()).toContain(deadlineAt); expect(host.querySelector('[aria-label="Existing deadline (UTC)"] time')?.getAttribute('datetime')).toBe(deadlineAt); expect(host.querySelector('input[type="datetime-local"]')).toBeNull(); }
            else expect(field('Deadline').value.replace(/\.000$/, '')).toBe(toLocalDateTimeInput(deadlineAt));
            await type('Assignment title', 'Boundary title'); await type('Instructions', '# Boundary instructions');
            await click('Hide assignment'); await click('Hide assignment', confirmDialog('Hide assignment?'));
            await click('Save changes');
            expect(vi.mocked(replaceAssignment).mock.calls[0][2]).toMatchObject({ deadlineAt, title: 'Boundary title', instructions: '# Boundary instructions' });
        } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
    });
    it('requires a valid deliberate replacement, reveals errors, then uses the native instant', async () => {
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment({ deadlineAt: '0000-01-01T00:00:00.123456Z' }));
        vi.mocked(replaceAssignment).mockImplementation(async (_c, _a, write) => assignment(write));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        await click('Replace deadline'); expect(field('Deadline').value).toBe('');
        await click('Save changes'); expect(replaceAssignment).not.toHaveBeenCalled();
        expect(field('Deadline').getAttribute('aria-invalid')).toBe('true'); expect(document.activeElement).toBe(field('Deadline'));
        expect(text()).toContain('Choose a valid deadline date and time.');
        await type('Deadline', '2026-02-30T12:00'); await click('Save changes'); expect(replaceAssignment).not.toHaveBeenCalled();
        await type('Deadline', '2028-06-01T08:09'); await click('Save changes');
        expect(vi.mocked(replaceAssignment).mock.calls[0][2].deadlineAt).toBe(localInputToRfc3339('2028-06-01T08:09'));
        expect(host.querySelector('[aria-label="Existing deadline (UTC)"]')).toBeNull();
    });
});

it.each(['published', 'hidden'] as const)('FE16-IR keeps a boundary deadline during dirty %s recovery and a subsequent explicit Save', async target => {
    const deadlineAt = '0000-01-01T00:00:00.123456Z';
    const initial = target === 'hidden' ? 'published' : 'hidden';
    vi.mocked(readOwnedAssignment).mockResolvedValueOnce(assignment({ deadlineAt, publicationStatus: initial }))
        .mockRejectedValueOnce(http(503)).mockResolvedValueOnce(assignment({ deadlineAt: '2028-01-01T00:00:00Z', publicationStatus: target }));
    vi.mocked(setAssignmentPublication).mockRejectedValue(http(503));
    vi.mocked(replaceAssignment).mockImplementation(async (_c, _a, write) => assignment(write));
    await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
    const action = target === 'hidden' ? 'Hide assignment' : 'Publish assignment';
    await click(action); await click(action, confirmDialog(action + '?'));
    await type('Assignment title', 'Newer boundary draft'); await click('Try again');
    expect(host.querySelector('[aria-label="Existing deadline (UTC)"] time')?.textContent).toBe(deadlineAt);
    await click('Save changes'); expect(vi.mocked(replaceAssignment).mock.calls[0][2].deadlineAt).toBe(deadlineAt);
    expect(setAssignmentPublication).toHaveBeenCalledTimes(1); expect(readOwnedAssignment).toHaveBeenCalledTimes(3);
    await click('Replace deadline'); expect(document.activeElement).toBe(field('Deadline'));
    await type('Deadline', '2028-06-01T08:09'); await click('Save changes');
    expect(vi.mocked(replaceAssignment).mock.calls[1][2].deadlineAt).toBe(localInputToRfc3339('2028-06-01T08:09'));
});

describe('FE16-R-A01 established refusal persistence', () => {
    async function refusedCreation(status: number) {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockRejectedValueOnce(http(status));
        vi.mocked(createAssignment).mockRejectedValue(http(404));
        await mountApp(`/teach/courses/${courseId}/assignments/new`);
        await type('Assignment title', 'Private creation'); await type('Instructions', '# Retain exact draft');
        await type('Deadline', '2027-01-02T12:30'); await choose('Related lesson', 'While Loops');
        await click('Create assignment'); await settle(3);
        expect(field('Instructions').disabled).toBe(true);
        expect(createAssignment).toHaveBeenCalledTimes(1);
        expect(getOwnedCourse).toHaveBeenCalledTimes(2);
    }
    async function actualCourseRetry() {
        const lessonAlert = [...document.querySelectorAll<HTMLElement>('[role="alert"]')].find(x => x.textContent?.includes("Lessons couldn't be loaded."))!;
        expect(lessonAlert).toBeTruthy();
        await click('Try again', lessonAlert);
    }
    it.each([403,404].flatMap(status => ['network','protocol','503'].map(outcome => ({status,outcome}))))(
      'must retain established $status after actual retry fails with $outcome', async ({status,outcome}) => {
        await refusedCreation(status);
        vi.mocked(getOwnedCourse).mockRejectedValueOnce(outcome === '503' ? http(503) : new ApiError(outcome as 'network'|'protocol', 'Unavailable'));
        await actualCourseRetry(); await settle(3);
        expect(field('Instructions').value).toBe('# Retain exact draft');
        expect(getOwnedCourse).toHaveBeenCalledTimes(3);
        const button = buttons().find(x => x.textContent?.trim() === 'Create assignment');
        if(button) await click('Create assignment');
        expect(createAssignment).toHaveBeenCalledTimes(1);
        expect(field('Instructions').disabled).toBe(true);
    // This six-case journey measured up to 6.8s under two-CPU Node22 qualification.
    }, 15000);
    it.each([403,404])('keeps %s mutation-ineligible while retry is pending, including handler invocation', async status => {
        await refusedCreation(status);
        let resolve!: (body:OwnedCourse)=>void;
        vi.mocked(getOwnedCourse).mockReturnValueOnce(new Promise(done=>{resolve=done;}));
        await actualCourseRetry();
        expect(sharedProbe.course.loading).toBe(true);
        expect(field('Instructions').disabled).toBe(true);
        expect(text()).toContain(status === 403 ? "You don't have access to this course." : "This course isn't available.");
        const button=buttons().find(x=>x.textContent?.trim()==='Create assignment') as HTMLButtonElement|undefined;
        if(button) {
            expect(button.disabled).toBe(true);
            await act(async()=>{ const props=(button as any)[Object.keys(button).find(k=>k.startsWith('__reactProps'))!];props.onClick({preventDefault(){},stopPropagation(){}}); });
        }
        expect(createAssignment).toHaveBeenCalledTimes(1);
        await act(async()=>resolve(ownedCourseFixture()));
        expect(field('Instructions').disabled).toBe(false);
        expect(createAssignment).toHaveBeenCalledTimes(1);
    });
    it.each([403,404])('a fresh current owner success legitimately clears derived %s refusal', async status => {
        await refusedCreation(status);
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture());
        await actualCourseRetry(); await settle(3);
        expect(field('Instructions').disabled).toBe(false);
        expect(text()).not.toContain("You don't have access to this course.");
        expect(text()).not.toContain("This course isn't available.");
        await click('Create assignment');expect(createAssignment).toHaveBeenCalledTimes(2);
    });
    it.each([403,404])('repeated definitive %s preserves refusal', async status => {
        await refusedCreation(status);
        vi.mocked(getOwnedCourse).mockRejectedValueOnce(http(status));
        await actualCourseRetry(); await settle(3);
        expect(field('Instructions').disabled).toBe(true);
        expect(buttons().some(x=>x.textContent?.trim()==='Create assignment')).toBe(false);
        expect(createAssignment).toHaveBeenCalledTimes(1);
    });
    it('a direct write refusal stays locked after successful Course recovery', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(createAssignment).mockRejectedValue(http(403));
        await mountApp(`/teach/courses/${courseId}/assignments/new`);
        await type('Assignment title','Direct refusal');await type('Instructions','# Keep');await type('Deadline','2027-01-02T12:30');
        await click('Create assignment');expect(field('Instructions').disabled).toBe(true);
        await refreshSharedCourse();await settle(3);
        expect(field('Instructions').disabled).toBe(true);expect(createAssignment).toHaveBeenCalledTimes(1);
    });
    it.each(['course','session'])('obsolete successful %s read cannot restore current refusal', async boundary => {
        await refusedCreation(403);
        let resolve!: (body:OwnedCourse)=>void;
        vi.mocked(getOwnedCourse).mockReturnValueOnce(new Promise(done=>{resolve=done;}));
        await actualCourseRetry();
        const oldOptions=vi.mocked(getOwnedCourse).mock.calls[2][1]!;
        await act(async()=>root.unmount());root=createRoot(host);
        if(boundary==='session')auth={...auth,generation:2,isCurrent:g=>g===2};
        const nextCourse=boundary==='course'?loops.id:courseId;
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture({id:nextCourse})).mockRejectedValueOnce(http(404));
        await mountApp(`/teach/courses/${nextCourse}/assignments/new`);
        await type('Assignment title','Current draft');await type('Instructions','# Current');await type('Deadline','2027-01-02T12:30');
        await choose('Related lesson','While Loops');await click('Create assignment');await settle(3);
        expect(field('Instructions').disabled).toBe(true);
        await act(async()=>resolve(ownedCourseFixture()));await settle(3);
        expect(oldOptions.isCurrent?.()).toBe(false);expect(oldOptions.signal?.aborted).toBe(true);
        expect(field('Instructions').disabled).toBe(true);expect(field('Instructions').value).toBe('# Current');
        expect(createAssignment).toHaveBeenCalledTimes(2);
    });
});

describe('FE16-R-A01 existing-editor mutation boundaries',()=>{
    it.each(['save','publish','hide'])('retains the definitive Course refusal at %s mutation boundary after transient retry',async action=>{
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment({publicationStatus:action==='hide'?'published':'hidden'}));
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockRejectedValueOnce(http(403)).mockRejectedValueOnce(http(503));
        vi.mocked(replaceAssignment).mockRejectedValue(http(400));vi.mocked(setAssignmentPublication).mockRejectedValue(http(400));
        await mountApp(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        if(action==='save')await type('Assignment title','Private retained edit');
        await refreshSharedCourse();await settle(3);expect(field('Instructions').disabled).toBe(true);
        const lessonAlert=[...document.querySelectorAll<HTMLElement>('[role="alert"]')].find(x=>x.textContent?.includes("Lessons couldn't be loaded."))!;
        await click('Try again',lessonAlert);await settle(3);
        const name=action==='save'?'Save changes':action==='publish'?'Publish assignment':'Hide assignment';
        if(buttons().some(x=>x.textContent?.trim()===name)) {
            await click(name);if(action!=='save')await click(name,confirmDialog(name+'?'));
        }
        expect(replaceAssignment).not.toHaveBeenCalled();expect(setAssignmentPublication).not.toHaveBeenCalled();
    });
});

// These are author regressions reconstructed from the independent cases, not independent acceptance.
describe('FE16-R-A01 lifecycle and causal read barriers', () => {
    it('does not clear refusal with a superseded successful GET for the same Course/session', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockRejectedValueOnce(http(403));
        vi.mocked(createAssignment).mockRejectedValue(http(404));
        await mountApp(`/teach/courses/${courseId}/assignments/new`);
        await type('Assignment title', 'Private draft'); await type('Instructions', '# Keep');
        await type('Deadline', '2027-01-02T12:30'); await choose('Related lesson', 'While Loops');
        await click('Create assignment'); await settle(3);
        let resolve!: (body: OwnedCourse) => void;
        vi.mocked(getOwnedCourse).mockReturnValueOnce(new Promise(done => { resolve = done; })).mockRejectedValueOnce(http(503));
        await refreshSharedCourse();
        const staleOptions = vi.mocked(getOwnedCourse).mock.calls[2][1]!;
        await refreshSharedCourse(); await settle(3);
        await act(async () => resolve(ownedCourseFixture())); await settle(3);
        expect(staleOptions.signal?.aborted).toBe(true); expect(staleOptions.isCurrent?.()).toBe(false);
        expect(sharedProbe.course.assignmentRefusal).toBe(403);
        expect(field('Instructions').disabled).toBe(true); expect(createAssignment).toHaveBeenCalledTimes(1);
        expect(getOwnedCourse).toHaveBeenCalledTimes(4);
    });

    it.each(['publish', 'hide'])('guards an already-open %s confirmation after Course refusal and a transient retry', async action => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment({ publicationStatus: action === 'hide' ? 'published' : 'hidden' }));
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockRejectedValueOnce(http(404)).mockRejectedValueOnce(http(503));
        await mountApp(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        const name = action === 'publish' ? 'Publish assignment' : 'Hide assignment';
        await click(name);
        const button = find(name, confirmDialog(name + '?'));
        const confirmHandler = (button as any)[Object.keys(button).find(key => key.startsWith('__reactProps'))!].onClick;
        await refreshSharedCourse(); await refreshSharedCourse(); await settle(3);
        await act(async () => confirmHandler());
        expect(setAssignmentPublication).not.toHaveBeenCalled();
        expect(field('Instructions').disabled).toBe(true);
        expect(buttons().some(node => node.textContent?.trim() === 'Open grading')).toBe(false);
    });

    it('guards an old handler as soon as a retry is scheduled, and after refusal/transient settlement', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockRejectedValueOnce(http(403))
            .mockRejectedValueOnce(http(503)).mockResolvedValueOnce(ownedCourseFixture());
        await mountApp(`/teach/courses/${courseId}/assignments/new`);
        await type('Assignment title', 'Retained'); await type('Instructions', '# Retain'); await type('Deadline', '2027-01-02T12:30');
        const button = find('Create assignment');
        const oldHandler = (button as any)[Object.keys(button).find(key => key.startsWith('__reactProps'))!].onClick;
        await act(async () => { sharedProbe.course.reload(); oldHandler(); });
        expect(createAssignment).not.toHaveBeenCalled();
        expect(sharedProbe.course.assignmentRefusal).toBe(403);
        await refreshSharedCourse(); await settle(3);
        await act(async () => oldHandler());
        expect(createAssignment).not.toHaveBeenCalled();
        expect(field('Instructions').disabled).toBe(true);
        const unload = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(unload);
        expect(unload.defaultPrevented).toBe(true);
        await refreshSharedCourse(); await settle(3);
        expect(field('Instructions').disabled).toBe(false);
        expect(createAssignment).not.toHaveBeenCalled();
    });

    it('retains refusal across same-Course editor remount, without retaining the departed draft', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getOwnedCourse).mockResolvedValueOnce(ownedCourseFixture()).mockRejectedValueOnce(http(404))
            .mockRejectedValueOnce(http(503)).mockResolvedValueOnce(ownedCourseFixture());
        vi.mocked(createAssignment).mockRejectedValue(http(404));
        await mountApp(`/teach/courses/${courseId}/assignments/new`);
        await type('Assignment title', 'Private departed draft'); await type('Instructions', '# Retain');
        await type('Deadline', '2027-01-02T12:30'); await choose('Related lesson', 'While Loops');
        await click('Create assignment'); await settle(3);
        await refreshSharedCourse(); await settle(3);
        await click('Back to assignments'); await click('Stay', confirmDialog('Leave without saving?'));
        expect(field('Assignment title').value).toBe('Private departed draft');
        await click('Back to assignments'); await click('Leave', confirmDialog('Leave without saving?'));
        // The list shell truthfully shows a failed Course read. A same-document direct navigation
        // still remounts the Assignment editor under the existing Course owner.
        await act(async () => navigateProbe(`/teach/courses/${courseId}/assignments/new`));
        expect(field('Assignment title').value).toBe('');
        expect(field('Instructions').disabled).toBe(true);
        expect(text()).toContain("This course isn't available.");
        expect(createAssignment).toHaveBeenCalledTimes(1);
        expect(getOwnedCourse).toHaveBeenCalledTimes(3);
        await refreshSharedCourse(); await settle(3);
        expect(field('Instructions').disabled).toBe(false);
        expect(createAssignment).toHaveBeenCalledTimes(1);
    });
});

describe('FE16-R-A02 and R-A03 exact boundary consumers', () => {
    it.each([
        ['UTC', '0000-01-01T00:00:00.123456Z', '0000-01-01T00:00:00.123456Z'],
        ['UTC', '0000-01-01T01:00:00.123456+01:00', '0000-01-01T00:00:00.123456Z'],
        ['America/New_York', '0000-01-01T00:00:00.123456Z', '0000-01-01T00:00:00.123456Z'],
        ['America/New_York', '0001-01-01T00:00:00.123456Z', '0001-01-01T00:00:00.123456Z'],
        ['Pacific/Kiritimati', '9999-12-31T23:59:59.999999Z', '9999-12-31T23:59:59.999999Z'],
    ])('uses the authoritative recovery deadline %s / %s, retaining a different exact draft', async (timezone, deadlineAt, expected) => {
        const previous = process.env.TZ;
        try {
            process.env.TZ = timezone;
            const original = assignment();
            vi.mocked(readOwnedAssignment).mockResolvedValueOnce(original).mockResolvedValueOnce(assignment({ deadlineAt }));
            vi.mocked(replaceAssignment).mockRejectedValueOnce(http(503)).mockImplementationOnce(async (_c, _a, write) => assignment(write));
            await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
            await type('Assignment title', 'Unconfirmed replacement'); await click('Save changes');
            const alert = [...document.querySelectorAll<HTMLElement>('[role="alert"]')].find(node => node.textContent?.includes('Current version:'))!;
            expect(alert.textContent).toContain(expected);
            expect(field('Deadline').value).toBe(toLocalDateTimeInput(original.deadlineAt));
            expect(text()).not.toContain('Earlier changes were saved.');
            expect((find('Save changes') as HTMLButtonElement).disabled).toBe(false);
            expect(replaceAssignment).toHaveBeenCalledTimes(1);
            await click('Save changes');
            expect(vi.mocked(replaceAssignment).mock.calls[1][2].deadlineAt).toBe(original.deadlineAt);
        } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
    });

    it('distinguishes year 0001 and preserves ordinary localized absolute/relative captions', () => {
        const previous = process.env.TZ;
        try {
            process.env.TZ = 'UTC';
            expect(formatDeadlineDisplay('0001-01-01T00:00:00.123456Z').absolute).toBe('Jan 1, 1, 12:00 AM UTC');
            expect(formatDeadlineDisplay('0000-01-01T00:00:00.123456Z').absolute).toBe('0000-01-01T00:00:00.123456Z');
            const normal = formatDeadlineDisplay('2026-12-01T12:00:00.123456Z');
            expect(normal.absolute).toBe('Dec 1, 2026, 12:00 PM UTC');
            expect(normal.relative).toMatch(/^(Due |Past due \()/);
        } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
    });

    it.each(['2026-12-01T12:59:59.999999Z', '9999-12-31T23:59:59.999999Z'])(
        'never parses full fractional strings in native input/list/recovery presentation: %s', async deadlineAt => {
        const NativeDate = Date;
        vi.stubGlobal('Date', class extends NativeDate {
            constructor(value: number | string = NativeDate.now()) {
                if (typeof value === 'string' && /\.\d{6}/.test(value)) throw new Error('Host microsecond parsing is forbidden');
                super(value);
            }
        });
        const row = assignment({ deadlineAt });
        vi.mocked(readOwnedAssignment).mockResolvedValue(row);
        vi.mocked(replaceAssignment).mockImplementation(async (_c, _a, write) => assignment(write));
        await mount(`/teach/courses/${courseId}/assignments/${assignmentId}`);
        const local = toLocalDateTimeInput(deadlineAt);
        if (local) expect(local).toContain(':59');
        else expect(document.querySelector('[aria-label="Existing deadline (UTC)"]')?.textContent).toContain(deadlineAt);
        expect(formatDeadlineDisplay(deadlineAt).absolute).toBeTruthy();
        await type('Assignment title', 'Exact retained deadline'); await click('Save changes');
        expect(vi.mocked(replaceAssignment).mock.calls[0][2].deadlineAt).toBe(deadlineAt);
    });

    it('keeps boundary Assignment rows usable in the shared list with grading handoffs', async () => {
        vi.mocked(listOwnedAssignments).mockResolvedValue(assignmentPage([
            assignment({ deadlineAt: '0000-01-01T00:00:00.123456Z' }),
            assignment({ id: quizId, title: 'Upper boundary', deadlineAt: '9999-12-31T23:59:59.999999Z' }),
        ]));
        await mount(`/teach/courses/${courseId}/assessments?view=assignments`);
        expect(text()).toContain('0000-01-01T00:00:00.123456Z');
        expect(text()).toContain('Upper boundary');
        expect(buttons().filter(node => node.textContent?.trim() === 'Grade')).toHaveLength(2);
        const handoff = document.querySelector<HTMLAnchorElement>('a[aria-label="Grade: Loops Lab"]')!;
        const query = new URL(handoff.href).searchParams;
        expect(query.get('courseId')).toBe(courseId); expect(query.get('assignmentId')).toBe(assignmentId);
    });
});


// FE16-R-B01: keep the original reviewer's UI path and outside-act network ordering.
describe('FE16-R-B01 causally eligible refusal recovery', () => {
    const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean };
    afterEach(() => { causalReads = null; actEnvironment.IS_REACT_ACT_ENVIRONMENT = true; });

    async function pendingSettings() {
        causalReads = [];
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        let finish!: (body: OwnedCourse) => void;
        vi.mocked(updateOwnedCourse).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
        await mountApp(`/teach/courses/${courseId}/settings`);
        await type('Course title', 'Acknowledged later'); await click('Save changes');
        expect(updateOwnedCourse).toHaveBeenCalledTimes(1);
        await click('Assessments');
        await click('Leave', confirmDialog('Leave without saving?'));
        await click('Assignments');
        return () => finish(ownedCourseFixture({ title: 'Acknowledged later' }));
    }

    async function lessonRetry() {
        const alert = [...document.querySelectorAll<HTMLElement>('[role="alert"]')]
            .find(node => node.textContent?.includes("Lessons couldn't be loaded."))!;
        await click('Try again', alert);
    }

    async function lateSettingsRecovery(finishSettings: () => void, ordering: 'before' | 'after', status: 403 | 404) {
        let finishA!: (body: OwnedCourse) => void, finishB!: (body: OwnedCourse) => void, failB!: (error: unknown) => void;
        vi.mocked(getOwnedCourse).mockReturnValueOnce(new Promise(resolve => { finishA = resolve; }))
            .mockReturnValueOnce(new Promise((resolve, reject) => { finishB = resolve; failB = reject; }));
        await lessonRetry();
        expect(getOwnedCourse).toHaveBeenCalledTimes(3);
        const aOptions = vi.mocked(getOwnedCourse).mock.calls[2][1]!;
        if (ordering === 'before') {
            let atA: { reads: number; current: boolean | undefined } | undefined;
            // These are network settlements, intentionally outside act. Preserve React's ordinary
            // scheduling gap: Settings schedules B, then A resolves before B's effect starts.
            actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
            try {
                finishSettings();
                queueMicrotask(() => {
                    atA = { reads: vi.mocked(getOwnedCourse).mock.calls.length, current: aOptions.isCurrent?.() };
                    finishA(ownedCourseFixture());
                });
                await vi.waitFor(() => expect(getOwnedCourse).toHaveBeenCalledTimes(4));
            } finally { actEnvironment.IS_REACT_ACT_ENVIRONMENT = true; }
            expect(atA).toEqual({ reads: 3, current: true });
            // The earlier success was actually accepted in the pre-initiation render. A test
            // accidentally letting B start first must fail this oracle, even if refusal survives.
            const acceptedA = causalReads!.filter(read => read.reads === 3 && read.success === 3 && read.floor === 4);
            expect(acceptedA.length).toBeGreaterThan(0);
            expect(acceptedA.every(read => read.refusal === status && read.blocked)).toBe(true);
        } else {
            await act(async () => finishSettings());
            expect(getOwnedCourse).toHaveBeenCalledTimes(4);
            expect(aOptions.isCurrent?.()).toBe(false);
            await act(async () => finishA(ownedCourseFixture()));
            expect(sharedProbe.course.successfulRead).toBe(0);
        }
        expect(getOwnedCourse).toHaveBeenCalledTimes(4);
        expect(aOptions.signal?.aborted).toBe(true);
        expect(sharedProbe.course.loading).toBe(true);
        expect(sharedProbe.course.assignmentRefusal).toBe(status);
        expect(sharedProbe.course.assignmentWritesBlocked?.()).toBe(true);
        expect(field('Instructions').disabled).toBe(true);
        expect(text()).toContain(status === 403 ? "You don't have access to this course." : "This course isn't available.");
        return { finishB, failB };
    }

    it.each([
        { ordering: 'before' as const, status: 403 as const, outcome: '503' },
        { ordering: 'after' as const, status: 403 as const, outcome: '503' },
        { ordering: 'before' as const, status: 404 as const, outcome: 'network' },
        { ordering: 'before' as const, status: 403 as const, outcome: 'protocol' },
        { ordering: 'before' as const, status: 404 as const, outcome: 'success' },
    ])('actual late Settings: A $ordering B initiation; refusal $status; B $outcome', async ({ ordering, status, outcome }) => {
        const finishSettings = await pendingSettings();
        vi.mocked(createAssignment).mockRejectedValue(http(404));
        vi.mocked(getOwnedCourse).mockRejectedValueOnce(http(status));
        await click('New assignment');
        await type('Assignment title', 'Private creation'); await type('Instructions', '# Private');
        await type('Deadline', '2027-01-02T12:30'); await choose('Related lesson', 'While Loops');
        await click('Create assignment'); await settle(3);
        expect(createAssignment).toHaveBeenCalledTimes(1);
        expect(sharedProbe.course.assignmentRefusal).toBe(status);
        const { finishB, failB } = await lateSettingsRecovery(finishSettings, ordering, status);
        // B is still pending: retained A data cannot authorize any mutation or erase refusal.
        expect(createAssignment).toHaveBeenCalledTimes(1);
        if (outcome === 'success') {
            await act(async () => finishB(ownedCourseFixture()));
            expect(sharedProbe.course.successfulRead).toBe(4);
            expect(sharedProbe.course.assignmentRefusal).toBeUndefined();
            expect(sharedProbe.course.assignmentWritesBlocked?.()).toBe(false);
            expect(sharedProbe.writesBlocked()).toBe(false);
            expect(sharedProbe.settingsAcknowledgment).toBeNull();
            expect(field('Instructions').disabled).toBe(false);
            expect(createAssignment).toHaveBeenCalledTimes(1); // no automatic replay
            vi.mocked(createAssignment).mockResolvedValueOnce(assignment());
            vi.mocked(readOwnedAssignment).mockResolvedValueOnce(assignment());
            await click('Create assignment');
            expect(createAssignment).toHaveBeenCalledTimes(2);
        } else {
            await act(async () => failB(outcome === '503' ? http(503) : new ApiError(outcome as 'network' | 'protocol', 'Unavailable')));
            expect(sharedProbe.course.loading).toBe(false);
            expect(sharedProbe.course.successfulRead).toBe(ordering === 'before' ? 3 : 0);
            expect(sharedProbe.course.assignmentRefusal).toBe(status);
            expect(sharedProbe.course.assignmentWritesBlocked?.()).toBe(true);
            expect(field('Instructions').disabled).toBe(true);
            expect(field('Instructions').value).toBe('# Private');
            expect(text()).toContain(status === 403 ? "You don't have access to this course." : "This course isn't available.");
            const create = buttons().find(node => node.textContent?.trim() === 'Create assignment');
            if (create) await click('Create assignment');
            expect(createAssignment).toHaveBeenCalledTimes(1);
            const unload = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(unload);
            expect(unload.defaultPrevented).toBe(true);
            await click('Back to assignments'); await click('Stay', confirmDialog('Leave without saving?'));
            expect(field('Instructions').value).toBe('# Private');
        }
        expect(getOwnedCourse).toHaveBeenCalledTimes(4);
    });

    it.each(['save', 'publish', 'hide'])('keeps %s ineligible after late Settings schedules B and B503, including open confirmations', async action => {
        const finishSettings = await pendingSettings();
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment({ publicationStatus: action === 'hide' ? 'published' : 'hidden' }));
        await act(async () => navigateProbe(`/teach/courses/${courseId}/assignments/${assignmentId}`));
        await flush();
        const name = action === 'save' ? 'Save changes' : action === 'publish' ? 'Publish assignment' : 'Hide assignment';
        if (action === 'save') await type('Assignment title', 'Private retained edit');
        else await click(name);
        const button = find(name, action === 'save' ? document : confirmDialog(name + '?'));
        const handler = (button as any)[Object.keys(button).find(key => key.startsWith('__reactProps'))!].onClick;
        vi.mocked(getOwnedCourse).mockRejectedValueOnce(http(403));
        await refreshSharedCourse();
        const { failB } = await lateSettingsRecovery(finishSettings, 'before', 403);
        await act(async () => failB(http(503)));
        await act(async () => handler());
        expect(replaceAssignment).not.toHaveBeenCalled();
        expect(setAssignmentPublication).not.toHaveBeenCalled();
        expect(sharedProbe.course.assignmentRefusal).toBe(403);
        expect(field('Instructions').disabled).toBe(true);
        expect(buttons().some(node => node.textContent?.trim() === 'Open grading')).toBe(false);
        expect(getOwnedCourse).toHaveBeenCalledTimes(4);
    });

    it('coalesces repeated schedules at the reachable next-read floor and permits explicit recovery', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        await mountApp(`/teach/courses/${courseId}/assignments/new`);
        await type('Assignment title', 'Retained'); await type('Instructions', '# Keep'); await type('Deadline', '2027-01-02T12:30');
        const button = find('Create assignment');
        const handler = (button as any)[Object.keys(button).find(key => key.startsWith('__reactProps'))!].onClick;
        vi.mocked(getOwnedCourse).mockRejectedValueOnce(http(404)).mockRejectedValueOnce(http(503)).mockResolvedValueOnce(ownedCourseFixture());
        await refreshSharedCourse();
        await act(async () => {
            expect(sharedProbe.course.reload()).toBe(3);
            expect(sharedProbe.course.revalidate()).toBe(3);
            expect(sharedProbe.course.reload()).toBe(3);
            expect(sharedProbe.course.assignmentWritesBlocked?.()).toBe(true);
            handler();
        });
        expect(getOwnedCourse).toHaveBeenCalledTimes(3);
        expect(sharedProbe.course.assignmentRefusal).toBe(404);
        expect(createAssignment).not.toHaveBeenCalled();
        await lessonRetry();
        expect(getOwnedCourse).toHaveBeenCalledTimes(4);
        expect(sharedProbe.course.successfulRead).toBe(4);
        expect(sharedProbe.course.assignmentRefusal).toBeUndefined();
        expect(sharedProbe.course.assignmentWritesBlocked?.()).toBe(false);
        expect(createAssignment).not.toHaveBeenCalled();
    });
});


describe('FE18 production route and shell navigation', () => {
    const settingsBody = () => ({ courseId, adaptiveEnabled: false, policy: { weak: { numerator: 1, denominator: 3 }, mastered: { numerator: 2, denominator: 3 }, minimumQuestionsPerSkill: 2 } });
    it('protects the adaptive draft on inner tabs and Course tabs without a mutation', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getCourseAdaptiveSettings).mockResolvedValue({ body: settingsBody(), etag: '"route"' });
        await mountApp(`/teach/courses/${courseId}/skills`); await click('Adaptive mode');
        await type('Minimum questions per skill', '3');
        await click('Lesson mapping'); expect(text()).toContain('Leave without saving?');
        await click('Cancel'); expect(field('Minimum questions per skill').value).toBe('3');
        await click('Content'); expect(text()).toContain('Leave without saving?');
        await click('Stay'); expect(field('Minimum questions per skill').value).toBe('3');
        expect(replaceCourseAdaptiveSettings).not.toHaveBeenCalled();
    }, 20000);
    it('keeps a mapping row pending after two synchronous clicks and sends one mutation', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        let finish!: () => void;
        vi.mocked(mapCourseLessonSkill).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        await mountApp(`/teach/courses/${courseId}/skills`); await click('Lesson mapping');
        const row = [...document.querySelectorAll('li')].find(el => el.textContent?.includes('For Loops'))!;
        await click('Add skill', row);
        const option = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(el => el.textContent === 'Loops')!;
        await act(async () => { option.click(); option.click(); }); await flush();
        expect(mapCourseLessonSkill).toHaveBeenCalledTimes(1); expect(row.textContent).toContain('Saving…');
        await act(async () => finish()); await flush();
        expect(mapCourseLessonSkill).toHaveBeenCalledTimes(1);
    }, 20000);
    it('retains sent settings ownership when a draft is deliberately left and remounted', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getCourseAdaptiveSettings).mockResolvedValue({ body: settingsBody(), etag: '"route"' });
        let finish!: (body: ReturnType<typeof settingsBody>) => void;
        vi.mocked(replaceCourseAdaptiveSettings).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        await mountApp(`/teach/courses/${courseId}/skills`); await click('Adaptive mode'); await type('Minimum questions per skill', '3'); await click('Save settings');
        await click('Content'); await click('Leave'); await click('Skills'); await click('Adaptive mode');
        expect(text()).toContain('Saving settings…');
        expect(find('Save settings').hasAttribute('disabled')).toBe(true); expect(replaceCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
        const readsBeforeSettlement = vi.mocked(getCourseAdaptiveSettings).mock.calls.length;
        await act(async () => finish(settingsBody())); await settle();
        expect(vi.mocked(getCourseAdaptiveSettings).mock.calls.length).toBeGreaterThan(readsBeforeSettlement);
        expect(field('Minimum questions per skill').value).toBe('2');
        expect(replaceCourseAdaptiveSettings).toHaveBeenCalledTimes(1); expect(text()).toContain('Settings saved.');
    }, 20000);
});

// Regression probes first failed against the unmodified independently reviewed revision.
describe('FE18 independent lifecycle probes', () => {
    const settingsBody = () => ({ courseId, adaptiveEnabled: false, policy: { weak: { numerator: 1, denominator: 3 }, mastered: { numerator: 2, denominator: 3 }, minimumQuestionsPerSkill: 2 } });
    it('retains the acknowledged settings outcome after leaving and returning', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getCourseAdaptiveSettings).mockResolvedValueOnce({ body: settingsBody(), etag: '"old"' }).mockRejectedValue(new ApiError('network', 'Read lost'));
        vi.mocked(replaceCourseAdaptiveSettings).mockResolvedValue({ ...settingsBody(), policy: { ...settingsBody().policy, minimumQuestionsPerSkill: 3 } });
        await mountApp(`/teach/courses/${courseId}/skills`); await click('Adaptive mode');
        await type('Minimum questions per skill', '3'); await click('Save settings');
        expect(text()).toContain("Settings saved, but the current values couldn't be loaded.");
        await click('Content'); await click('Skills'); await click('Adaptive mode');
        expect(text()).toContain("Settings saved, but the current values couldn't be loaded.");
        expect(field('Minimum questions per skill').value).toBe('3');
    });
    it('performs mandatory settings GET when a retained PUT settles while the tab is absent', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getCourseAdaptiveSettings).mockResolvedValue({ body: settingsBody(), etag: '"old"' });
        let finish!: (value: ReturnType<typeof settingsBody>) => void;
        vi.mocked(replaceCourseAdaptiveSettings).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        await mountApp(`/teach/courses/${courseId}/skills`); await click('Adaptive mode');
        await type('Minimum questions per skill', '3'); await click('Save settings');
        await click('Content'); await click('Leave');
        await act(async () => { finish(settingsBody()); }); await settle();
        expect(getCourseAdaptiveSettings).toHaveBeenCalledTimes(2);
    });
    it('cannot replace the skill form during an admitted multi-step save', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        let finish!: (value: typeof loops) => void;
        vi.mocked(createCourseSkill).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        await mountApp(`/teach/courses/${courseId}/skills`); await click('Add skill'); await type('Skill name', 'New skill');
        await act(async () => { find('Add skill', document.querySelector('form')!).click(); }); await flush();
        await act(async () => { document.querySelector<HTMLElement>('[aria-label="Course skills"] [role="button"]')!.click(); }); await flush();
        expect(field('Skill name').value).toBe('New skill');
        await act(async () => { finish({ ...loops, id: arrays.id, name: 'New skill' }); }); await settle();
    });
});


describe('FE18 Course-owned reconciliation while Settings is absent', () => {
    const settingsBody = (n = 2) => ({ courseId, adaptiveEnabled: false, policy: { weak: { numerator: 1, denominator: 3 }, mastered: { numerator: 2, denominator: 3 }, minimumQuestionsPerSkill: n } });
    async function sentSettings() {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getCourseAdaptiveSettings).mockResolvedValue({ body: settingsBody(4), etag: '"fresh"' }).mockResolvedValueOnce({ body: settingsBody(), etag: '"original"' });
        let resolve!: (value: ReturnType<typeof settingsBody>) => void, reject!: (error: unknown) => void;
        const promise = new Promise<ReturnType<typeof settingsBody>>((done, fail) => { resolve = done; reject = fail; });
        vi.mocked(replaceCourseAdaptiveSettings).mockReturnValueOnce(promise);
        await mountApp(`/teach/courses/${courseId}/skills`);
        expect(getCourseAdaptiveSettings).not.toHaveBeenCalled();
        await click('Adaptive mode'); await type('Minimum questions per skill', '3'); await click('Save settings');
        await click('Content'); await click('Leave');
        return { resolve, reject };
    }
    it.each([400, 409])('retains confirmed %s, submitted draft and original pair across remount', async status => {
        const write = await sentSettings(); await act(async () => { write.reject(http(status, 'Confirmed refusal')); }); await settle();
        await click('Skills'); await click('Adaptive mode');
        expect(field('Minimum questions per skill').value).toBe('3'); expect(text()).toContain('Confirmed refusal');
        expect(getCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
        vi.mocked(replaceCourseAdaptiveSettings).mockResolvedValue(settingsBody(3));
        await click('Save settings'); expect(replaceCourseAdaptiveSettings).toHaveBeenCalledTimes(2);
        expect(vi.mocked(replaceCourseAdaptiveSettings).mock.calls[1][2]).toBe('"original"');
    });
    it.each([412, 428, 500, undefined])('retains %s comparison and requires a deliberate new write after remount', async status => {
        const write = await sentSettings();
        await act(async () => { write.reject(status ? http(status) : new ApiError('network', 'Unknown write')); }); await settle();
        expect(getCourseAdaptiveSettings).toHaveBeenCalledTimes(2);
        await click('Skills'); await click('Adaptive mode');
        expect(text()).toContain('Your draft: 3'); expect(text()).toContain('Current: 4');
        expect(find('Save settings').hasAttribute('disabled')).toBe(true); expect(replaceCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
        await click('Keep my changes'); vi.mocked(replaceCourseAdaptiveSettings).mockResolvedValue(settingsBody(3));
        await click('Save settings'); expect(vi.mocked(replaceCourseAdaptiveSettings).mock.calls[1][2]).toBe('"fresh"');
    });
    it('retains canonical acknowledgment and failed mandatory GET before the view returns', async () => {
        const write = await sentSettings(); vi.mocked(getCourseAdaptiveSettings).mockRejectedValue(new ApiError('network', 'Read lost'));
        await act(async () => { write.resolve(settingsBody(3)); }); await settle();
        expect(getCourseAdaptiveSettings).toHaveBeenCalledTimes(2);
        await click('Skills'); await click('Adaptive mode');
        expect(text()).toContain("Settings saved, but the current values couldn't be loaded.");
        expect(field('Minimum questions per skill').value).toBe('3'); expect(find('Save settings').hasAttribute('disabled')).toBe(true);
        expect(replaceCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
    });
    it('discards only an ordinary unsent draft after deliberate Leave', async () => {
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
        vi.mocked(getCourseAdaptiveSettings).mockResolvedValue({ body: settingsBody(), etag: '"original"' });
        await mountApp(`/teach/courses/${courseId}/skills`); await click('Adaptive mode'); await type('Minimum questions per skill', '3');
        await click('Lesson mapping'); await click('Leave'); await click('Adaptive mode');
        expect(field('Minimum questions per skill').value).toBe('2'); expect(replaceCourseAdaptiveSettings).not.toHaveBeenCalled();
        expect(getCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
    });
});


it('FE18 preserves acknowledgment across another shared write and rejects an aborted refresh settling late', async () => {
    const body = (n: number) => ({ courseId, adaptiveEnabled: false, policy: { weak: { numerator: 1, denominator: 3 }, mastered: { numerator: 2, denominator: 3 }, minimumQuestionsPerSkill: n } });
    let finishOld!: (value: { body: ReturnType<typeof body>; etag: string }) => void;
    let finishNew!: (value: { body: ReturnType<typeof body>; etag: string }) => void;
    const oldRead = new Promise<{ body: ReturnType<typeof body>; etag: string }>(resolve => { finishOld = resolve; });
    const newRead = new Promise<{ body: ReturnType<typeof body>; etag: string }>(resolve => { finishNew = resolve; });
    vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
    vi.mocked(getCourseAdaptiveSettings).mockResolvedValueOnce({ body: body(2), etag: '"original"' }).mockReturnValueOnce(oldRead).mockReturnValueOnce(newRead);
    vi.mocked(replaceCourseAdaptiveSettings).mockResolvedValue(body(3));
    await mountApp(`/teach/courses/${courseId}/skills`); await click('Adaptive mode'); await type('Minimum questions per skill', '3'); await click('Save settings');
    let finishGraph!: () => void;
    let graphWrite!: Promise<void>;
    await act(async () => { graphWrite = sharedProbe.graphMutations.run(() => new Promise<void>(resolve => { finishGraph = resolve; }), new AbortController().signal); });
    const oldOptions = vi.mocked(getCourseAdaptiveSettings).mock.calls[1][1]!;
    expect(oldOptions.signal?.aborted).toBe(true);
    await act(async () => { finishGraph(); await graphWrite; }); await flush();
    expect(getCourseAdaptiveSettings).toHaveBeenCalledTimes(3);
    await act(async () => { finishOld({ body: body(99), etag: '"obsolete"' }); }); await flush();
    expect(field('Minimum questions per skill').value).toBe('3'); expect(find('Save settings').hasAttribute('disabled')).toBe(true);
    await act(async () => { finishNew({ body: body(5), etag: '"latest"' }); }); await flush();
    expect(field('Minimum questions per skill').value).toBe('5'); expect(text()).toContain('Settings saved. Showing the latest settings.');
    expect(text()).not.toContain('Review your changes'); await type('Minimum questions per skill', '6'); await click('Save settings');
    expect(vi.mocked(replaceCourseAdaptiveSettings).mock.calls[1][2]).toBe('"latest"');
});


it('FE18 test harness drains an aborted act and cancels its timer before another root can run', async () => {
    const actual = testActScope, controller = new AbortController();
    const aborted: TestActScope = { signal: controller.signal, closed: false, pending: new Set(), timers: new Set() };
    testActScope = aborted;
    try {
        let continued = false;
        const result = flush().then(() => { continued = true; }, error => error);
        controller.abort();
        expect(await result).toMatchObject({ message: 'The test scope has ended.' });
        expect(continued).toBe(false); expect(aborted.pending.size).toBe(0); expect(aborted.timers.size).toBe(0);
    } finally { testActScope = actual; }
});

it('a failed bounded teardown quarantines the harness before cleanup and root admission', async () => {
    const previous = testActScope;
    testActScope = { signal: new AbortController().signal, closed: false, pending: new Set(), timers: new Set() };
    let settle!: () => void;
    const result = act(() => new Promise<void>(resolve => { settle = resolve; })).catch(error => error);
    const cleanup = vi.fn(async () => {});
    try {
        await expect(finishTestScope(cleanup, 20)).rejects.toThrow('did not settle');
        expect(cleanup).not.toHaveBeenCalled(); expect(admitTestScope).toThrow('previous test scope');
        settle(); expect(await result).toMatchObject({ message: 'The test scope has ended.' });
        await expect(finishTestScope(cleanup)).rejects.toBe(testActScope.teardownError);
        expect(admitTestScope).toThrow('previous test scope');
    } finally { settle(); await result; testActScope = previous; }
});

it('keeps root admission closed when suite-specific cleanup fails', async () => {
    const original = testActScope;
    testActScope = { signal: new AbortController().signal, closed: false, pending: new Set(), timers: new Set() };
    const failure = new Error('Controlled unmount failure');
    try {
        await expect(finishTestScope(async () => { throw failure; })).rejects.toBe(failure);
        expect(testActScope.finished).not.toBe(true);
        expect(admitTestScope).toThrow('previous test scope');
        await expect(finishTestScope(async () => {})).rejects.toBe(failure);
    } finally { testActScope = original; }
});

it('the authoring harness owns direct act work as well as timed flushes', async () => {
    const actual = testActScope, controller = new AbortController();
    const ending: TestActScope = { signal: controller.signal, closed: false, pending: new Set(), timers: new Set() };
    testActScope = ending;
    let release!: () => void;
    const wait = new Promise<void>(resolve => { release = resolve; });
    const result = act(async () => { await wait; }).catch(error => error);
    try {
        expect(ending.pending.size).toBe(1);
        controller.abort(); release();
        expect(await result).toMatchObject({ message: 'The test scope has ended.' });
        expect(ending.pending.size).toBe(0);
    } finally { release(); await result; testActScope = actual; }
});


describe('FE18 mapping reconciliation ownership', () => {
    it.each(['confirmed', 'unknown'] as const)('keeps the row status through a deferred graph GET after a %s mutation', async outcome => {
        let finish!: (value: OwnedSkillGraph) => void;
        const refresh = new Promise<OwnedSkillGraph>(resolve => { finish = resolve; });
        vi.mocked(getOwnedSkillGraph).mockResolvedValueOnce(graphOf()).mockReturnValueOnce(refresh);
        if (outcome === 'confirmed') vi.mocked(mapCourseLessonSkill).mockResolvedValue(undefined);
        else vi.mocked(mapCourseLessonSkill).mockRejectedValue(new ApiError('network', 'Unknown mapping'));
        await mountApp(`/teach/courses/${courseId}/skills`); await click('Lesson mapping');
        const row = [...document.querySelectorAll<HTMLElement>('li')].find(el => el.textContent?.includes('For Loops') && el.querySelector('[data-mapping-add]'))!;
        await click('Add skill', row);
        const option = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(el => el.textContent === 'Loops')!;
        await scopedAct(async () => { option.click(); }); await flush();
        expect(row.querySelector('[role="status"]')?.textContent).toBe('Refreshing mappings…');
        expect(row.querySelector('[data-mapping-add]')?.hasAttribute('disabled')).toBe(true);
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(2); expect(mapCourseLessonSkill).toHaveBeenCalledTimes(1);
        await scopedAct(async () => { finish(graphOf({ mappings: [{ lessonId: lessonOneId, skillId: loops.id }] })); }); await flush();
        expect(row.querySelector('[role="status"]')).toBeNull();
        expect(document.activeElement).toBe(row.querySelector('[data-mapping-add]'));
        expect(mapCourseLessonSkill).toHaveBeenCalledTimes(1); expect(getOwnedSkillGraph).toHaveBeenCalledTimes(2);
        if (outcome === 'unknown') expect(row.textContent).toContain("We couldn't confirm whether this mapping change was saved.");
    });
    it('settles a failed graph refresh visibly, focuses the row title and retries only the read', async () => {
        let reject!: (error: unknown) => void;
        const refresh = new Promise<OwnedSkillGraph>((_, fail) => { reject = fail; });
        vi.mocked(getOwnedSkillGraph).mockResolvedValueOnce(graphOf()).mockReturnValueOnce(refresh).mockResolvedValue(graphOf({ mappings: [{ lessonId: lessonOneId, skillId: loops.id }] }));
        vi.mocked(mapCourseLessonSkill).mockResolvedValue(undefined);
        await mountApp(`/teach/courses/${courseId}/skills`); await click('Lesson mapping');
        const row = [...document.querySelectorAll<HTMLElement>('li')].find(el => el.textContent?.includes('For Loops') && el.querySelector('[data-mapping-add]'))!;
        await click('Add skill', row);
        const option = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(el => el.textContent === 'Loops')!;
        await scopedAct(async () => { option.click(); }); await flush();
        await scopedAct(async () => { reject(new ApiError('network', 'Graph read lost')); }); await flush();
        expect(row.querySelector('[role="status"]')).toBeNull(); expect(text()).toContain("Skills couldn't be loaded.");
        expect(document.activeElement).toBe(row.querySelector('[data-mapping-title]'));
        await click('Try again'); expect(getOwnedSkillGraph).toHaveBeenCalledTimes(3);
        expect(mapCourseLessonSkill).toHaveBeenCalledTimes(1); expect(row.textContent).toContain('Loops');
    });
});

it('FE18 retained graph sequence reports acknowledged steps and a later refusal after navigation', async () => {
    const made = { id: arrays.id, name: 'New arrays', description: null };
    vi.mocked(getOwnedSkillGraph).mockResolvedValueOnce(graphOf()).mockResolvedValue(graphOf({ skills: [loops, variables, made] }));
    vi.mocked(createCourseSkill).mockResolvedValue(made);
    let reject!: (error: unknown) => void;
    vi.mocked(addCoursePrerequisite).mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    await mountApp(`/teach/courses/${courseId}/skills`); await click('Add skill'); await type('Skill name', made.name);
    await type('Prerequisites', 'Variables');
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(el => el.textContent === 'Variables')!;
    await act(async () => { option.click(); }); await flush();
    await act(async () => { find('Add skill', document.querySelector('form')!).click(); }); await flush();
    await click('Content');
    expect(document.querySelector('[aria-label="Lessons in Control Flow"]')).toBeTruthy();
    expect(text()).toContain('A sent change is still pending.');
    await act(async () => { reject(http(409)); }); await settle();
    expect(sharedProbe.skillSaveResult?.message).toContain('Saved: the skill New arrays.');
    expect(text()).not.toContain('Saved: the skill New arrays.');
    vi.mocked(listLessonDiscussion).mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    await click('Q&A');
    expect(location).toBe(`/teach/courses/${courseId}/qa`);
    expect([...document.querySelectorAll('[role="region"]')].map(node => node.getAttribute('aria-label'))).toContain('Q&A section');
    expect(text()).toContain('No questions on this lesson yet.');
    expect(listLessonDiscussion).toHaveBeenCalledTimes(1);
    expect(text()).not.toContain('Saved: the skill New arrays.');
    await click('Skills');
    const retained = [...document.querySelectorAll('[role="alert"]')].filter(node => node.textContent?.includes('Saved: the skill New arrays.'));
    expect(retained).toHaveLength(1);
    expect(retained[0].textContent).toContain('because it would create a cycle');
    expect(text()).not.toContain('Nothing was saved.');
    expect(createCourseSkill).toHaveBeenCalledTimes(1); expect(addCoursePrerequisite).toHaveBeenCalledTimes(1);
    expect(getOwnedCourse).toHaveBeenCalledTimes(1); expect(getOwnedSkillGraph).toHaveBeenCalledTimes(2);
});


const graphNoticeDestinations = ['Content', 'Assessments', 'Q&A', 'Settings', 'Lesson mapping', 'Adaptive mode', 'Lesson editor', 'Quiz editor', 'Assignment editor'] as const;
// The two full editor journeys measured >5s under concurrent verification. Keep every
// assertion and the default budget elsewhere; these destinations get a local 15s budget.
describe.each(graphNoticeDestinations)('FE18-IR-08 retained graph notice isolation on %s', destination => {
    it.each(['acknowledged', 'refused', 'unknown'] as const)('FE18 retains %s graph settlement and never dispatches the next step after departure', async outcome => {
        const made = { id: arrays.id, name: 'Retained arrays', description: null };
        const refreshed = graphOf({ skills: [loops, variables, made], prerequisites: outcome === 'acknowledged'
            ? [...graphOf().prerequisites, { skillId: made.id, prerequisiteSkillId: variables.id }] : graphOf().prerequisites });
        vi.mocked(getOwnedSkillGraph).mockResolvedValueOnce(graphOf()).mockResolvedValue(refreshed);
        vi.mocked(createCourseSkill).mockResolvedValue(made);
        vi.mocked(listLessonDiscussion).mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
        vi.mocked(getCourseAdaptiveSettings).mockResolvedValue({ body: { courseId, adaptiveEnabled: false, policy: null }, etag: '"scope"' });
        vi.mocked(readOwnedQuiz).mockResolvedValue(quiz());
        vi.mocked(readOwnedAssignment).mockResolvedValue(assignment());
        let resolve!: () => void, reject!: (error: unknown) => void;
        vi.mocked(addCoursePrerequisite).mockImplementationOnce(() => new Promise<void>((done, fail) => { resolve = done; reject = fail; }));
        await mountApp(`/teach/courses/${courseId}/skills`); await click('Add skill'); await type('Skill name', made.name);
        for (const name of ['Variables', 'Loops']) {
            await type('Prerequisites', name);
            const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(el => el.textContent === name)!;
            await scopedAct(async () => { option.click(); }); await flush();
        }
        await scopedAct(async () => { find('Add skill', document.querySelector('form')!).click(); }); await flush();
        expect(createCourseSkill).toHaveBeenCalledTimes(1); expect(addCoursePrerequisite).toHaveBeenCalledTimes(1);
        const sentOptions = vi.mocked(addCoursePrerequisite).mock.calls[0][3]!;
        await click('Content');
        if (destination === 'Lesson mapping' || destination === 'Adaptive mode') {
            await click('Skills'); await click(destination);
        } else if (destination.endsWith(' editor')) {
            const path = destination === 'Lesson editor' ? `lessons/${lessonOneId}`
                : destination === 'Quiz editor' ? `quizzes/${quizId}` : `assignments/${assignmentId}`;
            await scopedAct(async () => navigateProbe(`/teach/courses/${courseId}/${path}`)); await flush();
        } else if (destination !== 'Content') await click(destination);
        const assertDestination = () => {
            if (destination === 'Content') expect(document.querySelector('[aria-label="Lessons in Control Flow"]')).toBeTruthy();
            else if (destination === 'Assessments') expect(text()).toContain('Question 1');
            else if (destination === 'Q&A') {
                expect(location).toBe(`/teach/courses/${courseId}/qa`);
                expect([...document.querySelectorAll('[role="region"]')].map(node => node.getAttribute('aria-label'))).toContain('Q&A section');
                expect(text()).toContain('No questions on this lesson yet.');
            } else if (destination === 'Settings') expect(field('Course title').value).toBe('Python Foundations');
            else if (destination === 'Lesson mapping') expect(document.querySelector('[data-mapping-add]')).toBeTruthy();
            else if (destination === 'Adaptive mode') expect(find('Save settings')).toBeTruthy();
            else if (destination === 'Lesson editor') expect(field('Lesson title').value).toBe('For Loops');
            else if (destination === 'Quiz editor') expect(field('Quiz title').value).toBe('Loops check');
            else expect(field('Assignment title').value).toBe('Loops Lab');
        };
        assertDestination();
        expect(sharedProbe.courseId).toBe(courseId); expect(sharedProbe.mutationPending).toBe(true);
        expect(sentOptions.signal?.aborted).toBe(false); expect(sentOptions.isCurrent?.()).toBe(true);
        const hasSharedSafety = destination !== 'Quiz editor';
        if (hasSharedSafety) expect(text()).toContain('A sent change is still pending.');
        await scopedAct(async () => { if (outcome === 'acknowledged') resolve(); else reject(outcome === 'refused' ? http(409) : new ApiError('network', 'Unknown edge')); }); await settle(3);
        assertDestination();
        const result = sharedProbe.skillSaveResult!;
        expect(result.message).toContain('Saved: the skill Retained arrays'); expect(result.message).toMatch(/1 (?:other )?change was not attempted/);
        expect(result.severity).toBe(outcome === 'acknowledged' ? 'info' : 'error');
        expect(text()).not.toContain('Saved: the skill Retained arrays');
        expect(text()).not.toContain('because it would create a cycle');
        expect(text()).not.toContain("We couldn't confirm whether this change was saved");
        expect(sharedProbe.mutationPending).toBe(false);
        expect(text()).not.toContain('A sent change is still pending.');
        // The Questions fixture references Arrays, absent in the initial graph: its one missing-skill read is legitimate.
        const graphReads = destination === 'Assessments' ? 3 : 2;
        expect(addCoursePrerequisite).toHaveBeenCalledTimes(1); expect(getOwnedSkillGraph).toHaveBeenCalledTimes(graphReads);
        expect(getOwnedCourse).toHaveBeenCalledTimes(1);
        expect(sharedProbe.skillGraph.graph).toEqual(refreshed);
        expect(sharedProbe.skillGraph.graph?.skills.filter(skill => skill.id === made.id)).toHaveLength(1);
        expect(sharedProbe.mutationUncertain).toBe(outcome === 'unknown');
        if (outcome === 'unknown' && hasSharedSafety) {
            expect(text()).toContain('A change had an unknown outcome.');
            expect(find('Inspect current state')).toBeTruthy();
        }
        else expect(text()).not.toContain('A change had an unknown outcome.');
        if (destination === 'Lesson mapping' || destination === 'Adaptive mode') await click('Skill graph');
        else { await scopedAct(async () => navigateProbe(`/teach/courses/${courseId}/skills`)); await flush(); }
        expect(document.querySelector('[aria-label="Course skills"]')).toBeTruthy();
        const retained = [...document.querySelectorAll('[role="status"], [role="alert"]')].filter(node => node.textContent?.includes('Saved: the skill Retained arrays'));
        expect(retained).toHaveLength(1); expect(retained[0].textContent).toBe(result.message);
        expect(retained[0].getAttribute('role')).toBe(outcome === 'acknowledged' ? 'status' : 'alert');
        if (outcome === 'acknowledged') expect(result.message).toContain('Variables as a prerequisite');
        else if (outcome === 'refused') expect(result.message).toContain('because it would create a cycle');
        else expect(result.message).toContain("We couldn't confirm whether this change was saved: Variables as a prerequisite.");
        expect(text()).not.toContain('Nothing was saved.');
        expect(createCourseSkill).toHaveBeenCalledTimes(1); expect(addCoursePrerequisite).toHaveBeenCalledTimes(1);
        expect(updateCourseSkill).not.toHaveBeenCalled(); expect(removeCoursePrerequisite).not.toHaveBeenCalled();
        expect(getOwnedSkillGraph).toHaveBeenCalledTimes(graphReads); expect(getOwnedCourse).toHaveBeenCalledTimes(1);
        await click('Close', retained[0]); expect(sharedProbe.skillSaveResult).toBeNull();
        await click('Content'); await click('Skills');
        expect(text()).not.toContain('Saved: the skill Retained arrays');
        expect(createCourseSkill).toHaveBeenCalledTimes(1); expect(addCoursePrerequisite).toHaveBeenCalledTimes(1);
    }, destination === 'Lesson editor' || destination === 'Assignment editor' ? 15000 : 5000);
});


it.each(['course', 'session'] as const)('FE18-IR-08 isolates late graph settlement after %s replacement', async boundary => {
    let finish!: (value: typeof arrays) => void;
    vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
    vi.mocked(createCourseSkill).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    await mountApp(`/teach/courses/${courseId}/skills`); await click('Add skill'); await type('Skill name', 'Obsolete skill');
    await scopedAct(async () => { find('Add skill', document.querySelector('form')!).click(); }); await flush();
    const sent = vi.mocked(createCourseSkill).mock.calls[0][2]!;
    const obsoleteRecord = sharedProbe.recordSkillSaveResult!;
    if (boundary === 'course') {
        vi.mocked(getOwnedCourse).mockResolvedValue(ownedCourseFixture({ id: arrays.id }));
        vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf({ courseId: arrays.id }));
        await scopedAct(async () => navigateProbe(`/teach/courses/${arrays.id}/skills`)); await flush();
        expect(sharedProbe.courseId).toBe(arrays.id);
    } else {
        auth = { ...auth, generation: 2, isCurrent: value => value === 2 };
        await mountApp(`/teach/courses/${courseId}/skills`);
    }
    expect(document.querySelector('[aria-label="Course skills"]')).toBeTruthy();
    expect(sent.signal?.aborted).toBe(true); expect(sent.isCurrent?.()).toBe(false);
    await scopedAct(async () => {
        obsoleteRecord({ severity: 'error', message: 'Obsolete graph result' });
        finish({ ...arrays, name: 'Obsolete skill' });
    }); await settle(3);
    expect(sharedProbe.skillSaveResult).toBeNull(); expect(sharedProbe.mutationPending).toBe(false);
    expect(text()).not.toContain('Obsolete graph result'); expect(text()).not.toContain('Obsolete skill');
    expect(createCourseSkill).toHaveBeenCalledTimes(1); expect(addCoursePrerequisite).not.toHaveBeenCalled();
    expect(getOwnedSkillGraph).toHaveBeenCalledTimes(2); expect(getOwnedCourse).toHaveBeenCalledTimes(2);
});

it('FE18 scopes a retained graph refusal to Graph while Settings has its own refusal', async () => {
    const body = { courseId, adaptiveEnabled: false, policy: { weak: { numerator: 1, denominator: 3 }, mastered: { numerator: 2, denominator: 3 }, minimumQuestionsPerSkill: 2 } };
    vi.mocked(getOwnedSkillGraph).mockResolvedValue(graphOf());
    vi.mocked(addCoursePrerequisite).mockRejectedValue(http(409));
    vi.mocked(getCourseAdaptiveSettings).mockResolvedValue({ body, etag: '"current"' });
    vi.mocked(replaceCourseAdaptiveSettings).mockRejectedValue(http(409, 'Settings-specific refusal'));
    await mountApp(`/teach/courses/${courseId}/skills`);
    await click('Variables', document.querySelector('[aria-label="Course skills"]')!);
    await type('Prerequisites', 'Loops');
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(el => el.textContent === 'Loops')!;
    await scopedAct(async () => { option.click(); }); await flush(); await click('Save skill');
    expect(text()).toContain('because it would create a cycle');
    await click('Adaptive mode'); expect(text()).not.toContain('because it would create a cycle');
    await type('Minimum questions per skill', '3'); await click('Save settings');
    const alerts = [...document.querySelectorAll('[role="alert"]')];
    expect(alerts).toHaveLength(1); expect(alerts[0].textContent).toBe('Settings-specific refusal');
    await click('Skill graph'); await click('Leave'); expect(text()).toContain('because it would create a cycle');
});


describe('Question sheet draft navigation', () => {
    const questionSheet = () => document.querySelector<HTMLElement>('[role="dialog"][aria-labelledby="question-sheet-title"]')!;
    function QuestionNavigation() {
        const shell = useShellNavigationRegistry(), navigate = useNavigate();
        const [open, setOpen] = useState(true);
        return <ShellNavigationContext.Provider value={shell}>
            <button onClick={() => shell.attempt(() => navigate('/courses'))}>Go to catalogue</button>
            {open && <QuestionEditorSheet courseId={courseId} question={null} skills={skills} ensureSkills={() => undefined}
                skillsHref={`/teach/courses/${courseId}/skills`} onClose={() => setOpen(false)} onDone={() => setOpen(false)} />}
        </ShellNavigationContext.Provider>;
    }
    async function mountQuestion() {
        await act(async () => root.render(<MemoryRouter initialEntries={[`/teach/courses/${courseId}/assessments`]}>
            <AuthContext.Provider value={auth}><Where /><Routes>
                <Route path="/teach/courses/:courseId/assessments" element={<QuestionNavigation />} />
                <Route path="/teach/courses/:courseId/skills" element={<p>Skills destination</p>} />
                <Route path="/courses" element={<p>Catalogue destination</p>} />
            </Routes></AuthContext.Provider></MemoryRouter>));
    }
    it('protects dirty questions on reload and removes its unload guard after closing', async () => {
        await mountQuestion();
        const initial = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(initial);
        expect(initial.defaultPrevented).toBe(false);
        await type('Question', 'A carefully authored draft', questionSheet());
        const dirty = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(dirty);
        expect(dirty.defaultPrevented).toBe(true);
        await click('Cancel', questionSheet()); await click('Discard', confirmDialog('Discard your changes?'));
        const closed = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(closed);
        expect(closed.defaultPrevented).toBe(false);
    });
    it('asks before Go to Skills discards a draft, preserves it on cancel and navigates only on confirmation', async () => {
        skills = { status: 'ready', skills: [], reload: vi.fn() };
        await mountQuestion();
        await type('Question', 'Preserved until an explicit choice', questionSheet());
        expect(find('Go to Skills', questionSheet()).getAttribute('href')).toBe(`/teach/courses/${courseId}/skills`);
        const modified = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
        await act(async () => { find('Go to Skills', questionSheet()).dispatchEvent(modified); });
        expect(modified.defaultPrevented).toBe(false);
        expect(location).toBe(`/teach/courses/${courseId}/assessments`);
        await click('Go to Skills', questionSheet());
        expect(location).toBe(`/teach/courses/${courseId}/assessments`);
        await click('Keep editing', confirmDialog('Discard your changes?'));
        expect(field('Question', questionSheet()).value).toBe('Preserved until an explicit choice');
        await click('Go to Skills', questionSheet()); await click('Discard', confirmDialog('Discard your changes?'));
        expect(location).toBe(`/teach/courses/${courseId}/skills`);
        expect(createQuestion).not.toHaveBeenCalled();
    });
    it('registers the dirty question with the surrounding shell navigation guard', async () => {
        await mountQuestion();
        await type('Question', 'Shell navigation must ask', questionSheet());
        // The modal blocks pointer interaction; this invokes the owning shell handler directly.
        await click('Go to catalogue');
        expect(location).toBe(`/teach/courses/${courseId}/assessments`);
        await click('Keep editing', confirmDialog('Discard your changes?'));
        expect(field('Question', questionSheet()).value).toBe('Shell navigation must ask');
        await click('Go to catalogue'); await click('Discard', confirmDialog('Discard your changes?'));
        expect(location).toBe('/courses');
    });
});
