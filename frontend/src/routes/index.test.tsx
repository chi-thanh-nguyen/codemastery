// @vitest-environment jsdom
import { act, StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import type { ReactNode } from 'react';
import { BrowserRouter, matchRoutes, MemoryRouter, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router';
import { currentSection, isDestinationLive, notificationsAvailable, returnPlace, roleNavigation, roleStartPath, ROUTE_PATHS, searchTags, WORKSPACE_ROUTES } from './routePaths';
import * as searchMetadata from './routePaths';
import { NavigationHistoryProvider, useEntryScroll, useEntryState, useReturnTo } from '../shared/hooks/useNavigationHistory';
import { PageHeader, PageSearchMetadata } from '../shared/components/PageHeader';
import { AssignmentDetailPage } from '../features/assessment/pages/AssignmentDetailPage';
import { MarkdownRenderer } from '../shared/components/MarkdownRenderer';
import type { Crumb } from '../shared/components/PageHeader';
import type { UserRole } from '../features/auth/types/authTypes';
import { ProtectedRoute } from './guards/ProtectedRoute';
import type { RouteObject } from 'react-router';
import type { NavigateFunction } from 'react-router';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRouter } from './index';
import { ShellNavigationContext, useNavigationGuard, useShellNavigationRegistry } from '../layouts/DashboardLayout';
import type { NavigationGuard } from '../layouts/DashboardLayout';
import { AuthProvider } from '../app/providers/AuthProvider';
import type { AuthContextValue } from '../app/providers/AuthProvider';
import { useAuth } from '../features/auth/hooks/useAuth';
import { appTheme } from '../app/theme/theme';
import App from '../app/App';
import { request } from '../shared/api/httpClient';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root, host: HTMLDivElement, auth: AuthContextValue, navigate: NavigateFunction, fetcher: ReturnType<typeof vi.fn>;
const id = '00000000-0000-4000-8000-000000000001';
const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
function loginResponse(name = 'Person A', role = 'Learner') {
    const iat = Math.floor(Date.now() / 1000);
    return { accessToken: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id, iss: 'codemastery', aud: 'codemastery-api', sid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', iat, exp: iat + 900 })}.${'A'.repeat(43)}`, tokenType: 'Bearer', expiresIn: 900, user: { id, displayName: name, role } };
}
const course = { id, title: 'Course details', description: 'Programming foundations', instructorId: id, instructorDisplayName: 'Instructor Demo' };
const page = { content: [course], page: 0, size: 20, totalElements: 1, totalPages: 1 };
const detail = { ...course, prerequisiteDescription: null, syllabus: [] };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
const adminUser = { userId: '00000000-0000-4000-8000-000000000002', displayName: 'Server directory row', email: 'directory@example.test', role: 'Learner', accountStatus: 'active' };
const adminUsersPage = { content: [adminUser], page: 0, size: 20, totalElements: 1, totalPages: 1 };
function Probe() { auth = useAuth(); navigate = useNavigate(); return null; }
beforeEach(() => {
    // The lazy landing illustration may mount during any direct-entry test, independently of import timing.
    vi.stubGlobal('ResizeObserver', ResizeObserverStub);
    vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-25T10:00:00Z')); vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080');
    fetcher = vi.fn((url: string, _init?: RequestInit) => {
        const pathname = new URL(url).pathname;
        if (pathname === '/api/admin/metrics/courses') return Promise.resolve(json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
        if (pathname === '/api/admin/users') return Promise.resolve(json(adminUsersPage));
        if (pathname === '/api/me/notifications/unread-count') return Promise.resolve(json({ unreadCount: 0 }));
        if (pathname === '/api/me/notifications') return Promise.resolve(json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
        if (pathname === '/api/instructor/courses') return Promise.resolve(json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
        return Promise.resolve(json(pathname.startsWith('/api/courses/') ? detail : page));
    });
    vi.stubGlobal('fetch', fetcher);
    window.history.replaceState(null, '', '/'); localStorage.clear(); sessionStorage.clear(); host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); window.history.replaceState(null, '', '/'); vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });
async function mount(path = '/', preview?: ReactNode) {
    window.history.replaceState(null, '', path); await act(async () => root.render(<ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider><Probe /><AppRouter preview={preview} /></AuthProvider></BrowserRouter></ThemeProvider>));
}
async function go(path: string) { await act(async () => navigate(path)); }
async function login(name = 'Person A', role = 'Learner') { fetcher.mockResolvedValueOnce(json(loginResponse(name, role))); await act(async () => { await auth.login({ email: 'learner@example.com', password: 'synthetic' }); }); }
async function change(name: string, value: string) {
    const input = host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
}
async function formLogin(name = 'Person A', role = 'Learner') {
    await change('email', 'learner@example.com'); await change('password', 'synthetic'); fetcher.mockResolvedValueOnce(json(loginResponse(name, role)));
    await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
}
async function click(text: string) {
    const node = [...host.querySelectorAll<HTMLElement>('button,a')].find((element) => element.textContent === text)!; expect(node).toBeTruthy(); await act(async () => node.click());
}
async function openAccountMenu() {
    const button = host.querySelector<HTMLButtonElement>('header [aria-label^="Account menu"]')!; expect(button).toBeTruthy(); await act(async () => button.click());
    return document.querySelector<HTMLElement>('[role="menu"]')!;
}
async function signOutFromMenu() {
    const menu = await openAccountMenu();
    const item = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((node) => node.textContent === 'Sign out')!; expect(item).toBeTruthy(); await act(async () => item.click());
}
describe('real declarative routing and Profile', () => {
    it.each([['learn', "Couldn't load course"], [`lessons/${id}`, "Couldn't load lesson"]])('focuses the primary error heading when the %s route fails to load', async (suffix, title) => {
        await mount('/login'); await login();
        fetcher.mockImplementation((url: string) => Promise.resolve(json(new URL(url).pathname === '/api/me/notifications/unread-count' ? { unreadCount: 0 } : {}, 500)));
        await go(`/courses/${id}/${suffix}`);
        const heading = host.querySelector('main h1');
        expect(heading?.textContent).toBe(title);
        expect(host.querySelectorAll('main h1')).toHaveLength(1);
        expect(heading?.closest('[role="alert"]')).not.toBeNull();
        expect(document.activeElement).toBe(heading);
    });
    it.each([['/login', 'email'], ['/login', 'password'], ['/register', 'displayName'], ['/register', 'email'], ['/register', 'password'], ['/register', 'confirmPassword']])('blurs %s %s while connected before Back removes its form', async (path, name) => {
        vi.useRealTimers(); await mount('/courses'); await go(path);
        expect(document.activeElement).toBe(host.querySelector('main h1'));
        const input = host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
        const blurredWhileConnected: boolean[] = [];
        input.addEventListener('blur', () => blurredWhileConnected.push(input.isConnected));
        await act(async () => input.focus());
        async function travel(action: () => void) { await act(async () => { const popped = new Promise<void>((done) => window.addEventListener('popstate', () => done(), { once: true })); action(); await popped; }); }
        await travel(() => window.history.back());
        expect(blurredWhileConnected).toEqual([true]); expect(location.pathname).toBe('/courses');
        expect(document.activeElement).toBe(host.querySelector('main h1'));
        await travel(() => window.history.forward());
        expect(location.pathname).toBe(path); expect(document.activeElement).toBe(host.querySelector('main h1'));
        const restored = host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
        restored.addEventListener('blur', () => blurredWhileConnected.push(restored.isConnected));
        await act(async () => restored.focus()); await go('/courses');
        expect(blurredWhileConnected).toEqual([true, true]);
    });
    it.each(['/login', '/register'])('blurs a focused password on pagehide without changing %s form contents', async (path) => {
        await mount(path); await change('password', 'Local sample password');
        const input = host.querySelector<HTMLInputElement>('input[name="password"]')!;
        const blur = vi.fn(); input.addEventListener('blur', blur);
        await act(async () => input.focus());
        await act(async () => window.dispatchEvent(new Event('pagehide')));
        expect(blur).toHaveBeenCalledTimes(1); expect(input.isConnected).toBe(true);
        expect(input.value).toBe('Local sample password'); expect(document.activeElement).not.toBe(input);
        expect(fetcher).not.toHaveBeenCalled();
    });
    it.each([['/', '/', 'Learn programming at the pace of what you actually know.'], ['/login', '/login', 'Sign in'], ['/register', '/register', 'Create account'], ['/courses', '/courses', 'Course catalogue'], ['/courses/course-one', '/courses/course-one', 'Course details'], ['/missing', '/missing', 'Page not found']])('direct entry %s', async (path, finalPath, title) => {
        await mount(path); expect(location.pathname).toBe(finalPath); expect(host.querySelector('main h1')?.textContent).toBe(title); expect(fetcher.mock.calls.every(([url]) => new URL(url).pathname.startsWith('/api/courses'))).toBe(true); expect(document.activeElement).toBe(host.querySelector('main h1'));
    });
    it('anonymous /profile never mounts personal fields and replaces with login', async () => {
        const seen: string[] = [], observer = new MutationObserver(() => seen.push(host.textContent ?? '')); observer.observe(host, { subtree: true, childList: true });
        await mount('/profile'); observer.disconnect(); expect(location.pathname).toBe('/login'); expect(host.querySelector('dl')).toBeNull(); expect(seen.every((text) => !text.includes('Person A'))).toBe(true); expect(fetcher).not.toHaveBeenCalled();
    });
    it('consumes literal Profile return once, ignoring query/fragment/history redirect payloads', async () => {
        await mount('/profile?returnTo=https://outside.test#secret'); window.history.replaceState({ returnTo: 'https://outside.test' }, '', '/login?returnTo=//outside.test');
        await formLogin(); expect(location.pathname).toBe('/profile'); expect(location.search + location.hash).toBe(''); // Consumed once: a second read falls back to the Learner's start page, never /profile again.
        expect(auth.consumeReturn()).toBe('/home'); expect(host.querySelector('dl')?.textContent).toContain('Person A');
    });
    // CT16.routes: Learner starts at /home, Instructor at /teach once Teaching home is routed, Administrator at /admin.
    it.each([['Learner', '/home'], ['Instructor', '/teach'], ['Administrator', '/admin']])('login sends a %s to %s for arbitrary supplied return targets', async (role, start) => {
        await mount('/login?returnTo=/api/secrets'); await formLogin('Person A', role); expect(location.pathname).toBe(start); expect(location.search + location.hash).toBe('');
    });
    it.each(['Learner', 'Instructor', 'Administrator'])('shows exactly the validated three fields for %s without any Profile request', async (role) => {
        await mount('/courses'); await login('Person A', role); await go('/profile');
        expect([...host.querySelectorAll('dt')].map((node) => node.textContent)).toEqual(['Display name', 'Role', 'User ID']);
        expect([...host.querySelectorAll('dd')].map((node) => node.textContent)).toEqual(['Person A', role, id]); expect(host.querySelector('form')).toBeNull();
        expect(host.textContent).not.toMatch(/email|permissions|password|accessToken/i);
        const menu = await openAccountMenu(); expect(menu.querySelectorAll('a[href="/profile"]')).toHaveLength(1);
        await act(async () => menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
        expect(fetcher.mock.calls.filter(([url]) => new URL(url).pathname === '/api/auth/login')).toHaveLength(1); expect(host.textContent).not.toMatch(/email|permissions|password|accessToken/i);
    });
    it('renders hostile display names as plain text and preserves snapshot after leaving Profile', async () => {
        await mount('/courses'); await login('<img src=x onerror=alert(1)>'); await go('/profile');
        const displayName = host.querySelectorAll('dd')[0]!;
        expect(displayName.textContent).toBe('<img src=x onerror=alert(1)>'); expect(displayName.children).toHaveLength(0);
        expect(host.querySelector('img[src="x"], [onerror]')).toBeNull();
        expect([...host.querySelectorAll('img')].every((image) => image.getAttribute('src') === '/favicon.svg')).toBe(true);
        await go('/courses'); expect(auth.isAuthenticated).toBe(true); await go('/profile'); expect(fetcher.mock.calls.filter(([url]) => new URL(url).pathname === '/api/auth/login')).toHaveLength(1);
    });
    it('successful same-UUID replacement removes A and renders only B without stealing focus', async () => {
        await mount('/courses'); await login(); await go('/profile'); const link = host.querySelector<HTMLAnchorElement>('a[href="/courses"]')!; link.focus();
        await login('Person B', 'Administrator'); expect(host.textContent).not.toContain('Person A'); expect(host.querySelector('dl')?.textContent).toContain('Person B'); expect(host.querySelector('dl')?.textContent).toContain('Administrator'); expect(document.activeElement).toBe(link);
    });
    it('explicit logout clears Profile, does not re-arm return, and deliberate revisit can set it', async () => {
        await mount('/courses'); await login(); await go('/profile'); await act(async () => auth.logout()); expect(location.pathname).toBe('/login'); expect(host.textContent).not.toContain('Person A');
        await formLogin('Person B'); expect(location.pathname).toBe('/home'); await signOutFromMenu(); expect(location.pathname).toBe('/login'); await go('/profile'); await formLogin('Person C'); expect(location.pathname).toBe('/profile'); expect(host.textContent).not.toContain('Person B');
    });
    it.each(['timer', 'pageshow'])('expiry via %s removes active Profile before redirect', async (mode) => {
        await mount('/courses'); await login(); await go('/profile');
        if (mode === 'timer') await act(async () => vi.advanceTimersByTime(900000)); else { vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 900000); await act(async () => window.dispatchEvent(new Event('pageshow'))); }
        expect(location.pathname).toBe('/login'); expect(host.querySelector('dl')).toBeNull(); expect(host.textContent).not.toContain('Person A'); await formLogin('Person B'); expect(location.pathname).toBe('/profile');
    });
    it('eligible current 401 removes Profile; public 401 does not remove it', async () => {
        await mount('/courses'); await login(); await go('/profile'); fetcher.mockResolvedValueOnce(json(null, 401)); await act(async () => { await expect(auth.login({ email: 'learner@example.com', password: 'wrong' })).rejects.toMatchObject({ status: 401 }); }); expect(host.querySelector('dl')?.textContent).toContain('Person A');
        fetcher.mockResolvedValueOnce(json(null, 401)); await act(async () => { await expect(request('/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: (value) => value })).rejects.toMatchObject({ status: 401 }); }); expect(location.pathname).toBe('/login'); expect(host.querySelector('dl')).toBeNull();
    });
    it('fresh document/provider loses memory session and return intent', async () => {
        await mount('/courses'); await login(); await go('/profile'); await act(async () => root.unmount()); root = createRoot(host); await mount('/profile'); expect(auth.user).toBeNull(); expect(location.pathname).toBe('/login'); expect(host.querySelector('dl')).toBeNull(); expect(localStorage.length + sessionStorage.length).toBe(0);
    });
    it('browser history back/forward updates routes and guard after logout within jsdom', async () => {
        vi.useRealTimers(); await mount('/courses'); await login(); await go('/profile'); await go('/courses/one');
        async function travel(action: () => void) { await act(async () => { const popped = new Promise<void>((done) => window.addEventListener('popstate', () => done(), { once: true })); action(); await popped; }); }
        await travel(() => window.history.back()); expect(location.pathname).toBe('/profile'); expect(host.querySelector('dl')).not.toBeNull(); await travel(() => window.history.forward()); expect(location.pathname).toBe('/courses/one'); await act(async () => auth.logout()); await travel(() => window.history.back()); expect(location.pathname).toBe('/login'); expect(host.querySelector('dl')).toBeNull();
    });
    it('ADR014: a reload of a protected route waits for the refresh cookie instead of redirecting', async () => {
        let resolve!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>((done) => { resolve = done; }));
        window.history.replaceState(null, '', '/profile');
        await act(async () => root.render(<App />));
        expect(location.pathname).toBe('/profile'); expect(host.textContent).toContain('Restoring your session…');
        expect(host.textContent).not.toContain('Sign in');
        expect(new URL(fetcher.mock.calls[0][0]).pathname).toBe('/api/auth/refresh');
        await act(async () => resolve(json(loginResponse('Person A'))));
        expect(location.pathname).toBe('/profile'); expect(host.querySelector('dl')?.textContent).toContain('Person A');
    });
    it('ADR014: a refused restore sends a protected reload to Sign in without a session-ended notice', async () => {
        fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'Authentication failed.', instance: '/api/auth/refresh' }), { status: 401, headers: { 'Content-Type': 'application/problem+json' } }));
        window.history.replaceState(null, '', '/profile');
        await act(async () => root.render(<App />));
        expect(location.pathname).toBe('/login'); expect(host.textContent).not.toContain('Your session ended');
    });
    it('composes the actual public catalogue/detail with current Auth navigation', async () => {
        // The Catalogue back link returns by a real history step (popstate), which jsdom delivers on a real timer.
        vi.useRealTimers(); window.history.replaceState(null, '', '/courses');
        await act(async () => root.render(<App />));
        expect(location.pathname).toBe('/courses'); expect(host.textContent).toContain('Course catalogue');
        await act(async () => host.querySelector<HTMLAnchorElement>('a[data-tile-link]')!.click()); expect(location.pathname).toBe(`/courses/${id}`); expect(host.querySelector('h1')?.textContent).toBe('Course details');
        expect(host.querySelector('header nav [aria-current="page"]')?.textContent).toBe('Catalogue');
        const back = [...host.querySelectorAll<HTMLAnchorElement>('main a')].find((link) => link.textContent === 'Catalogue')!;
        const entries = history.length;
        await act(async () => { const popped = new Promise<void>((done) => window.addEventListener('popstate', () => done(), { once: true })); back.click(); await popped; });
        expect(location.pathname).toBe('/courses'); expect(history.length).toBe(entries);
        expect(fetcher.mock.calls.every(([, init]) => !new Headers((init as RequestInit).headers).has('Authorization'))).toBe(true);
        await click('Sign in'); expect(location.pathname).toBe('/login'); expect(host.querySelector('h1')?.textContent).toBe('Sign in');
    });

});


it.each(['Instructor', 'Administrator'])('denies %s before mounting My Courses or issuing private requests', async (role) => {
    await mount('/courses'); await login('Role test', role); await go('/my-courses');
    expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page");
    expect(host.textContent).toContain('This page is for learners.');
    expect(fetcher.mock.calls.filter(([url]) => new URL(url).pathname === '/api/me/courses')).toHaveLength(0);
    expect(host.querySelector('header a[href="/my-courses"]')).toBeNull();
});
it('mounts real learner My Courses with authenticated transport and removes it at expiry', async () => {
    await mount('/courses'); await login();
    fetcher.mockImplementation((url: string) => Promise.resolve(json(new URL(url).pathname === '/api/me/courses' ? { ...page, content: [], totalElements: 0, totalPages: 0 } : page)));
    await go('/my-courses'); expect(host.querySelector('main h1')?.textContent).toBe('My courses'); expect(host.textContent).toContain("You haven't joined a course yet");
    expect(host.querySelector('header nav [aria-current="page"]')?.textContent).toBe('My courses');
    const [, init] = fetcher.mock.calls.find(([url]) => new URL(url).pathname === '/api/me/courses')!;
    expect(init.headers.has('Authorization')).toBe(true);
    await act(async () => vi.advanceTimersByTime(900000)); expect(location.pathname).toBe('/login'); expect(host.textContent).not.toContain('My courses');
});

const membershipPage = (status: 'active' | 'left' = 'active') => ({ ...page, content: [{ ...course, title: 'Active course', status }] });
class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
it('retains header observation while the same-role workspace changes only its query', async () => {
    const observers: { targets: Element[]; disconnected: boolean }[] = [];
    vi.stubGlobal('ResizeObserver', class {
        record = { targets: [] as Element[], disconnected: false };
        constructor() { observers.push(this.record); }
        observe(target: Element) { this.record.targets.push(target); }
        unobserve() {}
        disconnect() { this.record.disconnected = true; }
    });
    await mount('/courses'); await login('Instructor', 'Instructor'); await go('/teach/grading');
    const header = host.querySelector('header[data-sticky-header]')!;
    const headerObservers = () => observers.filter(observer => observer.targets.includes(header));
    const original = headerObservers().filter(observer => !observer.disconnected), count = headerObservers().length;
    expect(original.length).toBeGreaterThan(0);
    await go(`/teach/grading?courseId=${id}`); await go('/teach/grading');
    expect(host.querySelector('header[data-sticky-header]')).toBe(header);
    expect(headerObservers()).toHaveLength(count);
    expect(original.every(observer => !observer.disconnected)).toBe(true);
    expect(host.querySelector('header a[aria-current="page"]')?.getAttribute('href')).toBe('/teach/grading');
});
it('serves the public landing page at / with public navigation and no request', async () => {
    vi.stubGlobal('ResizeObserver', ResizeObserverStub); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
    await mount('/');
    await act(async () => { await import('../features/mastery/components/ExampleMasteryMap'); });
    expect(host.querySelector('main h1')?.textContent).toBe('Learn programming at the pace of what you actually know.');
    expect(host.querySelector('header nav')).toBeNull();
    expect(host.querySelector('main a[href="/courses"]')?.textContent).toBe('Browse courses');
    expect(host.querySelector('header a[href="/login"]')?.textContent).toBe('Sign in');
    expect(host.querySelector('header a[href="/register"]')?.textContent).toBe('Create account');
    expect(host.querySelector('a[href="#main-content"]')?.textContent).toBe('Skip to main content');
    expect(host.querySelector('h2')?.textContent).toBe('Mastery Map');
    expect(host.textContent).not.toContain('Illustration · not learner data');
    expect(host.textContent).not.toContain('Mastery follows submitted quiz evidence, not lesson completion.');
    expect(host.textContent).not.toContain('Illustrative quiz journey');
    expect(host.textContent).toContain('Conditionals');
    expect(fetcher).not.toHaveBeenCalled();
    await click('Browse courses'); expect(location.pathname).toBe('/courses');
    expect(host.querySelector('header a[aria-label="CodeMastery home"]')?.getAttribute('href')).toBe('/');
});
it.each([['Learner', '/home'], ['Instructor', '/teach'], ['Administrator', '/admin']])('sends a signed-in %s from / to %s and points the logo there', async (role, start) => {
    fetcher.mockImplementation((url: string) => {
        const pathname = new URL(url).pathname;
        if (pathname === '/api/me/courses') return Promise.resolve(json(membershipPage()));
        if (pathname === '/api/me/notifications/unread-count') return Promise.resolve(json({ unreadCount: 0 }));
        if (pathname === '/api/me/notifications') return Promise.resolve(json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
        if (pathname === '/api/instructor/courses') return Promise.resolve(json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
        return Promise.resolve(json(page));
    });
    await mount('/courses'); await login('Role test', role); await go('/');
    expect(location.pathname).toBe(start);
    expect(host.querySelector('header a[aria-label="CodeMastery home"]')?.getAttribute('href')).toBe(start);
});
it('keeps active memberships visible while independently rendering approved FE33 empty states', async () => {
    fetcher.mockImplementation((url: string) => {
        const path = new URL(url).pathname;
        if (path === '/api/me/resume') return Promise.resolve(json({ position: null }));
        if (path === '/api/me/recommendations') return Promise.resolve(json({ ...page, content: [], totalElements: 0, totalPages: 0 }));
        if (path === '/api/me/course-progress') return Promise.resolve(json({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 }));
        return Promise.resolve(json(path === '/api/me/courses' ? membershipPage() : page));
    });
    await mount('/courses'); await login();
    expect([...host.querySelectorAll('header nav a')].map((link) => link.textContent)).toEqual(['Home', 'Catalogue', 'My courses']);
    await go('/home');
    expect(host.querySelector('main h1')?.textContent).toBe('Welcome back, Person A');
    expect(host.querySelector('header nav [aria-current="page"]')?.textContent).toBe('Home');
    const call = fetcher.mock.calls.find(([url]) => new URL(url).pathname === '/api/me/courses')!;
    expect(new URL(call[0]).searchParams.get('status')).toBe('active'); expect(call[1].headers.has('Authorization')).toBe(true);
    const list = host.querySelector('ul[aria-label="Your active courses"]')!;
    expect(list.textContent).toContain('Active course'); expect(list.textContent).toContain('Instructor · Instructor Demo');
    expect(list.querySelector('a')?.getAttribute('href')).toBe(`/courses/${id}`);
    // Null resume is omitted, a successful null recommendation page has the specified empty slot.
    expect(host.textContent).not.toMatch(/Continue learning|lessons ·|Resume/);
    expect(host.textContent).toContain('No current recommendations.');
    expect(host.textContent).toContain('Your courses changed');
    expect(fetcher.mock.calls.every(([url]) => ['/api/auth/login', '/api/courses', '/api/me/courses', '/api/me/course-progress', '/api/me/resume', '/api/me/recommendations', '/api/me/notifications/unread-count', '/api/me/up-next/deadlines', '/api/me/up-next/results', '/api/me/up-next/replies'].includes(new URL(url).pathname))).toBe(true);
});
it('links "See all N active courses" to My courses filtered by Active, which reads ?status= and keeps Joined as the default', async () => {
    // 25 active memberships: Home lists the first 20 and links to the rest.
    const statusOf = (url: string) => new URL(url).searchParams.get('status');
    fetcher.mockImplementation((url: string) => Promise.resolve(json(new URL(url).pathname === '/api/me/courses'
        ? { ...membershipPage(), content: Array.from({ length: 20 }, (_, i) => ({ ...membershipPage().content[0], id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}` })), totalElements: statusOf(url) === 'active' ? 25 : 28, totalPages: 2 } : page)));
    await mount('/courses'); await login(); await go('/home');
    const more = [...host.querySelectorAll<HTMLAnchorElement>('main a')].find((link) => link.textContent === 'See all 25 active courses in My courses')!;
    expect(more.getAttribute('href')).toBe('/my-courses?status=active');
    fetcher.mockClear(); await act(async () => more.click());
    expect(location.pathname + location.search).toBe('/my-courses?status=active');
    const lastStatus = () => statusOf(fetcher.mock.calls.filter(([url]) => new URL(url).pathname === '/api/me/courses').at(-1)![0]);
    const pressed = () => host.querySelector('[aria-label="Membership status"] [aria-pressed="true"]')?.textContent;
    expect(lastStatus()).toBe('active'); expect(pressed()).toBe('Active'); expect(host.textContent).toContain('25 courses');
    // Choosing a filter updates the URL; Joined removes the parameter again.
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Membership status"] button')].find((b) => b.textContent === 'Completed')!.click());
    expect(location.search).toBe('?status=completed'); expect(lastStatus()).toBe('completed');
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Membership status"] button')].find((b) => b.textContent === 'Joined')!.click());
    expect(location.search).toBe(''); expect(lastStatus()).toBe('joined');
    // No or unknown values fall back to Joined.
    for (const search of ['', '?status=none', '?status=ACTIVE', '?status=']) {
        // Arrive fresh each time (from the catalogue), as a link or typed URL would.
        await go('/courses'); fetcher.mockClear(); await go(`/my-courses${search}`);
        expect(lastStatus(), search).toBe('joined'); expect(pressed(), search).toBe('Joined');
    }
});
it('guards Learner home: anonymous visitors sign in, other roles are denied without a request', async () => {
    await mount('/home'); expect(location.pathname).toBe('/login');
    await mount('/courses'); await login('Teacher', 'Instructor'); await go('/home');
    expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page");
    expect(fetcher.mock.calls.filter(([url]) => new URL(url).pathname === '/api/me/courses')).toHaveLength(0);
});
it('says the session ended on the sign-in page after expiry, once, but not after signing out', async () => {
    await mount('/courses'); await login(); await go('/profile');
    await act(async () => vi.advanceTimersByTime(900000));
    expect(location.pathname).toBe('/login');
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Your session ended. Sign in again to continue.');
    await go('/courses'); await go('/login');
    expect(host.textContent).not.toContain('Your session ended');
    await go('/courses'); await login(); await signOutFromMenu();
    expect(location.pathname).toBe('/login'); expect(host.textContent).not.toContain('Your session ended');
});
it('shows Learner home empty and retryable error states', async () => {
    let fail = true;
    fetcher.mockImplementation((url: string) => {
        if (new URL(url).pathname !== '/api/me/courses') return Promise.resolve(json(page));
        return Promise.resolve(fail ? json({ type: 'about:blank', title: 'Internal Server Error', status: 500, detail: 'Unavailable.', instance: '/api/me/courses' }, 500)
            : json({ ...page, content: [], totalElements: 0, totalPages: 0 }));
    });
    await mount('/courses'); await login(); await go('/home');
    expect(host.textContent).toContain("Couldn't load your courses");
    fail = false; const courses = host.querySelector('[aria-labelledby="home-courses"]')!;
    await act(async () => [...courses.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === 'Try again')!.click());
    expect(host.textContent).toContain("You haven't joined a course yet"); expect(host.querySelector('a[href="/courses"]')?.textContent).toBeTruthy();
});
describe('FE34 theme preference across routes and the session', () => {
    const desktopMedia = (media: string) => ({ matches: media.includes('min-width:900px'), media, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined });
    const unauthorized = () => new Response(JSON.stringify({ type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'Authentication failed.', instance: '/api/auth/refresh' }), { status: 401, headers: { 'Content-Type': 'application/problem+json' } });
    const themeButton = () => host.querySelector<HTMLButtonElement>('button[aria-label^="Theme:"]');
    async function chooseTheme(label: 'System' | 'Light' | 'Dark') {
        await act(async () => themeButton()!.click());
        const item = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((node) => node.textContent?.startsWith(label))!;
        await act(async () => item.click());
        await act(async () => { document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    }
    const themeTraffic = () => fetcher.mock.calls.filter(([url, init]) => /theme/i.test(String(url)) || /theme/i.test(String((init as RequestInit | undefined)?.body ?? '')));
    it('renders the Theme control in the stored scheme while the ADR014 restore runs', async () => {
        vi.stubGlobal('matchMedia', desktopMedia);
        localStorage.setItem('codemastery.theme', 'dark');
        let resolve!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>((done) => { resolve = done; }));
        window.history.replaceState(null, '', '/profile');
        await act(async () => root.render(<App />));
        expect(host.textContent).toContain('Restoring your session…');
        expect(document.documentElement.dataset.colorScheme).toBe('dark');
        expect(host.querySelectorAll('button[aria-label^="Theme:"]')).toHaveLength(1);
        expect(themeButton()?.getAttribute('aria-label')).toBe('Theme: Dark');
        expect(host.textContent).not.toContain('Sign in');
        await act(async () => resolve(unauthorized()));
        expect(location.pathname).toBe('/login');
        expect(document.documentElement.dataset.colorScheme).toBe('dark');
    });
    it.each([['desktop', true], ['mobile', false]])('keeps one Theme control on the landing page while the restore runs (%s), then exactly one after it', async (_name, desktop) => {
        if (desktop) vi.stubGlobal('matchMedia', desktopMedia);
        vi.stubGlobal('ResizeObserver', class { observe() { /* test double */ } unobserve() { /* test double */ } disconnect() { /* test double */ } });
        localStorage.setItem('codemastery.theme', 'dark');
        let resolve!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>((done) => { resolve = done; }));
        window.history.replaceState(null, '', '/');
        await act(async () => root.render(<App />));
        expect([...host.querySelectorAll('[role="status"]')].map((node) => node.textContent)).toContain('Restoring your session…');
        expect(host.querySelectorAll('button[aria-label^="Theme:"]')).toHaveLength(1);
        expect(themeButton()?.getAttribute('aria-label')).toBe('Theme: Dark');
        expect(document.documentElement.dataset.colorScheme).toBe('dark');
        expect(host.textContent).not.toContain('Sign in'); expect(host.textContent).not.toContain('Create account');
        await chooseTheme('Light'); // usable during the restore, without touching the session
        expect(fetcher).toHaveBeenCalledTimes(1);
        await act(async () => resolve(unauthorized()));
        expect(location.pathname).toBe('/');
        expect(host.querySelector('h1')?.textContent).toBe('Learn programming at the pace of what you actually know.');
        expect(host.querySelectorAll('button[aria-label^="Theme:"]')).toHaveLength(1);
        expect(themeButton()?.getAttribute('aria-label')).toBe('Theme: Light');
        expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('keeps landing utilities in DOM and tab order without duplicate Catalogue navigation (D21-4)', async () => {
        vi.stubGlobal('matchMedia', desktopMedia);
        vi.stubGlobal('ResizeObserver', class { observe() { /* test double */ } unobserve() { /* test double */ } disconnect() { /* test double */ } });
        fetcher.mockResolvedValueOnce(unauthorized());
        window.history.replaceState(null, '', '/');
        await act(async () => root.render(<App />));
        const header = host.querySelector('header')!;
        expect([...header.querySelectorAll('a, button')].map((node) => node.getAttribute('aria-label')?.startsWith('Theme:') ? 'Theme' : node.textContent))
            .toEqual(['Theme', 'Sign in', 'Create account']);
    });
    it('keeps "Create account" out of the mobile drawer while the restore runs, with the drawer Theme control still there (F2)', async () => {
        vi.stubGlobal('ResizeObserver', class { observe() { /* test double */ } unobserve() { /* test double */ } disconnect() { /* test double */ } });
        let resolve!: (response: Response) => void;
        const held = new Promise<Response>((done) => { resolve = done; });
        fetcher.mockImplementation((url: string) => new URL(url).pathname === '/api/auth/refresh' ? held : Promise.resolve(json(page)));
        window.history.replaceState(null, '', '/courses');
        await act(async () => root.render(<App />));
        const drawer = async () => {
            const toggle = host.querySelector<HTMLButtonElement>('button[aria-label="Toggle navigation"]')!;
            if (toggle.getAttribute('aria-expanded') !== 'true') await act(async () => toggle.click());
            return document.querySelector<HTMLElement>('.MuiDrawer-paper')!;
        };
        const createAccount = (scope: ParentNode) => [...scope.querySelectorAll('a, button')].filter((node) => node.textContent === 'Create account');
        const during = await drawer();
        expect(during.querySelector('[role="radiogroup"][aria-labelledby]')).not.toBeNull();
        expect(createAccount(during)).toHaveLength(0);
        expect(createAccount(host)).toHaveLength(0);
        await act(async () => resolve(unauthorized()));
        expect(location.pathname).toBe('/courses');
        const after = await drawer();
        expect(createAccount(after)).toHaveLength(1);
        expect(after.querySelector('[role="radiogroup"]')).not.toBeNull();
    });
    it.each([['Learner', '/home'], ['Instructor', '/teach'], ['Administrator', '/admin']])('sends a restored %s from the landing restore view to %s with the theme unchanged', async (role, start) => {
        vi.stubGlobal('matchMedia', desktopMedia);
        localStorage.setItem('codemastery.theme', 'dark');
        let resolve!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>((done) => { resolve = done; }));
        window.history.replaceState(null, '', '/');
        await act(async () => root.render(<App />));
        expect(host.textContent).toContain('Restoring your session…');
        await act(async () => resolve(json(loginResponse('Person A', role))));
        expect(location.pathname).toBe(start);
        expect(host.querySelectorAll('button[aria-label^="Theme:"]')).toHaveLength(1);
        expect(document.documentElement.dataset.colorScheme).toBe('dark');
    });
    it('keeps a visitor\'s choice through sign-in, another account and sign-out without any request', async () => {
        vi.stubGlobal('matchMedia', desktopMedia);
        fetcher.mockResolvedValueOnce(unauthorized());
        window.history.replaceState(null, '', '/login');
        await act(async () => root.render(<App />));
        expect(location.pathname).toBe('/login');
        await chooseTheme('Dark');
        expect(localStorage.getItem('codemastery.theme')).toBe('dark');
        expect(document.documentElement.dataset.colorScheme).toBe('dark');
        await formLogin('Person A');
        expect(location.pathname).toBe('/home');
        expect(document.documentElement.dataset.colorScheme).toBe('dark');
        expect(themeButton()?.getAttribute('aria-label')).toBe('Theme: Dark');
        await signOutFromMenu();
        expect(location.pathname).toBe('/login');
        expect(document.documentElement.dataset.colorScheme).toBe('dark');
        await formLogin('Person B', 'Instructor');
        expect(location.pathname).toBe('/teach');
        expect(themeButton()?.getAttribute('aria-label')).toBe('Theme: Dark');
        await chooseTheme('Light');
        await signOutFromMenu();
        expect(localStorage.getItem('codemastery.theme')).toBe('light');
        expect(document.documentElement.dataset.colorScheme).toBe('light');
        expect(themeTraffic()).toEqual([]);
        expect(Object.keys(localStorage).filter((key) => key.startsWith('codemastery.theme'))).toEqual(['codemastery.theme']);
    });
    it('falls back to System for invalid or unreadable values and keeps a blocked choice in memory', async () => {
        vi.stubGlobal('matchMedia', (media: string) => ({ ...desktopMedia(media), matches: media.includes('min-width:900px') || media === '(prefers-color-scheme: dark)' }));
        localStorage.setItem('codemastery.theme', 'sepia');
        fetcher.mockResolvedValueOnce(unauthorized());
        window.history.replaceState(null, '', '/login');
        await act(async () => root.render(<App />));
        expect(themeButton()?.getAttribute('aria-label')).toBe('Theme: System (currently Dark)');
        expect(document.documentElement.dataset.colorScheme).toBe('dark');
        expect(localStorage.getItem('codemastery.theme')).toBe('sepia'); // overwritten only by the next choice
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Blocked.', 'SecurityError'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Blocked.', 'SecurityError'); });
        await chooseTheme('Light');
        expect(document.documentElement.dataset.colorScheme).toBe('light');
        expect(themeButton()?.getAttribute('aria-label')).toBe('Theme: Light');
        expect(host.querySelector('[role="alert"]')).toBeNull();
        await act(async () => root.unmount());
        root = createRoot(host);
        window.history.replaceState(null, '', '/login');
        fetcher.mockResolvedValueOnce(unauthorized());
        await act(async () => root.render(<App />));
        expect(themeButton()?.getAttribute('aria-label')).toBe('Theme: System (currently Dark)');
    });
});

describe('FE06 password recovery routes (CT02, CT16.routes)', () => {
    const token = `${'Q'.repeat(42)}w`, newPassword = '  a new exact password  ';
    const requested = 'If an account matches, a password reset link will be sent.', completed = 'Password reset. Sign in with your new password.';
    /** AU07 problems are field-free (BusinessRuleException); only the detail differs, and the client never shows it. */
    const problem = (status: number, title: string, instance: string, detail = 'The request could not be completed.') => new Response(JSON.stringify({
        type: 'about:blank', title, status, detail, instance,
    }), { status, headers: { 'Content-Type': 'application/problem+json' } });
    const tokenB = `${'R'.repeat(42)}A`;
    /** A link opened in a tab already showing the page: a same-document fragment navigation (no reload). */
    async function openInSameTab(path: string) {
        await act(async () => { window.history.pushState(null, '', path); window.dispatchEvent(new PopStateEvent('popstate')); });
    }
    /** Records where the page was when each request left, so capability erasure can be ordered against it. */
    let seen: { path: string; href: string; body?: string; referrerPolicy?: string | null }[];
    function respond(handler: (path: string) => Response | Promise<Response> | undefined) {
        seen = [];
        fetcher.mockImplementation((url: string, init?: RequestInit) => {
            const path = new URL(url).pathname;
            seen.push({ path, href: window.location.href, body: init?.body as string | undefined, referrerPolicy: document.head.querySelector('meta[name="referrer"]')?.getAttribute('content') });
            const answer = handler(path);
            return answer ? Promise.resolve(answer) : Promise.resolve(json(page));
        });
    }
    const calls = (path: string) => seen.filter((entry) => entry.path === path);
    async function submit() { await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); }
    async function fillReset(password = newPassword, confirm = password) { await change('password', password); await change('confirmPassword', confirm); }
    it('links Sign in to the request page and acknowledges with the API text verbatim', async () => {
        respond((path) => path === '/api/auth/password-reset-requests' ? json({ message: requested }, 202) : undefined);
        await mount('/login'); await click('Forgot password?');
        expect(location.pathname).toBe('/forgot-password'); expect(host.querySelector('h1')?.textContent).toBe('Forgot password');
        await change('email', ' Learner@Example.COM '); await submit();
        expect(calls('/api/auth/password-reset-requests').map((entry) => JSON.parse(entry.body!))).toEqual([{ email: 'learner@example.com' }]);
        expect(host.querySelector('[role="status"]')?.textContent).toBe(requested);
        expect(document.activeElement?.textContent).toBe(requested);
        expect(host.querySelector('a[href="/login"]')?.textContent).toBe('Back to sign in');
    });
    it.each(['K@example.com', 'a@example.com ', 'missing-at'])('refuses request email %# locally and focuses it', async (email) => {
        respond(() => undefined);
        await mount('/forgot-password'); await change('email', email); await submit();
        expect(calls('/api/auth/password-reset-requests')).toHaveLength(0);
        expect(host.textContent).toContain('Enter a valid ASCII email address.');
        expect(document.activeElement).toBe(host.querySelector('input[name="email"]'));
    });
    it.each([
        ['network', () => Promise.reject(new Error('private')), "We couldn't reach CodeMastery. Check your connection and try again."],
        ['server', () => problem(500, 'Internal Server Error', '/api/auth/password-reset-requests'), 'Something went wrong on our side. Try again in a moment.'],
    ] as const)('shows the F14 %s failure on the request page and retries only on demand', async (_kind, failure, text) => {
        let fail = true;
        respond((path) => path === '/api/auth/password-reset-requests' ? (fail ? failure() as Response : json({ message: requested }, 202)) : undefined);
        await mount('/forgot-password'); await change('email', 'learner@example.com'); await submit();
        expect(host.querySelector('[role="alert"]')?.textContent).toContain(text); expect(host.textContent).not.toContain('private');
        expect(calls('/api/auth/password-reset-requests')).toHaveLength(1);
        fail = false; await click('Try again');
        expect(calls('/api/auth/password-reset-requests')).toHaveLength(2); expect(host.querySelector('[role="status"]')?.textContent).toBe(requested);
    });
    it('erases the capability before paint and any request, keeps it out of the DOM and storage, and creates no session', async () => {
        respond((path) => path === '/api/auth/password-resets' ? json({ message: completed }) : undefined);
        await mount(`/reset-password#token=${token}`);
        expect(window.location.pathname).toBe('/reset-password'); expect(window.location.hash).toBe(''); expect(window.location.search).toBe('');
        expect(seen.every((entry) => !entry.href.includes(token))).toBe(true);
        expect(document.head.querySelector('meta[name="referrer"]')?.getAttribute('content')).toBe('no-referrer');
        expect(host.querySelector('h1')?.textContent).toBe('Reset password');
        await fillReset(); await submit();
        const sent = calls('/api/auth/password-resets');
        expect(sent).toHaveLength(1); expect(JSON.parse(sent[0].body!)).toEqual({ token, password: newPassword }); expect(sent[0].href).not.toContain(token);
        // ADR006 §9.3: every request from this page left under the no-referrer policy and without the capability in the URL.
        expect(seen.every((entry) => entry.referrerPolicy === 'no-referrer' && !entry.href.includes(token))).toBe(true);
        expect(host.innerHTML).not.toContain(token); expect(document.documentElement.innerHTML).not.toContain(token);
        expect(localStorage.length + sessionStorage.length).toBe(0); expect(JSON.stringify(window.history.state ?? {})).not.toContain(token);
        expect(host.querySelector('[role="status"]')?.textContent).toBe(`${completed}Other signed-in sessions on your account have been signed out.`);
        expect(host.querySelector('a[href="/login"]')?.textContent).toBe('Sign in');
        expect(auth.isAuthenticated).toBe(false); expect(calls('/api/auth/login')).toHaveLength(0);
        expect(document.activeElement).toBe(host.querySelector('main h1'));
    });
    it.each([['/reset-password', 'a reload without a capability'], ['/reset-password#token=short', 'a malformed capability'], [`/reset-password?token=${token}`, 'a capability in the query']])(
        'shows the invalid-link state for %s (%s) without a request', async (path) => {
            respond(() => undefined);
            await mount(path);
            expect(window.location.pathname + window.location.search + window.location.hash).toBe('/reset-password');
            expect(host.querySelector('h1')?.textContent).toBe('This reset link is invalid or has expired.');
            expect(host.textContent).toContain('Request a new link from the sign-in page.');
            expect(host.querySelector('a[href="/forgot-password"]')?.textContent).toBe('Request a new link');
            expect(calls('/api/auth/password-resets')).toHaveLength(0); expect(host.innerHTML).not.toContain(token);
        });
    it.each([
        ['an invalid, used, replaced or expired capability', 'Reset link is invalid or expired.'],
        ['any other field-free AU07 400', 'The request is invalid.'],
    ])('shows the invalid-link state for the producer 400 for %s', async (_case, detail) => {
        respond((path) => path === '/api/auth/password-resets' ? problem(400, 'Bad Request', path, detail) : undefined);
        await mount(`/reset-password#token=${token}`); await fillReset(); await submit();
        expect(host.querySelector('h1')?.textContent).toBe('This reset link is invalid or has expired.');
        expect(host.textContent).not.toContain(detail);
        expect(document.activeElement).toBe(host.querySelector('main h1'));
        expect(calls('/api/auth/password-resets')).toHaveLength(1);
    });
    it('replaces the capability when a new link opens in the same tab after a reset', async () => {
        respond((path) => path === '/api/auth/password-resets' ? json({ message: completed }) : undefined);
        await mount(`/reset-password#token=${token}`); await fillReset(); await submit();
        expect(host.querySelector('h1')?.textContent).toBe('Password updated');
        await openInSameTab(`/reset-password#token=${tokenB}`);
        expect(window.location.pathname + window.location.search + window.location.hash).toBe('/reset-password');
        expect(host.querySelector('h1')?.textContent).toBe('Reset password'); expect(document.activeElement).toBe(host.querySelector('main h1'));
        expect(host.querySelector<HTMLInputElement>('input[name="password"]')?.value).toBe('');
        await fillReset(); await submit();
        expect(calls('/api/auth/password-resets').map((entry) => JSON.parse(entry.body!).token)).toEqual([token, tokenB]);
        expect(document.documentElement.innerHTML).not.toContain(tokenB); expect(JSON.stringify(window.history.state ?? {})).not.toContain(tokenB);
        expect(seen.every((entry) => !entry.href.includes(token) && !entry.href.includes(tokenB))).toBe(true);
    });
    it('opens the form for a new link in a tab that showed the invalid-link state', async () => {
        respond((path) => path === '/api/auth/password-resets' ? json({ message: completed }) : undefined);
        await mount('/reset-password');
        expect(host.querySelector('h1')?.textContent).toBe('This reset link is invalid or has expired.');
        await openInSameTab(`/reset-password#token=${tokenB}`);
        expect(host.querySelector('h1')?.textContent).toBe('Reset password');
        await fillReset(); await submit();
        expect(calls('/api/auth/password-resets').map((entry) => JSON.parse(entry.body!).token)).toEqual([tokenB]);
    });
    it('abandons a pending reset for the replaced capability and clears the form', async () => {
        let first: AbortSignal | undefined;
        respond(() => undefined);
        fetcher.mockImplementation((url: string, init?: RequestInit) => {
            if (new URL(url).pathname === '/api/auth/password-resets') {
                const body = JSON.parse(init!.body as string);
                if (body.token === token) { first = init?.signal ?? undefined; return new Promise<Response>(() => undefined); }
                seen.push({ path: '/api/auth/password-resets', href: window.location.href, body: init!.body as string });
                return Promise.resolve(json({ message: completed }));
            }
            return Promise.resolve(json(page));
        });
        await mount(`/reset-password#token=${token}`); await fillReset(); await submit();
        expect(first?.aborted).toBe(false);
        await openInSameTab(`/reset-password#token=${tokenB}`);
        expect(first?.aborted).toBe(true);
        expect(host.querySelector('button[type="submit"]')?.hasAttribute('aria-disabled')).toBe(false);
        expect(host.querySelector<HTMLInputElement>('input[name="confirmPassword"]')?.value).toBe('');
        await fillReset(); await submit();
        expect(calls('/api/auth/password-resets').map((entry) => JSON.parse(entry.body!).token)).toEqual([tokenB]);
        expect(host.querySelector('h1')?.textContent).toBe('Password updated');
    });
    it('drops the held capability for a malformed new link but keeps it for a fragment without a token', async () => {
        respond((path) => path === '/api/auth/password-resets' ? json({ message: completed }) : undefined);
        await mount(`/reset-password#token=${token}`);
        await openInSameTab('/reset-password#section');
        expect(window.location.hash).toBe(''); expect(host.querySelector('h1')?.textContent).toBe('Reset password');
        await openInSameTab('/reset-password#token=short');
        expect(window.location.hash).toBe(''); expect(host.querySelector('h1')?.textContent).toBe('This reset link is invalid or has expired.');
        expect(host.querySelector('form')).toBeNull(); expect(calls('/api/auth/password-resets')).toHaveLength(0);
    });
    it('checks the CT01 rule and confirmation locally before any request', async () => {
        respond(() => undefined);
        await mount(`/reset-password#token=${token}`);
        await fillReset('a'.repeat(14)); await submit();
        expect(document.activeElement).toBe(host.querySelector('input[name="password"]'));
        await fillReset(newPassword, `${newPassword}x`); await submit();
        expect(host.textContent).toContain('Passwords must match.'); expect(document.activeElement).toBe(host.querySelector('input[name="confirmPassword"]'));
        expect(calls('/api/auth/password-resets')).toHaveLength(0);
    });
    it('reports F14 failures, sends one request at a time and never replays', async () => {
        let release!: (value: Response) => void;
        respond((path) => path === '/api/auth/password-resets' ? new Promise<Response>((resolve) => { release = resolve; }) : undefined);
        await mount(`/reset-password#token=${token}`); await fillReset();
        await submit(); await submit();
        expect(calls('/api/auth/password-resets')).toHaveLength(1);
        const busy = host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
        expect(busy.getAttribute('aria-disabled')).toBe('true'); expect(busy.disabled).toBe(false);
        await act(async () => busy.click());
        expect(calls('/api/auth/password-resets')).toHaveLength(1);
        await act(async () => release(problem(500, 'Internal Server Error', '/api/auth/password-resets')));
        expect(host.querySelector('[role="alert"]')?.textContent).toContain('Something went wrong on our side. Try again in a moment.');
        expect(document.activeElement).toBe(host.querySelector('[role="alert"]'));
        expect(calls('/api/auth/password-resets')).toHaveLength(1);
    });
    it('aborts an in-flight reset when the page is left', async () => {
        let signal: AbortSignal | undefined;
        respond(() => undefined);
        fetcher.mockImplementation((url: string, init?: RequestInit) => {
            if (new URL(url).pathname === '/api/auth/password-resets') { signal = init?.signal ?? undefined; return new Promise<Response>(() => undefined); }
            return Promise.resolve(json(page));
        });
        await mount(`/reset-password#token=${token}`); await fillReset(); await submit();
        expect(signal?.aborted).toBe(false);
        await go('/login');
        expect(signal?.aborted).toBe(true);
    });
    const field = (name: string) => host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    /** Focus then leave a field, as a keyboard or pointer user does (React's onBlur listens to focusout). */
    async function leave(name: string) { await act(async () => { field(name).focus(); field(name).blur(); }); }
    const summary = () => [...host.querySelectorAll('.MuiAlert-root')].find((element) => element.textContent === 'Please check the supplied information.');
    it('re-validates the request email on blur only once it is in error, with a non-live summary', async () => {
        respond(() => undefined);
        await mount('/forgot-password');
        await change('email', 'missing-at'); await leave('email');
        expect(field('email').getAttribute('aria-invalid')).toBe('false'); expect(summary()).toBeUndefined();
        await submit();
        expect(field('email').getAttribute('aria-invalid')).toBe('true'); expect(document.activeElement).toBe(field('email'));
        expect(summary()?.getAttribute('role')).toBe('none'); expect(host.querySelector('[role="alert"]')).toBeNull();
        await change('email', 'still wrong@'); await leave('email');
        expect(field('email').getAttribute('aria-invalid')).toBe('true'); expect(host.textContent).toContain('Enter a valid ASCII email address.');
        await change('email', 'learner@example.com'); await leave('email');
        expect(field('email').getAttribute('aria-invalid')).toBe('false'); expect(host.textContent).not.toContain('Enter a valid ASCII email address.');
        expect(summary()).toBeUndefined(); expect(calls('/api/auth/password-reset-requests')).toHaveLength(0);
    });
    it('re-validates reset fields on blur, checking the confirmation against the current password', async () => {
        respond(() => undefined);
        await mount(`/reset-password#token=${token}`);
        await fillReset('short', 'different'); await submit();
        expect(document.activeElement).toBe(field('password')); expect(summary()).toBeTruthy();
        expect(field('password').getAttribute('aria-invalid')).toBe('true'); expect(field('confirmPassword').getAttribute('aria-invalid')).toBe('true');
        await change('password', 'still short'); await leave('password');
        expect(field('password').getAttribute('aria-invalid')).toBe('true'); // still too short
        expect(field('confirmPassword').getAttribute('aria-invalid')).toBe('true'); // still different
        await change('password', newPassword); await leave('password');
        expect(field('password').getAttribute('aria-invalid')).toBe('false');
        expect(host.textContent).toContain('At least 15 Unicode characters, at most 72 UTF-8 bytes.');
        expect(field('confirmPassword').getAttribute('aria-invalid')).toBe('true'); expect(summary()).toBeTruthy();
        await change('confirmPassword', newPassword); await leave('confirmPassword');
        expect(field('confirmPassword').getAttribute('aria-invalid')).toBe('false'); expect(host.textContent).not.toContain('Passwords must match.');
        expect(summary()).toBeUndefined(); expect(calls('/api/auth/password-resets')).toHaveLength(0);
    });
    it('clears a confirmation error when the password is changed to match it, and never adds one on blur', async () => {
        respond(() => undefined);
        await mount(`/reset-password#token=${token}`);
        await fillReset(newPassword, `${newPassword}x`); await submit();
        expect(document.activeElement).toBe(field('confirmPassword'));
        await change('password', `${newPassword}x`); await leave('password');
        expect(field('confirmPassword').getAttribute('aria-invalid')).toBe('false'); expect(summary()).toBeUndefined();
        await change('confirmPassword', 'no longer equal at all'); await leave('confirmPassword'); await leave('password');
        expect(field('confirmPassword').getAttribute('aria-invalid')).toBe('false');
    });
    it('applies a pointer-caused blur re-validation only after the press, so the submit click is not lost', async () => {
        respond((path) => path === '/api/auth/password-resets' ? json({ message: completed }) : undefined);
        await mount(`/reset-password#token=${token}`);
        await fillReset(newPassword, 'different'); await submit();
        expect(document.activeElement).toBe(field('confirmPassword')); expect(summary()).toBeTruthy();
        await change('confirmPassword', newPassword);
        const button = host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
        // Pressing "Reset password" blurs the corrected field first; the layout must not change before the click.
        await act(async () => { button.dispatchEvent(new Event('pointerdown', { bubbles: true })); field('confirmPassword').blur(); });
        expect(summary()).toBeTruthy(); expect(field('confirmPassword').getAttribute('aria-invalid')).toBe('true');
        await act(async () => { button.dispatchEvent(new Event('pointerup', { bubbles: true })); button.click(); });
        await act(async () => { vi.advanceTimersByTime(0); });
        expect(calls('/api/auth/password-resets')).toHaveLength(1); expect(host.querySelector('h1')?.textContent).toBe('Password updated');
    });
    it('applies a pointer-caused blur re-validation after a press elsewhere is released', async () => {
        respond(() => undefined);
        await mount('/forgot-password');
        await change('email', 'missing-at'); await submit();
        await change('email', 'learner@example.com');
        await act(async () => { document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); field('email').blur(); });
        expect(field('email').getAttribute('aria-invalid')).toBe('true');
        await act(async () => { document.body.dispatchEvent(new Event('pointerup', { bubbles: true })); vi.advanceTimersByTime(0); });
        expect(field('email').getAttribute('aria-invalid')).toBe('false'); expect(summary()).toBeUndefined();
        expect(calls('/api/auth/password-reset-requests')).toHaveLength(0);
    });
    it('keeps focus on the busy submit button, announces the request once and moves focus with the outcome', async () => {
        let release!: (value: Response) => void;
        respond((path) => path === '/api/auth/password-resets' ? new Promise<Response>((resolve) => { release = resolve; }) : undefined);
        await mount(`/reset-password#token=${token}`); await fillReset();
        const button = host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
        await act(async () => { button.focus(); button.click(); });
        expect(document.activeElement).toBe(button); expect(button.textContent).toBe('Resetting…');
        expect(host.querySelector('[role="status"]')?.textContent).toBe('Resetting your password…');
        await act(async () => release(problem(500, 'Internal Server Error', '/api/auth/password-resets')));
        expect(document.activeElement).toBe(host.querySelector('[role="alert"]'));
        expect(host.querySelector('main span[role="status"]')?.textContent).toBe('');
        // "Try again" disappears with its alert; focus stays on the busy submit button rather than the page.
        respond((path) => path === '/api/auth/password-resets' ? new Promise<Response>((resolve) => { release = resolve; }) : undefined);
        const retry = [...host.querySelectorAll<HTMLButtonElement>('button')].find((element) => element.textContent === 'Try again')!;
        await act(async () => { retry.focus(); retry.click(); });
        expect(host.querySelector('[role="alert"]')).toBeNull();
        expect(document.activeElement).toBe(host.querySelector('button[type="submit"]')); expect(document.activeElement).not.toBe(document.body);
        await act(async () => release(json({ message: completed })));
        expect(document.activeElement).toBe(host.querySelector('main h1'));
    });
    it('keeps focus and announces the pending request on the request page, then focuses the acknowledgement', async () => {
        let release!: (value: Response) => void;
        respond((path) => path === '/api/auth/password-reset-requests' ? new Promise<Response>((resolve) => { release = resolve; }) : undefined);
        await mount('/forgot-password'); await change('email', 'learner@example.com');
        const button = host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
        await act(async () => { button.focus(); button.click(); });
        expect(document.activeElement).toBe(button); expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(host.querySelector('[role="status"]')?.textContent).toBe('Sending the reset link…');
        await act(async () => { button.click(); });
        expect(calls('/api/auth/password-reset-requests')).toHaveLength(1);
        await act(async () => release(json({ message: requested }, 202)));
        expect(document.activeElement?.textContent).toBe(requested);
    });
    /**
     * A tap as browsers deliver it: the pointer is released first, then, in a later task, the compatibility
     * `mousedown` moves focus (blurring the corrected field), followed by `mouseup` and `click`. jsdom has no layout, so
     * the hit test is modelled: once the summary has disappeared, the button has moved up and a tap on its lower half
     * lands on `main` instead (as measured in Chrome and WebKit touch emulation).
     */
    async function tapLowerHalf(button: HTMLButtonElement, blurred: HTMLInputElement) {
        const hit = () => summary() ? button : host.querySelector('main')!;
        await act(async () => {
            button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
            button.dispatchEvent(new Event('touchstart', { bubbles: true }));
            button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }));
            button.dispatchEvent(new Event('touchend', { bubbles: true }));
        });
        await act(async () => { vi.advanceTimersByTime(0); }); // the task boundary before the compatibility mouse events
        // React commits a blur's update before the next browser event, so `mouseup` is dispatched in a separate act().
        await act(async () => { button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); blurred.blur(); });
        await act(async () => {
            const target = hit();
            target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
            if (target === button) button.click(); else target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
        await act(async () => { vi.advanceTimersByTime(0); });
    }
    it('submits on the first tap after a correction: a touch blur re-validates only after the tap (reset page)', async () => {
        respond((path) => path === '/api/auth/password-resets' ? json({ message: completed }) : undefined);
        await mount(`/reset-password#token=${token}`);
        await fillReset(newPassword, 'different'); await submit();
        expect(summary()).toBeTruthy();
        await change('confirmPassword', newPassword);
        await tapLowerHalf(host.querySelector<HTMLButtonElement>('button[type="submit"]')!, field('confirmPassword'));
        expect(calls('/api/auth/password-resets')).toHaveLength(1);
        expect(host.querySelector('h1')?.textContent).toBe('Password updated');
    });
    it('submits on the first tap after a correction on the request page', async () => {
        respond((path) => path === '/api/auth/password-reset-requests' ? json({ message: requested }, 202) : undefined);
        await mount('/forgot-password');
        await change('email', 'missing-at'); await submit();
        await change('email', 'learner@example.com');
        await tapLowerHalf(host.querySelector<HTMLButtonElement>('button[type="submit"]')!, field('email'));
        expect(calls('/api/auth/password-reset-requests')).toHaveLength(1);
        expect(host.textContent).toContain(requested);
    });
    it('re-validates a blur from a tap that does not submit once the tap ends, with the current value', async () => {
        respond(() => undefined);
        await mount('/forgot-password');
        await change('email', 'missing-at'); await submit();
        await act(async () => { document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); field('email').blur(); });
        expect(field('email').getAttribute('aria-invalid')).toBe('true'); // still pressed: nothing moves yet
        await change('email', 'learner@example.com'); // the value read when the queue runs, not the one at blur time
        await act(async () => { document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); vi.advanceTimersByTime(0); });
        expect(field('email').getAttribute('aria-invalid')).toBe('false'); expect(summary()).toBeUndefined();
        expect(calls('/api/auth/password-reset-requests')).toHaveLength(0);
    });
    it.each([
        ['the window losing focus', () => window.dispatchEvent(new Event('blur'))],
        ['keyboard input', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))],
        ['a context menu', () => document.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))],
        ['a cancelled pointer', () => { document.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true })); vi.advanceTimersByTime(0); }],
    ])('applies a re-validation held by a press whose release never arrives after %s', async (_case, interrupt) => {
        respond(() => undefined);
        await mount(`/reset-password#token=${token}`);
        await fillReset(newPassword, 'different'); await submit();
        await change('confirmPassword', newPassword);
        await act(async () => { document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); field('confirmPassword').blur(); });
        expect(field('confirmPassword').getAttribute('aria-invalid')).toBe('true');
        await act(async () => { interrupt(); });
        expect(field('confirmPassword').getAttribute('aria-invalid')).toBe('false'); expect(summary()).toBeUndefined();
    });
    it('hides an earlier F14 failure when a later submit fails the local check, and shows the next failure', async () => {
        respond((path) => path === '/api/auth/password-resets' ? problem(500, 'Internal Server Error', path) : undefined);
        await mount(`/reset-password#token=${token}`);
        await fillReset(); await submit();
        expect(host.querySelector('[role="alert"]')?.textContent).toContain('Something went wrong on our side.');
        await change('password', 'short'); await submit();
        expect(host.querySelector('[role="alert"]')).toBeNull(); expect(summary()).toBeTruthy();
        expect(document.activeElement).toBe(field('password'));
        await change('password', newPassword); await submit();
        expect(calls('/api/auth/password-resets')).toHaveLength(2);
        expect(host.querySelector('[role="alert"]')?.textContent).toContain('Something went wrong on our side.');
    });
    it('keeps the pending announcement outside the busy form', async () => {
        respond((path) => path === '/api/auth/password-reset-requests' ? new Promise<Response>(() => undefined) : undefined);
        await mount('/forgot-password'); await change('email', 'learner@example.com'); await submit();
        expect(host.querySelector('form')?.getAttribute('aria-busy')).toBe('true');
        expect(host.querySelector('form [role="status"]')).toBeNull();
        expect(host.querySelector('[aria-busy="true"] [role="status"]')).toBeNull();
        expect(host.querySelector('main span[role="status"]')?.textContent).toBe('Sending the reset link…');
    });
});

describe('FE32 Instructor navigation and parent-aware active section (CT16.routes)', () => {
    it('shows Teaching and Catalogue for Instructors and keeps Teaching active across /teach subroutes', async () => {
        await mount('/courses');
        await login('Teacher', 'Instructor');
        expect([...host.querySelectorAll('header nav a')].map((link) => link.textContent)).toEqual(['Teaching', 'Grading', 'Learners', 'Catalogue']);
        await go('/teach');
        expect(host.querySelector('main h1')?.textContent).toBe('Teaching');
        expect(host.querySelector('header nav [aria-current="page"]')?.textContent).toBe('Teaching');
        await go('/teach/courses/new');
        expect(host.querySelector('main h1')?.textContent).toBe('Create course');
        expect(host.querySelector('header nav [aria-current="page"]')?.textContent).toBe('Teaching');
    });

    it.each(['Learner', 'Administrator'] as const)('denies %s on /teach and /teach/courses/new without issuing Instructor API calls', async (role) => {
        await mount('/courses');
        await login('Other', role);
        expect(host.querySelector('header a[href="/teach"]')).toBeNull();
        fetcher.mockClear();
        await go('/teach');
        expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page");
        await go('/teach/courses/new');
        expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page");
        expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname).filter((path) => path !== '/api/me/notifications/unread-count')).toEqual([]);
    });
});


// Full future activation is a test fixture only. These routes are never passed to AppRouter.
const learnerPaths = ['/home', '/my-courses', '/courses/:courseId/learn', '/courses/:courseId/lessons/:lessonId',
    '/courses/:courseId/diagnostic', '/courses/:courseId/mastery', '/courses/:courseId/assessments',
    '/courses/:courseId/quizzes/:quizId', '/courses/:courseId/quizzes/:quizId/attempt', '/courses/:courseId/quizzes/:quizId/history',
    '/courses/:courseId/attempts/:attemptId', '/courses/:courseId/assignments/:assignmentId'];
const instructorPaths = ['/teach', '/teach/courses/new', '/teach/courses/:courseId', '/teach/courses/:courseId/content',
    '/teach/courses/:courseId/settings', '/teach/courses/:courseId/lessons/:lessonId', '/teach/courses/:courseId/skills',
    '/teach/courses/:courseId/assessments', '/teach/courses/:courseId/quizzes/:quizId', '/teach/courses/:courseId/assignments/:assignmentId',
    '/teach/courses/:courseId/qa', '/teach/courses/:courseId/learners', '/teach/courses/:courseId/learners/:learnerId',
    '/teach/grading', '/teach/grading/:submissionId', '/teach/learners'];
const adminPaths = ['/admin', '/admin/users', '/admin/courses', '/admin/reports', '/admin/audit'];
const activatedRoutes: RouteObject[] = [
    { path: '/courses' }, { path: '/courses/:courseId' },
    ...([['Learner', learnerPaths], ['Instructor', instructorPaths], ['Administrator', adminPaths]] as const)
        .map(([role, paths]) => ({ handle: { roles: [role] }, children: paths.map((path) => ({ path })) })),
    { path: '/notifications', handle: { roles: ['Learner', 'Instructor'] } },
];
const concrete = (path: string) => path.replace(/:[A-Za-z]+/g, '00000000-0000-4000-8000-000000000001');
describe('FE32 complete model and actual route activation', () => {
    it.each([
        ['Learner', ['Home', 'Catalogue', 'My courses']],
        ['Instructor', ['Teaching', 'Grading', 'Learners', 'Catalogue']],
        ['Administrator', ['Overview', 'Users', 'Courses', 'Reports', 'Audit log', 'Catalogue']],
    ] as const)('keeps the approved %s order, icons and isolation when all destinations are delivered', (role, labels) => {
        const items = roleNavigation(role, activatedRoutes);
        expect(items.map(({ label }) => label)).toEqual(labels);
        expect(items.every(({ icon, id, href }) => !!icon && id === href)).toBe(true);
        expect(items.some(({ href }) => href === '/notifications')).toBe(false);
    });
    it.each([
        ['Learner', ['Home', 'Catalogue', 'My courses']], ['Instructor', ['Teaching', 'Grading', 'Learners', 'Catalogue']], ['Administrator', ['Overview', 'Users', 'Courses', 'Reports', 'Audit log', 'Catalogue']],
    ] as const)('filters %s against the actual delivered route tree', (role, labels) => {
        expect(roleNavigation(role).map(({ label }) => label)).toEqual(labels);
        expect(notificationsAvailable(role)).toBe(role !== 'Administrator');
        expect(roleNavigation(undefined).map(({ label }) => label)).toEqual(['Catalogue']);
    });
    it('activates future start pages by registration alone, while constants and preview do not activate them', () => {
        expect(roleStartPath('Instructor', [])).toBe('/courses');
        expect(roleStartPath('Administrator')).toBe('/admin');
        expect(roleStartPath('Instructor', activatedRoutes)).toBe('/teach');
        expect(roleStartPath('Administrator', activatedRoutes)).toBe('/admin');
        expect(roleStartPath('Learner', [])).toBe('/home');
        expect(ROUTE_PATHS.ADMIN).toBe('/admin');
        expect(isDestinationLive('/admin', 'Administrator')).toBe(true);
        expect(roleStartPath('Administrator', [{ path: '/admin', handle: { roles: ['Instructor'] } }])).toBe('/courses');
        expect(roleNavigation('Administrator', [{ path: '/admin/users', handle: { roles: ['Administrator'] } }]).map(({ label }) => label)).toEqual(['Users']);
    });
    it.each(['Learner', 'Instructor', 'Administrator'] as const)('keeps the bell utility activation separate for %s', (role) => {
        expect(notificationsAvailable(role, activatedRoutes)).toBe(role !== 'Administrator');
        expect(currentSection('/notifications?unread=true#top', role, activatedRoutes)).toBe(role !== 'Administrator' ? '/notifications' : undefined);
    });
    it.each([
        ...learnerPaths.map((path) => [path, 'Learner', path === '/home' ? '/home' : '/my-courses']),
        ...instructorPaths.map((path) => [path, 'Instructor', path.startsWith('/teach/grading') ? '/teach/grading' : path === '/teach/learners' ? path : '/teach']),
        ...adminPaths.map((path) => [path, 'Administrator', path]),
        ['/courses', 'Learner', '/courses'], ['/courses/:courseId', 'Learner', '/courses'], ['/courses/:courseId', 'Instructor', '/courses'],
    ])('maps the approved %s screen to exactly %s / %s', (path, role, expected) => {
        const url = concrete(path);
        expect(currentSection(url, role as UserRole, activatedRoutes)).toBe(expected);
        expect(currentSection(`${url.toUpperCase()}/?view=one#details`, role as UserRole, activatedRoutes)).toBe(expected);
    });
    it.each(['/teach/courses-extra', '/teach/courses', '/teach/grading-extra', '/admin/users-extra', '/admin/unknown',
        '/courses/one/lessons', '/courses/one/learn/extra', '/courses/one/quizzes/two/unknown', '/courses/one/unknown', '/homepage', '/my-courses-extra'])
    ('never marks unknown or segment-prefix path %s current', (path) => {
        for (const role of ['Learner', 'Instructor', 'Administrator'] as const) expect(currentSection(path, role, activatedRoutes)).toBeUndefined();
    });
    it.each(['/TEACH/', '/%74each', '/teach/courses/a%2Fb/settings/', '/courses/a%2Fb', '/%63ourses/one', '/courses/%ZZ'])
    ('uses router-equivalent matching for %s', (path) => {
        const role = path.toLowerCase().includes('teach') || path.includes('%74') ? 'Instructor' : 'Learner';
        expect(isDestinationLive(path, role)).toBe(matchRoutes(WORKSPACE_ROUTES, path) !== null);
        expect(currentSection(path, role)).toBe(role === 'Instructor' ? '/teach' : '/courses');
    });
    it('never leaks an active item to another role or highlights an inactive feature', () => {
        for (const role of ['Learner', 'Administrator'] as const) expect(currentSection('/teach/courses/one', role)).toBeUndefined();
        expect(currentSection('/courses/one/learn', 'Learner')).toBe('/my-courses');
        expect(currentSection('/teach/grading', 'Instructor')).toBe('/teach/grading');
        expect(currentSection('/teach/grading/one', 'Instructor')).toBe('/teach/grading');
        expect(currentSection('/admin', 'Administrator')).toBe('/admin');
        expect(currentSection('/courses/one')).toBe('/courses');
        expect(currentSection('/home')).toBeUndefined();
    });
    it.each(['/admin/not-delivered'])
    ('leaves inactive %s unregistered for anonymous visitors and every authenticated role', async (path) => {
        await mount(path);
        expect(location.pathname).toBe(path); expect(host.querySelector('main h1')?.textContent).toBe('Page not found');
        for (const role of ['Learner', 'Instructor', 'Administrator']) {
            await login('Role fixture', role); fetcher.mockClear(); await go(path);
            expect(location.pathname).toBe(path); expect(host.querySelector('main h1')?.textContent).toBe('Page not found');
            expect(host.querySelectorAll('header nav [aria-current]')).toHaveLength(0); expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname).filter((path) => path !== '/api/me/notifications/unread-count')).toEqual([]);
        }
    });
    it('replaces all menu and active state on session role replacement, without privilege inheritance', async () => {
        await mount('/courses'); await login('A', 'Learner'); await go('/home');
        expect(host.querySelector('header nav [aria-current]')?.textContent).toBe('Home');
        await login('B', 'Instructor');
        expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page");
        expect([...host.querySelectorAll('header nav a')].map((n) => n.textContent)).toEqual(['Teaching', 'Grading', 'Learners', 'Catalogue']);
        expect(host.querySelector('header nav [aria-current]')).toBeNull();
        await login('C', 'Administrator');
        expect([...host.querySelectorAll('header nav a')].map((n) => n.textContent)).toEqual(['Overview', 'Users', 'Courses', 'Reports', 'Audit log', 'Catalogue']);
        expect(host.querySelector('header a[aria-label="CodeMastery home"]')?.getAttribute('href')).toBe('/admin');
    });
    it.each(['Learner', 'Instructor', 'Administrator'])('a pending Profile return wins once for %s sign-in', async (role) => {
        await mount('/PROFILE/?returnTo=https://outside.test#ignored'); await formLogin('A', role);
        expect(location.pathname).toBe('/profile'); expect(auth.consumeReturn()).toBe(roleStartPath(role as UserRole));
    });
    it('the landing redirect consumes a pending Profile return once, including StrictMode', async () => {
        window.history.replaceState(null, '', '/courses');
        await act(async () => root.render(<StrictMode><ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider><Probe /><AppRouter /></AuthProvider></BrowserRouter></ThemeProvider></StrictMode>));
        await login('A', 'Instructor'); auth.rememberProfile();
        await go('/');
        expect(location.pathname).toBe('/profile'); expect(auth.consumeReturn()).toBe('/teach');
    });
    it('the logo exposes the pending Profile target and consumes it only when followed', async () => {
        await mount('/courses'); await login('A', 'Instructor'); auth.rememberProfile(); await go('/teach');
        const brand = host.querySelector<HTMLAnchorElement>('header a[aria-label="CodeMastery home"]')!;
        expect(brand.getAttribute('href')).toBe('/profile');
        await act(async () => brand.click());
        expect(location.pathname).toBe('/profile'); expect(auth.consumeReturn()).toBe('/teach');
    });
});

describe('FE32 registered role guard composition (test-only Administrator screen)', () => {
    const mounted = vi.fn();
    function PersonalScreen() { useEffect(() => { mounted(); }, []); return <h1>Delivered Administrator fixture</h1>; }
    async function mountRegistered(restoring = false) {
        mounted.mockClear(); window.history.replaceState(null, '', '/admin');
        await act(async () => root.render(<ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider refreshSessions={restoring}><Probe /><Routes>
            <Route element={<ProtectedRoute roles={['Administrator']} />}><Route path="/admin" element={<PersonalScreen />} /></Route>
            <Route path="/login" element={<h1>Sign in fixture</h1>} />
            <Route path="*" element={<h1>Page not found fixture</h1>} />
        </Routes></AuthProvider></BrowserRouter></ThemeProvider>));
    }
    it('redirects an anonymous registered visit with replace and captures no return', async () => {
        await mountRegistered(); expect(location.pathname).toBe('/login'); expect(mounted).not.toHaveBeenCalled();
        await login('A', 'Administrator'); expect(auth.consumeReturn()).toBe('/admin');
    });
    it.each(['Learner', 'Instructor'])('denies %s without mounting personal content or starting its effects', async (role) => {
        await mountRegistered(); await login('Wrong role', role); fetcher.mockClear(); await go('/admin');
        expect(host.textContent).toContain("You don't have access to this page"); expect(host.textContent).toContain('administrators');
        expect(mounted).not.toHaveBeenCalled(); expect(fetcher).not.toHaveBeenCalled();
    });
    it('admits only the matching role and invalidates it on a session replacement', async () => {
        await mountRegistered(); await login('Administrator', 'Administrator'); await go('/admin');
        expect(mounted).toHaveBeenCalledTimes(1); await login('Instructor', 'Instructor');
        expect(host.textContent).not.toContain('Delivered Administrator fixture'); expect(host.textContent).toContain("You don't have access");
    });
    it('waits through unresolved restoration and never registers unknown children as protected pages', async () => {
        let resolve!: (value: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>((done) => { resolve = done; }));
        await mountRegistered(true); expect(location.pathname).toBe('/admin'); expect(host.textContent).toContain('Restoring your session…');
        expect(mounted).not.toHaveBeenCalled(); await act(async () => resolve(json(loginResponse('Admin', 'Administrator'))));
        expect(location.pathname).toBe('/admin'); expect(mounted).toHaveBeenCalledTimes(1);
        fetcher.mockClear(); await go('/admin/unknown'); expect(host.textContent).toContain('Page not found fixture'); expect(fetcher).not.toHaveBeenCalled();
    });
});


describe('FE32 role groups cover every delivered Instructor screen', () => {
    it.each(['/teach/learners', '/teach/courses/one/learners', '/teach/courses/one/learners/two', '/teach', '/teach/courses/new', '/teach/courses/one', '/teach/courses/one/content', '/teach/courses/one/skills',
        '/teach/courses/one/assessments', '/teach/courses/one/settings', '/teach/courses/one/quizzes/one', '/teach/courses/one/assignments/one'])
    ('denies both other roles on %s before any feature request', async (path) => {
        await mount('/courses');
        for (const role of ['Learner', 'Administrator']) {
            await login('Other role', role); fetcher.mockClear(); await go(path);
            expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page");
            expect(host.querySelector('header nav [aria-current]')).toBeNull(); expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname).filter((path) => path !== '/api/me/notifications/unread-count')).toEqual([]);
        }
    });
});


it('a cancelled editor logo navigation and a modified click never consume the pending Profile return', async () => {
    let proceed: (() => void) | undefined;
    function DirtyEditorFixture() {
        useNavigationGuard((next) => { proceed = next; return true; });
        return <h1>Dirty editor fixture</h1>;
    }
    window.history.replaceState(null, '', '/courses');
    await act(async () => root.render(<ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider><Probe />
        <AppRouter catalogue={<DirtyEditorFixture />} /></AuthProvider></BrowserRouter></ThemeProvider>));
    await login('Teacher', 'Instructor'); auth.rememberProfile(); await go('/courses?draft=1');
    const brand = host.querySelector<HTMLAnchorElement>('header a[aria-label="CodeMastery home"]')!;
    const modified = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    await act(async () => { brand.dispatchEvent(modified); });
    expect(modified.defaultPrevented).toBe(false); expect(proceed).toBeUndefined(); expect(auth.startPath).toBe('/profile');
    await act(async () => brand.click());
    expect(location.pathname).toBe('/courses'); expect(auth.startPath).toBe('/profile'); expect(proceed).toBeTypeOf('function');
    await act(async () => proceed!());
    expect(location.pathname).toBe('/profile'); expect(auth.startPath).toBe('/teach');
});


describe('B1-F02 navigation-scoped delayed heading focus', () => {
    it('retains native main focus on a same-page skip fragment', async () => {
        await mount('/');
        const main = host.querySelector<HTMLElement>('main')!;
        main.tabIndex = -1; main.focus();
        await go('/#main-content');
        expect(document.activeElement).toBe(main);
        await go('/#other-section');
        expect(document.activeElement).toBe(main);
    });
    it('owns discussion entry but preserves native focus when leaving the fragment', async () => {
        window.history.replaceState(null, '', '/courses');
        await act(async () => root.render(<ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider><Probe /><AppRouter catalogue={<><h1>Course catalogue</h1><section id="discussion">Discussion</section></>} /></AuthProvider></BrowserRouter></ThemeProvider>));
        await go('/courses#discussion');
        expect(document.activeElement).toBe(host.querySelector('#discussion'));
        const main = host.querySelector<HTMLElement>('main')!; main.tabIndex = -1; main.focus();
        await go('/courses#main-content');
        expect(document.activeElement).toBe(main);
    });
    const deferredHeading = () => {
        let resolve!: () => void;
        const promise = new Promise<void>((done) => { resolve = done; });
        function Fixture() {
            const [ready, setReady] = useState(false);
            useEffect(() => { let alive = true; void promise.then(() => { if (alive) setReady(true); }); return () => { alive = false; }; }, []);
            return <><input aria-label="Work in progress" />{ready && <h1>Delayed route heading</h1>}</>;
        }
        return { Fixture, resolve };
    };
    async function mountDeferred(strict = false) {
        const state = deferredHeading();
        window.history.replaceState(null, '', '/courses');
        const app = <ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider><Probe /><AppRouter catalogue={<state.Fixture />} /></AuthProvider></BrowserRouter></ThemeProvider>;
        await act(async () => root.render(strict ? <StrictMode>{app}</StrictMode> : app));
        return state;
    }
    it.each([false, true])('focuses the first delayed heading once, StrictMode=%s', async (strict) => {
        const state = await mountDeferred(strict);
        await act(async () => state.resolve());
        const heading = host.querySelector('main h1')!;
        expect(document.activeElement).toBe(heading);
        const input = host.querySelector<HTMLInputElement>('input[aria-label="Work in progress"]')!;
        input.focus();
        await act(async () => { heading.append(document.createTextNode(' refreshed')); });
        expect(document.activeElement).toBe(input);
    });
    it.each(['focusin', 'pointerdown', 'keydown', 'input'] as const)('respects user %s before the response', async (event) => {
        const state = await mountDeferred();
        const input = host.querySelector<HTMLInputElement>('input[aria-label="Work in progress"]')!;
        if (event === 'focusin') input.focus();
        else input.dispatchEvent(new Event(event, { bubbles: true }));
        await act(async () => state.resolve());
        expect(document.activeElement).not.toBe(host.querySelector('main h1'));
        if (event === 'focusin') expect(document.activeElement).toBe(input);
    });
    it('cancels the intent on query-only navigation', async () => {
        const state = await mountDeferred(); await go('/courses?q=next');
        await act(async () => state.resolve());
        expect(document.activeElement).not.toBe(host.querySelector('main h1'));
    });
    it('cannot focus a superseded route after navigation away', async () => {
        const state = await mountDeferred(); await go('/missing');
        const heading = host.querySelector('main h1'); expect(document.activeElement).toBe(heading);
        await act(async () => state.resolve());
        expect(host.textContent).not.toContain('Delayed route heading'); expect(document.activeElement).toBe(heading);
    });
    it('cancels a pending intent when an installed session is replaced', async () => {
        const state = await mountDeferred(); await login('First session', 'Instructor');
        await act(async () => state.resolve());
        expect(document.activeElement).not.toBe(host.querySelector('main h1'));
    });
    it('focuses the actual owned Course heading when its GET completes', async () => {
        let resolve!: (value: Response) => void;
        fetcher.mockImplementation((url: string) => {
            const path = new URL(url).pathname;
            if (path === `/api/instructor/courses/${id}`) return new Promise<Response>((done) => { resolve = done; });
            if (path.endsWith('/skill-graph')) return Promise.resolve(json({ courseId: id, skills: [], prerequisites: [], mappings: [] }));
            return Promise.resolve(json(page));
        });
        await mount('/courses'); await login('Instructor', 'Instructor'); await go(`/teach/courses/${id}`);
        expect(host.querySelector('main h1')).toBeNull();
        await act(async () => resolve(json({ id, title: 'Delayed owned Course', description: 'Synthetic course', publicationStatus: 'hidden', prerequisiteDescription: null, chapters: [] })));
        expect(host.querySelector('main h1')?.textContent).toBe('Delayed owned Course');
        expect(document.activeElement).toBe(host.querySelector('main h1'));
    });
});

describe('FE28 production activation and shell integration', () => {
    it.each(['Learner', 'Instructor'] as const)('delivers notifications and a current header bell for %s without marking on open', async (role) => {
        await mount('/courses'); await login('Notice reader', role); fetcher.mockClear();
        const bell = host.querySelector<HTMLAnchorElement>('header a[href="/notifications"]')!; expect(bell).not.toBeNull();
        await act(async () => bell.click()); expect(location.pathname).toBe('/notifications'); expect(host.querySelector('main h1')?.textContent).toBe('Notifications');
        expect(host.querySelector('header a[href="/notifications"]')?.getAttribute('aria-current')).toBe('page');
        expect(host.querySelector('header nav [aria-current]')).toBeNull();
        expect(fetcher.mock.calls.map(([url, init]) => [new URL(url).pathname, init.method])).toEqual(expect.arrayContaining([
            ['/api/me/notifications', 'GET'], ['/api/me/notifications/unread-count', 'GET'],
        ]));
        expect(fetcher.mock.calls.every(([, init]) => init.method === 'GET')).toBe(true);
    });
    it('redirects anonymous deep links to sign-in without a notification request or arbitrary return capture', async () => {
        await mount('/notifications?returnTo=https://outside.test'); expect(location.pathname).toBe('/login'); expect(fetcher).not.toHaveBeenCalled(); expect(auth.consumeReturn()).toBe('/courses');
    });
    it('denies Administrator while retaining its session, hides the bell and never requests notifications', async () => {
        await mount('/courses'); await login('Administrator', 'Administrator'); fetcher.mockClear(); await go('/notifications');
        expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page"); expect(auth.isAuthenticated).toBe(true);
        expect(host.querySelector('header a[href="/notifications"]')).toBeNull(); expect(fetcher).not.toHaveBeenCalled();
    });
    it('waits for session restoration before mounting the notification page and issuing protected reads', async () => {
        let release!: (value: Response) => void;
        fetcher.mockImplementation((url: string) => new URL(url).pathname === '/api/auth/refresh' ? new Promise<Response>((done) => { release = done; })
            : Promise.resolve(json(new URL(url).pathname.endsWith('unread-count') ? { unreadCount: 0 } : { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })));
        window.history.replaceState(null, '', '/notifications');
        await act(async () => root.render(<ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider refreshSessions><Probe /><AppRouter /></AuthProvider></BrowserRouter></ThemeProvider>));
        expect(host.textContent).toContain('Restoring your session'); expect(fetcher.mock.calls.every(([url]) => new URL(url).pathname === '/api/auth/refresh')).toBe(true);
        await act(async () => release(json(loginResponse('Restored learner')))); expect(location.pathname).toBe('/notifications'); expect(host.querySelector('main h1')?.textContent).toBe('Notifications');
    });
    it('preserves dirty-editor interception for a plain bell click and native modified clicks', async () => {
        let proceed: (() => void) | undefined;
        function DirtyEditor() { useNavigationGuard((next) => { proceed = next; return true; }); return <h1>Unsaved draft</h1>; }
        window.history.replaceState(null, '', '/courses');
        await act(async () => root.render(<ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider><Probe /><AppRouter catalogue={<DirtyEditor />} /></AuthProvider></BrowserRouter></ThemeProvider>));
        await login('Teacher', 'Instructor'); const bell = host.querySelector<HTMLAnchorElement>('header a[href="/notifications"]')!;
        const modified = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }); await act(async () => bell.dispatchEvent(modified));
        expect(modified.defaultPrevented).toBe(false); expect(proceed).toBeUndefined();
        const plain = new MouseEvent('click', { bubbles: true, cancelable: true }); await act(async () => bell.dispatchEvent(plain));
        expect(plain.defaultPrevented).toBe(true); expect(location.pathname).toBe('/courses'); expect(proceed).toBeTypeOf('function');
        expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname === '/api/me/notifications')).toBe(false);
        await act(async () => proceed!()); expect(location.pathname).toBe('/notifications'); expect(host.querySelector('main h1')?.textContent).toBe('Notifications');
    });
});

describe('FE11 production activation', () => {
    const assignmentPath = `/courses/${id}/assignments/${id}`, listPath = `/courses/${id}/assessments`;
    function assignmentResponses() {
        const original = fetcher.getMockImplementation()! as (url: string, init?: RequestInit) => Promise<Response>;
        fetcher.mockImplementation((url:string,init?:RequestInit) => {
            const path = new URL(url).pathname;
            if (path === `/api${assignmentPath}`) return Promise.resolve(json({id,courseId:id,lessonId:null,title:'Production assignment',instructions:'**Actual decoded instructions**',deadlineAt:'2026-12-01T00:00:00Z',open:true,submission:null}));
            if (path === `/api/courses/${id}/assignments`) return Promise.resolve(json({content:[{id,courseId:id,lessonId:null,title:'Production assignment',deadlineAt:'2026-12-01T00:00:00Z',open:true,submissionStatus:'none'}],page:0,size:20,totalElements:1,totalPages:1}));
            return original(url,init);
        });
    }
    it.each([assignmentPath,listPath])('anonymous direct entry %s requires login',async path=>{await mount(path);expect(location.pathname).toBe('/login');expect(fetcher).not.toHaveBeenCalled();});
    it.each(['Instructor','Administrator'])('excludes %s from S10 and S13 without protected reads',async role=>{
        await mount('/login');await login('Other role',role);fetcher.mockClear();await go(assignmentPath);expect(host.textContent).toContain("You don't have access to this page");await go(listPath);expect(host.textContent).toContain("You don't have access to this page");expect(fetcher.mock.calls.some(([url])=>new URL(url).pathname.includes('/assignments'))).toBe(false);
    });
    it('production list handoff reaches decoded S13 with My courses navigation and heading focus',async()=>{
        await mount('/login');await login();assignmentResponses();await go(listPath);expect(host.textContent).toContain('Production assignment');
        expect(currentSection(listPath,'Learner')).toBe('/my-courses');expect(currentSection(assignmentPath,'Learner')).toBe('/my-courses');
        await act(async()=>host.querySelector<HTMLAnchorElement>(`a[href="${assignmentPath}"]`)!.click());expect(location.pathname).toBe(assignmentPath);
        expect(host.querySelector('main h1')?.textContent).toBe('Production assignment');expect(host.querySelector('strong')?.textContent).toBe('Actual decoded instructions');expect(document.activeElement).toBe(host.querySelector('main h1'));
    });
    it('invalid assignment UUID causes no production assignment request',async()=>{await mount('/login');await login();fetcher.mockClear();await go(`/courses/${id}/assignments/bad`);expect(host.textContent).toContain('Invalid assignment link.');expect(fetcher.mock.calls.some(([url])=>new URL(url).pathname.includes('/assignments/'))).toBe(false);});
});

it.each(['/courses/one/learn','/courses/one/lessons/two'])('activates FE08 production destination %s only for Learners',path=>{
    expect(isDestinationLive(path,'Learner')).toBe(true);
    expect(isDestinationLive(path,'Instructor')).toBe(false);
    expect(isDestinationLive(path,'Administrator')).toBe(false);
    expect(isDestinationLive(path)).toBe(false);
    expect(currentSection(path,'Learner')).toBe('/my-courses');
});


describe('FE22 production Administrator moderation activation', () => {
    const reports = { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
    it('activates Reports alongside Courses, highlights it and leaves the Administrator start page on Catalogue', async () => {
        await mount('/courses'); await login('Admin', 'Administrator');
        fetcher.mockImplementation((url: string) => Promise.resolve(json(new URL(url).pathname === '/api/admin/content-reports' ? reports : page)));
        await go('/admin/reports');
        expect(host.querySelector('main h1')?.textContent).toBe('Content reports');
        expect(host.querySelector('header nav [aria-current="page"]')?.textContent).toBe('Reports');
        expect(roleStartPath('Administrator')).toBe('/admin');
        expect(WORKSPACE_ROUTES.filter(route => route.id === 'administrator')).toHaveLength(1);
        expect(currentSection('/ADMIN/REPORTS/?status=open', 'Administrator')).toBe('/admin/reports');
        expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname === '/api/admin/content-reports')).toBe(true);
    });
    it('redirects anonymous report entry to Sign in before mounting feature requests', async () => {
        await mount('/admin/reports'); expect(location.pathname).toBe('/login');
        expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname.startsWith('/api/admin/'))).toBe(false);
    });
    it.each(['Learner', 'Instructor'])('denies %s before issuing moderation requests', async role => {
        await mount('/courses'); await login('Other', role); fetcher.mockClear(); await go('/admin/reports');
        expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page");
        expect(host.querySelector('header a[href="/admin/reports"]')).toBeNull();
        expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname.startsWith('/api/admin/'))).toBe(false);
    });
});

// FE20–FE23 bind all five delivered destinations in one Administrator group.
describe('FE21 production Administrator Courses route', () => {
    const adminCourse = { courseId: id, title: 'Server administration row', publicationStatus: 'published', instructorId: id, instructorDisplayName: null };
    function coursesResponse() {
        const original = fetcher.getMockImplementation()! as (url: string, init?: RequestInit) => Promise<Response>;
        fetcher.mockImplementation((url: string, init?: RequestInit) => new URL(url).pathname === '/api/admin/courses'
            ? Promise.resolve(json({ content: [adminCourse], page: 0, size: 20, totalElements: 1, totalPages: 1 })) : original(url, init));
    }
    it('anonymous direct entry goes to login without protected requests', async () => {
        await mount('/admin/courses'); expect(location.pathname).toBe('/login'); expect(fetcher).not.toHaveBeenCalled();
    });
    it.each(['Learner', 'Instructor'])('denies %s before mounting FE21 or requesting courses', async role => {
        await mount('/login'); await login('Other role', role); fetcher.mockClear(); await go('/admin/courses');
        expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page");
        expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname.startsWith('/api/admin/'))).toBe(false);
    });
    it('loads server rows, highlights Courses and keeps Administrator start at the reporting overview', async () => {
        await mount('/login'); await login('Administrator', 'Administrator'); coursesResponse(); fetcher.mockClear(); await go('/admin/courses');
        expect(host.textContent).toContain('Server administration row'); expect(host.textContent).toContain('Name unavailable'); expect(host.textContent).not.toContain('Enrolments');
        expect(host.querySelector('header nav [aria-current="page"]')?.textContent).toBe('Courses'); expect(document.activeElement).toBe(host.querySelector('main h1'));
        expect(roleNavigation('Administrator').map(r => r.href)).toEqual(['/admin', '/admin/users', '/admin/courses', '/admin/reports', '/admin/audit', '/courses']); expect(roleStartPath('Administrator')).toBe('/admin');
        for (const path of ['/admin', '/admin/users', '/admin/courses', '/admin/reports', '/admin/audit']) expect(isDestinationLive(path, 'Administrator')).toBe(true);
        expect(currentSection('/ADMIN/COURSES/?page=1#top', 'Administrator')).toBe('/admin/courses');
        expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(['/api/admin/courses']);
    });
    it('restores before admitting the protected feature and clears its rows on session replacement', async () => {
        let restore!: (value: Response) => void;
        const restoring = new Promise<Response>(resolve => { restore = resolve; });
        const original = fetcher.getMockImplementation()! as (url: string, init?: RequestInit) => Promise<Response>;
        fetcher.mockImplementation((url: string, init?: RequestInit) => new URL(url).pathname === '/api/auth/refresh' ? restoring : original(url, init)); coursesResponse();
        window.history.replaceState(null, '', '/admin/courses');
        await act(async () => root.render(<ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider refreshSessions><Probe /><AppRouter /></AuthProvider></BrowserRouter></ThemeProvider>));
        expect(host.textContent).toContain('Restoring your session'); expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname === '/api/admin/courses')).toBe(false);
        await act(async () => restore(json(loginResponse('Restored Admin', 'Administrator')))); expect(host.textContent).toContain('Server administration row');
        await login('Replaced role', 'Learner'); expect(host.textContent).not.toContain('Server administration row'); expect(host.textContent).toContain("You don't have access to this page");
    });
    it('a protected 401 ends the current session and removes private rows', async () => {
        await mount('/login'); await login('Admin', 'Administrator'); fetcher.mockResolvedValueOnce(json({}, 401)); await go('/admin/courses');
        expect(auth.isAuthenticated).toBe(false); expect(location.pathname).toBe('/login'); expect(host.textContent).not.toContain('Server administration row');
    });
});

it('FE20/FE21/FE22 composition keeps the delivered sibling unique without another role group or navigation registry', () => {
    const routes: RouteObject[] = WORKSPACE_ROUTES.map(route => route.id === 'administrator' && route.index !== true
        ? { ...route, children: route.children!.some(child => child.id === 'admin-reports') ? route.children
            : [...route.children!, { id: 'admin-reports', path: ROUTE_PATHS.ADMIN_REPORTS }] } : route);
    expect(routes.filter(route => route.id === 'administrator')).toHaveLength(1);
    const adminChildren = routes.find(route => route.id === 'administrator')!.children!;
    expect(adminChildren.filter(route => route.id === 'admin-reports')).toHaveLength(1);
    expect(new Set(adminChildren.map(route => route.id)).size).toBe(adminChildren.length);
    expect(roleNavigation('Administrator', routes).map(route => route.href)).toEqual(['/admin', '/admin/users', '/admin/courses', '/admin/reports', '/admin/audit', '/courses']);
    expect(currentSection('/admin/reports', 'Administrator', routes)).toBe('/admin/reports');
    for (const role of ['Learner', 'Instructor'] as const) expect(isDestinationLive('/admin/reports', role, routes)).toBe(false);
    expect(isDestinationLive('/admin/reports', 'Administrator')).toBe(true);
});

// FE10 actual production composition: the Focus shell retains Learner guards and session ownership.
describe('FE10 production routing', () => {
    const quiz='00000000-0000-4000-8000-000000000002', attempt='00000000-0000-4000-8000-000000000003', question='00000000-0000-4000-8000-000000000004';
    const path=`/courses/${id}/quizzes/${quiz}/attempt?attemptId=${attempt}`;
    const active={courseId:id,quizId:quiz,attemptId:attempt,attemptNumber:1,startedAt:'2026-10-25T10:00:00Z',expiresAt:'2026-10-25T10:05:00Z',status:'active',questions:[{questionId:question,position:1,prompt:'Production question',kind:'single_choice',options:['A','B'],selectedOptions:[false,false]}]};
    it('mounts the exact decoded attempt with Focus Theme, no primary navigation, no start, and discards on logout',async()=>{
        await mount('/courses');await login();
        fetcher.mockImplementation(async(url:string)=>new URL(url).pathname.endsWith(`/attempts/${attempt}`)?json(active):json({unreadCount:0}));
        await go(path);expect(host.textContent).toContain('Production question');expect(host.querySelector('header [aria-label="Leave quiz"]')).not.toBeNull();expect(host.querySelector('[aria-label="Primary navigation"]')).toBeNull();
        expect(fetcher.mock.calls.filter(([,init])=>init?.method==='POST')).toHaveLength(1); // sign-in only
        await act(async()=>auth.logout());expect(host.textContent).not.toContain('Production question');expect(location.pathname).toBe('/login');
    });
    it.each(['Instructor','Administrator'])('refuses %s before any Quiz request',async role=>{
        await mount('/courses');await login('Other role',role);fetcher.mockClear();await go(path);expect(host.textContent).toContain("You don't have access to this page");expect(fetcher.mock.calls.some(([url])=>new URL(url).pathname.includes('/attempts'))).toBe(false);
    });
    it('anonymous entry cannot read or start an attempt',async()=>{await mount(path);expect(location.pathname).toBe('/login');expect(fetcher).not.toHaveBeenCalled();});
    it.each(['none', 'pointer', 'keyboard', 'dialog', 'query', 'route', 'session', 'hidden', 'blur'] as const)('delayed Focus main heading respects %s cancellation', async cancellation => {
        await mount('/courses'); await login();
        let release!: () => void; const pending = new Promise<void>(resolve => { release = resolve; });
        fetcher.mockImplementation(async (url: string) => {
            if (new URL(url).pathname.endsWith(`/attempts/${attempt}`)) { await pending; return json(active); }
            return json({ unreadCount: 0 });
        });
        await go(path); expect(host.querySelectorAll('main')).toHaveLength(1); expect(host.querySelector('main h1')).toBeNull();
        if (cancellation === 'pointer') document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        if (cancellation === 'keyboard') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
        if (cancellation === 'dialog') { const dialog = document.createElement('button'); dialog.textContent = 'Dialog action'; host.append(dialog); dialog.focus(); }
        if (cancellation === 'query') await go(path + '&view=1');
        if (cancellation === 'route') await go('/courses');
        if (cancellation === 'session') await act(async () => auth.logout());
        if (cancellation === 'hidden') { vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden'); document.dispatchEvent(new Event('visibilitychange')); }
        if (cancellation === 'blur') window.dispatchEvent(new Event('blur'));
        await act(async () => release());
        const heading = host.querySelector<HTMLElement>('main h1');
        if (cancellation === 'none') { expect(heading?.textContent).toBe('Quiz Attempt 1'); expect(document.activeElement).toBe(heading); }
        else if (cancellation === 'route' || cancellation === 'session') expect(host.textContent).not.toContain('Production question');
        else { expect(host.textContent).toContain('Production question'); expect(heading?.textContent).toBe('Quiz Attempt 1'); expect(document.activeElement).not.toBe(heading); }
    });
    it.each(['none', 'keyboard', 'query', 'query before history', 'session', 'same-user replacement', 'hash'] as const)('internal attempt identity resolution preserves only uncancelled heading intent: %s', async cancellation => {
        await mount('/courses'); await login();
        let releaseHistory!: () => void, releaseAttempt!: () => void;
        const history = new Promise<void>(resolve => { releaseHistory = resolve; });
        const attemptRead = new Promise<void>(resolve => { releaseAttempt = resolve; });
        fetcher.mockImplementation(async (url: string) => {
            const pathname = new URL(url).pathname;
            if (pathname.endsWith(`/quizzes/${quiz}/attempts`)) { await history; return json({ content: [{ ...active, questions: undefined, submittedAt: null, scorePercentage: null }], page: 0, size: 1, totalElements: 1, totalPages: 1 }); }
            if (pathname.endsWith(`/attempts/${attempt}`)) { await attemptRead; return json(active); }
            return json({ unreadCount: 0 });
        });
        await go(path.split('?')[0] + (cancellation === 'hash' ? '?keep=1#question' : '')); expect(host.querySelector('main h1')).toBeNull();
        if (cancellation === 'query before history') await go(path.split('?')[0] + '?view=1');
        if (cancellation === 'same-user replacement') await login('Same account replacement');
        if (cancellation === 'keyboard') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
        if (cancellation === 'session') await act(async () => auth.logout());
        await act(async () => releaseHistory());
        if (cancellation === 'query') await go(path + '&view=1');
        await act(async () => releaseAttempt());
        const heading = host.querySelector<HTMLElement>('main h1');
        if (cancellation === 'session') { expect(location.pathname).toBe('/login'); expect(host.textContent).not.toContain('Production question'); }
        else { expect(host.textContent).toContain('Production question'); expect(heading?.textContent).toBe('Quiz Attempt 1');
            if (cancellation === 'none' || cancellation === 'hash') expect(document.activeElement).toBe(heading); else expect(document.activeElement).not.toBe(heading);
            if (cancellation === 'hash') { expect(location.hash).toBe('#question'); expect(new URLSearchParams(location.search).get('keep')).toBe('1'); } }
    });
    it('real App preferences expose exactly one usable Focus Theme control without mutating the attempt', async () => {
        window.history.replaceState(null, '', '/login');
        await act(async () => root.render(<App />)); await formLogin();
        fetcher.mockImplementation(async (url: string, init?: RequestInit) => {
            if (new URL(url).pathname.endsWith(`/attempts/${attempt}/answers`)) return json({ ...active, questions: [{ ...active.questions[0], selectedOptions: [true, false] }] });
            return new URL(url).pathname.endsWith(`/attempts/${attempt}`) ? json(active) : json({ unreadCount: 0 });
        });
        await act(async () => { window.history.pushState(null, '', path); window.dispatchEvent(new PopStateEvent('popstate')); });
        const answer = host.querySelector<HTMLInputElement>('input[type="radio"]')!;
        await act(async () => answer.click()); await act(async () => vi.advanceTimersByTimeAsync(1000));
        const before = fetcher.mock.calls.length, currentPath = location.href;
        const themeButtons = host.querySelectorAll<HTMLButtonElement>('header button[aria-label^="Theme:"]');
        expect(themeButtons).toHaveLength(1);
        await act(async () => themeButtons[0].click());
        const dark = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find(node => node.textContent?.startsWith('Dark'))!;
        expect(dark).toBeTruthy(); await act(async () => dark.click());
        expect(localStorage.getItem('codemastery.theme')).toBe('dark'); expect(location.href).toBe(currentPath);
        expect(answer.checked).toBe(true); expect(fetcher).toHaveBeenCalledTimes(before);
        // Moving the clock to the original deadline proves Theme did not extend/reset it.
        await act(async () => vi.advanceTimersByTimeAsync(299000));
        expect(answer.disabled).toBe(true); expect(host.textContent).toContain('Time is up.');
        expect(fetcher).toHaveBeenCalledTimes(before);
    });
    it.each([403, 404])('Focus error %s retains one main landmark and focuses its actual recovery heading', async status => {
        await mount('/courses'); await login();
        fetcher.mockImplementation(async (url: string) => new URL(url).pathname.endsWith(`/attempts/${attempt}`) ? json({}, status) : json({ unreadCount: 0 }));
        await go(path);
        expect(host.querySelectorAll('main')).toHaveLength(1);
        const heading = host.querySelector('main h1');
        expect(heading?.textContent).toBe(status === 403 ? 'Access denied' : 'Attempt not available');
        expect(document.activeElement).toBe(heading);
    });
    it.each(['Learner', 'Instructor', 'Administrator'])('direct Focus entry restores %s and focuses only its admitted or denied heading', async role => {
        let restore!: (response: Response) => void, read!: (response: Response) => void;
        const restoring = new Promise<Response>(resolve => { restore = resolve; }), reading = new Promise<Response>(resolve => { read = resolve; });
        fetcher.mockImplementation(async (url: string) => new URL(url).pathname === '/api/auth/refresh' ? restoring
            : new URL(url).pathname.endsWith(`/attempts/${attempt}`) ? reading : json({ unreadCount: 0 }));
        window.history.replaceState(null, '', path);
        await act(async () => root.render(<ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider refreshSessions><Probe /><AppRouter /></AuthProvider></BrowserRouter></ThemeProvider>));
        const main = host.querySelector('main'); expect(main).not.toBeNull();
        await act(async () => restore(json(loginResponse('Restored account', role))));
        if (role === 'Learner') {
            expect(host.querySelector('main')).toBe(main);
            await act(async () => read(json(active)));
        } else {
            expect(host.textContent).toContain("You don't have access to this page");
            expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname.includes('/attempts/'))).toBe(false);
        }
        expect(document.activeElement).toBe(host.querySelector('main h1'));
    });
});
it('FE10 malformed result identity is contained locally without an operation dispatch',async()=>{await mount('/courses');await login();fetcher.mockClear();await go(`/courses/${id}/attempts/not-a-uuid?quizId=${id}`);expect(host.textContent).toContain("We can't show this result from this link");expect(fetcher.mock.calls.some(([url])=>new URL(url).pathname.includes('/attempts/'))).toBe(false);});

describe('FE12 production Mastery Map and FE09 diagnostic activation', () => {
    const lessonId = '00000000-0000-4000-8000-000000000031', skillId = '00000000-0000-4000-8000-000000000041';
    const mapPath = `/courses/${id}/mastery`, diagnosticPath = `/courses/${id}/diagnostic`;
    function masteryResponses(placementOffered = false) {
        fetcher.mockImplementation((url: string) => {
            const path = new URL(url).pathname;
            if (path === `/api/courses/${id}/mastery-map`) return Promise.resolve(json({ courseId: id, learnerId: id, adaptiveEnabled: true, skills: [{ id: skillId, name: 'Production loops', description: null, state: 'weak', prerequisiteSkillIds: [], relatedLessonIds: [lessonId], latestScore: 40, latestAssessedAt: '2026-10-24T10:00:00Z' }] }));
            if (path === `/api/courses/${id}/adaptive-guidance`) return Promise.resolve(json({ courseId: id, adaptiveEnabled: true, placementOffered, placementQuizId: placementOffered ? skillId : null, currentRecommendation: null, lessons: [{ lessonId, unmasteredPrerequisiteSkillIds: [] }] }));
            if (path === `/api/courses/${id}/progress`) return Promise.resolve(json({ courseId: id, title: 'Course details', membershipStatus: 'active', completedLessons: 0, totalLessons: 1, progressPercentage: 0, isComplete: false, nextLessonId: lessonId, lessons: [{ lessonId, completed: false, masterySkipped: false }] }));
            if (path === `/api/courses/${id}/quizzes/${skillId}/attempts`) return Promise.resolve(json({ content: [], page: 0, size: 1, totalElements: 0, totalPages: 0 }));
            if (path === `/api/courses/${id}`) return Promise.resolve(json({ ...detail, syllabus: [{ id, title: 'Chapter', position: 1, lessons: [{ id: lessonId, title: 'Production lesson', position: 1 }] }] }));
            if (path === '/api/me/notifications/unread-count') return Promise.resolve(json({ unreadCount: 0 }));
            return Promise.resolve(json(page));
        });
    }
    const requested = () => fetcher.mock.calls.map(([url]) => new URL(url).pathname);
    it.each([mapPath, diagnosticPath])('anonymous direct entry %s requires login without a protected read', async (path) => {
        await mount(path); expect(location.pathname).toBe('/login'); expect(requested().some((p) => p.includes('mastery-map') || p.includes('adaptive-guidance'))).toBe(false);
    });
    it.each(['Instructor', 'Administrator'])('excludes %s from S14 and S9 without adaptive reads', async (role) => {
        await mount('/login'); await login('Other role', role); fetcher.mockClear();
        for (const path of [mapPath, diagnosticPath]) { await go(path); expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page"); }
        expect(requested().some((p) => p.includes('mastery-map') || p.includes('adaptive-guidance'))).toBe(false);
    });
    it('a Learner reaches the decoded live map under My courses with heading focus, and the diagnostic offer opens live S9', async () => {
        await mount('/login'); await login(); masteryResponses(true); await go(mapPath);
        for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
        expect(host.querySelector('main h1')?.textContent).toBe('Mastery Map'); expect(document.activeElement).toBe(host.querySelector('main h1'));
        expect(host.textContent).toContain('Production loops'); expect(host.textContent).toContain('Mastery states reflect the latest submitted quiz evidence for each skill.');
        expect(currentSection(mapPath, 'Learner')).toBe('/my-courses'); expect(currentSection(diagnosticPath, 'Learner')).toBe('/my-courses');
        await click('Start diagnostic'); for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
        expect(location.pathname).toBe(diagnosticPath); expect(host.querySelector('main h1')?.textContent).toBe('Placement diagnostic');
        expect(requested()).toContain(`/api/courses/${id}/quizzes/${skillId}/attempts`); expect(fetcher.mock.calls.filter(([url, init]) => new URL(url).pathname.includes('/quizzes/') && (init as RequestInit | undefined)?.method !== 'GET')).toEqual([]);
    });
});

describe('FE09 live route composition',()=>{
    const first='00000000-0000-4000-8000-000000000051',second='00000000-0000-4000-8000-000000000052',skill='00000000-0000-4000-8000-000000000053',quiz='00000000-0000-4000-8000-000000000054';
    let offered:boolean,enabled:boolean,mapEnabled:boolean,historyReads:number;
    function install(quizList?: Promise<Response>){fetcher.mockImplementation(async(url:string,init:RequestInit={})=>{
        const u=new URL(url),p=u.pathname;
        if(p==='/api/me/notifications/unread-count')return json({unreadCount:0});
        if(p===`/api/courses/${id}`)return json({...detail,syllabus:[{id,title:'Chapter',position:1,lessons:[{id:first,title:'First canonical',position:1},{id:second,title:'Second target',position:2}]}]});
        if(p===`/api/courses/${id}/progress`)return json({courseId:id,title:course.title,membershipStatus:'active',completedLessons:0,totalLessons:2,progressPercentage:0,isComplete:false,nextLessonId:first,lessons:[first,second].map(lessonId=>({lessonId,completed:false,masterySkipped:false}))});
        if(p===`/api/courses/${id}/resume`)return json({courseId:id,resumeLessonId:second,nextLessonId:second});
        if(p===`/api/courses/${id}/mastery-map`)return json({courseId:id,learnerId:id,adaptiveEnabled:mapEnabled,skills:[{id:skill,name:'Server skill',description:null,state:offered?'unknown':'learning',prerequisiteSkillIds:[],relatedLessonIds:[first,second],latestScore:offered?null:65,latestAssessedAt:offered?null:'2026-10-24T10:00:00Z'}]});
        if(p===`/api/courses/${id}/adaptive-guidance`)return json({courseId:id,adaptiveEnabled:enabled,placementOffered:enabled&&offered,placementQuizId:enabled&&offered?quiz:null,currentRecommendation:enabled&&!offered?{type:'continue',targetLessonId:second,reason:'Server guidance verbatim',recommendedAt:'2026-10-24T10:00:00Z',targetCompleted:false}:null,lessons:[first,second].map(lessonId=>({lessonId,unmasteredPrerequisiteSkillIds:[]}))});
        if(p.endsWith('/practice-recommendation'))return json({courseId:id,lessonId:p.split('/').at(-2),adaptiveEnabled:enabled,recommendation:enabled&&!offered?{quizId:quiz,quizTitle:'Server practice',difficulty:'medium',targetDifficulty:'medium',fallback:false,skillId:skill,skillName:'Server skill',skillState:'learning',reason:'Verbatim practice'}:null});
        if(p===`/api/courses/${id}/lessons/${first}`)return json({id:first,courseId:id,chapterId:id,title:'First canonical',contentMarkdown:'Actual production reader',materials:[]});
        if(quizList && p===`/api/courses/${id}/quizzes`)return quizList;
        if(p===`/api/courses/${id}/quizzes/${quiz}/attempts`&&init.method==='GET'){
            const size=quizList?20:1;
            historyReads++;expect(u.searchParams.get('page')).toBe('0');expect(u.searchParams.get('size')).toBe(String(size));
            return json({content:[],page:0,size,totalElements:0,totalPages:0});
        }
        return json({},404);
    });}
    beforeEach(()=>{offered=false;enabled=true;mapEnabled=true;historyReads=0;});
    it('S7 reads guidance once through route composition and practice for its visible target, preserving native hrefs',async()=>{
        await mount('/courses');await login();install();await go(`/courses/${id}/learn`);
        expect(host.textContent).toContain('Server guidance verbatim');await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Next entry"]')!.click());expect(host.textContent).toContain('Server practice');
        expect(host.querySelector('a[href$="/quizzes/'+quiz+'"]')?.textContent).toContain('Start practice');expect(host.querySelector('a[href$="/mastery"]')).not.toBeNull();
        const links=[...host.querySelectorAll<HTMLAnchorElement>('a')];const practice=links.find(a=>a.textContent?.includes('Start practice'))!;
        const before=location.pathname;let native=true;await act(async()=>{native=practice.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true}));});expect(native).toBe(true);expect(location.pathname).toBe(before);
        expect(fetcher.mock.calls.filter(([url])=>new URL(url).pathname.endsWith('/adaptive-guidance'))).toHaveLength(1);
        expect(fetcher.mock.calls.filter(([url])=>new URL(url).pathname.endsWith('/practice-recommendation')).at(-1)![0]).toContain(`/lessons/${second}/`);
        expect(fetcher.mock.calls.filter(([,init])=>init?.method==='POST')).toHaveLength(1); // Only the explicit login.
    });
    it('ignores a practice click from the previous generation before a same-user sign-in renders', async () => {
        await mount('/courses'); await login(); install();
        const path = `/courses/${id}/learn`;
        await go(path);
        await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Next entry"]')!.click());
        const practice = host.querySelector<HTMLAnchorElement>(`a[href$="/quizzes/${quiz}"]`)!;
        const generation = auth.generation;
        fetcher.mockResolvedValueOnce(json(loginResponse()));
        await act(async () => {
            await auth.login({ email: 'learner@example.com', password: 'synthetic' });
            expect(auth.generation).toBeGreaterThan(generation);
            expect(practice.isConnected).toBe(true);
            practice.click();
        });
        expect(location.pathname).toBe(path);
        expect(history.state.usr?.quizId).toBeUndefined();
    });
    it.each(['learn', `lessons/${first}`])('practice from %s carries only hints until the authoritative summary arrives', async (source) => {
        let finish!: (response: Response) => void;
        const list = new Promise<Response>(resolve => { finish = resolve; });
        await mount('/courses'); await login(); install(list); fetcher.mockClear();
        await go(`/courses/${id}/${source}`);
        await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Next entry"]')?.click());
        const practice = host.querySelector<HTMLAnchorElement>(`a[href$="/quizzes/${quiz}"]`)!;
        expect(practice.textContent).toContain('Start practice');
        await act(async () => practice.click());
        expect(host.querySelector('main h1')?.textContent).toBe('Server practice');
        expect(Object.keys(history.state.usr).sort()).toEqual(['courseId', 'difficulty', 'docInstance', 'provisionalTitle', 'quizId', 'sessionGeneration', 'userId']);
        expect(host.textContent).toContain('Medium');
        await act(async () => finish(json({ page: 0, size: 100, totalElements: 1, totalPages: 1, content: [
            { id: quiz, courseId: id, title: 'Authoritative practice', kind: 'practice', published: true, questionCount: 1, timeLimitSeconds: 300 },
        ] })));
        expect(host.querySelector('main h1')?.textContent).toBe('Authoritative practice');
        expect(host.textContent).toContain('Medium');
        expect([...host.querySelectorAll('dt')].map(term => term.textContent)).not.toContain('Course');
        expect(historyReads).toBe(1);
        expect(fetcher.mock.calls.some(([,init]) => init?.method === 'POST')).toBe(false);
    });
    it('S7 placement Skip follows progress canonical next, saves no preference and offers again on a later visit',async()=>{
        await mount('/courses');await login();offered=true;install();await go(`/courses/${id}/learn`);
        expect(host.querySelector('a[href$="/diagnostic"]')?.textContent).toBe('Start diagnostic');
        const skip=[...host.querySelectorAll<HTMLAnchorElement>('a')].find(a=>a.textContent==='Skip and start from the beginning')!;expect(skip.getAttribute('href')).toBe(`/courses/${id}/lessons/${first}`);
        const storage=[localStorage.length,sessionStorage.length];fetcher.mockClear();await act(async()=>skip.click());expect(location.pathname).toBe(`/courses/${id}/lessons/${first}`);expect(host.textContent).toContain('Actual production reader');
        expect(fetcher.mock.calls.filter(([,init])=>init?.method==='POST')).toHaveLength(0);expect([localStorage.length,sessionStorage.length]).toEqual(storage);
        await go(`/courses/${id}/learn`);expect(host.textContent).toContain('Take a short placement diagnostic');await click('Start diagnostic');expect(location.pathname).toBe(`/courses/${id}/diagnostic`);expect(historyReads).toBe(1);
        expect(fetcher.mock.calls.some(([,init])=>init?.method==='POST')).toBe(false);
    });
    it('mixed adaptive flags fail advisory composition without preventing canonical course access',async()=>{
        await mount('/courses');await login();mapEnabled=false;install();await go(`/courses/${id}/learn`);
        expect(host.textContent).toContain('First canonical');expect(host.textContent).toContain("Couldn't load course skills");expect(host.textContent).not.toContain('Server guidance verbatim');expect(host.textContent).not.toContain('Server practice');
    });
});


describe('FE23 real reporting route registration', () => {
    const emptyPage = { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
    it.each(['/admin', '/admin/audit'])('guards %s before fetching and activates the real Administrator screen', async path => {
        await mount(path); expect(location.pathname).toBe('/login'); expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname.startsWith('/api/admin/'))).toBe(false);
        await login('Administrator', 'Administrator'); fetcher.mockResolvedValue(json(emptyPage)); fetcher.mockClear(); await go(path);
        expect(host.querySelector('main h1')?.textContent).toBe(path === '/admin' ? 'Platform overview' : 'Audit log');
        expect(host.querySelector('header nav [aria-current="page"]')?.textContent).toBe(path === '/admin' ? 'Overview' : 'Audit log');
        expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([path === '/admin' ? '/api/admin/metrics/courses' : '/api/admin/audit-logs']);
    });
    it.each(['Learner', 'Instructor'])('never admits %s or fetches reporting data', async role => {
        await mount('/login'); await login('Other role', role); fetcher.mockClear();
        for (const path of ['/admin', '/admin/audit']) { await go(path); expect(host.textContent).toContain("You don't have access"); }
        expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname.startsWith('/api/admin/'))).toBe(false);
    });
    it('uses /admin for Administrator root and logo destinations', async () => {
        await mount('/login'); await login('Administrator', 'Administrator'); fetcher.mockResolvedValue(json(emptyPage)); await go('/');
        expect(location.pathname).toBe('/admin'); expect(host.querySelector('header a[aria-label="CodeMastery home"]')?.getAttribute('href')).toBe('/admin');
    });
});

describe('FE20/FE23 shared transport and departed screen ownership', () => {
    it.each([
        ['/admin', '/admin/users', 403, 'Users'],
        ['/admin/users', '/admin', 403, 'Platform overview'],
        ['/admin', '/admin/users', 401, 'Sign in'],
    ] as const)('delivered %s refusal after departure to %s (status %s) respects screen/session ownership', async (from, to, status, heading) => {
        await mount('/courses'); await login('Administrator', 'Administrator');
        let deliver!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>(resolve => { deliver = resolve; }));
        await go(from);
        const dispatched = fetcher.mock.calls.at(-1)!;
        expect(new URL(dispatched[0]).pathname).toBe(from === '/admin' ? '/api/admin/metrics/courses' : '/api/admin/users');
        await go(to); expect(dispatched[1].signal?.aborted).toBe(true);
        expect(host.querySelector('main h1')?.textContent).toBe(to === '/admin' ? 'Platform overview' : 'Users');
        const refused = new Response('{}', { status, headers: { 'Content-Type': 'application/problem+json' } });
        const body = vi.spyOn(refused, 'json').mockReturnValue(new Promise(() => {}));
        await act(async () => deliver(refused));
        expect(host.querySelector('main h1')?.textContent).toBe(heading);
        expect(auth.isAuthenticated).toBe(status !== 401);
        expect(location.pathname).toBe(status === 401 ? '/login' : to);
        expect(body).not.toHaveBeenCalled();
        if (to === '/admin/users' && status === 403) expect(host.textContent).toContain(adminUser.email);
    });

    it.each([401, 403])('isolates a replacement Administrator from a delivered old-session %s', async status => {
        await mount('/courses'); await login('Original Administrator', 'Administrator');
        let deliver!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>(resolve => { deliver = resolve; }));
        await go('/admin'); const old = fetcher.mock.calls.at(-1)!;
        expect(new URL(old[0]).pathname).toBe('/api/admin/metrics/courses');
        const generation = auth.generation;
        await login('Replacement Administrator', 'Administrator');
        expect(auth.generation).toBeGreaterThan(generation); expect(old[1].signal?.aborted).toBe(true);
        const refusal = new Response(new ReadableStream(), { status, headers: { 'Content-Type': 'application/problem+json' } });
        const body = vi.spyOn(refusal, 'json');
        await act(async () => deliver(refusal));
        expect(auth.isAuthenticated).toBe(true); expect(location.pathname).toBe('/admin');
        expect(host.querySelector('main h1')?.textContent).toBe('Platform overview');
        expect(host.textContent).toContain('Replacement Administrator'); expect(body).not.toHaveBeenCalled();
    });

    it('does not let a departed reporting instance deny a new instance of the same route', async () => {
        await mount('/courses'); await login('Administrator', 'Administrator');
        let deliver!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>(resolve => { deliver = resolve; }));
        await go('/admin'); const old = fetcher.mock.calls.at(-1)!;
        await go('/admin/users'); await go('/admin');
        expect(old[1].signal?.aborted).toBe(true);
        expect(fetcher.mock.calls.filter(([url]) => new URL(url).pathname === '/api/admin/metrics/courses')).toHaveLength(2);
        const refusal = new Response(new ReadableStream(), { status: 403, headers: { 'Content-Type': 'application/problem+json' } });
        const body = vi.spyOn(refusal, 'json'); await act(async () => deliver(refusal));
        expect(location.pathname).toBe('/admin'); expect(auth.isAuthenticated).toBe(true);
        expect(host.querySelector('main h1')?.textContent).toBe('Platform overview'); expect(body).not.toHaveBeenCalled();
    });

    it('withdraws same-screen admission for a superseded reporting read even after its replacement succeeded', async () => {
        await mount('/courses'); await login('Administrator', 'Administrator');
        let deliver!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>(resolve => { deliver = resolve; }));
        await go('/admin'); const old = fetcher.mock.calls.at(-1)!;
        await click('Refresh'); expect(old[1].signal?.aborted).toBe(true);
        expect(host.textContent).toContain('No courses yet');
        const refusal = new Response(new ReadableStream(), { status: 403, headers: { 'Content-Type': 'application/problem+json' } });
        const body = vi.spyOn(refusal, 'json'); await act(async () => deliver(refusal));
        expect(auth.isAuthenticated).toBe(true); expect(location.pathname).toBe('/admin');
        expect(host.textContent).toContain("You don't have access to this page");
        expect(host.textContent).not.toContain('No courses yet'); expect(body).not.toHaveBeenCalled();
    });

    it.each([401, 403])('preserves a renewed bearer while applying old-bearer %s to the current reporting owner', async status => {
        fetcher.mockResolvedValueOnce(json(loginResponse('Administrator', 'Administrator')));
        window.history.replaceState(null, '', '/profile');
        await act(async () => root.render(<ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider refreshSessions><Probe /><AppRouter /></AuthProvider></BrowserRouter></ThemeProvider>));
        expect(auth.isAuthenticated).toBe(true);
        const generation = auth.generation, sessionSignal = auth.sessionSignal;
        let deliver!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>(resolve => { deliver = resolve; }));
        await go('/admin'); const old = fetcher.mock.calls.at(-1)!;
        // The actual provider rotates in-place after 14 minutes, retaining the screen/request owner.
        fetcher.mockImplementationOnce(async () => json(loginResponse('Administrator', 'Administrator')));
        await act(async () => vi.advanceTimersByTime(840_000));
        expect(auth.generation).toBe(generation); expect(auth.sessionSignal).toBe(sessionSignal);
        expect(old[1].signal?.aborted).toBe(false);
        expect(host.querySelector('main h1')?.textContent, JSON.stringify(fetcher.mock.calls.map(([url]) => new URL(url).pathname))).toBe('Platform overview');
        await click('Refresh'); const renewed = fetcher.mock.calls.at(-1)!;
        expect(new URL(renewed[0]).pathname).toBe('/api/admin/metrics/courses');
        expect(renewed[1].headers.get('Authorization')).not.toBe(old[1].headers.get('Authorization'));
        const refusal = new Response(new ReadableStream(), { status, headers: { 'Content-Type': 'application/problem+json' } });
        const body = vi.spyOn(refusal, 'json'); await act(async () => deliver(refusal));
        expect(auth.isAuthenticated).toBe(true); expect(auth.generation).toBe(generation);
        expect(sessionSignal?.aborted).toBe(false); expect(location.pathname).toBe('/admin');
        expect(host.textContent).toContain(status === 403 ? "You don't have access to this page" : 'No courses yet');
        expect(body).not.toHaveBeenCalled();
    });

    it('owns canonical CT12 Actor searches independently of Audit reads and observes superseded Actor refusals', async () => {
        await mount('/courses'); await login('Administrator', 'Administrator');
        let deliverAudit!: (response: Response) => void, deliverActor!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise<Response>(resolve => { deliverAudit = resolve; }));
        await go('/admin/audit'); const auditRead = fetcher.mock.calls.at(-1)!;
        expect(new URL(auditRead[0]).pathname).toBe('/api/admin/audit-logs');
        const search = async (query: string) => {
            const input = host.querySelector<HTMLInputElement>('section[aria-label="Actor filter"] input')!;
            await act(async () => {
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, query);
                input.dispatchEvent(new Event('input', { bubbles: true }));
            });
            await act(async () => host.querySelector('form[aria-label="Actor search"]')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
        };
        fetcher.mockImplementationOnce(() => new Promise<Response>(resolve => { deliverActor = resolve; }));
        await search('obsolete'); const oldActor = fetcher.mock.calls.at(-1)!;
        expect(new URL(oldActor[0]).pathname).toBe('/api/admin/users');
        expect(new URL(oldActor[0]).searchParams.get('query')).toBe('obsolete');
        await search('directory'); const currentActor = fetcher.mock.calls.at(-1)!;
        expect(new URL(currentActor[0]).searchParams.get('query')).toBe('directory');
        expect(oldActor[1].signal?.aborted).toBe(true); expect(auditRead[1].signal?.aborted).toBe(false);
        expect(currentActor[1].headers.get('Authorization')).toBe(auditRead[1].headers.get('Authorization'));
        expect(host.textContent).toContain(adminUser.email);
        await act(async () => deliverAudit(json({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })));
        expect(host.textContent).toContain('No entries match these filters'); expect(host.textContent).toContain(adminUser.email);
        const refusal = new Response(new ReadableStream(), { status: 403, headers: { 'Content-Type': 'application/problem+json' } });
        const body = vi.spyOn(refusal, 'json'); await act(async () => deliverActor(refusal));
        expect(auth.isAuthenticated).toBe(true); expect(host.textContent).toContain("You don't have access to this page");
        expect(host.textContent).not.toContain(adminUser.email); expect(body).not.toHaveBeenCalled();
    });
});

describe('FE20 production Administrator Users route', () => {
    it('activates exactly one delivered Users destination in the native role group', () => {
        const groups = WORKSPACE_ROUTES.filter(r => r.id === 'administrator');
        expect(groups).toHaveLength(1); expect(groups[0].children?.filter(r => r.id === 'admin-users')).toHaveLength(1);
        expect(isDestinationLive('/ADMIN/USERS/', 'Administrator')).toBe(true);
        expect(currentSection('/admin/users?query=x#top', 'Administrator')).toBe('/admin/users');
        expect(roleStartPath('Administrator')).toBe('/admin');
    });
    it('redirects anonymous direct entry before any private request', async () => {
        await mount('/admin/users'); expect(location.pathname).toBe('/login'); expect(fetcher).not.toHaveBeenCalled();
    });
    it.each(['Learner', 'Instructor'])('refuses %s without mounting or reading the directory', async role => {
        await mount('/login'); await login('Other', role); fetcher.mockClear(); await go('/admin/users');
        expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page");
        expect(host.textContent).not.toContain(adminUser.email); expect(fetcher.mock.calls.some(([url]) => new URL(url).pathname.startsWith('/api/admin/users'))).toBe(false);
    });
    it('reaches Users through navigation, focuses its heading and uses the actual shared transport', async () => {
        await mount('/login'); await login('Administrator', 'Administrator'); await go('/courses'); fetcher.mockClear(); await click('Users');
        expect(location.pathname).toBe('/admin/users'); expect(host.querySelector('main h1')?.textContent).toBe('Users');
        expect(host.querySelector('header nav [aria-current="page"]')?.textContent).toBe('Users'); expect(document.activeElement).toBe(host.querySelector('main h1'));
        expect(host.textContent).toContain(adminUser.email); expect(host.textContent).not.toContain('Sample user');
        const calls = fetcher.mock.calls.filter(([url]) => new URL(url).pathname === '/api/admin/users'); expect(calls).toHaveLength(1); expect(calls[0][1].headers.has('Authorization')).toBe(true);
        expect(calls[0][1].cache).toBe('no-store');
    });
    it('waits for restore and clears directory and detail on session replacement', async () => {
        let restore!: (response: Response) => void; const response = new Promise<Response>(r => { restore = r; });
        fetcher.mockImplementation((url: string) => Promise.resolve(new URL(url).pathname === '/api/auth/refresh' ? response : json(adminUsersPage)));
        window.history.replaceState(null, '', '/admin/users');
        await act(async () => root.render(<ThemeProvider theme={appTheme}><BrowserRouter><AuthProvider refreshSessions><Probe /><AppRouter /></AuthProvider></BrowserRouter></ThemeProvider>));
        expect(host.textContent).toContain('Restoring your session'); expect(fetcher).toHaveBeenCalledTimes(1); expect(location.pathname).toBe('/admin/users');
        await act(async () => restore(json(loginResponse('Restored Administrator', 'Administrator')))); expect(host.textContent).toContain(adminUser.email);
        await act(async () => [...host.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute('aria-label') === `View user: ${adminUser.displayName}`)!.click());
        expect([...document.querySelectorAll('[role="dialog"]')].some(dialog => dialog.textContent?.includes(adminUser.email))).toBe(true);
        await login('Learner replacement', 'Learner'); expect(host.textContent).not.toContain(adminUser.email); expect([...document.querySelectorAll('[role="dialog"]')].some(dialog => dialog.textContent?.includes(adminUser.email))).toBe(false);
    });
    it('withdraws Users immediately at 403 headers even when its error body never completes', async () => {
        await mount('/login'); await login('Administrator', 'Administrator'); await go('/admin/users');
        expect(host.textContent).toContain(adminUser.email);
        const refused = new Response('{}', { status: 403, headers: { 'Content-Type': 'application/problem+json' } });
        const body = vi.spyOn(refused, 'json').mockReturnValue(new Promise(() => {})); fetcher.mockResolvedValueOnce(refused);
        await click('Refresh users');
        expect(host.querySelector('main h1')?.textContent).toBe("You don't have access to this page");
        expect(host.textContent).not.toContain(adminUser.email); expect(host.querySelector('main form')).toBeNull();
        expect(auth.isAuthenticated).toBe(true); expect(body).not.toHaveBeenCalled();
    });
    it('uses the canonical current-401 session-ended path', async () => {
        await mount('/login'); await login('Administrator', 'Administrator');
        fetcher.mockResolvedValueOnce(json({}, 401)); await go('/admin/users');
        expect(auth.isAuthenticated).toBe(false); expect(location.pathname).toBe('/login'); expect(host.textContent).not.toContain(adminUser.email);
    });
});

describe('PR #345 navigation semantics: returns, history memory and restoration', () => {
    const c = '/courses/00000000-0000-4000-8000-0000000000aa', other = '/courses/00000000-0000-4000-8000-0000000000bb';
    let at: ReturnType<typeof useLocation>;
    function Where() { at = useLocation(); navigate = useNavigate(); return null; }
    function Screen({ title, back }: { title: string; back?: Crumb }) {
        const [view, setView] = useEntryState<'graph' | 'list'>('test.view', 'graph');
        return <><PageHeader title={title} back={back} /><button type="button" onClick={() => setView('list')}>List</button><output>{view}</output></>;
    }
    const routes = <Routes>
        <Route path="/courses" element={<Screen key="catalogue" title="Catalogue" />} />
        <Route path="/courses/:courseId" element={<Screen key="Course details" title="Course details" back={{ label: 'Catalogue', href: '/courses' }} />} />
        <Route path="/courses/:courseId/learn" element={<Screen key="Workspace" title="Workspace" back={{ label: 'My courses', href: '/my-courses', contextual: true }} />} />
        <Route path="/courses/:courseId/mastery" element={<Screen key="Mastery Map" title="Mastery Map" back={{ label: 'Course title', href: `${c}/learn`, contextual: true }} />} />
        <Route path="/courses/:courseId/assessments" element={<Screen key="Assessments" title="Assessments" back={{ label: 'Course path', href: `${c}/learn`, contextual: true }} />} />
        <Route path="/courses/:courseId/lessons/:lessonId" element={<Screen key="Lesson" title="Lesson" back={{ label: 'Course title', href: `${c}/learn`, contextual: true }} />} />
        <Route path="/my-courses" element={<Screen key="mine" title="My courses" />} />
    </Routes>;
    async function start(path: string, scope = 's1', fresh = true) {
        // A fresh document has a new router; the same router with another scope models a session change.
        if (fresh) await act(async () => root.render(null));
        await act(async () => root.render(<MemoryRouter initialEntries={[path]}><NavigationHistoryProvider scope={scope} describe={(pathname) => returnPlace(pathname, 'Learner')}><Where />{routes}</NavigationHistoryProvider></MemoryRouter>));
    }
    const backLink = () => host.querySelector<HTMLAnchorElement>('main header a, header a')!;
    const title = () => host.querySelector('h1')!.textContent;
    async function press(element: Element, init: MouseEventInit = {}) {
        let event!: MouseEvent;
        await act(async () => { event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }); element.dispatchEvent(event); });
        return event;
    }
    it('labels returns from the route registry and refuses unknown, ineligible and non-returnable places', () => {
        expect(returnPlace(`${c}/mastery`, 'Learner')).toEqual({ label: 'Mastery Map', lineage: ['learner-mastery', 'learner-course', 'my-courses'], scope: c.split('/')[2] });
        expect(returnPlace('/courses', undefined)).toEqual({ label: 'Catalogue', lineage: ['catalogue-index'], scope: undefined });
        expect(returnPlace(`${c}/quizzes/q/attempt`, 'Learner')).toBeNull();
        expect(returnPlace(`${c}/mastery`, 'Instructor')).toBeNull();
        expect(returnPlace('/teach/grading', 'Learner')).toBeNull();
        expect(returnPlace('/nowhere', 'Learner')).toBeNull();
    });
    it.each([
        ['Learner', '/courses/COURSE/mastery'],
        ['Instructor', '/teach/learners/COURSE'],
        ['Instructor', '/teach/learners/COURSE/00000000-0000-4000-8000-000000000001'],
        ['Instructor', '/teach/courses/COURSE/learners'],
    ] as const)('normalizes only the Course resource scope for %s %s', (role, pattern) => {
        const id = c.split('/')[2], lower = pattern.replace('COURSE', id), upper = pattern.replace('COURSE', id.toUpperCase());
        expect(upper).not.toBe(lower);
        expect(returnPlace(upper, role)).toEqual(returnPlace(lower, role));
        expect(returnPlace(upper, role)?.scope).toBe(id);
        const encoded = upper.replace(id.toUpperCase(), id.toUpperCase().replace(/A/g, '%41'));
        expect(returnPlace(encoded, role)).toEqual(returnPlace(lower, role));
        expect(returnPlace(pattern.replace('COURSE', other.split('/')[2]), role)?.scope).not.toBe(id);
    });
    it('restores the exact uppercase-origin entry, query, fragment and local view without folding route paths', async () => {
        const origin = `${c.slice(0, -2)}AA/mastery?selection=KeepCase#SkillAA`;
        await start(origin); const originKey = at.key;
        await press(host.querySelector('button')!); expect(host.querySelector('output')?.textContent).toBe('list');
        await go(`${c}/assessments`);
        expect(backLink().getAttribute('href')).toBe(origin);
        const modified = await press(backLink(), { ctrlKey: true }); expect(modified.defaultPrevented).toBe(false);
        await press(backLink());
        expect(at.key).toBe(originKey); expect(at.pathname + at.search + at.hash).toBe(origin);
        expect(host.querySelector('output')?.textContent).toBe('list');
        await act(async () => navigate(1)); expect(at.pathname).toBe(`${c}/assessments`);
        await act(async () => navigate(-1)); expect(at.key).toBe(originKey);
        await start(`${other.slice(0, -2)}BB/mastery`); await go(`${c}/assessments`);
        expect(backLink().getAttribute('href')).toBe(`${c}/learn`);
        expect(backLink().textContent).toBe('Course path');
    });
    it('returns to the page it came from with a history step that adds no entry', async () => {
        await start(`${c}/learn`); await go(`${c}/assessments`);
        expect(backLink().textContent).toBe('Course path'); expect(backLink().getAttribute('href')).toBe(`${c}/learn`);
        const event = await press(backLink());
        expect(event.defaultPrevented).toBe(true); expect(at.pathname).toBe(`${c}/learn`);
        // A history step leaves the later entry in place.
        await act(async () => navigate(1)); expect(at.pathname).toBe(`${c}/assessments`);
    });
    it('returns contextually to another page it may return to, never across courses or into its own subtree', async () => {
        await start(`${c}/mastery`); await go(`${c}/assessments`);
        expect(backLink().textContent).toBe('Mastery Map'); expect(backLink().getAttribute('href')).toBe(`${c}/mastery`);
        await press(backLink()); expect(title()).toBe('Mastery Map');
        await start(`${other}/mastery`); await go(`${c}/assessments`);
        expect(backLink().textContent).toBe('Course path');
        await start(`${c}/lessons/l1`); await go(`${c}/learn`);
        expect(backLink().textContent).toBe('My courses');
    });
    it('records no origin for an upward step, so returns cannot loop, and starts canonical after a direct entry', async () => {
        await start(`${c}/assessments`);
        expect(backLink().textContent).toBe('Course path');
        await press(backLink()); expect(at.pathname).toBe(`${c}/learn`);
        expect(backLink().textContent).toBe('My courses');
        await act(async () => navigate(-1)); expect(at.pathname).toBe(`${c}/assessments`);
    });
    it('keeps a replaced entry\'s origin, and drops an origin whose entry was replaced', async () => {
        await start(`${c}/mastery`); await go(`${c}/assessments`);
        await act(async () => navigate(`${c}/assessments?view=quizzes`, { replace: true }));
        expect(backLink().textContent).toBe('Mastery Map');
        await act(async () => navigate(-1)); expect(title()).toBe('Mastery Map');
        await act(async () => navigate(`${c}/mastery?skill=s`, { replace: true }));
        await act(async () => navigate(1)); expect(title()).toBe('Assessments');
        expect(backLink().textContent).toBe('Course path');
    });
    it('restores entry presentation state on history return only, and forgets it with the session', async () => {
        await start('/courses');
        await press([...host.querySelectorAll('button')].find((b) => b.textContent === 'List')!);
        expect(host.querySelector('output')!.textContent).toBe('list');
        await go(`${c}`); expect(host.querySelector('output')!.textContent).toBe('graph');
        await press(backLink()); expect(title()).toBe('Catalogue'); expect(host.querySelector('output')!.textContent).toBe('list');
        await go('/my-courses'); await go('/courses'); expect(host.querySelector('output')!.textContent).toBe('graph');
        await act(async () => navigate(-2)); expect(host.querySelector('output')!.textContent).toBe('list');
        await go(`${c}`); await start(`${c}`, 's2', false); await act(async () => navigate(-1));
        expect(title()).toBe('Catalogue'); expect(host.querySelector('output')!.textContent).toBe('graph');
    });
    it('keeps modified clicks native and navigates in the application on a plain click', async () => {
        await start(`${c}/learn`); await go(`${c}/assessments`);
        const modified = await press(backLink(), { ctrlKey: true });
        expect(modified.defaultPrevented).toBe(false); expect(at.pathname).toBe(`${c}/assessments`);
        const middle = await press(backLink(), { button: 1 });
        expect(middle.defaultPrevented).toBe(false);
    });
    const routable = (pathname: string) => !!matchRoutes(WORKSPACE_ROUTES, pathname);
    /** A shell whose guard (an editor with unsaved edits) holds every navigation until `held` is called. */
    function GuardedShell({ children, guard }: { children: ReactNode; guard?: NavigationGuard }) {
        const shell = useShellNavigationRegistry();
        return <ShellNavigationContext.Provider value={shell}>{guard && <Guard guard={guard} />}{children}</ShellNavigationContext.Provider>;
    }
    function Guard({ guard }: { guard: NavigationGuard }) { useNavigationGuard(guard); return null; }
    it('opens an in-app link in authored Markdown in the application, keeping external, API, file and modified clicks native', async () => {
        await act(async () => root.render(null));
        await act(async () => root.render(<MemoryRouter initialEntries={['/courses']}><NavigationHistoryProvider scope="s1" describe={() => null} routable={routable}><Where />
            <MarkdownRenderer markdown={`[Next](${c}/lessons/l2) and [Docs](https://example.test/docs) and [File](/api/files/f.pdf) and [Asset](/assets/a.png)`} /></NavigationHistoryProvider></MemoryRouter>));
        const [inApp, external, api, asset] = [...host.querySelectorAll('a')];
        expect((await press(inApp, { metaKey: true })).defaultPrevented).toBe(false); expect(at.pathname).toBe('/courses');
        expect((await press(external)).defaultPrevented).toBe(false);
        // Same-origin paths that are not application routes load natively (the server answers them).
        expect((await press(api)).defaultPrevented).toBe(false); expect((await press(asset)).defaultPrevented).toBe(false); expect(at.pathname).toBe('/courses');
        expect((await press(inApp)).defaultPrevented).toBe(true); expect(at.pathname).toBe(`${c}/lessons/l2`);
    });
    it('asks a mounted editor with unsaved edits before a Markdown link or a back link leaves it (Stay and Leave)', async () => {
        let held: (() => void) | null = null;
        const guard: NavigationGuard = (proceed) => { held = proceed; return true; };
        await act(async () => root.render(null));
        await act(async () => root.render(<MemoryRouter initialEntries={[`${c}/learn`]}><NavigationHistoryProvider scope="s1" describe={(pathname) => returnPlace(pathname, 'Learner')} routable={routable}><Where />
            <GuardedShell guard={guard}>{routes}<MarkdownRenderer markdown={`[Next](${c}/lessons/l2)`} /></GuardedShell></NavigationHistoryProvider></MemoryRouter>));
        await go(`${c}/assessments`);
        const markdownLink = () => [...host.querySelectorAll('a')].find((link) => link.textContent === 'Next')!;
        // Stay: the guard takes over, nothing navigates and nothing loads natively.
        expect((await press(markdownLink())).defaultPrevented).toBe(true); expect(at.pathname).toBe(`${c}/assessments`); expect(held).not.toBeNull();
        expect((await press(backLink())).defaultPrevented).toBe(true); expect(at.pathname).toBe(`${c}/assessments`);
        // Leave: the held return takes its history step.
        await act(async () => held!()); expect(at.pathname).toBe(`${c}/learn`);
        await act(async () => navigate(1)); expect(at.pathname).toBe(`${c}/assessments`);
        held = null; await press(markdownLink()); await act(async () => held!()); expect(at.pathname).toBe(`${c}/lessons/l2`);
        // A clean page is never asked: the guard declines and the link navigates at once.
        await act(async () => root.render(null));
        await act(async () => root.render(<MemoryRouter initialEntries={['/courses']}><NavigationHistoryProvider scope="s1" describe={() => null} routable={routable}><Where />
            <GuardedShell guard={() => false}><MarkdownRenderer markdown={`[Next](${c}/lessons/l2)`} /></GuardedShell></NavigationHistoryProvider></MemoryRouter>));
        await press(markdownLink()); expect(at.pathname).toBe(`${c}/lessons/l2`);
    });
    it('opens the canonical destination when a confirmed return runs after the reader moved to another entry', async () => {
        let held: (() => void) | null = null;
        await act(async () => root.render(null));
        await act(async () => root.render(<MemoryRouter initialEntries={[`${c}/learn`]}><NavigationHistoryProvider scope="s1" describe={(pathname) => returnPlace(pathname, 'Learner')}><Where />
            <GuardedShell guard={(proceed) => { held = proceed; return true; }}>{routes}</GuardedShell></NavigationHistoryProvider></MemoryRouter>));
        await go(`${c}/assessments`); await press(backLink());
        // Before Leave, the reader goes elsewhere (browser history, which no guard intercepts).
        await go('/my-courses');
        await act(async () => held!()); expect(at.pathname).toBe(`${c}/learn`);
        await act(async () => navigate(-1)); expect(at.pathname).toBe('/my-courses');
    });
    it('keeps a restored page through render-time filter checks on a direct history jump (the page stays mounted)', async () => {
        function Paged() {
            const [params] = useSearchParams(), filter = params.get('status') ?? 'active';
            const [paging, setPaging] = useEntryState('test.paging', { filter, page: 0 });
            if (paging.filter !== filter) setPaging({ filter, page: 0 });
            const page = paging.filter === filter ? paging.page : 0;
            return <><button type="button" onClick={() => setPaging({ filter, page: page + 1 })}>Next page</button><output>{`${filter}:${page}`}</output></>;
        }
        await act(async () => root.render(null));
        await act(async () => root.render(<MemoryRouter initialEntries={['/my-courses']}><NavigationHistoryProvider scope="s1" describe={() => null}><Where />
            <Routes><Route path="/my-courses" element={<Paged />} /><Route path="/courses/:courseId" element={<Screen title="Course details" />} /></Routes></NavigationHistoryProvider></MemoryRouter>));
        const next = () => press([...host.querySelectorAll('button')].find((b) => b.textContent === 'Next page')!), shown = () => host.querySelector('output')!.textContent;
        await next(); await next(); expect(shown()).toBe('active:2');
        await go(c); await go('/my-courses?status=completed'); expect(shown()).toBe('completed:0');
        await next(); expect(shown()).toBe('completed:1');
        // Two entries back in one step, to the same mounted page with another filter: its own page returns.
        await act(async () => navigate(-2)); expect(shown()).toBe('active:2');
        await act(async () => navigate(2)); expect(shown()).toBe('completed:1');
        await act(async () => navigate(-2)); expect(shown()).toBe('active:2');
        // Changing the filter in place still starts at page 0.
        await go('/my-courses?status=completed'); expect(shown()).toBe('completed:0');
    });
    it('starts entry state from its initial value when the session changes under a mounted page', async () => {
        await start('/courses');
        await press([...host.querySelectorAll('button')].find((b) => b.textContent === 'List')!); expect(host.querySelector('output')!.textContent).toBe('list');
        await start('/courses', 's2', false); expect(host.querySelector('output')!.textContent).toBe('graph');
    });
    it('opens the canonical destination when the browser index shows the recorded origin is not one step back', async () => {
        vi.useRealTimers();
        window.history.replaceState(null, '', `${c}/learn`);
        await act(async () => root.render(null));
        await act(async () => root.render(<BrowserRouter><NavigationHistoryProvider scope="s1" describe={(pathname) => returnPlace(pathname, 'Learner')}><Where />{routes}</NavigationHistoryProvider></BrowserRouter>));
        // An entry the application never rendered (two navigations batched into one render) lies in between.
        window.history.pushState({ ...window.history.state, key: 'unseen', idx: (window.history.state as { idx: number }).idx + 1 }, '', `${c}/mastery`);
        await go(`${c}/assessments`);
        expect(backLink().textContent).toBe('Course path');
        const entries = history.length;
        await press(backLink()); expect(at.pathname).toBe(`${c}/learn`); expect(history.length).toBe(entries + 1);
    });
    it('keeps the closed-assignment "Back to assessments" button working, as a real link to Assessments', async () => {
        const assessments = `${c}/assessments`;
        await act(async () => root.render(null));
        await act(async () => root.render(<MemoryRouter initialEntries={[`${c}/learn`]}><NavigationHistoryProvider scope="s1" describe={(pathname) => returnPlace(pathname, 'Learner')}><Where />
            <Routes>{routes.props.children}<Route path="/courses/:courseId/assignments/:assignmentId" element={<AssignmentDetailPage assignment={{ id: 'a1', title: 'Closed work', instructions: [], deadlineLabel: 'Oct 1', deadlineState: 'closed' }}
                upload={{ kind: 'idle' }} onSelectFile={() => undefined} back={{ label: 'Assessments', href: assessments, contextual: true }} />} /></Routes></NavigationHistoryProvider></MemoryRouter>));
        await go(assessments); await go(`${c}/assignments/a1`);
        const button = () => [...host.querySelectorAll('a')].find((link) => link.textContent === 'Back to assessments')!;
        expect(button().getAttribute('href')).toBe(assessments);
        expect((await press(button(), { metaKey: true })).defaultPrevented).toBe(false);
        expect((await press(button())).defaultPrevented).toBe(true); expect(at.pathname).toBe(assessments);
        await act(async () => navigate(1)); expect(at.pathname).toBe(`${c}/assignments/a1`);
        // After a direct entry it opens Assessments as a new entry.
        await act(async () => root.render(null));
        await act(async () => root.render(<MemoryRouter initialEntries={[`${c}/assignments/a1`]}><NavigationHistoryProvider scope="s1" describe={(pathname) => returnPlace(pathname, 'Learner')}><Where />
            <Routes>{routes.props.children}<Route path="/courses/:courseId/assignments/:assignmentId" element={<AssignmentDetailPage assignment={{ id: 'a1', title: 'Closed work', instructions: [], deadlineLabel: 'Oct 1', deadlineState: 'closed' }}
                upload={{ kind: 'idle' }} onSelectFile={() => undefined} back={{ label: 'Assessments', href: assessments, contextual: true }} />} /></Routes></NavigationHistoryProvider></MemoryRouter>));
        await press(button()); expect(at.pathname).toBe(assessments);
        await act(async () => navigate(-1)); expect(at.pathname).toBe(`${c}/assignments/a1`);
    });
    it('returns Course details contextually to My courses or Home, and to the catalogue it came from', async () => {
        const detail = <Route path="/courses/:courseId" element={<Screen title="Course details" back={{ label: 'Catalogue', href: '/courses', contextual: true }} />} />;
        await act(async () => root.render(null));
        await act(async () => root.render(<MemoryRouter initialEntries={['/my-courses']}><NavigationHistoryProvider scope="s1" describe={(pathname) => returnPlace(pathname, 'Learner')}><Where />
            <Routes>{detail}<Route path="/my-courses" element={<Screen title="My courses" />} /><Route path="/home" element={<Screen title="Home" />} /><Route path="/courses" element={<Screen title="Catalogue" />} /></Routes></NavigationHistoryProvider></MemoryRouter>));
        await go(c); expect(backLink().textContent).toBe('My courses'); expect(backLink().getAttribute('href')).toBe('/my-courses');
        await press(backLink()); expect(title()).toBe('My courses');
        await go('/home'); await go(c); expect(backLink().textContent).toBe('Home');
        await go('/courses'); await go(c); expect(backLink().textContent).toBe('Catalogue');
        await press(backLink()); expect(title()).toBe('Catalogue'); await act(async () => navigate(1)); expect(title()).toBe('Course details');
    });
    it('starts a new page at the top and returns Back to the saved position, with manual browser restoration', async () => {
        const scrollTo = vi.fn((options: ScrollToOptions) => { Object.defineProperty(window, 'scrollY', { configurable: true, value: options.top }); });
        vi.stubGlobal('scrollTo', scrollTo);
        Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 5000 });
        Object.defineProperty(history, 'scrollRestoration', { configurable: true, writable: true, value: 'auto' });
        try {
            await start('/courses'); expect(history.scrollRestoration).toBe('manual');
            Object.defineProperty(window, 'scrollY', { configurable: true, value: 640 }); window.dispatchEvent(new Event('scroll'));
            await go(`${c}`); expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' });
            await press(backLink()); expect(scrollTo).toHaveBeenLastCalledWith({ top: 640, behavior: 'instant' });
            await act(async () => root.render(null)); expect(history.scrollRestoration).toBe('auto');
        } finally {
            Reflect.deleteProperty(document.documentElement, 'scrollHeight'); Reflect.deleteProperty(window, 'scrollY'); Reflect.deleteProperty(history, 'scrollRestoration');
        }
    });
    it.each([false, true])('preserves visible scroll through a query-only entry without a scroll event (replace=%s)', async replace => {
        vi.stubGlobal('scrollTo', vi.fn((options: ScrollToOptions) => Object.defineProperty(window, 'scrollY', { configurable: true, value: options.top })));
        Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 5000 });
        try {
            await start('/courses');
            Object.defineProperty(window, 'scrollY', { configurable: true, value: 200 });
            await act(async () => navigate('/courses?q=programming', { replace }));
            await go(c); expect(window.scrollY).toBe(0);
            await act(async () => navigate(-1)); expect(at.search).toBe('?q=programming'); expect(window.scrollY).toBe(200);
            await act(async () => navigate(1)); expect(window.scrollY).toBe(0);
            await act(async () => navigate(-1)); expect(window.scrollY).toBe(200);
        } finally { Reflect.deleteProperty(document.documentElement, 'scrollHeight'); Reflect.deleteProperty(window, 'scrollY'); }
    });
    it('discards a held contextual return and Markdown activation when the session changes on the same entry', async () => {
        let held: (() => void) | null = null;
        const render = async (scope: string) => act(async () => root.render(<MemoryRouter initialEntries={[`${c}/mastery`]}><NavigationHistoryProvider scope={scope} describe={p => returnPlace(p, 'Learner')} routable={routable}><Where />
            <GuardedShell guard={go => { held = go; return true; }}>{routes}<MarkdownRenderer markdown={`[Next](${c}/lessons/l2)`} /></GuardedShell></NavigationHistoryProvider></MemoryRouter>));
        await render('s1'); await go(`${c}/assessments`); await press(backLink()); const staleReturn = held!;
        await press([...host.querySelectorAll('a')].find(a => a.textContent === 'Next')!); const staleMarkdown = held!;
        await render('s2');
        await act(async () => staleReturn()); expect(at.pathname).toBe(`${c}/assessments`);
        await act(async () => staleMarkdown()); expect(at.pathname).toBe(`${c}/assessments`);
    });
    it('uses the canonical fallback when a delayed contextual origin is stale', async () => {
        let held: (() => void) | null = null;
        await act(async () => root.render(<MemoryRouter initialEntries={[`${c}/mastery`]}><NavigationHistoryProvider scope="s1" describe={p => returnPlace(p, 'Learner')}><Where />
            <GuardedShell guard={go => { held = go; return true; }}>{routes}</GuardedShell></NavigationHistoryProvider></MemoryRouter>));
        await go(`${c}/assessments`); await press(backLink()); await go('/my-courses');
        await act(async () => held!()); expect(at.pathname).toBe(`${c}/learn`);
    });
    it('does not let a retained entry setter change another entry or session', async () => {
        let set!: (value: string | ((previous: string) => string)) => void;
        function State() { const [value, update] = useEntryState('late', 'initial'); set = update; return <output>{value}</output>; }
        const render = async (scope: string) => act(async () => root.render(<MemoryRouter initialEntries={['/courses']}><NavigationHistoryProvider scope={scope} describe={() => null}><Where /><State /></NavigationHistoryProvider></MemoryRouter>));
        await render('s1'); const stale = set; await go('/courses?q=next');
        await act(async () => stale('obsolete')); expect(host.textContent).toBe('initial');
        await act(async () => set(value => value + '-current')); expect(host.textContent).toBe('initial-current');
        const oldSession = set; await render('s2'); await act(async () => oldSession('private')); expect(host.textContent).toBe('initial');
    });
    it.each(['missing', 'inconsistent', 'native-moved', 'pending'] as const)('never blindly traverses native history: %s', async scenario => {
        window.history.replaceState(null, '', `${c}/learn`);
        await act(async () => root.render(<BrowserRouter><NavigationHistoryProvider scope="s1" describe={p => returnPlace(p, 'Learner')}><Where />{routes}</NavigationHistoryProvider></BrowserRouter>));
        await go(`${c}/assessments`);
        const nativeGo = vi.spyOn(history, 'go').mockImplementation(() => undefined);
        if (scenario === 'missing') { const { idx: _idx, ...state } = history.state; history.replaceState(state, ''); }
        if (scenario === 'inconsistent') history.replaceState({ ...history.state, idx: history.state.idx + 5 }, '');
        if (scenario === 'native-moved') history.pushState({ key: 'not-painted', idx: history.state.idx + 1 }, '', '/my-courses');
        if (scenario === 'pending') {
            await act(async () => { backLink().click(); backLink().click(); });
            expect(nativeGo).toHaveBeenCalledTimes(1);
        } else { await press(backLink()); expect(nativeGo).not.toHaveBeenCalled(); expect(at.pathname).toBe(`${c}/learn`); }
    });
    it('keeps the resolved href and history destination identical including query and fragment', async () => {
        await start(`${c}/learn?view=outline#discussion`); await go(`${c}/assessments`);
        expect(backLink().getAttribute('href')).toBe(`${c}/learn?view=outline#discussion`);
        await press(backLink()); expect(at.search).toBe('?view=outline'); expect(at.hash).toBe('#discussion');
    });
    it('ignores a pending repeat after the native position changes before React commits', async () => {
        window.history.replaceState(null, '', `${c}/mastery`);
        await act(async () => root.render(<BrowserRouter><NavigationHistoryProvider scope="s1" describe={p => returnPlace(p, 'Learner')}><Where />{routes}</NavigationHistoryProvider></BrowserRouter>));
        const originState = history.state;
        await go(`${c}/assessments`);
        const nativeGo = vi.spyOn(history, 'go').mockImplementation(() => { history.replaceState(originState, '', `${c}/mastery`); });
        const push = vi.spyOn(history, 'pushState');
        await act(async () => { backLink().click(); backLink().click(); });
        expect(nativeGo).toHaveBeenCalledTimes(1); expect(push).not.toHaveBeenCalled();
    });
    it.each(['logout', 'replacement'] as const)('rejects old navigation and state callbacks with the actual AuthProvider: %s', async change => {
        let held!: () => void, update!: (value: string) => void;
        function SessionHistory() {
            const current = useAuth(), generation = current.generation, user = current.user;
            return <NavigationHistoryProvider scope={`${generation}|${user?.id ?? ''}|${user?.role ?? ''}`} sessionSignal={current.sessionSignal}
                sessionCurrent={() => current.generation === generation && current.user?.id === user?.id && current.user?.role === user?.role} describe={p => returnPlace(p, user?.role)}>
                <Where /><GuardedShell guard={go => { held = go; return true; }}>{routes}<State /></GuardedShell>
            </NavigationHistoryProvider>;
        }
        function State() { const [value, set] = useEntryState('auth-owned', 'initial'); update = set; return <output data-auth-state>{value}</output>; }
        await act(async () => root.render(<MemoryRouter initialEntries={[`${c}/mastery`]}><AuthProvider><Probe /><SessionHistory /></AuthProvider></MemoryRouter>));
        await login(); await go(`${c}/assessments`); await press(backLink()); const oldGo = held, oldSet = update, lifetime = auth.sessionSignal!;
        await act(async () => {
            if (change === 'logout') auth.logout();
            else { fetcher.mockResolvedValueOnce(json(loginResponse('Replacement', 'Instructor'))); await auth.login({ email: 'teacher@example.com', password: 'synthetic' }); }
            expect(lifetime.aborted).toBe(true);
            oldGo(); oldSet('obsolete');
        });
        expect(at.pathname).toBe(`${c}/assessments`); expect(host.querySelector('[data-auth-state]')!.textContent).toBe('initial');
    });
    it('does not replace an explicit requested fragment with a different origin fragment', async () => {
        await act(async () => root.render(<MemoryRouter initialEntries={['/courses#old']}><NavigationHistoryProvider scope="s1" describe={p => returnPlace(p, 'Learner')}><Where />
            <PageHeader title="Fragment return" back={{ label: 'Catalogue', href: '/courses#new', contextual: true }} /></NavigationHistoryProvider></MemoryRouter>));
        await go(c); await press(backLink()); expect(at.pathname).toBe('/courses'); expect(at.hash).toBe('#new');
        await act(async () => navigate(-1)); expect(at.pathname).toBe(c);
    });
    it.each(['signal', 'role'] as const)('rejects a held activation before the session change renders: %s', async change => {
        const lifetime = new AbortController(); let current = true, held!: () => void;
        await act(async () => root.render(<MemoryRouter initialEntries={[`${c}/learn`]}><NavigationHistoryProvider scope="s1" sessionSignal={lifetime.signal} sessionCurrent={() => current} describe={p => returnPlace(p, 'Learner')}><Where />
            <GuardedShell guard={go => { held = go; return true; }}>{routes}</GuardedShell></NavigationHistoryProvider></MemoryRouter>));
        await go(`${c}/assessments`); await press(backLink());
        if (change === 'signal') lifetime.abort(); else current = false;
        await act(async () => held()); expect(at.pathname).toBe(`${c}/assessments`);
    });
    it('adopts and updates entry state under StrictMode without losing functional updates', async () => {
        function Counter() { const [value, set] = useEntryState('strict.counter', 0); return <button onClick={() => { set(v => v + 1); set(v => v + 1); }}>{value}</button>; }
        await act(async () => root.render(<StrictMode><MemoryRouter initialEntries={['/courses']}><NavigationHistoryProvider scope="s1" describe={() => null}><Where /><Counter /></NavigationHistoryProvider></MemoryRouter></StrictMode>));
        await press(host.querySelector('button')!); expect(host.textContent).toBe('2');
        await go('/courses?q=next'); await press(host.querySelector('button')!); expect(host.textContent).toBe('4');
        await act(async () => navigate(-1)); expect(host.textContent).toBe('2');
        await act(async () => navigate(1)); expect(host.textContent).toBe('4');
    });
    it('restores contextual offsets per history entry and clears them on session replacement', async () => {
        function ScrollView() {
            const ref = useEntryScroll('contextual-scroll', true);
            return <div data-scroll ref={node => {
                ref.current = node;
                if (node) Object.defineProperties(node, { clientHeight: { configurable: true, value: 200 }, scrollHeight: { configurable: true, value: 1000 } });
            }}><div>Contextual content</div></div>;
        }
        const render = async (scope: string) => act(async () => root.render(<MemoryRouter initialEntries={['/courses']}><NavigationHistoryProvider scope={scope} describe={() => null}><Where /><ScrollView /></NavigationHistoryProvider></MemoryRouter>));
        const scroller = () => host.querySelector<HTMLElement>('[data-scroll]')!;
        const scroll = async (top: number) => act(async () => { scroller().scrollTop = top; scroller().dispatchEvent(new Event('scroll')); });
        await render('s1'); await scroll(240);
        await go(c); expect(scroller().scrollTop).toBe(0); await scroll(120);
        await act(async () => navigate(-1)); expect(scroller().scrollTop).toBe(240);
        await act(async () => navigate(1)); expect(scroller().scrollTop).toBe(120);
        await render('s2'); expect(scroller().scrollTop).toBe(0);
        await act(async () => navigate(-1)); expect(scroller().scrollTop).toBe(0);
    });
    it('cancels a pending contextual restore when its session ends before content grows', async () => {
        const lifetime = new AbortController();
        let height = 1000, resize = () => {};
        vi.stubGlobal('ResizeObserver', class {
            constructor(private callback: () => void) {}
            observe(element: Element) { if (element.hasAttribute('data-scroll')) resize = this.callback; }
            disconnect() {}
        });
        function ScrollView() {
            const ref = useEntryScroll('contextual-scroll', true);
            return <div data-scroll ref={node => {
                ref.current = node;
                if (node) Object.defineProperties(node, { clientHeight: { configurable: true, value: 200 }, scrollHeight: { configurable: true, get: () => height } });
            }}><div>Contextual content</div></div>;
        }
        await act(async () => root.render(<MemoryRouter initialEntries={['/courses']}><NavigationHistoryProvider scope="s1" sessionSignal={lifetime.signal} describe={() => null}><Where /><ScrollView /></NavigationHistoryProvider></MemoryRouter>));
        const node = host.querySelector<HTMLElement>('[data-scroll]')!;
        await act(async () => { node.scrollTop = 240; node.dispatchEvent(new Event('scroll')); });
        await go(c); height = 200;
        await act(async () => navigate(-1));
        expect(node.scrollTop).toBe(0);
        lifetime.abort(); height = 1000;
        await act(async () => resize());
        // Assert before navigation or remount can independently reset the DOM offset.
        expect(node.scrollTop).toBe(0);
    });
    it('does not accept a stale session scroll event before its replacement renders', async () => {
        const lifetime = new AbortController();
        function ScrollView() {
            const ref = useEntryScroll('contextual-scroll', true);
            return <div data-scroll ref={ref}><div>Contextual content</div></div>;
        }
        await act(async () => root.render(<MemoryRouter initialEntries={['/courses']}><NavigationHistoryProvider scope="s1" sessionSignal={lifetime.signal} describe={() => null}><Where /><ScrollView /></NavigationHistoryProvider></MemoryRouter>));
        const node = host.querySelector<HTMLElement>('[data-scroll]')!;
        await act(async () => { node.scrollTop = 200; node.dispatchEvent(new Event('scroll')); lifetime.abort(); node.scrollTop = 600; node.dispatchEvent(new Event('scroll')); });
        await go(c); await act(async () => navigate(-1));
        expect(host.querySelector<HTMLElement>('[data-scroll]')!.scrollTop).toBe(0);
    });
    it('drops a workflow return captured by a previous session', async () => {
        let workflow!: (href: string) => void;
        function Workflow() { workflow = useReturnTo(); return null; }
        const render = async (scope: string) => act(async () => root.render(<MemoryRouter initialEntries={[`${c}/assessments`]}><NavigationHistoryProvider scope={scope} describe={() => null}><Where /><Workflow /></NavigationHistoryProvider></MemoryRouter>));
        await render('s1'); const old = workflow; await render('s2');
        await act(async () => old(`${c}/learn`)); expect(at.pathname).toBe(`${c}/assessments`);
    });
});


describe('public search metadata lifecycle', () => {
    const content = (selector: string) => document.head.querySelector(selector)?.getAttribute('content');
    const canonical = () => document.head.querySelector('link[rel="canonical"]')?.getAttribute('href');
    const websites = () => [...document.head.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent!));
    const website = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'CodeMastery', url: 'https://codemastery.app/' };
    beforeEach(() => {
        const origin = document.createElement('meta'); origin.name = 'application-public-origin'; origin.content = 'https://codemastery.app'; document.head.append(origin);
    });
    afterEach(() => { document.head.querySelector('meta[name="application-public-origin"]')?.remove(); });
    it('preserves JSON and prevents script breakout through the actual Vite HTML transform', async () => {
        const { default: config } = await import('../../vite.config');
        const entity = { ...website, name: '</ScRiPt><script id="breakout">window.injected=true</script><!-- & \u2028\u2029' };
        vi.spyOn(searchMetadata, 'searchTags').mockReturnValue([
            { tag: 'script', attrs: { type: 'application/ld+json' }, text: JSON.stringify(entity) },
        ]);
        const plugin = config.plugins?.flat().find(value => value && typeof value === 'object' && 'name' in value && value.name === 'codemastery-search');
        if (!plugin || typeof plugin !== 'object' || !('transformIndexHtml' in plugin)) throw new Error('Missing search transform');
        const transform = plugin.transformIndexHtml as (html: string) => string;
        const html = transform('<html><head><!-- search metadata --><!-- /search metadata --></head><body></body></html>');
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const scripts = parsed.querySelectorAll('script');
        expect(scripts).toHaveLength(1);
        expect(scripts[0].type).toBe('application/ld+json');
        expect(scripts[0].textContent).not.toContain('<');
        expect(JSON.parse(scripts[0].textContent!)).toEqual(entity);
        expect(parsed.querySelector('#breakout')).toBeNull();
    });
    it('retains one entity during StrictMode effect replay and clears it on unmount', async () => {
        await act(async () => root.render(<StrictMode><PageSearchMetadata title="CodeMastery" path="/" indexable /></StrictMode>));
        expect(websites()).toEqual([website]);
        await act(async () => root.render(null));
        expect(websites()).toEqual([]);
        expect(content('meta[name="robots"]')).toBe('noindex, follow');
    });
    it('derives the homepage identity from the release origin without page-specific data or aliases', () => {
        const tags = searchTags({ title: '<script>untrusted page title</script>', description: 'Page description', path: '/', indexable: true }, 'https://ingress.codemastery.test');
        const scripts = tags.filter(tag => tag.tag === 'script');
        expect(scripts).toHaveLength(1);
        expect(scripts[0].attrs).toEqual({ type: 'application/ld+json' });
        expect(JSON.parse(scripts[0].text!)).toEqual({ ...website, url: 'https://ingress.codemastery.test/' });
    });
    it.each([
        ['', '/', true], ['https://codemastery.app', '/', false], ['https://codemastery.app', '/', undefined],
        ['https://codemastery.app', '/courses', true], ['https://codemastery.app', undefined, true],
        ['https://codemastery.app', '/profile', false],
    ] as const)('omits the entity for origin=%s path=%s indexable=%s', (origin, path, indexable) => {
        expect(searchTags({ title: 'CodeMastery', path, indexable }, origin).filter(tag => tag.tag === 'script')).toEqual([]);
    });
    it.each(['/', '/?tracking=synthetic#intro'])('reconciles initial homepage JSON-LD on direct load and remount at %s', async (path) => {
        const initial = document.createElement('script');
        initial.type = 'application/ld+json'; initial.setAttribute('data-search-metadata', '');
        initial.textContent = JSON.stringify(website); document.head.append(initial);
        await mount(path);
        expect(initial.isConnected).toBe(false);
        expect(websites()).toEqual([website]);
        expect(canonical()).toBe(website.url);
        expect(content('meta[property="og:site_name"]')).toBe(website.name);
        await act(async () => root.unmount());
        expect(websites()).toEqual([]);
        root = createRoot(host); await mount(path);
        expect(websites()).toEqual([website]);
    });
    it('recreates one homepage entity through SPA navigation and real Back/Forward events', async () => {
        vi.useRealTimers(); await mount('/');
        expect(websites()).toEqual([website]);
        await go('/courses'); expect(websites()).toEqual([]);
        await go('/?tracking=synthetic#intro'); expect(websites()).toEqual([website]);
        const travel = async (delta: number) => act(async () => {
            const popped = new Promise<void>(done => window.addEventListener('popstate', () => done(), { once: true }));
            navigate(delta); await popped;
        });
        await travel(-1); expect(window.location.pathname).toBe('/courses'); expect(websites()).toEqual([]);
        await travel(1); expect(window.location.pathname).toBe('/'); expect(websites()).toEqual([website]);
    });
    it('replaces initial tags and clears public metadata across private, preview, invalid and signed-in routes', async () => {
        document.head.insertAdjacentHTML('beforeend', '<title data-search-metadata>Initial title</title><meta data-search-metadata name="robots" content="index, follow">');
        await mount('/courses?tracking=synthetic#section', <div>Design preview</div>);
        expect(document.title).toBe('Course catalogue | CodeMastery');
        expect(canonical()).toBe('https://codemastery.app/courses');
        expect(content('meta[name="robots"]')).toBe('index, follow');
        expect(content('meta[property="og:url"]')).toBe(canonical());
        expect(document.head.querySelectorAll('title')).toHaveLength(1);
        expect(document.head.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
        for (const path of ['/login', '/register', '/profile', '/preview', '/unknown-url', '/courses/x/unknown']) {
            await go('/'); expect(websites()).toEqual([website]);
            await go(path); expect(websites()).toEqual([]);
            expect(content('meta[name="robots"]'), path).toBe('noindex, follow');
            expect(canonical()).toBeUndefined();
            expect(content('meta[property="og:title"]')).toBeUndefined();
            expect(content('meta[name="description"]')).toBeUndefined();
        }
        await go('/courses'); await login('Private synthetic display name');
        await go('/profile');
        expect(websites()).toEqual([]);
        expect(document.title).toBe('CodeMastery');
        expect(document.head.textContent).not.toContain('Private synthetic display name');
        await go('/courses');
        expect(canonical()).toBe('https://codemastery.app/courses');
        await go('/'); // Preserve the existing one-use profile return, then the role start page.
        expect(window.location.pathname).toBe('/profile');
        await go('/');
        expect(window.location.pathname).toBe('/home');
        expect(websites()).toEqual([]);
        expect(content('meta[name="robots"]')).toBe('noindex, follow');
        expect(canonical()).toBeUndefined();
    });
    it('uses only decoded published data and removes it on failed reads and private navigation', async () => {
        await mount(`/courses/${id}?tracking=synthetic`);
        expect(document.title).toBe('Course details | CodeMastery');
        expect(canonical()).toBe(`https://codemastery.app/courses/${id}`);
        expect(content('meta[name="description"]')).toBe(detail.description);
        expect(content('meta[property="og:title"]')).toBe(document.title);
        for (const status of [400, 403, 404, 500]) {
            fetcher.mockResolvedValueOnce(json({ title: 'Unavailable', status }, status));
            await go(`/courses/00000000-0000-4000-8000-00000000000${status === 400 ? 2 : status === 403 ? 3 : status === 404 ? 4 : 5}`);
            expect(content('meta[name="robots"]')).toBe('noindex, follow');
            expect(canonical()).toBeUndefined();
            expect(content('meta[name="description"]')).toBeUndefined();
        }
        await go('/courses');
        expect(canonical()).toBe('https://codemastery.app/courses');
        await go('/login'); expect(canonical()).toBeUndefined();
    });
    it('cannot leak a late public course response into a private route', async () => {
        let finish!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        await mount(`/courses/${id}`);
        expect(canonical()).toBeUndefined();
        expect(content('meta[name="description"]')).toBeUndefined();
        await go('/login');
        await act(async () => finish(json({ ...detail, title: 'Obsolete public title' })));
        expect(document.title).toBe('CodeMastery');
        expect(content('meta[name="robots"]')).toBe('noindex, follow');
        expect(canonical()).toBeUndefined();
        expect(document.head.textContent).not.toContain('Obsolete public title');
    });
    it.each(['network', 'unavailable', 'malformed'])('restores published metadata after a %s failure and a successful retry', async (failure) => {
        if (failure === 'network') fetcher.mockRejectedValueOnce(new TypeError('Failed to fetch'));
        else fetcher.mockResolvedValueOnce(failure === 'unavailable'
            ? json({ title: 'Service unavailable', status: 503 }, 503)
            : json({ ...detail, title: 'Undecoded course title', syllabus: 'invalid' }));
        await mount(`/courses/${id}`);
        expect(host.textContent).toContain("Couldn't load this course");
        expect(content('meta[name="robots"]')).toBe('noindex, follow');
        expect(canonical()).toBeUndefined();
        expect(content('meta[name="description"]')).toBeUndefined();
        expect(document.head.querySelectorAll('meta[property^="og:"]')).toHaveLength(0);
        expect(document.head.textContent).not.toContain('Undecoded course title');
        const heading = host.querySelector('h1');
        await act(async () => [...host.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Try again')!.click());
        expect(host.querySelector('h1')).toBe(heading);
        expect(content('meta[name="robots"]')).toBe('index, follow');
        expect(canonical()).toBe(`https://codemastery.app/courses/${id}`);
        expect(content('meta[name="description"]')).toBe(detail.description);
        expect(content('meta[property="og:url"]')).toBe(canonical());
        expect(document.head.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
        expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    });
    it('keeps markup in decoded course metadata inert', async () => {
        const title = '<script>window.injected=true</script> & "Course"';
        const description = '<img src=x onerror=alert(1)> & "Description"';
        fetcher.mockResolvedValueOnce(json({ ...detail, title, description }));
        await mount(`/courses/${id}`);
        expect(document.title).toBe(`${title} | CodeMastery`);
        expect(content('meta[name="description"]')).toBe(description);
        expect(content('meta[property="og:title"]')).toBe(document.title);
        expect(content('meta[property="og:description"]')).toBe(description);
        expect(document.head.querySelector('script, img')).toBeNull();
        expect(document.head.querySelectorAll('title')).toHaveLength(1);
    });
    it('keeps ordinary local builds noindex and omits canonical/social URLs', async () => {
        document.head.querySelector('meta[name="application-public-origin"]')?.remove();
        await mount('/');
        expect(websites()).toEqual([]);
        expect(content('meta[name="robots"]')).toBe('noindex, follow');
        expect(canonical()).toBeUndefined();
        await go('/courses'); expect(websites()).toEqual([]);
        await go(`/courses/${id}`);
        expect(content('meta[name="robots"]')).toBe('noindex, follow');
        expect(canonical()).toBeUndefined();
    });
});
