// @vitest-environment jsdom
import { act, createRef, startTransition, StrictMode, Suspense, useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { Button, MenuItem, MenuList, ThemeProvider } from '@mui/material';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { appTheme, identityPalette, identitySlots, identitySlot, applyThemeScheme, brandFontStack, codeFontStack, color, control, fontStack, isThemePreference, pathLine, presentationTokens, readStoredThemePreference, readSystemScheme, resolveThemeScheme, shadow, themeAnnouncement, themeButtonLabel, themeRoles, ThemePreferenceContext, writeStoredThemePreference } from '../../app/theme/theme';
import type { ThemePreference } from '../../app/theme/theme';
import { roleNavigation } from '../../routes/routePaths';
import type { RouteObject } from 'react-router';
import { PresentationIcon } from './PresentationIcon';
import { SidebarNav, isPlainClick } from './SidebarNav';
import { LoadingView, EmptyView, ErrorView } from './StatusViews';
import { ConfirmDialog, useConfirmationFocus } from './ConfirmDialog';
import { MasteryGraph } from './MasteryGraph';
import type { MasteryGraphHandle } from './MasteryGraph';
import { PageHeader } from './PageHeader';
import { AccountMenu, AppHeader, HeaderIconButton, Monogram, REACH_MASK, canvasReachPath, nextReachShape, ThemeControl, useStickyHeaderScrollPadding } from './AppHeader';
import { BrandLogo, BrandWordmark } from './BrandLogo';
import { CodeBlock } from './CodeBlock';
import { AuthLayout } from '../../layouts/AuthLayout';
import { DashboardLayout, Page, canvasOutlinePath, useStickyBarFocusClearance } from '../../layouts/DashboardLayout';
import { StatusPill, MasteryTag, MasteryLegend, RecommendationTag } from './StatusPill';
import { DataTable, PaginationBar } from './DataTable';
import { RouteNavigation, SegmentedControl } from './ViewRail';
import { learnerCourseSections } from '../../routes/routePaths';
import { PathSpine } from './PathSpine';
import { GuidanceStack } from './GuidanceStack';
import { SearchPill } from './PageHeader';
import { CircleAction, CircleAffordance, CourseTile, ProgressLine, TileTitleLink } from './Tile';
import { COURSE_LOGOS, CourseMark, courseLanguage } from './CourseMark';
import { LearnerHomePage } from '../../features/learning/pages/LearnerHomePage';

const mapControls = vi.hoisted(() => ({ zoomIn: vi.fn(), zoomOut: vi.fn(), fitView: vi.fn() }));
vi.mock('@xyflow/react', async original => {
    const flow = await original<typeof import('@xyflow/react')>();
    return { ...flow, useReactFlow: () => ({ ...flow.useReactFlow(), ...mapControls }) };
});
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
/** Deep Logo Blue (brand-700) as the browser serialises it. */
const BRAND_700 = 'rgb(6, 82, 196)';
let root: Root, host: HTMLDivElement;
function flattenRoles(value: object, prefix = ''): Record<string, string> {
    return Object.entries(value).reduce<Record<string, string>>((result, [key, nested]) => {
        const path = prefix ? `${prefix}-${key}` : key;
        if (typeof nested === 'string') result[path] = nested;
        else if (nested !== null && typeof nested === 'object') Object.assign(result, flattenRoles(nested, path));
        return result;
    }, {});
}
const lightRoleValues = flattenRoles(themeRoles.light);
function resolveRoleColor(value: string) {
    if (value.startsWith('var(--cm-link-foreground, ')) value = value.slice('var(--cm-link-foreground, '.length, -1);
    const token = value.match(/^var\(--mui-palette-roles-([^)]+)\)$/)?.[1];
    const hex = token ? lightRoleValues[token] : value === 'var(--mui-palette-common-white)' ? '#FFFFFF' : undefined;
    if (!hex || !/^#[\da-f]{6}$/i.test(hex)) return value;
    const [red, green, blue] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
    return `rgb(${red}, ${green}, ${blue})`;
}
const styleColor = (element: Element, property: string) => resolveRoleColor(getComputedStyle(element).getPropertyValue(property));
const resolvedStyleColor = (style: CSSStyleDeclaration, property: string) => resolveRoleColor(style.getPropertyValue(property));
beforeEach(() => { document.documentElement.dataset.colorScheme = 'light'; host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); delete document.documentElement.dataset.colorScheme; });
function TestProviders({ children }: { children: ReactNode }) {
    const [preference, setPreference] = useState<ThemePreference>('system');
    return <ThemeProvider theme={appTheme} defaultMode="light" storageManager={null} colorSchemeNode={null}>
        <ThemePreferenceContext.Provider value={{ preference, systemScheme: 'dark', setPreference, previewPreference: null, setPreviewPreference: () => undefined }}>
            {children}
        </ThemePreferenceContext.Provider>
    </ThemeProvider>;
}
async function render(node: ReactNode) { await act(async () => root.render(<TestProviders>{node}</TestProviders>)); }
/** The Theme control's own polite status message (one per control, outside any modal's hidden siblings). */
const themeStatus = (scope: ParentNode = document) => [...scope.querySelectorAll('[role="status"]')].map((node) => node.textContent).filter(Boolean).join('|');
const key = async (target: Element, keyName: string) => act(async () => { target.dispatchEvent(new KeyboardEvent('keydown', { key: keyName, bubbles: true, cancelable: true })); });
async function click(node: Element | null) { expect(node).not.toBeNull(); await act(async () => node!.dispatchEvent(new MouseEvent('click', { bubbles: true }))); }

describe('UI audit regressions', () => {
    it.each([true, false])('uses the motion preference for all map controls (reduced = %s)', async reduced => {
        vi.stubGlobal('matchMedia', (media: string) => ({ matches: reduced && media.includes('prefers-reduced-motion'),
            media, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
        vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
        const ref = createRef<MasteryGraphHandle>();
        const { zoomIn, zoomOut, fitView } = mapControls;
        for (const command of Object.values(mapControls)) command.mockClear();
        try {
            await render(<MasteryGraph ref={ref} label="Map" selectedId={null} onSelect={vi.fn()}
                skills={[{ id: 'loops', name: 'Loops', state: 'learning', prerequisiteIds: [] }]} />);
            ref.current!.zoomIn(); ref.current!.zoomOut(); ref.current!.fit();
            const duration = reduced ? 0 : 200;
            expect(zoomIn).toHaveBeenCalledWith({ duration });
            expect(zoomOut).toHaveBeenCalledWith({ duration });
            expect(fitView).toHaveBeenCalledWith({ duration, padding: 0.12 });
        } finally { vi.unstubAllGlobals(); }
    });

    it.each(['exit first', 'write first', 'keyboard', 'pointer', 'focus', 'blur', 'pagehide', 'popstate'])(
        'recovers a failed confirmation only after exit and settlement with no intervening input (%s)', async order => {
            const trigger = createRef<HTMLButtonElement>();
            let focus!: ReturnType<typeof useConfirmationFocus>;
            function Publication({ pending }: { pending: boolean }) {
                focus = useConfirmationFocus(trigger, pending);
                return <><button ref={trigger} disabled={pending}>Publish assignment</button><a href="/">Back</a></>;
            }
            await render(<Publication pending />);
            await act(async () => focus.begin());
            const exit = () => act(async () => focus.onExited());
            const settle = () => render(<Publication pending={false} />);
            const first = order === 'write first' ? settle : exit;
            const last = order === 'write first' ? exit : settle;
            await first();
            expect(document.activeElement).toBe(document.body);
            if (order === 'keyboard') await key(document.body, 'Tab');
            if (order === 'pointer') await act(async () => { document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); });
            if (order === 'focus') await act(async () => {
                const link = host.querySelector('a')!;
                link.focus();
                expect(document.activeElement).toBe(link);
                link.blur();
            });
            if (['blur', 'pagehide', 'popstate'].includes(order)) {
                await act(async () => { window.dispatchEvent(new Event(order)); });
            }
            await last();
            const interrupted = order !== 'exit first' && order !== 'write first';
            expect(document.activeElement).toBe(interrupted ? document.body : trigger.current);
        });

    it('ignores an earlier exit after a new confirmation has taken ownership', async () => {
        const trigger = createRef<HTMLButtonElement>();
        let focus!: ReturnType<typeof useConfirmationFocus>;
        function Publication() {
            focus = useConfirmationFocus(trigger, false);
            return <button ref={trigger}>Publish assignment</button>;
        }
        await render(<StrictMode><Publication /></StrictMode>);
        await act(async () => { focus.begin(); });
        const previousExit = focus.onExited;
        await act(async () => { focus.begin(); });
        await act(async () => previousExit());
        expect(document.activeElement).toBe(document.body);
        await act(async () => focus.onExited());
        expect(document.activeElement).toBe(trigger.current);
    });

    it.each(['disabled', 'removed', 'unmounted', 'interrupted'])('ignores a late exit when focus recovery is %s', async outcome => {
        const trigger = createRef<HTMLButtonElement>();
        let focus!: ReturnType<typeof useConfirmationFocus>;
        function Publication({ ready = false }) {
            focus = useConfirmationFocus(trigger, false);
            return !ready && outcome === 'removed' ? null : <button disabled={!ready} ref={trigger}>Publish</button>;
        }
        await render(<Publication />);
        await act(async () => focus.begin());
        const exit = focus.onExited;
        if (outcome === 'unmounted') await render(null);
        if (outcome === 'interrupted') await act(async () => { window.dispatchEvent(new Event('blur')); });
        if (outcome === 'interrupted' || outcome === 'unmounted') await render(<Publication ready />);
        await act(async () => exit());
        await render(<Publication ready />);
        expect(document.activeElement).toBe(document.body);
    });
});

describe('FE01 presentation contracts', () => {
    it.each(['outlined', 'pill-track'] as const)('route destinations retain hrefs, current-page semantics and native modified clicks with %s presentation', async presentation => {
        const change = vi.fn(), options = [{ value: 'content', label: 'Content', href: '/teach/courses/course%2Fid' }, { value: 'settings', label: 'Settings', href: '/teach/courses/course%2Fid/settings' }];
        await render(<RouteNavigation label="Course sections" value="content" options={options} onChange={change} presentation={presentation} />);
        const navigation = host.querySelector('nav[aria-label="Course sections"]')!;
        const links = [...navigation.querySelectorAll<HTMLAnchorElement>('a')];
        expect(links.map(link => [link.textContent, link.getAttribute('href')])).toEqual([
            ['Content', '/teach/courses/course%2Fid'], ['Settings', '/teach/courses/course%2Fid/settings'],
        ]);
        expect(navigation.querySelector('[aria-current="page"]')).toBe(links[0]);
        expect(links.every(link => link.classList.contains('MuiButton-outlined'))).toBe(presentation === 'outlined');
        expect(navigation.getAttribute('data-route-presentation')).toBe(presentation === 'pill-track' ? 'pill-track' : null);
        expect(navigation.querySelector('[aria-pressed], [aria-controls], [role="tab"]')).toBeNull();
        for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
            const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
            await act(async () => links[1].dispatchEvent(event)); expect(event.defaultPrevented).toBe(false);
        }
        const cancelled = new MouseEvent('click', { bubbles: true, cancelable: true }); cancelled.preventDefault();
        await act(async () => links[1].dispatchEvent(cancelled));
        await click(links[0]); expect(change).not.toHaveBeenCalled();
        await click(links[1]); expect(change).toHaveBeenCalledExactlyOnceWith('settings');
    });
    const items = [{ id: 'a', label: 'Alpha', badge: 0 }, { id: 'b', label: 'Beta', badge: 'New' }, { id: 'c', label: 'Gamma', badge: '' }];
    it('PR359 Course Path hub has two available outlined destinations and no self destination', async () => {
        const options = learnerCourseSections('course/id');
        await render(<RouteNavigation label="Course sections" options={options} onChange={vi.fn()} />);
        const navigation = host.querySelector('nav[aria-label="Course sections"]')!;
        const links = [...navigation.querySelectorAll('a')];
        expect(links.map(link => [link.textContent, link.getAttribute('href')])).toEqual([
            ['Mastery Map', '/courses/course%2Fid/mastery'], ['Assessments', '/courses/course%2Fid/assessments'],
        ]);
        expect(navigation.querySelector('[aria-current], [aria-pressed], button')).toBeNull();
        expect(links.every(link => link.classList.contains('MuiButton-outlined'))).toBe(true);
        expect(links.map(link => link.querySelectorAll('svg').length)).toEqual([1, 0]);
    });

    it('uses canonical artwork with a name or decorative semantics and caller-sized height', async () => {
        await render(<><BrandLogo /><BrandLogo size={44} decorative /></>);
        const [named, decorative] = host.querySelectorAll('img');
        expect(named.getAttribute('src')).toBe('/favicon.svg'); expect(named.alt).toBe('CodeMastery');
        expect(named.getAttribute('height')).toBe('34'); expect(named.hasAttribute('aria-hidden')).toBe(false);
        expect(decorative.getAttribute('src')).toBe(named.getAttribute('src')); expect(decorative.alt).toBe('');
        expect(decorative.getAttribute('height')).toBe('44'); expect(decorative.getAttribute('aria-hidden')).toBe('true');
    });
    it('shares canonical artwork between navigation and authentication without duplicating the wordmark name', async () => {
        await render(<><AppHeader navItems={[]} />
            <AuthLayout title="Welcome back"><p>Caller content</p></AuthLayout></>);
        const header = host.querySelector('header')!;
        expect(header.querySelector('img')?.getAttribute('src')).toBe('/favicon.svg');
        expect(header.querySelector('img')?.alt).toBe(''); expect(header.textContent).toContain('CodeMastery');
        // Both surfaces use the same mark and wordmark component; the mark is decorative beside the text.
        expect([...host.querySelectorAll('img')].map((img) => [img.getAttribute('src'), img.alt])).toEqual([['/favicon.svg', ''], ['/favicon.svg', '']]);
        expect([...host.querySelectorAll('[data-wordmark]')].map((node) => node.textContent)).toEqual(['CodeMastery', 'CodeMastery']);
        expect(host.querySelector('a[aria-label="CodeMastery home"]')).not.toBeNull();
        expect(host.textContent).toContain('Caller content'); expect(host.querySelector('h1')?.textContent).toBe('Welcome back');
    });
    it.each(['input', 'textarea'])('blurs a connected Auth layout %s before unmount', async (tag) => {
        await render(<AuthLayout>{tag === 'input' ? <input defaultValue="Local value" /> : <textarea defaultValue="Local value" />}</AuthLayout>);
        const input = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(tag)!;
        const connected: boolean[] = [];
        input.addEventListener('blur', () => connected.push(input.isConnected));
        await act(async () => input.focus()); await render(null);
        expect(connected).toEqual([true]); expect(input.value).toBe('Local value');
    });
    it('preserves Auth input focus across rerenders and releases only its own pagehide listener', async () => {
        const external = document.createElement('input'); document.body.append(external);
        const add = vi.spyOn(window, 'addEventListener'), remove = vi.spyOn(window, 'removeEventListener');
        try {
            await render(<StrictMode><AuthLayout title="First"><input defaultValue="Local value" /></AuthLayout></StrictMode>);
            const input = host.querySelector('input')!;
            await act(async () => input.focus());
            await render(<StrictMode><AuthLayout title="Second"><input defaultValue="Local value" /></AuthLayout></StrictMode>);
            expect(document.activeElement).toBe(input);
            const pagehide = add.mock.calls.filter(([type]) => type === 'pagehide').at(-1)?.[1];
            expect(typeof pagehide).toBe('function');
            await act(async () => window.dispatchEvent(new Event('pagehide')));
            expect(document.activeElement).not.toBe(input); expect(input.value).toBe('Local value');
            await act(async () => external.focus()); await render(null);
            expect(document.activeElement).toBe(external);
            expect(remove).toHaveBeenCalledWith('pagehide', pagehide);
        } finally { external.remove(); add.mockRestore(); remove.mockRestore(); }
    });
    it('exposes controlled current navigation in the top bar and the mobile drawer, and wraps zero badges', async () => {
        const onSelect = vi.fn(), onClose = vi.fn();
        await render(<AppHeader navItems={items} selectedNavId="a" onNavSelect={onSelect} />);
        const top = host.querySelector('header nav[aria-label="Main navigation"]')!;
        expect(top.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
        expect(top.querySelector('[aria-current="page"]')?.textContent).toContain('Alpha');
        await click([...top.querySelectorAll('button')].find((node) => node.textContent?.includes('Beta'))!);
        expect(onSelect).toHaveBeenCalledExactlyOnceWith('b');
        await render(<AppHeader navItems={items} selectedNavId="missing" onNavSelect={onSelect} />);
        expect(host.querySelector('header [aria-current]')).toBeNull();
        onSelect.mockClear();
        const props = { items, onSelect, onMobileClose: onClose };
        await render(<SidebarNav {...props} mobileOpen selectedId="a" />);
        const nav = document.querySelector('.MuiDrawer-modal nav')!;
        expect(nav.getAttribute('aria-label')).toBe('Main navigation');
        expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
        const alpha = nav.querySelector('[aria-current="page"]')!;
        expect(Array.from(alpha.children).some((child) => child.textContent === '0')).toBe(true);
        const beta = [...nav.querySelectorAll('[role="button"]')].find((node) => node.textContent?.includes('Beta'))!;
        await click(beta); expect(onSelect).toHaveBeenCalledExactlyOnceWith('b'); expect(onClose).toHaveBeenCalledTimes(1);
        await render(<SidebarNav {...props} mobileOpen selectedId="b" />);
        expect(document.querySelector('.MuiDrawer-modal nav [aria-current="page"]')?.textContent).toContain('Beta');
        await render(<SidebarNav {...props} mobileOpen selectedId="missing" />);
        expect(document.querySelector('.MuiDrawer-modal nav [aria-current]')).toBeNull();
    });
    it('routes plain clicks in-app but keeps native links for modified clicks or a missing handler', async () => {
        const items = [{ id: 'catalogue', label: 'Catalogue', href: '/courses' }];
        const fire = (link: Element, init: MouseEventInit = {}) => { const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }); link.dispatchEvent(event); return event.defaultPrevented; };
        const select = vi.fn();
        await render(<AppHeader navItems={items} onNavSelect={select} />);
        let link = host.querySelector('header nav a[href="/courses"]')!;
        expect(fire(link)).toBe(true); expect(select).toHaveBeenCalledWith('catalogue');
        select.mockClear();
        for (const modifier of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }]) {
            expect(fire(link, modifier), JSON.stringify(modifier)).toBe(false);
        }
        expect(select).not.toHaveBeenCalled();
        // Without a handler the link is an ordinary link: the browser follows its href.
        await render(<AppHeader navItems={items} />);
        link = host.querySelector('header nav a[href="/courses"]')!;
        expect(fire(link)).toBe(false);
        expect(isPlainClick({ button: 1, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false })).toBe(false);
        expect(isPlainClick({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: true })).toBe(false);
    });
    it('routes only plain primary clicks in-app on the brand, course tile, back and Learner home links', async () => {
        // Plain primary click: handled in-app (prevented). Modified, middle and already-handled clicks: left to the browser.
        const fire = (link: Element, type: string, init: MouseEventInit = {}) => {
            const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init }); link.dispatchEvent(event); return event.defaultPrevented;
        };
        const expectPlainClickOnly = (link: Element | null | undefined, handler: ReturnType<typeof vi.fn>, name: string) => {
            expect(link, name).toBeTruthy();
            for (const init of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) expect(fire(link!, 'click', init), `${name} ${JSON.stringify(init)}`).toBe(false);
            expect(fire(link!, 'auxclick', { button: 1 }), `${name} middle button`).toBe(false);
            const handledFirst = (event: Event) => event.preventDefault();
            document.addEventListener('click', handledFirst, true);
            try { fire(link!, 'click'); } finally { document.removeEventListener('click', handledFirst, true); }
            expect(handler, name).not.toHaveBeenCalled();
            expect(fire(link!, 'click'), `${name} plain`).toBe(true); expect(handler, name).toHaveBeenCalledTimes(1);
        };
        const brand = vi.fn(), tile = vi.fn(), back = vi.fn(), browse = vi.fn(), more = vi.fn(), row = vi.fn();
        await render(<>
            <AppHeader navItems={[]} brandHref="/home" onBrandSelect={brand} />
            <CourseTile title="Programming" description="Foundations" href="/courses/c1" onOpen={tile} />
            <PageHeader title="Programming" back={{ label: 'Catalogue', href: '/courses', onClick: back }} />
        </>);
        expectPlainClickOnly(host.querySelector('a[aria-label="CodeMastery home"]'), brand, 'brand');
        expectPlainClickOnly(host.querySelector('a[data-tile-link][href="/courses/c1"]'), tile, 'course tile');
        expectPlainClickOnly([...host.querySelectorAll('main a, a')].find((link) => link.textContent === 'Catalogue'), back, 'back link');
        await render(<LearnerHomePage learnerName="Linh" courses={[{ id: 'c1', title: 'Programming', href: '/courses/c1', onOpen: row }]} onBrowse={browse}
            moreCourses={{ label: 'See all 25 active courses in My courses', href: '/my-courses?status=active', onOpen: more }} />);
        const byText = (text: string) => [...host.querySelectorAll('a')].find((link) => link.textContent === text);
        expectPlainClickOnly(byText('Browse the catalogue'), browse, 'browse');
        expectPlainClickOnly(byText('See all 25 active courses in My courses'), more, 'see all');
        expectPlainClickOnly(host.querySelector('a[data-tile-link][href="/courses/c1"]'), row, 'home course row');
        // Without an in-app handler these are ordinary links: even a plain click follows the href natively.
        await render(<>
            <AppHeader navItems={[]} brandHref="/" />
            <TileTitleLink href="/courses/c2">Other</TileTitleLink>
            <PageHeader title="Other" back={{ label: 'Catalogue', href: '/courses' }} />
        </>);
        for (const link of [host.querySelector('a[aria-label="CodeMastery home"]'), host.querySelector('a[data-tile-link]'), byText('Catalogue')]) expect(fire(link!, 'click')).toBe(false);
    });
    it('accepts empty navigation without creating current state', async () => {
        await render(<SidebarNav items={[]} mobileOpen={false} onSelect={vi.fn()} onMobileClose={vi.fn()} />);
        expect(document.querySelector('[aria-current]')).toBeNull();
    });
    it('preserves caller-owned header search and account actions with the mobile toggle', async () => {
        const toggle = vi.fn();
        await render(<AppHeader menuOpen={false} onMenuToggle={toggle}
            search={<input aria-label="Caller search" defaultValue="variables" />} actions={<a href="/profile">Profile</a>} />);
        expect(host.querySelector<HTMLInputElement>('[aria-label="Caller search"]')?.value).toBe('variables');
        expect(host.querySelector('a')?.getAttribute('href')).toBe('/profile');
        await click(host.querySelector('[aria-label="Toggle navigation"]')); expect(toggle).toHaveBeenCalledTimes(1);
        expect(host.querySelector('[aria-label="Toggle navigation"]')?.getAttribute('aria-expanded')).toBe('false');
    });
    it('names each loading state in its own status line with a content-shaped skeleton and no spinner', async () => {
        await render(<><LoadingView message="Loading sample lessons" variant="tiles" count={2} /><LoadingView message=" " /></>);
        const statuses = [...host.querySelectorAll<HTMLElement>('[role="status"]')];
        expect(statuses.map((node) => node.textContent)).toEqual(['Loading sample lessons', 'Loading...']);
        expect(new Set(statuses.map((node) => node.id)).size).toBe(2);
        // DESIGN.md › Feedback: skeletons, not spinners, carry loading feedback.
        expect(host.querySelector('[role="progressbar"], .MuiCircularProgress-root')).toBeNull();
        expect(host.querySelectorAll('.MuiSkeleton-root').length).toBeGreaterThan(0);
        statuses.forEach((node) => expect(node.closest('[aria-hidden="true"]')).toBeNull());
    });
    it('updates the loading name in place, keeping the same status element', async () => {
        await render(<LoadingView message="First" />); const status = host.querySelector('[role="status"]')!; const id = status.id;
        await render(<LoadingView message="Second" />);
        expect(host.querySelector('[role="status"]')).toBe(status); expect(status.id).toBe(id); expect(status.textContent).toBe('Second');
    });
    it('preserves empty/error supplied content, actions and optional retry', async () => {
        const retry = vi.fn();
        await render(<><EmptyView title="No samples" message="Choose a fixture" action={<button>Browse samples</button>} />
            <ErrorView title="Preview failed" message="Sample error" onRetry={retry} retryLabel="Try preview" /></>);
        expect(host.textContent).toContain('No samples'); expect(host.textContent).toContain('Choose a fixture');
        await click([...host.querySelectorAll('button')].find((button) => button.textContent === 'Try preview')!);
        expect(retry).toHaveBeenCalledTimes(1);
        await render(<ErrorView />); expect(host.querySelector('button')).toBeNull();
    });
    it('preserves supplied page actions and dialog callbacks', async () => {
        const confirm = vi.fn(), cancel = vi.fn();
        await render(<><PageHeader title="Preview" subtitle="Sample only" actions={<button>Action</button>} />
            <ConfirmDialog open title="Reset preview?" message="Local samples only" onConfirm={confirm} onCancel={cancel} /></>);
        expect(host.textContent).toContain('Sample only');
        const dialog = document.querySelector('[role="dialog"]')!;
        expect(dialog).not.toBeNull();
        await click([...dialog.querySelectorAll('button')].find((button) => button.textContent === 'Confirm')!);
        await click([...dialog.querySelectorAll('button')].find((button) => button.textContent === 'Cancel')!);
        expect(confirm).toHaveBeenCalledTimes(1); expect(cancel).toHaveBeenCalledTimes(1);
    });
    it('keeps non-destructive focus and cancellable busy defaults for existing dialog callers', async () => {
        const cancel = vi.fn();
        const props = { open: true, title: 'Save grade?', message: 'Review this grade.', onConfirm: vi.fn(), onCancel: cancel };
        await render(<ConfirmDialog {...props} />);
        expect(document.activeElement?.textContent).toBe('Confirm');
        await render(<ConfirmDialog {...props} busy />);
        const actions = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')];
        expect(actions[0].disabled).toBe(false); expect(actions[1].disabled).toBe(true);
        await key(actions[0], 'Escape'); expect(cancel).toHaveBeenCalledTimes(1);
    });
    it('ignores actions during dialog exit after Escape and accepts a fresh confirmation on reopen', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
            const cancel = vi.fn(), confirm = vi.fn();
            const dialog = (open: boolean) => <StrictMode><ConfirmDialog open={open} title="Publish assignment?"
                message="Review the assignment." onConfirm={confirm} onCancel={cancel} /></StrictMode>;
            await render(dialog(true));
            const [back, submit] = document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button');
            await key(submit, 'Escape');
            expect(cancel).toHaveBeenCalledOnce();
            await render(dialog(false));
            expect(submit.isConnected).toBe(true);
            await act(async () => { submit.click(); back.click(); });
            await key(back, 'Escape');
            expect(confirm).not.toHaveBeenCalled();
            expect(cancel).toHaveBeenCalledOnce();
            await render(dialog(true));
            await act(async () => document.querySelector<HTMLButtonElement>('[role="dialog"] button:last-child')!.click());
            expect(confirm).toHaveBeenCalledOnce();
        } finally { vi.useRealTimers(); }
    });
    it('locks explicit non-cancellable dialogs and calls exit only after closure', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
            const cancel = vi.fn(), exited = vi.fn();
            const props = { title: 'Hide course?', message: 'Review the consequences.', isDestructive: true, onConfirm: vi.fn(), onCancel: cancel, onExited: exited };
            await render(<ConfirmDialog {...props} open busy cancelDisabled />);
            const actions = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')];
            expect(actions.every(action => action.disabled)).toBe(true);
            await key(document.querySelector('[role="dialog"]')!, 'Escape'); expect(cancel).not.toHaveBeenCalled();
            expect(exited).not.toHaveBeenCalled();
            await render(<ConfirmDialog {...props} open={false} />);
            await act(async () => vi.advanceTimersByTime(300));
            expect(exited).toHaveBeenCalledTimes(1); expect(document.querySelector('[role="dialog"]')).toBeNull();
        } finally { vi.useRealTimers(); }
    });
    it('names/describes the dialog and focuses cancel after destructive-dialog entry', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
            await render(<StrictMode><ConfirmDialog open title="Discard preview?" message="Only local inputs change" isDestructive onConfirm={vi.fn()} onCancel={vi.fn()} /></StrictMode>);
            expect(document.activeElement?.textContent).toBe('Cancel');
            await act(async () => vi.advanceTimersByTime(300));
            const dialog = document.querySelector('[role="dialog"]')!;
            expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('Discard preview?');
            expect(document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent).toBe('Only local inputs change');
            expect(document.activeElement?.textContent).toBe('Cancel');
        } finally { vi.useRealTimers(); }
    });
    it('advances dialog-surface focus while preserving an action chosen before the focus microtask', async () => {
        await render(<StrictMode><ConfirmDialog open title="Discard preview?" message="Local inputs only" isDestructive onConfirm={vi.fn()} onCancel={vi.fn()} /></StrictMode>);
        const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
        const actions = dialog.querySelectorAll('button');
        await act(async () => { dialog.focus(); actions[1].focus(); });
        expect(document.activeElement).toBe(actions[1]);
        await act(async () => dialog.focus());
        expect(document.activeElement).toBe(actions[0]);
    });
    it('keeps a user-selected dialog action focused when the entry transition completes', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
            await render(<ConfirmDialog open title="Discard preview?" message="Local inputs only" isDestructive onConfirm={vi.fn()} onCancel={vi.fn()} />);
            const actions = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')];
            expect(document.activeElement).toBe(actions[0]);
            await act(async () => actions[1].focus());
            await act(async () => vi.advanceTimersByTime(300));
            expect(document.activeElement).toBe(actions[1]);
        } finally { vi.useRealTimers(); }
    });
    it('releases the dialog and scroll lock without an authored exit delay under reduced motion', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, onchange: null,
            addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: () => false }));
        try {
            const props = { title: 'Preview', message: 'Local only', onConfirm: vi.fn(), onCancel: vi.fn() };
            await render(<ConfirmDialog {...props} open />);
            await act(async () => vi.advanceTimersByTime(1));
            expect(document.querySelector('[role="dialog"]')).not.toBeNull();
            await render(<ConfirmDialog {...props} open={false} />);
            await act(async () => vi.advanceTimersByTime(1));
            expect(document.querySelector('[role="dialog"]')).toBeNull();
            expect(document.body.style.overflow).toBe('');
        } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
    });
    it('removes the mobile modal and restores visible focus when crossing the desktop breakpoint', async () => {
        let desktop = false;
        const listeners = new Set<() => void>();
        vi.stubGlobal('matchMedia', (media: string) => ({ get matches() { return media.includes('min-width:900px') && desktop; }, media,
            addEventListener: (_: string, listener: () => void) => listeners.add(listener),
            removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
            addListener: (_: () => void) => undefined, removeListener: (_: () => void) => undefined }));
        try {
            const onSelect = vi.fn();
            await render(<DashboardLayout navItems={items} selectedNavId="a" onNavSelect={onSelect}><PageHeader title="Preview" /></DashboardLayout>);
            await click(host.querySelector('[aria-label="Toggle navigation"]'));
            expect(document.querySelector('.MuiDrawer-modal')).not.toBeNull(); expect(document.body.style.overflow).toBe('hidden');
            await act(async () => { desktop = true; [...listeners].forEach((notify) => notify()); });
            expect(document.querySelector('.MuiDrawer-modal')).toBeNull(); expect(document.body.style.overflow).toBe('');
            expect(document.activeElement).toBe(host.querySelector('header nav [aria-current="page"]'));
            expect(onSelect).not.toHaveBeenCalled();
        } finally { vi.unstubAllGlobals(); }
    });
    it('reopens reduced-motion navigation with working focus and Escape, without retaining a closed modal', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        vi.stubGlobal('matchMedia', (media: string) => ({ matches: media.includes('prefers-reduced-motion'), media,
            addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
        try {
            const onClose = vi.fn();
            const nav = (open: boolean) => <SidebarNav items={items} selectedId="a" mobileOpen={open} onSelect={vi.fn()} onMobileClose={onClose} />;
            await render(nav(false)); expect(document.querySelector('.MuiDrawer-modal')).toBeNull();
            for (let attempt = 1; attempt <= 2; attempt++) {
                await render(nav(true)); await act(async () => vi.advanceTimersByTime(1));
                const paper = document.querySelector<HTMLElement>('.MuiDrawer-modal .MuiDrawer-paper')!;
                expect(paper.contains(document.activeElement)).toBe(true);
                await act(async () => paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
                expect(onClose).toHaveBeenCalledTimes(attempt);
                await render(nav(false)); await act(async () => vi.advanceTimersByTime(1));
                expect(document.querySelector('.MuiDrawer-modal')).toBeNull(); expect(document.body.style.overflow).toBe('');
            }
        } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
    });
});

describe('Lit Path design-system primitives', () => {
    it('never communicates state by colour alone: pills carry text and a glyph', async () => {
        await render(<><StatusPill tone="mint" icon="check-circle">Completed</StatusPill><RecommendationTag type="skip" /></>);
        expect(host.textContent).toContain('Completed'); expect(host.textContent).toContain('Test-out');
        expect(host.querySelectorAll('svg')).toHaveLength(2);
    });
    it('draws every StatusPill glyph in its label colour (currentColor), in each tone and both schemes', async () => {
        const tonesUnderTest = ['neutral', 'mint', 'butter', 'rose', 'sky', 'lilac', 'dashed', 'ink'] as const;
        for (const scheme of ['light', 'dark'] as const) {
            document.documentElement.dataset.colorScheme = scheme;
            await render(<>{tonesUnderTest.map((tone) => <StatusPill key={tone} tone={tone} icon="eye">{tone}</StatusPill>)}
                <MasteryLegend dense /><RecommendationTag type="remedial" /><StatusPill tone="mint" icon="eye" size="tag">Published</StatusPill></>);
            const pills = [...host.querySelectorAll<HTMLElement>('[data-tone]')];
            expect(pills.length).toBe(tonesUnderTest.length + 4 + 1 + 1);
            for (const pill of pills) {
                const glyph = pill.querySelector('svg')!, label = pill.querySelector<HTMLElement>(':scope > span')!;
                expect(getComputedStyle(glyph).color, `${scheme} ${pill.textContent}`).toBe(getComputedStyle(pill).color);
                expect(styleColor(label, 'color')).toBe(styleColor(pill, 'color'));
            }
        }
    });
    it('exposes exactly the four approved mastery states with their meanings and no numbers', async () => {
        await render(<><MasteryLegend /><MasteryTag state="weak" /></>);
        expect([...host.querySelectorAll('[aria-label="Mastery states"] li')].map((li) => li.textContent)).toEqual([
            'UnknownNot assessed yet.', 'LearningSome quiz evidence, not yet mastered.', "MasteredQuiz evidence shows you've mastered this skill.", 'WeakQuiz evidence shows a gap to review.']);
        expect(host.textContent).not.toMatch(/\d/);
    });
    it('renders a captioned table with a row header and switches to stacked label/value rows below 600 px', async () => {
        const props = { label: 'People', rows: [{ id: '1', name: 'Ana', role: 'Learner' }], getRowId: (row: { id: string }) => row.id,
            columns: [{ key: 'name', header: 'Name', primary: true, render: (row: { name: string }) => row.name }, { key: 'role', header: 'Role', render: (row: { role: string }) => row.role }] };
        await render(<DataTable {...props} />);
        expect(host.querySelector('table caption')?.textContent).toBe('People'); expect(host.querySelector('tbody th[scope="row"]')?.textContent).toBe('Ana');
        vi.stubGlobal('matchMedia', (media: string) => ({ matches: media.includes('max-width'), media, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
        try {
            await render(<DataTable {...props} />);
            expect(host.querySelector('table')).toBeNull(); expect(host.querySelector('ul[aria-label="People"] dt')?.textContent).toBe('Role');
        } finally { vi.unstubAllGlobals(); }
    });
    it('turns the confirmation into a full-screen sheet below 600 px with Cancel still focused first', async () => {
        const props = { title: 'Leave course?', message: 'Your learning history will be preserved.', confirmLabel: 'Leave course', isDestructive: true, onConfirm: vi.fn(), onCancel: vi.fn() };
        await render(<ConfirmDialog {...props} open />);
        expect(document.querySelector('.MuiDialog-paperFullScreen')).toBeNull();
        await render(<ConfirmDialog {...props} open={false} />);
        vi.stubGlobal('matchMedia', (media: string) => ({ matches: media.includes('max-width:599.95px'), media, onchange: null,
            addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: () => false }));
        try {
            await render(<ConfirmDialog {...props} open />);
            const sheet = document.querySelector<HTMLElement>('[role="dialog"].MuiDialog-paperFullScreen');
            expect(sheet).not.toBeNull(); expect(document.activeElement?.textContent).toBe('Cancel');
            expect([...sheet!.querySelectorAll('button')].map((button) => button.textContent)).toEqual(['Cancel', 'Leave course']);
        } finally { vi.unstubAllGlobals(); }
    });
    it('clears a search pill with Escape or its clear button and keeps focus in the field', async () => {
        const clear = vi.fn(), change = vi.fn();
        await render(<SearchPill label="Search users" value="Linh" onChange={change} onClear={clear} />);
        const input = host.querySelector<HTMLInputElement>('input[aria-label="Search users"]')!;
        await act(async () => input.focus());
        await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
        expect(clear).toHaveBeenCalledTimes(1); expect(document.activeElement).toBe(input);
        const button = host.querySelector<HTMLButtonElement>('button[aria-label="Clear search users"]')!;
        await act(async () => { button.focus(); button.click(); });
        expect(clear).toHaveBeenCalledTimes(2); expect(document.activeElement).toBe(input);
        await render(<SearchPill label="Search users" value="" onChange={change} onClear={clear} />);
        await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
        expect(clear).toHaveBeenCalledTimes(2); expect(host.querySelector('button[aria-label="Clear search users"]')).toBeNull();
    });
    it('draws the active-tab reach as one symmetric bell that leaves the edge tangentially', () => {
        const d = canvasReachPath(88, 14);
        const segments = [...d.matchAll(/C([\d. -]+)/g)].map((m) => m[1].trim().split(/\s+/).map(Number));
        const start = d.match(/^M([\d.]+) ([\d.]+)/)!.slice(1).map(Number);
        const ends = [start, ...segments.map((c) => [c[4], c[5]])];
        expect(start).toEqual([0, 14]); expect(ends.at(-1)).toEqual([88, 14]);
        expect(Math.min(...ends.map(([, y]) => y))).toBe(0); expect(ends.find(([, y]) => y === 0)![0]).toBe(44);
        // Mirror symmetry: every end point has its reflection about x = 44.
        for (const [x, y] of ends) expect(ends.some(([mx, my]) => Math.abs(mx - (88 - x)) < 0.002 && Math.abs(my - y) < 0.002)).toBe(true);
        // Horizontal tangents where it meets the straight edge, and a monotonic rise to the crest.
        expect(segments[0][1]).toBe(14); expect(segments.at(-1)![3]).toBe(14);
        const half = ends.slice(0, ends.length / 2 + 1).map(([, y]) => y);
        expect(half.every((y, i) => i === 0 || y <= half[i - 1])).toBe(true);
        expect(d.endsWith('V15 H0 Z')).toBe(true);
    });
    it('cuts the reach out of the header with a mask built from the bell path, painting nothing', () => {
        const svg = decodeURIComponent(REACH_MASK.match(/^url\("data:image\/svg\+xml,(.+)"\)$/)![1]);
        expect(svg).toContain('viewBox="0 0 88 15"'); expect(svg).toContain(`d="${canvasReachPath(88, 14)}"`);
        expect(svg).not.toMatch(/fill="#|fill="white|fill="rgb/);
        // Rising and sinking scale the bell vertically only, so its shoulders stay tangential at every height.
        expect(svg).toContain('preserveAspectRatio="none"');
    });
    it('moves the reach by its own rules: rise and sink in place, slide between items, jump on layout', () => {
        const open = { x: 100, open: true, animate: false };
        // First placement and re-measurement (resize, fonts, breakpoint) jump without motion.
        expect(nextReachShape(null, 100, false)).toEqual({ shape: open, rise: false });
        expect(nextReachShape(open, 140, false)).toEqual({ shape: { x: 140, open: true, animate: false }, rise: false });
        expect(nextReachShape(open, null, false)).toEqual({ shape: { x: 100, open: false, animate: false }, rise: false });
        // The same item never restarts: the previous shape object is kept.
        expect(nextReachShape(open, 100, true).shape).toBe(open);
        // A different item slides the raised bell.
        expect(nextReachShape(open, 300, true)).toEqual({ shape: { x: 300, open: true, animate: true }, rise: false });
        // Losing the active item sinks it where it is.
        expect(nextReachShape(open, null, true)).toEqual({ shape: { x: 100, open: false, animate: true }, rise: false });
        // Interrupting a slide (target 300, painted at 212.5) sinks at the painted position, not at the slide target.
        expect(nextReachShape({ x: 300, open: true, animate: true }, null, true, 212.5)).toEqual({ shape: { x: 212.5, open: false, animate: true }, rise: false });
        expect(nextReachShape(open, null, true, 100.2)).toEqual({ shape: { x: 100, open: false, animate: true }, rise: false });
        const sunk = { x: 100, open: false, animate: true };
        expect(nextReachShape(sunk, null, true).shape).toBe(sunk);
        // A newly active item rises at its own position: closed there first, never slid in from elsewhere.
        expect(nextReachShape(null, 300, true)).toEqual({ shape: { x: 300, open: false, animate: false }, rise: true });
        expect(nextReachShape(sunk, 300, true)).toEqual({ shape: { x: 300, open: false, animate: false }, rise: true });
        // Returning to a sinking bell's item reverses it in place.
        expect(nextReachShape(sunk, 100, true)).toEqual({ shape: { x: 100, open: true, animate: true }, rise: false });
    });
    it('outlines the canvas so it reaches under the bar and its visible corners start at the bar edge', () => {
        const d = canvasOutlinePath(1264, 900, 14, 32, 32);
        // A band under the bar (inset by the corner radius), then corners that begin at y = rise.
        expect(d.startsWith('M32 0 H1232 V14 A32 32 0 0 1 1264 46')).toBe(true);
        expect(d).toContain('V868 A32 32 0 0 1 1232 900 H32 A32 32 0 0 1 0 868 V46 A32 32 0 0 1 32 14 Z');
        // Phones: 24 px top corners, square bottom.
        expect(canvasOutlinePath(390, 600, 14, 24, 0)).toBe('M24 0 H366 V14 A24 24 0 0 1 390 38 V600 L390 600 H0 L0 600 V38 A24 24 0 0 1 24 14 Z');
    });
    it('writes the canvas outline inside the observer callback, so a taller page never paints the old clip', async () => {
        const observers: { target?: Element; notify: ResizeObserverCallback }[] = [];
        vi.stubGlobal('ResizeObserver', class { record: typeof observers[number]; constructor(notify: ResizeObserverCallback) { this.record = { notify }; observers.push(this.record); }
            observe(target: Element) { this.record.target ??= target; } disconnect() {} });
        try {
            await render(<DashboardLayout navItems={[{ id: 'a', label: 'Alpha' }]} selectedNavId="a" onNavSelect={vi.fn()}><h1>Fixture</h1></DashboardLayout>);
            const main = host.querySelector<HTMLElement>('main')!, outline = observers.find((o) => o.target === main)!;
            expect(main.style.clipPath).toMatch(/^path\('M/);
            Object.defineProperty(main, 'offsetWidth', { configurable: true, value: 1264 });
            Object.defineProperty(main, 'offsetHeight', { configurable: true, value: 2536 });
            // No React render runs between the callback and the assertion: the element is updated synchronously.
            outline.notify([], {} as ResizeObserver);
            expect(main.style.clipPath).toBe(`path("${canvasOutlinePath(1264, 2536, 14, 24, 0)}")`.replace(/"/g, "'"));
        } finally { vi.unstubAllGlobals(); }
    });
    it('keeps one UI face, a dedicated code face and a wordmark face in the theme', async () => {
        expect(fontStack.split(',')[0]).toBe('"Google Sans Flex"'); expect(codeFontStack.split(',')[0]).toBe('"JetBrains Mono"');
        expect(brandFontStack.split(',')[0]).toBe('"CodeMastery Wordmark"');
        for (const stack of [fontStack, codeFontStack, brandFontStack]) expect(stack).not.toMatch(/Figtree|Jakarta|Inter|Neue Montreal|Suisse|Be Vietnam/);
        expect(appTheme.typography.fontFamily).toBe(fontStack);
        for (const variant of ['h1', 'body1', 'button', 'caption'] as const) expect(appTheme.typography[variant].fontFamily).toBe(fontStack);
        expect(appTheme.typography.code.fontFamily).toBe(codeFontStack);
        await render(<><BrandWordmark size={32} /><CodeBlock code="print('xin chào')" /></>);
        const wordmark = host.querySelector<HTMLElement>('[data-wordmark]')!;
        expect(wordmark.textContent).toBe('CodeMastery'); expect(getComputedStyle(wordmark).fontWeight).toBe('800');
        expect(getComputedStyle(wordmark).fontFamily).toContain('CodeMastery Wordmark');
        expect(getComputedStyle(host.querySelector('pre')!).fontFamily).toContain('JetBrains Mono');
    });
    it('scales the header lockup as one unit: mark, gap and wordmark from one size', async () => {
        expect(presentationTokens.brandMark).toEqual({ narrow: 32, xs: 36, sm: 40 });
        await render(<><AppHeader navItems={[]} /><BrandWordmark size={40} /></>);
        // The header mark reserves the larger (>= 600 px) size; height stays the only sizing input.
        expect(host.querySelector('header img')?.getAttribute('height')).toBe('40');
        const [, plain] = host.querySelectorAll<HTMLElement>('[data-wordmark]');
        expect(getComputedStyle(plain).fontSize).toBe('1.5625rem'); // 0.625 × 40 px
        const img = host.querySelectorAll('img')[1];
        expect(img.getAttribute('height')).toBe('40'); expect(getComputedStyle(img).width).toBe('auto');
        expect(getComputedStyle(plain.parentElement!).gap).toBe('12px'); // 0.3 × 40 px
    });
    it('reads a course language only from a single language named by the course itself', () => {
        expect(courseLanguage({ title: 'Python Fundamentals' })).toBe('python');
        expect(courseLanguage({ title: 'Introduction to Programming', description: 'Variables and loops in Python.' })).toBe('python');
        expect(courseLanguage({ title: 'TypeScript Basics', description: 'Not Python.' })).toBe('typescript');
        // Nothing named, several named, or a language without an approved logo: no logo is guessed.
        expect(courseLanguage({ title: 'Introduction to Programming', description: 'Demo course for the Interim catalogue' })).toBeNull();
        expect(courseLanguage({ title: 'Computational Thinking', description: null })).toBeNull();
        expect(courseLanguage({ title: 'Python and Java side by side' })).toBeNull();
        expect(courseLanguage({ title: 'JavaScript Essentials' })).toBe('javascript');
        expect(courseLanguage({ title: 'C++ for Python programmers' })).toBeNull();
        expect(courseLanguage({ title: 'Pythonic patterns' })).toBeNull();
        expect(courseLanguage({ title: 'Course 01', description: 'Practice course number 1 for catalogue paging.' })).toBeNull();
    });
    it('shows every course mark on one neutral container: approved artwork, otherwise one Deep Logo Blue programming glyph; no per-course initials, ink or gradient', async () => {
        await render(<><CourseTile title="Python Fundamentals" description="Variables and loops." href="#" onOpen={() => undefined} />
            <CourseTile title="Introduction to Programming" description="Demo course for the Interim catalogue" href="#" onOpen={() => undefined} /></>);
        const [python, generic] = host.querySelectorAll<HTMLElement>('[data-course-mark]');
        expect(python.dataset.courseMark).toBe('python'); expect(python.getAttribute('aria-hidden')).toBe('true');
        const logo = python.querySelector('img')!;
        expect(logo.getAttribute('src')).toBe(COURSE_LOGOS.python.src); expect(logo.alt).toBe('');
        expect(generic.dataset.courseMark).toBe('generic'); expect(generic.getAttribute('aria-hidden')).toBe('true');
        expect(generic.textContent).toBe(''); expect(generic.querySelector('img')).toBeNull(); expect(generic.querySelector('svg')).not.toBeNull();
        expect(styleColor(generic, 'color')).toBe(BRAND_700);
        for (const mark of [python, generic]) {
            expect(styleColor(mark, 'background-color')).toBe('rgb(246, 246, 247)'); // canvas-100
            expect(getComputedStyle(mark).boxShadow).toContain('var(--mui-palette-roles-line-hairline)');
            expect(getComputedStyle(mark).backgroundImage).not.toContain('gradient');
            expect(getComputedStyle(mark).backgroundColor).not.toBe('rgb(10, 11, 15)'); // never ink-950
            expect(getComputedStyle(mark).width).toBe('48px'); expect(getComputedStyle(mark).height).toBe('48px');
            expect(getComputedStyle(mark).borderRadius).toBe('16px');
        }
        // The tile's accessible name stays the course title; the mark adds no text or image name.
        expect(host.querySelector('a[data-tile-link]')?.textContent).toBe('Python Fundamentals');
    });
    it('covers the finite identity palette with AA text in both schemes and stable UUID normalization', () => {
        const luminance = (hex: string) => {
            const [r, g, b] = hex.slice(1).match(/../g)!.map(value => parseInt(value, 16) / 255)
                .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
            return .2126 * r + .7152 * g + .0722 * b;
        };
        for (const scheme of ['light', 'dark'] as const) for (const slot of [...identitySlots, 'fallback'] as const) {
            const palette = themeRoles[scheme].identity;
            expect((luminance(palette[slot]) + .05) / (luminance(palette.text) + .05)).toBeGreaterThanOrEqual(4.5);
            expect(palette[slot]).toBe(identityPalette[slot]);
        }
        const ids = Array.from({ length: 100 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
        expect(new Set(ids.map(identitySlot))).toEqual(new Set(identitySlots));
        expect(identitySlot('  ABCD-EF  ')).toBe(identitySlot('abcd-ef'));
        expect(identitySlot()).toBe('fallback'); expect(identitySlot('')).toBe('fallback');
    });
    it('keeps one deterministic identity across account, names and presentation contexts, without exposing UUIDs', async () => {
        const id = '00000000-0000-4000-8000-000000000001';
        await render(<><AppHeader navItems={[]} actions={<AccountMenu userId={id} displayName="Linh Pham" role="Learner" renderItems={() => []} />} />
            <Monogram name="Đặng" userId={id.toUpperCase()} /><Monogram name={'e\u0301mile'} /><Monogram name="" /><Monogram name="👩‍💻" /></>);
        const avatars = [...host.querySelectorAll<HTMLElement>('[data-monogram]')];
        expect(avatars.map(node => node.textContent)).toEqual(['L', 'Đ', 'É', '?', '👩‍💻']);
        expect(avatars[0].dataset.monogram).toBe(avatars[1].dataset.monogram);
        expect(styleColor(avatars[0], 'background-color')).toBe(styleColor(avatars[1], 'background-color'));
        expect(avatars[2].dataset.monogram).toBe('fallback');
        expect(avatars.every(node => node.getAttribute('aria-hidden') === 'true')).toBe(true);
        expect(host.innerHTML).not.toContain(id);
    });
    it('sizes each logo optically: the visible artwork fills its own share of the container, centred, unstretched', async () => {
        const titles = ['Python Fundamentals', 'TypeScript Basics', 'C Programming', 'C++ Fundamentals', 'C# Fundamentals', 'Java Fundamentals', 'JavaScript Fundamentals', 'SQL Fundamentals'];
        await render(<>{[32, 48].flatMap(size => titles.map(title => <CourseMark key={size + title} title={title} size={size} />))}</>);
        for (const mark of host.querySelectorAll<HTMLElement>('[data-course-mark]')) {
            const spec = COURSE_LOGOS[mark.dataset.courseMark as keyof typeof COURSE_LOGOS];
            const size = parseFloat(getComputedStyle(mark).width), img = mark.querySelector('img')!, style = getComputedStyle(img);
            const width = parseFloat(style.width), height = parseFloat(style.height), left = parseFloat(style.left), top = parseFloat(style.top);
            expect(width / height).toBeCloseTo(spec.aspect, 6);
            const art = { w: spec.art.w * width, h: spec.art.h * height };
            expect(Math.max(art.w, art.h)).toBeCloseTo(spec.scale * size, 6);
            expect(left + (spec.art.x + spec.art.w / 2) * width).toBeCloseTo(size / 2, 6);
            expect(top + (spec.art.y + spec.art.h / 2) * height).toBeCloseTo(size / 2, 6);
            expect(left + spec.art.x * width).toBeGreaterThanOrEqual(0);
            expect(top + spec.art.y * height).toBeGreaterThanOrEqual(0);
            expect(left + (spec.art.x + spec.art.w) * width).toBeLessThanOrEqual(size);
            expect(top + (spec.art.y + spec.art.h) * height).toBeLessThanOrEqual(size);
            if (mark.dataset.courseMark === 'python') expect(top + height).toBeLessThanOrEqual(size); // Retain the official soft shadow.
        }
        // A solid square is set smaller than an open mark so the two read at the same size.
        expect(COURSE_LOGOS.typescript.scale).toBeLessThan(COURSE_LOGOS.python.scale);
    });
    it('draws the path line as a 4/6 dash, solid only after a completed item', async () => {
        expect(pathLine).toEqual({ width: 2, dash: 4, gap: 6, dasharray: '4 6' });
        await render(<PathSpine sections={[{ id: 's', items: [{ id: 'a', node: 'done', content: 'A' }, { id: 'b', node: 'current', content: 'B' }, { id: 'c', node: 'todo', content: 'C' }] }]} />);
        const lines = [...host.querySelectorAll<HTMLElement>('[data-path-line]')];
        expect(lines.map((line) => line.dataset.pathLine)).toEqual(['solid', 'solid', 'dashed', 'dashed']);
        expect(getComputedStyle(lines[1]).width).toBe('2px');
    });
    it('keeps shadows and type in the shared tokens: segmented control shadow and the display step', () => {
        const toggle = appTheme.components?.MuiToggleButton?.styleOverrides?.root as Record<string, Record<string, unknown>>;
        expect(toggle['&.Mui-selected, &.Mui-selected:hover'].boxShadow).toBe(shadow.control);
        expect(appTheme.typography.display).toMatchObject({ fontSize: '3.5rem', fontWeight: 600, '@media (max-width:599.95px)': { fontSize: '2.5rem' } });
        expect(color.chromeHover).toBe('#2A2D35'); expect(color.rose800).toBe('#951C13');
    });
    it('marks a header utility as current for the page it opens', async () => {
        await render(<><HeaderIconButton label="Notifications" icon="bell" badge={3} current /><HeaderIconButton label="Help" icon="info" /></>);
        const [bell, other] = host.querySelectorAll('button');
        expect(bell.getAttribute('aria-current')).toBe('page'); expect(bell.getAttribute('aria-label')).toBe('Notifications, 3 unread');
        expect(styleColor(bell, 'background-color')).toBe('rgb(28, 30, 36)'); // chrome-raised
        expect(other.hasAttribute('aria-current')).toBe(false);
    });
    it.each([[999, 1000], [1000, 999], [1000, 0], [1000, undefined], [0, 1000], [undefined, 1000], [1000, 1001], [1001, 99999]])(
        'preserves the focused notification link when its count changes from %s to %s', async (before, after) => {
            const action = vi.fn();
            const utility = (badge: number | undefined) => <><HeaderIconButton label="Notifications" icon="bell" badge={badge} current href="/notifications"
                onClick={(event) => { event.preventDefault(); action(); }} /><button>Next utility</button></>;
            await render(utility(before));
            const original = host.querySelector<HTMLAnchorElement>('a[href="/notifications"]')!;
            original.focus();
            await render(utility(after));
            const updated = host.querySelector<HTMLAnchorElement>('a[href="/notifications"]')!;
            expect(updated).toBe(original); expect(document.activeElement).toBe(original);
            expect(updated.getAttribute('aria-label')).toBe(after ? `Notifications, ${after} unread` : 'Notifications');
            expect(updated.getAttribute('aria-current')).toBe('page');
            await click(updated); expect(action).toHaveBeenCalledOnce();
        });
    it('keeps the Theme menu open on selection, exposes radio state and announces the effective choice', async () => {
        await render(<ThemeControl />);
        const trigger = host.querySelector<HTMLButtonElement>('button[aria-label="Theme: System (currently Dark)"]')!;
        expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
        await click(trigger);
        const items = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
        expect(items.map((item) => item.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
        const dark = items[2];
        await click(dark);
        expect(document.querySelector('[role="menu"]')).not.toBeNull();
        expect(document.querySelector('[role="menuitemradio"][aria-checked="true"]')?.textContent).toContain('Dark');
        expect(document.activeElement).toBe(document.querySelector('[role="menuitemradio"][aria-checked="true"]'));
        expect(themeStatus()).toBe('Theme set to Dark.');
        expect(host.querySelector('button[aria-label^="Theme:"]')?.getAttribute('aria-label')).toBe('Theme: Dark');
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
    });
    it('names concise Theme items and preserves an accessible effective System scheme', async () => {
        await render(<ThemeControl />);
        const trigger = host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.getAttribute('aria-controls')).toBeNull();
        await click(trigger);
        const menu = document.querySelector<HTMLElement>('[role="menu"]')!;
        expect(trigger.getAttribute('aria-controls')).toBe(menu.id);
        expect(menu.getAttribute('aria-label')).toBe('Theme');
        const group = menu.querySelector('[role="group"]')!;
        expect(group.getAttribute('aria-label')).toBe('Theme');
        expect([...group.querySelectorAll('[role="menuitemradio"]')].map((item) => item.textContent)).toEqual(['System', 'Light', 'Dark']);
        const system = group.querySelector('[role="menuitemradio"]')!;
        expect(document.getElementById(system.getAttribute('aria-describedby')!)?.textContent).toBe('Follows your device. Currently Dark.');
        expect(menu.textContent).not.toContain('Matches your device');
        expect(group.querySelectorAll('hr')).toHaveLength(1);
        expect(group.querySelector('hr')?.previousElementSibling?.textContent).toBe('System');
        expect(group.querySelector('hr')?.nextElementSibling?.textContent).toBe('Light');
        expect(group.querySelector('hr')?.hasAttribute('tabindex')).toBe(false);
        // The chosen item gets focus on opening; the page behind is not hidden from assistive technology.
        expect(document.activeElement?.textContent).toContain('System');
        expect(host.closest('[aria-hidden="true"]')).toBeNull();
        expect(document.querySelector('.MuiBackdrop-root, .MuiModal-root')).toBeNull();
        for (const item of group.querySelectorAll<HTMLElement>('[role="menuitemradio"]')) expect(getComputedStyle(item).minHeight).toBe('44px');
        expect(getComputedStyle(trigger).width).toBe('44px'); expect(getComputedStyle(trigger).height).toBe('44px');
    });
    it('moves through the Theme menu with arrows, Home and End, selects with Enter and returns focus on Escape', async () => {
        await render(<ThemeControl />);
        const trigger = host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
        await click(trigger);
        const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
        const menu = document.querySelector<HTMLElement>('[role="menu"]')!;
        await key(document.activeElement!, 'ArrowUp'); // wraps from System to Dark
        expect(document.activeElement).toBe(items()[2]);
        await key(document.activeElement!, 'ArrowDown'); // wraps back to System
        expect(document.activeElement).toBe(items()[0]);
        await key(document.activeElement!, 'End'); expect(document.activeElement).toBe(items()[2]);
        await key(document.activeElement!, 's'); expect(document.activeElement).toBe(items()[0]);
        await key(document.activeElement!, 'Home'); expect(document.activeElement).toBe(items()[0]);
        await key(document.activeElement!, 'ArrowDown');
        await key(document.activeElement!, 'Enter');
        expect(items()[1].getAttribute('aria-checked')).toBe('true');
        expect(document.querySelector('[role="menu"]')).toBe(menu); // still open, focus on the chosen item
        expect(document.activeElement).toBe(items()[1]);
        expect(themeStatus()).toBe('Theme set to Light.');
        await key(document.activeElement!, 'Escape');
        expect(document.querySelector('[role="menu"]')).toBeNull();
        expect(document.activeElement).toBe(trigger);
        expect(trigger.getAttribute('aria-label')).toBe('Theme: Light');
    });
    it('closes the Theme menu on Tab and returns focus to the button first, so the Tab continues from there, not from the end of the document', async () => {
        await render(<><button type="button">Before</button><ThemeControl /><button type="button">After</button></>);
        const trigger = host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
        await click(trigger);
        expect(document.activeElement?.getAttribute('role')).toBe('menuitemradio');
        // The menu is portalled to the end of <body>; the browser's default Tab starts from whatever is focused
        // when the key's default action runs, so the handler must have put focus back on the button by then.
        const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
        await act(async () => { document.activeElement!.dispatchEvent(tab); });
        expect(tab.defaultPrevented).toBe(false);
        expect(document.querySelector('[role="menu"]')).toBeNull();
        expect(document.activeElement).toBe(trigger);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(themeStatus()).toBe('');
    });
    it('does not expose the Theme menu inside a tooltip role (the Popper default)', async () => {
        await render(<ThemeControl />);
        await click(host.querySelector('button[aria-haspopup="menu"]'));
        const menu = document.querySelector<HTMLElement>('[role="menu"]')!;
        expect(menu).not.toBeNull();
        expect(menu.closest('[role="tooltip"]')).toBeNull();
    });
    it('closes the Theme menu on an outside click without changing the preference', async () => {
        await render(<><ThemeControl /><button type="button">Elsewhere</button></>);
        await click(host.querySelector('button[aria-haspopup="menu"]'));
        expect(document.querySelector('[role="menu"]')).not.toBeNull();
        await act(async () => {
            const outside = [...host.querySelectorAll('button')].find((node) => node.textContent === 'Elsewhere')!;
            outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); outside.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); outside.click();
        });
        expect(document.querySelector('[role="menu"]')).toBeNull();
        expect(host.querySelector('button[aria-haspopup="menu"]')?.getAttribute('aria-label')).toBe('Theme: System (currently Dark)');
        expect(themeStatus()).toBe('');
    });
    it('resolves the preference exactly as r12 specifies, with safe storage and media fallbacks', () => {
        expect(['system', 'light', 'dark'].every(isThemePreference)).toBe(true);
        for (const value of ['', 'Dark', 'sepia', null, undefined]) expect(isThemePreference(value)).toBe(false);
        expect(resolveThemeScheme('system', 'dark')).toBe('dark'); expect(resolveThemeScheme('system', 'light')).toBe('light');
        expect(resolveThemeScheme('light', 'dark')).toBe('light'); expect(resolveThemeScheme('dark', 'light')).toBe('dark');
        expect(themeButtonLabel('system', 'dark')).toBe('Theme: System (currently Dark)'); expect(themeButtonLabel('light', 'dark')).toBe('Theme: Light');
        expect(themeAnnouncement('system', 'dark')).toBe('Theme set to System (Dark).'); expect(themeAnnouncement('dark', 'light')).toBe('Theme set to Dark.');
        try {
            localStorage.removeItem('codemastery.theme'); expect(readStoredThemePreference()).toBe('system');
            localStorage.setItem('codemastery.theme', ''); expect(readStoredThemePreference()).toBe('system');
            localStorage.setItem('codemastery.theme', 'dark'); expect(readStoredThemePreference()).toBe('dark');
            const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Blocked.', 'SecurityError'); });
            expect(readStoredThemePreference()).toBe('system'); getItem.mockRestore();
            const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Full.', 'QuotaExceededError'); });
            expect(() => writeStoredThemePreference('light')).not.toThrow(); setItem.mockRestore();
            expect(localStorage.getItem('codemastery.theme')).toBe('dark');
            // matchMedia unsupported or throwing: System resolves to light.
            vi.stubGlobal('matchMedia', undefined); expect(readSystemScheme()).toBe('light');
            vi.stubGlobal('matchMedia', () => { throw new Error('unsupported'); }); expect(readSystemScheme()).toBe('light');
            vi.stubGlobal('matchMedia', (media: string) => ({ matches: media === '(prefers-color-scheme: dark)' })); expect(readSystemScheme()).toBe('dark');
        } finally { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); }
    });
    it('switches the root scheme instantly: colour transitions are suspended for the switch only', async () => {
        vi.useFakeTimers({ toFake: ['requestAnimationFrame'] });
        try {
            applyThemeScheme('dark');
            const root = document.documentElement;
            expect(root.dataset.colorScheme).toBe('dark'); expect(root.style.colorScheme).toBe('dark');
            expect(root.classList.contains('cm-theme-transition')).toBe(true);
            vi.advanceTimersToNextFrame(); vi.advanceTimersToNextFrame();
            expect(root.classList.contains('cm-theme-transition')).toBe(false);
            applyThemeScheme('dark'); // unchanged scheme: no suspension
            expect(root.classList.contains('cm-theme-transition')).toBe(false);
        } finally { vi.useRealTimers(); }
    });
    it('keeps the light scheme values of main and the r12 dark values for the core roles', () => {
        const { light, dark } = themeRoles;
        expect([light.bg.frame, light.bg.canvas, light.bg.surface, light.bg.fill, light.text.primary, light.text.secondary, light.line.hairline, light.line.strong, light.accent.link, light.focus.ring])
            .toEqual([color.ink950, color.canvas100, color.surface, color.fill150, color.ink900, color.ink600, color.line200, color.ink400, color.brand600, color.brand600]);
        expect([dark.bg.frame, dark.bg.canvas, dark.bg.surface, dark.bg.fill, dark.bg.raised, dark.bg.field, dark.bg.fieldDisabled, dark.text.primary, dark.text.secondary, dark.line.hairline, dark.line.strong, dark.accent.link, dark.focus.ring])
            .toEqual(['#0A0B0F', '#15171C', '#23262D', '#1D2025', '#2C3038', '#1D2025', '#15171C', '#ECEDEF', '#B4B8C0', '#363A43', '#7B818B', '#6AA8FF', '#7DB7FF']);
        expect([dark.control.primary.background, dark.control.primary.hover, dark.control.primary.text, dark.control.danger.background]).toEqual(['#ECEDEF', '#FFFFFF', '#15171C', '#D23A2E']);
        // Shared by both schemes: the frame, identity pastels and the notification count.
        expect([dark.bg.frame, dark.identity, dark.brand.badge]).toEqual([light.bg.frame, light.identity, light.brand.badge]);
        expect(appTheme.colorSchemes.light?.palette.secondary.contrastText).toBe('#FFFFFF');
        expect(appTheme.colorSchemes.dark?.palette.primary.light).toBe('#3B9CFA');
    });
    it('supports arrow-key selection in the drawer Theme radio group without closing the drawer', async () => {
        await render(<ThemeControl variant="drawer" />);
        const radios = [...host.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
        expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
        radios[0].focus();
        await act(async () => radios[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
        expect(host.querySelector('[role="radiogroup"]')).not.toBeNull();
        expect([...host.querySelectorAll('[role="radio"]')].map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
        expect(document.activeElement).toBe(host.querySelector('[role="radio"][aria-checked="true"]'));
        expect(themeStatus()).toBe('Theme set to Light.');
        await key(document.activeElement!, 'ArrowLeft');
        await key(document.activeElement!, 'ArrowLeft'); // wraps from System to Dark
        expect(document.activeElement).toBe(host.querySelector('[role="radio"][aria-checked="true"]'));
        expect(document.activeElement?.textContent).toBe('Dark');
        expect(themeStatus()).toBe('Theme set to Dark.');
        const group = host.querySelector<HTMLElement>('[role="radiogroup"]')!;
        expect(document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent).toBe('Theme');
        expect(getComputedStyle(group).height).toBe('44px');
        for (const radio of host.querySelectorAll<HTMLElement>('[role="radio"]')) expect(getComputedStyle(radio).height).toBe('44px');
        expect(host.textContent).not.toContain('Matches your device');
    });
    it('describes the System drawer radio accessibly and keeps one roving tab stop', async () => {
        await render(<ThemeControl variant="drawer" />);
        expect(host.textContent).not.toContain('Matches your device');
        const system = host.querySelector('[role="radio"]')!;
        expect(document.getElementById(system.getAttribute('aria-describedby')!)?.textContent).toBe('Follows your device. Currently Dark.');
        expect([...host.querySelectorAll('[role="radio"]')].map((radio) => radio.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    });
    it('places one Theme control per shell: top bar from 900 px, drawer footer below, never in the account menu', async () => {
        let desktop = true;
        const listeners = new Set<() => void>();
        vi.stubGlobal('matchMedia', (media: string) => ({ get matches() { return media.includes('min-width:900px') && desktop; }, media,
            addEventListener: (_: string, listener: () => void) => listeners.add(listener), removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
            addListener: () => undefined, removeListener: () => undefined }));
        try {
            const layout = <DashboardLayout navItems={[{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }]} selectedNavId="a" onNavSelect={vi.fn()} drawerFooter={<Button>Create account</Button>}
                headerUtilities={<HeaderIconButton label="Notifications" icon="bell" />}
                headerActions={<AccountMenu displayName="Linh Pham" role="Learner" renderItems={() => []} />}><PageHeader title="Preview" /></DashboardLayout>;
            await render(layout);
            const utilities = host.querySelector('header')!.querySelector('button[aria-haspopup="menu"][aria-label^="Theme:"]')!;
            expect(document.querySelectorAll('[aria-label^="Theme:"]')).toHaveLength(1);
            // Brand → navigation → Theme → utilities → account menu (D15-1).
            const account = host.querySelector('button[aria-label^="Account menu"]')!;
            expect(utilities.compareDocumentPosition(account) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            const order = [...host.querySelector('header')!.querySelectorAll<HTMLElement>('nav a, nav button, [data-nav-item], button[aria-label]')]
                .filter((node, index, all) => all.indexOf(node) === index && !node.closest('[aria-hidden="true"]'))
                .map((node) => node.getAttribute('aria-label')?.replace(/^(Theme|Account menu).*/, '$1') ?? node.textContent);
            expect(order.slice(order.indexOf('Alpha'))).toEqual(['Alpha', 'Beta', 'Theme', 'Notifications', 'Account menu']);
            await click(account);
            expect(document.querySelector('[role="menu"]')?.textContent ?? '').not.toContain('Theme');
            await act(async () => { (document.activeElement as HTMLElement | null)?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
            desktop = false;
            await act(async () => listeners.forEach((listener) => listener()));
            expect(host.querySelector('header [aria-label^="Theme:"]')).toBeNull();
            await click(host.querySelector('button[aria-label="Toggle navigation"]'));
            const drawerGroups = document.querySelectorAll('[role="radiogroup"]');
            expect(drawerGroups).toHaveLength(1);
            const create = [...document.querySelectorAll('button')].find((node) => node.textContent === 'Create account')!;
            expect(drawerGroups[0].compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            await click(document.querySelectorAll<HTMLElement>('[role="radio"]')[2]);
            expect(document.querySelector('[role="radiogroup"]')).not.toBeNull(); // the drawer stays open
        } finally { vi.unstubAllGlobals(); }
    });
    it('gives the auth layout one Theme button opposite the lockup', async () => {
        await render(<AuthLayout title="Sign in"><p>Form</p></AuthLayout>);
        const themeButtons = host.querySelectorAll('button[aria-label^="Theme:"]');
        expect(themeButtons).toHaveLength(1);
        const home = host.querySelector('[aria-label="CodeMastery home"]')!;
        expect(home.parentElement!.contains(themeButtons[0])).toBe(true);
        expect(home.compareDocumentPosition(themeButtons[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(getComputedStyle(home.parentElement!).justifyContent).toBe('space-between');
    });
    it('gives each Learner home course row the same course mark as its tile', async () => {
        await render(<LearnerHomePage learnerName="Linh" onBrowse={() => undefined} courses={[
            { id: 'a', title: 'Python Fundamentals', onOpen: () => undefined, detail: 'Instructor · A' },
            { id: 'b', title: 'Introduction to Programming', description: 'Demo course', onOpen: () => undefined, detail: 'Instructor · B' }]} />);
        const marks = [...host.querySelectorAll<HTMLElement>('ul[aria-label="Your active courses"] [data-course-mark]')];
        expect(marks.map((mark) => mark.dataset.courseMark)).toEqual(['python', 'generic']);
        for (const mark of marks) { expect(getComputedStyle(mark).width).toBe('32px'); expect(styleColor(mark, 'background-color')).toBe('rgb(246, 246, 247)'); }
    });
    it('ranks buttons: graphite primary, neutral outlined secondary, Logo Blue tertiary, red destructive', async () => {
        expect(control.primary).toBe('var(--mui-palette-roles-control-primary-background)');
        expect(control.primaryHover).toBe('var(--mui-palette-roles-control-primary-hover)');
        expect(themeRoles.light.control.primary.background).toBe(color.chromeRaised);
        expect(themeRoles.light.control.primary.hover).toBe(color.chromeHover);
        await render(<><Button variant="contained">Save</Button><Button variant="outlined">Cancel</Button><Button>Skip</Button>
            <Button variant="contained" color="error">Delete</Button><Button variant="contained" disabled>Off</Button><Button variant="outlined" disabled>Off 2</Button>
            <Button variant="contained" color="onChrome">Create account</Button><Button variant="outlined" color="onChrome">Browse</Button></>);
        const [primary, secondary, tertiary, danger, primaryOff, secondaryOff, chromePrimary, chromeSecondary] = [...host.querySelectorAll('button')].map((node) => getComputedStyle(node));
        // MUI sets contained label colours through a custom property; jsdom does not resolve var().
        const label = (style: CSSStyleDeclaration) => style.color.startsWith('var(') ? style.getPropertyValue('--variant-containedColor') : style.color;
        expect(resolvedStyleColor(primary, 'background-color')).toBe('rgb(28, 30, 36)'); expect(label(primary)).toBe('var(--mui-palette-ink-contrastText)'); // graphite, not the ink frame
        expect(themeRoles.light.control.primary.text).toBe(color.surface);
        expect(resolvedStyleColor(secondary, 'background-color')).toBe('rgb(255, 255, 255)'); expect(themeRoles.light.control.secondary.border).toBe(color.line200); expect(resolvedStyleColor(secondary, 'color')).toBe('rgb(21, 23, 28)');
        expect(['rgba(0, 0, 0, 0)', 'transparent', '']).toContain(tertiary.backgroundColor.startsWith('var(') ? tertiary.getPropertyValue('--variant-textBg') : tertiary.backgroundColor); expect(resolvedStyleColor(tertiary, 'color')).toBe('rgb(8, 102, 242)'); expect(tertiary.borderStyle).not.toBe('solid');
        expect(resolvedStyleColor(danger, 'background-color')).toBe('rgb(180, 35, 24)');
        expect(resolvedStyleColor(primaryOff, 'background-color')).toBe('rgb(238, 238, 240)'); expect(resolvedStyleColor(primaryOff, 'color')).toBe('rgb(107, 112, 121)');
        expect(resolvedStyleColor(secondaryOff, 'background-color')).toBe('rgb(255, 255, 255)'); expect(resolvedStyleColor(secondaryOff, 'color')).toBe('rgb(107, 112, 121)');
        expect(resolvedStyleColor(chromePrimary, 'background-color')).toBe('rgb(255, 255, 255)'); expect(label(chromePrimary)).toBe('var(--mui-palette-onChrome-contrastText)');
        expect(themeRoles.light.control.onChrome.text).toBe(color.ink950);
        expect(resolvedStyleColor(chromeSecondary, 'background-color')).toBe('rgb(28, 30, 36)'); expect(resolvedStyleColor(chromeSecondary, 'color')).toBe('rgb(255, 255, 255)');
        for (const style of [primary, secondary, danger]) expect(style.minHeight).toBe('48px');
    });
    it('uses the same roles for circular actions: graphite primary circle, outlined secondary circle', async () => {
        await render(<><CircleAction label="Open" icon="arrow-right" variant="ink" /><CircleAction label="More" icon="more" /><CircleAffordance /><CircleAffordance icon="play" emphasis="primary" /></>);
        const [primary, secondary] = [...host.querySelectorAll('button')].map((node) => getComputedStyle(node));
        expect(resolvedStyleColor(primary, 'background-color')).toBe('rgb(28, 30, 36)');
        expect(resolvedStyleColor(secondary, 'background-color')).toBe('rgb(255, 255, 255)'); expect(themeRoles.light.control.secondary.border).toBe(color.line200);
        // Tile arrows: neutral outlined with a graphite icon by default; graphite filled only for Resume/Continue.
        const [open, resume] = [...host.querySelectorAll<HTMLElement>('[data-affordance]')];
        expect(open.dataset.affordance).toBe('secondary'); expect(styleColor(open, 'background-color')).toBe('rgb(255, 255, 255)');
        expect(styleColor(open, 'color')).toBe('rgb(28, 30, 36)'); expect(themeRoles.light.control.secondary.border).toBe(color.line200);
        expect(resume.dataset.affordance).toBe('primary'); expect(styleColor(resume, 'background-color')).toBe('rgb(28, 30, 36)');
    });
    it('keeps an error block recovery secondary so it never competes with the page primary', async () => {
        await render(<ErrorView title="Couldn't load" message="Try again." onRetry={() => undefined} />);
        const retry = host.querySelector('button')!;
        expect(retry.textContent).toBe('Try again'); expect(retry.className).toContain('MuiButton-outlined');
    });
    it('announces an asynchronously blocking error without moving focus from the initiating control', async () => {
        await render(<button>Load courses</button>);
        const trigger = host.querySelector('button')!;
        trigger.focus();
        await render(<><button>Load courses</button><ErrorView title="Couldn't load courses" message="Try again." onRetry={() => undefined} /></>);
        expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
        expect(host.querySelector('[role="alert"]')?.textContent).toContain("Couldn't load courses");
        expect(document.activeElement).toBe(host.querySelector('button'));
    });
    it('shows one-based ranges over zero-based pages and the singular noun', async () => {
        const change = vi.fn();
        await render(<PaginationBar page={1} totalPages={3} totalItems={45} pageSize={20} itemsOnPage={20} onChange={change} noun="courses" />);
        expect(host.textContent).toContain('Showing 21–40 of 45 courses');
        await click(host.querySelector('[aria-label="Go to page 3"]')); expect(change).toHaveBeenCalledWith(2);
        await render(<PaginationBar page={0} totalPages={1} totalItems={1} pageSize={20} itemsOnPage={1} onChange={change} noun="courses" nounOne="course" />);
        expect(host.textContent).toContain('Showing 1 of 1 course');
    });
    it('uses a pressed-state toggle group for segmented filters', async () => {
        const change = vi.fn();
        await render(<SegmentedControl label="Status" value="a" onChange={change} options={[{ value: 'a', label: 'All' }, { value: 'b', label: 'Left', count: 2 }]} />);
        const group = host.querySelector('[role="group"][aria-label="Status"]')!;
        const [all, left] = [...group.querySelectorAll('button')];
        expect(all.getAttribute('aria-pressed')).toBe('true'); expect(left.textContent).toBe('Left2');
        await click(left); expect(change).toHaveBeenCalledWith('b');
        await click(all); expect(change).toHaveBeenCalledTimes(1);
    });
    it.each([['Enter', false], [' ', false], [' ', true]] as const)('revalidates retained focus after a count update on %j (Ctrl=%j) without selecting or refocusing', async (activationKey, ctrlKey) => {
        const change = vi.fn();
        const control = (count: number) => <SegmentedControl label="Status" value="a" onChange={change}
            options={[{ value: 'a', label: 'All' }, { value: 'b', label: 'Left', count }]} />;
        await render(control(2));
        const group = host.querySelector<HTMLElement>('[aria-label="Status"]')!;
        const button = group.querySelectorAll('button')[1];
        await act(async () => button.focus()); group.scrollLeft = 0;
        const refocused = vi.fn(); button.addEventListener('focus', refocused);
        // jsdom has no layout; model the rendered regression's fractional retained-focus geometry.
        group.getBoundingClientRect = () => DOMRect.fromRect({ x: 16, width: 358, height: 44 });
        button.getBoundingClientRect = () => DOMRect.fromRect({ x: 283.890625, width: 140.734375, height: 44 });
        await render(control(999));
        expect(group.querySelectorAll('button')[1]).toBe(button);
        expect(button.textContent).toBe('Left999');
        expect(group.scrollLeft).toBe(0); // No scroll-on-render policy.
        const event = new KeyboardEvent('keydown', { key: activationKey, ctrlKey, bubbles: true, cancelable: true });
        await act(async () => { button.dispatchEvent(event); });
        expect(group.scrollLeft).toBe(55);
        expect(document.activeElement).toBe(button); expect(refocused).not.toHaveBeenCalled();
        expect(change).not.toHaveBeenCalled(); // Native click owns activation, not our key handler.
        expect(event.defaultPrevented).toBe(false);
        group.scrollLeft = 0;
        await key(button, 'Escape');
        await act(async () => { button.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', ctrlKey: true, bubbles: true })); });
        expect(group.scrollLeft).toBe(0); // Unrelated keys and modified navigation do not override deliberate scrolling.
    });
    it('draws canonical order as ordered lists and keeps node state decorative', async () => {
        await render(<PathSpine listLabel={(section) => `Lessons in ${section.title}`} sections={[{ id: 'c', title: 'Chapter', items: [{ id: '1', node: 'done', content: <p>First</p> }, { id: '2', node: 'current', content: <p>Second</p> }] }]} />);
        const list = host.querySelector('ol[aria-label="Lessons in Chapter"]')!;
        expect([...list.children].map((li) => li.textContent)).toEqual(['First', 'Second']);
        expect([...list.children].every((li) => li.firstElementChild?.getAttribute('aria-hidden') === 'true' || li.children[1]?.getAttribute('aria-hidden') === 'true')).toBe(true);
    });
    it('keeps populated guidance free of filler and runs entry actions', async () => {
        const open = vi.fn();
        await render(<GuidanceStack title="Up next" entries={[{ id: 'r', tone: 'lilac', icon: 'route', type: 'Recommended', body: <p>Review loops</p>, action: { label: 'Open lesson', onClick: open } }]} />);
        expect(host.querySelector('h2')?.textContent).toBe('Up next'); expect(host.textContent).not.toContain('Nothing else needs your attention.');
        await click([...host.querySelectorAll('a')].find((a) => a.textContent === 'Open lesson')!); expect(open).toHaveBeenCalledTimes(1);
    });
    it.each([{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true},{button:1}])('guidance destination preserves native modified activation %j',async modifiers=>{
        const open=vi.fn();await render(<GuidanceStack entries={[{id:'r',tone:'lilac',icon:'route',type:'Recommended',body:<p>Review</p>,action:{label:'Open lesson',href:'/courses/c/lessons/l',onClick:open}}]}/>);
        const link=host.querySelector('a')!,event=new MouseEvent('click',{bubbles:true,cancelable:true,...modifiers});
        await act(async()=>{link.dispatchEvent(event);});expect(event.defaultPrevented).toBe(false);expect(open).not.toHaveBeenCalled();expect(link.getAttribute('href')).toBe('/courses/c/lessons/l');
    });
    it('guidance destination cancels one ordinary activation and respects an already cancelled event',async()=>{
        const open=vi.fn();let cancelled=false;
        await render(<div onClickCapture={event=>{if(cancelled)event.preventDefault();}}><GuidanceStack entries={[{id:'r',tone:'lilac',icon:'route',type:'Recommended',body:<p>Review</p>,action:{label:'Open lesson',href:'/courses/c/lessons/l',onClick:open}}]}/></div>);
        const link=host.querySelector('a')!,plain=new MouseEvent('click',{bubbles:true,cancelable:true});
        await act(async()=>{link.dispatchEvent(plain);});expect(plain.defaultPrevented).toBe(true);expect(open).toHaveBeenCalledOnce();
        cancelled=true;await act(async()=>{link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));});expect(open).toHaveBeenCalledOnce();
        await act(async()=>{link.dispatchEvent(new MouseEvent('auxclick',{button:1,bubbles:true,cancelable:true}));});expect(open).toHaveBeenCalledOnce();
    });
    it('guidance keeps href-only native activation and callback-only preview activation',async()=>{
        const open=vi.fn();await render(<GuidanceStack entries={[
            {id:'native',tone:'lilac',icon:'route',type:'Recommended',body:<p>Review</p>,action:{label:'Native',href:'/courses/c/lessons/l'}},
            {id:'preview',tone:'lilac',icon:'route',type:'Sample',body:<p>Sample</p>,action:{label:'Sample',onClick:open}},
        ]}/>);
        const [native,preview]=host.querySelectorAll('a'),event=new MouseEvent('click',{bubbles:true,cancelable:true});
        await act(async()=>{native.dispatchEvent(event);});expect(event.defaultPrevented).toBe(false);
        const modified=new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true});
        await act(async()=>{preview.dispatchEvent(modified);});expect(modified.defaultPrevented).toBe(true);expect(open).toHaveBeenCalledOnce();
    });
    it('gives the search pill an accessible name and a clear action, and progress a text value', async () => {
        const clear = vi.fn();
        await render(<><SearchPill label="Search courses" value="loops" onChange={vi.fn()} onClear={clear} maxLength={100} /><ProgressLine completed={4} total={12} percent={33} /></>);
        expect(host.querySelector<HTMLInputElement>('input[aria-label="Search courses"]')?.maxLength).toBe(100);
        await click(host.querySelector('[aria-label="Clear search courses"]')); expect(clear).toHaveBeenCalledTimes(1);
        expect(host.querySelector('[role="progressbar"]')?.getAttribute('aria-valuetext')).toBe('4 of 12 lessons · 33%');
    });
    it('renders the page aside as a labelled complementary region', async () => {
        await render(<Page aside={<p>Aside content</p>} asideLabel="Up next"><h1>Title</h1></Page>);
        expect(host.querySelector('aside[aria-label="Up next"]')?.textContent).toBe('Aside content');
    });
});

/**
 * Theme tooltip lifecycle (DESIGN.md D13-5 and › Tooltip; AUD-02/F-01, F-03, N-01–N-03). Real pointer, focus and keyboard
 * events on the real ThemeControl, with fake timers for MUI's 400 ms hover delay instead of waits.
 *
 * jsdom's `:focus-visible` is not the browser's: it recognises a Tab only when the key is dispatched from an element other
 * than the one losing focus (see `tabTo`), and the focus that closing the menu returns to the button is *not*
 * `:focus-visible` in jsdom, while Chrome and WebKit report it as keyboard focus. A test that relies on jsdom here never
 * exercises the restored-focus suppression (N-02), so the tests that need the browser's state simulate it explicitly
 * (`restoredFocusIsKeyboardFocus`) and assert that the simulation took effect.
 *
 * MUI keeps its tooltip hysteresis ("a tooltip closed less than 800 ms ago, so open the next one after 200 ms") in module
 * state that outlives a test, and a suppressed open sets it without arming its reset. Every test therefore starts from a
 * settled state (`start`), so the 400 ms assertions do not depend on which test ran before (N-03).
 */
describe('Theme tooltip lifecycle (D13-5, AUD-02/F-01, F-03)', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });
    const advance = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
    const trigger = () => host.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"][aria-label^="Theme:"]')!;
    /** A visible "Theme" tooltip: mounted and not fading out (MUI's Grow sets opacity 0 on exit). */
    const tooltipShown = () => [...document.querySelectorAll<HTMLElement>('.MuiTooltip-popper')]
        .some((popper) => popper.textContent === 'Theme' && (popper.firstElementChild as HTMLElement | null)?.style.opacity !== '0');
    const menus = () => document.querySelectorAll('[role="menu"][aria-label="Theme"]').length;
    // The pointer enters the button from outside (React derives onMouseEnter from this), moves over its glyph, or leaves.
    const pointerEnters = (node: Element) => act(async () => { node.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body })); });
    const pointerMovesInside = (node: Element) => act(async () => { node.querySelector('svg')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: node })); });
    const pointerLeaves = (node: Element) => act(async () => { node.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })); });
    const press = (node: Element) => act(async () => { node.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); node.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); (node as HTMLElement).click(); });
    /**
     * A genuine Tab (or Shift+Tab) to `node`: a Tab key press, then the focus move. The key is dispatched from the document
     * because jsdom's `:focus-visible` heuristic, which evaluates lazily, recognises a Tab only from a target other than
     * the element losing focus; the browser itself reports this focus as keyboard focus (the Playwright harness checks it).
     */
    const tabTo = (node: HTMLElement, shiftKey = false) => act(async () => {
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }));
        node.focus();
    });
    const page = <><button type="button">Before</button><ThemeControl /><button type="button">After</button></>;
    const other = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent === label)!;
    /**
     * Renders the page and settles MUI's module-level tooltip hysteresis under this test's fake clock: a hover that opens
     * the tooltip (after 200 or 400 ms, whichever state an earlier test left), a leave that closes it and arms the 800 ms
     * reset, then enough time for that reset to run. Afterwards the next hover waits the full 400 ms again (N-03).
     */
    const start = async () => {
        await render(page);
        await pointerEnters(trigger()); await advance(500);
        expect(tooltipShown(), 'hysteresis settling: the hover opened the tooltip').toBe(true);
        await pointerLeaves(trigger()); await advance(1000);
        expect(tooltipShown(), 'hysteresis settling: the leave closed the tooltip').toBe(false);
    };
    /**
     * Simulates the browser's `:focus-visible` for the focus that closing the menu returns to the button (Chrome and
     * WebKit report it after a keyboard close; jsdom does not). From the call on, the Theme button counts as keyboard
     * focused whenever it has focus. Returns the restore function.
     */
    const restoredFocusIsKeyboardFocus = () => {
        const matches = Element.prototype.matches;
        const spy = vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
            if (selector === ':focus-visible' && this === trigger() && document.activeElement === this) return true;
            return matches.call(this, selector);
        });
        return () => spy.mockRestore();
    };

    it('keeps the 400 ms delay for a pointer hover and shows at once on keyboard focus (F-03)', async () => {
        await start();
        await pointerEnters(trigger()); await advance(399);
        expect(tooltipShown()).toBe(false);
        await advance(1); expect(tooltipShown()).toBe(true);
        await pointerLeaves(trigger()); await advance(1000); expect(tooltipShown()).toBe(false);
        // Keyboard focus: no timer is advanced.
        await tabTo(other('Before')); await tabTo(trigger());
        expect(trigger().matches(':focus-visible')).toBe(true);
        expect(tooltipShown()).toBe(true);
        await tabTo(other('After')); await advance(1000); expect(tooltipShown()).toBe(false);
    });
    it('hides the tooltip as soon as the menu opens, and a hover timer still pending then cannot reopen it', async () => {
        await start();
        // The hover timer starts, and the menu opens before it fires: it fires over the open menu.
        await pointerEnters(trigger()); await advance(150);
        await press(trigger()); expect(menus()).toBe(1);
        await advance(1000); expect(tooltipShown()).toBe(false);
        await pointerMovesInside(trigger()); await advance(1000); expect(tooltipShown()).toBe(false);
        // Closing the menu (outside click) with the pointer still resting on the button: the timer that fired over the
        // menu left nothing behind (N-02: the menu-open guard and the reset on close together keep this tooltip closed).
        await press(other('After')); await advance(1); expect(menus()).toBe(0);
        expect(tooltipShown(), 'a hover timer that fired over the open menu showed the tooltip after the close').toBe(false);
        await advance(1000); expect(tooltipShown()).toBe(false);
        // A keyboard user opens it from a visible tooltip: hidden at once, with the menu caption uncovered.
        await pointerLeaves(trigger()); await advance(1000);
        await tabTo(other('Before')); await tabTo(trigger()); expect(tooltipShown()).toBe(true);
        await key(trigger(), 'Enter'); await act(async () => trigger().click()); // Enter activates the button
        expect(menus()).toBe(1); expect(tooltipShown()).toBe(false);
    });
    it('AUD-02/F-01: after Escape with the pointer resting on the button, neither the stale hover nor the restored focus shows it, but a genuine keyboard refocus does', async () => {
        await start();
        await pointerEnters(trigger()); await advance(400); expect(tooltipShown()).toBe(true);
        await press(trigger()); expect(menus()).toBe(1);
        await key(document.activeElement!, 'Escape');
        expect(menus()).toBe(0); expect(document.activeElement).toBe(trigger());
        await advance(1000); expect(tooltipShown()).toBe(false);
        // The pointer still rests on the button and moves over its glyph: no stale reopening.
        await pointerMovesInside(trigger()); await advance(1000); expect(tooltipShown()).toBe(false);
        // Tab away and Shift+Tab back without moving the pointer: genuine keyboard focus shows it at once.
        await tabTo(other('After')); await tabTo(trigger(), true);
        expect(tooltipShown()).toBe(true);
        // Leaving and entering again with the pointer also works.
        await tabTo(other('After')); await pointerLeaves(trigger()); await advance(1000); expect(tooltipShown()).toBe(false);
        await pointerEnters(trigger()); await advance(400); expect(tooltipShown()).toBe(true);
    });
    it('N-02: the focus that closing the menu returns to the button never shows the tooltip, even as browser keyboard focus', async () => {
        await start();
        const restore = restoredFocusIsKeyboardFocus();
        try {
            for (const close of ['Escape', 'Tab', 'Shift+Tab']) {
                await press(trigger()); await advance(1); expect(menus()).toBe(1);
                await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: close === 'Escape' ? 'Escape' : 'Tab', shiftKey: close === 'Shift+Tab', bubbles: true, cancelable: true })); });
                expect(menus(), close).toBe(0); expect(document.activeElement, `${close}: focus restored`).toBe(trigger());
                // The simulation is in effect: the restored focus is keyboard focus, as in Chrome and WebKit.
                expect(trigger().matches(':focus-visible'), `${close}: simulated focus-visible`).toBe(true);
                expect(tooltipShown(), `${close}: restored focus showed the tooltip at once`).toBe(false);
                await advance(1000); expect(tooltipShown(), `${close}: restored focus showed the tooltip later`).toBe(false);
                // Moving on releases the suppression: genuine keyboard focus that returns shows it at once.
                await tabTo(other('After')); await advance(1000); expect(tooltipShown()).toBe(false);
                await tabTo(trigger(), true); expect(tooltipShown(), `${close}: genuine keyboard refocus`).toBe(true);
                await tabTo(other('After')); await advance(1000);
            }
        } finally { restore(); }
    });
    it('N-01: Escape dismisses the keyboard-focus tooltip for good; MUI\'s pending focus timer cannot reopen it', async () => {
        await start();
        await tabTo(other('Before')); await tabTo(trigger());
        expect(tooltipShown(), 'keyboard focus shows it at once').toBe(true);
        await advance(100);
        await key(trigger(), 'Escape'); await advance(1);
        expect(tooltipShown(), 'Escape hid it').toBe(false);
        expect(document.activeElement).toBe(trigger());
        // Beyond MUI's 400 ms focus delay (and its 200 ms hysteresis delay): still dismissed, focus unchanged.
        await advance(400); expect(tooltipShown(), 'reopened at 400 ms after focus').toBe(false);
        await advance(1000); expect(tooltipShown(), 'reopened later').toBe(false);
        expect(document.activeElement).toBe(trigger());
        // Leaving and returning by keyboard shows it at once again.
        await tabTo(other('After')); await advance(1000);
        await tabTo(trigger(), true); expect(tooltipShown()).toBe(true);
    });
    it('N-01: after Escape the dismissal holds while the pointer rests on the button; a genuine new hover or focus shows it again', async () => {
        await start();
        // Shown by hover, then by keyboard focus with the pointer still on the button.
        await pointerEnters(trigger()); await advance(400); expect(tooltipShown()).toBe(true);
        await tabTo(other('Before')); await advance(1000);
        await tabTo(trigger()); expect(tooltipShown()).toBe(true);
        await key(trigger(), 'Escape'); await advance(1); expect(tooltipShown()).toBe(false);
        // The pointer moves over the glyph inside the button: no reopening after the hover delay.
        await pointerMovesInside(trigger()); await advance(1000); expect(tooltipShown(), 'pointer movement inside reopened it').toBe(false);
        // A genuine new hover (leave, enter) shows it after the delay.
        await pointerLeaves(trigger()); await advance(1000);
        await pointerEnters(trigger()); await advance(400); expect(tooltipShown(), 'new hover').toBe(true);
        // Escape on a hover tooltip (no keyboard focus involved), then focus leaves and returns: shown at once.
        await key(trigger(), 'Escape'); await advance(1); expect(tooltipShown()).toBe(false);
        await pointerMovesInside(trigger()); await advance(1000); expect(tooltipShown()).toBe(false);
        await tabTo(other('After')); await tabTo(trigger(), true); expect(tooltipShown(), 'genuine keyboard refocus').toBe(true);
    });
    /** A genuine pointer entry opens the tooltip after exactly 400 ms, never earlier (MUI's 200 ms hysteresis delay would show at 399). */
    const hoverNeedsFullDelay = async (what: string) => {
        await pointerEnters(trigger()); await advance(399);
        expect(tooltipShown(), `${what}: opened before 400 ms`).toBe(false);
        await advance(1); expect(tooltipShown(), `${what}: not open at 400 ms`).toBe(true);
    };
    it('N-04: an Escape at 100 ms leaves MUI\'s pending focus timer behind, and the next pointer hover still takes the full 400 ms', async () => {
        await start();
        await tabTo(other('Before')); await tabTo(trigger());
        expect(tooltipShown(), 'keyboard focus shows it at once').toBe(true);
        await advance(100);
        await key(trigger(), 'Escape'); await advance(1);
        expect(tooltipShown(), 'Escape hid it').toBe(false);
        // Through MUI's original 400 ms focus timer, then well beyond its 800 ms hysteresis window and a 2 s idle control.
        await advance(400); expect(tooltipShown(), 'reopened by the pending timer').toBe(false);
        await advance(1000); expect(tooltipShown()).toBe(false);
        await advance(2000); expect(tooltipShown()).toBe(false);
        expect(document.activeElement).toBe(trigger());
        // Focus unchanged; the pointer enters the button from outside.
        await hoverNeedsFullDelay('hover after an early Escape');
    });
    it('N-04: an Escape at 500 ms (after the focus timer fired) also leaves the next hover at the full 400 ms', async () => {
        await start();
        await tabTo(other('Before')); await tabTo(trigger());
        await advance(500); expect(tooltipShown(), 'still shown at 500 ms').toBe(true);
        await key(trigger(), 'Escape'); await advance(1); expect(tooltipShown()).toBe(false);
        await advance(2000); expect(tooltipShown()).toBe(false);
        await hoverNeedsFullDelay('hover after a late Escape');
    });
    it('N-04: every pointer hover takes 400 ms: repeated, right after leaving, and after a stale hover, a choice and rapid cycles', async () => {
        await start();
        // Repeated hovering, including a re-entry 300 ms after leaving (inside MUI's 800 ms hysteresis window).
        await hoverNeedsFullDelay('first hover');
        await pointerLeaves(trigger()); await advance(300);
        await hoverNeedsFullDelay('re-entry 300 ms after leaving');
        await pointerLeaves(trigger()); await advance(2000);
        // A stale hover after the menu closed by Escape, then a genuine leave and re-entry.
        await press(trigger()); await advance(1); expect(menus()).toBe(1);
        await key(document.activeElement!, 'Escape'); await advance(1000);
        expect(menus()).toBe(0); expect(tooltipShown()).toBe(false);
        await pointerLeaves(trigger()); await advance(100);
        await hoverNeedsFullDelay('re-entry after a menu Escape');
        await pointerLeaves(trigger()); await advance(2000);
        // A choice in the menu, focus restored by Escape, and a rapid series of opens and closes.
        await press(trigger()); await advance(1);
        await act(async () => [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((item) => item.textContent?.startsWith('Dark'))!.click());
        await key(document.activeElement!, 'Escape'); await advance(1);
        expect(document.activeElement).toBe(trigger());
        for (let round = 0; round < 6; round++) await press(trigger());
        await key(document.activeElement!, 'Escape'); await advance(100);
        await pointerLeaves(trigger()); await advance(100);
        await hoverNeedsFullDelay('re-entry after a choice and rapid cycles');
    });
    // One test per choice keeps each well inside the per-test timeout on a loaded CI runner.
    for (const label of ['System', 'Light', 'Dark']) it(`never leaves the tooltip behind after choosing ${label} and dismissing by outside click, Tab, Shift+Tab or a second press`, async () => {
        await start();
        const dismissals: Array<[string, () => Promise<void>]> = [
            ['outside click', async () => press(other('Before'))],
            ['Tab', async () => key(document.activeElement!, 'Tab')],
            ['Shift+Tab', async () => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })); })],
            ['second press', async () => press(trigger())],
        ];
        {
            for (const [how, dismiss] of dismissals) {
                await pointerEnters(trigger()); await advance(400);
                await press(trigger()); await advance(1); // MUI's ClickAwayListener arms itself on a 0 ms timer
                await act(async () => [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((item) => item.textContent?.startsWith(label))!.click());
                // The menu stays open after a choice, with focus on it; the label change re-renders the button.
                expect(menus(), `${label}: open after the choice`).toBe(1);
                expect(document.activeElement?.getAttribute('aria-checked')).toBe('true');
                await dismiss(); await advance(1000);
                expect(menus(), `${label}/${how}`).toBe(0);
                expect(tooltipShown(), `${label}/${how}: stranded tooltip`).toBe(false);
                // Tab and Shift+Tab return focus to the button first (the browser's default action then moves on from there).
                if (how === 'Tab' || how === 'Shift+Tab') expect(document.activeElement, `${label}/${how}: focus`).toBe(trigger());
                await pointerLeaves(trigger()); await tabTo(other('After')); await advance(1000);
            }
        }
        expect(trigger().getAttribute('aria-label')).toBe(label === 'System' ? 'Theme: System (currently Dark)' : `Theme: ${label}`);
    });
    it('stays consistent through rapid open and close cycles', async () => {
        await start();
        await pointerEnters(trigger());
        for (let round = 0; round < 11; round++) await press(trigger());
        await advance(1000);
        expect(menus()).toBe(1); expect(trigger().getAttribute('aria-expanded')).toBe('true'); expect(tooltipShown()).toBe(false);
        expect(document.querySelectorAll('.MuiTooltip-popper').length).toBeLessThanOrEqual(1);
        await key(document.activeElement!, 'Escape'); await advance(1000);
        expect(menus()).toBe(0); expect(tooltipShown()).toBe(false);
    });
});

/** CSS specificity as one comparable number (ids, then classes/attributes/pseudo-classes, then types). */
function specificity(selector: string) {
    const plain = selector.replace(/::[\w-]+/g, '');
    const ids = (plain.match(/#[\w-]+/g) ?? []).length;
    const classes = (plain.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g) ?? []).length;
    const types = (plain.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|:[\w-]+(\([^)]*\))?/g, ' ').match(/[a-z][\w-]*/gi) ?? []).length;
    return ids * 10000 + classes * 100 + types;
}
/**
 * jsdom never matches `:hover`. This resolves `property` for `element` as if the pointer were over it: the cascade over
 * the rendered top-level style rules (specificity, then source order) with `:hover` counted as matching. Media blocks
 * (`hover: none`, forced colours, print) are not applied, as in jsdom's own getComputedStyle. With `keyboardFocus`, MUI's
 * `.Mui-focusVisible` state class also counts as present (jsdom's `:focus-visible` heuristic does not carry over to
 * arrow-key moves inside a menu, which browsers do), so this is the keyboard-focused-and-hovered state.
 */
function hoveredValue(element: Element, property: string, keyboardFocus = false) {
    let best: [number, number, string] | null = null, order = 0;
    for (const sheet of [...document.styleSheets]) for (const rule of [...sheet.cssRules]) {
        order++;
        if (!(rule instanceof CSSStyleRule)) continue;
        const value = rule.style.getPropertyValue(property);
        if (!value) continue;
        for (const selector of rule.selectorText.split(',')) {
            let matches = false;
            const state = keyboardFocus ? selector.replace(/:hover/g, '').replace(/\.Mui-focusVisible/g, '') : selector.replace(/:hover/g, '');
            try { matches = element.matches(state); } catch { /* a selector jsdom cannot parse */ }
            if (matches && (!best || specificity(selector) > best[0] || (specificity(selector) === best[0] && order >= best[1]))) best = [specificity(selector), order, value];
        }
    }
    return best?.[2] ?? '';
}

describe('Menu item states (D13-4) as rendered by the shared MuiMenuItem override', () => {
    const HOVER = 'rgb(238, 238, 240)', SELECTED = 'rgb(227, 238, 255)'; // light bg.raised-hover (fill-150) and bg.selected (brand-100)
    it('the cascade helper agrees with getComputedStyle for elements at rest (no hover rule involved)', async () => {
        await render(<ThemeControl />);
        await click(host.querySelector('button[aria-haspopup="menu"]'));
        for (const item of document.querySelectorAll('[role="menuitemradio"]')) {
            expect(resolveRoleColor(getComputedStyle(item).minHeight)).toBe('44px');
            expect(hoveredValue(item, 'min-height')).toBe('44px');
        }
    });
    it('Theme uses neutral hover/focus while general menu selection keeps its fill and ring', async () => {
        await render(<><ThemeControl /><MenuList><MenuItem selected data-general-menu>General selection</MenuItem></MenuList></>);
        await click(host.querySelector('button[aria-haspopup="menu"]'));
        const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
        const [system, light] = items(); // System is selected (the test provider's preference)
        expect(system.getAttribute('aria-checked')).toBe('true');
        // Theme selection is expressed by weight and check, without a blue wash.
        expect(styleColor(system, 'background-color')).toBe('rgba(0, 0, 0, 0)');
        expect(getComputedStyle(system).fontWeight).toBe('600');
        expect(styleColor(light, 'background-color')).not.toBe(SELECTED);
        // Theme hover uses one neutral surface; general selected menus retain D13-4.
        expect(resolveRoleColor(hoveredValue(light, 'background-color'))).toBe(HOVER);
        expect(resolveRoleColor(hoveredValue(system, 'background-color'))).toBe(HOVER);
        expect(hoveredValue(system, 'box-shadow')).toBe('none');
        const general = host.querySelector('[data-general-menu]')!;
        expect(styleColor(general, 'background-color')).toBe(SELECTED);
        expect(resolveRoleColor(hoveredValue(general, 'background-color'))).toBe(SELECTED);
        expect(hoveredValue(general, 'box-shadow')).toMatch(/^inset 0 0 0 1px var\(--mui-palette-roles-line-strong\)$/);
        expect(hoveredValue(light, 'box-shadow')).not.toMatch(/inset/);
        // Keyboard focus opens on the selected item, with the neutral surface and 2 px ring.
        expect(document.activeElement).toBe(system);
        expect(resolveRoleColor(hoveredValue(system, 'background-color', true))).toBe(HOVER);
        expect(hoveredValue(system, 'outline', true)).toMatch(/^2px solid/);
        // An unselected item in the keyboard-focus state: bg.raised-hover (not bg.selected) and the same ring.
        expect(resolveRoleColor(hoveredValue(light, 'background-color', true))).toBe(HOVER);
        expect(hoveredValue(light, 'outline', true)).toMatch(/^2px solid/);
        // The arrow keys still move focus among the items.
        await key(document.activeElement!, 'ArrowDown');
        expect(document.activeElement).toBe(light);
    });
});


describe('FE32 maximum approved role navigation uses the existing responsive shell', () => {
    const adminRoutes: RouteObject[] = ['/admin', '/admin/users', '/admin/courses', '/admin/reports', '/admin/audit', '/courses'].map((path) => ({ path }));
    it.each([900, 1200, 1440])('keeps all six names and exactly one current item and Theme control at %s px', async (width) => {
        vi.stubGlobal('matchMedia', (media: string) => ({ matches: media.includes('min-width:900px') || width >= 1200 && media.includes('min-width:1200px'), media,
            addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
        try {
            const items = roleNavigation('Administrator', adminRoutes).map((item) => ({ ...item, icon: <PresentationIcon name={item.icon} /> }));
            await render(<DashboardLayout navItems={items} selectedNavId="/admin/reports" onNavSelect={vi.fn()}
                headerActions={<AccountMenu displayName="Administrator fixture" role="Administrator" renderItems={() => null} />}><h1>Fixture</h1></DashboardLayout>);
            const nav = host.querySelector('header nav')!;
            expect([...nav.querySelectorAll('a')].map((node) => node.textContent)).toEqual(['Overview', 'Users', 'Courses', 'Reports', 'Audit log', 'Catalogue']);
            expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
            expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe('Reports');
            expect(host.querySelectorAll('[data-theme-control="button"]')).toHaveLength(1);
            expect(document.querySelector('[data-theme-control="drawer"]')).toBeNull();
            expect(nav.querySelectorAll('.cm-visually-hidden')).toHaveLength(width < 1200 ? 5 : 0);
        } finally { vi.unstubAllGlobals(); }
    });
    it('keeps the same focused link across breakpoint compaction and restoration', async () => {
        let wide = true;
        const listeners = new Set<() => void>();
        vi.stubGlobal('matchMedia', (media: string) => ({ get matches() { return media.includes('min-width:900px') || media.includes('min-width:1200px') && wide; }, media,
            addEventListener(_type: string, listener: () => void) { listeners.add(listener); }, removeEventListener(_type: string, listener: () => void) { listeners.delete(listener); }, addListener() {}, removeListener() {} }));
        try {
            const items = roleNavigation('Administrator', adminRoutes).map(item => ({ ...item, icon: <PresentationIcon name={item.icon} /> }));
            await render(<AppHeader navItems={items} selectedNavId="/admin" />);
            const link = host.querySelector<HTMLAnchorElement>('a[href="/courses"]')!;
            await act(async () => link.focus());
            for (const next of [false, true, false, true]) {
                await act(async () => { wide = next; [...listeners].forEach(listener => listener()); });
                expect(host.querySelector('a[href="/courses"]')).toBe(link);
                expect(document.activeElement).toBe(link);
                expect(link.dataset.navIconOnly).toBe(next ? undefined : 'true');
            }
        } finally { vi.unstubAllGlobals(); }
    });
    it('suppresses font-ready and observer callbacks after their measurement lifecycle ends', async () => {
        const original = Object.getOwnPropertyDescriptor(document, 'fonts');
        const callbacks: (() => void)[] = [];
        const listeners = new Set<() => void>();
        const observers: ResizeObserverCallback[] = [];
        const fonts = { ready: { then(callback: () => void) { callbacks.push(callback); } },
            addEventListener(_type: string, callback: () => void) { listeners.add(callback); }, removeEventListener(_type: string, callback: () => void) { listeners.delete(callback); } };
        Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
        vi.stubGlobal('ResizeObserver', class { constructor(callback: ResizeObserverCallback) { observers.push(callback); } observe() {} disconnect() {} });
        try {
            await render(<AppHeader navItems={[{ id: 'one', label: 'One' }]} />);
            const stale = callbacks[0], observer = observers.at(-1)!;
            await render(<AppHeader navItems={[{ id: 'two', label: 'Two' }]} />);
            const range = vi.spyOn(document, 'createRange');
            await act(async () => { stale(); observer([], {} as ResizeObserver); });
            expect(range).not.toHaveBeenCalled();
            await act(async () => callbacks.at(-1)!());
            expect(range).toHaveBeenCalled();
            await render(null); expect(listeners.size).toBe(0);
        } finally {
            if (original) Object.defineProperty(document, 'fonts', original); else Reflect.deleteProperty(document, 'fonts');
            vi.unstubAllGlobals(); vi.restoreAllMocks();
        }
    });
    it('keeps all six drawer destinations, the same active item and the one footer Theme control at 360 px', async () => {
        vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
        try {
            const items = roleNavigation('Administrator', adminRoutes).map((item) => ({ ...item, icon: <PresentationIcon name={item.icon} /> }));
            await render(<DashboardLayout navItems={items} selectedNavId="/admin/audit" onNavSelect={vi.fn()}><h1>Fixture</h1></DashboardLayout>);
            await click(host.querySelector('[aria-label="Toggle navigation"]'));
            const drawer = document.querySelector('.MuiDrawer-paper')!;
            expect([...drawer.querySelectorAll('a')].map((node) => node.textContent)).toEqual(['Overview', 'Users', 'Courses', 'Reports', 'Audit log', 'Catalogue']);
            expect(drawer.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
            expect(drawer.querySelector('[aria-current="page"]')?.textContent).toBe('Audit log');
            expect(drawer.querySelectorAll('[data-theme-control="drawer"]')).toHaveLength(1);
            expect(host.querySelector('[data-theme-control="button"]')).toBeNull();
            expect([...drawer.querySelectorAll('[role="radio"]')].map((n) => n.textContent)).toEqual(['System', 'Light', 'Dark']);
        } finally { vi.unstubAllGlobals(); vi.restoreAllMocks(); }
    });
});

describe('Sticky action bar focus clearance (DESIGN r14 Form and Reader bars)', () => {
    function StickyHarness({ show, tick }: { show: boolean; tick: number }) {
        const bar = useStickyBarFocusClearance();
        return <div>
            <header data-sticky-header />
            <h1 tabIndex={-1}>Editor</h1>
            <input aria-label="Field" data-tick={tick} readOnly />
            {show && <div ref={bar} role="region" aria-label="Save"><button>Save changes</button></div>}
        </div>;
    }
    const rect = (element: Element, top: number, bottom: number) => Object.defineProperty(element, 'getBoundingClientRect', { configurable: true,
        value: () => ({ top, bottom, height: bottom - top, left: 0, right: 100, width: 100, x: 0, y: top, toJSON: () => ({}) }) });
    function stubLayout() {
        const observers: { observed: Element[]; disconnected: boolean; notify: ResizeObserverCallback }[] = [];
        vi.stubGlobal('ResizeObserver', class { record: typeof observers[number]; constructor(notify: ResizeObserverCallback) { this.record = { observed: [], disconnected: false, notify }; observers.push(this.record); }
            observe(target: Element) { this.record.observed.push(target); } disconnect() { this.record.disconnected = true; } unobserve() { /* unused */ } });
        vi.stubGlobal('matchMedia', (media: string) => ({ matches: media.includes('min-width: 600px'), media, onchange: null,
            addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
        // Frames run when flushed, after the focus change, as in a browser.
        let sequence = 0; const queued = new Map<number, FrameRequestCallback>();
        vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { queued.set(++sequence, callback); return sequence; });
        vi.stubGlobal('cancelAnimationFrame', (id: number) => queued.delete(id));
        const flush = () => act(async () => { const frames = [...queued.values()]; queued.clear(); frames.forEach(callback => callback(0)); });
        vi.stubGlobal('innerHeight', 600); vi.stubGlobal('innerWidth', 1000); vi.stubGlobal('scrollY', 200);
        vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(2600);
        vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(600);
        const scrollBy = vi.fn(); vi.stubGlobal('scrollBy', scrollBy);
        return { observers, scrollBy, flush, queued };
    }
    it('registers one bar observer and one resize listener per bar mount, not per render, and releases both', async () => {
        const { observers } = stubLayout();
        const add = vi.spyOn(window, 'addEventListener'), remove = vi.spyOn(window, 'removeEventListener');
        const resizeAdds = () => add.mock.calls.filter(([type]) => type === 'resize').length, resizeRemoves = () => remove.mock.calls.filter(([type]) => type === 'resize').length;
        try {
            await render(<StickyHarness show tick={0} />);
            expect(observers).toHaveLength(1); expect(observers[0].observed).toEqual([host.querySelector('[aria-label="Save"]')]); expect(resizeAdds()).toBe(1);
            for (const tick of [1, 2, 3]) await render(<StickyHarness show tick={tick} />);
            expect(observers).toHaveLength(1); expect(resizeAdds()).toBe(1); expect(resizeRemoves()).toBe(0);
            // A read-only state removes the bar: its observer and listener go with it.
            await render(<StickyHarness show={false} tick={4} />);
            expect(observers[0].disconnected).toBe(true); expect(resizeRemoves()).toBe(1);
            await render(<StickyHarness show tick={5} />);
            expect(observers).toHaveLength(2); expect(resizeAdds()).toBe(2);
            await act(async () => root.unmount()); root = createRoot(host);
            expect(observers[1].disconnected).toBe(true); expect(resizeRemoves()).toBe(2);
        } finally { add.mockRestore(); remove.mockRestore(); vi.unstubAllGlobals(); vi.restoreAllMocks(); }
    });
    it('scrolls a focused control above the bar, keeps a tall control top in view and ignores route focus and bar controls', async () => {
        const { scrollBy, flush } = stubLayout();
        try {
            await render(<StickyHarness show tick={0} />);
            const field = host.querySelector('input')!, heading = host.querySelector('h1')!, bar = host.querySelector('[aria-label="Save"]')!, save = bar.querySelector('button')!;
            rect(bar, 520, 600); rect(host.querySelector('header')!, 0, 80);
            // A 56 px field under the bar moves 8 px above it (556 - (520 - 8) = 44).
            rect(field, 500, 556); await act(async () => field.focus()); await flush();
            expect(scrollBy).toHaveBeenLastCalledWith({ top: 44, behavior: 'instant' });
            // Taller than the room above the bar: the top stops 8 px under the 80 px top bar (200 - 88 = 112).
            await act(async () => field.blur()); rect(field, 200, 900); await act(async () => field.focus()); await flush();
            expect(scrollBy).toHaveBeenLastCalledWith({ top: 112, behavior: 'instant' });
            scrollBy.mockClear();
            await act(async () => field.blur()); rect(field, 400, 500); await act(async () => field.focus()); await flush();
            rect(heading, 480, 560); await act(async () => heading.focus()); await flush();
            await act(async () => save.focus()); await flush();
            expect(scrollBy).not.toHaveBeenCalled();
        } finally { vi.unstubAllGlobals(); vi.restoreAllMocks(); }
    });
    it.each([
        ['ordinary bottom overlap', 500, 556, 44],
        ['control wholly below viewport', 650, 706, 194],
        ['fractional clearance rounding', 456.4, 512.4, null],
        ['tall top above clearance (CR-03)', 50, 900, -38],
        ['tall top below clearance', 200, 900, 112],
        ['tall exact top boundary', 88, 900, null],
        ['fully clear control', 200, 256, null],
        ['exact bottom clearance', 456, 512, null],
        ['ordinary top overlap', 60, 116, -28],
    ] as const)('%s uses the minimum attainable clearance', async (_name, top, bottom, delta) => {
        const { scrollBy, flush } = stubLayout();
        try {
            await render(<StickyHarness show tick={0} />);
            rect(host.querySelector('header')!, 0, 80); rect(host.querySelector('[aria-label="Save"]')!, 520, 600);
            const field = host.querySelector('input')!; rect(field, top, bottom);
            await act(async () => field.focus()); await flush();
            if (delta === null) expect(scrollBy).not.toHaveBeenCalled();
            else expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ top: delta, behavior: 'instant' });
        } finally { vi.unstubAllGlobals(); vi.restoreAllMocks(); }
    });
    it('ignores an offscreen or horizontally separate bar and clamps at both document limits', async () => {
        const { scrollBy, flush } = stubLayout();
        try {
            await render(<StickyHarness show tick={0} />);
            const field = host.querySelector('input')!, bar = host.querySelector('[aria-label="Save"]')!;
            rect(host.querySelector('header')!, 0, 80); rect(field, 500, 556);
            rect(bar, 700, 780); await act(async () => field.focus()); await flush(); expect(scrollBy).not.toHaveBeenCalled();
            Object.defineProperty(bar, 'getBoundingClientRect', { configurable: true, value: () => ({ top: 520, bottom: 600, height: 80, left: 200, right: 300, width: 100 }) });
            await act(async () => window.dispatchEvent(new Event('resize'))); await flush(); expect(scrollBy).not.toHaveBeenCalled();
            rect(bar, 520, 600); vi.stubGlobal('scrollY', 1990);
            await act(async () => window.dispatchEvent(new Event('resize'))); await flush(); expect(scrollBy).toHaveBeenLastCalledWith({ top: 10, behavior: 'instant' });
            scrollBy.mockClear(); vi.stubGlobal('scrollY', 0); rect(field, 50, 900);
            await act(async () => window.dispatchEvent(new Event('resize'))); await flush(); expect(scrollBy).not.toHaveBeenCalled();
            vi.stubGlobal('scrollY', 10);
            await act(async () => window.dispatchEvent(new Event('resize'))); await flush(); expect(scrollBy).toHaveBeenLastCalledWith({ top: -10, behavior: 'instant' });
        } finally { vi.unstubAllGlobals(); vi.restoreAllMocks(); }
    });
    it('rechecks retained editing focus on input and caret movement without adding observers, and releases listeners', async () => {
        const { observers, scrollBy, flush, queued } = stubLayout();
        try {
            await render(<StickyHarness show tick={0} />);
            const field = host.querySelector('input')!, bar = host.querySelector('[aria-label="Save"]')!;
            rect(host.querySelector('header')!, 0, 80); rect(bar, 520, 600); rect(field, 200, 256);
            await act(async () => field.focus()); await flush(); expect(scrollBy).not.toHaveBeenCalled();
            for (const trigger of [
                () => field.dispatchEvent(new Event('input', { bubbles: true })),
                () => field.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown', bubbles: true })),
                () => document.dispatchEvent(new Event('selectionchange')),
            ]) {
                rect(field, 500, 556); scrollBy.mockClear();
                await act(async () => { trigger(); }); expect(queued.size).toBe(1); await flush();
                expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ top: 44, behavior: 'instant' });
            }
            scrollBy.mockClear(); rect(field, 500, 556);
            await act(async () => {
                field.dispatchEvent(new Event('input', { bubbles: true }));
                field.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown', bubbles: true }));
                document.dispatchEvent(new Event('selectionchange'));
            });
            expect(queued.size).toBe(1); await flush();
            expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ top: 44, behavior: 'instant' });
            expect(observers).toHaveLength(1);
            await render(null); document.dispatchEvent(new Event('selectionchange'));
            expect(queued.size).toBe(0); expect(observers[0].disconnected).toBe(true);
        } finally { vi.unstubAllGlobals(); vi.restoreAllMocks(); }
    });
    it('reveals already retained focus when a conditional bar mounts without ResizeObserver', async () => {
        const { scrollBy, flush } = stubLayout(); vi.stubGlobal('ResizeObserver', undefined);
        try {
            await render(<StickyHarness show={false} tick={0} />);
            const field = host.querySelector('input')!; rect(field, 500, 556); rect(host.querySelector('header')!, 0, 80);
            await act(async () => field.focus()); await render(<StickyHarness show tick={1} />);
            rect(host.querySelector('[aria-label="Save"]')!, 520, 600); await flush();
            expect(document.activeElement).toBe(field); expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ top: 44, behavior: 'instant' });
        } finally { vi.unstubAllGlobals(); vi.restoreAllMocks(); }
    });
    it('coalesces real deferred work, cancels it on disposal and survives StrictMode without stale callbacks', async () => {
        const { observers, scrollBy, flush, queued } = stubLayout();
        try {
            await render(<StrictMode><StickyHarness show tick={0} /></StrictMode>);
            const field = host.querySelector('input')!; rect(field, 500, 556);
            rect(host.querySelector('header')!, 0, 80); rect(host.querySelector('[aria-label="Save"]')!, 520, 600);
            await act(async () => { field.focus(); window.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('resize')); });
            expect(queued.size).toBe(1); expect(scrollBy).not.toHaveBeenCalled();
            await flush(); expect(scrollBy).toHaveBeenCalledOnce();
            await act(async () => window.dispatchEvent(new Event('resize'))); expect(queued.size).toBe(1);
            await render(null); expect(queued.size).toBe(0); expect(observers.every(o => o.disconnected)).toBe(true);
            // A queued observer delivery after disposal cannot resurrect work.
            observers.forEach(o => o.notify([], {} as ResizeObserver)); expect(queued.size).toBe(0); await flush();
            expect(queued.size).toBe(0); expect(scrollBy).toHaveBeenCalledOnce();
        } finally { vi.unstubAllGlobals(); vi.restoreAllMocks(); }
    });

});


describe('Mounted sticky header document clearance', () => {
    function HeaderHarness({ show, tick }: { show: boolean; tick: number }) {
        const header = useStickyHeaderScrollPadding();
        return show ? <header ref={header} data-tick={tick}>Header</header> : <main>Headerless shell</main>;
    }
    it.each([true, false])('measures wrapping, restores headerless shells and releases resources (observer=%s)', async available => {
        let height = 80;
        const callbacks: ResizeObserverCallback[] = [], disconnect = vi.fn();
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ height } as DOMRect));
        if (available) vi.stubGlobal('ResizeObserver', class { constructor(callback: ResizeObserverCallback) { callbacks.push(callback); } observe() {} disconnect = disconnect; });
        else vi.stubGlobal('ResizeObserver', undefined);
        const property = '--cm-sticky-header-clearance', style = document.documentElement.style;
        const add = vi.spyOn(window, 'addEventListener'), remove = vi.spyOn(window, 'removeEventListener');
        try {
            await render(<StrictMode><HeaderHarness show tick={0} /></StrictMode>);
            expect(style.getPropertyValue(property)).toBe('88px');
            const count = callbacks.length, resize = add.mock.calls.filter(([type]) => type === 'resize').length;
            await render(<StrictMode><HeaderHarness show tick={1} /></StrictMode>);
            expect(callbacks).toHaveLength(count); expect(add.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(resize);
            height = 207.5;
            await act(async () => { if (available) callbacks.at(-1)!([], {} as ResizeObserver); else window.dispatchEvent(new Event('resize')); });
            expect(style.getPropertyValue(property)).toBe('215.5px');
            await render(<StrictMode><HeaderHarness show={false} tick={2} /></StrictMode>);
            expect(style.getPropertyValue(property)).toBe('');
            height = 300; callbacks.forEach(callback => callback([], {} as ResizeObserver));
            expect(style.getPropertyValue(property)).toBe('');
            expect(remove.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(resize);
        } finally { await render(null); style.removeProperty(property); vi.unstubAllGlobals(); vi.restoreAllMocks(); }
    });
});


describe('Code block clipboard feedback', () => {
    const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const clipboard = (value: unknown) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
    afterEach(() => {
        if (clipboardDescriptor) Object.defineProperty(navigator, 'clipboard', clipboardDescriptor);
        else Reflect.deleteProperty(navigator, 'clipboard');
    });
    it.each(['denied', 'unavailable'])('shows recovery when copying is %s and allows another deliberate attempt', async (failure) => {
        const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'));
        clipboard(failure === 'unavailable' ? undefined : { writeText });
        await render(<CodeBlock code="const answer = 42;" />);
        await click(host.querySelector('button'));
        const status = host.querySelector('[role="status"]')!;
        expect(status.textContent).toContain("Couldn't copy the code. Select it and copy it manually, or try again.");
        expect(status.classList.contains('cm-visually-hidden')).toBe(false);
        clipboard({ writeText: vi.fn().mockResolvedValue(undefined) });
        await act(async () => host.querySelector('button')!.focus());
        await click(host.querySelector('button'));
        expect(status.textContent).toBe('Code copied to clipboard.');
        expect(host.querySelector('button')?.getAttribute('aria-label')).toBe('Code copied');
        expect(status.classList.contains('cm-visually-hidden')).toBe(true);
    });
    it('does not restore a copied indicator when a pending copy settles after focus leaves', async () => {
        let resolve!: () => void;
        const writeText = vi.fn(() => new Promise<void>(done => { resolve = done; })); clipboard({ writeText });
        await render(<><CodeBlock code="one" /><button>Next control</button></>);
        const copy = host.querySelector('button')!, next = host.querySelectorAll('button')[1];
        await act(async () => copy.focus()); await click(copy); await click(copy);
        expect(writeText).toHaveBeenCalledTimes(1); expect(copy.getAttribute('aria-busy')).toBe('true');
        await act(async () => { next.focus(); resolve(); });
        expect(copy.getAttribute('aria-label')).toBe('Copy code');
        expect(copy.hasAttribute('aria-busy')).toBe(false);
        expect(host.querySelector('[role="status"]')?.textContent).toBe('Code copied to clipboard.');
    });
    it('offers exact manual selection after refusal without another clipboard request', async () => {
        const code = 'Unicode Δ <script>plain text</script>\nsecond line';
        const writeText = vi.fn().mockRejectedValue(new Error('Denied')); clipboard({ writeText });
        await render(<><p>Unrelated page content</p><CodeBlock code={code} /></>);
        await click(host.querySelector('button'));
        await click([...host.querySelectorAll('button')].find(node => node.textContent === 'Select code')!);
        expect(document.activeElement).toBe(host.querySelector('pre'));
        expect(window.getSelection()?.toString()).toBe(code);
        expect(host.querySelector('[role="status"]')?.textContent).toBe('Code selected. Press Ctrl+C or Command+C to copy.');
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(host.querySelector('script')).toBeNull();
        const previous = host.querySelector('pre');
        await render(<><p>Unrelated page content</p><CodeBlock code="replacement" /></>);
        expect(host.querySelector('pre')).toBe(previous);
        expect(previous?.textContent).toBe('replacement');
        expect(host.querySelector('[role="status"]')?.textContent).toBe('');
        expect([...host.querySelectorAll('button')].some(node => node.textContent === 'Select code')).toBe(false);
    });
    it.each(['blur and refocus', 'Escape'] as const)('does not revive dismissed copy feedback after %s', async dismissal => {
        let resolve!: () => void;
        clipboard({ writeText: () => new Promise<void>(done => { resolve = done; }) });
        await render(<StrictMode><CodeBlock code="pending" /><button>Next</button></StrictMode>);
        const copy = host.querySelector('button')!, next = host.querySelectorAll('button')[1];
        await act(async () => copy.focus()); await click(copy);
        if (dismissal === 'Escape') await key(copy, 'Escape');
        else await act(async () => { next.focus(); copy.focus(); });
        await act(async () => resolve());
        expect(copy.getAttribute('aria-label')).toBe('Copy code');
        expect(host.querySelector('[role="status"]')?.textContent).toBe('Code copied to clipboard.');
        expect(copy.hasAttribute('aria-busy')).toBe(false);
    });
    it.each(['resolve', 'reject'] as const)('does not let an obsolete receipt %s over a newer pending copy', async outcome => {
        const receipts: { resolve: () => void; reject: () => void }[] = [];
        const writeText = vi.fn(() => new Promise<void>((resolve, reject) => { receipts.push({ resolve, reject: () => reject(new Error('Denied')) }); }));
        clipboard({ writeText });
        await render(<CodeBlock code="old" />); await click(host.querySelector('button'));
        await render(<CodeBlock code="new <script>plain text</script>" />); await click(host.querySelector('button'));
        await act(async () => receipts[0][outcome]());
        expect(host.querySelector('[role="status"]')?.textContent).toBe('');
        expect(host.querySelector('button')?.getAttribute('aria-busy')).toBe('true');
        expect(host.querySelector('script')).toBeNull();
        await act(async () => receipts[1].resolve());
        expect(host.querySelector('[role="status"]')?.textContent).toBe('Code copied to clipboard.');
        expect(writeText.mock.calls).toEqual([['old'], ['new <script>plain text</script>']]);
    });
    it('ignores a rejected receipt after unmount and remount', async () => {
        let reject!: () => void;
        clipboard({ writeText: () => new Promise<void>((_done, fail) => { reject = () => fail(new Error('Denied')); }) });
        await render(<CodeBlock code="old" />); await click(host.querySelector('button'));
        await render(null); await render(<CodeBlock code="new" />);
        await act(async () => reject());
        expect(host.querySelector('[role="status"]')?.textContent).toBe('');
        expect(host.querySelector('pre')?.textContent).toBe('new');
    });
    it('ignores clipboard completion for a code sample that was replaced', async () => {
        let resolve!: () => void;
        clipboard({ writeText: () => new Promise<void>(done => { resolve = done; }) });
        await render(<CodeBlock code="old sample" />); await click(host.querySelector('button'));
        await render(<CodeBlock code="new sample" />); await act(async () => resolve());
        expect(host.querySelector('[role="status"]')?.textContent).toBe('');
        expect(host.querySelector('button')?.getAttribute('aria-label')).toBe('Copy code');
        expect(host.querySelector('pre')?.textContent).toBe('new sample');
    });
});

it('uses main tint/soft layers uniformly even for adjacent equal semantic families', async () => {
    const entry = { tone: 'lilac' as const, icon: 'route' as const, type: 'Recommendation', body: <p>Exact reason</p> };
    await render(<GuidanceStack entries={[{ ...entry, id: 'one' }, { ...entry, id: 'two' }, { ...entry, id: 'three' }, { ...entry, id: 'four', tone: 'sky' }, { ...entry, id: 'five' }]} />);
    const cards = [...host.querySelectorAll<HTMLElement>('[data-guidance-tone]')];
    expect(cards.map(n => n.dataset.guidanceIntensity)).toEqual(['tint', 'tint', 'tint', 'tint', 'tint']);
    expect(cards.map(n => n.dataset.guidanceTone)).toEqual(['lilac', 'lilac', 'lilac', 'sky', 'lilac']);
    expect(host.querySelectorAll('[data-guidance-body]')).toHaveLength(5);
    for (const card of cards) expect(getComputedStyle(card).backgroundColor).not.toBe(getComputedStyle(card.querySelector('[data-guidance-body]')!).backgroundColor);
    expect(host.textContent).not.toContain('Nothing else needs your attention.');
});

it('keeps Recommended practice and Remedial on matching original Lilac layers', async () => {
    const entry = { tone: 'lilac' as const, icon: 'quiz' as const, body: <p>Authoritative reason</p> };
    await render(<GuidanceStack entries={[{ ...entry, id: 'review', type: 'Remedial' }, { ...entry, id: 'practice', type: 'Recommended practice' }]} />);
    const cards = [...host.querySelectorAll<HTMLElement>('[data-guidance-tone]')];
    expect(cards.map(n => n.dataset.guidanceTone)).toEqual(['lilac', 'lilac']);
    expect(cards.map(n => n.dataset.guidanceSurface)).toEqual(['lilac', 'lilac']);
    expect(cards.map(n => n.dataset.guidanceIntensity)).toEqual(['tint', 'tint']);
    expect(getComputedStyle(cards[0]).backgroundColor).toBe(getComputedStyle(cards[1]).backgroundColor);
    expect(getComputedStyle(cards[0].querySelector('svg')!).color).toBe(getComputedStyle(cards[1].querySelector('svg')!).color);
});


describe('paged guidance group lifecycle', () => {
    // jsdom forgets document focus when a focused node is removed; browsers retain it.
    beforeEach(() => { vi.spyOn(document, 'hasFocus').mockReturnValue(true); });
    afterEach(() => { vi.restoreAllMocks(); });
    const pageOf = (page: number, totalPages = 2) => ({ content: [] as never[], totalPages, page });
    const entry = () => ({ id: 'row', tone: 'sky' as const, icon: 'message' as const, type: 'Reply', body: 'Resource' });
    const button = (label: string) => [...host.querySelectorAll('button')].find(node => node.textContent === label || node.getAttribute('aria-label') === label)!;
    it.each(['reader', 'session callback'])('invalidates the previous %s at commit before sibling layout effects run', async change => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        let previous!: () => boolean;
        let observed: boolean | undefined;
        const oldRead = vi.fn((_page: number, options: { isCurrent: () => boolean }) => {
            previous ??= options.isCurrent;
            return new Promise<ReturnType<typeof pageOf>>(() => {});
        });
        const freshRead = vi.fn().mockResolvedValue(pageOf(0, 0));
        const firstSession = () => true, nextSession = () => true;
        function CommitProbe({ changed }: { changed: boolean }) {
            useLayoutEffect(() => { if (changed) observed = previous(); }, [changed]);
            return null;
        }
        const view = (changed: boolean) => <><PagedGuidanceGroup identity="A" title="Replies" read={changed && change === 'reader' ? freshRead : oldRead} isCurrent={changed && change === 'session callback' ? nextSession : firstSession} entry={entry} /><CommitProbe changed={changed} /></>;
        await render(view(false));
        expect(previous()).toBe(true);
        await render(view(true));
        expect(observed).toBe(false);
    });
    it.each(['explicit blur', 'window blur', 'unfocused document'] as const)('relinquishes pending pager recovery after %s', async intent => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        let finish!: (value: ReturnType<typeof pageOf>) => void;
        const read = vi.fn().mockResolvedValueOnce(pageOf(0, 2)).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue(pageOf(0, 1));
        await render(<PagedGuidanceGroup identity="A" title="Replies" read={read} entry={entry} />);
        const next = button('Next entry'); await act(async () => next.focus()); await click(next);
        expect(next.isConnected).toBe(true);
        expect(document.activeElement).toBe(next);
        await act(async () => {
            if (intent === 'explicit blur') next.blur();
            else if (intent === 'window blur') window.dispatchEvent(new Event('blur'));
            else vi.mocked(document.hasFocus).mockReturnValue(false);
        });
        const focus = vi.spyOn(host.querySelector('h3')!, 'focus');
        await act(async () => finish(pageOf(1, 1)));
        expect(host.querySelector('nav')).toBeNull();
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 0]);
        expect(focus).not.toHaveBeenCalled();
        expect(document.activeElement).not.toBe(host.querySelector('h3'));
    });
    it('keeps recovery ownership independent between guidance groups', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        let finish!: (value: ReturnType<typeof pageOf>) => void;
        const read = vi.fn().mockResolvedValueOnce(pageOf(0, 2)).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue(pageOf(0, 1));
        const otherRead = vi.fn().mockResolvedValue(pageOf(0, 2));
        await render(<><PagedGuidanceGroup identity="A" title="Replies" read={read} entry={entry} /><PagedGuidanceGroup identity="B" title="Results" read={otherRead} entry={entry} /></>);
        const replies = host.querySelector('section[aria-label="Replies"]')!, results = host.querySelector('section[aria-label="Results"]')!;
        const next = replies.querySelectorAll('button')[1], otherNext = results.querySelectorAll('button')[1];
        await act(async () => next.focus()); await click(next);
        await act(async () => otherNext.focus());
        await act(async () => finish(pageOf(1, 1)));
        expect(replies.querySelector('nav')).toBeNull();
        expect(document.activeElement).toBe(otherNext);
    });
    it.each(['pager', 'retry'] as const)('preserves recovery when the browser blurs a connected %s during committed removal', async control => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        const read = control === 'pager'
            ? vi.fn().mockResolvedValueOnce(pageOf(0, 2)).mockResolvedValueOnce(pageOf(1, 1)).mockResolvedValue(pageOf(0, 1))
            : vi.fn().mockRejectedValueOnce(new Error('unavailable')).mockResolvedValue(pageOf(0, 1));
        await render(<PagedGuidanceGroup identity="A" title="Replies" read={read} entry={entry} />);
        const selected = button(control === 'pager' ? 'Next entry' : 'Try again');
        await act(async () => selected.focus());
        const heading = host.querySelector('h3')!, focus = vi.spyOn(heading, 'focus');
        const connectedAtBlur: boolean[] = [], remove = Node.prototype.removeChild;
        vi.spyOn(Node.prototype, 'removeChild').mockImplementation(function<T extends Node>(this: Node, child: T): T {
            if (child.contains(selected) && document.activeElement === selected) {
                connectedAtBlur.push(selected.isConnected); selected.blur();
            }
            return remove.call(this, child) as T;
        });
        await click(selected);
        expect(connectedAtBlur).toEqual([true]);
        expect(selected.isConnected).toBe(false);
        expect(host.querySelector('h3')).toBe(heading);
        expect(document.activeElement).toBe(heading);
        expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    });
    it('releases the focus-departure listeners after Strict Mode and unmount', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        const addDocument = vi.spyOn(document, 'addEventListener'), removeDocument = vi.spyOn(document, 'removeEventListener');
        const addWindow = vi.spyOn(window, 'addEventListener'), removeWindow = vi.spyOn(window, 'removeEventListener');
        const read = vi.fn().mockResolvedValue(pageOf(0, 2));
        await render(<StrictMode><PagedGuidanceGroup identity="A" title="Replies" read={read} entry={entry} /></StrictMode>);
        const documents = addDocument.mock.calls.filter(([type, , capture]) => type === 'focusout' && capture === true);
        const windows = addWindow.mock.calls.filter(([type]) => type === 'blur');
        expect(documents.length).toBeGreaterThan(0); expect(windows.length).toBeGreaterThan(0);
        await render(null);
        for (const [type, listener, options] of documents) expect(removeDocument.mock.calls.some(([t, l, o]) => t === type && l === listener && o === options)).toBe(true);
        for (const [type, listener, options] of windows) expect(removeWindow.mock.calls.some(([t, l, o]) => t === type && l === listener && o === options)).toBe(true);
    });
    it('does not take focus after a pointer action on an unrelated non-focusable area', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        let finish!: (value: ReturnType<typeof pageOf>) => void;
        const read = vi.fn().mockResolvedValueOnce(pageOf(0, 2)).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue(pageOf(0, 1));
        await render(<><div data-outside>Unrelated content</div><PagedGuidanceGroup identity="A" title="Replies" read={read} entry={entry} /></>);
        const next = button('Next entry'); next.focus(); await click(next);
        await act(async () => host.querySelector('[data-outside]')!.dispatchEvent(new Event('pointerdown', { bubbles: true })));
        await act(async () => finish(pageOf(1, 1)));
        expect(document.activeElement).not.toBe(host.querySelector('h3'));
    });
    it('keeps the committed request current through an abandoned Suspense render', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        let finish!: (value: { content: string[]; totalPages: number }) => void;
        const read = vi.fn(() => new Promise<{ content: string[]; totalPages: number }>(resolve => { finish = resolve; }));
        const never = new Promise<void>(() => {});
        function Gate({ hold }: { hold: boolean }) { if (hold) throw never; return null; }
        const row = (body: string) => ({ ...entry(), body });
        const view = (identity: string, hold: boolean) => <Suspense fallback="Suspended"><PagedGuidanceGroup identity={identity} title="Replies" read={read} entry={row} /><Gate hold={hold} /></Suspense>;
        await render(view('A', false));
        await act(async () => startTransition(() => root.render(<TestProviders>{view('B', true)}</TestProviders>)));
        expect(read).toHaveBeenCalledTimes(1);
        await act(async () => finish({ content: ['Committed private row'], totalPages: 1 }));
        expect(host.textContent).toContain('Committed private row');
        await render(view('A', false));
    });
    it('aborts replaced readers and Strict Mode work without accepting their late data', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        const requests: { signal: AbortSignal; finish: (value: { content: string[]; totalPages: number }) => void }[] = [];
        const read = vi.fn((_page: number, options: { signal: AbortSignal }) => new Promise<{ content: string[]; totalPages: number }>(finish => requests.push({ signal: options.signal, finish })));
        const row = (body: string) => ({ ...entry(), body });
        await act(async () => root.render(<StrictMode><TestProviders><PagedGuidanceGroup identity="A" title="Replies" read={read} entry={row} /></TestProviders></StrictMode>));
        // Strict Mode can cancel the first effect before dispatch; only live work reaches the reader.
        expect(requests).toHaveLength(1); expect(requests[0].signal.aborted).toBe(false);
        const current = vi.fn().mockResolvedValue({ content: ['Current reader'], totalPages: 1 });
        await act(async () => root.render(<StrictMode><TestProviders><PagedGuidanceGroup identity="A" title="Replies" read={current} entry={row} /></TestProviders></StrictMode>));
        expect(requests.every(request => request.signal.aborted)).toBe(true);
        await act(async () => requests.forEach(r => r.finish({ content: ['Obsolete reader'], totalPages: 1 })));
        expect(host.textContent).toContain('Current reader'); expect(host.textContent).not.toContain('Obsolete reader');
    });
    it('can return to the previous page while a superseded next-page response is pending', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        let finish!: (value: ReturnType<typeof pageOf>) => void;
        const read = vi.fn().mockResolvedValueOnce(pageOf(0)).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue(pageOf(0));
        await render(<PagedGuidanceGroup identity="A" title="Replies" read={read} entry={entry} />);
        await click(button('Next entry')); await click(button('Previous entry'));
        await act(async () => finish(pageOf(1)));
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1]);
        expect(host.querySelector('[data-guidance-page]')?.getAttribute('data-guidance-page')).toBe('0');
    });
    it('can return to the previous page after a failed next-page request', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        const read = vi.fn(async (page: number) => { if (page) throw new Error('unavailable'); return pageOf(0); });
        await render(<PagedGuidanceGroup identity="A" title="Replies" read={read} entry={entry} />);
        await click(button('Next entry')); expect(host.textContent).toContain('Entries could not be loaded.');
        await click(button('Previous entry')); expect(host.querySelector('[data-guidance-page]')?.getAttribute('data-guidance-page')).toBe('0');
    });
    it('starts a new first page when an identity returns without remounting', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        const read = vi.fn().mockResolvedValue(pageOf(0));
        const view = (identity: string) => <PagedGuidanceGroup identity={identity} title="Replies" read={read} entry={entry} />;
        await render(view('A'));
        await click(button('Next entry'));
        await render(view('B'));
        await render(view('A'));
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 1, 0, 1, 0, 1]);
        expect(host.querySelector('[data-guidance-page]')?.getAttribute('data-guidance-page')).toBe('0');
    });
    it.each([0, 1])('keeps focus at the group when recovery removes the pager (%i pages)', async total => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        const read = vi.fn().mockResolvedValueOnce(pageOf(0, 2)).mockResolvedValueOnce(pageOf(1, total)).mockResolvedValue(pageOf(0, total));
        await render(<PagedGuidanceGroup identity="shrinking" title="Replies" read={read} entry={entry} />);
        const next = button('Next entry'); next.focus();
        await click(next);
        expect(host.querySelector('nav')).toBeNull();
        expect(document.activeElement).toBe(host.querySelector('h3'));
    });
    it.each(['Previous entry', 'Next entry'])('recovers focused %s only after its controls are removed', async control => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        let shrink = false;
        const read = vi.fn(async (page: number) => pageOf(page, shrink ? 1 : 3));
        await render(<PagedGuidanceGroup identity="A" title="Replies" read={read} entry={entry} />);
        await click(button('Next entry'));
        shrink = true;
        const selected = button(control); await act(async () => selected.focus());
        const focus = vi.spyOn(host.querySelector('h3')!, 'focus');
        await click(selected);
        expect(host.querySelector('nav')).toBeNull();
        expect(document.activeElement).toBe(host.querySelector('h3'));
        expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    });
    it('does not take focus back after the user leaves a shrinking pager', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        let finish!: (value: ReturnType<typeof pageOf>) => void;
        const read = vi.fn().mockResolvedValueOnce(pageOf(0, 2)).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue(pageOf(0, 1));
        await render(<><button>Outside</button><PagedGuidanceGroup identity="shrinking" title="Replies" read={read} entry={entry} /></>);
        const next = button('Next entry'); next.focus(); await click(next);
        const outside = button('Outside'); outside.focus();
        await act(async () => finish(pageOf(1, 1)));
        expect(document.activeElement).toBe(outside);
    });
    it('keeps keyboard focus in the group when retry removes its error control', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        const read = vi.fn().mockRejectedValueOnce(new Error('unavailable')).mockResolvedValue(pageOf(0, 0));
        await render(<PagedGuidanceGroup identity="A" title="Replies" read={read} entry={entry} />);
        const retry = button('Try again'); retry.focus(); await click(retry);
        expect(host.querySelector('[role="alert"]')).toBeNull();
        expect(document.activeElement).toBe(host.querySelector('h3'));
    });
    it('retains pager focus on failure, retries explicitly and discards late old-identity data', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        let fail = true;
        const read = vi.fn(async (page: number) => { if (page && fail) throw new Error('unavailable'); return pageOf(page); });
        await render(<PagedGuidanceGroup identity="first" title="Replies" read={read} entry={entry} />);
        const next = button('Next entry');
        next.focus(); await click(next);
        expect(host.querySelector('nav')?.contains(next)).toBe(true);
        expect(document.activeElement).toBe(next);
        expect(next.getAttribute('aria-disabled')).toBe('true');
        expect(button('Previous entry').getAttribute('aria-disabled')).toBe('false');
        expect(host.textContent).toContain('Entries could not be loaded.');
        expect(read).toHaveBeenCalledTimes(3);
        fail = false;
        await click(button('Try again'));
        expect(host.querySelector('[data-guidance-page]')?.getAttribute('data-guidance-page')).toBe('1');
        expect(read).toHaveBeenCalledTimes(4);
        let resolveOld!: (value: ReturnType<typeof pageOf>) => void;
        const oldRead = vi.fn(() => new Promise<ReturnType<typeof pageOf>>(resolve => { resolveOld = resolve; }));
        await render(<PagedGuidanceGroup identity="old" title="Replies" read={oldRead} entry={entry} />);
        const freshRead = vi.fn().mockResolvedValue(pageOf(0, 0));
        await render(<PagedGuidanceGroup identity="new" title="Replies" read={freshRead} entry={entry} />);
        await act(async () => resolveOld(pageOf(0)));
        expect(host.querySelector('nav')).toBeNull();
        expect(host.textContent).toContain('No items to show.');
    });
    it('turns a synchronous reader failure into the retryable error state', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        const read = vi.fn().mockImplementationOnce(() => { throw new Error('not configured'); }).mockResolvedValueOnce(pageOf(0, 1));
        await render(<PagedGuidanceGroup identity="sync" title="Ungraded submissions" read={read} entry={entry} />);
        expect(host.textContent).toContain("Couldn't load ungraded submissions.");
        await click(button('Try again'));
        expect(host.textContent).toContain('No items to show.');
        expect(host.querySelector('nav')).toBeNull();
    });
    it('discards a response once the session is no longer current and moves back when pages shrink', async () => {
        const { PagedGuidanceGroup } = await import('./PagedGuidanceGroup');
        let current = false;
        const stale = vi.fn().mockResolvedValue(pageOf(0));
        await render(<PagedGuidanceGroup identity="stale" title="Results" read={stale} entry={entry} isCurrent={() => current} />);
        expect(stale).not.toHaveBeenCalled(); expect(host.textContent).not.toContain('Resource');
        current = true;
        let shrink = false;
        const read = vi.fn(async (page: number) => pageOf(page, shrink ? 1 : 3));
        await render(<PagedGuidanceGroup identity="shrink" title="Results" read={read} entry={entry} />);
        shrink = true;
        await click(button('Next entry'));
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 1, 0]);
        expect(host.querySelector('nav')).toBeNull();
    });
});
