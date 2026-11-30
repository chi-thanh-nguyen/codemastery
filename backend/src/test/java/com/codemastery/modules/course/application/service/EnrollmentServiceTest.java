package com.codemastery.modules.course.application.service;

import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.auth.application.service.UserAccountService.CurrentIdentity;
import com.codemastery.modules.auth.application.service.UserAccountService.IdentityRole;
import com.codemastery.modules.course.domain.model.Enrollment;
import com.codemastery.modules.course.domain.model.EnrollmentStatus;
import com.codemastery.modules.course.domain.repository.EnrollmentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import java.util.Optional;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EnrollmentServiceTest {
    @Mock EnrollmentRepository repository;
    @Mock UserAccountService identities;
    @Mock CourseAccessService access;
    EnrollmentService service;
    private final UUID actor = UUID.randomUUID(), course = UUID.randomUUID(), row = UUID.randomUUID(), resume = UUID.randomUUID();
    @BeforeEach void setup() { service = new EnrollmentService(repository, identities, access); }
    private void learner() { when(identities.requireCurrentIdentity()).thenReturn(new CurrentIdentity(actor, IdentityRole.LEARNER)); }
    @Test void authenticationFailurePrecedesPersistence() {
        when(identities.requireCurrentIdentity()).thenThrow(new BadCredentialsException("Authentication failed"));
        assertThrows(BadCredentialsException.class, () -> service.enroll(course)); verifyNoInteractions(repository, access);
    }
    @ParameterizedTest @EnumSource(value = IdentityRole.class, names = {"INSTRUCTOR", "ADMINISTRATOR"})
    void applicationEnforcesLearnerIndependentlyOfRest(IdentityRole role) {
        when(identities.requireCurrentIdentity()).thenReturn(new CurrentIdentity(actor, role));
        assertThrows(AccessDeniedException.class, () -> service.enroll(course));
        assertThrows(AccessDeniedException.class, () -> service.leave(course));
        assertThrows(AccessDeniedException.class, () -> service.membership(course));
        assertThrows(AccessDeniedException.class, () -> service.myCourses(0,20,"joined")); verifyNoInteractions(repository, access);
    }
    @Test void hiddenOrMissingCourseDoesNotLookUpOrWriteMembership() {
        learner(); when(repository.lockPublishedCourse(course)).thenReturn(false);
        assertThrows(ResourceNotFoundException.class, () -> service.enroll(course)); verify(repository).lockPublishedCourse(course); verifyNoMoreInteractions(repository);
    }
    @ParameterizedTest @EnumSource(EnrollmentStatus.class)
    void joinOnlyReactivatesLeftAndNeverReplacesExistingIdentityOrResume(EnrollmentStatus status) {
        learner(); when(repository.lockPublishedCourse(course)).thenReturn(true);
        when(repository.find(actor, course)).thenReturn(Optional.of(new Enrollment(row, actor, course, status, resume)));
        assertEquals(status == EnrollmentStatus.LEFT ? "active" : status.getStatus(), service.enroll(course).status());
        if (status == EnrollmentStatus.LEFT) verify(repository).updateStatus(row, EnrollmentStatus.ACTIVE);
        else verify(repository, never()).updateStatus(any(), any());
        verify(repository, never()).insert(any());
    }
    @Test void repeatedLeaveOfAbsentMembershipDoesNotCreateHistory() {
        learner(); when(repository.lockPublishedCourse(course)).thenReturn(true); when(repository.find(actor, course)).thenReturn(Optional.empty());
        assertEquals("none", service.leave(course).status()); verify(repository, never()).insert(any()); verify(repository, never()).updateStatus(any(),any());
    }
    @ParameterizedTest @EnumSource(EnrollmentStatus.class)
    void ownerNamesIncludeHistoricalMembershipAndFilterNonmembers(EnrollmentStatus status) {
        UUID stranger = UUID.randomUUID();
        when(repository.find(stranger, course)).thenReturn(Optional.empty());
        when(repository.find(actor, course)).thenReturn(Optional.of(new Enrollment(row, actor, course, status, resume)));
        when(identities.learnerDisplayNames(java.util.Set.of(actor))).thenReturn(java.util.Map.of(actor, "Stored name"));
        assertEquals(java.util.Map.of(actor, "Stored name"), service.learnerDisplayNames(course, java.util.Set.of(actor, stranger)));
        var ordered = inOrder(access, repository, identities);
        ordered.verify(access).requireCourseOwnership(course);
        verify(identities).learnerDisplayNames(java.util.Set.of(actor));
        verify(identities, never()).learnerDisplayNames(java.util.Set.of(stranger));
    }
    @Test void namesEnforceOwnershipBeforeLookupAndBoundThePage() {
        doThrow(new AccessDeniedException("Access denied")).when(access).requireCourseOwnership(course);
        assertThrows(AccessDeniedException.class, () -> service.learnerDisplayNames(course, java.util.Set.of(actor)));
        verifyNoInteractions(repository, identities);
        reset(access);
        var ids = java.util.stream.IntStream.range(0, 101).mapToObj(i -> UUID.randomUUID()).collect(java.util.stream.Collectors.toSet());
        assertThrows(IllegalArgumentException.class, () -> service.learnerDisplayNames(course, ids));
        assertEquals(java.util.Map.of(), service.learnerDisplayNames(course, java.util.Set.of()));
        verifyNoInteractions(repository, identities);
    }
    // CO16 / CT13.reads (ADR012 §13): actorless Course-owned enrolment and completion figures.
    private static EnrollmentRepository.EnrollmentMetricsRow metricsRow(UUID id, String title, String visibility, long active, long completed, long left, long done) {
        return new EnrollmentRepository.EnrollmentMetricsRow(id, title, visibility, active, completed, left, done);
    }
    @Test void enrollmentMetricsPageMapsCountsAndJoinedLearnersWithoutIdentityOrWrites() {
        UUID hidden = UUID.randomUUID(), published = UUID.randomUUID(), a = UUID.randomUUID(), b = UUID.randomUUID(), c = UUID.randomUUID();
        var pageable = org.springframework.data.domain.PageRequest.of(1, 2);
        when(repository.enrollmentMetrics(pageable)).thenReturn(new org.springframework.data.domain.PageImpl<>(java.util.List.of(
                metricsRow(hidden, "Alpha", "hidden", 1, 1, 4, 1), metricsRow(published, "Beta", "published", 0, 0, 2, 0)), pageable, 5));
        when(repository.joinedLearnerIds(java.util.List.of(hidden, published))).thenReturn(java.util.Map.of(hidden, java.util.Set.of(a, b)));
        var page = service.readEnrollmentMetrics(1, 2);
        assertEquals(1, page.page()); assertEquals(2, page.size()); assertEquals(5, page.totalElements()); assertEquals(3, page.totalPages());
        assertEquals(new EnrollmentService.CourseEnrollmentMetrics(hidden, "Alpha", "hidden", 1, 1, 4, 1, java.util.Set.of(a, b)), page.content().get(0));
        assertEquals(new EnrollmentService.CourseEnrollmentMetrics(published, "Beta", "published", 0, 0, 2, 0, java.util.Set.of()), page.content().get(1));
        assertThrows(UnsupportedOperationException.class, () -> page.content().get(0).joinedLearnerIds().add(c));
        verify(repository).enrollmentMetrics(pageable); verify(repository).joinedLearnerIds(java.util.List.of(hidden, published));
        verifyNoMoreInteractions(repository); verifyNoInteractions(identities, access);
    }
    @Test void enrollmentMetricsForOneCourseIsEmptyWhenMissingAndMapsWhenPresent() {
        UUID a = UUID.randomUUID();
        when(repository.enrollmentMetrics(course)).thenReturn(Optional.empty());
        assertEquals(Optional.empty(), service.readEnrollmentMetrics(course));
        verify(repository, never()).joinedLearnerIds(any());
        when(repository.enrollmentMetrics(course)).thenReturn(Optional.of(metricsRow(course, "Alpha", "published", 1, 0, 3, 0)));
        when(repository.joinedLearnerIds(java.util.List.of(course))).thenReturn(java.util.Map.of(course, java.util.Set.of(a)));
        assertEquals(Optional.of(new EnrollmentService.CourseEnrollmentMetrics(course, "Alpha", "published", 1, 0, 3, 0, java.util.Set.of(a))),
                service.readEnrollmentMetrics(course));
        verifyNoInteractions(identities, access);
    }
    @ParameterizedTest @org.junit.jupiter.params.provider.CsvSource({"-1,20", "0,0", "0,101"})
    void enrollmentMetricsRejectsInvalidPagingBeforeAnyRead(int page, int size) {
        assertThrows(com.codemastery.common.exception.BusinessRuleException.class, () -> service.readEnrollmentMetrics(page, size));
        verifyNoInteractions(repository, identities, access);
    }
    @Test void enrollmentMetricsRejectsANullCourseAndAnInconsistentSnapshot() {
        assertThrows(IllegalArgumentException.class, () -> service.readEnrollmentMetrics((UUID) null));
        when(repository.enrollmentMetrics(course)).thenReturn(Optional.of(metricsRow(course, "Alpha", "published", 2, 0, 0, 0)));
        when(repository.joinedLearnerIds(java.util.List.of(course))).thenReturn(java.util.Map.of(course, java.util.Set.of(UUID.randomUUID())));
        assertThrows(IllegalStateException.class, () -> service.readEnrollmentMetrics(course));
    }
    @Test void enrollmentMetricsReadsAreMandatoryReadOnlyParticipantsOfTheCallerTransaction() throws Exception {
        for (var signature : java.util.List.of(new Class<?>[]{int.class, int.class}, new Class<?>[]{UUID.class})) {
            var transactional = EnrollmentService.class.getMethod("readEnrollmentMetrics", signature)
                    .getAnnotation(org.springframework.transaction.annotation.Transactional.class);
            assertTrue(transactional.readOnly());
            assertEquals(org.springframework.transaction.annotation.Propagation.MANDATORY, transactional.propagation());
        }
    }
    @Test void joinedLearnerIdsReturnsAnImmutableSetReadFromTheRepositoryOnly() {
        UUID a = UUID.randomUUID(), b = UUID.randomUUID();
        when(repository.joinedLearnerIds(java.util.List.of(course))).thenReturn(java.util.Map.of(course, java.util.Set.of(a, b)));
        var ids = service.joinedLearnerIds(course);
        assertEquals(java.util.Set.of(a, b), ids);
        assertThrows(UnsupportedOperationException.class, () -> ids.add(UUID.randomUUID()));
        verify(repository).joinedLearnerIds(java.util.List.of(course)); verifyNoMoreInteractions(repository); verifyNoInteractions(identities, access);
    }
    @Test void joinedLearnerIdsIsEmptyForAMissingCourseAndRejectsANullId() {
        when(repository.joinedLearnerIds(java.util.List.of(course))).thenReturn(java.util.Map.of());
        assertEquals(java.util.Set.of(), service.joinedLearnerIds(course));
        assertThrows(IllegalArgumentException.class, () -> service.joinedLearnerIds(null));
        verifyNoInteractions(identities, access);
    }
    @Test void joinedLearnerIdsRequiresTheCallersTransaction() throws Exception {
        var transactional = EnrollmentService.class.getMethod("joinedLearnerIds", UUID.class)
                .getAnnotation(org.springframework.transaction.annotation.Transactional.class);
        assertTrue(transactional.readOnly());
        assertEquals(org.springframework.transaction.annotation.Isolation.DEFAULT, transactional.isolation());
        assertEquals(org.springframework.transaction.annotation.Propagation.MANDATORY, transactional.propagation());
    }
    @Test void membershipReadUsesApprovedVisibilityCheckBeforeLookingUpCurrentLearner() {
        learner(); doThrow(new ResourceNotFoundException("Unavailable")).when(access).requireEnrolmentEligibility(course);
        assertThrows(ResourceNotFoundException.class, () -> service.membership(course)); verifyNoInteractions(repository);
    }
    // CO07.status: My Courses tells in-progress (stored ACTIVE) from completed (stored COMPLETED) Courses
    // through the closed MembershipCourse.status field; CT22.progress (CO08) owns the transitions.
    @ParameterizedTest @ValueSource(strings = {"joined", "active", "completed", "left", "all"})
    void myCoursesForwardsTheSelectedStatusAndReportsStoredInProgressCompletedOrLeftStatus(String filter) {
        learner();
        UUID inProgress = UUID.randomUUID(), done = UUID.randomUUID(), left = UUID.randomUUID(), instructor = UUID.randomUUID();
        var rows = java.util.List.of(
                new EnrollmentRepository.MembershipCourse(inProgress, "Alpha", "In progress", instructor, EnrollmentStatus.ACTIVE),
                new EnrollmentRepository.MembershipCourse(done, "Beta", "Completed", instructor, EnrollmentStatus.COMPLETED),
                new EnrollmentRepository.MembershipCourse(left, "Gamma", "Left", instructor, EnrollmentStatus.LEFT));
        var pageable = org.springframework.data.domain.PageRequest.of(1, 3);
        when(repository.list(actor, filter, pageable)).thenReturn(new org.springframework.data.domain.PageImpl<>(rows, pageable, 7));
        when(identities.instructorDisplayNames(java.util.Set.of(instructor))).thenReturn(java.util.Map.of(instructor, "Ada"));
        var page = service.myCourses(1, 3, filter);
        assertEquals(java.util.List.of(inProgress, done, left), page.content().stream().map(EnrollmentService.MembershipCourse::id).toList());
        assertEquals(java.util.List.of("active", "completed", "left"), page.content().stream().map(EnrollmentService.MembershipCourse::status).toList());
        assertEquals(java.util.List.of("Ada", "Ada", "Ada"), page.content().stream().map(EnrollmentService.MembershipCourse::instructorDisplayName).toList());
        assertEquals(1, page.page()); assertEquals(3, page.size()); assertEquals(7, page.totalElements()); assertEquals(3, page.totalPages());
        verify(repository).list(actor, filter, pageable); verifyNoMoreInteractions(repository); verifyNoInteractions(access);
    }
    @Test void myCoursesNeverRecalculatesCompletionOrWritesMembership() {
        learner();
        var pageable = org.springframework.data.domain.PageRequest.of(0, 20);
        when(repository.list(actor, "completed", pageable)).thenReturn(new org.springframework.data.domain.PageImpl<>(java.util.List.of(), pageable, 0));
        when(identities.instructorDisplayNames(java.util.Set.of())).thenReturn(java.util.Map.of());
        var page = service.myCourses(0, 20, "completed");
        assertTrue(page.content().isEmpty()); assertEquals(0, page.totalElements()); assertEquals(0, page.totalPages());
        verify(repository, never()).updateStatus(any(), any()); verify(repository, never()).insert(any());
        verify(repository, never()).lockPublishedCourse(any());
    }
    @ParameterizedTest @ValueSource(strings = {"GET", "PUT", "DELETE"})
    void malformedUuidIsRejectedBeforeCallingMembershipApplicationCode(String method) throws Exception {
        var application = mock(EnrollmentService.class);
        var mvc = org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(
                new com.codemastery.modules.course.api.controller.EnrollmentController(application, mock(LessonProgressService.class), access))
                .setControllerAdvice(new com.codemastery.common.exception.GlobalExceptionHandler()).build();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request(
                org.springframework.http.HttpMethod.valueOf(method), "/api/courses/0-0-4000-8000-2/membership"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
        verifyNoInteractions(application);
    }


    @Test void joinedLearnerProducerHasOnlyTheBoundedProductionCallers() throws Exception {
        var root = java.nio.file.Path.of("src/main/java/com/codemastery");
        var allowed = java.util.Set.of("modules/course/application/service/EnrollmentService.java",
                "modules/interaction/application/scheduler/DeadlineReminderScheduler.java",
                "modules/interaction/application/listener/NotificationEventListener.java#onAssignmentGraded");
        assertJoinedLearnerCallers(root, allowed);
    }

    @Test void joinedLearnerCallerGuardRejectsOtherMethodsFilesAndReferences(
            @org.junit.jupiter.api.io.TempDir java.nio.file.Path root) throws Exception {
        var caller = root.resolve(java.nio.file.Path.of("approved", "Caller.java"));
        java.nio.file.Files.createDirectories(caller.getParent());
        var allowed = java.util.Set.of("approved/Caller.java#graded");
        for (String use : java.util.List.of("service.joinedLearnerIds(id);", "Object ref = service::joinedLearnerIds;")) {
            String source = "class Caller { void graded() { " + use + " } }\r\n";
            java.nio.file.Files.writeString(caller, source);
            assertJoinedLearnerCallers(root, allowed);
            java.nio.file.Files.writeString(caller, source.replace("void graded()", "void published()"));
            assertThrows(AssertionError.class, () -> assertJoinedLearnerCallers(root, allowed));
            java.nio.file.Files.writeString(caller, source);
            var other = root.resolve(java.nio.file.Path.of("other", "Caller.java"));
            java.nio.file.Files.createDirectories(other.getParent()); java.nio.file.Files.writeString(other, source);
            assertThrows(AssertionError.class, () -> assertJoinedLearnerCallers(root, allowed));
            java.nio.file.Files.delete(other);
        }
    }

    private static void assertJoinedLearnerCallers(java.nio.file.Path root, java.util.Set<String> allowed) throws Exception {
        try (var files = java.nio.file.Files.walk(root);
             var manager = javax.tools.ToolProvider.getSystemJavaCompiler().getStandardFileManager(null, null, null)) {
            var paths = files.filter(p -> p.toString().endsWith(".java")).toList();
            var task = (com.sun.source.util.JavacTask) javax.tools.ToolProvider.getSystemJavaCompiler().getTask(
                    null, manager, null, java.util.List.of("-proc:none"), null, manager.getJavaFileObjectsFromPaths(paths));
            for (var unit : task.parse()) {
                String path = root.toAbsolutePath().relativize(java.nio.file.Path.of(unit.getSourceFile().toUri()).toAbsolutePath())
                        .toString().replace('\\', '/');
                // The Course-private repository has a Collection overload with the same name.
                // Identify its typed receiver so its pre-existing CT13/CT26 callers are not confused
                // with the public EnrollmentService(UUID) producer governed by this allowlist.
                var repositoryReceivers = new java.util.HashSet<String>();
                new com.sun.source.util.TreeScanner<Void, Void>() {
                    @Override public Void visitVariable(com.sun.source.tree.VariableTree node, Void unused) {
                        if (node.getType() != null && node.getType().toString().equals("EnrollmentRepository"))
                            repositoryReceivers.add(node.getName().toString());
                        return super.visitVariable(node, unused);
                    }
                }.scan(unit, null);
                new com.sun.source.util.TreeScanner<Void, Void>() {
                    private String enclosingMethod;
                    @Override public Void visitMethod(com.sun.source.tree.MethodTree node, Void unused) {
                        String previous = enclosingMethod; enclosingMethod = node.getName().toString();
                        try { return super.visitMethod(node, unused); } finally { enclosingMethod = previous; }
                    }
                    private void check(String name) {
                        if (name.equals("joinedLearnerIds")) assertTrue(allowed.contains(path) || allowed.contains(path + "#" + enclosingMethod),
                                () -> "Unapproved CT22 joined-learner caller: " + path + "#" + enclosingMethod);
                    }
                    @Override public Void visitMethodInvocation(com.sun.source.tree.MethodInvocationTree node, Void unused) {
                        var select = node.getMethodSelect();
                        if (!(select instanceof com.sun.source.tree.MemberSelectTree member
                                && path.startsWith("modules/course/")
                                && repositoryReceivers.contains(member.getExpression().toString()))) {
                            check(select instanceof com.sun.source.tree.MemberSelectTree member ? member.getIdentifier().toString() : select.toString());
                        }
                        return super.visitMethodInvocation(node, unused);
                    }
                    @Override public Void visitMemberReference(com.sun.source.tree.MemberReferenceTree node, Void unused) {
                        if (!(path.startsWith("modules/course/") && repositoryReceivers.contains(node.getQualifierExpression().toString())))
                            check(node.getName().toString());
                        return super.visitMemberReference(node, unused);
                    }
                }.scan(unit, null);
            }
        }
    }
}
