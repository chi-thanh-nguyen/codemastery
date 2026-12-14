// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../app/providers/AuthProvider';
import { appTheme } from '../../../app/theme/theme';
import { AppRouter, LearnerHomeRoute } from '../../../routes';
import { bindAuthSession } from '../../../shared/api/httpClient';
import { relativeVisitTime } from './LearnerHomePage';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const c = 'a0000000-0000-4000-8000-000000000001', d = 'b0000000-0000-4000-8000-000000000002';
const l = 'c0000000-0000-4000-8000-000000000003', m = 'd0000000-0000-4000-8000-000000000004';
const at = '2026-12-01T10:00:00.123456Z';
const member = { id: c, title: 'Actual course', description: 'Foundations', instructorId: c, instructorDisplayName: 'Actual instructor', status: 'active' };
const summary = { courseId: c, title: member.title, membershipStatus: 'active', completedLessons: 1, totalLessons: 2, progressPercentage: 50, isComplete: false, nextLessonId: l };
const recommendation = { type: 'remedial', targetLessonId: l, reason: '  Review <script>Basics</script> verbatim.  ', recommendedAt: at, targetCompleted: true };
const row = { courseId: c, courseTitle: member.title, recommendation, targetLessonTitle: 'Actual target' };
const course = { id: c, title: 'Actual syllabus title', description: '', instructorId: c, instructorDisplayName: null, prerequisiteDescription: null,
    syllabus: [{ id: c, title: 'Actual chapter', position: 4, lessons: [{ id: l, title: 'Actual resumed lesson', position: 8 }] }] };
const page = (content: unknown[], size = 20, totalElements = content.length, index = 0) => ({ content, page: index, size, totalElements, totalPages: Math.ceil(totalElements / size) });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(yes => { resolve = yes; }); return { promise, resolve }; };
let host: HTMLDivElement, root: Root, auth: AuthContextValue, generation: number, lifetime: AbortController, unbind: () => void;
let fetcher: ReturnType<typeof vi.fn>, handlers: Map<string, (url: URL) => Response | Promise<Response>>, wide: boolean;
let navigate: ReturnType<typeof useNavigate>;
function Probe() { navigate = useNavigate(); return <output>{useLocation().pathname}</output>; }
const body = () => host.textContent ?? '';
const section = (name: string) => [...host.querySelectorAll('section')].find(el => el.getAttribute('aria-label') === name || el.querySelector('h2')?.textContent === name)!;
const calls = (path: string) => fetcher.mock.calls.filter(([url]) => new URL(url).pathname === `/api${path}`);
function newSession(id = c) {
    generation++; lifetime = new AbortController();
    auth = { user: { id, displayName: 'Real learner', role: 'Learner' }, generation, isAuthenticated: true, restoring: false,
        isCurrent: g => g === generation && !lifetime.signal.aborted, sessionSignal: lifetime.signal,
        login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), consumeReturn: () => '/home', startPath: '/home' };
}
beforeEach(() => {
    generation = 0; wide = true; newSession();
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080');
    handlers = new Map([
        ['/api/me/courses', () => json(page([member]))], ['/api/me/course-progress', () => json(page([summary], 100))],
        ['/api/me/resume', () => json({ position: { courseId: c, lessonId: l, lastVisitedAt: at } })],
        ['/api/me/recommendations', () => json(page([row]))], [`/api/courses/${c}`, () => json(course)],
        ...['deadlines','results','replies'].map(kind => [`/api/me/up-next/${kind}`, () => json(page([], 3))] as [string, () => Response]),
        ['/api/me/notifications/unread-count', () => json({ unreadCount: 0 })],
    ]);
    fetcher = vi.fn((url: string) => handlers.get(new URL(url).pathname)?.(new URL(url)) ?? json({}, 500)); vi.stubGlobal('fetch', fetcher);
    unbind = bindAuthSession({ capture: () => ({ generation, accessToken: 'synthetic', expiresAt: performance.now() + 100000 }), isCurrent: g => auth.isCurrent(g), invalidate: vi.fn() });
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('1200') ? wide : false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }));
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); lifetime.abort(); }); host.remove(); unbind(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
async function mount(production = false) { await act(async () => root.render(<ThemeProvider theme={appTheme}><AuthContext.Provider value={auth}><MemoryRouter initialEntries={['/home']}><Probe />{production ? <AppRouter /> : <LearnerHomeRoute />}</MemoryRouter></AuthContext.Provider></ThemeProvider>)); }
async function click(text: string, within: ParentNode = host) { const b = [...within.querySelectorAll<HTMLElement>('button,a')].find(x => x.textContent === text || x.getAttribute('aria-label') === text)!; expect(b).toBeTruthy(); await act(async () => b.click()); }
it('withdraws a removed recommendation action during pending and failed recovery, then restores the fresh destination on retry', async () => {
    let shrink = false;
    const recovery = deferred<Response>();
    handlers.set('/api/me/recommendations', url => {
        const index = Number(url.searchParams.get('page'));
        if (shrink) return index ? json(page([], 20, 1, index)) : recovery.promise;
        return json(page(index ? [row] : Array.from({length:20}, (_,i) => ({...row, courseId:`e0000000-0000-4000-8000-${String(i).padStart(12,'0')}`, recommendation:null, targetLessonTitle:null})), 20, 21, index));
    });
    await mount();
    shrink = true; await click('Next entry', section('Up next'));
    expect(body()).toContain('Actual target');
    const open = () => section('Up next').querySelector('a[data-guidance-action]');
    expect(open()).toBeNull();
    await act(async () => recovery.resolve(json({}, 500)));
    expect(open()).toBeNull();
    handlers.set('/api/me/recommendations', () => json(page([row])));
    await click('Try again', section('Up next'));
    expect(open()?.getAttribute('href')).toBe(`/courses/${c}/lessons/${l}`);
});
it('composes real CT22/CT33 decoders in the production route, one read per element plus one scoped syllabus', async () => {
    await mount(true);
    expect(host.querySelector('h1')?.textContent).toBe('Welcome back, Real learner');
    expect(section('Your courses').querySelector('[role="progressbar"]')?.getAttribute('aria-valuetext')).toBe('1 of 2 lessons · 50%');
    expect(host.querySelector(`[aria-label="Next lesson in ${member.title}"]`)?.getAttribute('href')).toBe(`/courses/${c}/lessons/${l}`);
    expect(section('Continue learning').textContent).toContain(course.title); expect(section('Continue learning').textContent).toContain('Actual resumed lesson');
    expect(section('Continue learning').textContent).not.toContain('Lesson 1'); expect(section('Continue learning').querySelector('time')?.dateTime).toBe(at);
    expect(section('Up next').textContent).toContain(recommendation.reason); expect(section('Up next').querySelector('script')).toBeNull();
    expect(section('Up next').querySelector('time')?.dateTime).toBe(at); expect(section('Up next').textContent).toContain("You've completed this lesson.");
    expect(section('Up next').textContent).not.toContain('No current recommendations');
    for (const path of ['/me/courses','/me/resume','/me/recommendations','/me/course-progress',`/courses/${c}`]) expect(calls(path), path).toHaveLength(1);
    const request = new URL(calls('/me/course-progress')[0][0]); expect(request.searchParams.getAll('courseId')).toEqual([c]); expect(request.searchParams.get('size')).toBe('100');
    expect(calls(`/courses/${c}`)[0][1].headers.has('Authorization')).toBe(false);
    expect(body()).not.toMatch(/streak|time spent/i);
});
it.each(['/me/resume', '/me/recommendations', '/me/course-progress'])('isolates %s failure and retries only its own read', async path => {
    const original = handlers.get(`/api${path}`)!; handlers.set(`/api${path}`, () => json({}, 503)); await mount();
    expect(body()).toContain(member.title); expect(section('Your courses').querySelector('a[data-tile-link]')).toBeTruthy();
    const counts = new Map(['/me/courses','/me/resume','/me/recommendations','/me/course-progress'].map(p => [p, calls(p).length]));
    handlers.set(`/api${path}`, original); await click('Try again', section(path === '/me/resume' ? 'Continue learning' : path === '/me/recommendations' ? 'Up next' : 'Your courses'));
    for (const [p, n] of counts) expect(calls(p).length, p).toBe(n + (p === path ? 1 : 0));
    expect(body()).not.toContain("Couldn't load");
    expect(body()).not.toContain('Recommendations could not be loaded.');
});
it('course-list failure leaves authoritative resume and recommendation independently usable', async () => {
    handlers.set('/api/me/courses', () => json({}, 503)); await mount();
    expect(section('Continue learning').querySelector('a')?.getAttribute('href')).toBe(`/courses/${c}/lessons/${l}`);
    expect(section('Up next').querySelector('[data-guidance-action]')?.textContent).toBe('Open lesson'); expect(calls('/me/course-progress')).toHaveLength(0);
});
it('pending resume, recommendation and progress have independent loading states without hiding course links', async () => {
    const slow = deferred<Response>(); for (const path of ['/me/resume','/me/recommendations','/me/course-progress']) handlers.set(`/api${path}`, () => slow.promise);
    await mount(); expect(body()).toContain('Loading your resume position'); expect(body()).toContain('Loading recommendations'); expect(body()).toContain('Loading course progress'); expect(section('Your courses').querySelector('a[data-tile-link]')).toBeTruthy();
});
it.each(['failure','missing Lesson'])('keeps approved fallback and native resume target on syllabus %s; retry only enriches titles', async mode => {
    handlers.set(`/api/courses/${c}`, () => mode === 'failure' ? json({},503) : json({...course,syllabus:[]})); await mount();
    const tile = section('Continue learning'); expect(tile.textContent).toContain('Pick up where you left off'); expect(tile.textContent).not.toContain('Continue course'); expect(tile.textContent).not.toContain('Lesson 1'); expect(tile.textContent).not.toContain(course.title);
    expect(tile.textContent).toContain("Couldn't load lesson titles. Try the saved lesson link.");
    expect(tile.textContent).not.toContain('You can still resume.');
    const link = tile.querySelector('a')!; expect(link.getAttribute('href')).toBe(`/courses/${c}/lessons/${l}`);
    const modified = new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true}); await act(async()=>link.dispatchEvent(modified)); expect(modified.defaultPrevented).toBe(false);
    handlers.set(`/api/courses/${c}`,()=>json(course)); await click('Try again',tile); expect(section('Continue learning').textContent).toContain('Actual resumed lesson'); expect(calls('/me/resume')).toHaveLength(1); expect(calls(`/courses/${c}`)).toHaveLength(2);
});
it('shows fallback and title skeleton before the single syllabus read resolves', async () => {
    const slow = deferred<Response>(); handlers.set(`/api/courses/${c}`,()=>slow.promise); await mount();
    expect(section('Continue learning').textContent).toContain('Pick up where you left off'); expect(host.querySelector('[aria-label="Loading lesson and course titles"]')).toBeTruthy();
    await act(async()=>slow.resolve(json(course))); expect(section('Continue learning').textContent).toContain(course.title);
});
it('authoritative null resume omits the tile and makes no syllabus read; null recommendations show exactly the dashed slot', async () => {
    handlers.set('/api/me/resume',()=>json({position:null})); handlers.set('/api/me/recommendations',()=>json(page([{...row,recommendation:null,targetLessonTitle:null}]))); await mount();
    expect(section('Continue learning')).toBeUndefined(); expect(section('Up next').textContent).toContain('No current recommendations.'); expect(section('Up next').querySelector('ul')!.querySelectorAll('li')).toHaveLength(1); expect(calls(`/courses/${c}`)).toHaveLength(0);
});
it.each(['zero','complete'])('distinguishes %s lessons using authoritative flags rather than missing title',async mode=>{
    handlers.set('/api/me/course-progress',()=>json(page([{...summary,completedLessons:mode==='zero'?0:2,totalLessons:mode==='zero'?0:2,progressPercentage:mode==='zero'?0:100,isComplete:mode==='complete',nextLessonId:null}],100))); await mount();
    expect(section('Your courses').textContent).toContain(mode==='zero'?'No lessons published yet':'All lessons completed'); expect(section('Your courses').textContent).not.toContain(mode==='zero'?'All lessons completed':'No lessons published yet');
});
it('joins scoped progress by course ID despite independently returned order',async()=>{
    handlers.set('/api/me/courses',()=>json(page([member,{...member,id:d,title:'Second course'}])));
    handlers.set('/api/me/course-progress',()=>json(page([{...summary,courseId:d,title:'Second course',completedLessons:0,progressPercentage:0,nextLessonId:m},summary],100)));
    await mount(); const rows=[...section('Your courses').querySelectorAll('li')]; expect(rows[0].textContent).toContain('50%');expect(rows[1].textContent).toContain('0%'); expect(new URL(calls('/me/course-progress')[0][0]).searchParams.getAll('courseId')).toEqual([c,d]);
});
it('an independent membership/progress snapshot mismatch is explicit and never becomes a completion claim',async()=>{
    handlers.set('/api/me/course-progress',()=>json(page([],100))); await mount(); expect(body()).toContain('Your courses changed');expect(section('Your courses').textContent).not.toContain('All lessons completed');expect(section('Your courses').querySelector('a[data-tile-link]')).toBeTruthy();
    handlers.set('/api/me/course-progress',()=>json(page([summary],100)));await click('Refresh courses',section('Your courses'));expect(section('Your courses').textContent).toContain('50%');expect(calls('/me/courses')).toHaveLength(2);
});
it('shows only the first 20 active memberships with the original My courses handoff, without page traversal or per-course calls',async()=>{
    const members=Array.from({length:20},(_,i)=>({...member,id:`e0000000-0000-4000-8000-${String(i).padStart(12,'0')}`}));
    handlers.set('/api/me/courses',()=>json(page(members,20,101)));handlers.set('/api/me/course-progress',()=>json(page(members.map(v=>({...summary,courseId:v.id})),100)));
    await mount(); expect(section('Your courses').querySelectorAll('li')).toHaveLength(20);expect(host.querySelector('a[href="/my-courses?status=active"]')?.textContent).toBe('See all 101 active courses in My courses');expect(calls('/me/course-progress')).toHaveLength(1);expect(calls('/me/courses')).toHaveLength(1);expect(calls(`/courses/${c}`)).toHaveLength(1);
});
it('recommendation snapshots retain backend order without intersection, ranking or per-course enrichment',async()=>{
    handlers.set('/api/me/recommendations',()=>json(page([{...row,courseId:d,courseTitle:'Another current snapshot',recommendation:{...recommendation,targetLessonId:m}},row]))); await mount();
    const first=section('Up next').querySelector('[data-guidance-action]')!.getAttribute('href');
    await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Next entry"]')!.click());
    const second=section('Up next').querySelector('[data-guidance-action]')!.getAttribute('href');
    expect([first,second]).toEqual([`/courses/${d}/lessons/${m}`,`/courses/${c}/lessons/${l}`]);expect(calls(`/courses/${d}`)).toHaveLength(0);
});
it('all Up next entries move above Continue learning below 1200px without duplication',async()=>{
    wide=false;handlers.set('/api/me/recommendations',()=>json(page([row,{...row,courseId:d,recommendation:{...recommendation,targetLessonId:m}}])));await mount();
    expect(host.querySelector('aside')).toBeNull();expect(host.querySelectorAll('section[aria-label="Up next"]')).toHaveLength(1);expect(section('Up next').querySelectorAll('[data-guidance-action]')).toHaveLength(1);
    expect(section('Up next').textContent).toContain('1 of 2');
    await act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="Next entry"]')!.click());
    expect(section('Up next').querySelector('[data-guidance-action]')?.getAttribute('href')).toBe(`/courses/${d}/lessons/${m}`);
    expect(section('Up next').querySelectorAll('[data-guidance-action]')).toHaveLength(1);
    expect(section('Up next').compareDocumentPosition(section('Continue learning')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
it('recommendation paging prefetches one adjacent page and recovers a removed page after retry',async()=>{
    let shrink=false,fail=false;
    handlers.set('/api/me/recommendations',url=>{
        const index=Number(url.searchParams.get('page'));
        if(fail)return json({},503);
        return json(page(index===0?Array.from({length:shrink?1:20},(_,i)=>({...row,courseId:`e0000000-0000-4000-8000-${String(i).padStart(12,'0')}`,recommendation:null,targetLessonTitle:null})):shrink?[]:[row],20,shrink?1:21,index));
    });
    await mount();expect(calls('/me/recommendations')).toHaveLength(2);await click('Next entry',section('Up next'));expect(section('Up next').textContent).toContain('Actual target');
    await click('Previous entry',section('Up next'));fail=true;await click('Next entry',section('Up next'));expect(section('Up next').textContent).toContain('Recommendations could not be loaded.');
    shrink=true;fail=false;await click('Try again',section('Up next'));expect(section('Up next').textContent).toContain('No current recommendations');
    expect(calls('/me/recommendations').slice(-2).map(([url])=>new URL(url).searchParams.get('page'))).toEqual(['1','0']);expect(calls('/me/courses')).toHaveLength(1);
});
it('scopes an all-null recommendation page to that page when a later page has guidance',async()=>{
    handlers.set('/api/me/recommendations',url=>json(Number(url.searchParams.get('page'))===0
        ? page(Array.from({length:20},(_,i)=>({...row,courseId:`e0000000-0000-4000-8000-${String(i).padStart(12,'0')}`,recommendation:null,targetLessonTitle:null})),20,21)
        : page([row],20,21,1)));
    await mount(true);expect(section('Up next').textContent).toContain('No eligible items here. Keep browsing.');
    expect(section('Up next').textContent).not.toContain('No current recommendations');
    await click('Next entry',section('Up next'));expect(section('Up next').textContent).toContain('Actual target');
});
it('keeps navigation focus through loading and failure and recovers to its heading after population shrink',async()=>{
    const slow=deferred<Response>();let shrink=false;
    handlers.set('/api/me/recommendations',url=>Number(url.searchParams.get('page'))===0
        ? json(page(Array.from({length:shrink?1:20},(_,i)=>({...row,courseId:`e0000000-0000-4000-8000-${String(i).padStart(12,'0')}`,recommendation:null,targetLessonTitle:null})),20,shrink?1:21)) : shrink ? json(page([],20,1,1)) : slow.promise);
    await mount(true);
    const pager=section('Up next').querySelector('nav')!,next=pager.querySelector<HTMLButtonElement>('[aria-label="Next entry"]')!;
    next.focus();await act(async()=>next.click());
    expect(section('Up next').querySelector('nav')).toBe(pager);expect(document.activeElement).toBe(next);
    expect(pager.textContent).toContain('Loading entries');expect(pager.textContent).not.toContain('Page 1 of');
    await act(async()=>slow.resolve(json({},503)));
    expect(section('Up next').querySelector('nav')).toBe(pager);expect(document.activeElement).toBe(next);
    expect(pager.textContent).toContain('Entries could not be loaded');
    shrink=true;await click('Try again',section('Up next'));
    expect(section('Up next').querySelector('nav')).toBeNull();
    expect(section('Up next').textContent).toContain('No current recommendations.');
});
it('Previous cancels an in-flight recommendation page and its late result cannot replace the current page',async()=>{
    const slow=deferred<Response>();
    handlers.set('/api/me/recommendations',url=>Number(url.searchParams.get('page'))===0
        ? json(page(Array.from({length:20},(_,i)=>({...row,courseId:`e0000000-0000-4000-8000-${String(i).padStart(12,'0')}`,recommendation:null,targetLessonTitle:null})),20,21)) : slow.promise);
    await mount(true);await click('Next entry',section('Up next'));
    const signal=calls('/me/recommendations')[1][1].signal as AbortSignal;
    await click('Previous entry',section('Up next'));expect(signal.aborted).toBe(true);
    await act(async()=>slow.resolve(json(page([row],20,21,1))));
    expect(section('Up next').querySelector('[data-guidance-page]')?.getAttribute('data-guidance-page')).toBe('0');expect(section('Up next').textContent).not.toContain('Actual target');
    expect(calls('/me/recommendations')).toHaveLength(2);expect(calls('/me/courses')).toHaveLength(1);
});
it('recovers to an empty population without inventing a page and preserves focus within the group',async()=>{
    let empty=false;
    handlers.set('/api/me/recommendations',url=>json(empty?page([],20,0,Number(url.searchParams.get('page')))
        : page(Array.from({length:20},(_,i)=>({...row,courseId:`e0000000-0000-4000-8000-${String(i).padStart(12,'0')}`,recommendation:null,targetLessonTitle:null})),20,21)));
    await mount(true);const next=section('Up next').querySelector<HTMLButtonElement>('[aria-label="Next entry"]')!;
    next.focus();empty=true;await act(async()=>next.click());
    expect(section('Up next').querySelector('nav')).toBeNull();expect(section('Up next').textContent).not.toContain('page 1 of 1');
    expect(document.activeElement?.textContent).toBe('Recommendations');expect(section('Up next').textContent).toContain('No current recommendations');
});
it('same-generation token renewal preserves settled Home reads and pending public title ownership',async()=>{
    const slow=deferred<Response>();handlers.set(`/api/courses/${c}`,()=>slow.promise);await mount(true);
    const signal=calls(`/courses/${c}`)[0][1].signal as AbortSignal;
    const before=fetcher.mock.calls.length;auth={...auth};await mount(true);
    expect(fetcher.mock.calls).toHaveLength(before);expect(signal.aborted).toBe(false);
    await act(async()=>slow.resolve(json(course)));expect(section('Continue learning').textContent).toContain('Actual resumed lesson');
});
it('a role replacement removes Home and aborts pending reads before their responses complete',async()=>{
    const slow=deferred<Response>();handlers.set('/api/me/recommendations',()=>slow.promise);handlers.set(`/api/courses/${c}`,()=>slow.promise);await mount(true);
    const signals=['/me/recommendations',`/courses/${c}`].map(p=>calls(p)[0][1].signal as AbortSignal);
    await act(async()=>{lifetime.abort();newSession();auth={...auth,user:{...auth.user!,role:'Instructor'}};});await mount(true);
    await act(async()=>slow.resolve(json(page([row]))));
    expect(signals.every(s=>s.aborted)).toBe(true);expect(body()).not.toContain('Actual target');expect(body()).not.toContain('Welcome back');
});
it('pending syllabus is aborted on session termination and its late result cannot enrich another session or null response',async()=>{
    const slow=deferred<Response>();handlers.set(`/api/courses/${c}`,()=>slow.promise);await mount();const signal=calls(`/courses/${c}`)[0][1].signal as AbortSignal;
    await act(async()=>{lifetime.abort();newSession(d);});handlers.set('/api/me/resume',()=>json({position:null}));await mount();expect(signal.aborted).toBe(true);
    await act(async()=>slow.resolve(json({...course,title:'Obsolete private context'})));expect(body()).not.toContain('Obsolete');expect(section('Continue learning')).toBeUndefined();
});
it.each(['/me/courses','/me/resume','/me/recommendations','/me/course-progress'])('late %s response cannot publish after session replacement',async path=>{
    const slow=deferred<Response>();handlers.set(`/api${path}`,()=>slow.promise);await mount();
    const old=calls(path)[0][1].signal as AbortSignal;
    await act(async()=>{lifetime.abort();newSession(d);});handlers.set('/api/me/courses',()=>json(page([])));handlers.set('/api/me/resume',()=>json({position:null}));handlers.set('/api/me/recommendations',()=>json(page([])));await mount();
    const obsolete=path==='/me/courses'?page([{...member,title:'Obsolete'}]):path==='/me/resume'?{position:{courseId:c,lessonId:l,lastVisitedAt:at}}:path==='/me/recommendations'?page([{...row,courseTitle:'Obsolete'}]):page([{...summary,title:'Obsolete'}],100);
    await act(async()=>slow.resolve(json(obsolete)));expect(old.aborted).toBe(true);expect(body()).not.toContain('Obsolete');expect(section('Continue learning')).toBeUndefined();expect(section('Up next').querySelector('[data-guidance-action]')).toBeNull();
});
it('aborts all pending owner reads on real navigation away',async()=>{
    const slow=deferred<Response>();for(const path of ['/me/resume','/me/recommendations'])handlers.set(`/api${path}`,()=>slow.promise);await mount(true);
    const signals=['/me/resume','/me/recommendations'].map(p=>calls(p)[0][1].signal as AbortSignal);await act(async()=>navigate('/profile'));expect(signals.every(s=>s.aborted)).toBe(true);
});
it('relative visit time is derived from the authoritative instant, including future clock skew',()=>{
    const now=Date.parse('2026-12-02T12:00:00Z');expect(relativeVisitTime('2026-12-02T10:00:00Z',now)).toBe('2 hours ago');expect(relativeVisitTime('2026-12-02T12:01:00Z',now)).toBe('in 1 minute');
});

it('normalizes alphabetic course and lesson UUIDs without changing returned titles',async()=>{
    handlers.set('/api/me/course-progress',()=>json(page([{...summary,courseId:c.toUpperCase()}],100)));
    handlers.set(`/api/courses/${c}`,()=>json({...course,id:c.toUpperCase(),syllabus:[{...course.syllabus[0],lessons:[{id:l.toUpperCase(),title:'Case-matched lesson',position:8}]}]}));
    await mount();expect(section('Your courses').textContent).toContain('50%');expect(section('Continue learning').textContent).toContain('Case-matched lesson');
});
it('an empty membership snapshot does not suppress independent resume or recommendation reads',async()=>{
    handlers.set('/api/me/courses',()=>json(page([])));await mount();expect(body()).toContain("You haven't joined a course yet");expect(section('Continue learning').textContent).toContain('Actual resumed lesson');expect(section('Up next').querySelector('[data-guidance-action]')).toBeTruthy();expect(calls('/me/course-progress')).toHaveLength(0);
});
it('navigation replaces a pending public enrichment within the same session; a late title cannot overwrite the new position',async()=>{
    const slow=deferred<Response>();handlers.set(`/api/courses/${c}`,()=>slow.promise);await mount(true);const oldSignal=calls(`/courses/${c}`)[0][1].signal as AbortSignal;
    await act(async()=>navigate('/unmatched'));handlers.set('/api/me/resume',()=>json({position:{courseId:c,lessonId:m,lastVisitedAt:at}}));
    handlers.set(`/api/courses/${c}`,()=>json({...course,syllabus:[{...course.syllabus[0],lessons:[{id:m,title:'Replacement lesson',position:9}]}]}));await act(async()=>navigate('/home'));
    expect(section('Continue learning').textContent).toContain('Replacement lesson');await act(async()=>slow.resolve(json({...course,title:'Obsolete title'})));
    expect(oldSignal.aborted).toBe(true);expect(section('Continue learning').textContent).not.toContain('Obsolete');expect(section('Continue learning').querySelector('a')?.getAttribute('href')).toBe(`/courses/${c}/lessons/${m}`);
});

it('renders existing result data without a notification or unread count', async () => {
    handlers.set('/api/me/up-next/results',()=>json(page([{id:l,courseId:c,courseTitle:member.title,resourceId:l,quizId:m,kind:'QUIZ_RESULT',title:'Existing result',occurredAt:at,scorePercentage:80,body:null}],3)));
    await mount(true);expect(body()).toContain('Existing result');expect(body()).toContain('Score: 80%');
    expect(host.querySelector(`a[href="/courses/${c}/attempts/${l}?quizId=${m}"]`)).toBeTruthy();
    expect(calls('/me/notifications/activity')).toHaveLength(0);
    for(const kind of ['deadlines','results','replies']) expect(calls(`/me/up-next/${kind}`)).toHaveLength(1);
});
