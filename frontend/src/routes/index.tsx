import { PagedGuidanceGroup } from '../shared/components/PagedGuidanceGroup';
import { roles } from '../app/theme/theme';
import type { GuidanceEntryData } from '../shared/components/GuidanceStack';
import { readMyDeadlines } from '../features/assessment/api/assignmentApi';
import { readMyAssessmentResults } from '../features/assessment/api/quizApi';
import { readMyReplies, readTeachingQuestions } from '../features/interaction/api/discussionApi';
import { readTeachingGrading } from '../features/instructor/grading/api/gradingApi';
import { readTeachingReadiness } from '../features/instructor/skill-graph-editor/api/skillGraphApi';
import type { NotificationDestination } from '../features/interaction/api/notificationApi';
import type { PagedReadOptions, ResourceActivityRow, TeachingAttentionRow } from '../shared/types/apiTypes';
import { NotificationActivity } from '../features/interaction/components/NotificationActivity';
import { notificationHref } from '../features/interaction/components/NotificationItem';
import { LiveReportingDashboardPage } from '../features/admin/reporting-dashboard/pages/ReportingDashboardPage';
import { LiveAuditLogPage } from '../features/admin/reporting-dashboard/pages/AuditLogPage';
import { ProductionUserManagementPage } from '../features/admin/user-management/pages/UserManagementPage';
import { LiveLearnerWorkspace, LiveLearnerInsightsPage, GlobalLearnerDetailPage, CourseLearnersPage } from '../features/instructor/learner-insights/pages/LearnerInsightsPage';
import { LiveLearnerDetailPage } from '../features/instructor/learner-insights/pages/LearnerDetailPage';
import { LiveDiagnosticPage, LiveQuizIntroPage, LiveQuizAttemptPage } from '../features/assessment/pages/QuizAttemptPage';
import { LiveQuizResultPage } from '../features/assessment/pages/QuizResultPage';
import { LiveAttemptHistoryPage } from '../features/assessment/pages/AttemptHistoryPage';
import { ProductionContentReportQueuePage } from '../features/admin/content-reports/pages/ContentReportQueuePage';

import { LiveDiscussion } from '../features/interaction/components/DiscussionPanel';
import { LessonReportAction } from '../features/interaction/components/ReportContentDialog';
import { LiveLessonQaPage } from '../features/instructor/course-management/pages/LessonQaPage';
import { CURRENT_DOC_INSTANCE } from '../features/assessment/hooks/useQuizSummary';
import { LiveCourseLearningPage, type NavigateGuidance } from '../features/learning/pages/CourseLearningPage';
import { LiveLessonPage } from '../features/learning/pages/LessonPage';
import type { LearningReaders } from '../features/learning/hooks/useCourseLearning';
import { b6ReadAdaptiveGuidance, b6ReadMasteryMap } from '../features/mastery/api/masteryApi';
import { getPublishedCourseById } from '../features/catalogue/api/catalogueApi';
import { getCourseProgress } from '../features/learning/api/learningApi';
import { PlacementPrompt } from '../features/mastery/components/PlacementPrompt';
import { LiveMasteryMapPage } from '../features/mastery/pages/MasteryMapPage';
import { observeMasteryAssessmentResult, useMyRecommendations } from '../features/mastery/hooks/useMasteryMap';
import type { MasteryMapReaders } from '../features/mastery/types/masteryTypes';
import { protocolError } from '../shared/types/apiTypes';
import { LiveAssignmentDetailPage } from '../features/assessment/pages/AssignmentDetailPage';
import { LiveCourseAssessmentsPage } from '../features/assessment/pages/CourseAssessmentsPage';
import { ProductionSubmissionListPage } from '../features/instructor/grading/pages/SubmissionListPage';
import { ProductionGradeSubmissionPage } from '../features/instructor/grading/pages/GradeSubmissionPage';
import { ProductionLessonEditorPage } from '../features/instructor/course-management/pages/LessonEditorPage';
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import type { RouteObject } from 'react-router';
import { isDestinationLive, WORKSPACE_ROUTES, ROUTE_PATHS, PUBLIC_SEARCH_PAGES, currentSection, roleNavigation, notificationsAvailable, returnPlace } from './routePaths';
import { NavigationHistoryProvider, useReturnLink } from '../shared/hooks/useNavigationHistory';
import type { WorkspaceHandle } from './routePaths';
import { generatePath, Link, matchRoutes, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useNavigationType, useParams } from 'react-router';
import { Alert, Box, Button, ListItemIcon, MenuItem, Skeleton, Typography } from '@mui/material';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { RegisterPage } from '../features/auth/pages/RegisterPage';
import { ProfilePage } from '../features/auth/pages/ProfilePage';
import { ForgotPasswordRoute } from '../features/auth/pages/ForgotPasswordPage';
import { ResetPasswordRoute } from '../features/auth/pages/ResetPasswordPage';
import { ProtectedRoute } from './guards/ProtectedRoute';
import { useAuth } from '../features/auth/hooks/useAuth';
import { DashboardLayout, Page, ShellNavigationContext, useShellNavigation, useShellNavigationRegistry } from '../layouts/DashboardLayout';
import { AccountMenu, AccountMenuDivider } from '../shared/components/AppHeader';
import { PresentationIcon } from '../shared/components/PresentationIcon';
import { SystemStateView } from '../shared/components/StatusViews';
import { isPlainClick } from '../shared/components/SidebarNav';
import { CourseCataloguePage } from '../features/catalogue/pages/CourseCataloguePage';
import { CourseMembershipActions, MyCoursesPage } from '../features/learning/pages/MyCoursesPage';
import { CourseDetailPage } from '../features/catalogue/pages/CourseDetailPage';
import { LandingPage, LandingRestoringView } from '../features/catalogue/pages/LandingPage';
import { LearnerHome } from '../features/learning/pages/LearnerHomePage';
import { CreateCoursePage, TeachingHomePage } from '../features/instructor/course-management/pages/InstructorCoursesPage';
import { CourseContentTab, CourseEditorFrame, CourseEditorShell, CourseRefreshAlert, CourseSettingsTab } from '../features/instructor/course-management/pages/CourseEditorPage';
import { AssessmentsPage } from '../features/instructor/course-management/pages/QuestionBankPage';
import { QuizEditor } from '../features/instructor/course-management/pages/QuizEditorPage';
import { AssignmentEditor } from '../features/instructor/course-management/pages/AssignmentEditorPage';
import { useCourseEditorContext } from '../features/instructor/course-management/hooks/useCourseEditor';
import { CourseSkillsSection } from '../features/instructor/skill-graph-editor/pages/SkillGraphEditorPage';
import { ProductionAdminCoursesPage } from '../features/admin/course-management/pages/AdminCoursesPage';

import { NotificationBell } from '../features/interaction/components/NotificationBell';
import { LiveNotificationsPage } from '../features/interaction/pages/NotificationsPage';
import { useNotifications } from '../features/interaction/hooks/useNotifications';

import { PageSearchMetadata } from '../shared/components/PageHeader';

export { currentSection } from './routePaths';

// The landing page's example map pulls in the graph library, so it loads on demand.
const ExampleMasteryMap = lazy(() => import('../features/mastery/components/ExampleMasteryMap'));

/**
 * F2 session-ended notice. This only observes that a session present in this document ended
 * without the user signing out here (refresh refused, a current-session 401, or sign-out in
 * another tab), and the sign-in page says so once. A wake-up that the refresh cookie restores
 * clears the notice again.
 */
interface SessionEnd { ended: boolean; dismiss: () => void; signOut: () => void }
const SessionEndContext = createContext<SessionEnd>({ ended: false, dismiss: () => undefined, signOut: () => undefined });
function SessionEndProvider({ children }: { children: ReactNode }) {
    const auth = useAuth(), authenticated = auth.isAuthenticated;
    const [ended, setEnded] = useState(false);
    const was = useRef(authenticated), explicit = useRef(false);
    useEffect(() => {
        if (was.current && !authenticated) { if (!explicit.current) setEnded(true); explicit.current = false; }
        if (authenticated) setEnded(false);
        was.current = authenticated;
    }, [authenticated]);
    const signOut = useCallback(() => { explicit.current = true; auth.logout(); }, [auth]);
    const dismiss = useCallback(() => setEnded(false), []);
    const value = useMemo(() => ({ ended, dismiss, signOut }), [ended, dismiss, signOut]);
    return <SessionEndContext.Provider value={value}>{children}</SessionEndContext.Provider>;
}
function SignIn() {
    const { ended, dismiss } = useContext(SessionEndContext);
    // Latch the notice for this visit and consume it, so it is shown once.
    const [shown, setShown] = useState(ended);
    useEffect(() => { if (ended) { setShown(true); dismiss(); } }, [ended, dismiss]);
    return <LoginPage notice={shown ? <Alert severity="info" role="status">Your session ended. Sign in again to continue.</Alert> : undefined} />;
}

/** Header utilities: account menu for a session, sign-in actions otherwise. Hiding links is not authorization. */
export function SessionNavigation() {
    const auth = useAuth(), navigate = useNavigate(), { signOut } = useContext(SessionEndContext), shell = useShellNavigation();
    // No sign-in actions flash while a reload restores the session from the refresh cookie.
    if (!auth.isAuthenticated && auth.restoring) return null;
    if (auth.isAuthenticated && auth.user) return <AccountMenu userId={auth.user.id} displayName={auth.user.displayName} role={auth.user.role} renderItems={(close) => [
        <MenuItem key="profile" component={Link} to="/profile" onClick={(event: MouseEvent) => {
            close();
            // A plain click asks a mounted editor with unsaved edits first; Cmd/Ctrl-click still opens a new tab.
            if (shell && isPlainClick(event)) { event.preventDefault(); shell.attempt(() => navigate('/profile')); }
        }}><ListItemIcon sx={{ minWidth: 0 }}><PresentationIcon name="user" sx={{ fontSize: 20 }} /></ListItemIcon>Profile</MenuItem>,
        <AccountMenuDivider key="divider" />,
        <MenuItem key="sign-out" onClick={() => { close(); signOut(); navigate('/login', { replace: true }); }}>
            <ListItemIcon sx={{ minWidth: 0 }}><PresentationIcon name="sign-out" sx={{ fontSize: 20 }} /></ListItemIcon>Sign out
        </MenuItem>,
    ]} />;
    return <>
        <Button component={Link} to="/login" variant="text" color="inherit" size="small" sx={{ color: roles.text.onChrome }}>Sign in</Button>
        {/* Below 900 px "Create account" lives in the navigation drawer so the bar never overflows at large text sizes. */}
        <Button component={Link} to="/register" variant="contained" color="onChrome" size="small" sx={{ display: { xs: 'none', md: 'inline-flex' } }}>Create account</Button>
    </>;
}

function Workspace() {
    const auth = useAuth(), navigate = useNavigate(), location = useLocation();
    const role = auth.isAuthenticated ? auth.user?.role : undefined;
    // Keep the header's measurements subscribed across child/query updates in the same role.
    const navItems = useMemo(() => roleNavigation(role).map((item) => ({ ...item, icon: <PresentationIcon name={item.icon} /> })), [role]);
    const focus = matchRoutes(WORKSPACE_ROUTES, location.pathname)?.some(m => m.route.id === 'learner-quiz-attempt') && (role === 'Learner' || auth.restoring);
    const notifications = useNotifications({ enabled: !focus && notificationsAvailable(role), open: currentSection(location.pathname, role) === ROUTE_PATHS.NOTIFICATIONS, routeKey: location.key });
    const brand = auth.isAuthenticated ? auth.startPath : ROUTE_PATHS.HOME;
    // Primary navigation and the home link ask a mounted editor with unsaved edits before leaving (S19).
    const shell = useShellNavigationRegistry();
    if (focus) return <Box component="main" id="main-content" tabIndex={-1} sx={{ minHeight: '100dvh', bgcolor: roles.bg.canvas }}><Outlet /></Box>;
    return <ShellNavigationContext.Provider value={shell}><DashboardLayout navItems={navItems} selectedNavId={currentSection(location.pathname, role)}
        onNavSelect={(path) => shell.attempt(() => navigate(path))}
        headerUtilities={notificationsAvailable(role) ? <NotificationBell unread={notifications.unreadCount ?? 0} href={ROUTE_PATHS.NOTIFICATIONS}
            current={currentSection(location.pathname, role) === ROUTE_PATHS.NOTIFICATIONS} onClick={(event) => { if (isPlainClick(event)) { event.preventDefault(); shell.attempt(() => navigate(ROUTE_PATHS.NOTIFICATIONS)); } }} /> : undefined}
        headerActions={<SessionNavigation />} brandHref={brand} onBrandSelect={() => shell.attempt(() => navigate(auth.isAuthenticated ? auth.consumeReturn() : brand))}
        // Like the header, the drawer shows no sign-in action while the restore runs (F2).
        drawerFooter={auth.isAuthenticated || auth.restoring ? undefined : <Button component={Link} to="/register" variant="contained" color="onChrome" fullWidth>Create account</Button>}>
        <Outlet context={notifications} />
    </DashboardLayout></ShellNavigationContext.Provider>;
}
function RouteFocus() {
    const location = useLocation(), { pathname, key } = location, navigationType = useNavigationType(), auth = useAuth();
    const previousLocation = useRef(location);
    const previousFocusDestination = useRef<{ pathname: string; discussion: boolean } | null>(null);
    const focusDiscussion = location.hash === '#discussion';
    const latest = useRef(auth);
    latest.current = auth;
    const pending = useRef<{ cancel: () => void; ready: () => void } | null>(null);
    // Only the attempt page's internal identity resolution carries an existing intent.
    // User query changes, history restoration and stale/session-replaced markers still cancel it.
    useLayoutEffect(() => {
        const previous = previousLocation.current, resolution = location.state?.quizAttemptResolution;
        const before = new URLSearchParams(previous.search), after = new URLSearchParams(location.search);
        const id = after.get('attemptId');
        if (id) before.set('attemptId', id);
        const internalResolution = navigationType === 'REPLACE' && resolution?.fromKey === previous.key
            && resolution?.generation === auth.generation && previous.pathname === pathname && previous.hash === location.hash
            && matchRoutes(WORKSPACE_ROUTES, pathname)?.some(m => m.route.id === 'learner-quiz-attempt')
            && !new URLSearchParams(previous.search).has('attemptId') && !!id && before.toString() === after.toString();
        if (!internalResolution) pending.current?.cancel();
        previousLocation.current = location;
    }, [key]);
    useLayoutEffect(() => {
        // Same-page fragments keep native landmark focus. Only discussion entry owns a new intent.
        const previous = previousFocusDestination.current;
        previousFocusDestination.current = { pathname, discussion: focusDiscussion };
        if (previous?.pathname === pathname && previous.discussion && !focusDiscussion) return;
        const main = document.querySelector('main');
        if (!main) return;
        let generation = latest.current.generation;
        let awaitingRestore = !latest.current.isAuthenticated && latest.current.restoring;
        let active = true;
        let observer: MutationObserver | undefined;
        let observedMain = main;
        const cancel = () => {
            if (!active) return;
            active = false;
            observer?.disconnect();
            for (const event of ['pointerdown', 'keydown', 'input', 'focusin'] as const) document.removeEventListener(event, cancel, true);
            window.removeEventListener('blur', cancel);
            document.removeEventListener('visibilitychange', cancel);
            if (pending.current?.cancel === cancel) pending.current = null;
        };
        const ready = () => {
            if (!active) return;
            const current = latest.current;
            // A load-time restore may supply this navigation's first session. A replacement of an
            // installed session cancels its intent; it must never focus a discarded session's view.
            if (awaitingRestore) {
                if (current.restoring) return;
                awaitingRestore = false;
                generation = current.generation;
            } else if (current.generation !== generation) { cancel(); return; }
            const currentMain = document.querySelector('main');
            // Restoration can replace the pending Focus shell with a wrong-role workspace.
            // Keep this navigation's existing intent and cancellation rules on its actual main.
            if (currentMain && currentMain !== observedMain && observer) {
                observer.disconnect(); observer.observe(currentMain, { childList: true, subtree: true }); observedMain = currentMain;
            }
            const heading = currentMain?.querySelector<HTMLElement>('h1');
            if (!heading || !currentMain?.isConnected || document.visibilityState === 'hidden') return;
            cancel();
            const target = focusDiscussion ? currentMain.querySelector<HTMLElement>('#discussion') ?? heading : heading;
            target.tabIndex = -1;
            // The heading takes focus where the page is (top for a new page, the restored position on Back and
            // Forward); only the discussion fragment scrolls to its target.
            target.focus({ preventScroll: !focusDiscussion });
        };
        pending.current = { cancel, ready };
        // Listeners begin after the navigation's initiating event. Any subsequent interaction,
        // including a dialog taking focus, wins over a delayed heading.
        for (const event of ['pointerdown', 'keydown', 'input', 'focusin'] as const) document.addEventListener(event, cancel, true);
        window.addEventListener('blur', cancel);
        document.addEventListener('visibilitychange', cancel);
        ready();
        if (active) {
            // Only the pending route's main subtree, only until its first heading or cancellation.
            observer = new MutationObserver(ready);
            observer.observe(main, { childList: true, subtree: true });
        }
        return cancel;
    }, [pathname, focusDiscussion]);
    useLayoutEffect(() => { pending.current?.ready(); }, [auth.generation, auth.restoring]);
    return null;
}
function Catalogue() {
    const navigate = useNavigate();
    return <CourseCataloguePage onSelectCourse={(id) => navigate(`/courses/${encodeURIComponent(id)}`)} />;
}
function CourseDetail() {
    const { courseId } = useParams(), auth = useAuth();
    // "Back to catalogue" is a history step when the reader came from the catalogue, so its search, page and scroll
    // return; the header's back link is contextual (My courses, Home or the course workspace also open this page).
    const back = useReturnLink({ label: 'Catalogue', href: ROUTE_PATHS.COURSES });
    return <CourseDetailPage key={courseId} courseId={courseId!} onBack={() => back?.go?.()} membershipActions={<CourseMembershipActions key={`${courseId}:${auth.generation}`} courseId={courseId!} />} />;
}
/** In-app links (authored Markdown) open in the application only for a workspace route; anything else loads natively. */
const isWorkspacePath = (pathname: string) => !!matchRoutes(WORKSPACE_ROUTES, pathname);
/** CT16 F1: route owner composes the existing catalogue and mastery clients. */
function LearningRoute({lesson=false}:{lesson?:boolean}) {
    const {courseId,lessonId}=useParams(), auth=useAuth(), location=useLocation(), navigate=useNavigate();
    const learnerId = auth.user!.id, sessionGeneration = auth.generation;
    const readers=useMemo<LearningReaders>(()=>({
        readCourse:getPublishedCourseById,
        readProjection:async (id,options)=>{
            const [map,guidance]=await Promise.all([b6ReadMasteryMap(id,learnerId,options),b6ReadAdaptiveGuidance(id,options)]);
            const known=new Set(map.skills.map(s=>s.id.toLowerCase()));
            if(map.adaptiveEnabled!==guidance.adaptiveEnabled || guidance.lessons.some(l=>l.unmasteredPrerequisiteSkillIds.some(s=>!known.has(s.toLowerCase()) || map.skills.find(skill=>skill.id.toLowerCase()===s.toLowerCase())?.state==='mastered'))
                || guidance.placementOffered && map.skills.some(s=>s.latestAssessedAt!==null))throw protocolError();
            const r=guidance.currentRecommendation;
            return {adaptiveEnabled:guidance.adaptiveEnabled,placementOffered:guidance.placementOffered,
                recommendation:r?{kind:r.type,lessonId:r.targetLessonId,reason:r.reason,recommendedAt:r.recommendedAt,targetCompleted:r.targetCompleted}:null,
                skills:map.skills,lessons:guidance.lessons};
        },
    }),[learnerId]);
    const key=`${courseId}:${lessonId??''}:${sessionGeneration}:${location.key}`;
    // Only same-document practice activation carries hints. History and the summary remain authoritative.
    const navigateGuidance: NavigateGuidance = (href, practice) => {
        if (!auth.isCurrent(sessionGeneration)) return;
        if (!practice) return void navigate(href);
        void navigate(href, { state: {
            docInstance: CURRENT_DOC_INSTANCE, sessionGeneration, userId: learnerId,
            courseId, quizId: practice.quizId, provisionalTitle: practice.quizTitle, difficulty: practice.difficulty,
        } });
    };
    return lesson?<LiveLessonPage key={key} navigateGuidance={navigateGuidance} activity={<LearnerResourceActivity courseId={courseId!} />} courseId={courseId!} lessonId={lessonId!} readers={readers}
        discussion={admitted => <LiveDiscussion key={key} courseId={courseId!} lessonId={admitted.id} lessonTitle={admitted.title} />}
        reportAction={<LessonReportAction key={key} courseId={courseId!} lessonId={lessonId!} />}/>:<LiveCourseLearningPage key={key} navigateGuidance={navigateGuidance} activity={<LearnerResourceActivity courseId={courseId!} />} courseId={courseId!} readers={readers}
        renderPlacement={(skipHref,onSkip)=>{const href=`/courses/${encodeURIComponent(courseId!)}/diagnostic`;
            return isDestinationLive(href,'Learner')?<PlacementPrompt startHref={href} skipHref={skipHref} onStart={()=>void navigate(href)} onSkip={onSkip}/>:null;}}/>;
}
/** CT16 F1: the S14 route composes the catalogue (lesson titles) and learning (lesson status) clients. */
const masteryReaders: MasteryMapReaders = { readCourse: getPublishedCourseById, readProgress: getCourseProgress };
/** Same-page query/history changes preserve Updated markers; leaving the map or changing owner clears them. */
function MasteryRoute() {
    const { courseId = '' } = useParams(), auth = useAuth();
    return <LiveMasteryMapPage key={`${auth.generation}|${auth.user?.id}|${courseId}`} courseId={courseId} readers={masteryReaders} />;
}
/** S9 (FE09 bounded slice): server-chosen placement Quiz from CT33 guidance; attempts reuse the FE10 lifecycle. */
function DiagnosticRoute() {
    const { courseId = '' } = useParams(), auth = useAuth(), location = useLocation();
    return <LiveDiagnosticPage key={`${auth.generation}|${courseId}|${location.key}`} courseId={courseId} readGuidance={b6ReadAdaptiveGuidance} />;
}
/** Consume only after commit, so a render (including StrictMode) cannot discard the one-use return. */
function StartPage() {
    const auth = useAuth(), navigate = useNavigate();
    const redirected = useRef(false);
    useLayoutEffect(() => {
        if (!auth.isAuthenticated || redirected.current) return;
        redirected.current = true;
        void navigate(auth.consumeReturn(), { replace: true });
    }, [auth, navigate]);
    return null;
}
/** `/`: the public landing page; a signed-in visitor goes to their start page instead. */
function Landing() {
    const auth = useAuth();
    if (auth.isAuthenticated) return <StartPage />;
    // The landing shell keeps its Theme button while the restore runs (D9-1; FE34 with FE03).
    if (auth.restoring) return <LandingRestoringView />;
    return <LandingPage exampleMap={<Suspense fallback={
        <Box role="status" aria-label="Loading the example map" sx={{ minHeight: 360 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Loading the example map…</Typography>
            <Skeleton variant="rounded" height={300} />
        </Box>
    }><ExampleMasteryMap /></Suspense>} />;
}
function NotFound() {
    return <Page><SystemStateView icon="search" title="Page not found" message="Check the address, or continue from the catalogue."
        actions={<Button component={Link} to="/courses" variant="contained">Browse courses</Button>} /></Page>;
}

/**
 * Course-scoped Instructor authoring views inside `CourseEditorShell` (`D12-3`):
 * `getOwnedCourse` and `getOwnedSkillGraph` are held once by the shell and shared across tabs and editors.
 */
function CourseAssessmentsTab() {
    const { courseId, skills, course } = useCourseEditorContext()!;
    return <AssessmentsPage key={courseId} courseId={courseId} skills={skills} headingLevel="h2" courseContext={course} />;
}
function CourseQuizEditor() {
    const { quizId } = useParams();
    const { courseId, skills } = useCourseEditorContext()!;
    return <Page width="form"><QuizEditor key={`${courseId}:${quizId}`} courseId={courseId} quizId={quizId!} skills={skills} /></Page>;
}
function CourseAssignmentEditor() {
    const { assignmentId } = useParams();
    const { courseId, course } = useCourseEditorContext()!;
    return <Page width="form"><CourseRefreshAlert course={course} /><AssignmentEditor key={`${courseId}:${assignmentId}`} courseId={courseId} assignmentId={assignmentId!} courseContext={course} /></Page>;
}

function CourseLearnerDetail() {
    const { learnerId } = useParams();
    const { courseId, course } = useCourseEditorContext()!;
    return <LiveLearnerDetailPage key={`${courseId}:${learnerId}`} courseId={courseId} learnerId={learnerId!} course={course} />;
}

/** The isolated design preview's route (CT14, CT16). */
export const PREVIEW_PATH = '/preview';
/**
 * Whether `<AppRouter>` renders the design preview at `pathname`. It asks React Router itself, with the same
 * route path, so it accepts exactly what the route does: any letter case, trailing slashes and percent-encoded
 * characters (the router decodes each segment and keeps a malformed one as typed, which then matches nothing).
 */
export const isPreviewPath = (pathname: string) => matchRoutes([{ path: PREVIEW_PATH }], pathname) !== null;

/** Screen owners reuse native pathless role groups; unmatched descendants still reach NotFound. */
function workspaceRouteElements(routes: RouteObject[], elements: Record<string, ReactNode>): ReactNode {
    return routes.map(({ id, path, index, children, handle }) => {
        if (!id || (!children && !(id in elements))) throw new Error(`Missing delivered workspace screen: ${id}`);
        const policy = handle as WorkspaceHandle | undefined;
        const screen = elements[id] ?? <Outlet />;
        const element = policy?.protected || policy?.roles
            ? <ProtectedRoute roles={policy.roles}>{screen}</ProtectedRoute> : screen;
        return index ? <Route key={id} index element={element} />
            : <Route key={id} path={path} element={element}>{children && workspaceRouteElements(children, elements)}</Route>;
    });
}

/** Route/session/query ownership remounts the exact attempt and never carries local state across identities. */
function QuizRoute({ screen }: { screen: 'intro' | 'attempt' | 'history' | 'result' }) {
    const { courseId = '', quizId = '', attemptId = '' } = useParams(), auth = useAuth(), location = useLocation();
    const key = `${auth.generation}|${courseId}|${quizId}|${attemptId}|${location.key}`;
    if (screen === 'intro') return <LiveQuizIntroPage key={key} courseId={courseId} quizId={quizId} />;
    if (screen === 'attempt') return <LiveQuizAttemptPage key={key} courseId={courseId} quizId={quizId} />;
    if (screen === 'history') return <LiveAttemptHistoryPage key={key} courseId={courseId} quizId={quizId} />;
    return <LiveQuizResultPage key={key} courseId={courseId} attemptId={attemptId} readGuidance={b6ReadAdaptiveGuidance}
        onResultRead={() => { if (auth.user && auth.isCurrent(auth.generation)) observeMasteryAssessmentResult(auth.generation, auth.user.id, courseId); }} />;
}
const UP_NEXT_GROUPS = [
    { title: 'Deadlines', read: readMyDeadlines },
    { title: 'Results', read: readMyAssessmentResults },
    { title: 'Replies', read: readMyReplies },
] as const;

/** Up next resource rows reuse the notification destination policy for their links. */
function resourceDestination(row: ResourceActivityRow): NotificationDestination {
    if (row.kind === 'QUIZ_RESULT') return { kind: 'QUIZ_RESULT', courseId: row.courseId, resourceId: row.resourceId, quizId: row.quizId! };
    return { kind: row.kind === 'REPLY' ? 'DISCUSSION' : 'ASSIGNMENT', courseId: row.courseId, resourceId: row.resourceId };
}

/** CT16-UP-NEXT-RESOURCES: feature-owned resource reads composed by the route; no notification state. */
function LearnerResourceActivity({ courseId }: { courseId?: string }) {
    const { generation, isCurrent: isSession } = useAuth(), location = useLocation(), navigate = useNavigate();
    const isCurrent = useCallback(() => isSession(generation), [isSession, generation]);
    const groups = useMemo(() => UP_NEXT_GROUPS.map(group => ({ title: group.title,
        read: (page: number, options: PagedReadOptions) => group.read(courseId, page, options) })), [courseId]);
    const entry = useCallback((row: ResourceActivityRow): GuidanceEntryData | null => {
        const href = notificationHref(resourceDestination(row), 'Learner');
        if (!href) return null;
        const result = row.kind === 'QUIZ_RESULT' || row.kind === 'ASSIGNMENT_RESULT';
        return { id: `${row.kind}|${row.id}`, group: row.kind === 'DEADLINE' ? 'Deadlines' : result ? 'Results' : 'Replies', tone: row.kind === 'DEADLINE' ? 'butter' : result ? 'mint' : 'sky',
            icon: row.kind === 'DEADLINE' ? 'clock' : result ? 'check-circle' : 'message',
            type: row.kind === 'DEADLINE' ? 'Deadline' : result ? 'Result available' : 'Discussion reply',
            title: row.title, context: row.courseTitle, dateTime: row.occurredAt,
            meta: `${row.kind === 'DEADLINE' ? 'Due ' : ''}${new Date(row.occurredAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`,
            body: row.scorePercentage === null && !row.body ? null : <>{row.scorePercentage !== null && <Typography sx={{ fontWeight: 600, color: roles.text.primary, fontVariantNumeric: 'tabular-nums' }}>Score: {row.scorePercentage}%</Typography>}
                {row.body && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{row.body}</Typography>}</>,
            action: { label: row.kind === 'DEADLINE' ? 'Open assignment' : result ? 'View result' : 'Open discussion', href, onClick: () => { void navigate(href); } } };
    }, [navigate]);
    return <Box data-resource-up-next>{groups.map(group => <PagedGuidanceGroup key={group.title} title={group.title} identity={`${generation}|${location.key}|${courseId ?? ''}`}
        read={group.read} entry={entry} isCurrent={isCurrent} allRowsEligible />)}</Box>;
}

const ATTENTION_GROUPS: {
    title: string; label: string; read: typeof readTeachingGrading; href: (row: TeachingAttentionRow) => string;
    allRowsEligible: boolean;
    view: (row: TeachingAttentionRow) => Pick<GuidanceEntryData, 'tone' | 'icon' | 'type' | 'body'> | null;
}[] = [
    { title: 'Ungraded submissions', label: 'Open grading', read: readTeachingGrading, allRowsEligible: true,
        href: row => `${ROUTE_PATHS.TEACH_GRADING}?${new URLSearchParams({ courseId: row.courseId })}`,
        view: row => ({ tone: 'butter', icon: 'assignment', type: 'Ungraded submissions', body: <Typography>{row.count} waiting</Typography> }) },
    { title: 'Unanswered questions', label: 'Open questions', read: readTeachingQuestions, allRowsEligible: true,
        href: row => generatePath(ROUTE_PATHS.TEACH_QA, { courseId: row.courseId }),
        view: row => ({ tone: 'sky', icon: 'message', type: 'Unanswered questions', body: <Typography>{row.count} awaiting your reply</Typography> }) },
    { title: 'Adaptive readiness', label: 'Review readiness', read: readTeachingReadiness, allRowsEligible: false,
        href: row => generatePath(ROUTE_PATHS.TEACH_COURSE_SKILLS, { courseId: row.courseId }),
        view: row => row.problems?.length ? { tone: 'lilac', icon: 'route', type: 'Adaptive mode not ready',
            body: <Box sx={{ display: 'grid', gap: 1 }}>{row.problems.map(problem => <Typography variant="body2" key={problem}>{problem}</Typography>)}</Box> } : null },
];

/** CT16-TEACHING-ATTENTION: owned-Course projections plus historical task updates. */
function TeachingAttention() {
    const { generation, isCurrent: isSession } = useAuth(), navigate = useNavigate();
    const isCurrent = useCallback(() => isSession(generation), [isSession, generation]);
    const entries = useMemo(() => ATTENTION_GROUPS.map(group => (row: TeachingAttentionRow): GuidanceEntryData | null => {
        const view = group.view(row);
        if (!view) return null;
        const href = group.href(row);
        return { id: row.courseId, group: group.title, title: row.courseTitle, ...view, action: { label: group.label, href, onClick: () => { void navigate(href); } } };
    }), [navigate]);
    return <Box component="section" aria-label="Needs attention"><Typography variant="h2">Needs attention</Typography>
        {ATTENTION_GROUPS.map((group, index) => <PagedGuidanceGroup key={group.title} title={group.title} identity={String(generation)} read={group.read}
            entry={entries[index]} isCurrent={isCurrent} allRowsEligible={group.allRowsEligible} emptyText="No items need attention." />)}
        <NotificationActivity title="Task updates" />
    </Box>;
}

/** CT16 F1: only the route composes Mastery's learner read into Learning. */
export function LearnerHomeRoute() {
    const recommendations = useMyRecommendations(), navigate = useNavigate();
    const guidance = recommendations.data?.content.flatMap(row => {
        const rec = row.recommendation;
        if (!rec) return [];
        const href = `/courses/${encodeURIComponent(row.courseId)}/lessons/${encodeURIComponent(rec.targetLessonId)}`;
        return [{ id: row.courseId, group: 'Recommendations', tone: 'lilac' as const, icon: 'route' as const, type: rec.type === 'remedial' ? 'Remedial' : 'Continue',
            title: row.targetLessonTitle ?? undefined, context: row.courseTitle, dateTime: rec.recommendedAt,
            meta: new Date(rec.recommendedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
            body: <><Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{rec.reason}</Typography>
                {rec.targetCompleted && <Typography variant="body2">You've completed this lesson. Reviewing it again is still recommended.</Typography>}</>,
            action: { label: 'Open lesson', href, onClick: () => navigate(href) } }];
    });
    return <LearnerHome activity={<LearnerResourceActivity />} guidance={guidance} guidanceState={{ loading: recommendations.loading,
        error: recommendations.error ? 'Recommendations could not be loaded. Please try again.' : null, onRetry: recommendations.retry }}
        guidancePaging={recommendations.paging} />;
}

/** Course detail owns its metadata from the decoded published response, including error cleanup. */
function RouteSearchMetadata() {
    const { pathname } = useLocation();
    const leaf = matchRoutes(WORKSPACE_ROUTES, pathname)?.at(-1)?.route.id;
    if (leaf === 'course-detail') return null;
    const page = PUBLIC_SEARCH_PAGES.find(page => !!matchRoutes([{ path: page.path }], pathname));
    return <PageSearchMetadata title={page?.title ?? 'CodeMastery'} description={page?.description} path={page?.path} indexable={!!page} />;
}

/** Public catalogue routes share the current Auth/Profile workspace. */
export function AppRouter({ catalogue, preview }: { catalogue?: ReactNode; preview?: ReactNode }) {
    const auth = useAuth();
    // Bind the one production route tree to real screens. No preview or placeholder enters this map.
    const elements: Record<string, ReactNode> = {
        catalogue: catalogue ?? <Outlet />,
        'catalogue-index': <Catalogue />,
        'course-detail': <CourseDetail />,
        'learner-home': <LearnerHomeRoute key={`${auth.generation}|${auth.user?.id}`} />,
        'my-courses': <MyCoursesPage key={auth.generation} />,
        'learner-course': <LearningRoute />,
        'learner-lesson': <LearningRoute lesson />,
        'learner-diagnostic': <DiagnosticRoute />,
        'learner-mastery': <MasteryRoute />,
        'learner-assessments': <LiveCourseAssessmentsPage key={auth.generation} />,
        'learner-quiz': <QuizRoute screen="intro" />,
        'learner-quiz-attempt': <QuizRoute screen="attempt" />,
        'learner-quiz-history': <QuizRoute screen="history" />,
        'learner-quiz-result': <QuizRoute screen="result" />,
        'learner-assignment': <LiveAssignmentDetailPage key={auth.generation} />,
        'admin-overview': <LiveReportingDashboardPage key={auth.generation} />,
        'admin-audit': <LiveAuditLogPage key={auth.generation} />,
        'admin-reports': <ProductionContentReportQueuePage key={auth.generation} />,
        'admin-users': <ProductionUserManagementPage key={auth.generation} />,
        profile: <ProfilePage />,
        'admin-courses': <ProductionAdminCoursesPage key={auth.generation} />,
        notifications: <LiveNotificationsPage key={auth.generation} />,
        teaching: <TeachingHomePage key={auth.generation} attention={<TeachingAttention />} />,
        grading: <ProductionSubmissionListPage key={auth.generation} />,
        'grade-submission': <ProductionGradeSubmissionPage key={auth.generation} />,
        'insight-workspace': <LiveLearnerWorkspace key={auth.generation} />,
        'insight-entry': <LiveLearnerInsightsPage />,
        'insight-course': <LiveLearnerInsightsPage />,
        'insight-learner': <GlobalLearnerDetailPage />,
        'course-learners': <CourseLearnersPage />,
        'course-learner': <CourseLearnerDetail />,
        'create-course': <CreateCoursePage key={auth.generation} />,
        'course-editor': <CourseEditorShell key={auth.generation} />,
        'course-frame': <CourseEditorFrame />,
        'course-content-index': <CourseContentTab />,
        'course-content': <CourseContentTab />,
        'course-skills': <CourseSkillsSection />,
        'course-qa': <LiveLessonQaPage />,
        'course-assessments': <CourseAssessmentsTab />,
        'course-settings': <CourseSettingsTab />,
        'course-lesson': <ProductionLessonEditorPage />,
        'course-quiz': <CourseQuizEditor />,
        'course-assignment': <CourseAssignmentEditor />,
    };
    const role = auth.isAuthenticated ? auth.user?.role : undefined;
    const generation = auth.generation, userId = auth.user?.id;
    const describe = useCallback((pathname: string) => returnPlace(pathname, role), [role]);
    return <SessionEndProvider><NavigationHistoryProvider scope={`${generation}|${userId ?? ''}|${role ?? ''}`} sessionSignal={auth.sessionSignal}
        sessionCurrent={() => auth.generation === generation && auth.user?.id === userId && auth.user?.role === role} describe={describe} routable={isWorkspacePath}><RouteSearchMetadata /><Routes>
        <Route path="/" element={<Landing />} />
        <Route path={PREVIEW_PATH} element={preview ?? <Navigate to="/courses" replace />} />
        <Route path="/login" element={<SignIn />} />
        <Route path="/register" element={<RegisterPage />} />
        {/* FE06 recovery (CT16.routes, anonymous; CT02). Delivery stays inactive until a deployment binds SMTP. */}
        <Route path="/forgot-password" element={<ForgotPasswordRoute />} />
        <Route path="/reset-password" element={<ResetPasswordRoute />} />
        <Route element={<Workspace />}>
            {workspaceRouteElements(WORKSPACE_ROUTES, elements)}
            <Route path="*" element={<NotFound />} />
        </Route>
    </Routes><RouteFocus /></NavigationHistoryProvider></SessionEndProvider>;
}
