package com.codemastery.integration;

import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.auth.application.service.UserAccountService.IdentityRole;
import com.codemastery.modules.auth.infrastructure.security.JwtAuthenticationFilter;
import com.codemastery.modules.auth.infrastructure.security.JwtTokenProvider;
import com.codemastery.modules.course.application.service.CourseAccessService;
import com.codemastery.modules.course.application.service.CourseCatalogueService;
import com.codemastery.modules.course.application.service.CourseCatalogueService.LessonContext;
import com.codemastery.modules.course.domain.model.EnrollmentStatus;
import com.codemastery.modules.course.domain.model.PublishStatus;
import com.codemastery.modules.course.domain.repository.CourseRepository;
import com.codemastery.modules.course.domain.repository.CourseRepository.AccessSnapshot;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.ArgumentCaptor;
import org.mockito.ArgumentMatchers;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementSetter;
import org.springframework.jdbc.core.ResultSetExtractor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import javax.sql.DataSource;
import java.sql.Connection;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

/**
 * Real PostgreSQL snapshots and Auth-filter/facade binding; no protected REST consumer is introduced.
 * Uses the existing shared disposable database and test-owned committed fixtures.
 */
class CourseCatalogueIntegrationTest extends AbstractIntegrationTest {
    private static final ThreadLocal<List<String>> STATEMENTS = new ThreadLocal<>();
    private static final ThreadLocal<Runnable> BEFORE_CATALOGUE_COUNT = new ThreadLocal<>();
    private static final ThreadLocal<Runnable> BEFORE_SYLLABUS = new ThreadLocal<>();
    private static final String JWT_KEY = ephemeralKey();

    private static String ephemeralKey() {
        byte[] key = new byte[32];
        new SecureRandom().nextBytes(key);
        return HexFormat.of().formatHex(key);
    }

    @DynamicPropertySource
    static void inspectSnapshotStatements(DynamicPropertyRegistry registry) {
        registry.add("JWT_SECRET", () -> JWT_KEY);
        registry.add("spring.jpa.properties.hibernate.session_factory.statement_inspector",
                () -> SnapshotStatementInspector.class.getName());
    }

    public static class SnapshotStatementInspector implements StatementInspector {
        @Override
        public String inspect(String sql) {
            Runnable concurrentChange = BEFORE_SYLLABUS.get();
            if (concurrentChange != null && (sql.contains("public.chapters") || sql.contains("public.lessons"))) {
                BEFORE_SYLLABUS.remove();
                concurrentChange.run();
            }
            Runnable beforeCount = BEFORE_CATALOGUE_COUNT.get();
            if (beforeCount != null && sql.contains("count(") && sql.contains("public.courses")) {
                BEFORE_CATALOGUE_COUNT.remove();
                beforeCount.run();
            }
            List<String> statements = STATEMENTS.get();
            if (statements != null) statements.add(sql);
            return sql;
        }
    }

    @Autowired CourseRepository repository;
    @MockitoSpyBean JdbcTemplate jdbc;
    @Autowired DataSource dataSource;
    @Autowired UserAccountService identities;
    @Autowired CourseAccessService access;
    @Autowired CourseCatalogueService catalogue;
    @Autowired JwtTokenProvider tokens;
    @Autowired FilterChainProxy security;

    private final UUID owner = UUID.randomUUID();
    private final UUID otherOwner = UUID.randomUUID();
    private final UUID learner = UUID.randomUUID();
    private final UUID outsider = UUID.randomUUID();
    private final UUID course = UUID.randomUUID();
    private final UUID otherCourse = UUID.randomUUID();
    private final UUID chapter = UUID.randomUUID();
    private final UUID otherChapter = UUID.randomUUID();
    private final UUID lesson = UUID.randomUUID();
    private final UUID hiddenLesson = UUID.randomUUID();
    private final UUID foreignLesson = UUID.randomUUID();
    private final UUID material = UUID.randomUUID();
    private final UUID hiddenMaterial = UUID.randomUUID();
    private final UUID foreignMaterial = UUID.randomUUID();
    private final UUID enrollment = UUID.randomUUID();

    @BeforeEach
    void fixtures() {
        user(owner, "instructor");
        user(otherOwner, "instructor");
        user(learner, "learner");
        user(outsider, "learner");
        jdbc.update("INSERT INTO public.courses (id,instructor_id,title,description,publication_status,adaptive_enabled) "
                + "VALUES (?,?,'Course','Description','published',false),(?,?,'Other','Description','hidden',false)",
                course, owner, otherCourse, otherOwner);
        jdbc.update("INSERT INTO public.chapters (id,course_id,title,position) VALUES (?,?,'Chapter',1),(?,?,'Other',1)",
                chapter, course, otherChapter, otherCourse);
        jdbc.update("INSERT INTO public.lessons (id,chapter_id,title,position,publication_status) "
                + "VALUES (?,?,'Lesson',1,'published'),(?,?,'Hidden',2,'hidden'),(?,?,'Foreign',1,'published')",
                lesson, chapter, hiddenLesson, chapter, foreignLesson, otherChapter);
        jdbc.update("INSERT INTO public.learning_materials "
                + "(id,lesson_id,title,material_type,publication_status,text_content) "
                + "VALUES (?,?,'Text','text','published','Body'),(?,?,'Hidden','text','hidden','Body'),"
                + "(?,?,'Foreign','text','published','Body')",
                material, lesson, hiddenMaterial, lesson, foreignMaterial, foreignLesson);
        jdbc.update("INSERT INTO public.enrollments (id,user_id,course_id,status) VALUES (?,?,?,'active')",
                enrollment, learner, course);
    }

    private void user(UUID id, String role) {
        // Test-owned FK data only; no Auth private repository or usable login credentials.
        jdbc.update("INSERT INTO public.users (id,email,password_hash,display_name,role,account_status) "
                + "VALUES (?,?,'not-an-authentication-fixture','Fixture',?,'active')",
                id, id + "@example.test", role);
    }

    @AfterEach
    void cleanup() {
        STATEMENTS.remove();
        BEFORE_SYLLABUS.remove();
        BEFORE_CATALOGUE_COUNT.remove();
        SecurityContextHolder.clearContext();
        requireSharedPostgresqlIsolation();
        // Only this test's UUIDs; committed/threaded work is not covered by test rollback.
        jdbc.update("DELETE FROM public.enrollments WHERE id = ?", enrollment);
        jdbc.update("DELETE FROM public.learning_materials WHERE id IN (?,?,?)", material, hiddenMaterial, foreignMaterial);
        jdbc.update("DELETE FROM public.lessons WHERE id IN (?,?,?)", lesson, hiddenLesson, foreignLesson);
        jdbc.update("DELETE FROM public.chapters WHERE id IN (?,?)", chapter, otherChapter);
        jdbc.update("DELETE FROM public.courses WHERE id IN (?,?)", course, otherCourse);
        jdbc.update("DELETE FROM public.refresh_tokens WHERE session_id IN (SELECT id FROM public.refresh_sessions WHERE user_id IN (?,?,?,?))", owner, otherOwner, learner, outsider);
        jdbc.update("DELETE FROM public.refresh_sessions WHERE user_id IN (?,?,?,?)", owner, otherOwner, learner, outsider);
        jdbc.update("DELETE FROM public.users WHERE id IN (?,?,?,?)", owner, otherOwner, learner, outsider);
    }

    /** ADR014: access JWTs are bound to an unrevoked refresh session of the same account. */
    private UUID refreshSession(UUID user) {
        UUID session = UUID.randomUUID();
        // A missing account gets no session row, so its token stays unbound and is rejected.
        jdbc.update("INSERT INTO public.refresh_sessions (id,user_id,created_at,expires_at) "
                + "SELECT ?, id, now(), now() + interval '1 hour' FROM public.users WHERE id = ?", session, user);
        return session;
    }

    /** Exercise the actual configured JWT filter before application assertions, without inventing a REST endpoint. */
    private void admittedRequest(UUID user, Runnable assertion) throws Exception {
        SecurityContextHolder.clearContext();
        var request = new MockHttpServletRequest("GET", "/api/selected-consumer");
        request.addHeader("Authorization", "Bearer " + tokens.createToken(user, refreshSession(user)));
        var filter = security.getFilterChains().getFirst().getFilters().stream()
                .filter(JwtAuthenticationFilter.class::isInstance).findFirst().orElseThrow();
        var response = new MockHttpServletResponse();
        boolean[] reached = {false};
        try {
            filter.doFilter(request, response, (req, res) -> {
                reached[0] = true;
                assertion.run();
            });
            assertTrue(reached[0], "Auth filter must reach the application assertion");
            assertEquals(200, response.getStatus());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test void realAuthAccountValidationBindsSpringManagedCourseAssertionsAndObservesRoleAndLockChanges() throws Exception {
        admittedRequest(learner, () -> {
            assertEquals(new UserAccountService.CurrentIdentity(learner, IdentityRole.LEARNER),
                    identities.requireCurrentIdentity());
            oneStatement(() -> { access.requireLearnerLessonAccess(course, lesson); return null; });
        });
        admittedRequest(owner, () -> {
            assertEquals(IdentityRole.INSTRUCTOR, identities.requireCurrentIdentity().role());
            oneStatement(() -> { access.requireLessonOwnership(course, hiddenLesson); return null; });
        });
        jdbc.update("UPDATE public.users SET role = 'admin' WHERE id = ?", learner);
        admittedRequest(learner, () -> {
            assertEquals(IdentityRole.ADMINISTRATOR, identities.requireCurrentIdentity().role());
            assertThrows(org.springframework.security.access.AccessDeniedException.class,
                    () -> access.requireLearnerCourseAccess(course));
        });
        jdbc.update("UPDATE public.users SET account_status = 'locked' WHERE id = ?", learner);
        admittedRequest(learner, () -> assertThrows(AuthenticationCredentialsNotFoundException.class,
                () -> access.requireLearnerCourseAccess(course)));
        admittedRequest(UUID.randomUUID(), () -> assertThrows(AuthenticationCredentialsNotFoundException.class,
                identities::requireCurrentIdentity));
    }

    private <T> T oneStatement(Supplier<T> read) {
        var statements = new ArrayList<String>();
        STATEMENTS.set(statements);
        try {
            T result = read.get();
            assertEquals(1, statements.size(), "Admission facts must use one statement, without follow-up loads");
            assertTrue(statements.getFirst().stripLeading().toLowerCase(java.util.Locale.ROOT).startsWith("select"));
            return result;
        } finally {
            STATEMENTS.remove();
        }
    }

    private AccessSnapshot selected(UUID actor, UUID selectedLesson, UUID selectedMaterial) {
        return oneStatement(() -> repository.findCourseAccessSnapshot(actor, course, selectedLesson, selectedMaterial))
                .orElseThrow();
    }

    @Test void identityProjectionsReadOnlyPublicColumnsOncePerSet() {
        jdbc.update("UPDATE public.users SET account_status='locked',display_name='Owner' WHERE id=?", owner);
        jdbc.update("UPDATE public.users SET display_name='Student' WHERE id=?", learner);
        Set<UUID> ids = new HashSet<>(Set.of(owner, otherOwner, learner, outsider));
        for (int i = 0; i < 96; i++) ids.add(new UUID(1, i));
        var hibernate = new ArrayList<String>();
        STATEMENTS.set(hibernate);
        assertPublicIdentityRead("id, display_name, role", () -> assertEquals(Map.of(owner, "Owner", otherOwner, "Fixture"),
                identities.instructorDisplayNames(ids)));
        assertPublicIdentityRead("id, display_name", () -> assertEquals(Map.of(owner, "Owner", otherOwner, "Fixture",
                learner, "Student", outsider, "Fixture"), identities.learnerDisplayNames(ids)));
        assertPublicIdentityRead("id, display_name, role", () -> {
            var summaries = identities.userSummaries(ids);
            assertEquals(Set.of(owner, otherOwner, learner, outsider), summaries.keySet());
            assertEquals("instructor", summaries.get(owner).role());
            assertEquals("learner", summaries.get(learner).role());
        });
        assertTrue(hibernate.isEmpty(), hibernate::toString);
    }

    private void assertPublicIdentityRead(String columns, Runnable assertion) {
        clearInvocations(jdbc);
        assertion.run();
        var sql = ArgumentCaptor.forClass(String.class);
        verify(jdbc).query(sql.capture(), any(PreparedStatementSetter.class),
                ArgumentMatchers.<ResultSetExtractor<?>>any());
        assertEquals("SELECT " + columns + " FROM public.users WHERE id = ANY (?)", sql.getValue());
    }

    @Test void moderationContextsUseOnePreparedReadAcrossCoursesAndOmitMissingAndUnrequestedLessons() {
        var ids = new HashSet<>(Set.of(hiddenLesson, foreignLesson));
        for (int i = 0; i < 98; i++) ids.add(new UUID(1, i));
        clearInvocations(jdbc);
        assertEquals(Map.of(), catalogue.readLessonContexts(Set.of()));
        verifyNoInteractions(jdbc);

        // The Hibernate inspector alone cannot see Course's direct JDBC projection.
        var hibernate = new ArrayList<String>();
        STATEMENTS.set(hibernate);
        var contexts = catalogue.readLessonContexts(ids);
        assertEquals(Map.of(
                hiddenLesson, new LessonContext(course, "Course", "published", hiddenLesson, "Hidden", "hidden"),
                foreignLesson, new LessonContext(otherCourse, "Other", "hidden", foreignLesson, "Foreign", "published")),
                contexts);
        assertTrue(hibernate.isEmpty(), hibernate::toString);
        var sql = ArgumentCaptor.forClass(String.class);
        verify(jdbc).query(sql.capture(), any(PreparedStatementSetter.class),
                ArgumentMatchers.<ResultSetExtractor<?>>any());
        assertFalse(sql.getValue().matches(
                "(?is).*(\\*|content_markdown|instructor_id|learning_materials|enrollments|lesson_progress).*"));

        // Compare the same inputs with r1, including the cost of individual misses.
        clearInvocations(jdbc);
        for (UUID id : ids) {
            assertEquals(Optional.ofNullable(contexts.get(id)), catalogue.readLessonContext(id));
        }
        verify(jdbc, times(100)).query(anyString(), any(PreparedStatementSetter.class),
                ArgumentMatchers.<ResultSetExtractor<?>>any());
    }

    @Test void anonymousCatalogueRetainsPublishedFilteringFixedOrderingAndPagination() {
        SecurityContextHolder.clearContext();
        jdbc.update("UPDATE public.courses SET publication_status = 'published', title = 'Alpha' WHERE id = ?", otherCourse);
        var first = repository.findPublishedCourses(PageRequest.of(0, 1, Sort.by("title").descending()));
        assertEquals(2, first.getTotalElements());
        assertEquals(otherCourse, first.getContent().getFirst().id());
        assertEquals(course, repository.findPublishedCourses(PageRequest.of(1, 1)).getContent().getFirst().id());
        assertTrue(repository.findPublishedCourses(PageRequest.of(2, 1)).isEmpty());
        jdbc.update("UPDATE public.courses SET publication_status = 'hidden' WHERE id = ?", otherCourse);
        assertEquals(1, repository.findPublishedCourses(PageRequest.of(0, 20)).getTotalElements());
        assertTrue(repository.findPublishedById(otherCourse).isEmpty());
        assertNotNull(repository.findPublishedById(course).orElseThrow().title());
    }

    @Test void scalarAliasesUuidsAndNullableParametersBindAgainstPostgresql() {
        AccessSnapshot row = selected(learner, lesson, material);
        assertEquals(new AccessSnapshot(course, owner, PublishStatus.PUBLISHED,
                lesson, PublishStatus.PUBLISHED, material, PublishStatus.PUBLISHED, EnrollmentStatus.ACTIVE), row);
        assertEquals(new AccessSnapshot(course, owner, PublishStatus.PUBLISHED,
                null, null, null, null, EnrollmentStatus.ACTIVE), selected(learner, null, null));
        assertNull(selected(learner, lesson, null).materialId());
        assertNull(selected(learner, null, material).materialId());
    }

    @Test void missingAndForeignDescendantsKeepCourseWithoutDisclosingForeignAncestry() {
        for (UUID selectedLesson : List.of(UUID.randomUUID(), foreignLesson)) {
            AccessSnapshot row = selected(learner, selectedLesson, foreignMaterial);
            assertEquals(course, row.courseId());
            assertEquals(owner, row.instructorId());
            assertNull(row.lessonId());
            assertNull(row.lessonStatus());
            assertNull(row.materialId());
        }
        assertNull(selected(learner, lesson, foreignMaterial).materialId());
        assertNull(selected(learner, lesson, UUID.randomUUID()).materialId());
        assertNull(selected(learner, hiddenLesson, material).materialId());
    }

    @Test void hiddenResourcesRemainAvailableAsFactsForOwnerPreview() {
        jdbc.update("UPDATE public.courses SET publication_status = 'hidden' WHERE id = ?", course);
        var row = selected(owner, hiddenLesson, null);
        assertEquals(owner, row.instructorId());
        assertEquals(PublishStatus.HIDDEN, row.courseStatus());
        assertEquals(PublishStatus.HIDDEN, row.lessonStatus());
        assertNull(row.enrollmentStatus());
        assertEquals(PublishStatus.HIDDEN, selected(owner, lesson, hiddenMaterial).materialStatus());
        // The provider does not apply role policies or conceal facts before service precedence.
        assertEquals(PublishStatus.HIDDEN, selected(outsider, hiddenLesson, null).courseStatus());
    }

    @ParameterizedTest @EnumSource(EnrollmentStatus.class)
    void membershipIsActorScopedAndCannotMultiplyRows(EnrollmentStatus status) {
        jdbc.update("UPDATE public.enrollments SET status = ? WHERE id = ?", status.getStatus(), enrollment);
        assertEquals(status, selected(learner, lesson, null).enrollmentStatus());
        assertNull(selected(outsider, lesson, null).enrollmentStatus());
        assertNull(selected(owner, lesson, null).enrollmentStatus());
    }

    @Test void missingMembershipDoesNotHideCourseOrDescendants() {
        jdbc.update("DELETE FROM public.enrollments WHERE id = ?", enrollment);
        AccessSnapshot row = selected(learner, lesson, material);
        assertEquals(course, row.courseId());
        assertEquals(lesson, row.lessonId());
        assertEquals(material, row.materialId());
        assertNull(row.enrollmentStatus());
    }

    @Test void lessonRootResolvesActualCourseWithoutExportingContent() {
        AccessSnapshot row = oneStatement(() -> repository.findLessonAccessSnapshot(learner, lesson)).orElseThrow();
        assertEquals(course, row.courseId());
        assertEquals(owner, row.instructorId());
        assertEquals(EnrollmentStatus.ACTIVE, row.enrollmentStatus());
        assertNull(row.materialId());
        AccessSnapshot foreign = oneStatement(() -> repository.findLessonAccessSnapshot(learner, foreignLesson))
                .orElseThrow();
        assertEquals(otherCourse, foreign.courseId());
        assertEquals(otherOwner, foreign.instructorId());
        assertNull(foreign.enrollmentStatus());
    }

    @Test void missingRootsReturnEmptyWithOneStatement() {
        assertEquals(Optional.empty(), oneStatement(() -> repository.findCourseAccessSnapshot(
                learner, UUID.randomUUID(), lesson, material)));
        assertEquals(Optional.empty(), oneStatement(() -> repository.findLessonAccessSnapshot(learner, UUID.randomUUID())));
    }

    @Test void filteredPageContentAndCountRetainOneSnapshotAcrossConcurrentPublicationChange() {
        jdbc.update("UPDATE public.courses SET publication_status='published' WHERE id=?", otherCourse);
        BEFORE_CATALOGUE_COUNT.set(() -> {
            try (var writer = boundedWorkers(Executors.newSingleThreadExecutor())) {
                writer.submit(() -> {
                    try (Connection connection = dataSource.getConnection();
                         var statement = connection.prepareStatement(
                                 "UPDATE public.courses SET publication_status='hidden' WHERE id IN (?,?)")) {
                        connection.setAutoCommit(false);
                        statement.setObject(1, course); statement.setObject(2, otherCourse);
                        assertEquals(2, statement.executeUpdate());
                        connection.commit();
                    }
                    return null;
                }).get(10, TimeUnit.SECONDS);
            } catch (Exception failure) {
                throw new AssertionError("Concurrent fixture change did not commit", failure);
            }
        });
        try {
            var page = catalogue.list(0, 1, "Description", "none");
            assertNull(BEFORE_CATALOGUE_COUNT.get(), "The real filtered count must execute the concurrent change hook");
            assertEquals(1, page.content().size());
            assertEquals(2, page.totalElements()); assertEquals(2, page.totalPages());
            assertEquals(0, catalogue.list(0, 1, "Description", "none").totalElements());
        } finally {
            BEFORE_CATALOGUE_COUNT.remove();
        }
    }

    @Test void publicDetailRetainsOneSnapshotWhenCourseAndLessonsAreHiddenDuringAssembly() {
        BEFORE_SYLLABUS.set(() -> {
            try (var writer = boundedWorkers(Executors.newSingleThreadExecutor())) {
                writer.submit(() -> {
                    try (Connection connection = dataSource.getConnection()) {
                        connection.setAutoCommit(false);
                        try (var hideCourse = connection.prepareStatement(
                                "UPDATE public.courses SET publication_status='hidden' WHERE id=?");
                             var hideLesson = connection.prepareStatement(
                                "UPDATE public.lessons SET publication_status='hidden' WHERE id=?")) {
                            hideCourse.setObject(1, course);
                            hideCourse.executeUpdate();
                            hideLesson.setObject(1, lesson);
                            hideLesson.executeUpdate();
                            connection.commit();
                        }
                    }
                    return null;
                }).get(10, TimeUnit.SECONDS);
            } catch (Exception failure) {
                throw new AssertionError("Concurrent fixture change did not commit", failure);
            }
        });
        try {
            var detail = catalogue.detail(course);
            assertEquals(1, detail.syllabus().size(), "An admitted published detail must retain its original syllabus snapshot");
            assertEquals(lesson, detail.syllabus().getFirst().lessons().getFirst().id());
            assertEquals("hidden", jdbc.queryForObject(
                    "SELECT publication_status FROM public.courses WHERE id=?", String.class, course));
            assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class,
                    () -> catalogue.detail(course), "A subsequent request must observe the committed hide");
        } finally {
            BEFORE_SYLLABUS.remove();
        }
    }

    @Test void concurrentAtomicChangesNeverProducePublishedActiveHybrid() throws Exception {
        jdbc.update("UPDATE public.enrollments SET status = 'left' WHERE id = ?", enrollment);
        // State A denies by membership. State B denies by publication. Both facts must travel together.
        try (Connection writer = dataSource.getConnection()) {
            assertEquals(Connection.TRANSACTION_READ_COMMITTED, writer.getTransactionIsolation());
            writer.setAutoCommit(false);
            try {
                try (var statement = writer.prepareStatement(
                        "UPDATE public.courses SET publication_status = 'hidden' WHERE id = ?")) {
                    statement.setObject(1, course);
                    statement.executeUpdate();
                }
                try (var statement = writer.prepareStatement("UPDATE public.enrollments SET status = 'active' WHERE id = ?")) {
                    statement.setObject(1, enrollment);
                    statement.executeUpdate();
                }
                try (var readers = boundedWorkers(Executors.newSingleThreadExecutor())) {
                    // No timing sleep: writer has completed both updates and deliberately holds commit.
                    AccessSnapshot beforeCommit = readers.submit(() -> selected(learner, lesson, material))
                            .get(10, TimeUnit.SECONDS);
                    assertEquals(PublishStatus.PUBLISHED, beforeCommit.courseStatus());
                    assertEquals(EnrollmentStatus.LEFT, beforeCommit.enrollmentStatus());
                    writer.commit();
                    AccessSnapshot afterCommit = readers.submit(() -> selected(learner, lesson, material))
                            .get(10, TimeUnit.SECONDS);
                    assertEquals(PublishStatus.HIDDEN, afterCommit.courseStatus());
                    assertEquals(EnrollmentStatus.ACTIVE, afterCommit.enrollmentStatus());
                }
            } finally {
                writer.rollback();
            }
        }
    }
}
