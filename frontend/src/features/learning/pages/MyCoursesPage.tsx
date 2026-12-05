import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, IconButton, ListItemIcon, Menu, MenuItem, Typography } from '@mui/material';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../../auth/hooks/useAuth';
import { getCourseMembership, listMyCourseProgress, getMyEnrolledCourses, enrollInCourse, leaveCourse } from '../api/learningApi';
import type { CourseMembership, CourseProgressSummary, MembershipCourse, MembershipFilter, MembershipPage, MembershipStatus } from '../types/learningTypes';
import { ApiError } from '../../../shared/types/apiTypes';
import { PageHeader } from '../../../shared/components/PageHeader';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { LoadingView, ErrorView, EmptyView } from '../../../shared/components/StatusViews';
import { StatusPill } from '../../../shared/components/StatusPill';
import type { PillTone } from '../../../shared/components/StatusPill';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import type { PresentationIconName } from '../../../shared/components/PresentationIcon';
import { SegmentedControl } from '../../../shared/components/ViewRail';
import { PaginationBar, TableToolbar } from '../../../shared/components/DataTable';
import { Page } from '../../../layouts/DashboardLayout';
import { CourseTile, ProgressLine } from '../../../shared/components/Tile';
import { isPlainClick } from '../../../shared/components/SidebarNav';
import { isDestinationLive } from '../../../routes/routePaths';
import { control } from '../../../app/theme/theme';
import { useEntryState } from '../../../shared/hooks/useNavigationHistory';

const failure = (error: unknown) => error instanceof ApiError ? error.message : 'The request could not be completed. Please try again.';

/** Mounted with a course/session key by the router; no token leaves the Auth provider. */
export function CourseMembershipActions({ courseId }: { courseId: string }) {
    const auth = useAuth();
    const [membership, setMembership] = useState<CourseMembership | null>(null), [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false), [revision, retry] = useState(0);
    const [menu, setMenu] = useState<HTMLElement | null>(null);
    const work = useRef<AbortController | null>(null), alive = useRef(false), pending = useRef(false);
    const primary = useRef<HTMLElement>(null), menuTrigger = useRef<HTMLButtonElement>(null);
    const restoreFocus = useRef<'primary' | 'menu' | null>(null);
    const generation = auth.generation;
    const eligible = auth.isAuthenticated && auth.user?.role === 'Learner';
    useEffect(() => {
        alive.current = true;
        if (!eligible) return () => { alive.current = false; };
        const controller = new AbortController(); work.current = controller;
        const current = () => alive.current && work.current === controller && auth.isCurrent(generation);
        setBusy(true); setError(null);
        getCourseMembership(courseId, { signal: controller.signal, isCurrent: current }).then((value) => { if (current()) setMembership(value); })
            .catch((error: unknown) => { if (current() && !(error instanceof ApiError && error.kind === 'cancelled')) setError(failure(error)); })
            .finally(() => { if (current()) setBusy(false); });
        return () => { alive.current = false; work.current?.abort(); };
    }, [courseId, generation, eligible, revision]);
    async function mutate(joining: boolean) {
        if (pending.current || busy || !eligible) return;
        pending.current = true; setConfirm(false); setBusy(true); setError(null);
        work.current?.abort(); const controller = new AbortController(); work.current = controller;
        const current = () => alive.current && work.current === controller && auth.isCurrent(generation);
        try { const value = await (joining ? enrollInCourse : leaveCourse)(courseId, { signal: controller.signal, isCurrent: current }); if (current()) { restoreFocus.current = 'primary'; setMembership(value); } }
        catch (error) { if (current() && !(error instanceof ApiError && error.kind === 'cancelled')) { restoreFocus.current = joining ? 'primary' : 'menu'; setError(failure(error)); } }
        finally { pending.current = false; if (current()) setBusy(false); }
    }
    useEffect(() => {
        // A failed leave retains its menu trigger; a changed state or read recovery uses the current action.
        // Restore only lost focus, so a user who moved elsewhere keeps their place.
        if (!busy && restoreFocus.current) {
            const target = restoreFocus.current === 'menu' ? menuTrigger.current : primary.current;
            restoreFocus.current = null;
            if (document.activeElement === document.body) target?.focus();
        }
    }, [busy, membership]);
    if (auth.restoring && !auth.isAuthenticated) return <Typography role="status" variant="body2">Checking membership…</Typography>;
    if (!auth.isAuthenticated) return <Button component={Link} to="/login" variant="contained">Sign in to enroll</Button>;
    if (!eligible) return null;
    const joined = membership?.status === 'active' || membership?.status === 'completed';
    const courseAvailable = joined && isDestinationLive(`/courses/${encodeURIComponent(courseId)}/learn`, 'Learner');
    return <Box aria-busy={busy} sx={{ display: 'grid', gap: 1.5, justifyItems: { xs: 'stretch', md: 'end' } }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
            {membership && <Box component="span" role="status"><span className="cm-visually-hidden">Membership: </span><MembershipPill status={membership.status} /></Box>}
            <Button ref={element => { if (!membership || (joined && !courseAvailable)) primary.current = element; }} component={Link} to="/my-courses" variant={joined && !courseAvailable ? 'contained' : 'outlined'}>My courses</Button>
            {membership && !joined && <Button ref={element => { primary.current = element; }} variant="contained" disabled={busy} onClick={() => void mutate(true)}>{membership.status === 'left' ? 'Re-enroll' : 'Enroll in course'}</Button>}
            {courseAvailable && <Button ref={element => { primary.current = element; }} component={Link} to={`/courses/${encodeURIComponent(courseId)}/learn`} variant="contained" disabled={busy}>Open course</Button>}
            {joined && <>
                <IconButton ref={menuTrigger} aria-label="Course actions" aria-haspopup="menu" aria-expanded={!!menu} disabled={busy} onClick={event => setMenu(event.currentTarget)} sx={control.secondary}>
                    <PresentationIcon name="more" />
                </IconButton>
                <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
                    {isDestinationLive(`/courses/${encodeURIComponent(courseId)}/assessments`, 'Learner') && <MenuItem component={Link} to={`/courses/${encodeURIComponent(courseId)}/assessments`} onClick={() => setMenu(null)}>
                        <ListItemIcon sx={{ minWidth: 0 }}><PresentationIcon name="quiz" sx={{ fontSize: 20 }} /></ListItemIcon>Assessments
                    </MenuItem>}
                    <MenuItem onClick={() => { setMenu(null); setConfirm(true); }}>
                        <ListItemIcon sx={{ minWidth: 0 }}><PresentationIcon name="sign-out" sx={{ fontSize: 20 }} /></ListItemIcon>Leave course
                    </MenuItem>
                </Menu>
            </>}
        </Box>
        {busy && <Typography role="status" variant="body2" sx={{ color: 'text.secondary' }}>{membership ? 'Updating membership…' : 'Checking membership…'}</Typography>}
        {error && <Alert severity="error" sx={{ maxWidth: 480 }} action={<Button variant="text" size="small" onClick={() => { restoreFocus.current = 'primary'; retry((value) => value + 1); }} disabled={busy}>Try again</Button>}>{error}</Alert>}
        <ConfirmDialog open={confirm} title="Leave course?" message="Your learning history will be preserved. You can re-enroll while the course is published."
            confirmLabel="Leave course" isDestructive onExited={() => {
                if (alive.current && auth.isCurrent(generation) && document.activeElement === document.body) menuTrigger.current?.focus();
            }} onCancel={() => setConfirm(false)} onConfirm={() => void mutate(false)} />
    </Box>;
}

const membershipLabels: Record<CourseMembership['status'], { label: string; tone: PillTone; icon: PresentationIconName }> = {
    none: { label: 'Not enrolled', tone: 'dashed', icon: 'dashed-circle' },
    active: { label: 'Active', tone: 'neutral', icon: 'my-courses' },
    completed: { label: 'Completed', tone: 'mint', icon: 'check-circle' },
    left: { label: 'Left', tone: 'dashed', icon: 'sign-out' },
};
/** Membership is not progress or mastery: its own wording and pill (DESIGN.md › Domain Presentation Rules). */
export function MembershipPill({ status }: { status: CourseMembership['status'] }) {
    const meta = membershipLabels[status];
    return <StatusPill tone={meta.tone} icon={meta.icon}>{meta.label}</StatusPill>;
}

/** Tile overflow menu (DESIGN.md › S5): course details plus Leave course, or Re-enroll for a left course. */
export function MembershipTileMenu({ title, status, detailsHref, onDetails, onLeave, onReenroll, disabled }: {
    title: string; status: MembershipStatus; detailsHref: string; onDetails?: () => void; onLeave: () => void; onReenroll: () => void; disabled?: boolean;
}) {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const close = () => setAnchor(null);
    return <>
        <IconButton aria-label={`More actions for ${title}`} aria-haspopup="menu" aria-expanded={anchor ? true : undefined} disabled={disabled}
            onClick={(event) => setAnchor(event.currentTarget)} sx={{ width: 44, height: 44, ...control.secondary }}>
            <PresentationIcon name="more" />
        </IconButton>
        <Menu anchorEl={anchor} open={!!anchor} onClose={close} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
            <MenuItem component={Link} to={detailsHref} onClick={(event) => { close(); if (onDetails && isPlainClick(event)) { event.preventDefault(); onDetails(); } }}>
                <ListItemIcon sx={{ minWidth: 0 }}><PresentationIcon name="eye" sx={{ fontSize: 20 }} /></ListItemIcon>View course details
            </MenuItem>
            {status === 'left'
                ? <MenuItem onClick={() => { close(); onReenroll(); }}><ListItemIcon sx={{ minWidth: 0 }}><PresentationIcon name="refresh" sx={{ fontSize: 20 }} /></ListItemIcon>Re-enroll</MenuItem>
                : <MenuItem onClick={() => { close(); onLeave(); }}><ListItemIcon sx={{ minWidth: 0 }}><PresentationIcon name="sign-out" sx={{ fontSize: 20 }} /></ListItemIcon>Leave course</MenuItem>}
        </Menu>
    </>;
}

/** One joined course: the tile opens course details; the overflow menu changes membership. */
export function MembershipCourseTile({ course, href, onOpen, menu, progress }: { course: Pick<MembershipCourse, 'title' | 'description' | 'instructorDisplayName' | 'status'>; href: string; onOpen: () => void; menu?: ReactNode; progress?: ReactNode }) {
    return <CourseTile title={course.title} description={course.description} byline={`Instructor · ${course.instructorDisplayName ?? 'Instructor name unavailable'}`}
        href={href} onOpen={onOpen} extraActions={menu} children={progress}
        status={<><span className="cm-visually-hidden">Membership: </span><MembershipPill status={course.status} /></>} />;
}


const MEMBERSHIP_FILTERS: readonly MembershipFilter[] = ['joined', 'active', 'completed', 'left', 'all'];
/** `?status=` preselects a filter (for example from Learner home); a missing or unknown value means Joined. */
export function membershipFilterFromQuery(value: string | null): MembershipFilter {
    return MEMBERSHIP_FILTERS.find((filter) => filter === value) ?? 'joined';
}

export function MyCoursesPage() {
    const auth = useAuth(), generation = auth.generation;
    // The URL is the single source of the filter, so links, reload and history agree with what is shown.
    const [params, setParams] = useSearchParams();
    const filter = membershipFilterFromQuery(params.get('status'));
    // The page index belongs to the current filter: any filter change (control, URL or history) starts at
    // page 0. The reset happens during render, so no request is ever made for the previous filter's page.
    const [paging, setPaging] = useEntryState<{ filter: MembershipFilter; page: number }>('myCourses.paging', { filter, page: 0 });
    if (paging.filter !== filter) setPaging({ filter, page: 0 });
    const page = paging.filter === filter ? paging.page : 0;
    const setPage = (next: number) => setPaging({ filter, page: next });
    const setFilter = (next: MembershipFilter) => setParams((current) => {
        const updated = new URLSearchParams(current);
        if (next === 'joined') updated.delete('status'); else updated.set('status', next);
        return updated;
    }, { replace: true });
    const [data, setData] = useState<MembershipPage | null>(null);
    const [revision, retry] = useState(0);
    const [loading, setLoading] = useState(true), [error, setError] = useState<string | null>(null);
    const [progressError,setProgressError]=useState(false);
    const [progressMap, setProgressMap] = useState<Record<string, CourseProgressSummary>>({});
    useEffect(() => {
        let alive = true, recovering = false; const controller = new AbortController();
        const current = () => alive && auth.isCurrent(generation);
        setLoading(true); setError(null); setData(null); setProgressMap({}); setProgressError(false);
        getMyEnrolledCourses(page, filter, { signal: controller.signal, isCurrent: current }).then((value) => {
            if (!current()) return;
            if (value.totalPages > 0 && page >= value.totalPages) {
                recovering = true;
                setPage(value.totalPages - 1);
                return;
            }
            setData(value);
            const ids=value.content.filter(c=>c.status==='active').map(c=>c.id);
            if(ids.length) void listMyCourseProgress(0,100,{signal:controller.signal,isCurrent:current},ids)
                .then(result=>{if(current())setProgressMap(Object.fromEntries(result.content.map(c=>[c.courseId.toLowerCase(),c])));})
                .catch(()=>{if(current())setProgressError(true);});
        })
            .catch((error: unknown) => { if (current() && !(error instanceof ApiError && error.kind === 'cancelled')) setError(failure(error)); })
            .finally(() => { if (current() && !recovering) setLoading(false); });
        return () => { alive = false; controller.abort(); };
    }, [page, filter, generation, revision, setPaging]);
    const navigate = useNavigate();
    // Tile membership changes reuse the approved CT22.membership PUT/DELETE calls; the list is then re-read from the server.
    const [leaving, setLeaving] = useState<MembershipCourse | null>(null), [mutating, setMutating] = useState<string | null>(null);
    const [notice, setNotice] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);
    const noticeRef = useRef<HTMLDivElement>(null), mounted = useRef(true), pending = useRef(false), focusNotice = useRef(false), mutation = useRef<AbortController | null>(null);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; mutation.current?.abort(); }; }, []);
    async function changeMembership(course: MembershipCourse, joining: boolean) {
        if (pending.current) return;
        pending.current = true; setLeaving(null); setMutating(course.id); setNotice(null);
        const controller = new AbortController(); mutation.current = controller;
        const current = () => mounted.current && mutation.current === controller && auth.isCurrent(generation);
        try {
            await (joining ? enrollInCourse : leaveCourse)(course.id, { signal: controller.signal, isCurrent: current });
            if (!current()) return;
            setNotice({ severity: 'success', text: joining ? `You re-enrolled in ${course.title}.` : `You left ${course.title}. It's listed under Left, where you can re-enroll.` });
            focusNotice.current = true; retry((value) => value + 1);
        } catch (error) {
            if (current() && !(error instanceof ApiError && error.kind === 'cancelled')) { setNotice({ severity: 'error', text: failure(error) }); focusNotice.current = true; }
        } finally { pending.current = false; if (mounted.current) setMutating(null); }
    }
    useEffect(() => {
        // The changed tile may leave this filter; if focus was lost with it, move focus to the outcome message.
        if (!loading && focusNotice.current && notice) {
            focusNotice.current = false;
            if (!document.activeElement || document.activeElement === document.body) noticeRef.current?.focus();
        }
    }, [loading, notice, data]);
    const empty: Record<MembershipFilter, { title: string; message: string }> = {
        joined: { title: "You haven't joined a course yet", message: 'Browse the catalogue to find one.' },
        active: { title: 'No active courses', message: 'Courses you are taking appear here.' },
        completed: { title: 'No completed courses yet', message: 'Courses you complete appear here.' },
        left: { title: 'No courses left', message: 'Courses you leave stay here so you can re-enroll.' },
        all: { title: "You haven't joined a course yet", message: 'Browse the catalogue to find one.' },
    };
    return <Page>
        <PageHeader title="My courses" subtitle="Published courses you have joined. Your learning history stays here if you leave a course."
            actions={<Button variant="outlined" onClick={() => retry((value) => value + 1)} startIcon={<PresentationIcon name="refresh" />}>Refresh</Button>} />
        <TableToolbar count={data ? `${data.totalElements} ${data.totalElements === 1 ? 'course' : 'courses'}` : undefined}>
            <SegmentedControl label="Membership status" value={filter} onChange={setFilter}
                options={[{ value: 'joined', label: 'Joined' }, { value: 'active', label: 'Active' }, { value: 'completed', label: 'Completed' }, { value: 'left', label: 'Left' }, { value: 'all', label: 'All' }]} />
        </TableToolbar>
        <Box ref={noticeRef} tabIndex={-1} data-focus-target role={notice?.severity === 'error' ? 'alert' : 'status'} sx={{ '&:empty': { display: 'none' }, mb: notice ? 3 : 0 }}>
            {notice && <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.text}</Alert>}
        </Box>
        {loading && <LoadingView message="Loading your courses…" variant="tiles" count={2} />}
        {error && <ErrorView title="Couldn't load your courses" message={error} onRetry={() => retry((value) => value + 1)} />}
        {!loading && !error && data?.totalElements === 0 && <EmptyView icon="my-courses" title={empty[filter].title} message={empty[filter].message}
            action={<Button component={Link} to="/courses" variant="contained">Browse courses</Button>} />}
        {progressError && <Alert severity="warning" action={<Button onClick={()=>retry(n=>n+1)}>Try again</Button>}>Couldn't load course progress.</Alert>}
        {data && data.content.length > 0 && <Box component="ul" aria-label="Your courses" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 3, mb: 4, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
            {data.content.map((course) => {
                const detailsHref = `/courses/${encodeURIComponent(course.id)}`;
                const href = course.status==='left'?detailsHref:`${detailsHref}/learn`;
                const summary = course.status === 'active' ? progressMap[course.id.toLowerCase()] : undefined;
                return <Box component="li" key={course.id} sx={{ minWidth: 0 }} aria-busy={mutating === course.id || undefined}>
                    <MembershipCourseTile course={course} href={href} onOpen={() => navigate(href)}
                        progress={summary ? <ProgressLine completed={summary.completedLessons} total={summary.totalLessons} percent={summary.progressPercentage} label={`${course.title} progress`} /> : undefined}
                        menu={<MembershipTileMenu title={course.title} status={course.status} detailsHref={detailsHref} onDetails={() => navigate(detailsHref)} disabled={mutating !== null}
                            onLeave={() => setLeaving(course)} onReenroll={() => void changeMembership(course, true)} />} />
                </Box>;
            })}
        </Box>}
        {data && data.totalElements > 0 && <PaginationBar page={page} totalPages={data.totalPages} totalItems={data.totalElements} pageSize={data.size} itemsOnPage={data.content.length} onChange={setPage} noun="courses" nounOne="course" />}
        {mutating && <Typography role="status" className="cm-visually-hidden">Updating membership…</Typography>}
        <ConfirmDialog open={!!leaving} title="Leave course?" message="Your learning history will be preserved. You can re-enroll while the course is published."
            confirmLabel="Leave course" isDestructive busy={mutating !== null} onCancel={() => setLeaving(null)} onConfirm={() => { if (leaving) void changeMembership(leaving, false); }} />
    </Page>;
}
