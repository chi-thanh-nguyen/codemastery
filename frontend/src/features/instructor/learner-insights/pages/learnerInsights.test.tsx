// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { appTheme } from '../../../../app/theme/theme';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { getOwnedSkillGraph } from '../../skill-graph-editor/api/skillGraphApi';
import { bindAuthSession } from '../../../../shared/api/httpClient';
import { AppRouter } from '../../../../routes';
import { isDestinationLive, currentSection, roleNavigation, returnPlace } from '../../../../routes/routePaths';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const c = id(1).replace('00000000', 'aabbccdd'), l = id(2), chapter = id(3), lesson = id(4), q = id(5), a = id(6), skill = id(7);
const at = '2026-11-30T10:00:00.123456Z';
const owned = { id: c, title: 'Real owner course', description: 'Description', publicationStatus: 'published', prerequisiteDescription: null,
    chapters: [{ id: chapter, title: 'Chapter', position: 1, lessons: [{ id: lesson, chapterId: chapter, title: 'Loops lesson', position: 1, publicationStatus: 'published', contentMarkdown: null, materials: [] }] }] };
const learner = { learnerId: l, displayName: null, membershipStatus: 'active', completedLessons: 1, totalLessons: 2, progressPercentage: 50, masteryCounts: { unknown: 1, learning: 0, mastered: 0, weak: 0 }, currentRecommendation: { type: 'remedial', recommendedAt: at } };
const map = { courseId: c, learnerId: l, adaptiveEnabled: false, skills: [{ id: skill, name: 'Loops', description: 'Loop description', state: 'unknown', prerequisiteSkillIds: [], relatedLessonIds: [lesson], latestScore: null, latestAssessedAt: null }] };
const attempt = { attemptId: a, quizId: q, quizTitle: 'Production quiz', quizKind: 'practice', attemptNumber: 1, submittedAt: at, scorePercentage: 0 };
const rec = { id: id(8), type: 'skip', targetLessonId: lesson, reason: '  Exact reason\nDo not rewrite.  ', recommendedAt: at };
const result = { courseId: c, quizId: q, attemptId: a, attemptNumber: 1, startedAt: '2026-11-30T09:00:00Z', expiresAt: '2026-11-30T11:00:00Z', submittedAt: at, status: 'submitted', scorePercentage: 0,
    answers: [{ questionId: id(9), position: 3, prompt: 'Question prompt', kind: 'single_choice', options: ['First', 'Second'], selectedOptions: [false, false], correct: false }] };
const page = (content: unknown[], p = 0, size = 20, total = content.length) => ({ content, page: p, size, totalElements: total, totalPages: Math.ceil(total / size) });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' } });
let root: Root, host: HTMLDivElement, auth: AuthContextValue, navigate: ReturnType<typeof useNavigate>, location: ReturnType<typeof useLocation>, unbind: () => void;
let fetcher: ReturnType<typeof vi.fn>, overrides: (url: URL) => Response | Promise<Response> | undefined;
function Probe() { navigate = useNavigate(); location = useLocation(); return null; }
async function render(path = `/teach/courses/${c}/learners`) { await act(async () => root.render(<ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}><MemoryRouter initialEntries={[path]}><Probe /><AppRouter /></MemoryRouter></AuthContext.Provider></ThemeProvider>)); await settle(); }
async function settle() { for (let i = 0; i < 3; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); }
async function go(path: string | number) { await act(async () => typeof path === 'number' ? navigate(path) : navigate(path)); await settle(); }
const text = () => document.body.textContent ?? '';
const button = (label: string, scope: ParentNode = document) => [...scope.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute('aria-label') === label || b.textContent === label)!;
const click = async (label: string, scope: ParentNode = document) => { expect(button(label, scope)).toBeTruthy(); await act(async () => button(label, scope).click()); await settle(); };
const paths = () => fetcher.mock.calls.map(([url]) => new URL(url).pathname);
const assertNoAuthoringGraphReads = () => expect(paths().filter(path => path.endsWith('/skill-graph'))).toEqual([]);
beforeEach(() => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080'); overrides = () => undefined;
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }));
    auth = { user: { id: id(10), displayName: 'Instructor', role: 'Instructor' }, generation: 1, isAuthenticated: true, restoring: false,
        isCurrent: g => auth.isAuthenticated && auth.generation === g, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/teach', consumeReturn: () => '/teach' };
    unbind = bindAuthSession({ capture: () => auth.isAuthenticated ? { generation: auth.generation, accessToken: 'synthetic', expiresAt: performance.now() + 60000 } : null, isCurrent: g => auth.isCurrent(g), invalidate: vi.fn() });
    fetcher = vi.fn(async (value: string) => {
        const url = new URL(value), path = url.pathname, p = Number(url.searchParams.get('page') ?? 0), size = Number(url.searchParams.get('size') ?? 20);
        const custom = overrides(url); if (custom) return custom;
        if (path === '/api/me/notifications/unread-count') return json({ unreadCount: 0 });
        if (path === '/api/instructor/courses') return json(page([{ id: c, title: owned.title, description: owned.description, publicationStatus: 'published' }], p, size));
        if (path === `/api/instructor/courses/${c}`) return json(owned);
        if (path === `/api/courses/${c}/skill-graph`) return json({ courseId: c, skills: [{ id: skill, name: 'Loops', description: null }], prerequisites: [], mappings: [{ lessonId: lesson, skillId: skill }] });
        if (path === `/api/instructor/courses/${c}/learners`) return json(page([learner], p, size));
        if (path === `/api/instructor/courses/${c}/learners/${l}`) return json(learner);
        if (path.endsWith('/mastery-map')) return json(map);
        if (path.endsWith('/recommendations')) return json(page([rec], p, size));
        if (path.endsWith('/attempts')) return json(page([attempt], p, size));
        if (path.endsWith('/result')) return json(result);
        return json({ status: 404, title: 'Not Found', detail: 'Unavailable' }, 404);
    }); vi.stubGlobal('fetch', fetcher);
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); unbind(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); document.body.innerHTML = ''; });
it('activates global Learners and Course-specific Teaching routes with separate ownership', () => {
    for (const path of ['/teach/learners', `/teach/learners/${c}`, `/teach/learners/${c}/${l}`, `/teach/courses/${c}/learners`, `/teach/courses/${c}/learners/${l}`]) {
        expect(isDestinationLive(path, 'Instructor')).toBe(true); expect(isDestinationLive(path, 'Learner')).toBe(false); expect(isDestinationLive(path, 'Administrator')).toBe(false);
        expect(currentSection(path, 'Instructor')).toBe(path.startsWith('/teach/learners') ? '/teach/learners' : '/teach');
    }
    expect(roleNavigation('Instructor').map(n => n.label)).toEqual(['Teaching', 'Grading', 'Learners', 'Catalogue']);
    expect(isDestinationLive(`/teach/courses/${c}/learners/${l}/results/${a}`, 'Instructor')).toBe(false);
});
it('renders the exact five list columns, all zero counts, name fallback and history-marker label from decoded data', async () => {
    await render(); expect(document.querySelectorAll('main h1')).toHaveLength(1); expect(text()).toContain('Name unavailable'); expect(text()).toContain('History marker (unfiltered)'); expect(text()).not.toContain('Latest score');
    const headers = [...document.querySelectorAll('thead th')].map(e => e.textContent); expect(headers.slice(0, 5)).toEqual(['Learner', 'Membership', 'Progress', 'Mastery', 'Latest recommendation']);
    for (const state of ['Unknown', 'Learning', 'Mastered', 'Weak']) expect(text()).toContain(state);
    expect(paths().filter(p => p === `/api/instructor/courses/${c}`)).toHaveLength(1);
    expect(paths().filter(p => p.includes('/learners'))).toEqual([`/api/instructor/courses/${c}/learners`]);
});
it('shares one Course read across list, detail, browser back and forward', async () => {
    await render();
    const link = document.querySelector<HTMLAnchorElement>(`a[href="/teach/courses/${c}/learners/${l}"]`)!;
    expect(link, 'Learner navigation is a native link').not.toBeNull();
    for (const modifier of ['ctrlKey', 'metaKey']) {
        const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, [modifier]: true });
        await act(async () => { link.dispatchEvent(event); });
        expect(event.defaultPrevented).toBe(false); expect(location.pathname).toBe(`/teach/courses/${c}/learners`);
    }
    await act(async () => link.click()); await settle();
    expect(location.pathname).toBe(`/teach/courses/${c}/learners/${l}`); expect(document.querySelector('h1')?.textContent).toBe('Name unavailable');
    await go(-1); expect(document.querySelector('main h1')?.textContent).toBe(owned.title); await go(1); expect(document.querySelector('main h1')?.textContent).toBe('Name unavailable');
    await act(async () => document.querySelector<HTMLAnchorElement>(`main a[href="/teach/courses/${c}/learners"]`)!.click()); await settle();
    expect(location.pathname).toBe(`/teach/courses/${c}/learners`);
    expect(paths().filter(p => p === `/api/instructor/courses/${c}`)).toHaveLength(1);
});
it('direct detail loads the actual shared graph, List equivalent, lesson titles, null evidence and disabled-mode statement', async () => {
    await render(`/teach/courses/${c}/learners/${l}`); expect(paths().filter(p => p === `/api/instructor/courses/${c}`)).toHaveLength(1);
    await click('Mastery Map'); expect(document.querySelector('.react-flow')).toBeTruthy(); expect(text()).toContain('Adaptive mode is off.');
    expect(text()).toContain('Mastery states reflect the latest submitted quiz evidence for each skill.');
    await click('List'); expect(text()).toContain('Loops lesson'); expect(text()).toContain('No quiz evidence'); expect(text()).toContain('Not assessed yet');
});
it('shows the owner result in a labelled dialog without a route, preserves unanswered and retries result failures', async () => {
    await render(`/teach/courses/${c}/learners/${l}`); await click('Results');
    let fail = true; overrides = url => url.pathname.endsWith('/result') && fail ? json({ status: 500, title: 'Error' }, 500) : undefined;
    await click('View result for Production quiz, attempt 1'); const dialog = document.querySelector('[role="dialog"][aria-labelledby]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true'); expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('Attempt result');
    expect(text()).toContain("Couldn't load attempt result"); fail = false;
    await act(async () => button('Try again', dialog).focus());
    await click('Try again', dialog);
    expect(document.activeElement).toBe(dialog.querySelector('[aria-label="Close result"]'));
    expect(dialog.textContent).toContain('Question 3'); expect(dialog.textContent).toContain('Not answered'); expect(dialog.textContent).toContain('Incorrect'); expect(paths().filter(p => p.endsWith('/result'))).toHaveLength(2);
    expect(location.pathname).toBe(`/teach/courses/${c}/learners/${l}`); await click('Close result'); await act(async () => { await new Promise(r => setTimeout(r, 300)); }); expect(document.querySelector('[role="dialog"][aria-labelledby]')).toBeNull();
});
it('preserves code in the owner review and literal multiline selections without exposing other options', async () => {
    const selected = 'a\n    b <em>c</em>';
    overrides = url => url.pathname.endsWith('/result') ? json({ ...result, answers: [{
        ...result.answers[0], prompt: 'Output?\n```python\nprint(1)\n```', options: [selected, 'Other option'], selectedOptions: [true, false],
    }] }) : undefined;
    await render(`/teach/courses/${c}/learners/${l}`);
    await click('Results'); await click('View result for Production quiz, attempt 1');
    const sheet = document.querySelector('[role="dialog"][aria-labelledby]')!;
    expect(sheet.textContent).toContain('Output?');
    expect(sheet.querySelector('pre code')?.textContent).toBe('print(1)');
    expect(sheet.textContent).not.toMatch(/```|Other option|Correct answer:/);
    expect(sheet.querySelector('strong')?.textContent).toBe(selected);
    expect(getComputedStyle(sheet.querySelector('strong')!.parentElement!).whiteSpace).toBe('pre-wrap');
});
it('reaches Attempt 51 and reports a partial final recommendation page as 21, not 40', async () => {
    overrides = url => {
        const p = Number(url.searchParams.get('page') ?? 0);
        if (url.pathname.endsWith('/attempts')) return json(page(p === 2 ? Array.from({ length: 11 }, (_, i) => ({ ...attempt, attemptId: id(200 + i), attemptNumber: 41 + i })) : Array.from({ length: 20 }, (_, i) => ({ ...attempt, attemptId: id(100 + p * 20 + i), attemptNumber: 1 + p * 20 + i })), p, 20, 51));
        if (url.pathname.endsWith('/recommendations')) return json(page(p ? [rec] : Array.from({ length: 20 }, (_, i) => ({ ...rec, id: id(300 + i) })), p, 20, 21));
    };
    await render(`/teach/courses/${c}/learners/${l}`); await click('Results'); await click('Go to page 3'); expect(button('View result for Production quiz, attempt 51')).toBeTruthy(); expect(text()).toContain('of 51 attempts');
    await click('Recommendation history'); await click('Go to page 2'); expect(text()).toContain('Showing 21 of 21 recommendations'); expect(text()).not.toContain('of 40'); expect(text()).toContain('Test-out'); expect(text()).toContain(rec.reason);
});
it('Course 101 is discoverable through server pagination without auto-selecting another Course', async () => {
    overrides = url => url.pathname === '/api/instructor/courses' ? json(page(Number(url.searchParams.get('page')) ? [{ id: id(101), title: 'Course 101', description: 'Description', publicationStatus: 'published' }] : Array.from({ length: 100 }, (_, i) => ({ id: id(1000 + i), title: `Course ${i + 1}`, description: 'Description', publicationStatus: 'published' })), Number(url.searchParams.get('page')), 100, 101)) : undefined;
    await render('/teach/learners'); expect(paths().some(p => p.includes('/learners'))).toBe(false); await click('Go to page 2');
    const select = document.querySelector('[role="combobox"]')!; await act(async () => select.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))); await settle(); expect(text()).toContain('Course 101');
    const pagedCourses = overrides;
    overrides = url => url.pathname === `/api/instructor/courses/${id(101)}` ? json({ ...owned, id: id(101), title: 'Course 101' }) :
        url.pathname === `/api/instructor/courses/${id(101)}/learners` ? json(page([], 0, 20)) : pagedCourses(url);
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(node => node.textContent === 'Course 101')!.click()); await settle();
    expect(location.pathname).toBe(`/teach/learners/${id(101)}`);
    expect(document.querySelector('[role="combobox"]')?.textContent).toBe('Course 101');
    await go(-1); expect(location.pathname).toBe('/teach/learners');
    expect(text()).toContain('Showing 101 of 101 courses');
});
it.each([403, 404])('never substitutes another Course after a direct URL refusal %s', async status => {
    overrides = url => url.pathname === `/api/instructor/courses/${c}` ? json({ status, title: 'Unavailable' }, status) : undefined;
    await render(); expect(paths()).not.toContain('/api/instructor/courses'); expect(paths().some(p => p.includes('/learners'))).toBe(false); expect(text()).not.toContain('Name unavailable');
});
it('hides all personal detail when a paged read reports lost membership and reloads it only deliberately', async () => {
    await render(`/teach/courses/${c}/learners/${l}`);
    overrides = url => url.pathname.endsWith('/recommendations') ? json({ status: 404, title: 'Unavailable' }, 404) : undefined;
    await click('Refresh insights'); expect(text()).toContain('Learner not available'); expect(text()).not.toContain('Name unavailable'); expect(document.querySelector('[role="dialog"][aria-labelledby]')).toBeNull();
});
it.each(['Learner', 'Administrator'] as const)('guards every FE19 route before private reads for %s', async role => {
    auth = { ...auth, user: { ...auth.user!, role } }; await render('/teach/learners');
    for (const path of [`/teach/learners/${c}`, `/teach/learners/${c}/${l}`, `/teach/courses/${c}/learners`, `/teach/courses/${c}/learners/${l}`]) await go(path);
    expect(text()).toContain("You don't have access"); expect(paths().filter(p => p.includes('/instructor/') || p.endsWith('/mastery-map') || p.endsWith('/result'))).toEqual([]);
});

it('course Learners section retains the course while primary Learners intentionally opens the global selector', async () => {
    await render(`/teach/courses/${c}`);
    const sections = document.querySelector('[aria-label="Course editor sections"]')!;
    const learners = sections.querySelector<HTMLAnchorElement>('a[href="/teach/courses/'+c+'/learners"]')!;
    await act(async () => learners.click()); await settle();
    expect(location.pathname).toBe(`/teach/courses/${c}/learners`);
    expect(document.querySelector('main h1')?.textContent).toBe(owned.title);
    expect(learners.getAttribute('aria-current')).toBe('page');
    expect(text()).not.toContain('Choose one of your courses');
    expect(paths().filter(p => p.includes('/learners'))).toEqual([`/api/instructor/courses/${c}/learners`]);
    const global = document.querySelector<HTMLAnchorElement>('header a[href="/teach/learners"]')!;
    await act(async () => global.click()); await settle();
    expect(location.pathname).toBe('/teach/learners');
    expect(text()).toContain('Choose one of your courses');
});

async function chooseCourse(name: string) {
    await act(async () => document.querySelector('[role="combobox"]')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })));
    await settle();
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(node => node.textContent === name)!;
    expect(option).toBeTruthy();
    await act(async () => option.click()); await settle();
}
it('keeps global selection, list, detail and contextual return in Learners with one owned Course read', async () => {
    await render('/teach/learners');
    expect(text()).toContain('Start with a course');
    expect(document.querySelector('[role="combobox"]')?.textContent).toBe('Choose a course');
    expect(paths().some(path => path.includes('/learners'))).toBe(false);
    await chooseCourse(owned.title);
    expect(location.pathname).toBe(`/teach/learners/${c}`);
    expect(document.querySelector('header a[aria-current="page"]')?.getAttribute('href')).toBe('/teach/learners');
    expect(document.querySelector('[aria-label="Course editor sections"]')).toBeNull();
    expect(document.querySelector('[role="combobox"]')?.textContent).toBe(owned.title);
    const link = document.querySelector<HTMLAnchorElement>(`a[href="/teach/learners/${c}/${l}"]`)!;
    expect(link).toBeTruthy();
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
    await act(async () => link.dispatchEvent(event)); expect(event.defaultPrevented).toBe(false);
    await act(async () => link.click()); await settle();
    expect(location.pathname).toBe(`/teach/learners/${c}/${l}`);
    expect(document.querySelector('main h1')?.textContent).toBe('Name unavailable');
    expect(document.querySelector('header a[aria-current="page"]')?.getAttribute('href')).toBe('/teach/learners');
    const back = document.querySelector<HTMLAnchorElement>(`main a[href="/teach/learners/${c}"]`)!;
    expect(back).toBeTruthy(); await act(async () => back.click()); await settle();
    expect(location.pathname).toBe(`/teach/learners/${c}`);
    await go(1); expect(location.pathname).toBe(`/teach/learners/${c}/${l}`);
    await go(-1); expect(document.querySelector('[role="combobox"]')?.textContent).toBe(owned.title);
    expect(paths().filter(path => path === `/api/instructor/courses/${c}`)).toHaveLength(1);
    assertNoAuthoringGraphReads();
    expect(returnPlace(`/teach/learners/${c}/${l}`, 'Instructor')).toMatchObject({ scope: c, lineage: ['insight-learner', 'insight-course', 'insight-entry'] });
});
it('returns to the uppercase-origin global list entry and preserves native forward/back history', async () => {
    const origin = `/teach/learners/${c.toUpperCase()}`;
    await render(origin); const originKey = location.key;
    const link = document.querySelector<HTMLAnchorElement>(`a[href="/teach/learners/${c}/${l}"]`)!;
    expect(link).toBeTruthy(); await act(async () => link.click()); await settle();
    const detail = location.pathname;
    const back = document.querySelector<HTMLAnchorElement>('main header a')!;
    expect(back.getAttribute('href')).toBe(origin);
    await act(async () => back.click()); await settle();
    expect(location.pathname).toBe(origin); expect(location.key).toBe(originKey);
    expect(document.querySelector('[role="combobox"]')?.textContent).toBe(owned.title);
    await go(1); expect(location.pathname).toBe(detail);
    await go(-1); expect(location.key).toBe(originKey);
    expect(paths().filter(path => path === `/api/instructor/courses/${c}`)).toHaveLength(1);
});
it('graph-read oracle permits learner mastery but rejects the actual authoring graph client', async () => {
    await render(`/teach/learners/${c}/${l}`); await click('Mastery Map');
    expect(paths()).toContain(`/api/instructor/courses/${c}/learners/${l}/mastery-map`);
    assertNoAuthoringGraphReads();
    await getOwnedSkillGraph(c);
    expect(paths()).toContain(`/api/courses/${c}/skill-graph`);
    expect(assertNoAuthoringGraphReads).toThrow();
});
it('direct global detail uses its global canonical return and the existing result/map capabilities', async () => {
    await render(`/teach/learners/${c}/${l}`);
    expect(document.querySelector(`main a[href="/teach/learners/${c}"]`)).toBeTruthy();
    expect(paths()).not.toContain('/api/instructor/courses');
    await click('Results'); await click('View result for Production quiz, attempt 1');
    expect(document.querySelector('[role="dialog"][aria-labelledby]')?.textContent).toContain('Not answered');
    expect(location.pathname).toBe(`/teach/learners/${c}/${l}`);
});
it.each([`/teach/learners/bad`, `/teach/learners/${c}/bad`])('rejects malformed global link %s before private reads', async path => {
    await render(path); expect(text()).toContain("We can't open learners from this link.");
    expect(paths().filter(path => path.includes('/instructor/'))).toEqual([]);
});
it.each([403, 404])('keeps the requested global Course on refusal %s without reading personal data', async status => {
    overrides = url => url.pathname === `/api/instructor/courses/${c}` ? json({ status, title: 'Unavailable' }, status) : undefined;
    await render(`/teach/learners/${c}`);
    expect(location.pathname).toBe(`/teach/learners/${c}`);
    expect(document.querySelectorAll('main h1')).toHaveLength(1);
    expect(document.querySelector('main a[href="/teach/learners"]')?.textContent).toBe('Back to learners');
    expect(paths().some(path => path.includes('/learners'))).toBe(false);
    expect(text()).not.toContain('No enrolled learners yet');
    expect(text()).not.toContain('Name unavailable');
});
it('retains the selected Course label outside the current selector page and on direct entry', async () => {
    overrides = url => url.pathname === '/api/instructor/courses' ? json(page([{ id: id(101), title: 'Another course', description: 'Description', publicationStatus: 'published' }], 0, 100)) : undefined;
    await render(`/teach/learners/${c}`);
    expect(document.querySelector('[role="combobox"]')?.textContent).toBe(owned.title);
    expect(text()).toContain('Name unavailable');
    expect(paths().filter(path => path === `/api/instructor/courses/${c}`)).toHaveLength(1);
});
it('switches global Courses without showing a late response from the previous Course', async () => {
    const next = id(11); let release!: (response: Response) => void;
    overrides = url => {
        if (url.pathname === `/api/instructor/courses/${c}/learners`) return new Promise<Response>(resolve => { release = resolve; });
        if (url.pathname === `/api/instructor/courses/${next}`) return json({ ...owned, id: next, title: 'Next course' });
        if (url.pathname === `/api/instructor/courses/${next}/learners`) return json(page([{ ...learner, displayName: 'Next learner' }], 0, 20));
    };
    await render(`/teach/learners/${c}`); expect(release).toBeTypeOf('function');
    await go(`/teach/learners/${next}`); expect(text()).toContain('Next learner');
    await act(async () => release(json(page([{ ...learner, displayName: 'Obsolete learner' }], 0, 20)))); await settle();
    expect(text()).not.toContain('Obsolete learner');
    expect(document.querySelector('[role="combobox"]')?.textContent).toBe('Next course');
});
it('separates no owned Courses, read failure with explicit retry, and no enrolled learners', async () => {
    overrides = url => url.pathname === '/api/instructor/courses' ? json(page([], 0, 100)) : undefined;
    await render('/teach/learners'); expect(text()).toContain("You haven't created a course yet"); expect(text()).not.toContain('Start with a course');
    overrides = url => url.pathname === '/api/instructor/courses' ? json({ status: 500, title: 'Error' }, 500) : undefined;
    await go('/teach'); await go('/teach/learners'); expect(text()).toContain("Couldn't load courses");
    overrides = url => url.pathname.endsWith('/learners') ? json(page([], 0, 20)) : undefined;
    await click('Try again'); await chooseCourse(owned.title); expect(text()).toContain('No enrolled learners yet');
});

it('discards a pending global Course read when the session generation changes', async () => {
    let release!: (response: Response) => void;
    overrides = url => url.pathname === `/api/instructor/courses/${c}` ? new Promise<Response>(resolve => { release = resolve; }) : undefined;
    await render(`/teach/learners/${c}`); expect(release).toBeTypeOf('function');
    auth = { ...auth, generation: 2 };
    overrides = url => url.pathname === '/api/instructor/courses' ? json(page([], 0, 100)) :
        url.pathname === `/api/instructor/courses/${c}` ? json({ ...owned, title: 'New session course' }) : undefined;
    await render(`/teach/learners/${c}`); expect(document.querySelector('[role="combobox"]')?.textContent).toBe('New session course');
    await act(async () => release(json({ ...owned, title: 'Ended session course' }))); await settle();
    expect(document.querySelector('[role="combobox"]')?.textContent).toBe('New session course');
    expect(text()).not.toContain('Ended session course');
});

it.each([403, 404])('keeps one page heading and hides global learners after a list refusal %s', async status => {
    overrides = url => url.pathname === `/api/instructor/courses/${c}/learners` ? json({ status, title: 'Unavailable' }, status) : undefined;
    await render(`/teach/learners/${c}`);
    expect(document.querySelectorAll('main h1')).toHaveLength(1);
    expect(text()).toContain('Learners not available'); expect(text()).not.toContain('Name unavailable');
});

it('restores Course pagination against current server bounds without a false empty state', async () => {
    let shrunk = false, release!: (response: Response) => void;
    const summary = { id: c, title: owned.title, description: owned.description, publicationStatus: 'published' };
    overrides = url => {
        if (url.pathname !== '/api/instructor/courses') return;
        const p = Number(url.searchParams.get('page') ?? 0), size = Number(url.searchParams.get('size') ?? 100);
        if (shrunk) return p ? json(page([], p, size, 1)) : new Promise<Response>(resolve => { release = resolve; });
        return json(page(p ? [summary] : Array.from({ length: 100 }, (_, i) => ({ ...summary, id: id(1000 + i) })), p, size, 101));
    };
    await render('/teach/learners'); await click('Go to page 2'); expect(text()).toContain('Showing 101 of 101 courses');
    await go('/courses'); shrunk = true; await go(-1);
    expect(release).toBeTypeOf('function'); expect(text()).toContain('Loading your courses');
    expect(text()).not.toContain("You haven't created a course yet"); expect(text()).not.toContain('Showing 101');
    await act(async () => release(json(page([summary], 0, 100, 1)))); await settle();
    expect(text()).toContain('Showing 1 of 1 course');
    const requested = fetcher.mock.calls.map(([value]) => new URL(value)).filter(url => url.pathname === '/api/instructor/courses').map(url => url.searchParams.get('page'));
    expect(requested).toEqual(['0', '1', '1', '0']);
});
