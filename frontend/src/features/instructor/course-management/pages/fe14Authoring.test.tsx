// @vitest-environment jsdom
import { act as reactAct } from 'react';
import { createTestActHarness } from '../../../../shared/utils/testActHarness';
import type { TestActScope } from '../../../../shared/utils/testActHarness';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { LiveLessonQaPage } from './LessonQaPage';
import { CourseEditorContext } from '../hooks/useCourseEditor';
import type { SharedCourseContextState } from '../hooks/useCourseEditor';
import { CourseEditorFrame, CourseEditorShell, useCourseDialogFocus } from './CourseEditorPage';
import { AppRouter } from '../../../../routes';
import { ApiError } from '../../../../shared/types/apiTypes';
import * as api from '../api/instructorCourseApi';
import * as graph from '../../skill-graph-editor/api/skillGraphApi';
import * as discussion from '../../../interaction/api/discussionApi';
import * as notifications from '../../../interaction/api/notificationApi';
import type { OwnedCourse, OwnedMaterial } from '../api/instructorCourseApi';
import { FileDownloadButton, FileUploadField } from '../../../../shared/components/FileUploadField';
vi.mock('../api/instructorCourseApi', async (original) => {
    const actual = await original<typeof api>();
    return Object.fromEntries(Object.entries(actual).map(([key, value]) => [key, typeof value === 'function' ? vi.fn() : value]));
});
vi.mock('../../skill-graph-editor/api/skillGraphApi', async (original) => ({ ...await original<object>(), getOwnedSkillGraph: vi.fn(), mapCourseLessonSkill: vi.fn(), unmapCourseLessonSkill: vi.fn() }));
vi.mock('../../../interaction/api/notificationApi', async (original) => ({ ...await original<object>(), countUnreadNotifications: vi.fn(), listMyNotifications: vi.fn() }));
vi.mock('../../../interaction/api/discussionApi', async original => ({ ...await original<object>(), listLessonDiscussion: vi.fn(), createLessonDiscussionPost: vi.fn(), reportDiscussionPost: vi.fn(), reportLesson: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const c = '00000000-0000-4000-8000-000000000001', l = '00000000-0000-4000-8000-000000000002', ch = '00000000-0000-4000-8000-000000000003', m = '00000000-0000-4000-8000-000000000004', skill = '00000000-0000-4000-8000-000000000005';
const initial = (): OwnedCourse => ({ id: c, title: 'Course', description: 'Description', prerequisiteDescription: null, publicationStatus: 'hidden', chapters: [{ id: ch, title: 'Chapter', position: 1, lessons: [{ id: l, chapterId: ch, title: 'Lesson', contentMarkdown: '# Content', position: 1, publicationStatus: 'hidden', materials: [] }] }] });
let course: OwnedCourse, root: Root, host: HTMLDivElement, auth: AuthContextValue;
let testActScope: TestActScope;
const { act, pause, admitTestScope, drainTestScope, finishTestScope } = createTestActHarness(() => testActScope);
const lesson = () => course.chapters[0].lessons[0];
const flush = () => pause(0);
const controls = (scope: ParentNode = document) => [...scope.querySelectorAll<HTMLElement>('button,a,[role="button"]')];
function button(text: string, scope: ParentNode = document) { const found = controls(scope).find((item) => item.textContent?.trim() === text || item.getAttribute('aria-label') === text); if (!found) throw new Error(`Missing ${text} in ${controls(scope).map(x => x.textContent).join('|')}`); return found as HTMLButtonElement; }
const click = async (text: string, scope: ParentNode = document) => { await act(async () => button(text, scope).click()); await flush(); };
const modal = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1)!;
function field(label: string, scope: ParentNode = document) { const node = [...scope.querySelectorAll('label')].find((x) => [...x.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent).join('').trim() === label); if (!node) throw new Error(`Missing field ${label}`); return document.getElementById(node.htmlFor) as HTMLInputElement; }
async function type(label: string, value: string, scope: ParentNode = document) { const el = field(label, scope); await act(async () => { Object.getOwnPropertyDescriptor(el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); }); }
function HistoryProbe() { const navigate = useNavigate(); return <><button onClick={() => navigate(-1)}>Native back probe</button><button onClick={() => navigate(1)}>Native forward probe</button></>; }
async function mount(path = `/teach/courses/${c}/lessons/${l}`) { await act(async () => root.render(<MemoryRouter initialEntries={[`/teach/courses/${c}`, path]}><HistoryProbe /><AuthContext.Provider value={auth}><AppRouter /></AuthContext.Provider></MemoryRouter>)); await flush(); }
function PathProbe() { return <output data-path-probe>{useLocation().pathname}</output>; }
const text = () => document.body.textContent ?? '';
beforeEach(context => {
    admitTestScope();
    testActScope = { signal: context.signal, closed: false, pending: new Set(), timers: new Set() };
    vi.resetAllMocks(); vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
    host = document.createElement('div'); document.body.append(host); root = createRoot(host); course = initial();
    auth = { user: { id: skill, displayName: 'Instructor', role: 'Instructor' }, generation: 1, isAuthenticated: true, restoring: false, isCurrent: n => n === 1, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/teach', consumeReturn: () => '/teach' };
    vi.mocked(api.getOwnedCourse).mockImplementation(async () => structuredClone(course));
    vi.mocked(graph.getOwnedSkillGraph).mockImplementation(async () => ({ courseId: c, skills: [{ id: skill, name: 'Loops', description: null }], prerequisites: [], mappings: [] }));
    vi.mocked(discussion.listLessonDiscussion).mockResolvedValue({content: [], page: 0, size: 20, totalPages: 0, totalElements: 0});
    vi.mocked(notifications.countUnreadNotifications).mockResolvedValue({ unreadCount: 2 });
    vi.mocked(notifications.listMyNotifications).mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
});
afterEach(() => finishTestScope(async () => {
    await reactAct(async () => root.unmount()); host.remove(); vi.unstubAllGlobals();
}));
it.each(['skills', 'assessments', 'learners', 'qa', 'settings'].flatMap(section =>
    [`${section}/`, section.toUpperCase(), `${section.toUpperCase()}/`, `%${section.charCodeAt(0).toString(16)}${section.slice(1)}`].map(alias => ({ section, alias }))
))('keeps the current Course editor section and Content destination correct for $alias', async ({ section, alias }) => {
    const sections = [
        ['skills', 'Skills'], ['assessments', 'Assessments'], ['learners', 'Learners'], ['qa', 'Q&A'], ['settings', 'Settings'],
    ];
    const base = `/teach/courses/${c}`, path = `${base}/${alias}`;
    await act(async () => root.render(<MemoryRouter initialEntries={[path]}><AuthContext.Provider value={auth}>
        <PathProbe /><Routes><Route path="/teach/courses/:courseId" element={<CourseEditorShell />}>
            <Route element={<CourseEditorFrame />}><Route index element={<p>Content section fixture</p>} />
                {sections.map(([value, label]) => <Route key={value} path={value} element={<p>{label} section fixture</p>} />)}
            </Route>
        </Route></Routes>
    </AuthContext.Provider></MemoryRouter>));
    await flush();
    const nav = host.querySelector('nav[aria-label="Course editor sections"]')!;
    expect([...nav.querySelectorAll('a')].map(link => [link.textContent, link.getAttribute('href')])).toEqual([
        ['Content', base], ...sections.map(([value, label]) => [label, `${base}/${value}`]),
    ]);
    const current = nav.querySelector<HTMLAnchorElement>('a[aria-current="page"]')!;
    expect(current.textContent).toBe(sections.find(([value]) => value === section)![1]);
    await act(async () => current.click()); await flush();
    expect(host.querySelector('[data-path-probe]')?.textContent).toBe(path);
    await click('Content');
    expect(host.querySelector('[data-path-probe]')?.textContent).toBe(base);
    expect(host.textContent).toContain('Content section fixture');
});
it('quarantines unresolved act work before another test can create a root', async () => {
    const actual = testActScope, controller = new AbortController();
    const ending: TestActScope = { signal: controller.signal, closed: false, pending: new Set(), timers: new Set() };
    testActScope = ending;
    let release!: () => void, continued = false;
    const wait = new Promise<void>(resolve => { release = resolve; });
    const result = act(async () => { await wait; continued = true; }).catch(error => error);
    try {
        controller.abort(); ending.closed = true;
        await expect(drainTestScope(ending, 20)).rejects.toThrow('did not settle');
        expect(ending.pending.size).toBe(1); expect(continued).toBe(false);
        // This is the gate used by beforeEach, before creating or assigning the next root.
        expect(admitTestScope).toThrow('previous test scope');
        release(); expect(await result).toMatchObject({ message: 'The test scope has ended.' });
        await drainTestScope(ending); expect(ending.pending.size).toBe(0);
        // Settlement alone does not waive unmount/global cleanup.
        expect(admitTestScope).toThrow('previous test scope');
        ending.finished = true; expect(admitTestScope).not.toThrow();
    } finally { release(); await result; testActScope = actual; }
});

let focusActions: ReturnType<typeof useCourseDialogFocus>, focusNavigate: ReturnType<typeof useNavigate>;
function FocusProbe({ blocked, recovery = false }: { blocked: boolean; recovery?: boolean }) {
    focusActions = useCourseDialogFocus(blocked); focusNavigate = useNavigate();
    return <><main><div data-course-recovery><button>Unrelated recovery</button></div></main><main>
        <h1 tabIndex={-1}>Focus owner</h1>
        <button disabled={blocked} onClick={event => focusActions.capture(event.currentTarget)}>Focus invoker</button>
        <button>Other control</button>
        {recovery && <div data-course-recovery><button>Owned recovery</button></div>}
    </main></>;
}
async function renderFocus(blocked = false, recovery = false) {
    await act(async () => root.render(<MemoryRouter><AuthContext.Provider value={auth}><FocusProbe blocked={blocked} recovery={recovery} /></AuthContext.Provider></MemoryRouter>));
}
describe('dialog focus ownership', () => {
    let frame: FrameRequestCallback;
    beforeEach(() => {
        vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame = callback; return 1; });
        vi.stubGlobal('cancelAnimationFrame', vi.fn());
    });
    const runFrame = () => act(async () => frame(0));
    it('waits for a successful reconciliation and restores its enabled invoker without scrolling', async () => {
        await renderFocus(); await click('Focus invoker'); await renderFocus(true);
        await act(async () => focusActions.restore()); await runFrame();
        expect(document.activeElement).not.toBe(button('Focus invoker'));
        await renderFocus(false);
        const focus = vi.spyOn(button('Focus invoker'), 'focus');
        await runFrame(); expect(document.activeElement).toBe(button('Focus invoker'));
        expect(focus).toHaveBeenCalledWith({ preventScroll: true }); focus.mockRestore();
    });
    it('retries when recovery appears while the aggregate blocked state stays true', async () => {
        await renderFocus(); await click('Focus invoker'); await renderFocus(true);
        await act(async () => focusActions.restore()); await runFrame();
        expect(document.activeElement).toBe(document.body);
        const initialFrame = frame;
        await renderFocus(true, true);
        expect(frame).not.toBe(initialFrame);
        await runFrame(); expect(document.activeElement).toBe(button('Owned recovery'));
    });
    it('discards a superseded frame even when the restoration intent is unchanged', async () => {
        await renderFocus(); await click('Focus invoker'); await renderFocus(true);
        await act(async () => focusActions.restore());
        const superseded = frame;
        await renderFocus(true, true);
        await act(async () => superseded(0)); expect(document.activeElement).toBe(document.body);
        await runFrame(); expect(document.activeElement).toBe(button('Owned recovery'));
    });
    it.each(['route', 'session', 'termination', 'unmount', 'dialog', 'pointer', 'keyboard', 'focus'] as const)('late recovery preserves cancellation after %s', async change => {
        await renderFocus(); await click('Focus invoker'); await renderFocus(true);
        await act(async () => focusActions.restore()); await runFrame();
        const stale = frame;
        if (change === 'route') await act(async () => focusNavigate('/another-route'));
        if (change === 'session' || change === 'termination') {
            auth = { ...auth, generation: 2, user: change === 'termination' ? null : auth.user, isCurrent: generation => generation === 2 };
        }
        if (change === 'pointer' || change === 'keyboard') document.dispatchEvent(new Event(change === 'pointer' ? 'pointerdown' : 'keydown'));
        if (change === 'focus') { button('Other control').focus(); button('Other control').blur(); }
        if (change === 'dialog') {
            const dialog = document.createElement('div'); dialog.setAttribute('role', 'dialog');
            const control = document.createElement('button'); dialog.append(control); host.append(dialog); control.focus(); dialog.remove();
        }
        if (change === 'unmount') await act(async () => root.render(<button>Replacement</button>));
        else await renderFocus(true, true);
        await act(async () => { stale(0); frame(0); });
        expect(document.activeElement).not.toBe(change === 'unmount' ? button('Replacement') : button('Owned recovery'));
    });
    it('selects recovery only within the opening main', async () => {
        await renderFocus(); await click('Focus invoker'); await renderFocus(true, true);
        await act(async () => focusActions.restore()); await runFrame();
        expect(document.activeElement).toBe(button('Owned recovery'));
    });
    it.each(['route', 'session', 'unmount', 'dialog', 'pointer', 'keyboard', 'focus'] as const)('refuses a stale restoration after %s changes ownership', async change => {
        await renderFocus(); await click('Focus invoker'); await renderFocus(true, true);
        await act(async () => focusActions.restore());
        const stale = frame;
        if (change === 'route') await act(async () => focusNavigate('/another-route'));
        if (change === 'session') { auth = { ...auth, generation: 2, isCurrent: generation => generation === 2 }; await renderFocus(true, true); }
        if (change === 'unmount') await act(async () => root.render(<button>Replacement</button>));
        if (change === 'dialog') { const dialog = document.createElement('div'); dialog.setAttribute('role', 'dialog'); host.append(dialog); }
        if (change === 'pointer' || change === 'keyboard') document.dispatchEvent(new Event(change === 'pointer' ? 'pointerdown' : 'keydown'));
        const target = change === 'unmount' ? button('Replacement') : change === 'focus' ? button('Other control') : document.querySelector<HTMLElement>('h1')!;
        target.focus(); await act(async () => stale(0));
        expect(document.activeElement).toBe(target);
        if (change === 'dialog') host.querySelector('[role="dialog"]')?.remove();
    });
});

describe('FE14 production authoring and reconciliation', () => {
    it.each(['Add chapter', 'Edit chapter', 'Add lesson', 'Add text'].flatMap(action => ['success', 'failure'].map(outcome => ({ action, outcome }))))('restores $action focus after a successful write and deferred GET $outcome', async ({ action, outcome }) => {
        let finishRead!: (value: OwnedCourse) => void, failRead!: (error: unknown) => void;
        vi.mocked(api.getOwnedCourse).mockResolvedValueOnce(structuredClone(course)).mockReturnValueOnce(new Promise((resolve, reject) => { finishRead = resolve; failRead = reject; }));
        vi.mocked(api.createCourseChapter).mockResolvedValue({ id: ch, title: 'Saved', position: 1, lessons: [] });
        vi.mocked(api.updateCourseChapter).mockResolvedValue({ ...course.chapters[0], title: 'Saved' });
        vi.mocked(api.createCourseLesson).mockResolvedValue({ ...lesson(), title: 'Saved' });
        vi.mocked(api.createRelationalMaterial).mockResolvedValue({ id: m, title: 'Saved', materialType: 'text', textContent: '# Body', publicationStatus: 'hidden' });
        await mount(action === 'Add text' ? undefined : `/teach/courses/${c}`);
        const invoker = button(action); invoker.focus(); await click(action);
        const scope = modal();
        await type(action === 'Add text' ? 'Title' : action === 'Add lesson' ? 'Lesson title' : 'Chapter title', 'Saved', scope);
        if (action === 'Add text') await type('Text (Markdown)', '# Body', scope);
        await click(action === 'Edit chapter' ? 'Save chapter' : action === 'Add text' ? 'Add material' : action, scope);
        // Material unmounts immediately; Chapter/Lesson keep their Dialog through its exit transition.
        if (action !== 'Add text') await pause(300);
        expect(scope.isConnected).toBe(false);
        expect(invoker.disabled).toBe(true); await pause(32);
        expect(document.querySelector('[data-course-recovery]')).toBeNull();
        // jsdom can retain focus on a disabled invoker; emulate the browser's lost focus.
        if (document.activeElement === invoker) invoker.blur();
        expect(document.activeElement).toBe(document.body);
        await act(async () => outcome === 'success' ? finishRead(structuredClone(course)) : failRead(new ApiError('network', 'Deferred GET failed')));
        await flush(); await pause(32);
        expect(invoker.disabled).toBe(outcome === 'failure');
        expect(document.activeElement).toBe(outcome === 'success' ? invoker : button('Try again'));
        expect(api.getOwnedCourse).toHaveBeenCalledTimes(2);
        const mutation = action === 'Add text' ? api.createRelationalMaterial : action === 'Add lesson' ? api.createCourseLesson : action === 'Edit chapter' ? api.updateCourseChapter : api.createCourseChapter;
        expect(mutation).toHaveBeenCalledTimes(1);
    });
    it.each(['Add chapter', 'Edit chapter', 'Add lesson'] as const)('announces repeated %s validation inside its dialog and preserves optional content', async action => {
        await mount(`/teach/courses/${c}`);
        await click(action);
        const scope = modal(), titleLabel = action === 'Add lesson' ? 'Lesson title' : 'Chapter title';
        const saveLabel = action === 'Edit chapter' ? 'Save chapter' : action;
        await type(titleLabel, '', scope);
        if (action === 'Add lesson') await type('Content (optional)', 'Unsaved lesson content', scope);
        for (let attempt = 0; attempt < 2; attempt++) {
            await act(async () => button(saveLabel, scope).focus());
            await click(saveLabel, scope);
            expect(scope.querySelectorAll('[role="alert"]')).toHaveLength(1);
            expect(document.activeElement).toBe(scope.querySelector('[role="alert"]'));
            const input = field(titleLabel, scope);
            expect(input.getAttribute('aria-invalid')).toBe('true');
            expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toBe(`Enter a ${action === 'Add lesson' ? 'lesson' : 'chapter'} title.`);
        }
        expect(api.createCourseChapter).not.toHaveBeenCalled();
        expect(api.updateCourseChapter).not.toHaveBeenCalled();
        expect(api.createCourseLesson).not.toHaveBeenCalled();
        await type(titleLabel, 'Corrected title', scope);
        expect(scope.querySelector('[role="alert"]')).toBeNull();
        if (action === 'Add lesson') expect(field('Content (optional)', scope).value).toBe('Unsaved lesson content');
        await click('Cancel', scope);
        await pause(300); // Default MUI dialog exit.
        expect(document.querySelector(`[role="dialog"][aria-labelledby="add-${action === 'Add lesson' ? 'lesson' : 'chapter'}-title"]`)).toBeNull();
    }, 15000); // Measured beyond 5s with concurrent repository verification; no global timeout change.
    it.each(['chapter', 'lesson'] as const)('keeps %s mutation failures accessible inside the open dialog, then saves only on a new deliberate submit', async kind => {
        const operation = kind === 'chapter' ? vi.mocked(api.createCourseChapter) : vi.mocked(api.createCourseLesson);
        operation.mockRejectedValueOnce(new ApiError('http', 'Please check your input.', 400));
        await mount(`/teach/courses/${c}`); await click(`Add ${kind}`);
        const scope = modal(), titleLabel = kind === 'chapter' ? 'Chapter title' : 'Lesson title';
        await type(titleLabel, 'Preserved draft', scope);
        if (kind === 'lesson') await type('Content (optional)', 'Preserved content', scope);
        await click(`Add ${kind}`, scope);
        expect(scope.querySelectorAll('[role="alert"]')).toHaveLength(1);
        expect(scope.querySelector('[role="alert"]')?.textContent).toBe('Please check your input.');
        expect(field(titleLabel, scope).value).toBe('Preserved draft');
        expect(operation).toHaveBeenCalledTimes(1);
        if (kind === 'lesson') expect(field('Content (optional)', scope).value).toBe('Preserved content');
        await click(`Add ${kind}`, scope);
        expect(operation).toHaveBeenCalledTimes(2);
        await pause(300); // Default MUI dialog exit.
        expect(document.querySelector(`[role="dialog"][aria-labelledby="add-${kind}-title"]`)).toBeNull();
    });
    it('allows leaving the material dialog after an unknown write and failed recovery while its writes remain locked', async () => {
        vi.mocked(api.createRelationalMaterial).mockRejectedValueOnce(new ApiError('network', 'offline'));
        vi.mocked(api.getOwnedCourse).mockResolvedValueOnce(structuredClone(course)).mockRejectedValue(new ApiError('http', 'Unavailable', 503));
        await mount(); await click('Add text');
        const scope = modal();
        await type('Title', 'Preserved material', scope); await type('Text (Markdown)', 'Preserved material body', scope);
        await click('Add material', scope);
        expect(api.createRelationalMaterial).toHaveBeenCalledTimes(1);
        expect(api.getOwnedCourse).toHaveBeenCalledTimes(2);
        expect(button('Add material', scope).disabled).toBe(true);
        expect(field('Title', scope).value).toBe('Preserved material');
        expect(field('Text (Markdown)', scope).value).toBe('Preserved material body');
        expect(button('Cancel', scope).disabled).toBe(false);
        await click('Cancel', scope);
        await pause(300);
        expect(document.querySelector('[role="dialog"][aria-labelledby="production-material-title"]')).toBeNull();
        expect(button('Try again').disabled).toBe(false);
        await pause(32); // Recovery focus follows Modal's exit/restoration frame.
        expect(document.activeElement).toBe(button('Try again'));
        expect(api.createRelationalMaterial).toHaveBeenCalledTimes(1);
    }, 15000); // Includes the unknown-write and failed mandatory-read lifecycle.
    it.each(['chapter', 'lesson'] as const)('allows leaving the %s dialog after an unknown mutation and failed recovery without unlocking writes', async kind => {
        const operation = kind === 'chapter' ? vi.mocked(api.createCourseChapter) : vi.mocked(api.createCourseLesson);
        operation.mockRejectedValueOnce(new ApiError('network', 'offline'));
        vi.mocked(api.getOwnedCourse).mockResolvedValueOnce(structuredClone(course)).mockRejectedValue(new ApiError('http', 'Unavailable', 503));
        await mount(`/teach/courses/${c}`); await click(`Add ${kind}`);
        const scope = modal(), titleLabel = kind === 'chapter' ? 'Chapter title' : 'Lesson title';
        await type(titleLabel, 'Preserved draft', scope); await click(`Add ${kind}`, scope);
        expect(operation).toHaveBeenCalledTimes(1);
        expect(api.getOwnedCourse).toHaveBeenCalledTimes(2);
        expect(button(`Add ${kind}`, scope).disabled).toBe(true);
        expect(scope.querySelector('[role="alert"]')?.textContent).toContain('Cancel to inspect the current course');
        expect(button('Cancel', scope).disabled).toBe(false);
        await click('Cancel', scope);
        await pause(300);
        expect(document.querySelector(`[role="dialog"][aria-labelledby="add-${kind}-title"]`)).toBeNull();
        expect(button('Try again').disabled).toBe(false);
        await pause(32); // Recovery focus follows Modal's exit/restoration frame.
        expect(document.activeElement).toBe(button('Try again'));
        expect(operation).toHaveBeenCalledTimes(1);
    }, 15000); // Includes the unknown-write and failed mandatory-read lifecycle.
    it.each([`/teach/courses/${c}`, `/teach/courses/${c}/lessons/${l}`])('keeps a page heading and route-focus target when the initial Course read fails at %s', async path => {
        vi.mocked(api.getOwnedCourse).mockRejectedValue(new ApiError('network', 'offline'));
        await mount(path);
        const headings = document.querySelectorAll('h1');
        expect(headings).toHaveLength(1);
        expect(headings[0].textContent).toBe("We couldn't load this course.");
        expect(headings[0].closest('[role="alert"]')).toBeTruthy();
        expect(document.activeElement).toBe(headings[0]);
    });
    it('focuses the invalid Lesson title and clears corrected validation feedback', async () => {
        await mount(); await type('Lesson title', ''); await click('Save changes');
        const input = field('Lesson title');
        expect(document.activeElement).toBe(input);
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toBe('Enter a lesson title.');
        expect(text()).toContain('Fix the highlighted fields, then save again.');
        expect(api.updateCourseLesson).not.toHaveBeenCalled();
        await type('Lesson title', 'Corrected');
        expect(input.getAttribute('aria-invalid')).toBe('false');
        expect(text()).not.toContain('Fix the highlighted fields, then save again.');
    });
    it('focuses the material validation summary inside its dialog without sending data', async () => {
        await mount(); await click('Add text'); await click('Add material', modal());
        expect(document.activeElement?.getAttribute('role')).toBe('alert');
        expect(modal().contains(document.activeElement)).toBe(true);
        const summary = document.activeElement;
        field('Title', modal()).focus();
        await click('Add material', modal());
        expect(document.activeElement).toBe(summary);
        expect(api.createRelationalMaterial).not.toHaveBeenCalled();
    });
    it('deep-links into one shared owner tree; Preview is AST-rendered and no mutation runs on entry', async () => {
        await mount(); expect(document.querySelector('h1')?.textContent).toBe('Lesson'); expect(api.getOwnedCourse).toHaveBeenCalledTimes(1); expect(graph.getOwnedSkillGraph).toHaveBeenCalledTimes(1);
        await click('Preview'); expect(document.querySelector('h2')?.textContent).toBe('Lesson'); expect(text()).toContain('Content'); expect(api.updateCourseLesson).not.toHaveBeenCalled();
    });
    it('keeps edits unsaved until the response, then blocks until a causally eligible tree re-read', async () => {
        let resolve!: (body: api.OwnedLesson) => void;
        vi.mocked(api.updateCourseLesson).mockImplementation(() => new Promise(r => { resolve = r; }));
        await mount(); await type('Lesson title', 'Edited'); await click('Save changes'); expect(text()).toContain('Saving…'); expect(button('Save changes').disabled).toBe(true);
        expect(api.updateCourseLesson).toHaveBeenCalledWith(c, l, { title: 'Edited', contentMarkdown: '# Content' }, expect.objectContaining({ signal: expect.any(AbortSignal) }));
        lesson().title = 'Edited'; await act(async () => resolve(structuredClone(lesson()))); await flush(); expect(field('Lesson title').value).toBe('Edited'); expect(text()).toContain('Saved'); expect(api.getOwnedCourse).toHaveBeenCalledTimes(2);
    });
    it('asks before shell/back navigation with a draft and does not require mappings to save', async () => {
        await mount(); await type('Lesson title', 'Draft'); await click('Content'); expect(text()).toContain('Leave without saving?'); await click('Keep editing', modal()); expect(field('Lesson title').value).toBe('Draft'); expect(api.updateCourseLesson).not.toHaveBeenCalled();
    });
    it('FE14/FE28: the actual Lesson draft intercepts the bell while modified clicks stay native', async () => {
        await mount(); await type('Lesson title', 'Private draft');
        const bell = document.querySelector<HTMLAnchorElement>('header a[href="/notifications"]')!;
        const modified = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
        await act(async () => bell.dispatchEvent(modified));
        expect(modified.defaultPrevented).toBe(false); expect(text()).not.toContain('Leave without saving?');
        await act(async () => bell.click()); await flush();
        expect(text()).toContain('Leave without saving?');
        expect(notifications.listMyNotifications).not.toHaveBeenCalled();
        await click('Keep editing', modal()); expect(field('Lesson title').value).toBe('Private draft');
        expect(api.getOwnedCourse).toHaveBeenCalledTimes(1); expect(notifications.countUnreadNotifications).toHaveBeenCalledTimes(1);
        await act(async () => bell.click()); await click('Leave', modal());
        expect(document.querySelector('h1')?.textContent).toBe('Notifications');
        expect(bell.getAttribute('aria-current')).toBe('page');
        expect(notifications.listMyNotifications).toHaveBeenCalledTimes(1);
        expect(notifications.countUnreadNotifications).toHaveBeenCalledTimes(2);
        expect(api.getOwnedCourse).toHaveBeenCalledTimes(1); expect(api.updateCourseLesson).not.toHaveBeenCalled();
        expect(text()).not.toContain('Private draft');
    });
    it('FE14/FE28: bell Keep editing retains a pending write and failed recovery permits deliberate navigation without replay', async () => {
        let settle!: (value: api.OwnedLesson) => void;
        vi.mocked(api.updateCourseLesson).mockImplementation(() => new Promise(resolve => { settle = resolve; }));
        await mount(); await type('Lesson title', 'Acknowledged'); await click('Save changes');
        const bell = document.querySelector<HTMLAnchorElement>('header a[href="/notifications"]')!;
        await act(async () => bell.click()); await flush(); await click('Keep editing', modal());
        expect(button('Save changes').disabled).toBe(true); expect(api.getOwnedCourse).toHaveBeenCalledTimes(1);
        expect(notifications.listMyNotifications).not.toHaveBeenCalled();
        lesson().title = 'Acknowledged'; vi.mocked(api.getOwnedCourse).mockRejectedValueOnce(new ApiError('network', 'offline'));
        await act(async () => settle(structuredClone(lesson()))); await flush();
        expect(text()).toContain("We couldn't load this course. The last loaded version is shown.");
        expect(button('Save changes').disabled).toBe(true); expect(api.getOwnedCourse).toHaveBeenCalledTimes(2);
        await act(async () => bell.click()); await flush();
        expect(document.querySelector('h1')?.textContent).toBe('Notifications');
        await click('Native back probe');
        expect(field('Lesson title').value).toBe('Acknowledged'); expect(api.getOwnedCourse).toHaveBeenCalledTimes(3);
        expect(api.updateCourseLesson).toHaveBeenCalledTimes(1); expect(notifications.listMyNotifications).toHaveBeenCalledTimes(1);
    });
    it('reconciles an unknown save without replay and preserves the draft when refresh fails', async () => {
        await mount(); vi.mocked(api.updateCourseLesson).mockRejectedValue(new ApiError('network', 'offline')); vi.mocked(api.getOwnedCourse).mockRejectedValue(new ApiError('network', 'offline'));
        await type('Lesson title', 'Draft'); await click('Save changes'); expect(api.updateCourseLesson).toHaveBeenCalledTimes(1); expect(field('Lesson title').value).toBe('Draft'); expect(button('Save changes').disabled).toBe(true); expect(text()).toContain('Checking the current lesson');
    });
    it('creates text material independently of unsaved Lesson fields and retains returned material order', async () => {
        vi.mocked(api.createRelationalMaterial).mockImplementation(async (_, __, payload) => { const row = { ...payload, id: m, publicationStatus: 'hidden' as const }; lesson().materials = [row]; return row; });
        await mount(); await type('Lesson title', 'Draft'); await click('Add text'); await type('Title', 'Notes', modal()); await type('Text (Markdown)', '**Body**', modal()); await click('Add material', modal());
        expect(api.createRelationalMaterial).toHaveBeenCalledWith(c, l, { materialType: 'text', title: 'Notes', textContent: '**Body**' }, expect.anything()); expect(field('Lesson title').value).toBe('Draft'); expect(text()).toContain('Notes'); expect(api.updateCourseLesson).not.toHaveBeenCalled();
    });
    it('validates the canonical video address with exact helper text', async () => { await mount(); await click('Add video link'); expect(text()).toContain('Use the embed address that starts with https://www.youtube-nocookie.com/embed/'); await type('Title', 'Video', modal()); await type('Video link', 'https://youtube.com/watch?v=x', modal()); await click('Add material', modal()); expect(api.createRelationalMaterial).not.toHaveBeenCalled(); expect(text()).toContain('Enter a YouTube privacy-enhanced embed address.'); });
    it.each(['https://youtube.com/watch?v=x', 'https://www.youtube-nocookie.com:443/embed/x', 'https://user@www.youtube-nocookie.com/embed/x', 'https://www.youtube-nocookie.com/embed/x?x=1', 'https://www.youtube-nocookie.com/embed/x#x', '\thttps://www.youtube-nocookie.com/embed/x', '\u00a0https://www.youtube-nocookie.com/embed/x', 'https://www.youtube-nocookie.com/embed/x' + ' '.repeat(120_000) + '!'])('FE14-IR-05 rejects invalid video case %# without dispatch and links the field error', async value => {
        await mount(); await click('Add video link'); await type('Title', 'Video', modal()); await type('Video link', value, modal()); await click('Add material', modal());
        expect(api.createRelationalMaterial).not.toHaveBeenCalled(); expect(api.updateRelationalMaterial).not.toHaveBeenCalled();
        const input = field('Video link', modal());
        expect(input.getAttribute('aria-invalid')).toBe('true');
        const description = input.getAttribute('aria-describedby'); expect(description).toBeTruthy();
        expect(document.getElementById(description!)?.textContent).toBe('Enter a YouTube privacy-enhanced embed address.');
        expect(text()).toContain('Fix the highlighted fields, then save again.');
    });
    it('FE14-IR-05 submits canonical video values for creation and editing with outer ASCII spaces', async () => {
        const canonical = 'https://www.youtube-nocookie.com/embed/a_B-1';
        vi.mocked(api.createRelationalMaterial).mockImplementation(async (_, __, payload) => { const row = { ...payload, id: m, publicationStatus: 'hidden' as const }; lesson().materials = [row]; return row; });
        vi.mocked(api.updateRelationalMaterial).mockImplementation(async (_, __, ___, payload) => { const row = { ...payload, id: m, publicationStatus: 'hidden' as const }; lesson().materials = [row]; return row; });
        await mount(); await click('Add video link'); await type('Title', 'Video', modal()); await type('Video link', '  ' + canonical + '  ', modal()); await click('Add material', modal());
        expect(api.createRelationalMaterial).toHaveBeenCalledWith(c, l, { materialType: 'external_video', title: 'Video', externalVideoUrl: canonical }, expect.anything());
        await click('Edit material'); await type('Video link', ' ' + canonical + '-edited ', modal()); await click('Save material', modal());
        expect(api.updateRelationalMaterial).toHaveBeenCalledWith(c, l, m, { materialType: 'external_video', title: 'Video', externalVideoUrl: canonical + '-edited' }, expect.anything());
    });
    it('retains actual File bytes and locks another upload until unknown-outcome resource reconciliation', async () => {
        let reject!: (error: unknown) => void, resolveRead!: (value: OwnedCourse) => void;
        vi.mocked(api.b5CreateFileMaterial).mockImplementation(() => new Promise((_, r) => { reject = r; }));
        await mount(); await click('Add PDF file'); await type('Title', 'PDF', modal());
        const input = modal().querySelector<HTMLInputElement>('input[type=file]')!, file = new File(['%PDF-actual'], 'actual.pdf');
        await act(async () => { Object.defineProperty(input, 'files', { value: [file], configurable: true }); input.dispatchEvent(new Event('change', { bubbles: true })); });
        vi.mocked(api.getOwnedCourse).mockImplementation(() => new Promise(r => { resolveRead = r; }));
        await click('Add material', modal()); expect(vi.mocked(api.b5CreateFileMaterial).mock.calls[0][3]).toBe(file); expect(input.disabled).toBe(true);
        await act(async () => reject(new ApiError('unknown-outcome', 'unknown'))); await flush(); expect(text()).toContain('The upload outcome is unknown'); expect(button('Add material', modal()).disabled).toBe(true); expect(api.b5CreateFileMaterial).toHaveBeenCalledTimes(1);
        lesson().materials = [{ id: m, title: 'PDF', materialType: 'file', publicationStatus: 'hidden' }]; await act(async () => resolveRead(structuredClone(course))); await flush(); expect(text()).toContain('Review the returned list'); expect(button('Add material', modal()).disabled).toBe(false);
    });
    it('requires publication confirmation and refreshes the authoritative graph after a 204 mapping', async () => {
        vi.mocked(api.setCourseLessonPublication).mockImplementation(async (_, __, next) => { lesson().publicationStatus = next; return structuredClone(lesson()); });
        await mount(); await click('Publish lesson'); expect(api.setCourseLessonPublication).not.toHaveBeenCalled(); await click('Publish lesson', modal()); expect(api.setCourseLessonPublication).toHaveBeenCalledTimes(1);
        vi.mocked(graph.mapCourseLessonSkill).mockResolvedValue(undefined); await click('Loops'); expect(graph.mapCourseLessonSkill).toHaveBeenCalledWith(c, l, skill, expect.anything()); expect(graph.getOwnedSkillGraph).toHaveBeenCalledTimes(2);
    });
    it('keeps mutation reconciliation across a Lesson remount and rejects the stale tree as a write base', async () => {
        let resolveRead!: (value: OwnedCourse) => void;
        await mount();
        vi.mocked(api.updateCourseLesson).mockImplementation(async (_, __, write) => { lesson().title = write.title; return structuredClone(lesson()); });
        vi.mocked(api.getOwnedCourse).mockImplementation(() => new Promise(r => { resolveRead = r; }));
        await type('Lesson title', 'Confirmed title'); await click('Save changes');
        await click('Content');
        // Content has only the old body while the post-mutation GET is pending. It must not let
        // a fresh child editor (or another structure mutation) use that body as a write base.
        expect(button('Edit').disabled).toBe(true); expect(button('Add chapter').disabled).toBe(true);
        await act(async () => resolveRead(structuredClone(course))); await flush();
        await click('Edit'); expect(field('Lesson title').value).toBe('Confirmed title');
        expect(api.updateCourseLesson).toHaveBeenCalledTimes(1);
    });
    it('cancels an upload through its signal and reconciles instead of offering an immediate retry', async () => {
        let signal!: AbortSignal;
        vi.mocked(api.b5CreateFileMaterial).mockImplementation((_, __, ___, ____, options) => new Promise((_, reject) => { signal = options!.signal!; signal.addEventListener('abort', () => reject(new ApiError('cancelled', 'cancelled'))); }));
        await mount(); await click('Add PDF file'); await type('Title', 'PDF', modal());
        const input = modal().querySelector<HTMLInputElement>('input[type=file]')!;
        await act(async () => { Object.defineProperty(input, 'files', { value: [new File(['bytes'], 'actual.pdf')], configurable: true }); input.dispatchEvent(new Event('change', { bubbles: true })); });
        vi.mocked(api.getOwnedCourse).mockRejectedValue(new ApiError('network', 'offline'));
        await click('Add material', modal()); await click('Cancel upload', modal());
        expect(signal.aborted).toBe(true); expect(text()).toContain('The upload outcome is unknown'); expect(button('Add material', modal()).disabled).toBe(true); expect(api.b5CreateFileMaterial).toHaveBeenCalledTimes(1);
    });
    it('suppresses a late upload after the session generation changes', async () => {
        let resolve!: (row: OwnedMaterial) => void;
        vi.mocked(api.b5CreateFileMaterial).mockImplementation(() => new Promise(r => { resolve = r; }));
        await mount(); await click('Add PDF file'); await type('Title', 'PDF', modal());
        const input = modal().querySelector<HTMLInputElement>('input[type=file]')!;
        await act(async () => { Object.defineProperty(input, 'files', { value: [new File(['bytes'], 'actual.pdf')] }); input.dispatchEvent(new Event('change', { bubbles: true })); });
        await click('Add material', modal());
        auth = { ...auth, generation: 2, isCurrent: n => n === 2 };
        await act(async () => root.render(<MemoryRouter initialEntries={[`/teach/courses/${c}/lessons/${l}`]}><AuthContext.Provider value={auth}><AppRouter /></AuthContext.Provider></MemoryRouter>));
        await act(async () => resolve({ id: m, title: 'Old-session PDF', materialType: 'file', publicationStatus: 'hidden' })); await flush();
        expect(text()).not.toContain('Old-session PDF'); expect(document.querySelector('[aria-labelledby=production-material-title]')).toBeNull();
    });
    it('exposes Chapter edit/reorder and Lesson Edit from Content without reading the course twice', async () => {
        await mount(`/teach/courses/${c}`); expect(button('Edit chapter')).toBeTruthy(); await click('Edit'); expect(field('Lesson title').value).toBe('Lesson'); expect(api.getOwnedCourse).toHaveBeenCalledTimes(1);
    });
    it.each([403, 404])('drops the editor after authoring refusal %s', async status => { vi.mocked(api.updateCourseLesson).mockRejectedValue(new ApiError('http', 'refused', status)); await mount(); await type('Lesson title', 'Draft'); await click('Save changes'); expect(document.querySelector('input')).toBeNull(); expect(text()).toContain(status === 403 ? "You don't have access" : 'Course not available'); });
    it('renders a missing Lesson as concealed unavailable without a mutation', async () => { await mount(`/teach/courses/${c}/lessons/${m}`); expect(text()).toContain('Lesson not available'); expect(api.updateCourseLesson).not.toHaveBeenCalled(); });
    it.each([413, 415])('keeps known file rejection %s distinct from an unknown upload', async status => {
        vi.mocked(api.b5CreateFileMaterial).mockRejectedValue(new ApiError('http', 'The uploaded media type is not supported.', status));
        await mount(); await click('Add PDF file'); await type('Title', 'PDF', modal());
        const input = modal().querySelector<HTMLInputElement>('input[type=file]')!;
        await act(async () => { Object.defineProperty(input, 'files', { value: [new File(['bytes'], 'actual.pdf')] }); input.dispatchEvent(new Event('change', { bubbles: true })); });
        await click('Add material', modal()); expect(text()).toContain(status === 413 ? 'The file is larger than the allowed size.' : 'The uploaded media type is not supported.');
        expect(api.getOwnedCourse).toHaveBeenCalledTimes(1); expect(button('Add material', modal()).disabled).toBe(false);
    });
    it('shows server-confirmed material field errors verbatim without claiming success', async () => {
        vi.mocked(api.createRelationalMaterial).mockRejectedValue(new ApiError('http', 'Please check the highlighted fields.', 400, undefined, { title: 'Server title validation.' }));
        await mount(); await click('Add text'); await type('Title', 'Title', modal()); await type('Text (Markdown)', 'Body', modal()); await click('Add material', modal());
        expect(text()).toContain('Server title validation.'); expect(text()).not.toContain('Material saved.'); expect(field('Title', modal()).getAttribute('aria-invalid')).toBe('true');
    });
    it('rejects multi-file selection and locks selection while uploading', async () => {
        const select = vi.fn();
        await act(async () => root.render(<FileUploadField label="PDF file" state={{ kind: 'idle' }} onSelect={select} />));
        const input = host.querySelector<HTMLInputElement>('input[type=file]')!;
        await act(async () => { Object.defineProperty(input, 'files', { value: [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')], configurable: true }); input.dispatchEvent(new Event('change', { bubbles: true })); });
        expect(select).not.toHaveBeenCalled(); expect(text()).toContain('Choose one file at a time.');
        await act(async () => root.render(<FileUploadField label="PDF file" state={{ kind: 'uploading', fileName: 'a.pdf' }} onSelect={select} />)); expect(input.disabled).toBe(true); expect(button('Choose a file').disabled).toBe(true);
    });
    it('revokes transient download URLs and uses only the server filename', async () => {
        const create = vi.fn(() => 'blob:synthetic'), revoke = vi.fn(), clickAnchor = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { expect(this.download).toBe('server.pdf'); });
        URL.createObjectURL = create; URL.revokeObjectURL = revoke;
        await act(async () => root.render(<FileDownloadButton load={async () => ({ blob: new Blob(['pdf']), filename: 'server.pdf' })} />)); await click('Download PDF'); expect(create).toHaveBeenCalledTimes(1); expect(revoke).toHaveBeenCalledWith('blob:synthetic'); expect(clickAnchor).toHaveBeenCalledTimes(1); clickAnchor.mockRestore();
    });
});


describe('FE14-IR-01 sent work outlives the initiating child', () => {
    it('retains the committed Lesson PUT through app Leave, then prevents a stale full replacement', async () => {
        let settle!: (value: api.OwnedLesson) => void, signal!: AbortSignal, isCurrent!: () => boolean;
        vi.mocked(api.updateCourseLesson).mockImplementation((_, __, write, options) => {
            lesson().title = write.title;
            signal = options!.signal!; isCurrent = options!.isCurrent!;
            return new Promise(r => { settle = r; });
        });
        await mount(); await type('Lesson title', 'Server committed title'); await click('Save changes');
        await click('Content'); await click('Leave', modal());
        expect(signal.aborted).toBe(false); expect(isCurrent()).toBe(true);
        expect(button('Edit').disabled).toBe(true); expect(button('Add chapter').disabled).toBe(true);
        expect(api.getOwnedCourse).toHaveBeenCalledTimes(1);
        await act(async () => settle(structuredClone(lesson()))); await flush();
        expect(button('Edit').getAttribute('href')).toBe(`/teach/courses/${c}/lessons/${l}`);
        await click('Edit'); expect(field('Lesson title').value).toBe('Server committed title');
        vi.mocked(api.updateCourseLesson).mockImplementation(async (_, __, write) => { Object.assign(lesson(), write); return structuredClone(lesson()); });
        await type('Content (Markdown)', 'Later content only'); await click('Save changes');
        expect(vi.mocked(api.updateCourseLesson).mock.calls[1][2].title).toBe('Server committed title');
    });
    it('keeps an accepted PDF pending through native Back/Forward, failed recovery and explicit retry', async () => {
        let settle!: (value: OwnedMaterial) => void, signal!: AbortSignal;
        const row: OwnedMaterial = { id: m, title: 'Committed PDF', materialType: 'file', publicationStatus: 'hidden' };
        vi.mocked(api.b5CreateFileMaterial).mockImplementation((_, __, ___, ____, options) => {
            lesson().materials = [row]; signal = options!.signal!;
            return new Promise(r => { settle = r; });
        });
        await mount(); await click('Add PDF file'); await type('Title', row.title, modal());
        const input = modal().querySelector<HTMLInputElement>('input[type=file]')!;
        await act(async () => { Object.defineProperty(input, 'files', { value: [new File(['%PDF-1.7'], 'actual.pdf')] }); input.dispatchEvent(new Event('change', { bubbles: true })); });
        await click('Add material', modal()); await click('Native back probe'); await click('Native forward probe');
        expect(signal.aborted).toBe(false); expect(button('Add PDF file').disabled).toBe(true);
        expect(api.getOwnedCourse).toHaveBeenCalledTimes(1);
        vi.mocked(api.getOwnedCourse).mockRejectedValueOnce(new ApiError('network', 'offline'));
        await act(async () => settle(row)); await flush();
        expect(button('Add PDF file').disabled).toBe(true); expect(api.b5CreateFileMaterial).toHaveBeenCalledTimes(1);
        await click('Try again');
        expect(button('Add PDF file').disabled).toBe(false); expect(text()).toContain('Committed PDF');
        expect(lesson().materials).toHaveLength(1); expect(api.b5CreateFileMaterial).toHaveBeenCalledTimes(1);
    });
});

it('preserves the acknowledged Lesson fields while its post-settlement read is delayed', async () => {
    let resolveRead!: (body: OwnedCourse) => void;
    await mount();
    vi.mocked(api.getOwnedCourse).mockImplementation(() => new Promise(r => { resolveRead = r; }));
    vi.mocked(api.updateCourseLesson).mockImplementation(async (_, __, write) => { lesson().title = write.title; return structuredClone(lesson()); });
    await type('Lesson title', 'Acknowledged title'); await click('Save changes');
    expect(field('Lesson title').value).toBe('Acknowledged title');
    expect(button('Save changes').disabled).toBe(true);
    await act(async () => resolveRead(structuredClone(course))); await flush();
    expect(field('Lesson title').value).toBe('Acknowledged title');
});

it('CodeQL #8: distinguishes literal asterisks in label text from the required marker', async () => {
    await act(async () => root.render(<><label htmlFor="literal-stars">Two * literal * marks<span aria-hidden="true">*</span></label><input id="literal-stars" /></>));
    expect(field('Two * literal * marks').id).toBe('literal-stars');
});

it('FE13 S18c deep link uses the shared Course tree, preserves Skills and registers Q&A active navigation', async () => {
    await mount(`/teach/courses/${c}/qa?lessonId=${l}`);
    expect(document.querySelector('h1')?.textContent).toBe('Course'); expect(text()).toContain('Questions');
    expect(document.querySelector('[role="combobox"]')?.textContent).toContain('Lesson (hidden)');
    expect(api.getOwnedCourse).toHaveBeenCalledTimes(1); expect(graph.getOwnedSkillGraph).toHaveBeenCalledTimes(1);
    expect(button('Q&A').getAttribute('aria-current')).toBe('page');
    expect(button('Q&A').getAttribute('href')).toBe(`/teach/courses/${c}/qa`);
    await click('Content'); await click('Q&A'); expect(api.getOwnedCourse).toHaveBeenCalledTimes(1);
    expect(button('Skills')).toBeTruthy(); expect(button('Assessments')).toBeTruthy(); expect(button('Settings')).toBeTruthy();
});
it('FE13 supplied invalid or duplicate Lesson identity cannot dispatch a discussion request or silently select another Lesson', async () => {
    await mount(`/teach/courses/${c}/qa?lessonId=foreign&lessonId=${l}`);
    expect(text()).toContain("This lesson isn't available in this course."); expect(discussion.listLessonDiscussion).not.toHaveBeenCalled();
    expect(text()).not.toContain('No questions yet');
});
it('FE13 selector follows canonical hidden-inclusive tree and native Back/Forward restores query selection', async () => {
    const second = { ...lesson(), id: m, title: 'Second lesson', position: 2, publicationStatus: 'published' as const };
    course.chapters[0].lessons.push(second);
    await mount(`/teach/courses/${c}/qa?lessonId=${l}`);
    await act(async () => document.querySelector<HTMLElement>('[role="combobox"]')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })));
    const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')]; expect(options.map(x => x.textContent)).toEqual(['Lesson (hidden)', 'Second lesson']);
    await act(async () => options[1].click()); await flush();
    expect(document.querySelector('[role="combobox"]')?.textContent).toContain('Second lesson');
    expect(vi.mocked(discussion.listLessonDiscussion).mock.calls.at(-1)?.[0]).toBe(m);
    await click('Native back probe'); expect(document.querySelector('[role="combobox"]')?.textContent).toContain('Lesson (hidden)');
    await click('Native forward probe'); expect(document.querySelector('[role="combobox"]')?.textContent).toContain('Second lesson');
});
it.each(['Learner', 'Administrator'] as const)('FE13 production Q&A does not grant %s access or activate admin routes', async role => {
    auth = { ...auth, user: { ...auth.user!, role } }; await mount(`/teach/courses/${c}/qa`);
    expect(discussion.listLessonDiscussion).not.toHaveBeenCalled(); expect(api.getOwnedCourse).not.toHaveBeenCalled(); expect(text()).not.toContain('Questions about');
});

it('FE13 depends on the owned Course read, not unrelated FE18 graph reconciliation, and cancels on Course refresh', async () => {
    vi.mocked(discussion.listLessonDiscussion).mockReturnValueOnce(new Promise(() => {}));
    const value = {courseId: c, course: {data: course, loading: false, revalidating: true, error: null}} as unknown as SharedCourseContextState;
    const view = () => <MemoryRouter><AuthContext.Provider value={auth}><CourseEditorContext.Provider value={value}><LiveLessonQaPage/></CourseEditorContext.Provider></AuthContext.Provider></MemoryRouter>;
    await act(async()=>root.render(view())); expect(text()).toContain('Questions');
    const request = vi.mocked(discussion.listLessonDiscussion).mock.calls.at(-1)![3]!;
    value.course = {...value.course, loading: true}; await act(async()=>root.render(view()));
    expect(text()).toContain('Loading lessons'); expect(text()).not.toContain('Ask a question'); expect(request.signal?.aborted).toBe(true); expect(request.isCurrent?.()).toBe(false);
});
