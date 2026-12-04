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
                "modules/interaction/application/listener/NotificationEventListener.java#onAssignmentGraded(com.codemastery.modules.assessment.application.event.AssignmentGradedEvent)",
                "modules/interaction/application/listener/NotificationEventListener.java#onAssessmentActivity(com.codemastery.modules.assessment.application.event.AssessmentActivityEvent)");
        assertJoinedLearnerCallers(root, allowed);
    }

    @Test void joinedLearnerCallerGuardDistinguishesResolvedProducersAndAccessors(
            @org.junit.jupiter.api.io.TempDir java.nio.file.Path root) throws Exception {
        var caller = root.resolve("approved/Caller.java");
        java.nio.file.Files.createDirectories(caller.getParent());
        var allowed = java.util.Set.of("approved/Caller.java#graded()");
        String template = """
                import java.util.*;
                import java.util.function.*;
                import com.codemastery.modules.course.application.service.EnrollmentService;
                import com.codemastery.modules.course.application.service.EnrollmentService.CourseEnrollmentMetrics;
                import com.codemastery.modules.course.domain.repository.EnrollmentRepository;
                class Caller {
                    abstract static class Child extends EnrollmentService {
                        Child() { super(null, null, null); }
                    }
                    EnrollmentService service;
                    CourseEnrollmentMetrics metrics;
                    EnrollmentRepository repository;
                    UUID id;
                    EnrollmentService producer() { return service; }
                    CourseEnrollmentMetrics projection() { return metrics; }
                    void %s() { %s }
                }
                """;
        // Record accessors, including inferred aliases and method references, are not CT22 producers.
        for (String use : java.util.List.of("metrics.joinedLearnerIds();",
                "var alias = projection(); alias.joinedLearnerIds();",
                "Supplier<Set<UUID>> ref = metrics::joinedLearnerIds;",
                "Function<CourseEnrollmentMetrics, Set<UUID>> ref = CourseEnrollmentMetrics::joinedLearnerIds;",
                "repository.joinedLearnerIds(List.of(id));")) {
            java.nio.file.Files.writeString(caller, template.formatted("published", use));
            assertJoinedLearnerCallers(root, allowed);
        }
        for (String use : java.util.List.of("service.joinedLearnerIds(id);",
                "this.service.joinedLearnerIds(id);", "producer().joinedLearnerIds(id);",
                "var alias = service; alias.joinedLearnerIds(id);",
                "((EnrollmentService) service).joinedLearnerIds(id);",
                "Function<UUID, Set<UUID>> ref = service::joinedLearnerIds;",
                "BiFunction<EnrollmentService, UUID, Set<UUID>> ref = EnrollmentService::joinedLearnerIds;",
                "Child child = null; child.joinedLearnerIds(id);",
                "BiFunction<Child, UUID, Set<UUID>> ref = Child::joinedLearnerIds;",
                "Supplier<Set<UUID>> ref = () -> service.joinedLearnerIds(id);")) {
            String source = template.formatted("graded", use);
            java.nio.file.Files.writeString(caller, source);
            assertJoinedLearnerCallers(root, allowed);
            java.nio.file.Files.writeString(caller, template.formatted("published", use));
            assertTrue(assertThrows(AssertionError.class, () -> assertJoinedLearnerCallers(root, allowed))
                    .getMessage().startsWith("Unapproved CT22 joined-learner caller:"));
            java.nio.file.Files.writeString(caller, source);
            var other = root.resolve("other/OtherCaller.java");
            java.nio.file.Files.createDirectories(other.getParent());
            java.nio.file.Files.writeString(other, source.replace("class Caller", "class OtherCaller"));
            assertTrue(assertThrows(AssertionError.class, () -> assertJoinedLearnerCallers(root, allowed))
                    .getMessage().startsWith("Unapproved CT22 joined-learner caller:"));
            java.nio.file.Files.delete(other);
        }
        // An unresolved receiver must fail closed rather than bypass the guard.
        java.nio.file.Files.writeString(caller, template.formatted("graded", "missing.joinedLearnerIds(id);"));
        assertTrue(assertThrows(AssertionError.class, () -> assertJoinedLearnerCallers(root, allowed))
                .getMessage().startsWith("Cannot resolve CT22 callers:"));
        java.nio.file.Files.writeString(caller, template.formatted("graded", "service.joinedLearnerIds(id);")
                .replace("void graded()", "void graded(int ignored)"));
        assertTrue(assertThrows(AssertionError.class, () -> assertJoinedLearnerCallers(root, allowed))
                .getMessage().startsWith("Unapproved CT22 joined-learner caller:"));
        java.nio.file.Files.writeString(caller, template.formatted("published", """
                class Inherited extends Child { void graded() { joinedLearnerIds(id); } }
                """));
        assertTrue(assertThrows(AssertionError.class, () -> assertJoinedLearnerCallers(root, allowed))
                .getMessage().startsWith("Unapproved CT22 joined-learner caller:"));
        java.nio.file.Files.writeString(caller, template.formatted("published", """
                class Inherited extends Child { void graded() { super.joinedLearnerIds(id); } }
                """));
        assertTrue(assertThrows(AssertionError.class, () -> assertJoinedLearnerCallers(root, allowed))
                .getMessage().startsWith("Unapproved CT22 joined-learner caller:"));
        java.nio.file.Files.writeString(caller, template.formatted("published", """
                class Nested { void graded() { service.joinedLearnerIds(id); } }
                """));
        assertTrue(assertThrows(AssertionError.class, () -> assertJoinedLearnerCallers(root, allowed))
                .getMessage().startsWith("Unapproved CT22 joined-learner caller:"));
    }

    private static void assertJoinedLearnerCallers(java.nio.file.Path root, java.util.Set<String> allowed) throws Exception {
        var compiler = javax.tools.ToolProvider.getSystemJavaCompiler();
        var diagnostics = new javax.tools.DiagnosticCollector<javax.tools.JavaFileObject>();
        try (var files = java.nio.file.Files.walk(root);
             var manager = compiler.getStandardFileManager(diagnostics, null, null)) {
            var paths = files.filter(p -> p.toString().endsWith(".java")).toList();
            var task = (com.sun.source.util.JavacTask) compiler.getTask(null, manager, diagnostics,
                    java.util.List.of("-proc:none", "-classpath",
                            System.getProperty("surefire.test.class.path", System.getProperty("java.class.path"))),
                    null, manager.getJavaFileObjectsFromPaths(paths));
            var units = new java.util.ArrayList<com.sun.source.tree.CompilationUnitTree>();
            task.parse().forEach(units::add);
            task.analyze();
            assertFalse(diagnostics.getDiagnostics().stream().anyMatch(d -> d.getKind() == javax.tools.Diagnostic.Kind.ERROR),
                    () -> "Cannot resolve CT22 callers: " + diagnostics.getDiagnostics());
            var trees = com.sun.source.util.Trees.instance(task);
            var producerType = task.getElements().getTypeElement(EnrollmentService.class.getName()).asType();
            for (var unit : units) {
                String path = root.toAbsolutePath().relativize(java.nio.file.Path.of(unit.getSourceFile().toUri()).toAbsolutePath())
                        .toString().replace('\\', '/');
                new com.sun.source.util.TreePathScanner<Void, Void>() {
                    private javax.lang.model.element.ExecutableElement enclosingMethod;
                    @Override public Void visitMethod(com.sun.source.tree.MethodTree node, Void unused) {
                        var previous = enclosingMethod;
                        enclosingMethod = (javax.lang.model.element.ExecutableElement) trees.getElement(getCurrentPath());
                        try { return super.visitMethod(node, unused); } finally { enclosingMethod = previous; }
                    }
                    private void check() {
                        var element = trees.getElement(getCurrentPath());
                        if (element instanceof javax.lang.model.element.ExecutableElement method
                                && method.getSimpleName().contentEquals("joinedLearnerIds")
                                && task.getTypes().isSubtype(method.getEnclosingElement().asType(), producerType)
                                && method.getParameters().size() == 1
                                && method.getParameters().getFirst().asType().toString().equals("java.util.UUID")) {
                            boolean permittedMethod = enclosingMethod != null
                                    && enclosingMethod.getEnclosingElement() instanceof javax.lang.model.element.TypeElement owner
                                    && owner.getNestingKind() == javax.lang.model.element.NestingKind.TOP_LEVEL
                                    && owner.getSimpleName().contentEquals(java.nio.file.Path.of(path).getFileName()
                                            .toString().replaceFirst("\\.java$", ""))
                                    && allowed.contains(path + "#" + enclosingMethod);
                            assertTrue(allowed.contains(path) || permittedMethod,
                                    () -> "Unapproved CT22 joined-learner caller: " + path + "#" + enclosingMethod);
                        }
                    }
                    @Override public Void visitMethodInvocation(com.sun.source.tree.MethodInvocationTree node, Void unused) {
                        check(); return super.visitMethodInvocation(node, unused);
                    }
                    @Override public Void visitMemberReference(com.sun.source.tree.MemberReferenceTree node, Void unused) {
                        check(); return super.visitMemberReference(node, unused);
                    }
                }.scan(unit, null);
            }
        }
    }
}
