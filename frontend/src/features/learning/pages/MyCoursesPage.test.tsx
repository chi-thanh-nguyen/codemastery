// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import type { NavigateFunction } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../app/providers/AuthProvider';
import { CourseMembershipActions, MembershipTileMenu, MyCoursesPage } from './MyCoursesPage';
import { getCourseMembership, listMyCourseProgress, getMyEnrolledCourses, enrollInCourse, leaveCourse } from '../api/learningApi';
import type { CourseMembership, MembershipPage } from '../types/learningTypes';
import { ApiError } from '../../../shared/types/apiTypes';
vi.mock('../api/learningApi', () => ({ getCourseMembership: vi.fn(), listMyCourseProgress: vi.fn(), getMyEnrolledCourses: vi.fn(), enrollInCourse: vi.fn(), leaveCourse: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = '00000000-0000-4000-8000-000000000001';
const listing: MembershipPage = { content: [{ id, title: 'Programming', description: 'Foundations', instructorId: id, instructorDisplayName: 'Instructor', status: 'active' }], page: 0, size: 20, totalElements: 1, totalPages: 1 };
let host: HTMLDivElement, root: Root, auth: AuthContextValue;
beforeEach(() => {
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    auth = { user: { id, displayName: 'Learner', role: 'Learner' }, generation: 1, isAuthenticated: true, restoring: false,
        isCurrent: (generation) => generation === 1, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/courses', consumeReturn: () => '/courses' };
    vi.mocked(listMyCourseProgress).mockResolvedValue({content:[],page:0,size:100,totalElements:0,totalPages:0});
    vi.mocked(getCourseMembership).mockResolvedValue({ courseId: id, status: 'none' }); vi.mocked(getMyEnrolledCourses).mockResolvedValue(listing);
    vi.mocked(enrollInCourse).mockResolvedValue({ courseId: id, status: 'active' }); vi.mocked(leaveCourse).mockResolvedValue({ courseId: id, status: 'left' });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.resetAllMocks(); });
async function mount(element = <CourseMembershipActions courseId={id} />) { await act(async () => root.render(<MemoryRouter><AuthContext.Provider value={auth}>{element}</AuthContext.Provider></MemoryRouter>)); }
async function click(text: string, scope: ParentNode = host) {
    const button = [...scope.querySelectorAll<HTMLElement>('button,a,[role="menuitem"]')].find((node) => (node.textContent === text || node.getAttribute('aria-label') === text))!; expect(button).toBeTruthy(); await act(async () => button.click());
}
it('joins, requires leave confirmation, preserves feedback and re-enrolls', async () => {
    await mount(); await click('Enroll in course'); expect(enrollInCourse).toHaveBeenCalledTimes(1); expect(host.textContent).toContain('Membership: Active');
    await click('Course actions'); await click('Leave course', document.querySelector('[role="menu"]')!); expect(leaveCourse).not.toHaveBeenCalled(); expect(document.querySelector('[role="dialog"]')?.textContent).toContain('history will be preserved');
    await click('Cancel', document); expect(leaveCourse).not.toHaveBeenCalled();
    await click('Course actions'); await click('Leave course', document.querySelector('[role="menu"]')!); await click('Leave course', document.querySelector('[role="dialog"]')!);
    expect(leaveCourse).toHaveBeenCalledTimes(1); expect(host.textContent).toContain('Membership: Left');
    await click('Re-enroll'); expect(enrollInCourse).toHaveBeenCalledTimes(2); expect(host.querySelector('a[href="/my-courses"]')).toBeTruthy();
});
it.each(['active', 'completed'] as const)('makes the delivered workspace the single primary action for a %s membership', async (status) => {
    vi.mocked(getCourseMembership).mockResolvedValue({ courseId: id, status });
    await mount();
    const course = host.querySelector<HTMLAnchorElement>(`a[href="/courses/${id}/learn"]`)!;
    expect(course.textContent).toBe('Open course');
    expect(course.classList.contains('MuiButton-contained')).toBe(true);
    expect(host.querySelector('a[href="/my-courses"]')?.classList.contains('MuiButton-outlined')).toBe(true);
    expect(host.querySelectorAll('.MuiButton-contained')).toHaveLength(1);
});
it('blocks duplicate rapid mutations and aborts the operation on unmount', async () => {
    let resolve!: (value: CourseMembership) => void;
    vi.mocked(enrollInCourse).mockImplementation(() => new Promise((done) => { resolve = done; }));
    await mount(); await act(async () => { const button = [...host.querySelectorAll('button')].find((node) => node.textContent === 'Enroll in course')!; button.click(); button.click(); });
    expect(enrollInCourse).toHaveBeenCalledTimes(1); const options = vi.mocked(enrollInCourse).mock.calls[0][1]!;
    await act(async () => root.unmount()); root = createRoot(host); expect(options.signal?.aborted).toBe(true); expect(options.isCurrent?.()).toBe(false);
    await act(async () => resolve({ courseId: id, status: 'active' })); expect(host.textContent).toBe('');
});
it('keeps failed mutation feedback safe and allows a status refresh before retry', async () => {
    vi.mocked(enrollInCourse).mockRejectedValueOnce(new ApiError('http', 'Access is denied.', 403));
    await mount(); await click('Enroll in course'); expect(host.textContent).toContain('Access is denied.'); expect(host.textContent).toContain('Membership: Not enrolled');
    await click('Try again'); expect(getCourseMembership).toHaveBeenCalledTimes(2); await click('Enroll in course'); expect(host.textContent).toContain('Membership: Active');
});
it('offers sign-in to anonymous users and avoids calls for other roles', async () => {
    auth = { ...auth, isAuthenticated: false, user: null }; await mount(); expect(host.querySelector('a[href="/login"]')?.textContent).toBe('Sign in to enroll'); expect(getCourseMembership).not.toHaveBeenCalled();
    auth = { ...auth, isAuthenticated: true, user: { id, displayName: 'Instructor', role: 'Instructor' } }; await mount(); expect(host.textContent).toBe(''); expect(getCourseMembership).not.toHaveBeenCalled();
});
it('shows actual My Courses results, refreshes and links to the membership detail', async () => {
    await mount(<MyCoursesPage />); expect(getMyEnrolledCourses).toHaveBeenCalledWith(0, 'joined', expect.objectContaining({ signal: expect.any(AbortSignal) })); expect(host.textContent).toContain('Programming');
    expect(host.querySelector(`a[href="/courses/${id}/learn"]`)).toBeTruthy(); vi.mocked(getMyEnrolledCourses).mockResolvedValue({ ...listing, content: [], totalElements: 0, totalPages: 0 });
    await click('Refresh'); expect(host.textContent).toContain("You haven't joined a course yet");
});
it('suppresses stale My Courses responses after refresh and reports retryable failures', async () => {
    let resolve!: (value: MembershipPage) => void; vi.mocked(getMyEnrolledCourses).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    await mount(<MyCoursesPage />); const options = vi.mocked(getMyEnrolledCourses).mock.calls[0][2]!;
    await click('Refresh'); expect(options.signal?.aborted).toBe(true); await act(async () => resolve({ ...listing, content: [{ ...listing.content[0], title: 'Obsolete' }] })); expect(host.textContent).not.toContain('Obsolete');
    vi.mocked(getMyEnrolledCourses).mockRejectedValueOnce(new ApiError('network', 'Unable to connect. Please try again.')); await click('Refresh'); expect(host.textContent).toContain('Unable to connect');
    await click('Try again'); expect(host.textContent).toContain('Programming');
});
it('does not publish protected results from a superseded session', async () => {
    let resolve!: (value: CourseMembership) => void; vi.mocked(getCourseMembership).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    await mount(); auth.isCurrent = () => false;
    await act(async () => resolve({ courseId: id, status: 'active' })); expect(host.textContent).not.toContain('Membership: Active');
});

function membershipResult(total: number, index: number): MembershipPage {
    return { ...listing, page: index, totalElements: total, totalPages: Math.ceil(total / 20),
        content: Array.from({ length: Math.max(0, Math.min(20, total - index * 20)) }, (_, offset) => ({
            ...listing.content[0], id: `00000000-0000-4000-8000-${String(index * 20 + offset + 1).padStart(12, '0')}`,
            title: `Programming ${index * 20 + offset + 1}`,
        })) };
}
it.each([[21, 20], [61, 21]])('recovers My Courses pagination when %i results shrink to %i', async (before, after) => {
    const oldLast = Math.ceil(before / 20) - 1, last = Math.ceil(after / 20) - 1;
    let recover!: (value: MembershipPage) => void;
    vi.mocked(getMyEnrolledCourses).mockResolvedValueOnce(membershipResult(before, 0))
        .mockResolvedValueOnce(membershipResult(before, oldLast))
        .mockResolvedValueOnce(membershipResult(after, oldLast))
        .mockImplementationOnce(() => new Promise((resolve) => { recover = resolve; }));
    await mount(<MyCoursesPage />);
    await act(async () => host.querySelector<HTMLButtonElement>(`[aria-label="Go to page ${oldLast + 1}"]`)!.click());
    const seen: string[] = [], observer = new MutationObserver(() => seen.push(host.textContent ?? ''));
    observer.observe(host, { childList: true, subtree: true });
    try {
        await click('Refresh');
        expect(vi.mocked(getMyEnrolledCourses).mock.calls.map(([index]) => index)).toEqual([0, oldLast, oldLast, last]);
        expect(host.textContent).toContain('Loading your courses');
        expect(host.textContent).not.toContain("You haven't joined a course yet");
        await act(async () => recover(membershipResult(after, last)));
        expect(host.querySelectorAll('h2')).toHaveLength(Math.min(20, after - last * 20));
        expect(seen.every((text) => !text.includes("You haven't joined a course yet"))).toBe(true);
        expect(getMyEnrolledCourses).toHaveBeenCalledTimes(4);
    } finally { observer.disconnect(); }
});
it.each([21, 0])('does not issue an extra My Courses request for valid or zero results (%i)', async (total) => {
    vi.mocked(getMyEnrolledCourses).mockResolvedValueOnce(membershipResult(21, 0)).mockResolvedValueOnce(membershipResult(total, 1));
    await mount(<MyCoursesPage />); await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Go to page 2"]')!.click());
    expect(vi.mocked(getMyEnrolledCourses).mock.calls.map(([index]) => index)).toEqual([0, 1]);
    expect(host.textContent?.includes("You haven't joined a course yet")).toBe(total === 0);
    expect(host.textContent).not.toContain('Loading your courses');
});
it('retries a failed My Courses recovery on the corrected page', async () => {
    vi.mocked(getMyEnrolledCourses).mockResolvedValueOnce(membershipResult(21, 0)).mockResolvedValueOnce(membershipResult(20, 1))
        .mockRejectedValueOnce(new ApiError('network', 'Unable to connect. Please try again.')).mockResolvedValueOnce(membershipResult(20, 0));
    await mount(<MyCoursesPage />); await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Go to page 2"]')!.click());
    expect(host.textContent).toContain('Unable to connect'); expect(host.textContent).not.toContain("You haven't joined a course yet");
    await click('Try again'); expect(host.querySelectorAll('h2')).toHaveLength(20);
    expect(vi.mocked(getMyEnrolledCourses).mock.calls.map(([index]) => index)).toEqual([0, 1, 0, 0]);
});
it('cancels My Courses recovery on unmount and ignores a late private response', async () => {
    let recover!: (value: MembershipPage) => void;
    vi.mocked(getMyEnrolledCourses).mockResolvedValueOnce(membershipResult(21, 0)).mockResolvedValueOnce(membershipResult(20, 1))
        .mockImplementationOnce(() => new Promise((resolve) => { recover = resolve; }));
    await mount(<MyCoursesPage />); await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Go to page 2"]')!.click());
    const options = vi.mocked(getMyEnrolledCourses).mock.calls[2][2]!;
    await act(async () => root.unmount()); root = createRoot(host);
    expect(options.signal?.aborted).toBe(true); expect(options.isCurrent?.()).toBe(false);
    await act(async () => recover(membershipResult(20, 0))); expect(host.textContent).toBe(''); expect(getMyEnrolledCourses).toHaveBeenCalledTimes(3);
});
it('does not recover an invalid page from a superseded session', async () => {
    let resolve!: (value: MembershipPage) => void;
    vi.mocked(getMyEnrolledCourses).mockResolvedValueOnce(membershipResult(21, 0))
        .mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    await mount(<MyCoursesPage />); await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Go to page 2"]')!.click());
    auth.isCurrent = () => false;
    await act(async () => resolve(membershipResult(20, 1)));
    expect(getMyEnrolledCourses).toHaveBeenCalledTimes(2); expect(host.textContent).not.toContain("You haven't joined a course yet");
});

const menuItem = (text: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((node) => node.textContent === text);
async function openTileMenu(title = 'Programming') {
    const trigger = host.querySelector<HTMLButtonElement>(`button[aria-label="More actions for ${title}"]`)!; expect(trigger).toBeTruthy();
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu'); await act(async () => trigger.click()); return trigger;
}
it('leaves from the tile menu only after confirmation, then re-reads the list and announces where the course went', async () => {
    await mount(<MyCoursesPage />);
    await openTileMenu(); expect(menuItem('View course details')?.getAttribute('href')).toBe(`/courses/${id}`); expect(menuItem('Re-enroll')).toBeUndefined();
    await act(async () => menuItem('Leave course')!.click());
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!; expect(dialog.textContent).toContain('Your learning history will be preserved.');
    expect(leaveCourse).not.toHaveBeenCalled(); expect(document.activeElement?.textContent).toBe('Cancel');
    await click('Cancel', dialog); expect(leaveCourse).not.toHaveBeenCalled();
    vi.mocked(getMyEnrolledCourses).mockResolvedValue({ ...listing, content: [], totalElements: 0, totalPages: 0 });
    await openTileMenu(); await act(async () => menuItem('Leave course')!.click());
    await click('Leave course', document.querySelector('[role="dialog"]')!);
    expect(leaveCourse).toHaveBeenCalledTimes(1); expect(vi.mocked(leaveCourse).mock.calls[0][0]).toBe(id);
    expect(getMyEnrolledCourses).toHaveBeenCalledTimes(2); expect(enrollInCourse).not.toHaveBeenCalled();
    expect(host.querySelector('[role="status"]')?.textContent).toContain("You left Programming. It's listed under Left, where you can re-enroll.");
    expect(host.textContent).toContain("You haven't joined a course yet");
});
it('re-enrolls a left course from its tile menu without confirmation and keeps failures readable', async () => {
    const left: MembershipPage = { ...listing, content: [{ ...listing.content[0], status: 'left' }] };
    vi.mocked(getMyEnrolledCourses).mockResolvedValue(left);
    vi.mocked(enrollInCourse).mockRejectedValueOnce(new ApiError('http', 'This course is no longer published.', 404));
    await mount(<MyCoursesPage />); expect(host.textContent).toContain('Membership: Left');
    await openTileMenu(); expect(menuItem('Leave course')).toBeUndefined(); await act(async () => menuItem('Re-enroll')!.click());
    expect(document.querySelector('[role="dialog"]')).toBeNull(); expect(enrollInCourse).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('This course is no longer published.'); expect(getMyEnrolledCourses).toHaveBeenCalledTimes(1);
    await openTileMenu(); await act(async () => menuItem('Re-enroll')!.click());
    expect(enrollInCourse).toHaveBeenCalledTimes(2); expect(getMyEnrolledCourses).toHaveBeenCalledTimes(2);
    expect(host.querySelector('[role="status"]')?.textContent).toContain('You re-enrolled in Programming.');
});
it('allows one tile membership change at a time and aborts it on unmount', async () => {
    let resolve!: (value: CourseMembership) => void;
    vi.mocked(leaveCourse).mockImplementation(() => new Promise((done) => { resolve = done; }));
    await mount(<MyCoursesPage />);
    await openTileMenu(); await act(async () => menuItem('Leave course')!.click());
    const confirm = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((node) => node.textContent === 'Leave course')!;
    await act(async () => { confirm.click(); confirm.click(); });
    expect(leaveCourse).toHaveBeenCalledTimes(1);
    expect(host.querySelector<HTMLButtonElement>('button[aria-label="More actions for Programming"]')?.disabled).toBe(true);
    const options = vi.mocked(leaveCourse).mock.calls[0][1]!;
    await act(async () => root.unmount()); root = createRoot(host); expect(options.signal?.aborted).toBe(true); expect(options.isCurrent?.()).toBe(false);
    await act(async () => resolve({ courseId: id, status: 'left' })); expect(host.textContent).toBe('');
});

it('keeps native link behavior for modified clicks on "View course details" and routes plain clicks in-app', async () => {
    const onDetails = vi.fn();
    const menu = (details?: () => void) => <MembershipTileMenu title="Programming" status="active" detailsHref={`/courses/${id}`} onDetails={details} onLeave={vi.fn()} onReenroll={vi.fn()} />;
    // Returns whether the click was prevented (in-app routing) or left to the browser.
    const fire = async (init: MouseEventInit) => {
        await openTileMenu(); const link = menuItem('View course details')!; expect(link.getAttribute('href')).toBe(`/courses/${id}`);
        const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
        await act(async () => link.dispatchEvent(event)); return event.defaultPrevented;
    };
    await mount(menu(onDetails));
    for (const init of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) expect(await fire(init), JSON.stringify(init)).toBe(false);
    expect(onDetails).not.toHaveBeenCalled();
    expect(await fire({})).toBe(true); expect(onDetails).toHaveBeenCalledTimes(1);
    // Without an in-app handler the router link keeps its own semantics: modified clicks stay native.
    await mount(menu());
    expect(await fire({ metaKey: true })).toBe(false);
});

describe('My courses page index follows the membership filter', () => {
    let navigateTo: NavigateFunction, where = '';
    function Probe() { navigateTo = useNavigate(); const location = useLocation(); where = location.pathname + location.search; return null; }
    const results = (page: number, filter: string): MembershipPage => ({ content: [{ ...listing.content[0], title: `${filter} page ${page}` }], page, size: 20, totalElements: 60, totalPages: 3 });
    const requests = () => vi.mocked(getMyEnrolledCourses).mock.calls.map(([page, filter]) => `${filter}#${page}`);
    const pressed = () => host.querySelector('[aria-label="Membership status"] [aria-pressed="true"]')?.textContent;
    const shown = () => [...host.querySelectorAll('[aria-label="Your courses"] h2')].map((node) => node.textContent);
    async function open(entry: string) {
        await act(async () => root.render(<MemoryRouter initialEntries={[entry]}><AuthContext.Provider value={auth}><Probe /><MyCoursesPage /></AuthContext.Provider></MemoryRouter>));
    }
    const choose = async (label: string) => click(label, host.querySelector('[aria-label="Membership status"]')!);
    const goToPage = async (page: number) => act(async () => host.querySelector<HTMLButtonElement>(`[aria-label="Go to page ${page}"]`)!.click());
    beforeEach(() => { vi.mocked(getMyEnrolledCourses).mockImplementation(async (page = 0, filter = 'joined') => results(page, filter)); });

    it('starts every filter chosen with the control at page 0, including a filter paged earlier', async () => {
        await open('/my-courses');
        await goToPage(3); expect(shown()).toEqual(['joined page 2']);
        await choose('Active'); expect(where).toBe('/my-courses?status=active'); expect(pressed()).toBe('Active'); expect(shown()).toEqual(['active page 0']);
        await choose('Joined'); expect(where).toBe('/my-courses'); expect(pressed()).toBe('Joined'); expect(shown()).toEqual(['joined page 0']);
        await choose('Completed'); await goToPage(2); expect(shown()).toEqual(['completed page 1']);
        await choose('Left'); expect(shown()).toEqual(['left page 0']);
        await choose('Completed'); expect(where).toBe('/my-courses?status=completed'); expect(shown()).toEqual(['completed page 0']);
        // Every request matches the page shown: none for a previous filter's page.
        expect(requests()).toEqual(['joined#0', 'joined#2', 'active#0', 'joined#0', 'completed#0', 'completed#1', 'left#0', 'completed#0']);
    });

    it('starts at page 0 when the URL or browser history changes the filter, and keeps unrelated parameters', async () => {
        await open('/my-courses?status=completed&view=grid');
        await goToPage(2); expect(shown()).toEqual(['completed page 1']);
        await act(async () => navigateTo('/my-courses?status=left'));
        expect(pressed()).toBe('Left'); expect(shown()).toEqual(['left page 0']);
        await act(async () => navigateTo(-1));
        expect(where).toBe('/my-courses?status=completed&view=grid'); expect(pressed()).toBe('Completed'); expect(shown()).toEqual(['completed page 0']);
        await act(async () => navigateTo(1));
        expect(where).toBe('/my-courses?status=left'); expect(shown()).toEqual(['left page 0']);
        await act(async () => navigateTo('/my-courses?status=active&view=grid'));
        await choose('All'); expect(where).toBe('/my-courses?status=all&view=grid');
        // Unknown values still mean Joined.
        await act(async () => navigateTo('/my-courses?status=bogus')); expect(pressed()).toBe('Joined'); expect(shown()).toEqual(['joined page 0']);
        expect(requests()).toEqual(['completed#0', 'completed#1', 'left#0', 'completed#0', 'left#0', 'active#0', 'all#0', 'joined#0']);
    });

    it('ignores a slower response for a filter that was already replaced', async () => {
        const pending = new Map<string, (value: MembershipPage) => void>();
        vi.mocked(getMyEnrolledCourses).mockImplementation((page = 0, filter = 'joined') => new Promise((done) => { pending.set(`${filter}#${page}`, done); }));
        await open('/my-courses');
        await act(async () => pending.get('joined#0')!(results(0, 'joined')));
        await choose('Active'); await choose('Left');
        expect(requests()).toEqual(['joined#0', 'active#0', 'left#0']);
        await act(async () => pending.get('left#0')!(results(0, 'left')));
        await act(async () => pending.get('active#0')!(results(0, 'active')));
        expect(where).toBe('/my-courses?status=left'); expect(pressed()).toBe('Left'); expect(shown()).toEqual(['left page 0']);
    });
});

it('joins one aggregate read for visible Active IDs despite mixed membership population',async()=>{
    vi.mocked(getMyEnrolledCourses).mockResolvedValue({...listing,content:[listing.content[0],{...listing.content[0],id:'00000000-0000-4000-8000-000000000002',title:'Finished',status:'completed'},{...listing.content[0],id:'00000000-0000-4000-8000-000000000003',title:'Left course',status:'left'}],totalElements:3});
    vi.mocked(listMyCourseProgress).mockResolvedValue({content:[{courseId:id,title:'Programming',membershipStatus:'active',completedLessons:1,totalLessons:2,progressPercentage:50,isComplete:false,nextLessonId:id}],page:0,size:100,totalElements:1,totalPages:1});
    await mount(<MyCoursesPage/>);expect(listMyCourseProgress).toHaveBeenCalledExactlyOnceWith(0,100,expect.objectContaining({signal:expect.any(AbortSignal)}),[id]);expect(host.textContent).toContain('1 of 2 lessons · 50%');
    expect(host.querySelector('a[href="/courses/00000000-0000-4000-8000-000000000003"]')).toBeTruthy();expect(host.querySelector('a[href="/courses/00000000-0000-4000-8000-000000000002/learn"]')).toBeTruthy();
});
it('progress failure leaves membership results and offers a real aggregate retry',async()=>{vi.mocked(listMyCourseProgress).mockRejectedValueOnce(new ApiError('network','failed'));await mount(<MyCoursesPage/>);expect(host.textContent).toContain('Programming');expect(host.textContent).toContain("Couldn't load course progress");await click('Try again');expect(listMyCourseProgress).toHaveBeenCalledTimes(2);expect(host.textContent).not.toContain("Couldn't load course progress");});
it('does not request aggregate progress for Completed/Left-only pages',async()=>{vi.mocked(getMyEnrolledCourses).mockResolvedValue({...listing,content:[{...listing.content[0],status:'left'}]});await mount(<MyCoursesPage/>);expect(listMyCourseProgress).not.toHaveBeenCalled();});

it('keeps joined status with one primary, secondary navigation and discoverable assessments', async () => {
    vi.mocked(getCourseMembership).mockResolvedValue({ courseId: id, status: 'completed' });
    await mount();
    expect(host.textContent).toContain('Membership: Completed');
    expect([...host.querySelectorAll('.MuiButton-contained')].map(node => node.textContent)).toEqual(['Open course']);
    expect(host.querySelector('a[href="/my-courses"]')).not.toBeNull();
    expect(host.textContent).not.toContain('Leave course');
    await click('Course actions');
    expect(document.querySelector(`[role="menuitem"][href="/courses/${id}/assessments"]`)).not.toBeNull();
    await click('Leave course', document.querySelector('[role="menu"]')!);
    expect(leaveCourse).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
});
it('keeps authentication actions hidden while session restoration is pending', async () => {
    auth = { ...auth, restoring: true, isAuthenticated: false, user: null };
    await mount(); expect(host.querySelector('a[href="/login"]')).toBeNull();
    expect(host.textContent).toContain('Checking membership'); expect(getCourseMembership).not.toHaveBeenCalled();
});
