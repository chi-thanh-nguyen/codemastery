package com.codemastery.integration;

import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService;
import com.codemastery.modules.adaptive.application.mastery.PlacementDiagnosticService;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService;
import com.codemastery.modules.course.application.service.LessonProgressService;
import com.codemastery.modules.course.application.service.LessonProgressService.LearnerCourseState;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.DecisionContext;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.LessonInput;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionService;
import com.codemastery.modules.adaptive.application.event.RecommendationCreatedEvent;
import com.codemastery.modules.adaptive.application.event.RecommendationCreatedEvent.CreatedRecommendation;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationReasonBuilder;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationService;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision.Recommendation;
import com.codemastery.modules.adaptive.domain.model.MasteryState;
import com.codemastery.modules.adaptive.domain.model.PathRecommendation;
import com.codemastery.modules.adaptive.domain.model.RecommendationType;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService.GraphSnapshot;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService.MappingReference;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService.PrerequisiteReference;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService.SkillReference;
import com.codemastery.modules.assessment.application.service.QuizService;
import com.codemastery.modules.assessment.application.service.QuizService.QuizInput;
import com.codemastery.modules.assessment.domain.model.Quiz;
import com.codemastery.modules.assessment.domain.repository.QuizRepository;
import com.codemastery.modules.auth.domain.model.Role;
import com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser;
import com.codemastery.modules.auth.infrastructure.security.JwtTokenProvider;
import com.codemastery.modules.course.application.service.CourseManagementService;
import com.codemastery.modules.course.application.service.CourseManagementService.AdaptiveConfiguration;
import com.codemastery.modules.course.application.service.CourseManagementService.ConfigurationBusy;
import com.codemastery.modules.assessment.application.service.QuestionBankService;
import com.codemastery.modules.assessment.application.service.QuestionBankService.QuestionInput;
import com.codemastery.modules.assessment.application.service.QuestionBankService.QuestionView;
import com.codemastery.common.api.PageResponse;
import com.codemastery.common.config.AppConfig;
import com.codemastery.modules.course.application.service.CourseStructureService;
import com.codemastery.modules.course.application.service.EnrollmentService;
import com.codemastery.modules.course.domain.model.LearningMaterial;
import com.codemastery.modules.course.domain.model.MaterialType;
import com.codemastery.modules.course.domain.model.PublishStatus;
import com.codemastery.modules.course.domain.repository.CourseContentRepository;
import com.codemastery.modules.course.domain.repository.CourseRepository;
import com.codemastery.modules.course.domain.repository.EnrollmentRepository;
import com.codemastery.modules.course.infrastructure.persistence.entity.LearningMaterialEntity;
import com.codemastery.modules.course.infrastructure.persistence.entity.LessonEntity;
import com.codemastery.modules.course.infrastructure.persistence.entity.ChapterEntity;
import com.codemastery.modules.course.infrastructure.persistence.entity.CourseEntity;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.aop.support.AopUtils;
import org.springframework.beans.BeanUtils;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Import;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.InvalidDataAccessApiUsageException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.UnexpectedRollbackException;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.filter.DelegatingFilterProxy;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.locks.LockSupport;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

/**
 * CO14 B1-O14/B1-O15 guard and storage evidence on real Spring transactions and PostgreSQL
 * (ADR005 §§5, 7.1, 13.1–13.3; CT14-B1-COVERAGE r2). Concurrency uses latches and observed
 * pg_stat_activity lock waits, never sleeps. AD08 adaptive settings and enablement
 * (B1-O04/O05/O08/O09/O10/O12/O13/O15/O17/O18b/O18c, ETags, If-Match/If-None-Match, NOWAIT
 * contention and submitted-attempt/mastery barriers) are exercised over the production security
 * chain and real Course/Adaptive/Assessment providers. AD13 listener orchestration and atomicity
 * are covered by MasteryProgressTransactionIntegrationTest; post-history reclassification remains deferred.
 *
 * <p>AD07 B1-O01/O03/O04/O11 (ADR005 §§3.2, 4, 5, 8): the skill graph through the production
 * security chain, real Course ownership/ancestry, the Course-root guard, PostgreSQL foreign keys
 * and committed state observed on separate connections. Every assembled graph proves its persisted
 * Lesson mappings against CO06's CT40 projection ({@code CourseStructureService.readStructure},
 * ADR005 §§3.1, 4.1) in the same snapshot or under the held Course root; CO06 Lesson creation and
 * mapping serialize on that root. Question writers and enablement are other Issues' participants.
 *
 * <p>AD14 (ADR011 §§7, 9, B6-R09; ADR012 §9.4 CT29): recommendation history rows and the
 * recommendation-created event of one run commit or roll back with the caller's unit, the event
 * reaches an after-commit subscriber only after commit, a failing subscriber cannot undo the
 * committed history, and de-duplication and the strictly-later clock hold across committed runs.
 * History reads (AD16) have dedicated cases below; these cases read committed history with SQL
 * as those callers would.
 *
 * <p>AD11 practice recommendation (ADR013 §§19.3, 19.4, 19.8 B8-P01–P09): the production
 * {@code GET /api/courses/{courseId}/lessons/{lessonId}/practice-recommendation} through the security
 * chain over real Course admission (CT33 {@code readLearnerState}), Adaptive skills, mappings and
 * stored mastery (AD16 read) and Assessment's practice quiz profiles (AS07), in one read-only
 * REPEATABLE READ snapshot that writes nothing and needs only runtime-matrix SELECT grants.
 *
 * <p>The context is closed after this class so its connection pool does not count against
 * PostgreSQL's connection limit while later suites run.
 */
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@Import(AdaptiveLearningFlowIntegrationTest.RecommendationEventProbe.class)
class AdaptiveLearningFlowIntegrationTest extends AbstractIntegrationTest {
    private static final UUID OWNER = id("owner"), OTHER = id("other"), LEARNER = id("learner"), ADMIN = id("admin");
    private static final UUID COURSE = id("course"), SECOND = id("second"), HIDDEN = id("hidden");
    private static final long WAIT_SECONDS = 20;
    private static final String KEY = key();

    /** Runs once on the reading thread immediately before its prerequisite query is prepared. */
    private static final ThreadLocal<Runnable> BEFORE_PREREQUISITES = new ThreadLocal<>();
    /** Runs once on the listing thread immediately before its ordered question page query is prepared. */
    private static final ThreadLocal<Runnable> BEFORE_QUESTION_PAGE = new ThreadLocal<>();
    /** Runs once on the listing thread immediately before its ordered quiz page query is prepared. */
    private static final ThreadLocal<Runnable> BEFORE_QUIZ_PAGE = new ThreadLocal<>();
    /** Runs once on the request thread immediately before the AD16 mastery state query is prepared. */
    private static final ThreadLocal<Runnable> BEFORE_MASTERY_READ = new ThreadLocal<>();
    /** Records Hibernate-prepared SQL on the current thread while set. */
    private static final ThreadLocal<List<String>> RECORDED_SQL = new ThreadLocal<>();
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired CourseManagementService service;
    @Autowired QuizService quizService;
    @Autowired QuizRepository quizRepository;
    @Autowired SkillGraphService graph;
    @Autowired CourseStructureService structure;
    @Autowired QuestionBankService questionBank;
    @Autowired JwtTokenProvider tokens;
    @Autowired WebApplicationContext context;
    @Autowired EnrollmentService enrollment;
    @Autowired EnrollmentRepository enrollments;
    @Autowired CourseRepository courseRepository;
    @Autowired CourseContentRepository courseContentRepository;
    @Autowired JdbcTemplate jdbc;
    @Autowired DataSource dataSource;
    @Autowired PlatformTransactionManager transactions;
    @PersistenceContext EntityManager entityManager;
    @Autowired RecommendationService recommendationService;
    @Autowired PlacementDiagnosticService placement;
    @Autowired MasteryQueryService masteryQueries;
    @Autowired LessonProgressService learnerStates;
    @Autowired AdaptiveDecisionService adaptiveDecisionService;
    @Autowired RecommendationEventProbe recommendationEvents;
    @Autowired AdaptiveSettingsService adaptiveSettings;
    @Autowired com.codemastery.modules.assessment.application.service.AttemptService attemptService;
    @Autowired com.codemastery.modules.adaptive.domain.repository.LearnerSkillMasteryRepository masteryWrites;
    @Autowired AppConfig.CorsSettings corsSettings;

    private final ExecutorService workers = Executors.newFixedThreadPool(4);
    private MockMvc mvc;
    private final List<Connection> held = new ArrayList<>();

    private static UUID id(String name) { return UUID.nameUUIDFromBytes(("co14/" + name).getBytes(StandardCharsets.UTF_8)); }
    private static String key() { byte[] key = new byte[32]; new SecureRandom().nextBytes(key); return HexFormat.of().formatHex(key); }
    @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
        registry.add("JWT_SECRET", () -> KEY);
        registry.add("spring.jpa.properties.hibernate.session_factory.statement_inspector",
                () -> SkillGraphStatementInspector.class.getName());
    }

    /** Test hook only: lets a separate connection commit between two statements of one graph read. */
    public static class SkillGraphStatementInspector implements StatementInspector {
        private static final Pattern QUESTION_PAGE = Pattern.compile(
                "\\s*SELECT\\s+\\*\\s+FROM\\s+public\\.questions\\s+WHERE\\s+skill_id\\s+IN\\s*"
                        + "\\(\\s*\\?[?,\\s]*\\)\\s+ORDER\\s+BY\\s+id\\s+ASC"
                        + "\\s+LIMIT\\s+\\?\\s+OFFSET\\s+\\?\\s*", Pattern.CASE_INSENSITIVE);

        @Override
        public String inspect(String sql) {
            Runnable concurrentChange = BEFORE_PREREQUISITES.get();
            if (concurrentChange != null && sql.contains("from skill_prerequisites")) {
                BEFORE_PREREQUISITES.remove();
                concurrentChange.run();
            }
            Runnable pageChange = BEFORE_QUESTION_PAGE.get();
            if (pageChange != null && QUESTION_PAGE.matcher(sql).matches()) {
                BEFORE_QUESTION_PAGE.remove();
                pageChange.run();
            }
            List<String> recorded = RECORDED_SQL.get();
            if (recorded != null) recorded.add(sql);
            Runnable masteryChange = BEFORE_MASTERY_READ.get();
            if (masteryChange != null && sql.contains("FROM public.learner_skill_masteries")) {
                BEFORE_MASTERY_READ.remove();
                masteryChange.run();
            }
            Runnable quizPageChange = BEFORE_QUIZ_PAGE.get();
            if (quizPageChange != null && sql.contains("FROM public.quizzes") && sql.contains("ORDER BY title COLLATE")) {
                BEFORE_QUIZ_PAGE.remove();
                quizPageChange.run();
            }
            return sql;
        }
    }

    @BeforeEach void fixtures() {
        for (UUID user : List.of(OWNER, OTHER, LEARNER, ADMIN)) {
            String role = user.equals(LEARNER) ? "learner" : user.equals(ADMIN) ? "admin" : "instructor";
            jdbc.update("INSERT INTO public.users (id,email,password_hash,display_name,role,account_status) "
                    + "VALUES (?,?,'not-a-login-fixture','CO14 user',?,'active')", user, user + "@example.test", role);
        }
        jdbc.update("INSERT INTO public.courses (id,instructor_id,title,description,publication_status,adaptive_enabled) "
                + "VALUES (?,?,'Alpha','Guarded course','published',false),(?,?,'Beta','Independent course','published',false),"
                + "(?,?,'Hidden','Draft course','hidden',false)", COURSE, OWNER, SECOND, OWNER, HIDDEN, OWNER);
        mvc = webAppContextSetup(context).addFilters(new DelegatingFilterProxy("springSecurityFilterChain", context)).build();
    }

    @AfterEach void cleanup() throws Exception {
        releaseExecutionResources();
        requireSharedPostgresqlIsolation();
        for (UUID course : jdbc.queryForList("SELECT id FROM public.courses WHERE instructor_id IN (?,?)", UUID.class, OWNER, OTHER)) {
            purgeAssessmentAndGraph(course);
        }
        recommendationEvents.reset();
        jdbc.update("DELETE FROM public.path_recommendations WHERE enrollment_id IN (SELECT id FROM public.enrollments "
                + "WHERE user_id IN (?,?,?,?) OR course_id IN (?,?,?))", OWNER, OTHER, LEARNER, ADMIN, COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.lesson_progress WHERE enrollment_id IN (SELECT id FROM public.enrollments WHERE user_id IN (?,?,?,?))",
                OWNER, OTHER, LEARNER, ADMIN);
        jdbc.update("DELETE FROM public.enrollments WHERE user_id IN (?,?,?,?)", OWNER, OTHER, LEARNER, ADMIN);
        for (UUID course : jdbc.queryForList("SELECT id FROM public.courses WHERE instructor_id IN (?,?) AND id NOT IN (?,?,?)",
                UUID.class, OWNER, OTHER, COURSE, SECOND, HIDDEN)) {
            jdbc.update("DELETE FROM public.learning_materials WHERE lesson_id IN (SELECT l.id FROM public.lessons l "
                    + "JOIN public.chapters ch ON ch.id = l.chapter_id WHERE ch.course_id = ?)", course);
            jdbc.update("DELETE FROM public.lessons WHERE chapter_id IN (SELECT id FROM public.chapters WHERE course_id = ?)", course);
            jdbc.update("DELETE FROM public.chapters WHERE course_id = ?", course);
            jdbc.update("DELETE FROM public.courses WHERE id = ?", course);
        }
        String courseQuizzes = "(SELECT id FROM public.quizzes WHERE course_id IN (?,?,?))";
        jdbc.update("DELETE FROM public.attempt_answers WHERE attempt_id IN (SELECT id FROM public.attempts WHERE quiz_id IN "
                + courseQuizzes + ")", COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.attempts WHERE quiz_id IN " + courseQuizzes, COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.quiz_questions WHERE quiz_id IN " + courseQuizzes, COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.quizzes WHERE course_id IN (?,?,?)", COURSE, SECOND, HIDDEN);
        String courseSkills = "(SELECT id FROM public.skills WHERE course_id IN (?,?,?))";
        jdbc.update("DELETE FROM public.lesson_skills WHERE skill_id IN " + courseSkills, COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.skill_prerequisites WHERE course_id IN (?,?,?)", COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.questions WHERE skill_id IN " + courseSkills, COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.learner_skill_masteries WHERE skill_id IN " + courseSkills, COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.skills WHERE course_id IN (?,?,?)", COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.refresh_sessions WHERE user_id IN (?,?,?,?)", OWNER, OTHER, LEARNER, ADMIN);
        jdbc.update("DELETE FROM public.learning_materials WHERE lesson_id IN (SELECT l.id FROM public.lessons l "
                + "JOIN public.chapters ch ON ch.id = l.chapter_id WHERE ch.course_id IN (?,?,?))", COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.lessons WHERE chapter_id IN (SELECT id FROM public.chapters WHERE course_id IN (?,?,?))",
                COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.chapters WHERE course_id IN (?,?,?)", COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.enrollments WHERE course_id IN (?,?,?)", COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.courses WHERE id IN (?,?,?)", COURSE, SECOND, HIDDEN);
        jdbc.update("DELETE FROM public.notifications WHERE user_id IN (?,?,?,?)", OWNER, OTHER, LEARNER, ADMIN);
        jdbc.update("DELETE FROM public.users WHERE id IN (?,?,?,?)", OWNER, OTHER, LEARNER, ADMIN);
    }

    private void releaseExecutionResources() {
        try {
            releaseResources(
                    () -> releaseResources(held.stream().flatMap(connection -> java.util.stream.Stream.<Runnable>of(
                            () -> { try { connection.rollback(); } catch (java.sql.SQLException failure) { throw new IllegalStateException(failure); } },
                            () -> { try { connection.close(); } catch (java.sql.SQLException failure) { throw new IllegalStateException(failure); } }
                    )).toArray(Runnable[]::new)),
                    () -> shutdownWorkers(workers, java.time.Duration.ofSeconds(WAIT_SECONDS)));
            held.clear();
        } finally {
            BEFORE_PREREQUISITES.remove();
            BEFORE_QUESTION_PAGE.remove();
            BEFORE_QUIZ_PAGE.remove();
            BEFORE_MASTERY_READ.remove();
            RECORDED_SQL.remove();
        }
    }

    // B1-O14: transaction reality.

    @ParameterizedTest @ValueSource(booleans = {false, true})
    void eitherEntryStartsAReadCommittedUnitHoldsTheRootUntilCommitAndReturnsTheValue(boolean failFast) {
        String result = as(OWNER, Role.INSTRUCTOR, () -> guard(failFast, COURSE, () -> {
            assertTrue(TransactionSynchronizationManager.isActualTransactionActive());
            assertEquals("read committed", jdbc.queryForObject("SELECT current_setting('transaction_isolation')", String.class));
            assertEquals("off", jdbc.queryForObject("SELECT current_setting('transaction_read_only')", String.class));
            assertTrue(rootLockedElsewhere(COURSE));
            assertFalse(rootLockedElsewhere(SECOND));
            jdbc.update("UPDATE public.courses SET title = 'Guarded' WHERE id = ?", COURSE);
            assertEquals("Alpha", titleElsewhere(COURSE));
            return "callback value";
        }));
        assertEquals("callback value", result);
        assertEquals("Guarded", titleElsewhere(COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void selfInvocationOnTheUnproxiedBeanUsesTheSameProgrammaticTransaction() {
        CourseManagementService target = AopTestUtils.getUltimateTargetObject(service);
        assertFalse(AopUtils.isAopProxy(target));
        assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
        Long[] ids = new Long[2];
        as(OWNER, Role.INSTRUCTOR, () -> target.withCourseConfigurationWrite(COURSE, () -> {
            ids[0] = txid();
            ids[1] = target.tryWithCourseConfigurationWrite(COURSE, this::txid);
            jdbc.update("UPDATE public.courses SET title = 'Nested' WHERE id = ?", COURSE);
            return null;
        }));
        assertEquals(ids[0], ids[1], "a nested same-Course call joins the same physical transaction");
        assertEquals("Nested", titleElsewhere(COURSE));
    }

    @Test void nestingAnotherCourseIsRejectedAndDoomsTheWholeUnit() {
        AtomicInteger inner = new AtomicInteger();
        assertThrows(IllegalStateException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> service.withCourseConfigurationWrite(COURSE, () -> {
                    jdbc.update("UPDATE public.courses SET title = 'Lost' WHERE id = ?", COURSE);
                    return service.withCourseConfigurationWrite(SECOND, inner::incrementAndGet);
                })));
        assertEquals(0, inner.get());
        assertEquals("Alpha", titleElsewhere(COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
        assertFalse(rootLockedElsewhere(SECOND));
    }

    @ParameterizedTest @ValueSource(booleans = {false, true})
    void deniedActorsFailBeforeLockingAndNeverRunTheCallback(boolean failFast) throws Exception {
        AtomicInteger calls = new AtomicInteger();
        holdRootElsewhere(COURSE);
        // Admission precedes acquisition: denials return although another transaction holds the root.
        List<Callable<Object>> denied = List.of(
                () -> as(OTHER, Role.INSTRUCTOR, () -> guard(failFast, COURSE, calls::incrementAndGet)),
                () -> as(LEARNER, Role.LEARNER, () -> guard(failFast, COURSE, calls::incrementAndGet)),
                () -> as(ADMIN, Role.ADMIN, () -> guard(failFast, COURSE, calls::incrementAndGet)));
        for (Callable<Object> call : denied) {
            assertInstanceOf(AccessDeniedException.class, failureOf(workers.submit(call)));
        }
        assertInstanceOf(ResourceNotFoundException.class, failureOf(workers.submit(
                () -> as(OTHER, Role.INSTRUCTOR, () -> guard(failFast, HIDDEN, calls::incrementAndGet)))));
        assertInstanceOf(ResourceNotFoundException.class, failureOf(workers.submit(
                () -> as(OWNER, Role.INSTRUCTOR, () -> guard(failFast, UUID.randomUUID(), calls::incrementAndGet)))));
        assertInstanceOf(AuthenticationCredentialsNotFoundException.class, failureOf(workers.submit(
                () -> guard(failFast, COURSE, calls::incrementAndGet))));
        assertThrows(IllegalArgumentException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> guard(failFast, null, calls::incrementAndGet)));
        assertThrows(IllegalArgumentException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> guard(failFast, COURSE, null)));
        assertEquals(0, calls.get());
        assertEquals("Alpha", titleElsewhere(COURSE));
    }

    @Test void ownershipIsRecheckedAfterWaitingForTheRoot() throws Exception {
        Connection holder = holdRootElsewhere(COURSE);
        AtomicInteger calls = new AtomicInteger();
        Future<Object> waiter = workers.submit(() -> as(OWNER, Role.INSTRUCTOR,
                () -> service.withCourseConfigurationWrite(COURSE, calls::incrementAndGet)));
        awaitLockWaiters(1);
        try (PreparedStatement update = holder.prepareStatement("UPDATE public.courses SET instructor_id = ? WHERE id = ?")) {
            update.setObject(1, OTHER);
            update.setObject(2, COURSE);
            update.executeUpdate();
        }
        holder.commit();
        assertInstanceOf(AccessDeniedException.class, failureOf(waiter));
        assertEquals(0, calls.get());
    }

    @ParameterizedTest @ValueSource(booleans = {false, true})
    void callbackFailureRollsBackEveryEffectAndReleasesTheRoot(boolean failFast) {
        RuntimeException failure = new RuntimeException("callback failure");
        assertSame(failure, assertThrows(RuntimeException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> guard(failFast, COURSE, () -> {
                    jdbc.update("UPDATE public.courses SET title = 'Partial' WHERE id = ?", COURSE);
                    throw failure;
                }))));
        assertEquals("Alpha", titleElsewhere(COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void joiningACompatibleOuterTransactionKeepsTheRootUntilOuterRollback() {
        IllegalStateException outerFailure = new IllegalStateException("outer failure after the callback returned");
        assertSame(outerFailure, assertThrows(IllegalStateException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    Long inner = service.withCourseConfigurationWrite(COURSE, () -> {
                        jdbc.update("UPDATE public.courses SET title = 'Joined' WHERE id = ?", COURSE);
                        return txid();
                    });
                    assertEquals(inner, txid(), "the guard shares the outer physical transaction");
                    assertTrue(rootLockedElsewhere(COURSE), "the root stays locked until outer completion");
                    throw outerFailure;
                }))));
        assertEquals("Alpha", titleElsewhere(COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void joiningACompatibleOuterTransactionCommitsOnlyWithTheOuterUnit() {
        as(OWNER, Role.INSTRUCTOR, () -> outer(TransactionDefinition.ISOLATION_DEFAULT, false).execute(status -> {
            service.tryWithCourseConfigurationWrite(COURSE, () ->
                    jdbc.update("UPDATE public.courses SET title = 'Committed with outer' WHERE id = ?", COURSE));
            assertEquals("Alpha", titleElsewhere(COURSE));
            return null;
        }));
        assertEquals("Committed with outer", titleElsewhere(COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @ParameterizedTest
    @ValueSource(strings = {"read-only", "repeatable-read", "serializable", "prior-write", "prior-row-lock", "queued-persist"})
    void incompatibleOuterContextsAreRejectedBeforeAnyCallbackEffect(String context) {
        AtomicInteger calls = new AtomicInteger();
        UUID chapter = UUID.randomUUID();
        TransactionTemplate outer = switch (context) {
            case "read-only" -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, true);
            case "repeatable-read" -> outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, false);
            case "serializable" -> outer(TransactionDefinition.ISOLATION_SERIALIZABLE, false);
            default -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false);
        };
        assertThrows(IllegalStateException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> outer.execute(status -> {
            switch (context) {
                case "prior-write" -> jdbc.update("UPDATE public.courses SET title = 'Earlier write' WHERE id = ?", SECOND);
                case "prior-row-lock" -> jdbc.queryForList("SELECT id FROM public.courses WHERE id = ? FOR SHARE", SECOND);
                case "queued-persist" -> entityManager.persist(new ChapterEntity(chapter, COURSE, "Queued chapter", 1));
                default -> { }
            }
            return service.withCourseConfigurationWrite(COURSE, calls::incrementAndGet);
        })));
        assertEquals(0, calls.get());
        assertEquals("Beta", titleElsewhere(SECOND));
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.chapters WHERE id = ?", Integer.class, chapter));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void aSavepointRollbackThatReleasesTheRootNeverLeavesAUsableHeldMarker() {
        AtomicInteger reentered = new AtomicInteger();
        assertCommitRefused(() -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    // A caller-managed savepoint opened before the guard; Spring NESTED is not enabled.
                    jdbc.execute("SAVEPOINT before_guard");
                    service.withCourseConfigurationWrite(COURSE, () -> null);
                    jdbc.execute("ROLLBACK TO SAVEPOINT before_guard");
                    assertFalse(rootLockedElsewhere(COURSE), "PostgreSQL released the root with the savepoint");
                    jdbc.update("UPDATE public.courses SET title = 'Written without the root' WHERE id = ?", SECOND);
                    assertThrows(IllegalStateException.class,
                            () -> service.withCourseConfigurationWrite(COURSE, reentered::incrementAndGet));
                    assertThrows(IllegalStateException.class, () -> service.writeAdaptiveConfiguration(COURSE,
                            new AdaptiveConfiguration(COURSE, false, null), false, Map.of("a", 1)));
                    return null;
                })));
        assertEquals(0, reentered.get());
        assertEquals("Beta", titleElsewhere(SECOND), "the doomed outer unit committed nothing");
        assertNull(jdbc.queryForObject("SELECT adaptive_settings::text FROM public.courses WHERE id = ?", String.class, COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void aRequiresNewGuardBehindASuspendedHolderOnTheSameThreadFailsInsteadOfWaitingForItself() throws Exception {
        TransactionTemplate independent = new TransactionTemplate(transactions);
        independent.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        AtomicInteger inner = new AtomicInteger();
        Future<List<Object>> outcome = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> {
            Object first;
            try {
                service.withCourseConfigurationWrite(COURSE, () -> independent.execute(
                        status -> service.withCourseConfigurationWrite(COURSE, inner::incrementAndGet)));
                first = "no failure";
            } catch (RuntimeException failure) {
                first = failure;
            }
            // The thread's root record is released with the transaction, so the same thread can retry.
            return List.of(first, service.withCourseConfigurationWrite(COURSE, () -> "retried"));
        }));
        List<Object> results = outcome.get(WAIT_SECONDS, TimeUnit.SECONDS);
        assertInstanceOf(IllegalStateException.class, results.get(0));
        assertEquals("retried", results.get(1));
        assertEquals(0, inner.get());
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void rollbackOnlyCompletionNeverReturnsTheCallbackValue() {
        TransactionTemplate participant = new TransactionTemplate(transactions);
        assertThrows(UnexpectedRollbackException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> service.withCourseConfigurationWrite(COURSE, () -> {
                    jdbc.update("UPDATE public.courses SET title = 'Doomed' WHERE id = ?", COURSE);
                    try {
                        participant.executeWithoutResult(status -> { throw new IllegalStateException("participant failure"); });
                    } catch (IllegalStateException swallowed) {
                        // The participant already marked the shared transaction rollback-only.
                    }
                    return "must not be returned";
                })));
        assertEquals("Alpha", titleElsewhere(COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void entitiesLoadedBeforeTheRootAreDiscardedSoReadsObserveTheCommittedWinner() {
        as(OWNER, Role.INSTRUCTOR, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
            CourseEntity preloaded = entityManager.find(CourseEntity.class, COURSE);
            assertEquals("Alpha", preloaded.getTitle());
            commitElsewhere("UPDATE public.courses SET title = 'Committed winner' WHERE id = ?", COURSE);
            return service.withCourseConfigurationWrite(COURSE, () -> {
                assertFalse(entityManager.contains(preloaded), "pre-lock managed state is not trusted");
                assertEquals("Committed winner", entityManager.find(CourseEntity.class, COURSE).getTitle());
                return null;
            });
        }));
    }

    // B1-O15: contention, independence and duration.

    @ParameterizedTest @ValueSource(booleans = {true, false})
    void sameCourseWritersSerializeAndTheWaiterRereadsCommittedState(boolean holderCommits) throws Exception {
        CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<Object> holder = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> {
            jdbc.update("UPDATE public.courses SET title = 'Winner' WHERE id = ?", COURSE);
            entered.countDown();
            await(release);
            if (!holderCommits) throw new IllegalStateException("holder rolls back");
            return null;
        })));
        await(entered);
        Future<String> waiter = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE,
                () -> jdbc.queryForObject("SELECT title FROM public.courses WHERE id = ?", String.class, COURSE))));
        awaitLockWaiters(1);
        assertFalse(waiter.isDone());
        release.countDown();
        if (holderCommits) holder.get(WAIT_SECONDS, TimeUnit.SECONDS); else failureOf(holder);
        assertEquals(holderCommits ? "Winner" : "Alpha", waiter.get(WAIT_SECONDS, TimeUnit.SECONDS));
    }

    @Test void independentCoursesDoNotSerialize() throws Exception {
        CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<Object> holder = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> {
            entered.countDown();
            await(release);
            return null;
        })));
        await(entered);
        Future<Integer> other = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> service.tryWithCourseConfigurationWrite(SECOND,
                () -> jdbc.update("UPDATE public.courses SET title = 'Independent' WHERE id = ?", SECOND))));
        assertEquals(1, other.get(WAIT_SECONDS, TimeUnit.SECONDS));
        assertFalse(holder.isDone(), "the first Course is still held while the second committed");
        release.countDown();
        holder.get(WAIT_SECONDS, TimeUnit.SECONDS);
        assertEquals("Independent", titleElsewhere(SECOND));
    }

    @Test void settingsNowaitIsBusyWhileEnrollmentHoldsTheRootAndPreservesBothParticipants() throws Exception {
        CountDownLatch locked = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<Object> joining = workers.submit(() -> new TransactionTemplate(transactions).execute(status -> {
            assertTrue(enrollments.lockPublishedCourse(COURSE), "FE07 membership lock on the same Course root");
            jdbc.update("INSERT INTO public.enrollments (id,user_id,course_id,status) VALUES (?,?,?,'active')",
                    UUID.randomUUID(), LEARNER, COURSE);
            locked.countDown();
            await(release);
            return null;
        }));
        await(locked);
        AtomicInteger calls = new AtomicInteger();
        assertThrows(ConfigurationBusy.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> service.tryWithCourseConfigurationWrite(COURSE, calls::incrementAndGet)));
        assertThrows(ConfigurationBusy.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(
                        status -> service.tryWithCourseConfigurationWrite(COURSE, calls::incrementAndGet))));
        assertEquals(0, calls.get());
        release.countDown();
        joining.get(WAIT_SECONDS, TimeUnit.SECONDS);
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.enrollments WHERE course_id = ?", Integer.class, COURSE));
        assertEquals(1, as(OWNER, Role.INSTRUCTOR, () -> service.tryWithCourseConfigurationWrite(COURSE, calls::incrementAndGet)));
    }

    @ParameterizedTest @ValueSource(booleans = {true, false})
    void enrollmentWaitsBehindSettingsAndProceedsAfterCommitOrRollback(boolean settingsCommit) throws Exception {
        CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<Object> settings = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> service.tryWithCourseConfigurationWrite(COURSE, () -> {
            jdbc.update("UPDATE public.courses SET title = 'Settings write' WHERE id = ?", COURSE);
            entered.countDown();
            await(release);
            if (!settingsCommit) throw new IllegalStateException("settings roll back");
            return null;
        })));
        await(entered);
        Future<EnrollmentService.Membership> joining = workers.submit(() -> as(LEARNER, Role.LEARNER, () -> enrollment.enroll(COURSE)));
        awaitLockWaiters(1);
        assertFalse(joining.isDone());
        release.countDown();
        if (settingsCommit) settings.get(WAIT_SECONDS, TimeUnit.SECONDS); else failureOf(settings);
        assertEquals("active", joining.get(WAIT_SECONDS, TimeUnit.SECONDS).status());
        assertEquals(settingsCommit ? "Settings write" : "Alpha", titleElsewhere(COURSE));
    }

    @Test void onlyTheGuardsOwnNowaitFailureIsReportedAsBusy() throws Exception {
        holdRootElsewhere(SECOND);
        RuntimeException calleeLock = assertThrows(RuntimeException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> service.tryWithCourseConfigurationWrite(COURSE, () -> {
                    jdbc.update("UPDATE public.courses SET title = 'Before callee lock' WHERE id = ?", COURSE);
                    return jdbc.queryForList("SELECT id FROM public.courses WHERE id = ? FOR UPDATE NOWAIT", UUID.class, SECOND);
                })));
        assertFalse(calleeLock instanceof ConfigurationBusy);
        assertEquals("55P03", sqlState(calleeLock));
        assertEquals("Alpha", titleElsewhere(COURSE));

        holdRootElsewhere(COURSE);
        RuntimeException timeout = assertThrows(RuntimeException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    jdbc.execute("SET LOCAL lock_timeout = '100ms'");
                    return service.withCourseConfigurationWrite(COURSE, () -> fail("the waiting guard must not run"));
                })));
        assertFalse(timeout instanceof ConfigurationBusy, "the default guard never maps a lock timeout to 409");
        assertEquals("55P03", sqlState(timeout));
    }

    @Test void aCallerDeadlineCancelsAWaitingGuardWithoutPartialEffectsOrLeftoverLocks() throws Exception {
        Connection holder = holdRootElsewhere(COURSE);
        TransactionTemplate bounded = outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false);
        bounded.setTimeout(1); // explicit test budget, not a selected production deadline
        long started = System.nanoTime();
        RuntimeException cancelled = assertThrows(RuntimeException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> bounded.execute(status -> service.withCourseConfigurationWrite(COURSE, () -> fail("must not run")))));
        assertTrue(TimeUnit.NANOSECONDS.toSeconds(System.nanoTime() - started) < WAIT_SECONDS);
        assertFalse(cancelled instanceof ConfigurationBusy);
        assertInstanceOf(DataAccessException.class, cancelled);
        assertEquals("57014", sqlState(cancelled), "PostgreSQL cancelled the waiting statement");
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() "
                + "AND wait_event_type = 'Lock'", Integer.class));
        holder.commit();
        assertEquals("ok", as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> "ok")));
    }

    // ADR005 §7.1 / §13.1: Course-owned storage handoff.

    @Test void ownersReadAnImmutableSnapshotIncludingTheLegacyDisabledNull() throws Exception {
        assertEquals(new AdaptiveConfiguration(COURSE, false, null),
                as(OWNER, Role.INSTRUCTOR, () -> service.readAdaptiveConfiguration(COURSE)));
        jdbc.update("UPDATE public.courses SET adaptive_enabled = true, adaptive_settings = CAST(? AS jsonb) WHERE id = ?",
                "{ \"b\" : [1, {\"c\": 2.50}],  \"a\": null }", HIDDEN);
        AdaptiveConfiguration stored = as(OWNER, Role.INSTRUCTOR, () -> service.readAdaptiveConfiguration(HIDDEN));
        Map<String, Object> nested = new LinkedHashMap<>();
        nested.put("c", new BigDecimal("2.50"));
        Map<String, Object> expected = new LinkedHashMap<>();
        expected.put("a", null);
        expected.put("b", List.of(1, nested));
        assertEquals(new AdaptiveConfiguration(HIDDEN, true, expected), stored);
        assertThrows(UnsupportedOperationException.class, () -> stored.adaptiveSettings().put("x", 1));
        assertThrows(UnsupportedOperationException.class, () -> ((List<?>) stored.adaptiveSettings().get("b")).clear());
        @SuppressWarnings("unchecked") Map<String, Object> inner = (Map<String, Object>) ((List<?>) stored.adaptiveSettings().get("b")).get(1);
        assertThrows(UnsupportedOperationException.class, () -> inner.put("c", 3));

        assertInstanceOf(AccessDeniedException.class, failureOf(workers.submit(
                () -> as(OTHER, Role.INSTRUCTOR, () -> service.readAdaptiveConfiguration(COURSE)))));
        assertInstanceOf(ResourceNotFoundException.class, failureOf(workers.submit(
                () -> as(OTHER, Role.INSTRUCTOR, () -> service.readAdaptiveConfiguration(HIDDEN)))));
        assertInstanceOf(AccessDeniedException.class, failureOf(workers.submit(
                () -> as(LEARNER, Role.LEARNER, () -> service.readAdaptiveConfiguration(COURSE)))));
        assertInstanceOf(AccessDeniedException.class, failureOf(workers.submit(
                () -> as(ADMIN, Role.ADMIN, () -> service.readAdaptiveConfiguration(COURSE)))));
        assertInstanceOf(ResourceNotFoundException.class, failureOf(workers.submit(
                () -> as(OWNER, Role.INSTRUCTOR, () -> service.readAdaptiveConfiguration(UUID.randomUUID())))));
    }

    @Test void guardedWriteComparesTheFreshStateStructurallyAndPersistsBothFields() {
        jdbc.update("UPDATE public.courses SET adaptive_settings = CAST(? AS jsonb) WHERE id = ?",
                "{\"z\": 1,   \"a\": {\"y\": [1, 2]}}", COURSE);
        Map<String, Object> reordered = new LinkedHashMap<>();
        reordered.put("a", Map.of("y", List.of(1, 2)));
        reordered.put("z", 1);
        as(OWNER, Role.INSTRUCTOR, () -> service.tryWithCourseConfigurationWrite(COURSE, () -> {
            service.writeAdaptiveConfiguration(COURSE, new AdaptiveConfiguration(COURSE, false, reordered),
                    true, Map.of("policy", Map.of("n", 3)));
            return null;
        }));
        assertTrue(jdbc.queryForObject("SELECT adaptive_enabled AND adaptive_settings = CAST(? AS jsonb) FROM public.courses WHERE id = ?",
                Boolean.class, "{\"policy\": {\"n\": 3}}", COURSE));
        assertEquals(new AdaptiveConfiguration(COURSE, true, Map.of("policy", Map.of("n", 3))),
                as(OWNER, Role.INSTRUCTOR, () -> service.readAdaptiveConfiguration(COURSE)));

        // The AD08 shape: read the fresh snapshot inside the held guard, then write against it.
        as(OWNER, Role.INSTRUCTOR, () -> service.tryWithCourseConfigurationWrite(COURSE, () -> {
            AdaptiveConfiguration current = service.readAdaptiveConfiguration(COURSE);
            assertEquals("read committed", jdbc.queryForObject("SELECT current_setting('transaction_isolation')", String.class));
            service.writeAdaptiveConfiguration(COURSE, current, false, current.adaptiveSettings());
            return null;
        }));
        assertEquals(new AdaptiveConfiguration(COURSE, false, Map.of("policy", Map.of("n", 3))),
                as(OWNER, Role.INSTRUCTOR, () -> service.readAdaptiveConfiguration(COURSE)));
    }

    @Test void staleExpectedStateRollsBackTheWholeUnitAndPreservesTheNewerWriter() {
        AdaptiveConfiguration readBeforeTheGuard = as(OWNER, Role.INSTRUCTOR, () -> service.readAdaptiveConfiguration(COURSE));
        commitElsewhere("UPDATE public.courses SET adaptive_settings = '{\"newer\": true}'::jsonb WHERE id = ?", COURSE);
        assertThrows(IllegalStateException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> service.tryWithCourseConfigurationWrite(COURSE, () -> {
            jdbc.update("UPDATE public.courses SET title = 'Same unit' WHERE id = ?", COURSE);
            service.writeAdaptiveConfiguration(COURSE, readBeforeTheGuard, false, Map.of("stale", true));
            return null;
        })));
        assertEquals("Alpha", titleElsewhere(COURSE));
        assertTrue(jdbc.queryForObject("SELECT adaptive_settings = '{\"newer\": true}'::jsonb FROM public.courses WHERE id = ?",
                Boolean.class, COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void writesRequireTheHeldGuardOfTheSameCourseAndRejectInvalidStorageShapes() {
        AdaptiveConfiguration current = new AdaptiveConfiguration(COURSE, false, null);
        assertThrows(IllegalStateException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> { service.writeAdaptiveConfiguration(COURSE, current, false, Map.of("a", 1)); return null; }));
        assertThrows(IllegalStateException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false)
                .execute(status -> { service.writeAdaptiveConfiguration(COURSE, current, false, Map.of("a", 1)); return null; })));
        assertThrows(IllegalStateException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(SECOND, () -> {
            service.writeAdaptiveConfiguration(COURSE, current, false, Map.of("a", 1));
            return null;
        })));
        assertThrows(IllegalArgumentException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> {
            service.writeAdaptiveConfiguration(COURSE, current, true, null);
            return null;
        })));
        assertThrows(IllegalArgumentException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> {
            service.writeAdaptiveConfiguration(COURSE, new AdaptiveConfiguration(SECOND, false, null), false, Map.of("a", 1));
            return null;
        })));
        assertThrows(IllegalArgumentException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> {
            service.writeAdaptiveConfiguration(COURSE, current, false, Map.of("a", new Object()));
            return null;
        })));
        assertNull(jdbc.queryForObject("SELECT adaptive_settings::text FROM public.courses WHERE id = ?", String.class, COURSE));
        assertNotEquals(Boolean.TRUE, jdbc.queryForObject("SELECT adaptive_enabled FROM public.courses WHERE id = ?", Boolean.class, COURSE));
    }

    // Independent-review P2-01: the held root must survive until the unit completes.

    @Test void aSavepointRollbackInsideTheCallbackCannotCommitAStaleWriteOverTheWinner() {
        IllegalStateException[] reported = new IllegalStateException[1];
        assertCommitRefused(() -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    jdbc.execute("SAVEPOINT before_guard");
                    try {
                        service.withCourseConfigurationWrite(COURSE, () -> {
                            String stale = jdbc.queryForObject("SELECT title FROM public.courses WHERE id = ?", String.class, COURSE);
                            jdbc.execute("ROLLBACK TO SAVEPOINT before_guard");
                            commitElsewhere("UPDATE public.courses SET title = 'Intervening winner' WHERE id = ?", COURSE);
                            jdbc.update("UPDATE public.courses SET title = ? WHERE id = ?", stale + " (stale edit)", COURSE);
                            return null;
                        });
                    } catch (IllegalStateException released) {
                        reported[0] = released; // a caller that swallows the failure still cannot commit
                    }
                    return null;
                })));
        assertNotNull(reported[0], "the guard reports the released root before returning");
        assertEquals("Intervening winner", titleElsewhere(COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void aSavepointRollbackAfterTheCallbackReturnedFailsTheOuterCommit() {
        RuntimeException failure = assertThrows(RuntimeException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    jdbc.execute("SAVEPOINT before_guard");
                    String stale = service.withCourseConfigurationWrite(COURSE,
                            () -> jdbc.queryForObject("SELECT title FROM public.courses WHERE id = ?", String.class, COURSE));
                    jdbc.execute("ROLLBACK TO SAVEPOINT before_guard");
                    commitElsewhere("UPDATE public.courses SET title = 'Intervening winner' WHERE id = ?", COURSE);
                    courseRepository.updateMetadata(COURSE, stale + " (stale edit)", "Guarded course", null);
                    return null;
                })));
        assertInstanceOf(IllegalStateException.class, failure);
        assertEquals("Intervening winner", titleElsewhere(COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    // Independent-review P2-02: a direct write never discards pending JPA changes.

    @Test void pendingCourseJsonChangesAreNeverDiscardedByADirectMetadataWrite() {
        jdbc.update("UPDATE public.courses SET adaptive_settings = '{\"pending\": 1}'::jsonb WHERE id = ?", COURSE);
        assertThrows(UnexpectedRollbackException.class, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false)
                .execute(status -> {
                    entityManager.find(CourseEntity.class, COURSE).getAdaptiveSettings().put("pending", 2);
                    assertThrows(InvalidDataAccessApiUsageException.class,
                            () -> courseRepository.updateMetadata(COURSE, "Direct title", "Guarded course", null));
                    return null; // the caller caught the rejection; the unit must still not commit
                }));
        assertEquals("Alpha", titleElsewhere(COURSE));
        assertTrue(jdbc.queryForObject("SELECT adaptive_settings = '{\"pending\": 1}'::jsonb FROM public.courses WHERE id = ?",
                Boolean.class, COURSE));
    }

    @Test void aPendingChapterMergeIsNeverDiscardedByADirectReorder() {
        UUID first = chapter(COURSE, 1), second = chapter(COURSE, 2);
        String before = contentSnapshot();
        assertThrows(UnexpectedRollbackException.class, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false)
                .execute(status -> {
                    entityManager.merge(new ChapterEntity(first, COURSE, "Merged title", 1));
                    assertThrows(InvalidDataAccessApiUsageException.class,
                            () -> courseContentRepository.reorderChapters(COURSE, List.of(second, first)));
                    return null;
                }));
        assertEquals(before, contentSnapshot());
    }

    @ParameterizedTest
    @ValueSource(strings = {"course-publication", "chapter-title", "chapter-append", "lesson", "lesson-publication",
            "lesson-reorder", "material", "material-publication", "material-insert", "adaptive-settings"})
    void everyDirectWriteRejectsPendingChangesOfItsRowsAndDoomsTheUnit(String path) {
        UUID chapter = chapter(COURSE, 1);
        UUID lesson = lesson(chapter, 1), otherLesson = lesson(chapter, 2);
        UUID material = material(lesson);
        String before = contentSnapshot();
        assertThrows(UnexpectedRollbackException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    if (path.startsWith("course") || path.startsWith("adaptive")) {
                        entityManager.find(CourseEntity.class, COURSE).getAdaptiveSettings();
                        entityManager.merge(new ChapterEntity(chapter, COURSE, "Pending chapter", 1));
                    } else if (path.startsWith("chapter")) {
                        entityManager.merge(new ChapterEntity(chapter, COURSE, "Pending chapter", 1));
                    } else if (path.startsWith("lesson")) {
                        entityManager.merge(new LessonEntity(lesson, chapter, "Pending lesson", null, 1, "published"));
                    } else {
                        entityManager.merge(new LearningMaterialEntity(material, lesson, "Pending material", "text",
                                "hidden", "Pending text", null, null, null));
                    }
                    Runnable write = switch (path) {
                        case "course-publication" -> () -> courseRepository.updatePublicationStatus(COURSE, PublishStatus.HIDDEN);
                        case "adaptive-settings" -> () -> courseRepository.replaceAdaptiveConfiguration(COURSE, false, null, false, Map.of("a", 1));
                        case "chapter-title" -> () -> courseContentRepository.updateChapterTitle(COURSE, chapter, "Direct chapter");
                        case "chapter-append" -> () -> courseContentRepository.appendChapter(COURSE, UUID.randomUUID(), "Appended");
                        case "lesson" -> () -> courseContentRepository.updateLesson(chapter, lesson, "Direct lesson", null);
                        case "lesson-publication" -> () -> courseContentRepository.updateLessonPublicationStatus(chapter, lesson, PublishStatus.HIDDEN);
                        case "lesson-reorder" -> () -> courseContentRepository.reorderLessons(chapter, List.of(otherLesson, lesson));
                        case "material" -> () -> courseContentRepository.replaceMaterialContent(new LearningMaterial(material, lesson,
                                "Direct material", MaterialType.TEXT, PublishStatus.HIDDEN, "Direct text", null, null, null));
                        case "material-publication" -> () -> courseContentRepository.updateMaterialPublicationStatus(lesson, material, PublishStatus.PUBLISHED);
                        case "material-insert" -> () -> courseContentRepository.insertMaterial(new LearningMaterial(UUID.randomUUID(), lesson,
                                "Inserted", MaterialType.TEXT, PublishStatus.HIDDEN, "Inserted text", null, null, null));
                        default -> throw new IllegalArgumentException(path);
                    };
                    assertThrows(InvalidDataAccessApiUsageException.class, write::run);
                    return null;
                })));
        assertEquals(before, contentSnapshot());
    }

    @Test void cleanManagedEntitiesAreInvalidatedSoTheCommittedDirectWriteIsReadBackFresh() {
        UUID first = chapter(COURSE, 1), second = chapter(COURSE, 2);
        outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
            ChapterEntity managed = entityManager.find(ChapterEntity.class, first);
            CourseEntity course = entityManager.find(CourseEntity.class, COURSE);
            assertEquals(1, managed.getPosition());
            courseContentRepository.reorderChapters(COURSE, List.of(second, first));
            courseRepository.updateMetadata(COURSE, "Directly renamed", "Guarded course", null);
            ChapterEntity reread = entityManager.find(ChapterEntity.class, first);
            assertNotSame(managed, reread);
            assertEquals(2, reread.getPosition());
            assertNotSame(course, entityManager.find(CourseEntity.class, COURSE));
            assertEquals("Directly renamed", entityManager.find(CourseEntity.class, COURSE).getTitle());
            return null;
        });
        assertEquals("Directly renamed", titleElsewhere(COURSE));
        assertEquals(List.of(second, first), jdbc.queryForList(
                "SELECT id FROM public.chapters WHERE course_id = ? ORDER BY position", UUID.class, COURSE));
    }

    // Helpers.

    // CO06 + AD07 + AS05 + AS06 (ADR005 §§3, 5; ADR007 §§4–7): the integrated authoring flow over HTTP.

    @Test void anInstructorAuthorsStructureGraphQuestionsAndAQuizThatAnEnrolledLearnerSees() throws Exception {
        String owner = bearer(OWNER), courses = "/api/instructor/courses";
        UUID course = idOf(json(call(new Operation(HttpMethod.POST, courses,
                "{\"title\":\"Integrated\",\"description\":\"Cross-PR flow\",\"prerequisiteDescription\":null}"), owner), 201));
        UUID chapter = idOf(json(call(new Operation(HttpMethod.POST, courses + "/" + course + "/chapters",
                "{\"title\":\"Basics\"}"), owner), 201));
        UUID lesson = idOf(json(call(new Operation(HttpMethod.POST, courses + "/" + course + "/chapters/" + chapter + "/lessons",
                "{\"title\":\"Variables\",\"contentMarkdown\":\"# Variables\"}"), owner), 201));
        json(call(new Operation(HttpMethod.PUT, courses + "/" + course + "/lessons/" + lesson + "/publication",
                "{\"publicationStatus\":\"published\"}"), owner), 200);

        String base = "/api/courses/" + course;
        UUID skill = idOf(json(call(new Operation(HttpMethod.POST, base + "/skills", "{\"name\":\"Variables\"}"), owner), 201));
        noContent(call(new Operation(HttpMethod.PUT, base + "/lessons/" + lesson + "/skills/" + skill, null), owner));
        JsonNode graphRead = json(call(new Operation(HttpMethod.GET, base + "/skill-graph", null), owner), 200);
        assertEquals(lesson.toString(), graphRead.get("mappings").get(0).get("lessonId").asString(),
                "the CO06 Lesson passes the CT40 structural check of the graph read");

        String question = "{\"skillId\":\"" + skill + "\",\"prompt\":\"x = 1; x += 1; x?\",\"kind\":\"single_choice\","
                + "\"difficulty\":\"easy\",\"options\":[\"1\",\"2\"],\"correctOptions\":[false,true]}";
        UUID questionId = idOf(json(call(new Operation(HttpMethod.POST, base + "/questions", question), owner), 201));
        String quiz = "{\"title\":\"Check\",\"kind\":\"practice\",\"timeLimitSeconds\":300,\"questionIds\":[\"" + questionId + "\"]}";
        JsonNode composed = json(call(new Operation(HttpMethod.POST, base + "/quizzes", quiz), owner), 201);
        UUID quizId = idOf(composed);
        assertEquals(questionId.toString(), composed.get("questions").get(0).get("question").get("id").asString());

        // Foreign references, unauthorized actors and referenced deletes are refused without effects.
        UUID foreignSkill = skillRow(SECOND, "Foreign"), foreignQuestion = questionRow(foreignSkill);
        assertProblem(call(new Operation(HttpMethod.POST, base + "/questions",
                question.replace(skill.toString(), foreignSkill.toString())), owner), 404, null);
        assertProblem(call(new Operation(HttpMethod.POST, base + "/quizzes",
                quiz.replace(questionId.toString(), foreignQuestion.toString())), owner), 404, null);
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/lessons/" + lesson + "/skills/" + foreignSkill, null), owner), 404, null);
        String other = bearer(OTHER);
        assertEquals(404, call(new Operation(HttpMethod.POST, base + "/questions", question), other).getResponse().getStatus(),
                "the hidden Course is concealed from a non-owner");
        assertEquals(403, call(new Operation(HttpMethod.POST, base + "/quizzes", quiz), bearer(LEARNER)).getResponse().getStatus());
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/skills/" + skill, null), owner), 409, null);
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/questions/" + questionId, null), owner), 409, null);
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.questions q JOIN public.skills s ON s.id = q.skill_id "
                + "WHERE s.course_id = ?", Integer.class, course));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.quizzes WHERE course_id = ?", Integer.class, course));

        json(call(new Operation(HttpMethod.PUT, base + "/quizzes/" + quizId + "/publication",
                "{\"publicationStatus\":\"published\"}"), owner), 200);
        json(call(new Operation(HttpMethod.PUT, courses + "/" + course + "/publication",
                "{\"publicationStatus\":\"published\"}"), owner), 200);
        String learner = bearer(LEARNER);
        assertEquals(200, call(new Operation(HttpMethod.PUT, base + "/membership", null), learner).getResponse().getStatus());
        MvcResult listed = call(new Operation(HttpMethod.GET, base + "/quizzes", null), learner);
        JsonNode page = json(listed, 200);
        assertEquals(1, page.get("content").size());
        assertEquals(quizId.toString(), page.get("content").get(0).get("id").asString());
        assertEquals(1, page.get("content").get(0).get("questionCount").asInt());
        String body = listed.getResponse().getContentAsString();
        assertFalse(body.contains("correctOptions") || body.contains("x += 1"), body);

        // Published and then attempted quizzes stay frozen even after hiding.
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/quizzes/" + quizId, quiz), owner), 409, null);
        json(call(new Operation(HttpMethod.PUT, base + "/quizzes/" + quizId + "/publication",
                "{\"publicationStatus\":\"hidden\"}"), owner), 200);
        jdbc.update("INSERT INTO public.attempts (id,user_id,quiz_id,attempt_number,started_at,expires_at) "
                + "VALUES (?,?,?,1,now(),now() + interval '5 minutes')", UUID.randomUUID(), LEARNER, quizId);
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/quizzes/" + quizId, quiz), owner), 409, null);
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/quizzes/" + quizId, null), owner), 409, null);
    }

    @ParameterizedTest @ValueSource(booleans = {true, false})
    void composingAQuizWithAQuestionBeingDeletedWaitsAndRereadsTheCommittedBank(boolean deleteCommits) throws Exception {
        UUID question = questionRow(skillRow(COURSE, "Tagged"));
        CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<Object> deleter = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> {
            questionBank.delete(COURSE, question);
            entered.countDown();
            await(release);
            if (!deleteCommits) throw new IllegalStateException("deleter rolls back");
            return null;
        })));
        await(entered);
        Future<Object> composer = workers.submit(() -> as(OWNER, Role.INSTRUCTOR,
                () -> quizService.create(COURSE, new QuizInput("Race", "practice", 60, List.of(question)))));
        awaitLockWaiters(1);
        assertFalse(composer.isDone(), "composition waits on the Course root held by the question writer");
        release.countDown();
        if (deleteCommits) {
            deleter.get(WAIT_SECONDS, TimeUnit.SECONDS);
            assertTrue(failureOf(composer) instanceof ResourceNotFoundException, "the deleted question is no longer selectable");
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.quizzes WHERE course_id = ?", Integer.class, COURSE));
        } else {
            failureOf(deleter);
            composer.get(WAIT_SECONDS, TimeUnit.SECONDS);
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.quiz_questions WHERE question_id = ?", Integer.class, question));
        }
    }

    @Test void aQuizCannotComposeAQuestionOfAnotherCourse() {
        UUID theirs = skillRow(SECOND, "Theirs"), foreignQuestion = questionRow(theirs);
        assertThrows(ResourceNotFoundException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> quizService.create(COURSE, new QuizInput("Mixed", "practice", 60, List.of(foreignQuestion)))));
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.quizzes WHERE course_id IN (?,?)", Integer.class, COURSE, SECOND));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    // AS06 CT23.composition (ADR007 §§5, 8): quiz writes, attempt start and the Course root. Attempt
    // start (AS08) is not implemented; a separate connection plays it in the contract's lock order.

    @Test void aStoredQuizKeepsItsCourseAndAReplacementWritesOnlyItsDefinition() {
        UUID quiz = quizRow(COURSE);
        TransactionTemplate unit = outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false);
        // An integrity failure (the repository's translated IllegalStateException), never a client error.
        RuntimeException refused = assertThrows(RuntimeException.class, () -> unit.execute(status ->
                quizRepository.save(new Quiz(quiz, SECOND, "Moved", "test", 90, "published"))));
        assertFalse(refused instanceof BusinessRuleException || refused instanceof ResourceNotFoundException, refused::toString);
        assertEquals("Draft|practice|60|hidden|" + COURSE, quizStateElsewhere(quiz));
        unit.execute(status -> quizRepository.save(new Quiz(quiz, COURSE, "Renamed", "test", 90, "published")));
        assertEquals("Renamed|test|90|published|" + COURSE, quizStateElsewhere(quiz));
    }

    /**
     * B3-O04 fault injection on the real schema, over HTTP: a test-only trigger fails each quiz write
     * part-way through. Create and replace fail on the second new member, after the old membership was
     * deleted and the first new row written; delete fails on the quiz row after its membership rows
     * were deleted; publication fails on the quiz row update. Each is a safe 500 that names no
     * internal detail, and the whole unit rolls back: no new quiz, the stored definition, membership
     * and positions exactly as before, and the Course root released.
     */
    @ParameterizedTest @ValueSource(strings = {"create", "update", "delete", "publish"})
    void aFaultPartWayThroughAQuizWriteRestoresTheQuizAndItsMembership(String operation) throws Exception {
        UUID skill = skillRow(COURSE, "Tagged");
        UUID first = questionRow(skill), second = questionRow(skill), third = questionRow(skill);
        UUID quiz = quizRow(COURSE);
        memberRow(quiz, first, 1);
        memberRow(quiz, second, 2);
        String before = quizStateElsewhere(quiz) + " " + membersElsewhere(quiz);
        assertEquals("Draft|practice|60|hidden|" + COURSE + " " + first + "@1," + second + "@2", before);

        String table = operation.equals("create") || operation.equals("update") ? "quiz_questions" : "quizzes";
        String when = switch (operation) {
            case "create", "update" -> "BEFORE INSERT ON public.quiz_questions FOR EACH ROW WHEN (NEW.question_id = '" + first + "'::uuid)";
            case "delete" -> "BEFORE DELETE ON public.quizzes FOR EACH ROW WHEN (OLD.id = '" + quiz + "'::uuid)";
            default -> "BEFORE UPDATE ON public.quizzes FOR EACH ROW WHEN (OLD.id = '" + quiz + "'::uuid)";
        };
        String base = "/api/courses/" + COURSE;
        String replacement = "{\"title\":\"Edited\",\"kind\":\"test\",\"timeLimitSeconds\":90,\"questionIds\":[\""
                + third + "\",\"" + first + "\"]}";
        Operation write = switch (operation) {
            case "create" -> new Operation(HttpMethod.POST, base + "/quizzes", replacement);
            case "update" -> new Operation(HttpMethod.PUT, base + "/quizzes/" + quiz, replacement);
            case "delete" -> new Operation(HttpMethod.DELETE, base + "/quizzes/" + quiz, null);
            default -> new Operation(HttpMethod.PUT, base + "/quizzes/" + quiz + "/publication", "{\"publicationStatus\":\"published\"}");
        };
        String owner = bearer(OWNER);
        jdbc.execute("CREATE FUNCTION public.as06_injected_fault() RETURNS trigger LANGUAGE plpgsql AS "
                + "$$ BEGIN RAISE EXCEPTION 'as06 injected fault'; END $$");
        try {
            jdbc.execute("CREATE TRIGGER as06_injected_fault " + when + " EXECUTE FUNCTION public.as06_injected_fault()");
            MvcResult failed = call(write, owner);
            assertProblem(failed, 500, null);
            assertEquals("no-store", failed.getResponse().getHeader("Cache-Control"));
            assertFalse(failed.getResponse().getContentAsString().contains("injected"), failed.getResponse().getContentAsString());
        } finally {
            jdbc.execute("DROP TRIGGER IF EXISTS as06_injected_fault ON public." + table);
            jdbc.execute("DROP FUNCTION IF EXISTS public.as06_injected_fault()");
        }

        assertEquals(before, quizStateElsewhere(quiz) + " " + membersElsewhere(quiz), "the stored quiz and membership are restored");
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.quizzes WHERE course_id = ?", Integer.class, COURSE));
        assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM public.quiz_questions WHERE question_id IN (?,?,?)",
                Integer.class, first, second, third));
        assertFalse(rootLockedElsewhere(COURSE));
        // Without the fault the same request commits, so the rollback above came from the injected failure.
        json(call(write, owner), operation.equals("create") ? 201 : 200);
    }

    /**
     * ADR007 §7: admission, count, rows and membership counts of a quiz list come from one REPEATABLE
     * READ snapshot. Between the count and the ordered page query another connection commits a new
     * quiz that sorts first, publishes a hidden quiz and adds a member to the listed quiz; the page
     * shows none of it and agrees with its count, for the owner's list and the Learner's list.
     */
    @ParameterizedTest @ValueSource(strings = {"owner", "learner"})
    void aQuizListIsOneSnapshotEvenWhenAWriterCommitsBetweenItsCountAndItsPage(String audience) {
        UUID skill = skillRow(COURSE, "Listed"), first = questionRow(skill), second = questionRow(skill);
        UUID listed = quizRow(COURSE), hidden = quizRow(COURSE), late = UUID.randomUUID();
        jdbc.update("UPDATE public.quizzes SET title = 'B listed', publication_status = 'published' WHERE id = ?", listed);
        jdbc.update("UPDATE public.quizzes SET title = 'C hidden' WHERE id = ?", hidden);
        memberRow(listed, first, 1);
        jdbc.update("INSERT INTO public.enrollments (id,user_id,course_id,status) VALUES (?,?,?,'active')",
                UUID.randomUUID(), LEARNER, COURSE);
        BEFORE_QUIZ_PAGE.set(() -> {
            commitSqlElsewhere("INSERT INTO public.quizzes (id,course_id,title,kind,time_limit_seconds,publication_status) "
                    + "VALUES (?,?,'A late','practice',60,'published')", late, COURSE);
            commitSqlElsewhere("UPDATE public.quizzes SET publication_status = 'published' WHERE id = ?", hidden);
            commitSqlElsewhere("INSERT INTO public.quiz_questions (id,quiz_id,question_id,position) VALUES (?,?,?,2)",
                    UUID.randomUUID(), listed, second);
        });
        Supplier<List<String>> list = () -> audience.equals("owner")
                ? rows(as(OWNER, Role.INSTRUCTOR, () -> quizService.listOwned(COURSE, 0, 20)),
                        quiz -> quiz.title() + ":" + quiz.questionCount() + ":" + quiz.questions().size())
                : rows(as(LEARNER, Role.LEARNER, () -> quizService.listForLearner(COURSE, 0, 20)),
                        quiz -> quiz.title() + ":" + quiz.questionCount());
        List<String> during = list.get();
        assertNull(BEFORE_QUIZ_PAGE.get(), "the concurrent commits ran between the list's count and page");
        // Owner rows are title:questionCount:questions, Learner rows title:questionCount (no definitions).
        assertEquals(audience.equals("owner") ? List.of("total=2", "B listed:1:1", "C hidden:0:0") : List.of("total=1", "B listed:1"),
                during);
        assertEquals(audience.equals("owner") ? List.of("total=3", "A late:0:0", "B listed:2:2", "C hidden:0:0")
                : List.of("total=3", "A late:0", "B listed:2", "C hidden:0"), list.get());
    }

    /** The page's total, then one formatted row per element in page order. */
    private static <T> List<String> rows(PageResponse<T> page, java.util.function.Function<T, String> row) {
        List<String> rows = new ArrayList<>();
        rows.add("total=" + page.totalElements());
        page.content().forEach(element -> rows.add(row.apply(element)));
        return rows;
    }

    private void memberRow(UUID quiz, UUID question, int position) {
        jdbc.update("INSERT INTO public.quiz_questions (id,quiz_id,question_id,position) VALUES (?,?,?,?)",
                UUID.randomUUID(), quiz, question, position);
    }

    /** Committed membership as {@code question@position} in position order, on a separate connection. */
    private String membersElsewhere(UUID quiz) {
        return queryElsewhere("SELECT string_agg(question_id::text || '@' || position, ',' ORDER BY position) "
                + "FROM public.quiz_questions WHERE quiz_id = ?", quiz).getFirst();
    }

    @ParameterizedTest
    @CsvSource({"delete,true", "delete,false", "update,true", "update,false"})
    void anAttemptStartHoldingTheRootFreezesTheQuizBeforeAWaitingEditOrDelete(String operation, boolean starterCommits)
            throws Exception {
        UUID quiz = quizRow(COURSE);
        Connection starter = holdRootElsewhere(COURSE);
        insertAttempt(starter, quiz);
        Future<Object> writer = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> operation.equals("delete")
                ? quizService.delete(COURSE, quiz)
                : quizService.update(COURSE, quiz, new QuizInput("Edited", "test", 90, List.of()))));
        awaitLockWaiters(1);
        assertFalse(writer.isDone(), "the quiz writer waits on the Course root held by the attempt start");
        if (starterCommits) starter.commit(); else starter.rollback();
        if (starterCommits) {
            BusinessRuleException frozen = assertInstanceOf(BusinessRuleException.class, failureOf(writer));
            assertEquals(409, frozen.getStatus().value());
            assertEquals("Draft|practice|60|hidden|" + COURSE, quizStateElsewhere(quiz));
        } else {
            writer.get(WAIT_SECONDS, TimeUnit.SECONDS);
            assertEquals(operation.equals("delete") ? "none" : "Edited|test|90|hidden|" + COURSE, quizStateElsewhere(quiz));
        }
    }

    @ParameterizedTest
    @CsvSource({"delete,true", "delete,false", "update,true", "update,false"})
    void aQuizWriterHoldingTheRootAndQuizRowMakesAnAttemptStartWaitForItsOutcome(String operation, boolean starterTakesRoot)
            throws Exception {
        UUID quiz = quizRow(COURSE);
        CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<Object> writer = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> {
            Object result = operation.equals("delete") ? quizService.delete(COURSE, quiz)
                    : quizService.update(COURSE, quiz, new QuizInput("Edited", "test", 90, List.of()));
            entered.countDown();
            await(release);
            return result;
        })));
        await(entered);
        // Without the root, the attempt's foreign-key check still waits on the quiz row lock.
        Future<String> starter = workers.submit(() -> {
            try (Connection connection = dataSource.getConnection()) {
                connection.setAutoCommit(false);
                if (starterTakesRoot) {
                    try (PreparedStatement lock = connection.prepareStatement("SELECT id FROM public.courses WHERE id = ? FOR UPDATE")) {
                        lock.setObject(1, COURSE);
                        lock.executeQuery().close();
                    }
                }
                try {
                    insertAttempt(connection, quiz);
                    connection.commit();
                    return "started";
                } catch (SQLException refused) {
                    connection.rollback();
                    return refused.getSQLState();
                }
            }
        });
        awaitLockWaiters(1);
        assertFalse(starter.isDone(), "the attempt start waits for the quiz writer's unit");
        release.countDown();
        writer.get(WAIT_SECONDS, TimeUnit.SECONDS);
        if (operation.equals("delete")) {
            assertEquals("23503", starter.get(WAIT_SECONDS, TimeUnit.SECONDS), "the deleted quiz cannot be started");
            assertEquals("none", quizStateElsewhere(quiz));
        } else {
            assertEquals("started", starter.get(WAIT_SECONDS, TimeUnit.SECONDS));
            assertEquals("Edited|test|90|hidden|" + COURSE, quizStateElsewhere(quiz), "the attempt freezes the committed definition");
            BusinessRuleException frozen = assertThrows(BusinessRuleException.class, () -> as(OWNER, Role.INSTRUCTOR,
                    () -> quizService.update(COURSE, quiz, new QuizInput("Again", "test", 90, List.of()))));
            assertEquals(409, frozen.getStatus().value());
        }
    }

    private static void insertAttempt(Connection connection, UUID quiz) throws SQLException {
        try (PreparedStatement insert = connection.prepareStatement("INSERT INTO public.attempts "
                + "(id,user_id,quiz_id,attempt_number,started_at,expires_at) VALUES (?,?,?,1,now(),now() + interval '5 minutes')")) {
            insert.setObject(1, UUID.randomUUID());
            insert.setObject(2, LEARNER);
            insert.setObject(3, quiz);
            insert.executeUpdate();
        }
    }

    /** Committed quiz row on a separate connection, or "none". */
    private String quizStateElsewhere(UUID quiz) {
        try (Connection connection = dataSource.getConnection(); PreparedStatement read = connection.prepareStatement(
                "SELECT concat_ws('|', title, kind, time_limit_seconds, publication_status, course_id) FROM public.quizzes WHERE id = ?")) {
            read.setObject(1, quiz);
            try (ResultSet row = read.executeQuery()) {
                return row.next() ? row.getString(1) : "none";
            }
        } catch (SQLException failure) {
            throw new IllegalStateException(failure);
        }
    }

    /**
     * The commit is refused and rolled back. Spring runs beforeCommit before it inspects the
     * rollback-only flag, so the guard's pre-commit check (IllegalStateException) may report the
     * refusal instead of UnexpectedRollbackException; callers assert the database outcome too.
     */
    // AD07 B1-O01/O11: the skill graph through the production security chain (ADR005 §8.1).

    @Test void everyGraphOperationAdmitsOnlyTheOwningInstructorBeforeAnyDescendantLookupOrWrite() throws Exception {
        UUID skill = UUID.randomUUID(), other = UUID.randomUUID(), lesson = UUID.randomUUID();
        for (UUID course : List.of(COURSE, HIDDEN)) {
            for (Operation operation : operations(course, skill, other, lesson)) {
                assertEquals(401, call(operation, null).getResponse().getStatus(), operation::toString);
                assertEquals(403, call(operation, bearer(LEARNER)).getResponse().getStatus(), operation::toString);
                assertEquals(403, call(operation, bearer(ADMIN)).getResponse().getStatus(), operation::toString);
                MvcResult nonOwner = call(operation, bearer(OTHER));
                // Published non-owner 403; hidden Course concealed as 404 (ADR001 §12.4 stages 3-4).
                assertEquals(course.equals(HIDDEN) ? 404 : 403, nonOwner.getResponse().getStatus(), operation::toString);
                assertProblem(nonOwner);
            }
        }
        assertEquals(0, graphRows());
    }

    @Test void theOwnerAuthorsTheGraphOverHttpWithIdempotentPairsAndContractStatuses() throws Exception {
        UUID lesson = lesson(chapter(COURSE, 1), 1), foreignLesson = lesson(chapter(SECOND, 1), 1);
        UUID foreignSkill = skillRow(SECOND, "Foreign");
        String owner = bearer(OWNER), base = "/api/courses/" + COURSE;

        JsonNode empty = json(call(new Operation(HttpMethod.GET, base + "/skill-graph", null), owner), 200);
        assertEquals(COURSE.toString(), empty.get("courseId").asString());
        assertEquals(0, empty.get("skills").size() + empty.get("prerequisites").size() + empty.get("mappings").size());

        JsonNode created = json(call(new Operation(HttpMethod.POST, base + "/skills", "{\"name\":\"Variables\"}"), owner), 201);
        UUID a = UUID.fromString(created.get("id").asString());
        assertEquals("Variables", created.get("name").asString());
        assertTrue(created.has("description") && created.get("description").isNull(), "description is present and null");
        UUID b = UUID.fromString(json(call(new Operation(HttpMethod.POST, base + "/skills",
                "{\"name\":\"Loops\",\"description\":\"for and while\"}"), owner), 201).get("id").asString());

        JsonNode replaced = json(call(new Operation(HttpMethod.PUT, base + "/skills/" + b, "{\"name\":\"Iteration\"}"), owner), 200);
        assertEquals(b.toString(), replaced.get("id").asString());
        assertTrue(replaced.get("description").isNull(), "omitted description is replaced with null");
        assertEquals("Iteration", jdbc.queryForObject("SELECT name FROM public.skills WHERE id = ? AND course_id = ?",
                String.class, b, COURSE));

        String ab = base + "/skills/" + a + "/prerequisites/" + b, ba = base + "/skills/" + b + "/prerequisites/" + a;
        for (int repeat = 0; repeat < 2; repeat++) {
            noContent(call(new Operation(HttpMethod.PUT, ab, null), owner));
        }
        assertEquals(List.of(a + "->" + b), edgesElsewhere(COURSE));
        assertProblem(call(new Operation(HttpMethod.PUT, ba, null), owner), 409, "This prerequisite would create a cycle.");
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/skills/" + a + "/prerequisites/" + a, null), owner), 400, "A skill cannot be its own prerequisite.");
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/skills/" + a + "/prerequisites/" + a, null), owner), 400, "A skill cannot be its own prerequisite.");
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/skills/" + a + "/prerequisites/" + foreignSkill, null), owner), 404, null);
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/skills/" + UUID.randomUUID() + "/prerequisites/" + a, null), owner), 404, null);
        assertEquals(List.of(a + "->" + b), edgesElsewhere(COURSE));

        String map = base + "/lessons/" + lesson + "/skills/" + a;
        for (int repeat = 0; repeat < 2; repeat++) {
            noContent(call(new Operation(HttpMethod.PUT, map, null), owner));
        }
        assertEquals(List.of(lesson + "->" + a), mappingsElsewhere());
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/lessons/" + foreignLesson + "/skills/" + a, null), owner), 404, null);
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/lessons/" + lesson + "/skills/" + foreignSkill, null), owner), 404, null);
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/lessons/" + foreignLesson + "/skills/" + a, null), owner), 404, null);
        assertEquals(List.of(lesson + "->" + a), mappingsElsewhere());

        JsonNode read = json(call(new Operation(HttpMethod.GET, base + "/skill-graph", null), owner), 200);
        List<String> expectedSkills = sortedText(a, b);
        assertEquals(expectedSkills, List.of(read.get("skills").get(0).get("id").asString(), read.get("skills").get(1).get("id").asString()));
        assertEquals(a.toString(), read.get("prerequisites").get(0).get("skillId").asString());
        assertEquals(b.toString(), read.get("prerequisites").get(0).get("prerequisiteSkillId").asString());
        assertEquals(lesson.toString(), read.get("mappings").get(0).get("lessonId").asString());

        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/skills/" + a, null), owner), 409, "A referenced skill cannot be deleted.");
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/skills/" + UUID.randomUUID(), null), owner), 404, null);
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/skills/" + foreignSkill, null), owner), 404, null);
        for (int repeat = 0; repeat < 2; repeat++) {
            noContent(call(new Operation(HttpMethod.DELETE, map, null), owner));
            noContent(call(new Operation(HttpMethod.DELETE, ab, null), owner));
        }
        assertEquals(List.of(), mappingsElsewhere());
        assertEquals(List.of(), edgesElsewhere(COURSE));
        noContent(call(new Operation(HttpMethod.DELETE, base + "/skills/" + a, null), owner));
        assertEquals(List.of(b.toString()), jdbc.queryForList("SELECT id::text FROM public.skills WHERE course_id = ?", String.class, COURSE));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.skills WHERE id = ?", Integer.class, foreignSkill));
    }

    @Test void malformedRequestsAreBadRequestsWithoutEffectsAndTheOwnerMayAuthorAHiddenCourse() throws Exception {
        String owner = bearer(OWNER), skills = "/api/courses/" + COURSE + "/skills";
        assertProblem(call(new Operation(HttpMethod.GET, "/api/courses/not-a-uuid/skill-graph", null), owner), 400, null);
        assertProblem(call(new Operation(HttpMethod.GET, "/api/courses/" + COURSE + "/skill-graph?page=1", null), owner), 400, null);
        assertProblem(call(new Operation(HttpMethod.PUT, skills + "/" + UUID.randomUUID() + "/prerequisites/x", null), owner), 400, null);
        for (String body : List.of("{}", "{\"name\":null}", "{\"name\":\"  \"}", "{\"name\":\"\\u2003\"}", "{\"name\":\"\\u0000\"}",
                "{\"name\":5}", "{\"name\":\"A\",\"description\":\"\"}", "{\"name\":\"A\",\"description\":\" \\t\"}", "{\"name\":\"A\",\"description\":\"\\u2003\"}",
                "{\"name\":\"A\",\"description\":7}", "{\"name\":\"A\",\"courseId\":\"" + SECOND + "\"}",
                "{\"name\":\"A\",\"id\":\"" + UUID.randomUUID() + "\"}", "[]", "null", "\"A\"", "{\"name\":\"A\"", "",
                "{\"name\":\"A\"} {\"name\":\"B\"}", "{\"name\":\"A\"}x", "{\"name\":[\"A\"]}", "{\"name\":{\"text\":\"A\"}}")) {
            assertProblem(call(new Operation(HttpMethod.POST, skills, body), owner), 400, null);
        }
        MvcResult text = mvc.perform(request(HttpMethod.POST, skills).header("Authorization", owner)
                .contentType(MediaType.TEXT_PLAIN).content("{\"name\":\"A\"}")).andReturn();
        assertEquals(415, text.getResponse().getStatus());
        assertEquals(0, graphRows());

        JsonNode hidden = json(call(new Operation(HttpMethod.POST, "/api/courses/" + HIDDEN + "/skills", "{\"name\":\"Draft skill\"}"), owner), 201);
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.skills WHERE id = ? AND course_id = ?", Integer.class,
                UUID.fromString(hidden.get("id").asString()), HIDDEN));
        assertProblem(call(new Operation(HttpMethod.GET, "/api/courses/" + UUID.randomUUID() + "/skill-graph", null), owner), 404, null);
    }

    @Test void aRepeatedBodyMemberIsAMalformedClosedObjectAndWritesNothing() throws Exception {
        String owner = bearer(OWNER), skills = "/api/courses/" + COURSE + "/skills";
        UUID existing = skillRow(COURSE, "Existing");
        for (String body : List.of("{\"name\":\"First\",\"name\":\"Second\"}",
                "{\"name\":\"A\",\"description\":null,\"description\":\"B\"}", "{\"name\":\"A\",\"name\":null}")) {
            assertProblem(call(new Operation(HttpMethod.POST, skills, body), owner), 400, null);
            assertProblem(call(new Operation(HttpMethod.PUT, skills + "/" + existing, body), owner), 400, null);
        }
        assertEquals("Existing", jdbc.queryForObject("SELECT name FROM public.skills WHERE id = ?", String.class, existing));
        assertEquals(1, graphRows());
    }

    @Test void unpairedSurrogatesAreBadRequestsWithoutEffectsAndSupplementaryTextRoundTripsUnchanged() throws Exception {
        String owner = bearer(OWNER), skills = "/api/courses/" + COURSE + "/skills";
        UUID existing = skillRow(COURSE, "Existing");
        jdbc.update("UPDATE public.skills SET description = 'Kept' WHERE id = ?", existing);
        String before = graphState();
        // JSON escapes reach Java as unpaired UTF-16 surrogates; the driver would have stored them as '?'.
        for (String unpaired : List.of("\\ud800", "\\udc00", "Loops \\ud83d", "\\ude00 Loops", "\\ud83d\\ude00\\ud800")) {
            for (String body : List.of("{\"name\":\"" + unpaired + "\"}",
                    "{\"name\":\"Loops\",\"description\":\"" + unpaired + "\"}")) {
                assertProblem(call(new Operation(HttpMethod.POST, skills, body), owner), 400, null);
                assertProblem(call(new Operation(HttpMethod.PUT, skills + "/" + existing, body), owner), 400, null);
            }
        }
        assertEquals(before, graphState(), "no INSERT or UPDATE reached PostgreSQL");
        assertFalse(rootLockedElsewhere(COURSE));

        // Valid surrogate pairs (supplementary characters) and a non-space Mongolian vowel separator persist exactly.
        String name = "Graphs 𝔸 😀", description = "᠎ pairs 􏿿";
        JsonNode created = json(call(new Operation(HttpMethod.POST, skills,
                "{\"name\":\"Graphs \\ud835\\udd38 \\ud83d\\ude00\",\"description\":\"\\u180e pairs \\udbff\\udfff\"}"), owner), 201);
        UUID createdId = UUID.fromString(created.get("id").asString());
        assertEquals(name, created.get("name").asString());
        assertEquals(description, created.get("description").asString());
        JsonNode replaced = json(call(new Operation(HttpMethod.PUT, skills + "/" + existing,
                "{\"name\":\"" + name + "\",\"description\":\"" + description + "\"}"), owner), 200);
        assertEquals(name, replaced.get("name").asString());
        assertEquals(description, replaced.get("description").asString());
        String utf8 = HexFormat.of().formatHex((name + "|" + description).getBytes(StandardCharsets.UTF_8));
        for (UUID skill : List.of(createdId, existing)) {
            assertEquals(utf8, jdbc.queryForObject("SELECT encode(convert_to(name || '|' || description, 'UTF8'), 'hex') "
                    + "FROM public.skills WHERE id = ?", String.class, skill), "persisted bytes equal the accepted text");
        }
        JsonNode graphRead = json(call(new Operation(HttpMethod.GET, "/api/courses/" + COURSE + "/skill-graph", null), owner), 200);
        assertEquals(2, graphRead.get("skills").size());
        for (JsonNode skill : graphRead.get("skills")) {
            assertEquals(name, skill.get("name").asString());
            assertEquals(description, skill.get("description").asString());
        }
    }

    @Test void aCorruptPersistedGraphFailsClosedWithASafeServerError() throws Exception {
        UUID a = skillRow(COURSE, "A"), b = skillRow(COURSE, "B");
        edgeRow(COURSE, a, b);
        edgeRow(COURSE, b, a);
        MvcResult read = call(new Operation(HttpMethod.GET, "/api/courses/" + COURSE + "/skill-graph", null), bearer(OWNER));
        assertProblem(read, 500, "An unexpected error occurred.");
        String body = read.getResponse().getContentAsString();
        assertFalse(body.contains(a.toString()) || body.contains("cycl") || body.contains("SQL"), body);
        assertProblem(call(new Operation(HttpMethod.PUT, "/api/courses/" + COURSE + "/skills/" + a + "/prerequisites/"
                + skillRow(COURSE, "C"), null), bearer(OWNER)), 500, null);
        assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM public.skill_prerequisites WHERE course_id = ?", Integer.class, COURSE));
    }

    // AD07 B1-O11: referenced skills and foreign keys.

    @Test void referencedSkillsConflictWithoutCascadeAndAnUnreferencedSkillIsDeleted() {
        UUID dependent = skillRow(COURSE, "Dependent"), prerequisite = skillRow(COURSE, "Prerequisite");
        UUID mapped = skillRow(COURSE, "Mapped"), questioned = skillRow(COURSE, "Questioned");
        UUID mastered = skillRow(COURSE, "Mastered"), free = skillRow(COURSE, "Free");
        UUID lesson = lesson(chapter(COURSE, 1), 1);
        edgeRow(COURSE, dependent, prerequisite);
        jdbc.update("INSERT INTO public.lesson_skills (id,lesson_id,skill_id) VALUES (?,?,?)", UUID.randomUUID(), lesson, mapped);
        jdbc.update("INSERT INTO public.questions (id,skill_id,prompt,kind,difficulty,options,correct_options) "
                + "VALUES (?,?,'Pick one','true_false','easy',ARRAY['True','False'],ARRAY[true,false])", UUID.randomUUID(), questioned);
        jdbc.update("INSERT INTO public.learner_skill_masteries (id,user_id,skill_id,state) VALUES (?,?,?,'learning')",
                UUID.randomUUID(), LEARNER, mastered);
        String before = graphState();

        for (UUID referenced : List.of(dependent, prerequisite, mapped, questioned, mastered)) {
            BusinessRuleException refused = assertThrows(BusinessRuleException.class,
                    () -> as(OWNER, Role.INSTRUCTOR, () -> { graph.deleteSkill(COURSE, referenced); return null; }));
            assertEquals(409, refused.getStatus().value());
            assertEquals("A referenced skill cannot be deleted.", refused.getPublicDetail());
            assertFalse(rootLockedElsewhere(COURSE), "the refused unit rolled back and released the root");
        }
        assertEquals(before, graphState());
        as(OWNER, Role.INSTRUCTOR, () -> { graph.deleteSkill(COURSE, free); return null; });
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.skills WHERE id = ?", Integer.class, free));
        assertEquals(5, jdbc.queryForObject("SELECT count(*) FROM public.skills WHERE course_id = ?", Integer.class, COURSE));
    }

    @Test void crossCourseReferencesAreConcealedAndWriteNothing() {
        UUID a = skillRow(COURSE, "A"), foreign = skillRow(SECOND, "Foreign");
        UUID lesson = lesson(chapter(COURSE, 1), 1), foreignLesson = lesson(chapter(SECOND, 1), 1);
        List<org.junit.jupiter.api.function.Executable> attempts = List.of(
                () -> graph.addPrerequisite(COURSE, a, foreign),
                () -> graph.addPrerequisite(COURSE, foreign, a),
                () -> graph.removePrerequisite(COURSE, a, foreign),
                () -> graph.mapLesson(COURSE, foreignLesson, a),
                () -> graph.mapLesson(COURSE, lesson, foreign),
                () -> graph.unmapLesson(COURSE, lesson, foreign),
                () -> graph.updateSkill(COURSE, foreign, "Renamed", null),
                () -> graph.deleteSkill(COURSE, foreign),
                () -> graph.requireSkillInCourse(COURSE, foreign));
        for (var attempt : attempts) {
            as(OWNER, Role.INSTRUCTOR, () -> assertThrows(ResourceNotFoundException.class, attempt));
        }
        assertEquals(List.of(), edgesElsewhere(COURSE));
        assertEquals(List.of(), mappingsElsewhere());
        assertEquals("Foreign", jdbc.queryForObject("SELECT name FROM public.skills WHERE id = ?", String.class, foreign));
    }

    // AD07 CT40.skill-tag producers (ADR005 §3.2) against real Course ownership.

    @Test void skillLookupBoundariesAdmitTheOwnerAndWorkInsideTheConsumersGuard() {
        UUID a = skillRow(COURSE, "A"), b = skillRow(COURSE, "B");
        skillRow(SECOND, "Elsewhere");
        List<UUID> expected = sortedText(a, b).stream().map(UUID::fromString).toList();
        assertEquals(expected, as(OWNER, Role.INSTRUCTOR, () -> graph.readSkillIds(COURSE)));
        assertEquals(List.of(), as(OWNER, Role.INSTRUCTOR, () -> graph.readSkillIds(HIDDEN)));
        as(OWNER, Role.INSTRUCTOR, () -> { graph.requireSkillInCourse(COURSE, a); return null; });
        as(OWNER, Role.INSTRUCTOR, () -> assertThrows(ResourceNotFoundException.class, () -> graph.requireSkillInCourse(COURSE, UUID.randomUUID())));
        as(OWNER, Role.INSTRUCTOR, () -> assertThrows(ResourceNotFoundException.class, () -> graph.readSkillIds(UUID.randomUUID())));
        as(OTHER, Role.INSTRUCTOR, () -> assertThrows(AccessDeniedException.class, () -> graph.readSkillIds(COURSE)));
        as(OTHER, Role.INSTRUCTOR, () -> assertThrows(ResourceNotFoundException.class, () -> graph.requireSkillInCourse(HIDDEN, a)));
        as(LEARNER, Role.LEARNER, () -> assertThrows(AccessDeniedException.class, () -> graph.requireSkillInCourse(COURSE, a)));
        assertThrows(AuthenticationCredentialsNotFoundException.class, () -> graph.readSkillIds(COURSE));
        assertThrows(IllegalArgumentException.class, () -> graph.requireSkillInCourse(COURSE, null));

        // Assessment validates tags under its own guard: the lookups join that unit and read committed state.
        commitElsewhere("INSERT INTO public.skills (id,course_id,name) VALUES ('" + UUID.randomUUID() + "', ?, 'Late')", COURSE);
        List<UUID> inGuard = as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> {
            graph.requireSkillInCourse(COURSE, b);
            return graph.readSkillIds(COURSE);
        }));
        assertEquals(3, inGuard.size());
        assertEquals(inGuard.stream().sorted(java.util.Comparator.comparing(UUID::toString)).toList(), inGuard);
    }

    // AD07 B1-O03/O04: Course-root serialization, independence and rollback on PostgreSQL.

    @ParameterizedTest @ValueSource(booleans = {true, false})
    void reverseEdgesRaceOnTheCourseRootAndTheWaiterRecomputesAgainstTheCommittedWinner(boolean winnerCommits) throws Exception {
        UUID a = skillRow(COURSE, "A"), b = skillRow(COURSE, "B");
        CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<Object> winner = workers.submit(() -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    graph.addPrerequisite(COURSE, a, b);
                    entityManager.flush();
                    entered.countDown();
                    await(release);
                    if (!winnerCommits) throw new IllegalStateException("winner rolls back");
                    return null;
                })));
        await(entered);
        assertEquals(List.of(), edgesElsewhere(COURSE), "the winner's edge is not yet committed");
        Future<Object> waiter = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> {
            graph.addPrerequisite(COURSE, b, a);
            return null;
        }));
        awaitLockWaiters(1);
        assertFalse(waiter.isDone(), "the reverse edge waits for the Course root");
        release.countDown();
        if (winnerCommits) {
            winner.get(WAIT_SECONDS, TimeUnit.SECONDS);
            BusinessRuleException cycle = assertInstanceOf(BusinessRuleException.class, failureOf(waiter));
            assertEquals(409, cycle.getStatus().value());
            assertEquals(List.of(a + "->" + b), edgesElsewhere(COURSE));
        } else {
            failureOf(winner);
            waiter.get(WAIT_SECONDS, TimeUnit.SECONDS);
            assertEquals(List.of(b + "->" + a), edgesElsewhere(COURSE));
        }
        GraphSnapshot finalGraph = as(OWNER, Role.INSTRUCTOR, () -> graph.readGraph(COURSE));
        assertEquals(1, finalGraph.prerequisites().size(), "the committed graph stays acyclic");
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void graphWritesOnIndependentCoursesDoNotShareTheGuard() throws Exception {
        UUID a = skillRow(COURSE, "A"), b = skillRow(COURSE, "B"), c = skillRow(SECOND, "C"), d = skillRow(SECOND, "D");
        CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<Object> holder = workers.submit(() -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    graph.addPrerequisite(COURSE, a, b);
                    entered.countDown();
                    await(release);
                    return null;
                })));
        await(entered);
        Future<Object> other = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> {
            graph.addPrerequisite(SECOND, c, d);
            graph.mapLesson(SECOND, lesson(chapter(SECOND, 1), 1), c);
            return null;
        }));
        other.get(WAIT_SECONDS, TimeUnit.SECONDS);
        assertFalse(holder.isDone(), "the first Course is still held while the second committed");
        assertEquals(List.of(c + "->" + d), edgesElsewhere(SECOND));
        assertTrue(rootLockedElsewhere(COURSE));
        release.countDown();
        holder.get(WAIT_SECONDS, TimeUnit.SECONDS);
        assertEquals(List.of(a + "->" + b), edgesElsewhere(COURSE));
    }

    @Test void aFailureInsideTheUnitRollsBackEveryGraphEffectAndPersistsNothing() {
        UUID a = skillRow(COURSE, "A"), foreignLesson = lesson(chapter(SECOND, 1), 1), lesson = lesson(chapter(COURSE, 1), 1);
        String before = graphState();
        assertThrows(ResourceNotFoundException.class, () -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    SkillReference created = graph.createSkill(COURSE, "Temporary", "Rolled back");
                    graph.updateSkill(COURSE, a, "Renamed", null);
                    graph.addPrerequisite(COURSE, created.id(), a);
                    graph.mapLesson(COURSE, lesson, a);
                    graph.mapLesson(COURSE, foreignLesson, a); // Course ancestry refuses: the whole unit rolls back
                    return null;
                })));
        assertEquals(before, graphState());
        assertFalse(rootLockedElsewhere(COURSE));

        SkillReference kept = as(OWNER, Role.INSTRUCTOR, () -> graph.createSkill(COURSE, "Kept", null));
        as(OWNER, Role.INSTRUCTOR, () -> { graph.addPrerequisite(COURSE, kept.id(), a); graph.mapLesson(COURSE, lesson, a); return null; });
        GraphSnapshot committed = as(OWNER, Role.INSTRUCTOR, () -> graph.readGraph(COURSE));
        assertEquals(List.of(new PrerequisiteReference(kept.id(), a)), committed.prerequisites());
        assertEquals(List.of(new MappingReference(lesson, a)), committed.mappings());
    }

    @Test void theOwnerReadIsOneSnapshotEvenWhenAWriterCommitsBetweenItsStatements() {
        UUID a = skillRow(COURSE, "A"), late = UUID.randomUUID();
        BEFORE_PREREQUISITES.set(() -> {
            commitSqlElsewhere("INSERT INTO public.skills (id,course_id,name) VALUES (?,?,'Late')", late, COURSE);
            commitSqlElsewhere("INSERT INTO public.skill_prerequisites (id,course_id,skill_id,prerequisite_skill_id) VALUES (?,?,?,?)",
                    UUID.randomUUID(), COURSE, late, a);
        });
        GraphSnapshot during = as(OWNER, Role.INSTRUCTOR, () -> graph.readGraph(COURSE));
        assertNull(BEFORE_PREREQUISITES.get(), "the concurrent commit ran between the read's statements");
        assertEquals(List.of(a), during.skills().stream().map(SkillReference::id).toList());
        assertEquals(List.of(), during.prerequisites());
        GraphSnapshot after = as(OWNER, Role.INSTRUCTOR, () -> graph.readGraph(COURSE));
        assertEquals(List.of(new PrerequisiteReference(late, a)), after.prerequisites());
    }

    // AD07 x CO06 CT40 projection (ADR005 §§3.1, 4.1, 4.3, 5): mapping ancestry on PostgreSQL.

    @Test void mappingsOfPublishedAndHiddenLessonsOfTheCourseAreReadAndAForeignLessonMappingFailsClosed() throws Exception {
        UUID chapter = chapter(COURSE, 1), published = lesson(chapter, 1), hidden = hiddenLesson(chapter, 2);
        UUID a = skillRow(COURSE, "A"), b = skillRow(COURSE, "B"), free = skillRow(COURSE, "Free");
        as(OWNER, Role.INSTRUCTOR, () -> { graph.mapLesson(COURSE, published, a); graph.mapLesson(COURSE, hidden, b); return null; });
        String owner = bearer(OWNER), base = "/api/courses/" + COURSE;
        JsonNode read = json(call(new Operation(HttpMethod.GET, base + "/skill-graph", null), owner), 200);
        assertEquals(2, read.get("mappings").size(), "the owner's graph includes the hidden Lesson's mapping");

        // Raw SQL is not a qualified writer: a mapping whose Lesson belongs to another Course is corrupt state.
        UUID foreignLesson = lesson(chapter(SECOND, 1), 1);
        jdbc.update("INSERT INTO public.lesson_skills (id,lesson_id,skill_id) VALUES (?,?,?)", UUID.randomUUID(), foreignLesson, a);
        String before = graphState();
        MvcResult corrupt = call(new Operation(HttpMethod.GET, base + "/skill-graph", null), owner);
        assertProblem(corrupt, 500, "An unexpected error occurred.");
        String body = corrupt.getResponse().getContentAsString();
        assertFalse(body.contains(foreignLesson.toString()) || body.contains(SECOND.toString()) || body.contains("Lesson"), body);
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/skills/" + a + "/prerequisites/" + b, null), owner), 500, null);
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/skills/" + b + "/prerequisites/" + a, null), owner), 500, null);
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/skills/" + free, null), owner), 500, null);
        assertEquals(before, graphState(), "nothing was repaired, removed or written");
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void aLessonMovedOutsideTheCourseBehindTheApplicationMakesItsMappingCorrupt() throws Exception {
        UUID lesson = lesson(chapter(COURSE, 1), 1), a = skillRow(COURSE, "A"), foreignChapter = chapter(SECOND, 1);
        as(OWNER, Role.INSTRUCTOR, () -> { graph.mapLesson(COURSE, lesson, a); return null; });
        jdbc.update("UPDATE public.lessons SET chapter_id = ? WHERE id = ?", foreignChapter, lesson);
        assertThrows(IllegalStateException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> graph.readGraph(COURSE)));
        assertProblem(call(new Operation(HttpMethod.GET, "/api/courses/" + COURSE + "/skill-graph", null), bearer(OWNER)), 500, null);
        assertEquals(List.of(lesson + "->" + a), mappingsElsewhere());
    }

    @Test void theOwnerReadProvesMappingsAgainstTheStructureOfTheSameSnapshot() {
        UUID chapter = chapter(COURSE, 1), lesson = lesson(chapter, 1), a = skillRow(COURSE, "A");
        UUID foreignChapter = chapter(SECOND, 1), late = UUID.randomUUID();
        as(OWNER, Role.INSTRUCTOR, () -> { graph.mapLesson(COURSE, lesson, a); return null; });
        BEFORE_PREREQUISITES.set(() -> {
            // Between the read's statements another connection appends a Lesson with a mapping and
            // moves the mapped Lesson out of the Course. The snapshot sees neither change.
            commitSqlElsewhere("INSERT INTO public.lessons (id,chapter_id,title,position,publication_status) "
                    + "VALUES (?,?,'Late',2,'hidden')", late, chapter);
            commitSqlElsewhere("INSERT INTO public.lesson_skills (id,lesson_id,skill_id) VALUES (?,?,?)", UUID.randomUUID(), late, a);
            commitSqlElsewhere("UPDATE public.lessons SET chapter_id = ? WHERE id = ?", foreignChapter, lesson);
        });
        GraphSnapshot during = as(OWNER, Role.INSTRUCTOR, () -> graph.readGraph(COURSE));
        assertNull(BEFORE_PREREQUISITES.get(), "the concurrent commits ran between the read's statements");
        assertEquals(List.of(new MappingReference(lesson, a)), during.mappings());
        assertThrows(IllegalStateException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> graph.readGraph(COURSE)),
                "the committed state now holds a foreign-Course mapping and fails closed");
    }

    @ParameterizedTest @ValueSource(booleans = {true, false})
    void mappingALessonWaitsForTheCourseWriterCreatingItAndRereadsCommittedStructure(boolean creatorCommits) throws Exception {
        UUID chapter = chapter(COURSE, 1), a = skillRow(COURSE, "A");
        AtomicReference<UUID> created = new AtomicReference<>();
        CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<Object> creator = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> {
            created.set(structure.createCourseLesson(COURSE, chapter, "Concurrent", null).id());
            entered.countDown();
            await(release);
            if (!creatorCommits) throw new IllegalStateException("creator rolls back");
            return null;
        })));
        await(entered);
        Future<Object> mapper = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> {
            graph.mapLesson(COURSE, created.get(), a);
            return null;
        }));
        awaitLockWaiters(1);
        assertFalse(mapper.isDone(), "the mapping waits on the Course root held by the structural writer");
        release.countDown();
        if (creatorCommits) {
            creator.get(WAIT_SECONDS, TimeUnit.SECONDS);
            mapper.get(WAIT_SECONDS, TimeUnit.SECONDS);
            assertEquals(List.of(created.get() + "->" + a), mappingsElsewhere());
            GraphSnapshot read = as(OWNER, Role.INSTRUCTOR, () -> graph.readGraph(COURSE));
            assertEquals(List.of(new MappingReference(created.get(), a)), read.mappings());
        } else {
            failureOf(creator);
            assertTrue(failureOf(mapper) instanceof ResourceNotFoundException, "a rolled-back Lesson is not in the Course");
            assertEquals(List.of(), mappingsElsewhere());
        }
    }

    // AS05 CT23.questions (ADR005 §§3.2, 5; ADR007 §4): the real CT40 producer inside CO14's guard.

    @ParameterizedTest @ValueSource(booleans = {true, false})
    void taggingAQuestionWithASkillBeingDeletedWaitsAndRereadsTheCommittedGraph(boolean deleteCommits) throws Exception {
        UUID skill = skillRow(COURSE, "Doomed");
        CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<Object> deleter = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> service.withCourseConfigurationWrite(COURSE, () -> {
            graph.deleteSkill(COURSE, skill);
            entered.countDown();
            await(release);
            if (!deleteCommits) throw new IllegalStateException("deleter rolls back");
            return null;
        })));
        await(entered);
        Future<Object> tagger = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> questionBank.create(COURSE, trueFalse(skill))));
        awaitLockWaiters(1);
        assertFalse(tagger.isDone(), "the tag check waits on the Course root held by the graph writer");
        release.countDown();
        if (deleteCommits) {
            deleter.get(WAIT_SECONDS, TimeUnit.SECONDS);
            assertTrue(failureOf(tagger) instanceof ResourceNotFoundException, "the deleted skill is no longer in the Course");
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.questions WHERE skill_id = ?", Integer.class, skill));
        } else {
            failureOf(deleter);
            tagger.get(WAIT_SECONDS, TimeUnit.SECONDS);
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.questions WHERE skill_id = ?", Integer.class, skill));
        }
    }

    /**
     * AS06 composition and AS08 capture are not implemented; a separate connection inserts the
     * QuizQuestion or AttemptAnswer reference and holds it uncommitted while the writer waits on the
     * question row. An AttemptAnswer freezes both operations; a QuizQuestion refuses only DELETE.
     */
    @ParameterizedTest
    @CsvSource({"attempt,delete,true", "attempt,delete,false", "attempt,update,true", "attempt,update,false",
            "quiz,delete,true", "quiz,delete,false", "quiz,update,true", "quiz,update,false"})
    void aConcurrentQuizOrAttemptReferenceDecidesAWaitingReplaceOrDelete(String reference, String operation,
            boolean captureCommits) throws Exception {
        UUID skill = skillRow(COURSE, "Tagged"), question = questionRow(skill), quiz = quizRow(COURSE);
        UUID attempt = attemptRow(quiz);
        Connection capture = dataSource.getConnection();
        held.add(capture);
        capture.setAutoCommit(false);
        try (PreparedStatement insert = capture.prepareStatement(reference.equals("attempt")
                ? "INSERT INTO public.attempt_answers (id,attempt_id,question_id,position,selected_options) "
                        + "VALUES (?,?,?,1,ARRAY[false,false])"
                : "INSERT INTO public.quiz_questions (id,quiz_id,question_id,position) VALUES (?,?,?,1)")) {
            insert.setObject(1, UUID.randomUUID());
            insert.setObject(2, reference.equals("attempt") ? attempt : quiz);
            insert.setObject(3, question);
            insert.executeUpdate();
        }
        Future<Object> writer = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, () -> operation.equals("delete")
                ? questionBank.delete(COURSE, question)
                : questionBank.update(COURSE, question,
                        new QuestionInput(skill, "Changed", "true_false", "hard", List.of("True", "False"), List.of(false, true)))));
        awaitLockWaiters(1);
        assertFalse(writer.isDone(), "the question row lock waits for the uncommitted reference");
        if (captureCommits) capture.commit(); else capture.rollback();
        boolean refused = captureCommits && (reference.equals("attempt") || operation.equals("delete"));
        if (refused) {
            BusinessRuleException conflict = assertInstanceOf(BusinessRuleException.class, failureOf(writer));
            assertEquals(409, conflict.getStatus().value());
            assertEquals("Pick one|easy", questionElsewhere(question));
        } else {
            writer.get(WAIT_SECONDS, TimeUnit.SECONDS);
            assertEquals(operation.equals("delete") ? "none" : "Changed|hard", questionElsewhere(question));
        }
        assertFalse(rootLockedElsewhere(COURSE));
    }

    /**
     * ADR007 §7: scope, count and rows of one list come from one REPEATABLE READ snapshot. Between
     * the count and the ordered page query another connection commits a question of a Course skill
     * and a new skill with its own question; the page shows neither and agrees with its count.
     */
    @Test void aQuestionListIsOneSnapshotEvenWhenAWriterCommitsBetweenItsCountAndItsPage() {
        UUID skill = skillRow(COURSE, "Listed"), first = questionRow(skill);
        UUID late = UUID.randomUUID(), lateSkill = UUID.randomUUID(), lateSkillQuestion = UUID.randomUUID();
        String insertQuestion = "INSERT INTO public.questions (id,skill_id,prompt,kind,difficulty,options,correct_options) "
                + "VALUES (?,?,'Late','true_false','easy',ARRAY['True','False'],ARRAY[true,false])";
        BEFORE_QUESTION_PAGE.set(() -> {
            commitSqlElsewhere(insertQuestion, late, skill);
            commitSqlElsewhere("INSERT INTO public.skills (id,course_id,name) VALUES (?,?,'Late skill')", lateSkill, COURSE);
            commitSqlElsewhere(insertQuestion, lateSkillQuestion, lateSkill);
        });
        PageResponse<QuestionView> during = as(OWNER, Role.INSTRUCTOR, () -> questionBank.list(COURSE, 0, 20));
        assertNull(BEFORE_QUESTION_PAGE.get(), "the concurrent commits ran between the list's count and page");
        assertEquals(1L, during.totalElements());
        assertEquals(List.of(first), during.content().stream().map(QuestionView::id).toList());
        PageResponse<QuestionView> after = as(OWNER, Role.INSTRUCTOR, () -> questionBank.list(COURSE, 0, 20));
        assertEquals(3L, after.totalElements());
        assertEquals(Set.of(first, late, lateSkillQuestion), after.content().stream().map(QuestionView::id).collect(Collectors.toSet()));
    }

    @Test void questionScopesOfIndependentCoursesStayApart() {
        UUID mine = skillRow(COURSE, "Mine"), theirs = skillRow(SECOND, "Theirs"), foreignQuestion = questionRow(theirs);
        assertThrows(ResourceNotFoundException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> questionBank.create(COURSE, trueFalse(theirs))));
        assertThrows(ResourceNotFoundException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> questionBank.read(COURSE, foreignQuestion)));
        assertThrows(ResourceNotFoundException.class, () -> as(OWNER, Role.INSTRUCTOR, () -> questionBank.delete(COURSE, foreignQuestion)));
        assertEquals(mine, as(OWNER, Role.INSTRUCTOR, () -> questionBank.create(COURSE, trueFalse(mine))).skillId());
        assertEquals(1L, as(OWNER, Role.INSTRUCTOR, () -> questionBank.list(COURSE, 0, 20)).totalElements());
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.questions WHERE id = ?", Integer.class, foreignQuestion));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    private static QuestionInput trueFalse(UUID skill) {
        return new QuestionInput(skill, "Pick one", "true_false", "easy", List.of("True", "False"), List.of(true, false));
    }

    private static UUID idOf(JsonNode node) {
        return UUID.fromString(node.get("id").asString());
    }

    /** Removes one Course's Assessment and graph rows, children first, in committed statements. */
    private void purgeAssessmentAndGraph(UUID course) {
        String quizzes = "(SELECT id FROM public.quizzes WHERE course_id = ?)";
        jdbc.update("DELETE FROM public.attempt_answers WHERE attempt_id IN (SELECT id FROM public.attempts WHERE quiz_id IN " + quizzes + ")", course);
        jdbc.update("DELETE FROM public.attempts WHERE quiz_id IN " + quizzes, course);
        jdbc.update("DELETE FROM public.quiz_questions WHERE quiz_id IN " + quizzes, course);
        jdbc.update("DELETE FROM public.quizzes WHERE course_id = ?", course);
        String skills = "(SELECT id FROM public.skills WHERE course_id = ?)";
        jdbc.update("DELETE FROM public.lesson_skills WHERE skill_id IN " + skills, course);
        jdbc.update("DELETE FROM public.skill_prerequisites WHERE course_id = ?", course);
        jdbc.update("DELETE FROM public.questions WHERE skill_id IN " + skills, course);
        jdbc.update("DELETE FROM public.learner_skill_masteries WHERE skill_id IN " + skills, course);
        jdbc.update("DELETE FROM public.skills WHERE course_id = ?", course);
    }

    private UUID questionRow(UUID skill) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.questions (id,skill_id,prompt,kind,difficulty,options,correct_options) "
                + "VALUES (?,?,'Pick one','true_false','easy',ARRAY['True','False'],ARRAY[true,false])", id, skill);
        return id;
    }

    private UUID quizRow(UUID course) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.quizzes (id,course_id,title,kind,time_limit_seconds,publication_status) "
                + "VALUES (?,?,'Draft','practice',60,'hidden')", id, course);
        return id;
    }

    private UUID attemptRow(UUID quiz) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.attempts (id,user_id,quiz_id,attempt_number,started_at,expires_at) "
                + "VALUES (?,?,?,1,now(),now() + interval '5 minutes')", id, LEARNER, quiz);
        return id;
    }

    /** Committed prompt and difficulty of a question, or "none", on a separate connection. */
    private String questionElsewhere(UUID question) {
        List<String> rows = queryElsewhere("SELECT prompt || '|' || difficulty FROM public.questions WHERE id = ?", question);
        return rows.isEmpty() ? "none" : rows.getFirst();
    }

    private static void assertCommitRefused(org.junit.jupiter.api.function.Executable unit) {
        RuntimeException refused = assertThrows(RuntimeException.class, unit);
        assertTrue(refused instanceof UnexpectedRollbackException || refused instanceof IllegalStateException,
                () -> "unexpected refusal " + refused);
    }

    private record Operation(HttpMethod method, String path, String body) { }

    private static List<Operation> operations(UUID course, UUID skill, UUID other, UUID lesson) {
        String base = "/api/courses/" + course;
        String body = "{\"name\":\"Probe\"}";
        return List.of(
                new Operation(HttpMethod.GET, base + "/skill-graph", null),
                new Operation(HttpMethod.POST, base + "/skills", body),
                new Operation(HttpMethod.PUT, base + "/skills/" + skill, body),
                new Operation(HttpMethod.DELETE, base + "/skills/" + skill, null),
                new Operation(HttpMethod.PUT, base + "/skills/" + skill + "/prerequisites/" + other, null),
                new Operation(HttpMethod.DELETE, base + "/skills/" + skill + "/prerequisites/" + other, null),
                new Operation(HttpMethod.PUT, base + "/lessons/" + lesson + "/skills/" + skill, null),
                new Operation(HttpMethod.DELETE, base + "/lessons/" + lesson + "/skills/" + skill, null));
    }

    private MvcResult call(Operation operation, String authorization) throws Exception {
        MockHttpServletRequestBuilder builder = request(operation.method(), java.net.URI.create(operation.path()));
        if (authorization != null) builder.header("Authorization", authorization);
        if (operation.body() != null) builder.contentType(MediaType.APPLICATION_JSON).content(operation.body());
        return mvc.perform(builder).andReturn();
    }

    /** ADR014: an access JWT is bound to an unrevoked refresh session of the same account. */
    private String bearer(UUID user) {
        UUID session = UUID.randomUUID();
        jdbc.update("INSERT INTO public.refresh_sessions (id,user_id,created_at,expires_at) VALUES (?,?,now(),now() + interval '1 hour')",
                session, user);
        return "Bearer " + tokens.createToken(user, session);
    }

    private static JsonNode json(MvcResult result, int status) throws Exception {
        String body = result.getResponse().getContentAsString();
        assertEquals(status, result.getResponse().getStatus(), body);
        assertTrue(MediaType.APPLICATION_JSON.isCompatibleWith(MediaType.parseMediaType(result.getResponse().getContentType())));
        return JSON.readTree(result.getResponse().getContentAsString());
    }

    private static void noContent(MvcResult result) throws Exception {
        String body = result.getResponse().getContentAsString();
        assertEquals(204, result.getResponse().getStatus(), body);
        assertEquals("", body);
    }

    private static void assertProblem(MvcResult result) throws Exception {
        assertEquals("application/problem+json", MediaType.parseMediaType(result.getResponse().getContentType()).getType() + "/"
                + MediaType.parseMediaType(result.getResponse().getContentType()).getSubtype());
        JsonNode problem = JSON.readTree(result.getResponse().getContentAsString());
        assertEquals(result.getResponse().getStatus(), problem.get("status").asInt());
        assertEquals("about:blank", problem.get("type").asString());
        assertEquals(org.springframework.http.HttpStatus.valueOf(result.getResponse().getStatus()).getReasonPhrase(),
                problem.get("title").asString());
        assertEquals(result.getRequest().getRequestURI(), problem.get("instance").asString());
    }

    private static void assertProblem(MvcResult result, int status, String detail) throws Exception {
        assertEquals(status, result.getResponse().getStatus(), result.getResponse().getContentAsString());
        assertProblem(result);
        if (detail != null) assertEquals(detail, JSON.readTree(result.getResponse().getContentAsString()).get("detail").asString());
    }

    private UUID skillRow(UUID course, String name) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.skills (id,course_id,name) VALUES (?,?,?)", id, course, name);
        return id;
    }

    private void edgeRow(UUID course, UUID skill, UUID prerequisite) {
        jdbc.update("INSERT INTO public.skill_prerequisites (id,course_id,skill_id,prerequisite_skill_id) VALUES (?,?,?,?)",
                UUID.randomUUID(), course, skill, prerequisite);
    }

    private static List<String> sortedText(UUID... ids) {
        return Arrays.stream(ids).map(UUID::toString).sorted().toList();
    }

    /** Committed edges of one Course, read on a separate connection. */
    private List<String> edgesElsewhere(UUID course) {
        return queryElsewhere("SELECT skill_id || '->' || prerequisite_skill_id FROM public.skill_prerequisites "
                + "WHERE course_id = ? ORDER BY 1", course);
    }

    private List<String> mappingsElsewhere() {
        return queryElsewhere("SELECT m.lesson_id || '->' || m.skill_id FROM public.lesson_skills m JOIN public.skills s "
                + "ON s.id = m.skill_id WHERE s.course_id IN (?, '" + SECOND + "', '" + HIDDEN + "') ORDER BY 1", COURSE);
    }

    private List<String> queryElsewhere(String sql, UUID... parameters) {
        try (Connection connection = dataSource.getConnection(); PreparedStatement read = connection.prepareStatement(sql)) {
            for (int i = 0; i < parameters.length; i++) read.setObject(i + 1, parameters[i]);
            List<String> rows = new ArrayList<>();
            try (ResultSet result = read.executeQuery()) {
                while (result.next()) rows.add(result.getString(1));
            }
            return rows;
        } catch (SQLException failure) {
            throw new IllegalStateException(failure);
        }
    }

    private int graphRows() {
        return jdbc.queryForObject("SELECT (SELECT count(*) FROM public.skills WHERE course_id IN (?,?,?)) "
                + "+ (SELECT count(*) FROM public.skill_prerequisites WHERE course_id IN (?,?,?)) "
                + "+ (SELECT count(*) FROM public.lesson_skills)", Integer.class, COURSE, SECOND, HIDDEN, COURSE, SECOND, HIDDEN);
    }

    /** Every skill-graph value of the guarded Course plus its foreign-key referrers, on a fresh connection. */
    private String graphState() {
        return queryElsewhere("SELECT concat_ws('|', "
                + "(SELECT string_agg(concat_ws(',', id, name, description), ';' ORDER BY id) FROM public.skills WHERE course_id = ?), "
                + "(SELECT string_agg(concat_ws(',', skill_id, prerequisite_skill_id), ';' ORDER BY 1) FROM public.skill_prerequisites "
                + "WHERE course_id = '" + COURSE + "'), "
                + "(SELECT string_agg(concat_ws(',', lesson_id, skill_id), ';' ORDER BY 1) FROM public.lesson_skills), "
                + "(SELECT count(*) FROM public.questions), (SELECT count(*) FROM public.learner_skill_masteries))", COURSE).getFirst();
    }

    private void commitSqlElsewhere(String sql, Object... parameters) {
        try (Connection connection = dataSource.getConnection(); PreparedStatement update = connection.prepareStatement(sql)) {
            connection.setAutoCommit(true);
            for (int index = 0; index < parameters.length; index++) update.setObject(index + 1, parameters[index]);
            assertEquals(1, update.executeUpdate());
        } catch (SQLException failure) {
            throw new IllegalStateException(failure);
        }
    }

    private <T> T guard(boolean failFast, UUID course, Supplier<T> work) {
        return failFast ? service.tryWithCourseConfigurationWrite(course, work) : service.withCourseConfigurationWrite(course, work);
    }

    private TransactionTemplate outer(int isolation, boolean readOnly) {
        TransactionTemplate template = new TransactionTemplate(transactions);
        template.setIsolationLevel(isolation);
        template.setReadOnly(readOnly);
        return template;
    }

    private static <T> T as(UUID user, Role role, Supplier<T> action) {
        AuthenticatedUser principal = new AuthenticatedUser(user, role);
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities()));
        SecurityContextHolder.setContext(context);
        try {
            return action.get();
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    private Long txid() {
        return jdbc.queryForObject("SELECT txid_current()", Long.class);
    }

    /** A separate connection and transaction holding the Course row, as another writer would. */
    private Connection holdRootElsewhere(UUID course) throws SQLException {
        Connection connection = dataSource.getConnection();
        held.add(connection);
        connection.setAutoCommit(false);
        try (PreparedStatement lock = connection.prepareStatement("SELECT id FROM public.courses WHERE id = ? FOR UPDATE")) {
            lock.setObject(1, course);
            lock.executeQuery().close();
        }
        return connection;
    }

    private boolean rootLockedElsewhere(UUID course) {
        try (Connection connection = dataSource.getConnection()) {
            connection.setAutoCommit(false);
            try (PreparedStatement lock = connection.prepareStatement("SELECT id FROM public.courses WHERE id = ? FOR UPDATE NOWAIT")) {
                lock.setObject(1, course);
                lock.executeQuery().close();
                return false;
            } catch (SQLException failure) {
                if ("55P03".equals(failure.getSQLState())) return true;
                throw failure;
            } finally {
                connection.rollback();
            }
        } catch (SQLException failure) {
            throw new IllegalStateException(failure);
        }
    }

    private String titleElsewhere(UUID course) {
        try (Connection connection = dataSource.getConnection();
             PreparedStatement read = connection.prepareStatement("SELECT title FROM public.courses WHERE id = ?")) {
            read.setObject(1, course);
            try (ResultSet row = read.executeQuery()) {
                assertTrue(row.next());
                return row.getString(1);
            }
        } catch (SQLException failure) {
            throw new IllegalStateException(failure);
        }
    }

    private void commitElsewhere(String sql, UUID course) {
        try (Connection connection = dataSource.getConnection(); PreparedStatement update = connection.prepareStatement(sql)) {
            connection.setAutoCommit(true);
            update.setObject(1, course);
            assertEquals(1, update.executeUpdate());
        } catch (SQLException failure) {
            throw new IllegalStateException(failure);
        }
    }

    /** Barrier on observable PostgreSQL state: the expected number of backends waiting for a lock. */
    private void awaitLockWaiters(int expected) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(WAIT_SECONDS);
        while (jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() "
                + "AND wait_event_type = 'Lock'", Integer.class) < expected) {
            if (System.nanoTime() > deadline) fail("Expected " + expected + " lock waiter(s)");
            LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(5));
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            if (!latch.await(WAIT_SECONDS, TimeUnit.SECONDS)) throw new IllegalStateException("latch timed out");
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(interrupted);
        }
    }

    private static Throwable failureOf(Future<?> future) throws Exception {
        try {
            future.get(WAIT_SECONDS, TimeUnit.SECONDS);
        } catch (java.util.concurrent.ExecutionException failure) {
            return failure.getCause();
        }
        throw new AssertionError("Expected a failure");
    }

    private static String sqlState(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql) return sql.getSQLState();
        }
        return "none: " + Arrays.toString(failure.getStackTrace());
    }

    // AD14: recommendation history and the CT29 recommendation-created event (ADR011 §§7, 9; ADR012 §9.4).

    @Test void aRunsHistoryRowsCommitWithTheUnitAndItsSingleEventIsDeliveredOnlyAfterCommit() {
        HistoryFixture fixture = historyFixture();
        MutableClock clock = new MutableClock(Instant.parse("2026-11-24T08:00:00.123456789Z"));
        // B6-R01 shape: S1, S2 Mastered, S3 Unknown, nothing completed -> skip L1, skip L2, continue L3.
        AdaptiveDecision decision = new AdaptiveDecisionEngine().decide(fixture.context(Map.of(
                fixture.s1(), MasteryState.MASTERED, fixture.s2(), MasteryState.MASTERED, fixture.s3(), MasteryState.UNKNOWN)));

        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            decisions(clock).recordAndPublish(fixture.context(Map.of()), fixture.enrollment(), decision,
                    currentGuidance(fixture.enrollment()), latestInstant(fixture.enrollment()));
            assertTrue(recommendationEvents.received().isEmpty(), "Delivered before the unit committed");
        });

        Instant runInstant = Instant.parse("2026-11-24T08:00:00.123456Z");
        List<PathRecommendation> history = committedHistory(fixture.enrollment());
        // ADR011 §9 order: one instant, continue before skip, then skips by lowercase target UUID (random here).
        List<UUID> skipOrder = Stream.of(fixture.l1(), fixture.l2()).sorted(Comparator.comparing(UUID::toString)).toList();
        assertEquals(List.of(fixture.l3(), skipOrder.get(0), skipOrder.get(1)),
                history.stream().map(PathRecommendation::lessonId).toList());
        assertEquals(List.of(RecommendationType.CONTINUE, RecommendationType.SKIP, RecommendationType.SKIP),
                history.stream().map(PathRecommendation::recommendationType).toList());
        Map<UUID, String> expectedReasons = Map.of(fixture.l3(), RecommendationReasonBuilder.continueInCourseOrder(),
                fixture.l1(), "Tested out: you have mastered every skill in this lesson (\"Skill one\").",
                fixture.l2(), "Tested out: you have mastered every skill in this lesson (\"Skill two\").");
        history.forEach(row -> assertEquals(expectedReasons.get(row.lessonId()), row.reason()));
        assertTrue(history.stream().allMatch(row -> row.recommendedAt().equals(runInstant)));

        RecommendationCreatedEvent event = onlyRecommendationEvent();
        assertEquals(COURSE, event.courseId());
        assertEquals(LEARNER, event.learnerId());
        assertEquals(fixture.enrollment(), event.enrollmentId());
        assertEquals(runInstant, event.recommendedAt());
        Map<UUID, PathRecommendation> byId = new LinkedHashMap<>();
        history.forEach(row -> byId.put(row.id(), row));
        assertEquals(List.of(fixture.l1(), fixture.l2(), fixture.l3()),
                event.recommendations().stream().map(CreatedRecommendation::targetLessonId).toList());
        for (CreatedRecommendation created : event.recommendations()) {
            PathRecommendation row = byId.get(created.recommendationId());
            assertNotNull(row, "Event names a row that was not committed");
            assertEquals(row.recommendationType().getCode(), created.type());
            assertEquals(row.lessonId(), created.targetLessonId());
            assertEquals(row.reason(), created.reason());
        }
    }

    @Test void aRolledBackUnitLeavesNoHistoryAndNeverDeliversItsEvent() {
        HistoryFixture fixture = historyFixture();

        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            decisions(new MutableClock(Instant.parse("2026-11-24T08:00:00Z"))).recordAndPublish(fixture.context(Map.of()),
                    fixture.enrollment(), decisionOf(skipDraft(fixture.l1()), continueDraft(fixture.l2())),
                    Optional.empty(), Optional.empty());
            assertEquals(2, history(fixture.enrollment()).size(), "The unit sees its own inserts");
            status.setRollbackOnly();
        });

        assertTrue(committedHistory(fixture.enrollment()).isEmpty());
        assertTrue(recommendationEvents.received().isEmpty());
    }

    @Test void aFailingAfterCommitSubscriberCannotRollBackTheCommittedHistory() {
        HistoryFixture fixture = historyFixture();
        recommendationEvents.failWith(new IllegalStateException("notification delivery failed"));

        new TransactionTemplate(transactions).executeWithoutResult(status ->
                decisions(new MutableClock(Instant.parse("2026-11-24T08:00:00Z"))).recordAndPublish(fixture.context(Map.of()),
                        fixture.enrollment(), decisionOf(remedialDraft(fixture.l1())), Optional.empty(), Optional.empty()));

        assertEquals(1, committedHistory(fixture.enrollment()).size());
        assertEquals(1, recommendationEvents.received().size(), "The subscriber ran after commit and failed");
    }

    @Test void unchangedGuidanceIsNotReinsertedAndEveryInsertingRunNeedsAStrictlyLaterInstant() {
        HistoryFixture fixture = historyFixture();
        Instant t1 = Instant.parse("2026-11-24T08:00:00.000001Z");
        MutableClock clock = new MutableClock(t1);
        AdaptiveDecision first = decisionOf(continueDraft(fixture.l1()));

        runInUnit(fixture, clock, first);
        UUID firstRow = committedHistory(fixture.enrollment()).getFirst().id();

        // B6-R09: same type, target and reason as the current recommendation -> no row and no event.
        clock.set(t1.plusSeconds(60));
        runInUnit(fixture, clock, first);
        assertEquals(List.of(firstRow), committedHistory(fixture.enrollment()).stream().map(PathRecommendation::id).toList());
        assertEquals(1, recommendationEvents.received().size());

        // A run that would insert with an unadvanced clock fails and rolls back every row of the run.
        clock.set(t1);
        AdaptiveDecision changed = decisionOf(skipDraft(fixture.l2()), continueDraft(fixture.l3()));
        assertThrows(IllegalStateException.class, () -> runInUnit(fixture, clock, changed));
        assertEquals(List.of(firstRow), committedHistory(fixture.enrollment()).stream().map(PathRecommendation::id).toList());
        assertEquals(1, recommendationEvents.received().size());

        // With an advanced clock the change inserts one run; its continue row is now current whatever the UUIDs.
        Instant t2 = t1.plusNanos(1_000);
        clock.set(t2);
        runInUnit(fixture, clock, changed);
        List<PathRecommendation> history = committedHistory(fixture.enrollment());
        assertEquals(List.of(fixture.l3(), fixture.l2(), fixture.l1()), history.stream().map(PathRecommendation::lessonId).toList());
        assertEquals(List.of(t2, t2, t1), history.stream().map(PathRecommendation::recommendedAt).toList());
        PathRecommendation current = new TransactionTemplate(transactions).execute(status ->
                currentGuidance(fixture.enrollment()).orElseThrow());
        assertEquals(history.getFirst().id(), current.id());
        assertEquals(2, recommendationEvents.received().size());
        assertEquals(List.of("skip", "continue"), recommendationEvents.received().getLast().recommendations().stream()
                .map(CreatedRecommendation::type).toList());
    }

    @Test void historyIsWrittenOnlyInsideTheCallersTransaction() {
        HistoryFixture fixture = historyFixture();

        assertThrows(IllegalTransactionStateException.class, () -> adaptiveDecisionService.recordAndPublish(
                fixture.context(Map.of()), fixture.enrollment(), decisionOf(continueDraft(fixture.l1())),
                Optional.empty(), Optional.empty()));
        assertThrows(IllegalTransactionStateException.class, () -> recommendationService.appendSelected(
                fixture.enrollment(), Instant.parse("2026-11-24T08:00:00Z"), List.of(continueDraft(fixture.l1()))));

        assertTrue(committedHistory(fixture.enrollment()).isEmpty());
        assertTrue(recommendationEvents.received().isEmpty());
    }

    @Test void aPersistenceFailureRollsBackTheEarlierRowsOfTheRunAndPublishesNothing() {
        HistoryFixture fixture = historyFixture();
        UUID missingLesson = UUID.randomUUID();

        assertThrows(DataIntegrityViolationException.class, () -> runInUnit(fixture,
                new MutableClock(Instant.parse("2026-11-24T08:00:00Z")),
                decisionOf(skipDraft(fixture.l1()), continueDraft(missingLesson))));

        assertTrue(committedHistory(fixture.enrollment()).isEmpty());
        assertTrue(recommendationEvents.received().isEmpty());
    }

    // AD11: practice recommendation REST (ADR013 §19.4; B8-P01–P09 through the production stack).

    @Test void b8TheRecommendationFollowsStoredMasteryAndTheUniformPublishedPracticeBankOverHttp() throws Exception {
        PracticeFixture f = practiceFixture();
        mastery(f.loops(), "mastered");
        UUID arraysEasy = question(f.arrays(), "easy"), arraysEasy2 = question(f.arrays(), "easy");
        UUID loopsEasy = question(f.loops(), "easy"), arraysHard = question(f.arrays(), "hard");
        UUID stringsEasy = question(f.strings(), "easy"), stringsHard = question(f.strings(), "hard");
        UUID alpha = practiceQuiz(COURSE, "Alpha easy", "practice", "published", loopsEasy, arraysEasy2);
        practiceQuiz(COURSE, "Bravo easy", "practice", "published", arraysEasy);
        // B8-P03 exclusions, each ordered before the winner by title.
        practiceQuiz(COURSE, "Aardvark mixed", "practice", "published", arraysEasy, arraysHard);
        practiceQuiz(COURSE, "Aaa hidden", "practice", "hidden", arraysEasy);
        practiceQuiz(COURSE, "Aab test", "test", "published", arraysEasy);
        practiceQuiz(COURSE, "Aab diagnostic", "diagnostic", "published", arraysEasy);
        practiceQuiz(COURSE, "Aac other skill", "practice", "published", arraysEasy, stringsEasy);
        practiceQuiz(COURSE, "Aad empty", "practice", "published");
        UUID foreignSkill = skillRow(SECOND, "Arrays");
        practiceQuiz(SECOND, "Aae other course", "practice", "published", question(foreignSkill, "easy"));
        String learner = bearer(LEARNER);

        // B8-P01/P02: Loops Mastered (Hard) and Arrays without a row (Unknown, Easy); the easier target governs.
        JsonNode body = practiceJson(practice(COURSE, f.l1(), learner));
        assertEquals(Set.of("courseId", "lessonId", "adaptiveEnabled", "recommendation"), fieldNames(body));
        assertEquals(COURSE.toString(), body.get("courseId").asString());
        assertEquals(f.l1().toString(), body.get("lessonId").asString());
        assertTrue(body.get("adaptiveEnabled").asBoolean());
        assertRecommended(body.get("recommendation"), alpha, "Alpha easy", "easy", "easy", false, f.arrays(), "Arrays",
                "unknown", "Recommended practice: Easy, because your skill \"Arrays\" is not yet assessed.");

        // B8-P04: Learning targets Medium; with only Easy and Hard uniform Quizzes the fallback is Easy.
        mastery(f.strings(), "learning");
        UUID stringsEasyQuiz = practiceQuiz(COURSE, "Strings easy", "practice", "published", stringsEasy);
        practiceQuiz(COURSE, "Strings hard", "practice", "published", stringsHard);
        assertRecommended(practiceJson(practice(COURSE, f.l2(), learner)).get("recommendation"), stringsEasyQuiz,
                "Strings easy", "easy", "medium", true, f.strings(), "Strings", "learning",
                "Recommended practice: Easy, because your skill \"Strings\" is Learning and no Medium practice quiz is "
                        + "available for this lesson.");

        // Recomputed on read from the stored rows: Arrays Mastered, Loops Learning -> Loops (Medium) governs.
        mastery(f.arrays(), "mastered");
        jdbc.update("UPDATE public.learner_skill_masteries SET state = 'learning' WHERE user_id = ? AND skill_id = ?",
                LEARNER, f.loops());
        UUID loopsMedium = practiceQuiz(COURSE, "Loops medium", "practice", "published", question(f.loops(), "medium"));
        assertRecommended(practiceJson(practice(COURSE, f.l1(), learner)).get("recommendation"), loopsMedium,
                "Loops medium", "medium", "medium", false, f.loops(), "Loops", "learning",
                "Recommended practice: Medium, because your skill \"Loops\" is Learning.");

        // B8-P06: a Lesson without mapped skills, then a disabled Course, has no recommendation.
        JsonNode unmapped = practiceJson(practice(COURSE, f.unmapped(), learner));
        assertTrue(unmapped.get("adaptiveEnabled").asBoolean());
        assertTrue(unmapped.has("recommendation") && unmapped.get("recommendation").isNull());
        jdbc.update("UPDATE public.courses SET adaptive_enabled = false WHERE id = ?", COURSE);
        JsonNode disabled = practiceJson(practice(COURSE, f.l1(), learner));
        assertFalse(disabled.get("adaptiveEnabled").asBoolean());
        assertTrue(disabled.has("recommendation") && disabled.get("recommendation").isNull());
    }

    @Test void b8P07AdmissionAndUnavailableLessonsFollowTheContractOrderWithoutReadingMasteryOrAssessment() throws Exception {
        PracticeFixture f = practiceFixture();
        UUID quiz = practiceQuiz(COURSE, "Alpha easy", "practice", "published", question(f.arrays(), "easy"));
        UUID otherCourseLesson = lesson(chapter(SECOND, 1), 1);
        UUID hiddenCourseLesson = lesson(chapter(HIDDEN, 1), 1);
        String learner = bearer(LEARNER), owner = bearer(OWNER), admin = bearer(ADMIN);
        String path = "/api/courses/" + COURSE + "/lessons/" + f.l1() + "/practice-recommendation";

        // Positive control: an admitted request's recorded SQL does include the mastery and profile reads.
        List<String> admittedSql = new ArrayList<>();
        RECORDED_SQL.set(admittedSql);
        try {
            practiceJson(practice(COURSE, f.l1(), learner));
        } finally {
            RECORDED_SQL.remove();
        }
        assertTrue(admittedSql.stream().anyMatch(sql -> sql.contains("learner_skill_masteries")), admittedSql::toString);
        assertTrue(admittedSql.stream().anyMatch(sql -> sql.contains("quiz_questions")), admittedSql::toString);

        List<Object[]> cases = List.of(
                new Object[] {null, path, 401},
                new Object[] {"Bearer not-a-token", path, 401},
                new Object[] {learner, "/api/courses/not-a-uuid/lessons/" + f.l1() + "/practice-recommendation", 400},
                new Object[] {learner, "/api/courses/" + COURSE + "/lessons/" + f.l1() + "x/practice-recommendation", 400},
                new Object[] {owner, "/api/courses/not-a-uuid/lessons/" + f.l1() + "/practice-recommendation", 400},
                new Object[] {learner, path + "?page=0", 400},
                new Object[] {owner, path, 403},
                new Object[] {admin, path, 403},
                new Object[] {learner, "/api/courses/" + SECOND + "/lessons/" + otherCourseLesson + "/practice-recommendation", 403},
                new Object[] {learner, "/api/courses/" + HIDDEN + "/lessons/" + hiddenCourseLesson + "/practice-recommendation", 404},
                new Object[] {learner, "/api/courses/" + UUID.randomUUID() + "/lessons/" + f.l1() + "/practice-recommendation", 404},
                new Object[] {learner, "/api/courses/" + COURSE + "/lessons/" + f.hidden() + "/practice-recommendation", 404},
                new Object[] {learner, "/api/courses/" + COURSE + "/lessons/" + otherCourseLesson + "/practice-recommendation", 404},
                new Object[] {learner, "/api/courses/" + COURSE + "/lessons/" + UUID.randomUUID() + "/practice-recommendation", 404});
        for (Object[] c : cases) {
            List<String> statements = new ArrayList<>();
            RECORDED_SQL.set(statements);
            MvcResult result;
            try {
                result = call(new Operation(HttpMethod.GET, (String) c[1], null), (String) c[0]);
            } finally {
                RECORDED_SQL.remove();
            }
            assertProblem(result, (int) c[2], null);
            assertEquals("no-store", result.getResponse().getHeader("Cache-Control"), (String) c[1]);
            assertFalse(result.getResponse().getContentAsString().contains(quiz.toString()));
            assertTrue(statements.stream().noneMatch(sql -> sql.contains("learner_skill_masteries") || sql.contains("quiz")),
                    () -> c[1] + " read mastery or Assessment data: " + statements);
        }

        // A LEFT membership is CT03 stage 4 (403), exactly as for /adaptive-guidance.
        jdbc.update("UPDATE public.enrollments SET status = 'left' WHERE user_id = ? AND course_id = ?", LEARNER, COURSE);
        assertProblem(practice(COURSE, f.l1(), learner), 403, null);
        jdbc.update("UPDATE public.enrollments SET status = 'completed' WHERE user_id = ? AND course_id = ?", LEARNER, COURSE);
        assertEquals(quiz.toString(), practiceJson(practice(COURSE, f.l1(), learner)).get("recommendation").get("quizId").asString(),
                "a COMPLETED membership is admitted");
    }

    @Test void b8P08TheRecommendationWritesNothingPublishesNothingAndRunsInTheCallersReadOnlySnapshot() throws Exception {
        PracticeFixture f = practiceFixture();
        mastery(f.loops(), "weak");
        practiceQuiz(COURSE, "Alpha easy", "practice", "published", question(f.loops(), "easy"));
        String before = mutableState();

        practiceJson(practice(COURSE, f.l1(), bearer(LEARNER)));
        practiceJson(practice(COURSE, f.unmapped(), bearer(LEARNER)));
        assertEquals(before.replaceAll("refresh_sessions=\\d+", ""), mutableState().replaceAll("refresh_sessions=\\d+", ""));
        assertTrue(recommendationEvents.received().isEmpty(), "no recommendation event");

        List<String> facts = outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true).execute(status -> as(LEARNER, Role.LEARNER, () -> {
            assertEquals("Alpha easy", recommendationService.readPracticeRecommendation(COURSE, f.l1()).recommendation().quizTitle());
            return List.of(String.valueOf(jdbc.queryForObject("SELECT pg_current_xact_id_if_assigned()", Object.class)),
                    jdbc.queryForObject("SHOW transaction_isolation", String.class),
                    jdbc.queryForObject("SHOW transaction_read_only", String.class));
        }));
        assertEquals(List.of("null", "repeatable read", "on"), facts, "no transaction id was assigned: nothing was written");

        // Its own unit is the same kind of snapshot; a read-write or READ COMMITTED caller is refused (500 path).
        assertThrows(IllegalStateException.class, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false)
                .execute(status -> as(LEARNER, Role.LEARNER, () -> recommendationService.readPracticeRecommendation(COURSE, f.l1()))));
    }

    @Test void b8TheRecommendationIsOneSnapshotEvenWhenAWriterCommitsBetweenItsReads() throws Exception {
        PracticeFixture f = practiceFixture();
        mastery(f.loops(), "mastered");
        UUID arraysEasy = question(f.arrays(), "easy");
        UUID alpha = practiceQuiz(COURSE, "Alpha easy", "practice", "published", arraysEasy);
        UUID late = practiceQuiz(COURSE, "Aaa late", "practice", "hidden", arraysEasy);
        String learner = bearer(LEARNER);
        AtomicInteger hooks = new AtomicInteger();
        BEFORE_MASTERY_READ.set(() -> {
            hooks.incrementAndGet();
            commitSqlElsewhere("INSERT INTO public.learner_skill_masteries (id,user_id,skill_id,state) VALUES (?,?,?,'mastered')",
                    UUID.randomUUID(), LEARNER, f.arrays());
            commitSqlElsewhere("UPDATE public.quizzes SET publication_status = 'published' WHERE id = ?", late);
        });

        assertRecommended(practiceJson(practice(COURSE, f.l1(), learner)).get("recommendation"), alpha, "Alpha easy", "easy",
                "easy", false, f.arrays(), "Arrays", "unknown",
                "Recommended practice: Easy, because your skill \"Arrays\" is not yet assessed.");
        assertEquals(1, hooks.get(), "the writer committed between the admission and the mastery read");

        assertRecommended(practiceJson(practice(COURSE, f.l1(), learner)).get("recommendation"), late, "Aaa late", "easy",
                "hard", true, f.arrays(), "Arrays", "mastered",
                "Recommended practice: Easy, because your skill \"Arrays\" is Mastered and no Hard practice quiz is "
                        + "available for this lesson.");
    }

    @Test void b8AProviderFailureIsASafeNoStoreServerError() throws Exception {
        PracticeFixture f = practiceFixture();
        BEFORE_MASTERY_READ.set(() -> { throw new IllegalStateException("leaked-diagnostic-" + f.loops()); });

        MvcResult result = practice(COURSE, f.l1(), bearer(LEARNER));

        assertProblem(result, 500, null);
        assertEquals("no-store", result.getResponse().getHeader("Cache-Control"));
        assertFalse(result.getResponse().getContentAsString().contains("leaked-diagnostic"));
        assertFalse(result.getResponse().getContentAsString().contains(f.loops().toString()));
    }

    @Test void b8TheWholeCompositionNeedsOnlyTheRuntimeMatrixSelectGrants() throws Exception {
        PracticeFixture f = practiceFixture();
        mastery(f.arrays(), "learning");
        UUID medium = practiceQuiz(COURSE, "Arrays medium", "practice", "published", question(f.arrays(), "medium"));
        String role = "ad11_select_" + UUID.randomUUID().toString().replace("-", "");
        jdbc.execute("CREATE ROLE " + role + " NOLOGIN");
        try {
            jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
            // CT17-P6 matrix SELECT rows of the relations this read touches (CT03's snapshot included); masteries
            // (r8) and learning_materials are column-limited exactly as in the matrix.
            jdbc.execute("GRANT SELECT ON public.users, public.courses, public.chapters, public.lessons, public.enrollments, "
                    + "public.lesson_progress, public.skills, public.lesson_skills, public.quizzes, public.quiz_questions, "
                    + "public.questions TO " + role);
            jdbc.execute("GRANT SELECT (user_id, skill_id, state) ON public.learner_skill_masteries TO " + role);
            jdbc.execute("GRANT SELECT (id, lesson_id, publication_status) ON public.learning_materials TO " + role);

            String choice = outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true).execute(status -> {
                status.setRollbackOnly(); // the denied probe below aborts the transaction
                jdbc.execute("SET LOCAL ROLE " + role);
                String quizId = as(LEARNER, Role.LEARNER,
                        () -> recommendationService.readPracticeRecommendation(COURSE, f.l1()).recommendation().quizId().toString());
                assertEquals(role, jdbc.queryForObject("SELECT current_user", String.class));
                assertThrows(DataAccessException.class, () -> jdbc.queryForList("SELECT id FROM public.learner_skill_masteries"));
                return quizId;
            });
            assertEquals(medium.toString(), choice);
        } finally {
            jdbc.execute("DROP OWNED BY " + role);
            jdbc.execute("DROP ROLE " + role);
        }
    }

    /** COURSE adaptive with L1 (Loops, Arrays), L2 (Strings), an unmapped L3 and a hidden mapped Lesson; LEARNER active. */

    // AD10/CT25 and the bounded AD16 course-guidance composition, real proxies and PostgreSQL.
    @Test void ad10GuidanceHasTheCompleteWireShapeAndSkipWritesNothing() throws Exception {
        var f = guidanceFixture();
        UUID diagnostic = practiceQuiz(COURSE, "Placement", "diagnostic", "published", question(f.loops(), "easy"));
        String token = bearer(LEARNER);
        String before = mutableState();
        var first = guidanceJson(COURSE, token);
        assertEquals(Set.of("courseId", "adaptiveEnabled", "placementOffered", "placementQuizId",
                "currentRecommendation", "lessons"), fieldNames(first));
        assertTrue(first.get("adaptiveEnabled").asBoolean());
        assertTrue(first.get("placementOffered").asBoolean());
        assertEquals(diagnostic.toString(), first.get("placementQuizId").asString());
        assertTrue(first.get("currentRecommendation").isNull(), "no fabricated recommendation");
        assertEquals(List.of(f.l1().toString(), f.l2().toString(), f.unmapped().toString()),
                first.get("lessons").valueStream().map(l -> l.get("lessonId").asString()).toList());
        for (var lesson : first.get("lessons")) {
            assertEquals(Set.of("lessonId", "unmasteredPrerequisiteSkillIds"), fieldNames(lesson));
        }
        // Skip is navigation to Course's canonical path, followed by a later revisit.
        assertEquals(f.l1(), as(LEARNER, Role.LEARNER, () -> learnerStates.progress(COURSE).nextLessonId()));
        assertEquals(first, guidanceJson(COURSE, token), "offer reappears; no dismissal marker");
        assertEquals(before.replaceAll("refresh_sessions=\\d+", ""), mutableState().replaceAll("refresh_sessions=\\d+", ""));
        assertTrue(recommendationEvents.received().isEmpty());
    }

    @ParameterizedTest @ValueSource(strings = {"unknown", "weak", "learning", "mastered"})
    void ad10EveryStoredStateSuppressesTheOfferIncludingExplicitUnknown(String state) throws Exception {
        var f = guidanceFixture();
        practiceQuiz(COURSE, "Placement", "diagnostic", "published", question(f.loops(), "easy"));
        mastery(f.arrays(), state);
        var body = guidanceJson(COURSE, bearer(LEARNER));
        assertFalse(body.get("placementOffered").asBoolean());
        assertTrue(body.get("placementQuizId").isNull());
    }

    @Test void ad10OtherLearnersAndOtherCoursesDoNotSuppressTheOffer() throws Exception {
        var f = guidanceFixture();
        UUID diagnostic = practiceQuiz(COURSE, "Placement", "diagnostic", "published", question(f.loops(), "easy"));
        UUID foreignSkill = skillRow(SECOND, "Foreign");
        mastery(foreignSkill, "mastered");
        jdbc.update("INSERT INTO public.learner_skill_masteries (id,user_id,skill_id,state) VALUES (?,?,?,'unknown')",
                UUID.randomUUID(), OWNER, f.loops());
        assertEquals(diagnostic.toString(), guidanceJson(COURSE, bearer(LEARNER)).get("placementQuizId").asString());
    }

    @Test void ad10OfferRefusalsAndCompletedMembershipUseStoredConfiguration() throws Exception {
        var f = guidanceFixture();
        String token = bearer(LEARNER);
        assertFalse(guidanceJson(COURSE, token).get("placementOffered").asBoolean(), "no diagnostic");
        practiceQuiz(COURSE, "Hidden", "diagnostic", "hidden", question(f.loops(), "easy"));
        assertFalse(guidanceJson(COURSE, token).get("placementOffered").asBoolean(), "hidden diagnostic");
        UUID diagnostic = practiceQuiz(COURSE, "Placement", "diagnostic", "published", question(f.arrays(), "easy"));
        jdbc.update("UPDATE public.enrollments SET status = 'completed' WHERE user_id = ? AND course_id = ?", LEARNER, COURSE);
        assertEquals(diagnostic.toString(), guidanceJson(COURSE, token).get("placementQuizId").asString());
        jdbc.update("UPDATE public.courses SET adaptive_enabled = false, adaptive_settings = null WHERE id = ?", COURSE);
        var disabled = guidanceJson(COURSE, token);
        assertFalse(disabled.get("adaptiveEnabled").asBoolean());
        assertFalse(disabled.get("placementOffered").asBoolean());
        assertTrue(disabled.get("currentRecommendation").isNull());
        for (var lesson : disabled.get("lessons")) assertEquals(0, lesson.get("unmasteredPrerequisiteSkillIds").size());
    }

    @Test void ad10ServerSelectionResumesD2AndRefusesOverdueHiddenAndSubmittedAttempts() throws Exception {
        var f = guidanceFixture();
        UUID q = question(f.loops(), "easy");
        UUID d2 = practiceQuiz(COURSE, "Z diagnostic", "diagnostic", "published", q);
        String token = bearer(LEARNER);
        String start = "/api/courses/" + COURSE + "/quizzes/" + d2 + "/attempts";
        var started = json(call(new Operation(HttpMethod.POST, start, null), token), 201);
        UUID attempt = UUID.fromString(started.get("attemptId").asString());
        UUID d1 = practiceQuiz(COURSE, "A diagnostic", "diagnostic", "published", q);
        assertProblem(call(new Operation(HttpMethod.POST, "/api/courses/" + COURSE + "/quizzes/" + d1 + "/attempts", null), token), 409, null);
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.attempts WHERE user_id = ?", Integer.class, LEARNER));
        assertEquals(d2.toString(), guidanceJson(COURSE, token).get("placementQuizId").asString());
        assertEquals(attempt.toString(), json(call(new Operation(HttpMethod.POST, start, null), token), 200).get("attemptId").asString());
        jdbc.update("UPDATE public.quizzes SET publication_status = 'hidden' WHERE id = ?", d2);
        assertFalse(guidanceJson(COURSE, token).get("placementOffered").asBoolean());
        jdbc.update("UPDATE public.quizzes SET publication_status = 'published' WHERE id = ?", d2);
        jdbc.update("UPDATE public.attempts SET started_at = now() - interval '2 hours', expires_at = now() - interval '1 hour' WHERE id = ?", attempt);
        assertFalse(guidanceJson(COURSE, token).get("placementOffered").asBoolean());
        jdbc.update("UPDATE public.attempts SET submitted_at = expires_at, score_percentage = 0 WHERE id = ?", attempt);
        assertFalse(guidanceJson(COURSE, token).get("placementOffered").asBoolean());
    }

    @Test void ad10ServerSelectsFirstPublishedDiagnosticByAssessmentOrder() throws Exception {
        var f = guidanceFixture();
        UUID q = question(f.loops(), "easy");
        practiceQuiz(COURSE, "A hidden", "diagnostic", "hidden", q);
        practiceQuiz(COURSE, "A practice", "practice", "published", q);
        practiceQuiz(COURSE, "Z diagnostic", "diagnostic", "published", q);
        UUID first = practiceQuiz(COURSE, "B diagnostic", "diagnostic", "published", q);
        assertEquals(first.toString(), guidanceJson(COURSE, bearer(LEARNER)).get("placementQuizId").asString());
    }

    @Test void ad10GuidanceAdmissionAndErrorsAreSafeAndNoStore() throws Exception {
        guidanceFixture();
        String base = "/api/courses/" + COURSE + "/adaptive-guidance";
        for (var c : List.of(new Object[]{null, base, 401}, new Object[]{bearer(OWNER), base, 403},
                new Object[]{bearer(ADMIN), base, 403}, new Object[]{bearer(LEARNER), "/api/courses/" + SECOND + "/adaptive-guidance", 403},
                new Object[]{bearer(LEARNER), "/api/courses/" + HIDDEN + "/adaptive-guidance", 404},
                new Object[]{bearer(LEARNER), "/api/courses/1-1-1-1-1/adaptive-guidance", 400},
                new Object[]{bearer(LEARNER), base + "?learnerId=" + OWNER, 400})) {
            List<String> sql = new ArrayList<>(); RECORDED_SQL.set(sql);
            MvcResult result;
            try { result = call(new Operation(HttpMethod.GET, (String)c[1], null), (String)c[0]); }
            finally { RECORDED_SQL.remove(); }
            assertProblem(result, (int)c[2], null);
            assertEquals("no-store", result.getResponse().getHeader("Cache-Control"));
            assertTrue(sql.stream().noneMatch(q -> q.contains("learner_skill_masteries") || q.contains("path_recommendations")), sql.toString());
        }
        jdbc.update("UPDATE public.enrollments SET status = 'left' WHERE user_id = ? AND course_id = ?", LEARNER, COURSE);
        assertProblem(call(new Operation(HttpMethod.GET, base, null), bearer(LEARNER)), 403, null);
    }

    @Test void ad10BothPlacementEntriesEnforceRealTransactionAdmissionAndRejectUntrustedStatesBeforeMastery() {
        guidanceFixture();
        assertTrue(AopUtils.isAopProxy(placement));
        assertThrows(IllegalTransactionStateException.class, () -> placement.readPlacementOffer((LearnerCourseState)null));
        for (boolean stateEntry : List.of(false, true)) {
            for (int isolation : List.of(TransactionDefinition.ISOLATION_READ_COMMITTED, TransactionDefinition.ISOLATION_REPEATABLE_READ)) {
                for (boolean readOnly : List.of(false, true)) {
                    if (readOnly && isolation == TransactionDefinition.ISOLATION_REPEATABLE_READ) continue;
                    assertThrows(IllegalStateException.class, () -> outer(isolation, readOnly).execute(status ->
                            as(LEARNER, Role.LEARNER, () -> stateEntry ? placement.readPlacementOffer(
                                    new LearnerCourseState(COURSE, LEARNER, UUID.randomUUID(), "active", true, Map.of(), List.of()))
                                    : placement.readPlacementOffer(COURSE))));
                }
            }
        }
        var admitted = outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true).execute(status ->
                as(LEARNER, Role.LEARNER, () -> learnerStates.readLearnerState(COURSE)));
        var foreign = new LearnerCourseState(COURSE, OWNER, admitted.enrollmentId(), "active", true,
                admitted.adaptiveSettings(), admitted.lessons());
        List<String> sql = new ArrayList<>(); RECORDED_SQL.set(sql);
        try {
            assertThrows(IllegalStateException.class, () -> outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true)
                    .execute(status -> as(LEARNER, Role.LEARNER, () -> placement.readPlacementOffer(foreign))));
            jdbc.update("UPDATE public.courses SET adaptive_enabled = false WHERE id = ?", COURSE);
            assertThrows(IllegalStateException.class, () -> outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true)
                    .execute(status -> as(LEARNER, Role.LEARNER, () -> placement.readPlacementOffer(admitted))));
        } finally { RECORDED_SQL.remove(); }
        assertTrue(sql.stream().noneMatch(q -> q.contains("learner_skill_masteries")), sql.toString());
    }

    @Test void ad10PlacementStateAndGuidanceJoinTheActualPostgresSnapshotWithoutWrites() throws Exception {
        var f = guidanceFixture();
        UUID diagnostic = practiceQuiz(COURSE, "Placement", "diagnostic", "published", question(f.loops(), "easy"));
        var offer = outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true).execute(status -> as(LEARNER, Role.LEARNER, () -> {
            var state = learnerStates.readLearnerState(COURSE);
            commitSqlElsewhere("UPDATE public.courses SET adaptive_enabled = false WHERE id = ?", COURSE);
            commitSqlElsewhere("INSERT INTO public.learner_skill_masteries (id,user_id,skill_id,state) VALUES (?,?,?,'unknown')",
                    UUID.randomUUID(), LEARNER, f.loops());
            assertEquals("repeatable read", jdbc.queryForObject("SHOW transaction_isolation", String.class));
            assertEquals("on", jdbc.queryForObject("SHOW transaction_read_only", String.class));
            assertNull(jdbc.queryForObject("SELECT pg_current_xact_id_if_assigned()", Object.class));
            assertTrue(masteryQueries.readAdaptiveGuidance(COURSE).placementOffered());
            return placement.readPlacementOffer(state);
        }));
        assertEquals(diagnostic, offer.placementQuizId());
        assertFalse(guidanceJson(COURSE, bearer(LEARNER)).get("placementOffered").asBoolean());
    }

    @Test void ad10GuidanceVisibilityUsesTheRealEngineLatestRowAndExactReason() throws Exception {
        var f = guidanceFixture();
        UUID enrollmentId = jdbc.queryForObject("SELECT id FROM public.enrollments WHERE user_id = ? AND course_id = ?",
                UUID.class, LEARNER, COURSE);
        String reason = "Continue with the next lesson in the course order.";
        guidanceHistory(enrollmentId, f.l1(), "continue", reason, 0);
        String token = bearer(LEARNER);
        var current = guidanceJson(COURSE, token).get("currentRecommendation");
        assertEquals(Set.of("type", "targetLessonId", "reason", "recommendedAt", "targetCompleted"), fieldNames(current));
        assertEquals(reason, current.get("reason").asString()); assertFalse(current.get("targetCompleted").asBoolean());
        guidanceHistory(enrollmentId, f.l2(), "skip", "Skip history must not determine current guidance.", 1);
        assertEquals(current, guidanceJson(COURSE, token).get("currentRecommendation"));
        guidanceHistory(enrollmentId, f.l2(), "continue", reason, 2);
        assertTrue(guidanceJson(COURSE, token).get("currentRecommendation").isNull(), "never fall back to valid older row");
        jdbc.update("DELETE FROM public.path_recommendations WHERE enrollment_id = ? AND lesson_id = ?", enrollmentId, f.l2());
        jdbc.update("UPDATE public.skills SET name = 'Unrelated renamed' WHERE id = ?", f.strings());
        assertEquals(current, guidanceJson(COURSE, token).get("currentRecommendation"), "unrelated rename preserves draft");
        jdbc.update("UPDATE public.lessons SET publication_status = 'hidden' WHERE id = ?", f.l1());
        assertTrue(guidanceJson(COURSE, token).get("currentRecommendation").isNull());
    }

    @Test void ad10CompletedRemedialReviewRemainsVisibleAndSelectedRenameInvalidatesIt() throws Exception {
        var f = guidanceFixture();
        jdbc.update("INSERT INTO public.skill_prerequisites (id,course_id,skill_id,prerequisite_skill_id) VALUES (?,?,?,?)",
                UUID.randomUUID(), COURSE, f.strings(), f.loops());
        mastery(f.strings(), "weak"); mastery(f.loops(), "learning");
        UUID enrollmentId = jdbc.queryForObject("SELECT id FROM public.enrollments WHERE user_id = ? AND course_id = ?",
                UUID.class, LEARNER, COURSE);
        for (UUID lesson : List.of(f.l1(), f.l2(), f.unmapped())) jdbc.update(
                "INSERT INTO public.lesson_progress (id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES (?,?,?,true,false)",
                UUID.randomUUID(), enrollmentId, lesson);
        jdbc.update("UPDATE public.enrollments SET status = 'completed' WHERE id = ?", enrollmentId);
        guidanceHistory(enrollmentId, f.l1(), "remedial",
                com.codemastery.modules.adaptive.application.recommendation.RecommendationReasonBuilder.remedial("Strings", "Loops"), 0);
        String token = bearer(LEARNER);
        var body = guidanceJson(COURSE, token);
        assertEquals("remedial", body.get("currentRecommendation").get("type").asString());
        assertTrue(body.get("currentRecommendation").get("targetCompleted").asBoolean());
        assertEquals(List.of(f.loops().toString()), body.get("lessons").get(1).get("unmasteredPrerequisiteSkillIds")
                .valueStream().map(JsonNode::asString).toList());
        jdbc.update("UPDATE public.skills SET name = 'Selected renamed' WHERE id = ?", f.loops());
        assertTrue(guidanceJson(COURSE, token).get("currentRecommendation").isNull());
    }

    @Test void ad10DuplicateLatestGuidanceInstantFailsSafelyRatherThanChoosingRandomUuid() throws Exception {
        var f = guidanceFixture();
        UUID enrollmentId = jdbc.queryForObject("SELECT id FROM public.enrollments WHERE user_id = ? AND course_id = ?", UUID.class, LEARNER, COURSE);
        guidanceHistory(enrollmentId, f.l1(), "continue", "Continue with the next lesson in the course order.", 0);
        guidanceHistory(enrollmentId, f.l2(), "remedial", "Different guidance at the same instant", 0);
        MvcResult result = call(new Operation(HttpMethod.GET, "/api/courses/" + COURSE + "/adaptive-guidance", null), bearer(LEARNER));
        assertProblem(result, 500, null); assertEquals("no-store", result.getResponse().getHeader("Cache-Control"));
        assertFalse(result.getResponse().getContentAsString().contains(enrollmentId.toString()));
    }

    @Test void ad10GuidanceSnapshotRemainsCoherentAcrossACommittedConcurrentWriter() throws Exception {
        var f = guidanceFixture();
        UUID diagnostic = practiceQuiz(COURSE, "Placement", "diagnostic", "published", question(f.loops(), "easy"));
        AtomicInteger hooks = new AtomicInteger();
        BEFORE_MASTERY_READ.set(() -> {
            hooks.incrementAndGet();
            commitSqlElsewhere("UPDATE public.quizzes SET publication_status = 'hidden' WHERE id = ?", diagnostic);
            commitSqlElsewhere("INSERT INTO public.learner_skill_masteries (id,user_id,skill_id,state) VALUES (?,?,?,'unknown')",
                    UUID.randomUUID(), LEARNER, f.loops());
        });
        String token = bearer(LEARNER);
        assertEquals(diagnostic.toString(), guidanceJson(COURSE, token).get("placementQuizId").asString());
        assertEquals(1, hooks.get());
        assertFalse(guidanceJson(COURSE, token).get("placementOffered").asBoolean());
    }

    @Test void ad10GuidanceUsesOnlyTheRuntimeReadGrantsAndActuallyNeedsHistorySelect() throws Exception {
        var f = guidanceFixture();
        UUID enrollmentId = jdbc.queryForObject("SELECT id FROM public.enrollments WHERE user_id = ? AND course_id = ?", UUID.class, LEARNER, COURSE);
        guidanceHistory(enrollmentId, f.l1(), "continue", "Continue with the next lesson in the course order.", 0);
        String role = "ad10_read_" + UUID.randomUUID().toString().replace("-", "");
        jdbc.execute("CREATE ROLE " + role + " NOLOGIN");
        try {
            jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
            jdbc.execute("GRANT SELECT ON public.users, public.courses, public.chapters, public.lessons, public.enrollments, "
                    + "public.lesson_progress, public.skills, public.skill_prerequisites, public.lesson_skills, public.quizzes, "
                    + "public.attempts, public.path_recommendations TO " + role);
            jdbc.execute("GRANT SELECT (user_id,skill_id,state) ON public.learner_skill_masteries TO " + role);
            jdbc.execute("GRANT SELECT (id,lesson_id,publication_status) ON public.learning_materials TO " + role);
            outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true).execute(status -> {
                jdbc.execute("SET LOCAL ROLE " + role);
                var result = as(LEARNER, Role.LEARNER, () -> masteryQueries.readAdaptiveGuidance(COURSE));
                assertEquals(f.l1(), result.currentRecommendation().targetLessonId());
                assertNull(jdbc.queryForObject("SELECT pg_current_xact_id_if_assigned()", Object.class));
                return null;
            });
            jdbc.execute("REVOKE SELECT ON public.path_recommendations FROM " + role);
            assertThrows(DataAccessException.class, () -> outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true).execute(status -> {
                jdbc.execute("SET LOCAL ROLE " + role);
                return as(LEARNER, Role.LEARNER, () -> masteryQueries.readAdaptiveGuidance(COURSE));
            }));
        } finally {
            jdbc.execute("DROP OWNED BY " + role);
            jdbc.execute("DROP ROLE " + role);
        }
    }

    @ParameterizedTest @ValueSource(strings = {"published", "hidden"})
    void ad10Ir01ForeignMappedLessonFailsClosedBeforePublicationFiltering(String publication) throws Exception {
        var f = guidanceFixture();
        UUID foreign = "published".equals(publication) ? lesson(chapter(SECOND, 1), 1)
                : hiddenLesson(chapter(SECOND, 1), 1);
        jdbc.update("INSERT INTO public.lesson_skills (id,lesson_id,skill_id) VALUES (?,?,?)",
                UUID.randomUUID(), foreign, f.loops());
        String token = bearer(LEARNER), before = mutableState();
        var result = call(new Operation(HttpMethod.GET, "/api/courses/" + COURSE + "/adaptive-guidance", null), token);
        assertProblem(result, 500, null);
        assertEquals("no-store", result.getResponse().getHeader("Cache-Control"));
        String body = result.getResponse().getContentAsString();
        assertFalse(body.contains(foreign.toString()));
        assertFalse(body.contains(SECOND.toString()));
        assertFalse(body.contains("Persisted Lesson mapping"));
        assertEquals(before, mutableState());
    }

    @Test void ad10Ir01ValidHiddenSameCourseMappingIsAcceptedWithoutBecomingGuidance() throws Exception {
        var f = guidanceFixture(); // Includes a real hidden Lesson mapped to Loops.
        UUID enrollmentId = jdbc.queryForObject("SELECT id FROM public.enrollments WHERE user_id=? AND course_id=?",
                UUID.class, LEARNER, COURSE);
        guidanceHistory(enrollmentId, f.l1(), "continue", "Continue with the next lesson in the course order.", 0);
        String token = bearer(LEARNER), before = mutableState();
        var withHidden = guidanceJson(COURSE, token);
        assertEquals(List.of(f.l1().toString(), f.l2().toString(), f.unmapped().toString()),
                withHidden.get("lessons").valueStream().map(l -> l.get("lessonId").asString()).toList());
        assertEquals(f.l1().toString(), withHidden.get("currentRecommendation").get("targetLessonId").asString());
        assertFalse(withHidden.toString().contains(f.hidden().toString()));
        assertEquals(before, mutableState());
        jdbc.update("DELETE FROM public.lesson_skills WHERE lesson_id=?", f.hidden());
        assertEquals(withHidden, guidanceJson(COURSE, token), "hidden mappings are valid but never routing inputs");
    }

    @Test void ad10Ir01CourseAssertionRequiresSnapshotAndLearnerAdmissionEvenForEmptyTargets() {
        var f = guidanceFixture();
        assertTrue(AopUtils.isAopProxy(structure));
        assertThrows(IllegalTransactionStateException.class,
                () -> structure.requireLearnerMappedLessonsInCourse(COURSE, Set.of(f.hidden())));
        for (int isolation : List.of(TransactionDefinition.ISOLATION_READ_COMMITTED, TransactionDefinition.ISOLATION_REPEATABLE_READ)) {
            for (boolean readOnly : List.of(false, true)) {
                if (readOnly && isolation == TransactionDefinition.ISOLATION_REPEATABLE_READ) continue;
                assertThrows(IllegalStateException.class, () -> outer(isolation, readOnly).execute(status ->
                        as(LEARNER, Role.LEARNER, () -> {
                            // SECOND would be 403 if admission ran before the transaction guard.
                            structure.requireLearnerMappedLessonsInCourse(SECOND, Set.of());
                            return null;
                        })));
            }
        }
        for (var actor : List.of(new Object[]{OWNER, Role.INSTRUCTOR}, new Object[]{ADMIN, Role.ADMIN})) {
            assertThrows(AccessDeniedException.class, () -> outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true)
                    .execute(status -> as((UUID) actor[0], (Role) actor[1], () -> {
                        structure.requireLearnerMappedLessonsInCourse(COURSE, Set.of(f.hidden())); return null;
                    })));
        }
        assertThrows(AccessDeniedException.class, () -> outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true)
                .execute(status -> as(LEARNER, Role.LEARNER, () -> {
                    structure.requireLearnerMappedLessonsInCourse(SECOND, Set.of()); return null;
                })));
        assertThrows(IllegalStateException.class, () -> outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true)
                .execute(status -> as(LEARNER, Role.LEARNER, () -> {
                    structure.requireLearnerMappedLessonsInCourse(COURSE, Set.of(UUID.randomUUID())); return null;
                })));
        outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true).execute(status -> as(LEARNER, Role.LEARNER, () -> {
            structure.requireLearnerMappedLessonsInCourse(COURSE, Set.of(f.l1(), f.hidden()));
            assertEquals("repeatable read", jdbc.queryForObject("SHOW transaction_isolation", String.class));
            assertEquals("on", jdbc.queryForObject("SHOW transaction_read_only", String.class));
            assertNull(jdbc.queryForObject("SELECT pg_current_xact_id_if_assigned()", Object.class));
            return null;
        }));
    }

    @Test void ad10Ir01MappingAncestryUsesTheEstablishedSnapshotAcrossCommittedLessonMove() throws Exception {
        var f = guidanceFixture();
        UUID foreignChapter = chapter(SECOND, 1);
        outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true).execute(status -> as(LEARNER, Role.LEARNER, () -> {
            learnerStates.readLearnerState(COURSE); // Establish the PostgreSQL snapshot before the writer commits.
            try (Connection writer = dataSource.getConnection();
                    PreparedStatement update = writer.prepareStatement("UPDATE public.lessons SET chapter_id=? WHERE id=?")) {
                writer.setAutoCommit(true);
                update.setQueryTimeout(Math.toIntExact(WAIT_SECONDS));
                update.setObject(1, foreignChapter); update.setObject(2, f.hidden());
                assertEquals(1, update.executeUpdate());
            } catch (SQLException failure) {
                throw new AssertionError("Disposable corrupt-writer fixture did not commit", failure);
            }
            var during = masteryQueries.readAdaptiveGuidance(COURSE);
            assertEquals(List.of(f.l1(), f.l2(), f.unmapped()), during.lessons().stream().map(MasteryQueryService.LessonGuidance::lessonId).toList());
            assertNull(jdbc.queryForObject("SELECT pg_current_xact_id_if_assigned()", Object.class));
            return null;
        }));
        assertEquals(foreignChapter, jdbc.queryForObject("SELECT chapter_id FROM public.lessons WHERE id=?", UUID.class, f.hidden()));
        var fresh = call(new Operation(HttpMethod.GET, "/api/courses/" + COURSE + "/adaptive-guidance", null), bearer(LEARNER));
        assertProblem(fresh, 500, null);
        assertEquals("no-store", fresh.getResponse().getHeader("Cache-Control"));
    }

    @Test void ad16AllEightCt33OperationsAreReachableWithExactNullFieldsAndNoWrites() throws Exception {
        var f = guidanceFixture();
        String self = bearer(LEARNER), owner = bearer(OWNER);
        String learnerRoot = "/api/courses/" + COURSE;
        String ownerRoot = "/api/instructor/courses/" + COURSE + "/learners";
        for (String path : List.of(learnerRoot + "/mastery-map",learnerRoot + "/adaptive-guidance","/api/me/recommendations")) {
            var result = call(new Operation(HttpMethod.GET,path,null),self);
            json(result,200); assertEquals("no-store",result.getResponse().getHeader("Cache-Control"));
        }
        for (String suffix : List.of("","/"+LEARNER,"/"+LEARNER+"/mastery-map","/"+LEARNER+"/recommendations","/"+LEARNER+"/attempts")) {
            var result = call(new Operation(HttpMethod.GET,ownerRoot+suffix,null),owner);
            json(result,200); assertEquals("no-store",result.getResponse().getHeader("Cache-Control"));
        }
        var map = json(call(new Operation(HttpMethod.GET,learnerRoot+"/mastery-map",null),self),200);
        assertEquals(3,map.get("skills").size());
        for (var skill : map.get("skills")) {
            assertEquals("unknown",skill.get("state").asString());
            assertTrue(skill.get("latestScore").isNull()); assertTrue(skill.get("latestAssessedAt").isNull());
            assertFalse(skill.get("relatedLessonIds").toString().contains(f.hidden().toString()));
        }
        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM public.learner_skill_masteries",Integer.class));
        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM public.path_recommendations",Integer.class));
    }

    @ParameterizedTest @ValueSource(strings={"/mastery-map","/recommendations","/attempts",""})
    void ad16OwnerRejectsLeftAbsentForeignAndWrongRolesBeforeProtectedReads(String suffix) throws Exception {
        guidanceFixture();
        String path="/api/instructor/courses/"+COURSE+"/learners/"+LEARNER+suffix;
        json(call(new Operation(HttpMethod.GET,path,null),bearer(OWNER)),200);
        assertProblem(call(new Operation(HttpMethod.GET,path,null),bearer(OTHER)),403,null);
        assertProblem(call(new Operation(HttpMethod.GET,path,null),bearer(ADMIN)),403,null);
        jdbc.update("UPDATE public.enrollments SET status='left' WHERE course_id=? AND user_id=?",COURSE,LEARNER);
        assertProblem(call(new Operation(HttpMethod.GET,path,null),bearer(OWNER)),404,null);
        jdbc.update("DELETE FROM public.enrollments WHERE course_id=? AND user_id=?",COURSE,LEARNER);
        assertProblem(call(new Operation(HttpMethod.GET,path,null),bearer(OWNER)),404,null);
        jdbc.update("UPDATE public.courses SET publication_status='hidden' WHERE id=?",COURSE);
        assertProblem(call(new Operation(HttpMethod.GET,path,null),bearer(OTHER)),404,null);
    }

    @Test void ad16AuthenticationSyntaxRoleAndNoStorePrecedenceAndDefaultDeny() throws Exception {
        guidanceFixture();
        for(String path:List.of("/api/courses/bad/mastery-map","/api/instructor/courses/bad/learners",
                "/api/instructor/courses/"+COURSE+"/learners/bad/attempts","/api/me/recommendations?size=0")) {
            var operation=new Operation(HttpMethod.GET,path,null);
            var unauth=call(operation,null); assertProblem(unauth,401,null);
            assertEquals("no-store",unauth.getResponse().getHeader("Cache-Control"));
            var malformed=call(operation,bearer(ADMIN)); assertProblem(malformed,400,null);
            assertEquals("no-store",malformed.getResponse().getHeader("Cache-Control"));
        }
        for(String query:List.of("?page=0&page=1","?page=-1","?size=101","?page=2147483648","?unexpected=x"))
            assertProblem(call(new Operation(HttpMethod.GET,"/api/me/recommendations"+query,null),bearer(LEARNER)),400,null);
        assertProblem(call(new Operation(HttpMethod.GET,"/api/courses/"+COURSE+"/mastery-map",null),bearer(ADMIN)),403,null);
        assertProblem(call(new Operation(HttpMethod.POST,"/api/me/recommendations",null),bearer(LEARNER)),403,null);
        assertProblem(call(new Operation(HttpMethod.GET,"/api/instructor/courses/"+COURSE+"/learners/"+LEARNER+"/export",null),bearer(OWNER)),403,null);
    }

    @ParameterizedTest @ValueSource(strings={"hidden","published"})
    void ad16MapHomeAndOwnerMapRejectForeignAncestryBeforeFiltering(String publication) throws Exception {
        var f=guidanceFixture();
        UUID foreign="published".equals(publication)?lesson(chapter(SECOND,1),1):hiddenLesson(chapter(SECOND,1),1);
        jdbc.update("INSERT INTO public.lesson_skills(id,lesson_id,skill_id) VALUES (?,?,?)",UUID.randomUUID(),foreign,f.loops());
        for(String path:List.of("/api/courses/"+COURSE+"/mastery-map","/api/me/recommendations"))
            assertProblem(call(new Operation(HttpMethod.GET,path,null),bearer(LEARNER)),500,null);
        assertProblem(call(new Operation(HttpMethod.GET,"/api/instructor/courses/"+COURSE+"/learners/"+LEARNER+"/mastery-map",null),bearer(OWNER)),500,null);
    }

    @Test void ad16BulkAndSingleGuidanceRejectTheSameNewestTieAndHistoryRetainsEveryRow() throws Exception {
        var f=guidanceFixture(); UUID e=ad16Enrollment();
        guidanceHistory(e,f.l1(),"continue","Continue with the next lesson in the course order.",0);
        guidanceHistory(e,f.l2(),"remedial","Second guidance at the same instant",0);
        for(String path:List.of("/api/me/recommendations","/api/courses/"+COURSE+"/adaptive-guidance"))
            assertProblem(call(new Operation(HttpMethod.GET,path,null),bearer(LEARNER)),500,null);
        assertProblem(call(new Operation(HttpMethod.GET,"/api/instructor/courses/"+COURSE+"/learners",null),bearer(OWNER)),500,null);
        var log=json(call(new Operation(HttpMethod.GET,"/api/instructor/courses/"+COURSE+"/learners/"+LEARNER+"/recommendations",null),bearer(OWNER)),200);
        assertEquals(2,log.get("totalElements").asInt());
    }

    @Test void ad16HistoryOrdersGuidanceBeforeSkipsAtExactMicrosecondsAndOwnerMarkerIsUnfiltered() throws Exception {
        var f=guidanceFixture(); UUID e=ad16Enrollment();
        guidanceHistory(e,f.l2(),"skip","Skip",0);
        guidanceHistory(e,f.l1(),"continue","Old guidance",0);
        Instant instant=Instant.parse("2026-11-28T00:00:01.123456Z");
        jdbc.update("INSERT INTO public.path_recommendations(id,enrollment_id,lesson_id,recommendation_type,reason,recommended_at) VALUES (?,?,?,'remedial','Stale but retained',?)",
                UUID.randomUUID(),e,f.l2(),OffsetDateTime.ofInstant(instant,ZoneOffset.UTC));
        String root="/api/instructor/courses/"+COURSE+"/learners/"+LEARNER;
        var detail=json(call(new Operation(HttpMethod.GET,root,null),bearer(OWNER)),200);
        assertEquals("remedial",detail.get("currentRecommendation").get("type").asString());
        assertEquals(instant,Instant.parse(detail.get("currentRecommendation").get("recommendedAt").asString()));
        var log=json(call(new Operation(HttpMethod.GET,root+"/recommendations?size=2",null),bearer(OWNER)),200);
        assertEquals(3,log.get("totalElements").asInt());
        assertEquals("remedial",log.get("content").get(0).get("type").asString());
        assertEquals("continue",log.get("content").get(1).get("type").asString());
        var last=json(call(new Operation(HttpMethod.GET,root+"/recommendations?size=2&page=1",null),bearer(OWNER)),200);
        assertEquals("skip",last.get("content").get(0).get("type").asString());
        assertTrue(json(call(new Operation(HttpMethod.GET,"/api/me/recommendations",null),bearer(LEARNER)),200).get("content").get(0).get("recommendation").isNull());
    }

    @Test void ad16HomeAndGuidanceShareValidityAcrossCompletionRenameAndDisabledMode() throws Exception {
        var f=guidanceFixture(); UUID e=ad16Enrollment();
        guidanceHistory(e,f.l1(),"continue","Continue with the next lesson in the course order.",0);
        var original = committedHistory(e);
        assertEquals(1, original.size());
        var initial = ad16GuidanceRecommendation();
        assertStoredRecommendation(initial, original.getFirst(), false);
        assertEquals(initial, ad16HomeRecommendation());
        jdbc.update("UPDATE public.lessons SET publication_status='hidden' WHERE id=?", f.l1());
        assertAd16RecommendationAbsent();
        jdbc.update("UPDATE public.lessons SET publication_status='published' WHERE id=?", f.l1());
        assertEquals(initial, ad16HomeRecommendation());
        assertEquals(initial, ad16GuidanceRecommendation());
        jdbc.update("INSERT INTO public.lesson_progress(id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES (?,?,?,true,false)",UUID.randomUUID(),e,f.l1());
        assertAd16RecommendationAbsent();
        jdbc.update("INSERT INTO public.skill_prerequisites(id,course_id,skill_id,prerequisite_skill_id) VALUES (?,?,?,?)",UUID.randomUUID(),COURSE,f.strings(),f.loops());
        mastery(f.strings(),"weak"); mastery(f.loops(),"learning");
        guidanceHistory(e, f.l1(), "remedial",
                "Review this lesson first: your skill \"Strings\" is Weak and its prerequisite \"Loops\" is not yet Mastered.", 1);
        var history = committedHistory(e);
        assertEquals(2, history.size());
        assertEquals(original.getFirst(), history.getLast());
        var visible = ad16HomeRecommendation();
        assertStoredRecommendation(visible, history.getFirst(), true);
        assertEquals(visible, ad16GuidanceRecommendation());
        String title = jdbc.queryForObject("SELECT title FROM lessons WHERE id=?", String.class, f.l1());
        assertEquals(title, ad16HomeRow().get("targetLessonTitle").asString());
        jdbc.update("UPDATE public.courses SET adaptive_enabled=false WHERE id=?", COURSE);
        assertAd16RecommendationAbsent();
        jdbc.update("UPDATE public.courses SET adaptive_enabled=true WHERE id=?", COURSE);
        assertEquals(visible, ad16HomeRecommendation());
        jdbc.update("UPDATE public.skills SET name='Independent skill' WHERE id=?", f.arrays());
        assertEquals(visible, ad16HomeRecommendation());
        assertEquals(visible, ad16GuidanceRecommendation());

        for (UUID lesson : List.of(f.l2(), f.unmapped())) {
            jdbc.update("INSERT INTO lesson_progress(id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES (?,?,?,true,false)",
                    UUID.randomUUID(), e, lesson);
        }
        jdbc.update("UPDATE enrollments SET status='completed' WHERE id=?", e);
        String token = bearer(LEARNER);
        assertEquals(0, json(call(new Operation(HttpMethod.GET, "/api/me/recommendations", null), token), 200)
                .get("totalElements").asInt());
        assertEquals(visible, ad16GuidanceRecommendation());
        String membership = "/api/courses/" + COURSE + "/membership";
        assertEquals("left", json(call(new Operation(HttpMethod.DELETE, membership, null), token), 200).get("status").asString());
        assertEquals(0, json(call(new Operation(HttpMethod.GET, "/api/me/recommendations", null), token), 200)
                .get("totalElements").asInt());
        assertEquals(history, committedHistory(e));
        assertEquals("active", json(call(new Operation(HttpMethod.PUT, membership, null), token), 200).get("status").asString());
        assertEquals(e, ad16Enrollment());
        assertEquals(3, jdbc.queryForObject("SELECT count(*) FROM lesson_progress WHERE enrollment_id=? AND completed", Integer.class, e));
        assertEquals(visible, ad16GuidanceRecommendation());
        var rejoined = ad16HomeRow();
        assertEquals(visible, rejoined.get("recommendation"));
        assertEquals(title, rejoined.get("targetLessonTitle").asString());
        jdbc.update("UPDATE public.skills SET name='Renamed' WHERE id=?",f.loops());
        assertAd16RecommendationAbsent();
        assertEquals(history, committedHistory(e));
    }

    @ParameterizedTest @ValueSource(strings={"completed","left","hidden"})
    void ad16HomeOmitsExcludedPopulationRatherThanSynthesizingNullRows(String excluded) throws Exception {
        guidanceFixture();
        if(excluded.equals("hidden")) jdbc.update("UPDATE public.courses SET publication_status='hidden' WHERE id=?",COURSE);
        else jdbc.update("UPDATE public.enrollments SET status=? WHERE course_id=? AND user_id=?",excluded,COURSE,LEARNER);
        var result=json(call(new Operation(HttpMethod.GET,"/api/me/recommendations",null),bearer(LEARNER)),200);
        assertEquals(0,result.get("totalElements").asInt()); assertEquals(0,result.get("content").size());
    }

    @Test void ad16DistributionAndNewCourseReadsUseOneReadOnlySnapshotAndColumnPrivileges() {
        var f=guidanceFixture(); mastery(f.loops(),"unknown"); mastery(f.arrays(),"mastered"); mastery(f.strings(),"weak");
        String role="ad16_read_"+UUID.randomUUID().toString().replace("-",""); jdbc.execute("CREATE ROLE "+role+" NOLOGIN");
        try {
            jdbc.execute("GRANT USAGE ON SCHEMA public TO "+role);
            jdbc.execute("GRANT SELECT ON public.users,public.courses,public.chapters,public.lessons,public.enrollments,public.lesson_progress,public.skills,public.skill_prerequisites,public.lesson_skills,public.quizzes,public.attempts,public.attempt_answers,public.quiz_questions,public.questions,public.path_recommendations TO "+role);
            jdbc.execute("GRANT SELECT(user_id,skill_id,state) ON public.learner_skill_masteries TO "+role);
            jdbc.execute("GRANT SELECT(id,lesson_id,publication_status) ON public.learning_materials TO "+role);
            outer(TransactionDefinition.ISOLATION_REPEATABLE_READ,true).execute(status->{
                jdbc.execute("SET LOCAL ROLE "+role);
                var distribution=masteryQueries.readMasteryDistribution(COURSE,Set.of(LEARNER));
                assertEquals(List.of("Arrays","Loops","Strings"),distribution.stream().map(MasteryQueryService.SkillMasteryCount::skillName).toList());
                assertEquals(1,distribution.get(0).mastered()); assertEquals(1,distribution.get(1).unknown()); assertEquals(1,distribution.get(2).weak());
                assertEquals(1,as(OWNER,Role.INSTRUCTOR,()->enrollment.listJoinedLearners(COURSE,0,20)).totalElements());
                assertEquals(3,as(OWNER,Role.INSTRUCTOR,()->masteryQueries.readOwnedMasteryMap(COURSE,LEARNER)).skills().size());
                assertEquals(1,as(LEARNER,Role.LEARNER,()->masteryQueries.listMyRecommendations(0,20)).totalElements());
                assertNull(jdbc.queryForObject("SELECT pg_current_xact_id_if_assigned()",Object.class));
                return null;
            });
        } finally { jdbc.execute("DROP OWNED BY "+role); jdbc.execute("DROP ROLE "+role); }
    }

    @Test void ad16MapEstablishedSnapshotKeepsOldGraphAndMasteryAfterConcurrentCommit() {
        var f=guidanceFixture();
        outer(TransactionDefinition.ISOLATION_REPEATABLE_READ,true).execute(status->{
            var before=as(LEARNER,Role.LEARNER,()->masteryQueries.readMasteryMap(COURSE));
            commitSqlElsewhere("UPDATE public.skills SET name='Changed after snapshot' WHERE id=?",f.loops());
            assertEquals(before,as(LEARNER,Role.LEARNER,()->masteryQueries.readMasteryMap(COURSE)));
            return null;
        });
        assertTrue(as(LEARNER,Role.LEARNER,()->masteryQueries.readMasteryMap(COURSE)).skills().stream().anyMatch(s->s.name().equals("Changed after snapshot")));
    }

    @Test void ad16JoinedLearnerIdsProducerIsImmutableAndExcludesLeftMembership() {
        guidanceFixture();
        outer(TransactionDefinition.ISOLATION_READ_COMMITTED,true).execute(status->{
            var result=enrollment.joinedLearnerIds(COURSE); assertEquals(Set.of(LEARNER),result);
            assertThrows(UnsupportedOperationException.class,()->result.clear());
            assertEquals(Set.of(),enrollment.joinedLearnerIds(UUID.randomUUID())); return null;
        });
        jdbc.update("UPDATE public.enrollments SET status='completed' WHERE course_id=?",COURSE);
        outer(TransactionDefinition.ISOLATION_READ_COMMITTED,true).execute(s->{ assertEquals(Set.of(LEARNER),enrollment.joinedLearnerIds(COURSE));return null; });
        jdbc.update("UPDATE public.enrollments SET status='left' WHERE course_id=?",COURSE);
        outer(TransactionDefinition.ISOLATION_READ_COMMITTED,true).execute(s->{ assertTrue(enrollment.joinedLearnerIds(COURSE).isEmpty());return null; });
        assertThrows(IllegalTransactionStateException.class,()->enrollment.joinedLearnerIds(COURSE));
    }

    @Test void ad16ExecutionHistorySeesSkipOnlyLatestTimeUnderRootAndRejectsReportingReuse() {
        var f=guidanceFixture(); UUID e=ad16Enrollment();
        guidanceHistory(e,f.l1(),"continue","Current",0); guidanceHistory(e,f.l2(),"skip","Later skip",1);
        assertThrows(IllegalStateException.class,()->outer(TransactionDefinition.ISOLATION_READ_COMMITTED,false).execute(s->recommendationService.readExecutionHistory(COURSE,LEARNER)));
        var result=as(LEARNER,Role.LEARNER,()->service.withLearnerAssessmentWrite(COURSE,()->recommendationService.readExecutionHistory(COURSE,LEARNER)));
        assertEquals("Current",result.currentGuidance().orElseThrow().reason());
        assertEquals(Instant.parse("2026-11-28T00:00:01Z"),result.latestHistoryInstant().orElseThrow());
        jdbc.update("DELETE FROM public.path_recommendations WHERE enrollment_id=? AND recommendation_type='continue'",e);
        var skipOnly=as(LEARNER,Role.LEARNER,()->service.withLearnerAssessmentWrite(COURSE,()->recommendationService.readExecutionHistory(COURSE,LEARNER)));
        assertTrue(skipOnly.currentGuidance().isEmpty());assertEquals(result.latestHistoryInstant(),skipOnly.latestHistoryInstant());
        assertThrows(IllegalStateException.class,()->outer(TransactionDefinition.ISOLATION_REPEATABLE_READ,true).execute(s->recommendationService.readExecutionHistory(COURSE,LEARNER)));
    }

    @Test void ad16MapUsesRealAs16EvidenceWithoutRecomputingStoredMasteryAndOwnerAttemptsStaySubmittedOnly() throws Exception {
        var f=guidanceFixture(); UUID question=question(f.loops(),"easy");
        UUID quiz=practiceQuiz(COURSE,"Evidence quiz","practice","published",question);
        UUID attempt=attemptRow(quiz);
        jdbc.update("INSERT INTO public.attempt_answers(id,attempt_id,question_id,position,selected_options,is_correct) VALUES (?,?,?,1,ARRAY[true,false],true)",UUID.randomUUID(),attempt,question);
        jdbc.update("UPDATE public.attempts SET submitted_at=started_at+interval '1 second',score_percentage=100 WHERE id=?",attempt);
        mastery(f.loops(),"weak");
        String self=bearer(LEARNER),owner=bearer(OWNER);
        String root="/api/instructor/courses/"+COURSE+"/learners/"+LEARNER;
        var learner=json(call(new Operation(HttpMethod.GET,"/api/courses/"+COURSE+"/mastery-map",null),self),200);
        var owned=json(call(new Operation(HttpMethod.GET,root+"/mastery-map",null),owner),200);
        assertEquals(learner,owned);
        var skill=learner.get("skills").valueStream().filter(s->s.get("id").asString().equals(f.loops().toString())).findFirst().orElseThrow();
        assertEquals("weak",skill.get("state").asString()); assertEquals(100,skill.get("latestScore").asInt());
        assertFalse(skill.get("latestAssessedAt").isNull());
        assertEquals("weak",jdbc.queryForObject("SELECT state FROM public.learner_skill_masteries WHERE user_id=? AND skill_id=?",String.class,LEARNER,f.loops()));
        var attempts=json(call(new Operation(HttpMethod.GET,root+"/attempts",null),owner),200);
        assertEquals(1,attempts.get("totalElements").asInt()); assertEquals(attempt.toString(),attempts.get("content").get(0).get("attemptId").asString());
        assertEquals(Set.of("attemptId","quizId","quizTitle","quizKind","attemptNumber","submittedAt","scorePercentage"),
                attempts.get("content").get(0).propertyStream().map(Map.Entry::getKey).collect(Collectors.toSet()));
    }

    @Test void ad16HomeExecutesOneSetBasedQueryPerAdaptiveDataSetForTwoCoursesAndMatchesProgressPaging() throws Exception {
        guidanceFixture();
        jdbc.update("UPDATE public.courses SET adaptive_enabled=true,adaptive_settings='{}'::jsonb WHERE id=?",SECOND);
        jdbc.update("INSERT INTO public.enrollments(id,user_id,course_id,status) VALUES (?,?,?,'active')",UUID.randomUUID(),LEARNER,SECOND);
        skillRow(SECOND,"Second Course skill");
        List<String> sql=new ArrayList<>();RECORDED_SQL.set(sql);
        try { assertEquals(2,as(LEARNER,Role.LEARNER,()->masteryQueries.listMyRecommendations(0,20)).content().size()); }
        finally {RECORDED_SQL.remove();}
        for(String table:List.of("skills","skill_prerequisites","lesson_skills","learner_skill_masteries","path_recommendations")) {
            long queries=sql.stream().map(q->q.toLowerCase(java.util.Locale.ROOT)).filter(q->q.matches("(?s).*\\bfrom (public\\.)?"+table+"\\b.*")).count();
            assertEquals(1,queries,table+": "+sql);
        }
        String token=bearer(LEARNER);
        for(int page=0;page<3;page++) {
            var recommendations=json(call(new Operation(HttpMethod.GET,"/api/me/recommendations?size=1&page="+page,null),token),200);
            var progress=json(call(new Operation(HttpMethod.GET,"/api/me/course-progress?size=1&page="+page,null),token),200);
            assertEquals(progress.get("totalElements"),recommendations.get("totalElements"));
            assertEquals(progress.get("content").valueStream().map(row->row.get("courseId").asString()).toList(),
                    recommendations.get("content").valueStream().map(row->row.get("courseId").asString()).toList());
        }
    }

    @Test void ad16InsightsUseJoinedPopulationNamesProgressAndAllFourMasteryCounts() throws Exception {
        var f=guidanceFixture();UUID e=ad16Enrollment();
        jdbc.update("INSERT INTO public.lesson_progress(id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES (?,?,?,true,true)",UUID.randomUUID(),e,f.l1());
        jdbc.update("UPDATE public.users SET role='learner' WHERE id=?",OTHER);
        jdbc.update("INSERT INTO public.enrollments(id,user_id,course_id,status) VALUES (?,?,?,'completed')",UUID.randomUUID(),OTHER,COURSE);
        mastery(f.loops(),"learning");mastery(f.arrays(),"mastered");mastery(f.strings(),"weak");
        skillRow(COURSE,"Implicit Unknown");
        String root="/api/instructor/courses/"+COURSE+"/learners";
        var list=json(call(new Operation(HttpMethod.GET,root+"?size=1",null),bearer(OWNER)),200);
        assertEquals(2,list.get("totalElements").asInt());assertEquals(1,list.get("content").size());
        var detail=json(call(new Operation(HttpMethod.GET,root+"/"+LEARNER,null),bearer(OWNER)),200);
        assertEquals("CO14 user",detail.get("displayName").asString());assertEquals(33,detail.get("progressPercentage").asInt());
        assertEquals(1,detail.get("completedLessons").asInt());assertEquals(3,detail.get("totalLessons").asInt());
        for(String state:List.of("unknown","learning","mastered","weak"))assertEquals(1,detail.get("masteryCounts").get(state).asInt());
    }

    @Test void ad16AdmittedMappingAssertionRejectsMissingTargetsAndIncompatibleTransactions() {
        var f=guidanceFixture();
        Map<UUID,Set<UUID>> targets=Map.of(COURSE,Set.of(f.hidden()));
        assertThrows(IllegalTransactionStateException.class,()->structure.requireAdmittedMappedLessonsInCourses(targets));
        for(int isolation:List.of(TransactionDefinition.ISOLATION_READ_COMMITTED,TransactionDefinition.ISOLATION_REPEATABLE_READ))
            for(boolean readOnly:List.of(false,true)) {
                if(isolation==TransactionDefinition.ISOLATION_REPEATABLE_READ && readOnly) continue;
                assertThrows(IllegalStateException.class,()->outer(isolation,readOnly).execute(status->{
                    structure.requireAdmittedMappedLessonsInCourses(targets);return null;
                }));
            }
        outer(TransactionDefinition.ISOLATION_REPEATABLE_READ,true).execute(status->{
            as(LEARNER,Role.LEARNER,()->learnerStates.readLearnerState(COURSE));
            structure.requireAdmittedMappedLessonsInCourses(targets);return null;
        });
        assertThrows(IllegalStateException.class,()->outer(TransactionDefinition.ISOLATION_REPEATABLE_READ,true).execute(status->{
            as(LEARNER,Role.LEARNER,()->learnerStates.readLearnerState(COURSE));
            structure.requireAdmittedMappedLessonsInCourses(Map.of(COURSE,Set.of(UUID.randomUUID())));return null;
        }));
    }

    private UUID ad16Enrollment() { return jdbc.queryForObject("SELECT id FROM public.enrollments WHERE course_id=? AND user_id=?",UUID.class,COURSE,LEARNER); }
    private static void assertStoredRecommendation(JsonNode actual, PathRecommendation stored, boolean completed) {
        assertEquals(stored.recommendationType().name().toLowerCase(java.util.Locale.ROOT), actual.get("type").asString());
        assertEquals(stored.lessonId().toString(), actual.get("targetLessonId").asString());
        assertEquals(stored.reason(), actual.get("reason").asString());
        assertEquals(stored.recommendedAt(), Instant.parse(actual.get("recommendedAt").asString()));
        assertEquals(completed, actual.get("targetCompleted").asBoolean());
    }

    private JsonNode ad16HomeRow() throws Exception {
        var row = json(call(new Operation(HttpMethod.GET, "/api/me/recommendations", null), bearer(LEARNER)), 200)
                .get("content").get(0);
        assertEquals(COURSE.toString(), row.get("courseId").asString());
        return row;
    }
    private JsonNode ad16HomeRecommendation() throws Exception { return ad16HomeRow().get("recommendation"); }
    private JsonNode ad16GuidanceRecommendation() throws Exception { return guidanceJson(COURSE,bearer(LEARNER)).get("currentRecommendation"); }
    private void assertAd16RecommendationAbsent() throws Exception {
        assertTrue(ad16GuidanceRecommendation().isNull());
        var row = ad16HomeRow();
        assertTrue(row.get("recommendation").isNull());
        assertTrue(row.get("targetLessonTitle").isNull());
    }

    private PracticeFixture guidanceFixture() {
        var f = practiceFixture();
        jdbc.update("UPDATE public.courses SET adaptive_settings = ?::jsonb WHERE id = ?",
                "{\"weak\":{\"numerator\":1,\"denominator\":2},\"mastered\":{\"numerator\":4,\"denominator\":5},\"minimumQuestionsPerSkill\":6}", COURSE);
        return f;
    }
    private JsonNode guidanceJson(UUID course, String token) throws Exception {
        var result = call(new Operation(HttpMethod.GET, "/api/courses/" + course + "/adaptive-guidance", null), token);
        assertEquals("no-store", result.getResponse().getHeader("Cache-Control"));
        return json(result, 200);
    }
    private void guidanceHistory(UUID enrollmentId, UUID lesson, String type, String reason, int second) {
        jdbc.update("INSERT INTO public.path_recommendations (id,enrollment_id,lesson_id,recommendation_type,reason,recommended_at) "
                + "VALUES (?,?,?,?,?,?)", UUID.randomUUID(), enrollmentId, lesson, type, reason,
                OffsetDateTime.parse("2026-11-28T00:00:00Z").plusSeconds(second));
    }

    private record PracticeFixture(UUID l1, UUID l2, UUID unmapped, UUID hidden, UUID loops, UUID arrays, UUID strings) { }

    private PracticeFixture practiceFixture() {
        jdbc.update("UPDATE public.courses SET adaptive_enabled = true, adaptive_settings = '{}'::jsonb WHERE id = ?", COURSE);
        UUID chapter = chapter(COURSE, 1);
        UUID l1 = lesson(chapter, 1), l2 = lesson(chapter, 2), unmapped = lesson(chapter, 3), hidden = hiddenLesson(chapter, 4);
        UUID loops = skillRow(COURSE, "Loops"), arrays = skillRow(COURSE, "Arrays"), strings = skillRow(COURSE, "Strings");
        for (UUID[] pair : List.of(new UUID[] {l1, loops}, new UUID[] {l1, arrays}, new UUID[] {l2, strings},
                new UUID[] {hidden, loops})) {
            jdbc.update("INSERT INTO public.lesson_skills (id,lesson_id,skill_id) VALUES (?,?,?)", UUID.randomUUID(), pair[0], pair[1]);
        }
        jdbc.update("INSERT INTO public.enrollments (id,user_id,course_id,status) VALUES (?,?,?,'active')",
                UUID.randomUUID(), LEARNER, COURSE);
        return new PracticeFixture(l1, l2, unmapped, hidden, loops, arrays, strings);
    }

    private void mastery(UUID skill, String state) {
        jdbc.update("INSERT INTO public.learner_skill_masteries (id,user_id,skill_id,state) VALUES (?,?,?,?)",
                UUID.randomUUID(), LEARNER, skill, state);
    }

    private UUID question(UUID skill, String difficulty) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.questions (id,skill_id,prompt,kind,difficulty,options,correct_options) "
                + "VALUES (?,?,'Pick one','true_false',?,ARRAY['True','False'],ARRAY[true,false])", id, skill, difficulty);
        return id;
    }

    private UUID practiceQuiz(UUID course, String title, String kind, String status, UUID... questions) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.quizzes (id,course_id,title,kind,time_limit_seconds,publication_status) "
                + "VALUES (?,?,?,?,60,?)", id, course, title, kind, status);
        for (int i = 0; i < questions.length; i++) {
            jdbc.update("INSERT INTO public.quiz_questions (id,quiz_id,question_id,position) VALUES (?,?,?,?)",
                    UUID.randomUUID(), id, questions[i], i + 1);
        }
        return id;
    }

    private MvcResult practice(UUID course, UUID lesson, String authorization) throws Exception {
        return call(new Operation(HttpMethod.GET, "/api/courses/" + course + "/lessons/" + lesson + "/practice-recommendation",
                null), authorization);
    }

    private static JsonNode practiceJson(MvcResult result) throws Exception {
        JsonNode body = json(result, 200);
        assertEquals("no-store", result.getResponse().getHeader("Cache-Control"));
        return body;
    }

    private static Set<String> fieldNames(JsonNode node) {
        Set<String> names = new java.util.TreeSet<>();
        node.propertyNames().forEach(names::add);
        return names;
    }

    private static void assertRecommended(JsonNode node, UUID quiz, String title, String difficulty, String target,
            boolean fallback, UUID skill, String skillName, String state, String reason) {
        assertEquals(Set.of("quizId", "quizTitle", "difficulty", "targetDifficulty", "fallback", "skillId", "skillName",
                "skillState", "reason"), fieldNames(node));
        assertEquals(quiz.toString(), node.get("quizId").asString());
        assertEquals(title, node.get("quizTitle").asString());
        assertEquals(difficulty, node.get("difficulty").asString());
        assertEquals(target, node.get("targetDifficulty").asString());
        assertEquals(fallback, node.get("fallback").asBoolean());
        assertEquals(skill.toString(), node.get("skillId").asString());
        assertEquals(skillName, node.get("skillName").asString());
        assertEquals(state, node.get("skillState").asString());
        assertEquals(reason, node.get("reason").asString());
    }

    /** Every row a write by this read could touch, as one comparable text. */
    private String mutableState() {
        return jdbc.queryForObject("SELECT concat_ws(';', "
                + "(SELECT 'masteries=' || coalesce(string_agg(user_id || ':' || skill_id || ':' || state, ',' ORDER BY skill_id), '') "
                + "FROM public.learner_skill_masteries), "
                + "(SELECT 'history=' || count(*) FROM public.path_recommendations), "
                + "(SELECT 'progress=' || coalesce(string_agg(lesson_id || ':' || completed || ':' || mastery_skipped, ',' ORDER BY lesson_id), '') "
                + "FROM public.lesson_progress), "
                + "(SELECT 'enrollments=' || coalesce(string_agg(id || ':' || status || ':' || coalesce(resume_lesson_id::text, '-') "
                + "|| ':' || coalesce(last_visited_at::text, '-'), ',' ORDER BY id), '') FROM public.enrollments), "
                + "(SELECT 'attempts=' || count(*) FROM public.attempts), "
                + "(SELECT 'quizzes=' || coalesce(string_agg(id || ':' || publication_status, ',' ORDER BY id), '') FROM public.quizzes), "
                + "(SELECT 'members=' || count(*) FROM public.quiz_questions), "
                + "(SELECT 'refresh_sessions=' || count(*) FROM public.refresh_sessions))", String.class);
    }

    /** One published Course with three published Lessons, L1-L3 mapped (in the context only) to S1-S3. */
    private record HistoryFixture(UUID enrollment, UUID l1, UUID l2, UUID l3, UUID s1, UUID s2, UUID s3) {
        DecisionContext context(Map<UUID, MasteryState> states) {
            Map<UUID, MasteryState> mastery = new LinkedHashMap<>(Map.of(
                    s1, MasteryState.UNKNOWN, s2, MasteryState.UNKNOWN, s3, MasteryState.UNKNOWN));
            mastery.putAll(states);
            return new DecisionContext(COURSE, LEARNER,
                    List.of(new LessonInput(l1, false, Set.of(s1)), new LessonInput(l2, false, Set.of(s2)),
                            new LessonInput(l3, false, Set.of(s3))),
                    mastery, List.of(), Map.of(s1, "Skill one", s2, "Skill two", s3, "Skill three"));
        }
    }

    private HistoryFixture historyFixture() {
        UUID chapter = chapter(COURSE, 1);
        UUID l1 = lesson(chapter, 1), l2 = lesson(chapter, 2), l3 = lesson(chapter, 3);
        UUID enrollmentId = UUID.randomUUID();
        jdbc.update("INSERT INTO public.enrollments (id,user_id,course_id,status) VALUES (?,?,?,'active')",
                enrollmentId, LEARNER, COURSE);
        return new HistoryFixture(enrollmentId, l1, l2, l3, UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
    }

    /** One submission-like unit: history inputs read under the caller's transaction, then recorded. */
    private void runInUnit(HistoryFixture fixture, Clock clock, AdaptiveDecision decision) {
        new TransactionTemplate(transactions).executeWithoutResult(status ->
                decisions(clock).recordAndPublish(fixture.context(Map.of()), fixture.enrollment(), decision,
                        currentGuidance(fixture.enrollment()), latestInstant(fixture.enrollment())));
    }

    /** The production service wired to the real history service and publisher, with a test clock (ADR011 §9). */
    private AdaptiveDecisionService decisions(Clock clock) {
        try {
            return BeanUtils.instantiateClass(AdaptiveDecisionService.class.getDeclaredConstructor(
                    RecommendationService.class, ApplicationEventPublisher.class, Clock.class),
                    recommendationService, context, clock);
        } catch (NoSuchMethodException missing) {
            throw new AssertionError(missing);
        }
    }

    private static AdaptiveDecision decisionOf(Recommendation... drafts) {
        return new AdaptiveDecision(Arrays.stream(drafts).filter(draft -> draft.type() == RecommendationType.SKIP)
                .map(Recommendation::targetLessonId).toList(), List.of(drafts));
    }

    private static Recommendation skipDraft(UUID lesson) {
        return new Recommendation(RecommendationType.SKIP, lesson,
                "Tested out: you have mastered every skill in this lesson (\"Skill one\").");
    }

    private static Recommendation continueDraft(UUID lesson) {
        return new Recommendation(RecommendationType.CONTINUE, lesson, RecommendationReasonBuilder.continueInCourseOrder());
    }

    private static Recommendation remedialDraft(UUID lesson) {
        return new Recommendation(RecommendationType.REMEDIAL, lesson, RecommendationReasonBuilder.remedial("Skill two", "Skill one"));
    }

    /** ADR011 §7 current row, read as AD13/AD16 would; two rows sharing the greatest instant are an integrity failure. */
    private Optional<PathRecommendation> currentGuidance(UUID enrollmentId) {
        List<PathRecommendation> rows = history(enrollmentId).stream()
                .filter(row -> row.recommendationType() != RecommendationType.SKIP).limit(2).toList();
        if (rows.size() == 2 && rows.get(0).recommendedAt().equals(rows.get(1).recommendedAt())) {
            throw new IllegalStateException("Two current recommendations share one instant");
        }
        return rows.stream().findFirst();
    }

    private Optional<Instant> latestInstant(UUID enrollmentId) {
        return history(enrollmentId).stream().map(PathRecommendation::recommendedAt).findFirst();
    }

    /** History in ADR011 §9 order, on the current (possibly transactional) connection. */
    private List<PathRecommendation> history(UUID enrollmentId) {
        return jdbc.query("SELECT id, enrollment_id, lesson_id, recommendation_type, reason, recommended_at "
                        + "FROM public.path_recommendations WHERE enrollment_id = ? ORDER BY recommended_at DESC, "
                        + "CASE WHEN recommendation_type = 'skip' THEN 1 ELSE 0 END, lesson_id::text",
                (row, n) -> new PathRecommendation(row.getObject("id", UUID.class), row.getObject("enrollment_id", UUID.class),
                        row.getObject("lesson_id", UUID.class),
                        RecommendationType.valueOf(row.getString("recommendation_type").toUpperCase(java.util.Locale.ROOT)),
                        row.getString("reason"), row.getObject("recommended_at", OffsetDateTime.class).toInstant()),
                enrollmentId);
    }

    /** Independent committed read on a fresh connection. */
    private List<PathRecommendation> committedHistory(UUID enrollmentId) {
        assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
        return history(enrollmentId);
    }

    private RecommendationCreatedEvent onlyRecommendationEvent() {
        assertEquals(1, recommendationEvents.received().size());
        return recommendationEvents.received().getFirst();
    }

    /**
     * Test-scoped after-commit subscriber with the phase IN15 uses (ADR012 §8); it only observes
     * delivery and can be told to fail.
     */
    static class RecommendationEventProbe {
        private final List<RecommendationCreatedEvent> received = new CopyOnWriteArrayList<>();
        private volatile RuntimeException failure;

        @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
        void onRecommendationCreated(RecommendationCreatedEvent event) {
            received.add(event);
            RuntimeException configured = failure;
            if (configured != null) throw configured;
        }

        List<RecommendationCreatedEvent> received() { return received; }
        void failWith(RuntimeException exception) { failure = exception; }
        void reset() { received.clear(); failure = null; }
    }

    /** Settable UTC test clock, local to one test (ADR008 §6). */
    private static final class MutableClock extends Clock {
        private final AtomicReference<Instant> now;
        MutableClock(Instant start) { now = new AtomicReference<>(start); }
        void set(Instant instant) { now.set(instant); }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now.get(); }
    }

    private UUID chapter(UUID course, int position) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.chapters (id,course_id,title,position) VALUES (?,?,?,?)", id, course, "Chapter " + position, position);
        return id;
    }

    private UUID lesson(UUID chapter, int position) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.lessons (id,chapter_id,title,position,publication_status) VALUES (?,?,?,?,'published')",
                id, chapter, "Lesson " + position, position);
        return id;
    }

    private UUID hiddenLesson(UUID chapter, int position) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.lessons (id,chapter_id,title,position,publication_status) VALUES (?,?,?,?,'hidden')",
                id, chapter, "Lesson " + position, position);
        return id;
    }

    private UUID material(UUID lesson) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.learning_materials (id,lesson_id,title,material_type,publication_status,text_content) "
                + "VALUES (?,?,'Notes','text','hidden','Original text')", id, lesson);
        return id;
    }

    /** Every Course-owned value the direct-write regressions could change, read on a fresh connection. */
    private String contentSnapshot() {
        return jdbc.queryForObject("SELECT concat_ws('|', (SELECT concat_ws(',', title, publication_status, adaptive_enabled, "
                + "adaptive_settings::text) FROM public.courses WHERE id = ?), "
                + "(SELECT string_agg(concat_ws(',', id, title, position), ';' ORDER BY id) FROM public.chapters WHERE course_id = ?), "
                + "(SELECT string_agg(concat_ws(',', l.id, l.title, l.position, l.publication_status), ';' ORDER BY l.id) "
                + "FROM public.lessons l JOIN public.chapters ch ON ch.id = l.chapter_id WHERE ch.course_id = ?), "
                + "(SELECT string_agg(concat_ws(',', m.id, m.title, m.publication_status, m.text_content), ';' ORDER BY m.id) "
                + "FROM public.learning_materials m JOIN public.lessons l ON l.id = m.lesson_id "
                + "JOIN public.chapters ch ON ch.id = l.chapter_id WHERE ch.course_id = ?))",
                String.class, COURSE, COURSE, COURSE, COURSE);
    }

    // AD08 CT06.enablement (ADR005 §§3.3, 7, 13, 15, 16.1; B1-O04/O05/O08/O09/O10/O12/O13/O15/O17/O18b/O18c).

    @Test void ad08AdaptiveSettingsAdmitsOnlyOwningInstructorAndEnforces428PrecedenceAndSyntax() throws Exception {
        String getPath = "/api/courses/" + COURSE + "/adaptive-settings";
        String hiddenPath = "/api/courses/" + HIDDEN + "/adaptive-settings";
        String validBody = settingsBody(false, 1, 2, 3, 4, 2);

        // 401 and role 403 before MVC / ownership
        for (String path : List.of(getPath, hiddenPath)) {
            assertProblem(call(new Operation(HttpMethod.GET, path, null), null), 401, null);
            assertProblem(putSettings(path, null, validBody, "\"sha256-a\"", null), 401, null);
            for (UUID deniedRole : List.of(LEARNER, ADMIN)) {
                String token = bearer(deniedRole);
                assertProblem(call(new Operation(HttpMethod.GET, path, null), token), 403, null);
                assertProblem(putSettings(path, token, validBody, "\"sha256-a\"", null), 403, null);
            }
        }

        // Published non-owner -> 403; hidden non-owner / missing course -> 404 (including missing If-Match!)
        String other = bearer(OTHER);
        assertProblem(call(new Operation(HttpMethod.GET, getPath, null), other), 403, null);
        assertProblem(putSettings(getPath, other, validBody, null, null), 403, null);
        assertProblem(call(new Operation(HttpMethod.GET, hiddenPath, null), other), 404, null);
        assertProblem(putSettings(hiddenPath, other, validBody, null, null), 404, null);
        assertProblem(call(new Operation(HttpMethod.GET, "/api/courses/" + UUID.randomUUID() + "/adaptive-settings", null),
                bearer(OWNER)), 404, null);

        // Owning Instructor missing If-Match -> 428 with no-store
        String owner = bearer(OWNER);
        MvcResult missingIfMatch = putSettings(getPath, owner, validBody, null, null);
        assertProblem(missingIfMatch, 428, "Fetch the current settings and supply If-Match.");
        assertEquals("no-store", missingIfMatch.getResponse().getHeader(HttpHeaders.CACHE_CONTROL));

        // Malformed path/query, malformed headers, malformed closed bodies -> 400
        assertProblem(call(new Operation(HttpMethod.GET, "/api/courses/not-a-uuid/adaptive-settings", null), owner), 400, null);
        assertProblem(call(new Operation(HttpMethod.GET, getPath + "?extra=1", null), owner), 400, null);
        for (String badIfMatch : List.of("", "   ", ",", "*", "*, \"sha256-a\"", "sha256-unquoted", "w/\"a\"", "\"bad space\"")) {
            assertProblem(putSettings(getPath, owner, validBody, badIfMatch, null), 400, null);
        }
        for (String badIfNoneMatch : List.of("*, \"sha256-a\"", "*, ", "unquoted", "w/\"a\"", "\"a\" \"b\"")) {
            assertProblem(putSettings(getPath, owner, validBody, "\"sha256-a\"", badIfNoneMatch), 400, null);
        }
        for (String badBody : List.of(
                "{}",
                "{\"adaptiveEnabled\":true,\"policy\":null}",
                "{\"adaptiveEnabled\":\"true\",\"policy\":{\"weak\":{\"numerator\":1,\"denominator\":2},\"mastered\":{\"numerator\":3,\"denominator\":4},\"minimumQuestionsPerSkill\":2}}",
                "{\"adaptiveEnabled\":false,\"policy\":{\"weak\":{\"numerator\":1,\"denominator\":2},\"mastered\":{\"numerator\":3,\"denominator\":4},\"minimumQuestionsPerSkill\":2},\"extra\":1}",
                "{\"adaptiveEnabled\":false,\"adaptiveEnabled\":true,\"policy\":{\"weak\":{\"numerator\":1,\"denominator\":2},\"mastered\":{\"numerator\":3,\"denominator\":4},\"minimumQuestionsPerSkill\":2}}",
                "{\"adaptiveEnabled\":false,\"policy\":{\"weak\":{\"numerator\":1.0,\"denominator\":2},\"mastered\":{\"numerator\":3,\"denominator\":4},\"minimumQuestionsPerSkill\":2}}",
                "{\"adaptiveEnabled\":false,\"policy\":{\"weak\":{\"numerator\":\"1\",\"denominator\":2},\"mastered\":{\"numerator\":3,\"denominator\":4},\"minimumQuestionsPerSkill\":2}}",
                settingsBody(false, 0, 2, 3, 4, 2),
                settingsBody(false, 3, 2, 3, 4, 2),
                settingsBody(false, 1, 2, 1, 2, 2),
                settingsBody(false, 3, 4, 1, 2, 2),
                settingsBody(false, 1, 2, 3, 4, 0))) {
            assertProblem(putSettings(getPath, owner, badBody, "\"sha256-a\"", null), 400, null);
        }

        // Weak-only If-Match -> 412 with no-store and exact ADR005 §16.1 detail
        MvcResult weakOnly = putSettings(getPath, owner, validBody, "W/\"sha256-00\"", null);
        assertProblem(weakOnly, 412,
                "The request preconditions are not satisfied. Fetch the current settings and review the request conditions before resubmitting.");
        assertEquals("no-store", weakOnly.getResponse().getHeader(HttpHeaders.CACHE_CONTROL));
    }

    @Test void ad08MalformedBodyAndConditionalSyntaxKeepTheirActualAdmissionPrecedence() throws Exception {
        String published = "/api/courses/" + COURSE + "/adaptive-settings";
        String hidden = "/api/courses/" + HIDDEN + "/adaptive-settings";
        String owner = bearer(OWNER), other = bearer(OTHER);
        // Security authenticates/role-checks before MVC; ordinary JSON decoding precedes the controller.
        for (String bad : List.of("{", "{}", settingsBody(false,1,2,3,4,1) + " {}")) {
            assertProblem(putSettings(published, null, bad, null, "unquoted"), 401, null);
            assertProblem(putSettings(published, bearer(LEARNER), bad, null, "unquoted"), 403, null);
            assertProblem(putSettings(published, other, bad, null, "unquoted"), 400, null);
            assertProblem(putSettings(hidden, other, bad, null, "unquoted"), 400, null);
            assertProblem(putSettings(published, owner, bad, null, "unquoted"), 400, null);
        }
        // With a decoded request, ownership/concealment still precedes conditional syntax and semantic policy.
        String invalidPolicy = settingsBody(false, 3, 4, 1, 2, 1);
        assertProblem(putSettings(published, other, invalidPolicy, null, "unquoted"), 403, null);
        assertProblem(putSettings(hidden, other, invalidPolicy, null, "unquoted"), 404, null);
        assertProblem(putSettings(published, owner, invalidPolicy, null, "unquoted"), 400, null);
    }

    @Test void ad08CanonicalizesPutOmitsPutValidatorsAndPairsFollowUpGetEtag() throws Exception {
        String path = "/api/courses/" + COURSE + "/adaptive-settings";
        String owner = bearer(OWNER);

        // N1-03 / F1: legacy disabled GET emits canonical null policy + exact SHA-256 ETag + no-store
        MvcResult initialGet = call(new Operation(HttpMethod.GET, path, null), owner);
        JsonNode initialJson = json(initialGet, 200);
        assertEquals("no-store", initialGet.getResponse().getHeader(HttpHeaders.CACHE_CONTROL));
        String etag1 = initialGet.getResponse().getHeader(HttpHeaders.ETAG);
        assertNotNull(etag1);
        assertEquals(sha256Etag(initialGet.getResponse().getContentAsByteArray()), etag1);
        assertFalse(initialJson.get("adaptiveEnabled").asBoolean());
        assertTrue(initialJson.get("policy").isNull());

        // N1-01: unreduced fractions 2/4 and 6/8 normalize to 1/2 and 3/4; PUT omits ETag/Last-Modified
        MvcResult put1 = putSettings(path, owner, settingsBody(false, 2, 4, 6, 8, 2), etag1, null);
        JsonNode put1Json = json(put1, 200);
        assertEquals("no-store", put1.getResponse().getHeader(HttpHeaders.CACHE_CONTROL));
        assertNull(put1.getResponse().getHeader(HttpHeaders.ETAG), "N1: successful PUT must not emit ETag");
        assertNull(put1.getResponse().getHeader(HttpHeaders.LAST_MODIFIED), "N1: successful PUT must not emit Last-Modified");
        assertEquals(1, put1Json.get("policy").get("weak").get("numerator").asInt());
        assertEquals(2, put1Json.get("policy").get("weak").get("denominator").asInt());
        assertEquals(3, put1Json.get("policy").get("mastered").get("numerator").asInt());
        assertEquals(4, put1Json.get("policy").get("mastered").get("denominator").asInt());

        // N1-04: stale etag1 fails 412 without changing state or leaking new ETag/settings
        MvcResult stale = putSettings(path, owner, settingsBody(false, 1, 3, 2, 3, 2), etag1, null);
        assertProblem(stale, 412,
                "The request preconditions are not satisfied. Fetch the current settings and review the request conditions before resubmitting.");
        assertEquals("no-store", stale.getResponse().getHeader(HttpHeaders.CACHE_CONTROL));
        assertNull(stale.getResponse().getHeader(HttpHeaders.ETAG));
        assertFalse(stale.getResponse().getContentAsString().contains("\"numerator\""));

        // N1-02 / N1-03: follow-up GET provides next paired ETag; already-reduced no-op PUT also omits validators
        MvcResult get2 = call(new Operation(HttpMethod.GET, path, null), owner);
        assertEquals(200, get2.getResponse().getStatus());
        String etag2 = get2.getResponse().getHeader(HttpHeaders.ETAG);
        assertEquals(sha256Etag(get2.getResponse().getContentAsByteArray()), etag2);
        assertNotEquals(etag1, etag2);

        MvcResult putNoop = putSettings(path, owner, settingsBody(false, 1, 2, 3, 4, 2), etag2, null);
        assertEquals(200, putNoop.getResponse().getStatus());
        assertNull(putNoop.getResponse().getHeader(HttpHeaders.ETAG));
        assertNull(putNoop.getResponse().getHeader(HttpHeaders.LAST_MODIFIED));
    }

    @Test void ad08CombinedIfMatchAndIfNoneMatchEvaluatedAtomicallyAndIgnoreDateAndRangeHeaders() throws Exception {
        String path = "/api/courses/" + COURSE + "/adaptive-settings";
        String owner = bearer(OWNER);

        String etagA = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        // Writer transitions A -> B
        assertEquals(200, putSettings(path, owner, settingsBody(false, 1, 2, 3, 4, 2), etagA, null).getResponse().getStatus());
        String etagB = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);

        // B1-O18b: If-Match {A, B} passes against B, but If-None-Match B (or weak W/B, or *) rejects 412
        for (String exclusion : List.of(etagB, "W/" + etagB, "*")) {
            MvcResult blocked = putSettings(path, owner, settingsBody(false, 1, 3, 4, 5, 2),
                    etagA + ", " + etagB, exclusion);
            assertProblem(blocked, 412,
                    "The request preconditions are not satisfied. Fetch the current settings and review the request conditions before resubmitting.");
        }
        assertEquals(1, as(OWNER, Role.INSTRUCTOR, () -> adaptiveSettings.read(COURSE).policy().weak().numerator()));

        // B1-O18b/c: reverse exclusion to A + ignored date/range headers -> 200 (never 304/400), N1 preserved
        MockHttpServletRequestBuilder req = request(HttpMethod.PUT, java.net.URI.create(path))
                .header(HttpHeaders.AUTHORIZATION, owner)
                .header(HttpHeaders.IF_MATCH, etagA + ", " + etagB)
                .header(HttpHeaders.IF_NONE_MATCH, etagA)
                .header(HttpHeaders.IF_UNMODIFIED_SINCE, "not-a-valid-http-date")
                .header(HttpHeaders.IF_MODIFIED_SINCE, "Wed, 21 Oct 2015 07:28:00 GMT")
                .header(HttpHeaders.RANGE, "bytes=0-1")
                .header(HttpHeaders.IF_RANGE, "\"stale\"")
                .contentType(MediaType.APPLICATION_JSON)
                .content(settingsBody(false, 1, 3, 4, 5, 2));
        MvcResult allowed = mvc.perform(req).andReturn();
        JsonNode updated = json(allowed, 200);
        assertNull(allowed.getResponse().getHeader(HttpHeaders.ETAG));
        assertNull(allowed.getResponse().getHeader(HttpHeaders.LAST_MODIFIED));
        assertEquals(3, updated.get("policy").get("weak").get("denominator").asInt());
    }

    @Test void ad08EnablementValidatesMappingsQuestionReuseAndRollsBackOnWriteFault() throws Exception {
        String path = "/api/courses/" + COURSE + "/adaptive-settings";
        String owner = bearer(OWNER);
        String bodyEnableMin2 = settingsBody(true, 1, 2, 3, 4, 2);

        // Empty Course -> 409
        String etag = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        assertProblem(putSettings(path, owner, bodyEnableMin2, etag, null), 409, null);

        // Add published lesson + hidden unmapped lesson + skill, but published lesson unmapped -> 409
        UUID chap = chapter(COURSE, 1);
        UUID pubLesson = lesson(chap, 1);
        hiddenLesson(chap, 2);
        UUID skill = skillRow(COURSE, "Loops");
        assertProblem(putSettings(path, owner, bodyEnableMin2, etag, null), 409, null);

        // Map published lesson, add 1 question reused in 2 quizzes -> counts once (< 2) -> still 409
        as(OWNER, Role.INSTRUCTOR, () -> {
            graph.mapLesson(COURSE, pubLesson, skill);
            return null;
        });
        UUID q1 = questionRow(skill);
        UUID quiz1 = quizRow(COURSE);
        UUID quiz2 = quizRow(COURSE);
        memberRow(quiz1, q1, 1);
        memberRow(quiz2, q1, 1);
        assertProblem(putSettings(path, owner, bodyEnableMin2, etag, null), 409, null);

        // Add 2nd distinct question -> readiness met -> 200 enabled (hidden unmapped lesson ignored)
        questionRow(skill);
        MvcResult enabled = putSettings(path, owner, bodyEnableMin2, etag, null);
        assertTrue(json(enabled, 200).get("adaptiveEnabled").asBoolean());

        // B1-O04: fault inside Course write rolls back completely with 500 and no committed change
        String etagAfterEnable = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        jdbc.execute("CREATE FUNCTION public.ad08_injected_fault() RETURNS trigger LANGUAGE plpgsql AS "
                + "$$ BEGIN RAISE EXCEPTION 'ad08 injected fault'; END $$");
        try {
            jdbc.execute("CREATE TRIGGER ad08_injected_fault BEFORE UPDATE ON public.courses FOR EACH ROW "
                    + "WHEN (OLD.id = '" + COURSE + "'::uuid) EXECUTE FUNCTION public.ad08_injected_fault()");
            MvcResult faulted = putSettings(path, owner, settingsBody(false, 1, 2, 3, 4, 2), etagAfterEnable, null);
            assertProblem(faulted, 500, "An unexpected error occurred.");
            assertEquals("no-store", faulted.getResponse().getHeader(HttpHeaders.CACHE_CONTROL));
            assertFalse(faulted.getResponse().getContentAsString().contains("injected"));
        } finally {
            jdbc.execute("DROP TRIGGER IF EXISTS ad08_injected_fault ON public.courses");
            jdbc.execute("DROP FUNCTION IF EXISTS public.ad08_injected_fault()");
        }
        assertTrue(as(OWNER, Role.INSTRUCTOR, () -> adaptiveSettings.read(COURSE).adaptiveEnabled()));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void ad08ThresholdHistoryBarrierNowaitContentionAndCorsHeaders() throws Exception {
        String path = "/api/courses/" + COURSE + "/adaptive-settings";
        String secondPath = "/api/courses/" + SECOND + "/adaptive-settings";
        String owner = bearer(OWNER);

        // Course 1: submitted attempt freezes thresholds (409), while toggle/n/GCD-equivalent pass
        String etag = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        assertEquals(200, putSettings(path, owner, settingsBody(false, 1, 2, 3, 4, 2), etag, null).getResponse().getStatus());
        UUID quiz = quizRow(COURSE);
        jdbc.update("INSERT INTO public.attempts (id,user_id,quiz_id,attempt_number,started_at,submitted_at,expires_at,score_percentage) "
                + "VALUES (?,?,?,1,now(),now(),now() + interval '5 minutes',100.00)", UUID.randomUUID(), LEARNER, quiz);

        etag = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        assertProblem(putSettings(path, owner, settingsBody(false, 1, 3, 4, 5, 2), etag, null), 409, null);
        // Same GCD threshold + changed n -> 200
        JsonNode changedN = json(putSettings(path, owner, settingsBody(false, 2, 4, 6, 8, 5), etag, null), 200);
        assertEquals(5, changedN.get("policy").get("minimumQuestionsPerSkill").asInt());

        // Course 2: zero attempts, one stored mastery row (even unknown) also freezes thresholds (409)
        String etagSecond = call(new Operation(HttpMethod.GET, secondPath, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        assertEquals(200, putSettings(secondPath, owner, settingsBody(false, 1, 2, 3, 4, 2), etagSecond, null).getResponse().getStatus());
        UUID skillSecond = skillRow(SECOND, "S2");
        jdbc.update("INSERT INTO public.learner_skill_masteries (id,user_id,skill_id,state) VALUES (?,?,?,'unknown')",
                UUID.randomUUID(), LEARNER, skillSecond);
        etagSecond = call(new Operation(HttpMethod.GET, secondPath, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        assertProblem(putSettings(secondPath, owner, settingsBody(false, 1, 3, 4, 5, 2), etagSecond, null), 409, null);

        // B1-O15: NOWAIT returns 409 ConfigurationBusy when Course root is held elsewhere
        holdRootElsewhere(SECOND);
        MvcResult busy = putSettings(secondPath, owner, settingsBody(false, 1, 2, 3, 4, 3), etagSecond, null);
        assertProblem(busy, 409, "Course configuration is busy. Reload settings before trying again.");
        assertEquals("no-store", busy.getResponse().getHeader(HttpHeaders.CACHE_CONTROL));

        // CORS preflight & ETag exposure (ADR005 §§13.5, 16.1)
        String origin = corsSettings.allowedOrigins().getFirst();
        MvcResult preflight = mvc.perform(options(path)
                        .header(HttpHeaders.ORIGIN, origin)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "PUT")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "Authorization,Content-Type,If-Match,If-None-Match"))
                .andReturn();
        assertEquals(200, preflight.getResponse().getStatus());
        String allowedHeaders = preflight.getResponse().getHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS);
        assertNotNull(allowedHeaders);
        String lowerAllowed = allowedHeaders.toLowerCase(java.util.Locale.ROOT);
        assertTrue(lowerAllowed.contains("if-match") && lowerAllowed.contains("if-none-match"), allowedHeaders);

        MvcResult corsGet = mvc.perform(request(HttpMethod.GET, java.net.URI.create(path))
                        .header(HttpHeaders.ORIGIN, origin)
                        .header(HttpHeaders.AUTHORIZATION, owner))
                .andReturn();
        assertEquals(200, corsGet.getResponse().getStatus());
        String exposedHeaders = corsGet.getResponse().getHeader(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS);
        assertNotNull(exposedHeaders);
        assertTrue(exposedHeaders.toLowerCase(java.util.Locale.ROOT).contains("etag"), exposedHeaders);
    }

    @Test void ad08RejectsRepeatedWildcardsAndPreservesOwnershipBeforeConditionalSyntax() throws Exception {
        String path = "/api/courses/" + COURSE + "/adaptive-settings";
        String body = settingsBody(false, 1, 2, 3, 4, 1);
        String owner = bearer(OWNER);
        String tag = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        for (String[] values : List.of(new String[]{"*", "*"}, new String[]{"*,*"}, new String[]{"*", ","})) {
            MvcResult result = mvc.perform(request(HttpMethod.PUT, java.net.URI.create(path))
                    .header(HttpHeaders.AUTHORIZATION, owner).header(HttpHeaders.IF_MATCH, tag)
                    .header(HttpHeaders.IF_NONE_MATCH, (Object[]) values)
                    .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
            assertProblem(result, 400, null);
        }
        assertProblem(putSettings(path, bearer(OTHER), body, "bad", "bad"), 403, null);
        assertProblem(putSettings("/api/courses/" + HIDDEN + "/adaptive-settings", bearer(OTHER), body, "bad", "bad"), 404, null);
        // Missing If-Match does not need a readable valid policy or any provider query.
        jdbc.update("UPDATE public.courses SET adaptive_settings='{}'::jsonb WHERE id=?", COURSE);
        assertProblem(putSettings(path, owner, body, null, null), 428, "Fetch the current settings and supply If-Match.");
        assertProblem(call(new Operation(HttpMethod.GET, path, null), owner), 500, "An unexpected error occurred.");
    }

    @Test void ad08ParsesMultipleLinesEmptyElementsQuotedCommasAndRetainsAbaSemantics() throws Exception {
        String path = "/api/courses/" + COURSE + "/adaptive-settings";
        String owner = bearer(OWNER);
        String a = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        String bodyA = settingsBody(false, 1, 2, 3, 4, 1), bodyB = settingsBody(false, 1, 3, 4, 5, 2);
        json(putSettings(path, owner, bodyA, a, null), 200);
        a = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        json(putSettings(path, owner, bodyB, a, null), 200);
        String b = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        json(putSettings(path, owner, bodyA, b, null), 200);
        assertEquals(a, call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG));
        MvcResult result = mvc.perform(request(HttpMethod.PUT, java.net.URI.create(path))
                .header(HttpHeaders.AUTHORIZATION, owner)
                .header(HttpHeaders.IF_MATCH, ", W/\"weak\", \"opaque,comma\",", a)
                .header(HttpHeaders.IF_NONE_MATCH, ",", "W/\"opaque,comma\",,")
                .contentType(MediaType.APPLICATION_JSON).content(bodyB)).andReturn();
        json(result, 200);
        assertNull(result.getResponse().getHeader(HttpHeaders.ETAG));
    }

    private AdaptiveSettingsService.Configuration configureAd08(int weakDenominator) {
        return as(OWNER, Role.INSTRUCTOR, () -> adaptiveSettings.update(COURSE,
                new AdaptiveSettingsService.WritePreconditions(Set.of(adaptiveSettings.read(COURSE).etag()), Optional.empty()),
                false, new AdaptiveSettingsService.Policy(
                        new com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold(1, weakDenominator),
                        new com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold(4, 5), 1)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"submission", "mastery"})
    void ad08FirstHistoryCommitsBeforeThresholdEditAndSettingsFailsFastWhileHeld(String producer) throws Exception {
        configureAd08(2);
        UUID skill = skillRow(COURSE, "History");
        Supplier<?> production = ad08HistoryProducer(producer, skill);
        CountDownLatch produced = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<?> history = workers.submit(() -> as(LEARNER, Role.LEARNER,
                () -> service.withLearnerAssessmentWrite(COURSE, () -> {
                    production.get(); produced.countDown(); await(release); return null;
                })));
        try {
            await(produced);
            assertThrows(ConfigurationBusy.class, () -> configureAd08(3));
        } finally { release.countDown(); }
        history.get(WAIT_SECONDS, TimeUnit.SECONDS);
        BusinessRuleException frozen = assertThrows(BusinessRuleException.class, () -> configureAd08(3));
        assertEquals(org.springframework.http.HttpStatus.CONFLICT, frozen.getStatus());
        assertEquals(2, as(OWNER, Role.INSTRUCTOR, () -> adaptiveSettings.read(COURSE).policy().weak().denominator()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"submission", "mastery"})
    void ad08ThresholdEditCommitsBeforeFirstHistoryAndProducerReadsNewPolicy(String producer) throws Exception {
        configureAd08(2);
        UUID skill = skillRow(COURSE, "History");
        Supplier<?> production = ad08HistoryProducer(producer, skill);
        CountDownLatch edited = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<?> settings = workers.submit(() -> as(OWNER, Role.INSTRUCTOR,
                () -> service.tryWithCourseConfigurationWrite(COURSE, () -> {
                    configureAd08(3); edited.countDown(); await(release); return null;
                })));
        await(edited);
        Future<?> history = workers.submit(() -> as(LEARNER, Role.LEARNER,
                () -> service.withLearnerAssessmentWrite(COURSE, () -> {
                    assertTrue(jdbc.queryForObject("SELECT adaptive_settings->'weak'->>'denominator'='3' FROM public.courses WHERE id=?",
                            Boolean.class, COURSE));
                    return production.get();
                })));
        try { awaitLockWaiters(1); assertFalse(history.isDone()); }
        finally { release.countDown(); }
        settings.get(WAIT_SECONDS, TimeUnit.SECONDS); history.get(WAIT_SECONDS, TimeUnit.SECONDS);
        assertThrows(BusinessRuleException.class, () -> configureAd08(2));
    }

    /** Actual AS08 submit, or AD06's available producer boundary under the approved Course mutex. */
    private Supplier<?> ad08HistoryProducer(String producer, UUID skill) {
        as(LEARNER, Role.LEARNER, () -> enrollment.enroll(COURSE));
        if (producer.equals("mastery")) return () -> {
            masteryWrites.storeState(LEARNER, skill, MasteryState.UNKNOWN); return null;
        };
        UUID question = questionRow(skill), quiz = quizRow(COURSE);
        memberRow(quiz, question, 1);
        jdbc.update("UPDATE public.quizzes SET publication_status='published' WHERE id=?", quiz);
        UUID attempt = as(LEARNER, Role.LEARNER, () -> attemptService.start(COURSE, quiz).attempt().attemptId());
        return () -> attemptService.submit(COURSE, quiz, attempt,
                new com.codemastery.modules.assessment.application.service.AttemptService.AnswersInput(List.of(
                        new com.codemastery.modules.assessment.application.service.AttemptService.AnswerInput(question, List.of(true, false)))));
    }

    @Test void ad08PostgresSavepointRollbackDisablesTheNativeTransactionTimer() {
        // Mechanism probe only: Spring's settings synchronization is exercised separately below.
        outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).executeWithoutResult(status -> {
            int pid = jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
            jdbc.execute("SAVEPOINT before_native_timer");
            jdbc.execute("SET LOCAL transaction_timeout='250ms'");
            assertEquals("250ms", jdbc.queryForObject("SELECT current_setting('transaction_timeout')", String.class));
            jdbc.execute("ROLLBACK TO SAVEPOINT before_native_timer");
            assertEquals("0/0", settingsTimeouts());
            // A SQL wait longer than the former timer proves it was disabled, rather than merely hidden by SHOW.
            jdbc.execute("SELECT pg_sleep(0.5)");
            assertEquals(pid, jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
            status.setRollbackOnly();
        });
        assertEquals("0/0", settingsTimeouts());
    }

    @ParameterizedTest
    @CsvSource({"true,true", "true,false", "false,true", "false,false"})
    void ad08SavepointBeforeBudgetCannotReuseOrCommitAnUnboundedSettingsUnit(
            boolean rootBeforeSavepoint, boolean reenter) {
        AtomicInteger calls = new AtomicInteger();
        assertCommitRefused(() -> as(OWNER, Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    if (rootBeforeSavepoint) service.withCourseConfigurationWrite(COURSE, () -> null);
                    jdbc.execute("SAVEPOINT before_settings_budget");
                    service.tryWithCourseConfigurationWrite(COURSE, () -> null);
                    assertEquals("2s/10s", settingsTimeouts());
                    jdbc.execute("ROLLBACK TO SAVEPOINT before_settings_budget");
                    assertEquals("0/0", settingsTimeouts());
                    assertEquals(rootBeforeSavepoint, rootLockedElsewhere(COURSE));
                    if (reenter) assertThrows(IllegalStateException.class,
                            () -> service.tryWithCourseConfigurationWrite(COURSE, calls::incrementAndGet));
                    jdbc.update("UPDATE public.courses SET title='Must roll back' WHERE id=?", SECOND);
                    return null;
                })));
        assertEquals(0, calls.get());
        assertEquals("Beta", titleElsewhere(SECOND));
        assertFalse(rootLockedElsewhere(COURSE));
    }

    @Test void ad08SavepointAfterBudgetPreservesLimitsAndNestedEntry() {
        as(OWNER, Role.INSTRUCTOR, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
            service.tryWithCourseConfigurationWrite(COURSE, () -> null);
            jdbc.execute("SAVEPOINT after_settings_budget");
            jdbc.update("UPDATE public.courses SET title='Savepoint only' WHERE id=?", COURSE);
            jdbc.execute("ROLLBACK TO SAVEPOINT after_settings_budget");
            assertEquals("2s/10s", settingsTimeouts());
            service.tryWithCourseConfigurationWrite(COURSE, () -> {
                assertEquals("2s/10s", settingsTimeouts());
                jdbc.update("UPDATE public.courses SET title='Budget retained' WHERE id=?", COURSE);
                return null;
            });
            return null;
        }));
        assertEquals("Budget retained", titleElsewhere(COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
        assertEquals("0/0", settingsTimeouts());
    }

    private String settingsTimeouts() {
        return jdbc.queryForObject("SELECT current_setting('statement_timeout') || '/' || current_setting('transaction_timeout')", String.class);
    }

    @Test void ad08StatementDeadlineCancelsRollsBackReleasesRootAndRestoresConnectionSettings() {
        AtomicReference<Integer> pid = new AtomicReference<>();
        Object oldStatement = org.springframework.test.util.ReflectionTestUtils.getField(service, "settingsStatementMillis");
        Object oldTransaction = org.springframework.test.util.ReflectionTestUtils.getField(service, "settingsTransactionMillis");
        org.springframework.test.util.ReflectionTestUtils.setField(service, "settingsStatementMillis", 150);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "settingsTransactionMillis", 3000);
        try {
            RuntimeException failure = assertThrows(RuntimeException.class, () -> as(OWNER, Role.INSTRUCTOR,
                    () -> service.tryWithCourseConfigurationWrite(COURSE, () -> {
                        pid.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                        assertEquals("150ms/3s", settingsTimeouts());
                        jdbc.update("UPDATE public.courses SET title='Must roll back' WHERE id=?", COURSE);
                        jdbc.execute("SELECT pg_sleep(10)"); return null;
                    })));
            assertEquals("57014", sqlState(failure));
            assertEquals("Alpha", titleElsewhere(COURSE));
            assertFalse(rootLockedElsewhere(COURSE));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE pid=?", Integer.class, pid.get()));
            assertEquals("0/0", settingsTimeouts());
            assertEquals(1, jdbc.queryForObject("SELECT 1", Integer.class));
        } finally {
            org.springframework.test.util.ReflectionTestUtils.setField(service, "settingsStatementMillis", oldStatement);
            org.springframework.test.util.ReflectionTestUtils.setField(service, "settingsTransactionMillis", oldTransaction);
        }
    }

    @Test void ad08HardTransactionDeadlineReleasesRootWhileCallbackIsBetweenStatements() throws Exception {
        Object oldStatement = org.springframework.test.util.ReflectionTestUtils.getField(service, "settingsStatementMillis");
        Object oldTransaction = org.springframework.test.util.ReflectionTestUtils.getField(service, "settingsTransactionMillis");
        org.springframework.test.util.ReflectionTestUtils.setField(service, "settingsStatementMillis", 100);
        org.springframework.test.util.ReflectionTestUtils.setField(service, "settingsTransactionMillis", 500);
        CountDownLatch entered = new CountDownLatch(1), finish = new CountDownLatch(1);
        AtomicReference<Integer> pid = new AtomicReference<>();
        Future<?> request = workers.submit(() -> as(OWNER, Role.INSTRUCTOR,
                () -> service.tryWithCourseConfigurationWrite(COURSE, () -> {
                    pid.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                    String installation = jdbc.queryForObject("SELECT current_setting('codemastery.settings_budget')", String.class);
                    jdbc.execute("SAVEPOINT after_budget");
                    jdbc.update("UPDATE public.courses SET title='Savepoint only' WHERE id=?", COURSE);
                    jdbc.execute("ROLLBACK TO SAVEPOINT after_budget");
                    service.tryWithCourseConfigurationWrite(COURSE, () -> {
                        assertEquals(installation, jdbc.queryForObject("SELECT current_setting('codemastery.settings_budget')", String.class));
                        assertEquals("100ms/500ms", settingsTimeouts());
                        return null;
                    });
                    jdbc.update("UPDATE public.courses SET title='Must roll back' WHERE id=?", COURSE);
                    entered.countDown(); await(finish); return null;
                })));
        try {
            await(entered);
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
            while (jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE pid=?", Integer.class, pid.get()) != 0) {
                if (System.nanoTime() > deadline) fail("PostgreSQL transaction deadline did not terminate its backend");
                LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(5));
            }
            assertEquals("Alpha", titleElsewhere(COURSE));
            assertFalse(rootLockedElsewhere(COURSE));
        } finally {
            finish.countDown();
            try { assertNotNull(failureOf(request)); }
            finally {
                org.springframework.test.util.ReflectionTestUtils.setField(service, "settingsStatementMillis", oldStatement);
                org.springframework.test.util.ReflectionTestUtils.setField(service, "settingsTransactionMillis", oldTransaction);
            }
        }
        assertEquals(1, jdbc.queryForObject("SELECT 1", Integer.class));
        // Fresh pool resource remains usable, without an implicit retry of the failed write.
        configureAd08(2);
    }

    @Test void ad08ObservedCancellationBeforeOuterCommitRollsBackButResponseLossAfterCommitDoesNot() {
        try {
            assertThrows(RuntimeException.class, () -> as(OWNER, Role.INSTRUCTOR,
                    () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                        configureAd08(2);
                        Thread.currentThread().interrupt(); return null;
                    })));
        } finally { Thread.interrupted(); }
        assertNull(jdbc.queryForObject("SELECT adaptive_settings::text FROM public.courses WHERE id=?", String.class, COURSE));
        assertFalse(rootLockedElsewhere(COURSE));
        // Simulated response loss after confirmed commit is categorically different from rollback.
        assertThrows(IllegalStateException.class, () -> { configureAd08(2); throw new IllegalStateException("response lost"); });
        assertNotNull(jdbc.queryForObject("SELECT adaptive_settings::text FROM public.courses WHERE id=?", String.class, COURSE));
        assertEquals("0/0", jdbc.queryForObject("SELECT current_setting('statement_timeout') || '/' || current_setting('transaction_timeout')", String.class));
    }

    @Test void ad08CompleteSettingsWriteRunsWithOnlyConsumerRuntimeGrants() {
        UUID chapter = chapter(COURSE, 1), lesson = lesson(chapter, 1), skill = skillRow(COURSE, "Ready");
        as(OWNER, Role.INSTRUCTOR, () -> { graph.mapLesson(COURSE, lesson, skill); return null; });
        questionRow(skill);
        String role = "ad08_runtime_" + UUID.randomUUID().toString().replace("-", "");
        jdbc.execute("CREATE ROLE " + role + " NOLOGIN");
        try {
            jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
            jdbc.execute("GRANT SELECT ON public.users,public.courses,public.chapters,public.lessons,public.enrollments,"
                    + "public.skills,public.skill_prerequisites,public.lesson_skills,public.quizzes,public.attempts,public.questions TO " + role);
            jdbc.execute("GRANT SELECT(user_id,skill_id,state) ON public.learner_skill_masteries TO " + role);
            jdbc.execute("GRANT SELECT(id,lesson_id,publication_status) ON public.learning_materials TO " + role);
            jdbc.execute("GRANT UPDATE(id,adaptive_enabled,adaptive_settings) ON public.courses TO " + role);
            as(OWNER, Role.INSTRUCTOR, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                jdbc.execute("SET LOCAL ROLE " + role);
                assertEquals(role, jdbc.queryForObject("SELECT current_user", String.class));
                AdaptiveSettingsService.Configuration current = adaptiveSettings.read(COURSE);
                return adaptiveSettings.update(COURSE, new AdaptiveSettingsService.WritePreconditions(Set.of(current.etag()), Optional.empty()),
                        true, new AdaptiveSettingsService.Policy(
                                new com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold(1,2),
                                new com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold(3,4), 1));
            }));
            assertTrue(as(OWNER, Role.INSTRUCTOR, () -> adaptiveSettings.read(COURSE).adaptiveEnabled()));
            assertThrows(DataAccessException.class, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                jdbc.execute("SET LOCAL ROLE " + role); jdbc.update("UPDATE public.courses SET instructor_id=instructor_id WHERE id=?", COURSE); return null;
            }));
        } finally { jdbc.execute("DROP OWNED BY " + role); jdbc.execute("DROP ROLE " + role); }
    }

    @ParameterizedTest
    @CsvSource({"graph,true", "question,true", "publication,true", "graph,false", "question,false", "publication,false"})
    void ad08EnablementAndReadinessWritersObserveOneGuardedOrdering(String kind, boolean authoringFirst) throws Exception {
        configureAd08(2);
        UUID chapter = chapter(COURSE, 1), lesson = lesson(chapter, 1), skill = skillRow(COURSE, "Ready");
        as(OWNER, Role.INSTRUCTOR, () -> { graph.mapLesson(COURSE, lesson, skill); return null; });
        UUID question = questionRow(skill);
        Supplier<?> change = switch (kind) {
            case "graph" -> () -> graph.createSkill(COURSE, "No questions", null);
            case "question" -> () -> questionBank.delete(COURSE, question);
            case "publication" -> () -> structure.setCourseLessonPublication(COURSE, lesson, PublishStatus.HIDDEN);
            default -> throw new AssertionError();
        };
        Supplier<?> enable = () -> {
            var current = adaptiveSettings.read(COURSE);
            return adaptiveSettings.update(COURSE,
                    new AdaptiveSettingsService.WritePreconditions(Set.of(current.etag()), Optional.empty()), true, current.policy());
        };
        CountDownLatch firstDone = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<?> first = workers.submit(() -> as(OWNER, Role.INSTRUCTOR,
                () -> service.withCourseConfigurationWrite(COURSE, () -> {
                    Object result = (authoringFirst ? change : enable).get();
                    firstDone.countDown(); await(release); return result;
                })));
        await(firstDone);
        if (authoringFirst) {
            try {
                assertThrows(ConfigurationBusy.class, () -> as(OWNER, Role.INSTRUCTOR, enable));
            } finally { release.countDown(); }
            first.get(WAIT_SECONDS, TimeUnit.SECONDS);
            assertThrows(BusinessRuleException.class, () -> as(OWNER, Role.INSTRUCTOR, enable));
            assertFalse(as(OWNER, Role.INSTRUCTOR, () -> adaptiveSettings.read(COURSE).adaptiveEnabled()));
        } else {
            Future<?> second = workers.submit(() -> as(OWNER, Role.INSTRUCTOR, change));
            try { awaitLockWaiters(1); assertFalse(second.isDone()); }
            finally { release.countDown(); }
            first.get(WAIT_SECONDS, TimeUnit.SECONDS); second.get(WAIT_SECONDS, TimeUnit.SECONDS);
            // Stored intent survives a later readiness loss; a fresh true request must refuse.
            assertTrue(as(OWNER, Role.INSTRUCTOR, () -> adaptiveSettings.read(COURSE).adaptiveEnabled()));
            assertThrows(BusinessRuleException.class, () -> as(OWNER, Role.INSTRUCTOR, enable));
        }
    }

    @Test void ad08CompetingWriterSeesFreshCombinedConditionsAfterInterveningCommit() throws Exception {
        var a = configureAd08(2);
        CountDownLatch changed = new CountDownLatch(1), release = new CountDownLatch(1);
        Future<?> first = workers.submit(() -> as(OWNER, Role.INSTRUCTOR,
                () -> service.tryWithCourseConfigurationWrite(COURSE, () -> {
                    var b = configureAd08(3); changed.countDown(); await(release); return b;
                })));
        try { await(changed); assertThrows(ConfigurationBusy.class, () -> configureAd08(4)); }
        finally { release.countDown(); }
        var b = (AdaptiveSettingsService.Configuration) first.get(WAIT_SECONDS, TimeUnit.SECONDS);
        as(OWNER, Role.INSTRUCTOR, () -> {
            assertThrows(AdaptiveSettingsService.ConfigurationPreconditionFailed.class, () -> adaptiveSettings.update(COURSE,
                    new AdaptiveSettingsService.WritePreconditions(Set.of(a.etag(), b.etag()), Optional.of(
                            new AdaptiveSettingsService.IfNoneMatch(false, Set.of(b.etag())))), false, a.policy()));
            assertEquals(b.etag(), adaptiveSettings.read(COURSE).etag());
            return null;
        });
    }

    @Test void ad08ExplainableReadinessCorruptGraphAndClosedNumericPolicyReachHttp() throws Exception {
        String path = "/api/courses/" + COURSE + "/adaptive-settings", owner = bearer(OWNER);
        String tag = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        MvcResult empty = putSettings(path, owner, settingsBody(true,1,2,3,4,1), tag, null);
        assertProblem(empty, 409, "Adaptive mode cannot be enabled: Course has no skills; Course has no published lessons.");
        String valid = settingsBody(false,1,2,3,4,1);
        for (String bad : List.of(
                valid.replace("\"numerator\":1", "\"numerator\":1,\"numerator\":1"),
                valid.replace("\"weak\":", "\"extra\":0,\"weak\":"),
                valid.replace("\"numerator\":1", "\"numerator\":true"),
                valid.replace("\"numerator\":1", "\"numerator\":1e0"),
                valid.replace("\"numerator\":1", "\"numerator\":2147483648"),
                valid.replace("\"numerator\":1", "\"numerator\":[]"))) {
            assertProblem(putSettings(path, owner, bad, tag, null),400,null);
        }
        UUID s1=skillRow(COURSE,"A"),s2=skillRow(COURSE,"B");
        jdbc.update("INSERT INTO public.skill_prerequisites(id,course_id,skill_id,prerequisite_skill_id) VALUES (?,?,?,?),(?,?,?,?)",
                UUID.randomUUID(),COURSE,s1,s2,UUID.randomUUID(),COURSE,s2,s1);
        assertProblem(putSettings(path,owner,settingsBody(true,1,2,3,4,1),tag,null),500,"An unexpected error occurred.");
    }

    @Test void fe18GraphPublicRefusalsRemainBoundedAndNeverChangeTheGraph() throws Exception {
        String owner = bearer(OWNER), base = "/api/courses/" + COURSE;
        UUID a = skillRow(COURSE, "Private A"), b = skillRow(COURSE, "Private B");
        edgeRow(COURSE, a, b);
        UUID questioned = skillRow(COURSE, "Private question skill"); questionRow(questioned);
        String before = graphState();
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/skills/" + b + "/prerequisites/" + a, null), owner),
                409, "This prerequisite would create a cycle.");
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/skills/" + a + "/prerequisites/" + a, null), owner),
                400, "A skill cannot be its own prerequisite.");
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/skills/" + a, null), owner),
                409, "A referenced skill cannot be deleted.");
        assertProblem(call(new Operation(HttpMethod.DELETE, base + "/skills/" + questioned, null), owner),
                409, "A referenced skill cannot be deleted.");
        assertEquals(before, graphState(),
                "Existing graph rows must be preserved");
    }

    @Test void ad08RefusesAnExistingLongerTransactionTimerAndPreservesAStricterOne() {
        assertThrows(RuntimeException.class, () -> as(OWNER,Role.INSTRUCTOR,
                () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED,false).execute(status -> {
                    jdbc.execute("SET LOCAL transaction_timeout='20s'");
                    return service.tryWithCourseConfigurationWrite(COURSE, () -> null);
                })));
        as(OWNER,Role.INSTRUCTOR, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED,false).execute(status -> {
            jdbc.execute("SET LOCAL statement_timeout='500ms'");
            jdbc.execute("SET LOCAL transaction_timeout='5s'");
            return service.tryWithCourseConfigurationWrite(COURSE, () -> {
                assertEquals("500ms/5s", jdbc.queryForObject("SELECT current_setting('statement_timeout') || '/' || current_setting('transaction_timeout')",String.class));
                return null;
            });
        }));
    }

    @ParameterizedTest
    @ValueSource(strings={"diagnostic","practice","test"})
    void ad08MalformedSubmittedHistoryInHiddenQuizFreezesEvenInitialPolicyAndDisable(String kind) throws Exception {
        UUID quiz=quizRow(COURSE);
        jdbc.update("UPDATE public.quizzes SET kind=? WHERE id=?",kind,quiz);
        // A submitted score with no captured answers/members is malformed evidence,
        // while still satisfying the schema's terminal-field pairing constraint.
        jdbc.update("INSERT INTO public.attempts(id,user_id,quiz_id,attempt_number,started_at,expires_at,submitted_at,score_percentage) "
                + "VALUES (?,?,?,1,now(),now()+interval '1 minute',now(),0)",UUID.randomUUID(),LEARNER,quiz);
        String path="/api/courses/"+COURSE+"/adaptive-settings",owner=bearer(OWNER);
        String tag=call(new Operation(HttpMethod.GET,path,null),owner).getResponse().getHeader(HttpHeaders.ETAG);
        assertProblem(putSettings(path,owner,settingsBody(false,1,2,3,4,1),tag,null),409,
                "Adaptive thresholds cannot be changed after attempts have been submitted.");
        assertNull(jdbc.queryForObject("SELECT adaptive_settings::text FROM public.courses WHERE id=?",String.class,COURSE));
    }

    // QA03 business flows over MockMvc, the production security/services and real PostgreSQL.
    // Exact local fixture policy: weak=1/2, mastered=3/4; these are not production defaults.
    @Test void qa03EndToEndGraphDiagnosticQuizMasteryAndTestOutFlow() throws Exception {
        Qa03Fixture f = qa03CourseFixture();
        String learner = bearer(LEARNER);
        String base = "/api/courses/" + f.course();

        // Enroll without mastery -> diagnostic offered & L2 carries unmastered prerequisite warning
        assertEquals(200, call(new Operation(HttpMethod.PUT, base + "/membership", null), learner).getResponse().getStatus());
        JsonNode initialGuidance = guidanceJson(f.course(), learner);
        assertTrue(initialGuidance.get("adaptiveEnabled").asBoolean());
        assertTrue(initialGuidance.get("placementOffered").asBoolean());
        assertEquals(f.diagnosticQuiz().toString(), initialGuidance.get("placementQuizId").asString());
        assertTrue(initialGuidance.get("currentRecommendation").isNull());
        assertEquals(List.of(f.loops().toString()), unmasteredPrereqsFor(initialGuidance, f.l2()));

        // US-06 no-hard-block: advanced lesson L2 remains accessible despite unmastered prerequisite Loops
        JsonNode l2Before = json(call(new Operation(HttpMethod.GET, base + "/lessons/" + f.l2(), null), learner), 200);
        assertEquals(f.l2().toString(), l2Before.get("id").asString());

        // US-03 / US-07: submit diagnostic with 2/2 correct on Loops -> Loops Mastered, L1 tested out (skip), next is L2 (continue)
        JsonNode diagnostic = submitQuizOverHttp(f.course(), f.diagnosticQuiz(), learner,
                Map.of(f.loopsQ1(), List.of(false, true), f.loopsQ2(), List.of(false, true)), 100);

        JsonNode mapAfterDiag = json(call(new Operation(HttpMethod.GET, base + "/mastery-map", null), learner), 200);
        JsonNode loopsNode = skillInMap(mapAfterDiag, f.loops());
        JsonNode arraysNode = skillInMap(mapAfterDiag, f.arrays());
        assertQa03Evidence(loopsNode, "mastered", 100, diagnostic);
        assertEquals(sortedText(f.loops(), f.arrays()), mapAfterDiag.get("skills").valueStream()
                .map(node -> node.get("id").asString()).toList());
        assertEquals(List.of(), stringList(loopsNode.get("prerequisiteSkillIds")));
        assertEquals(List.of(f.l1().toString()), stringList(loopsNode.get("relatedLessonIds")));
        assertEquals("unknown", arraysNode.get("state").asString());
        assertTrue(arraysNode.get("latestScore").isNull());
        assertTrue(arraysNode.get("latestAssessedAt").isNull());
        assertEquals(List.of(f.l2().toString()), stringList(arraysNode.get("relatedLessonIds")));
        assertEquals(List.of(f.loops().toString()), stringList(arraysNode.get("prerequisiteSkillIds")));

        JsonNode guidanceAfterDiag = guidanceJson(f.course(), learner);
        assertFalse(guidanceAfterDiag.get("placementOffered").asBoolean());
        assertTrue(guidanceAfterDiag.get("placementQuizId").isNull());
        assertEquals(List.of(), unmasteredPrereqsFor(guidanceAfterDiag, f.l2()));
        assertEquals("continue", guidanceAfterDiag.get("currentRecommendation").get("type").asString());
        assertEquals(f.l2().toString(), guidanceAfterDiag.get("currentRecommendation").get("targetLessonId").asString());

        // Verify test-out (skip) persisted in lesson_progress and path_recommendations
        UUID enrollmentId = jdbc.queryForObject(
                "SELECT id FROM public.enrollments WHERE course_id = ? AND user_id = ?", UUID.class, f.course(), LEARNER);
        assertEquals(Boolean.TRUE, jdbc.queryForObject(
                "SELECT mastery_skipped FROM public.lesson_progress WHERE enrollment_id = ? AND lesson_id = ?",
                Boolean.class, enrollmentId, f.l1()));
        List<PathRecommendation> diagnosticHistory = committedHistory(enrollmentId);
        assertEquals(2, diagnosticHistory.size());
        PathRecommendation skip = diagnosticHistory.stream()
                .filter(r -> r.recommendationType() == RecommendationType.SKIP).findFirst().orElseThrow();
        assertEquals(f.l1(), skip.lessonId());
        assertEquals("Tested out: you have mastered every skill in this lesson (\"Loops\").", skip.reason());
        JsonNode continuation = guidanceAfterDiag.get("currentRecommendation");
        assertEquals("Continue with the next lesson in the course order.", continuation.get("reason").asString());
        PathRecommendation continued = diagnosticHistory.stream()
                .filter(r -> r.recommendationType() == RecommendationType.CONTINUE).findFirst().orElseThrow();
        assertEquals(f.l2(), continued.lessonId());
        assertEquals(continued.reason(), continuation.get("reason").asString());
        assertEquals(continued.recommendedAt(), Instant.parse(continuation.get("recommendedAt").asString()));
        assertEquals(skip.recommendedAt(), continued.recommendedAt());
        assertQa03Progress(f, learner, 1, f.l2());

        // B8-P08: choose the recommended Quiz explicitly, then use the ordinary CT04 start and submission.
        String beforeSuggestion = mutableState();
        String originalMembers = membersElsewhere(f.arraysQuiz());
        var response = practiceJson(practice(f.course(), f.l2(), learner));
        assertEquals(beforeSuggestion, mutableState());
        assertEquals(originalMembers, membersElsewhere(f.arraysQuiz()));
        assertEquals(diagnosticHistory, committedHistory(enrollmentId));
        assertEquals(f.course().toString(), response.get("courseId").asString());
        assertEquals(f.l2().toString(), response.get("lessonId").asString());
        assertTrue(response.get("adaptiveEnabled").asBoolean());
        var suggestion = response.get("recommendation");
        assertRecommended(suggestion, f.arraysQuiz(), "Arrays Check", "easy", "easy", false, f.arrays(), "Arrays",
                "unknown", "Recommended practice: Easy, because your skill \"Arrays\" is not yet assessed.");
        UUID recommended = UUID.fromString(suggestion.get("quizId").asString());
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM attempts WHERE user_id=? AND quiz_id=?",
                Integer.class, LEARNER, recommended));
        // US-06: submit skill-tagged practice quiz on Arrays (2/2) -> Arrays Mastered & L2 tested out
        JsonNode practice = submitQuizOverHttp(f.course(), recommended, learner,
                Map.of(f.arraysQ1(), List.of(false, true), f.arraysQ2(), List.of(false, true)), 100);
        UUID practiceId = UUID.fromString(practice.get("attemptId").asString());
        assertEquals(List.of(f.arraysQ1().toString(), f.arraysQ2().toString()), queryElsewhere("""
                SELECT aa.question_id::text FROM attempt_answers aa
                JOIN attempts a ON a.id=aa.attempt_id JOIN questions q ON q.id=aa.question_id
                WHERE a.id=? AND a.user_id=? AND a.quiz_id=? AND q.skill_id=?
                    AND aa.selected_options=ARRAY[false,true] AND aa.is_correct
                ORDER BY aa.position
                """, practiceId, LEARNER, recommended, f.arrays()));
        assertEquals(List.of(LEARNER + ":mastered"), queryElsewhere(
                "SELECT user_id || ':' || state FROM public.learner_skill_masteries WHERE skill_id=?", f.arrays()));

        JsonNode mapAfterQuiz = json(call(new Operation(HttpMethod.GET, base + "/mastery-map", null), learner), 200);
        assertQa03Evidence(skillInMap(mapAfterQuiz, f.arrays()), "mastered", 100, practice);
        assertEquals(loopsNode, skillInMap(mapAfterQuiz, f.loops()), "another skill's newer quiz does not replace Loops evidence");
        assertQa03Progress(f, learner, 2, null);
        assertTrue(guidanceJson(f.course(), learner).get("currentRecommendation").isNull());
        List<PathRecommendation> completeHistory = committedHistory(enrollmentId);
        assertEquals(3, completeHistory.size());
        PathRecommendation arraysSkip = completeHistory.stream().filter(r -> r.lessonId().equals(f.l2())
                && r.recommendationType() == RecommendationType.SKIP).findFirst().orElseThrow();
        assertEquals("Tested out: you have mastered every skill in this lesson (\"Arrays\").", arraysSkip.reason());
        assertTrue(arraysSkip.recommendedAt().isAfter(skip.recommendedAt()));
        assertTrue(completeHistory.containsAll(diagnosticHistory), "earlier history remains immutable");
        assertEquals(Boolean.TRUE, jdbc.queryForObject(
                "SELECT mastery_skipped FROM public.lesson_progress WHERE enrollment_id = ? AND lesson_id = ?",
                Boolean.class, enrollmentId, f.l2()));
    }

    @Test void qa03WeakSkillWithUnmasteredPrerequisiteRecommendsRemedialAndNeverHardBlocks() throws Exception {
        Qa03Fixture f = qa03CourseFixture();
        String learner = bearer(LEARNER);
        String base = "/api/courses/" + f.course();

        assertEquals(200, call(new Operation(HttpMethod.PUT, base + "/membership", null), learner).getResponse().getStatus());

        // Skipping is navigation, with no server mutation; the offer remains on revisit.
        String beforeSkip = mutableState();
        assertQa03Progress(f, learner, 0, f.l1());
        json(call(new Operation(HttpMethod.GET, base + "/lessons/" + f.l1(), null), learner), 200);
        assertTrue(guidanceJson(f.course(), learner).get("placementOffered").asBoolean());
        assertEquals(beforeSkip, mutableState());
        JsonNode failed = submitQuizOverHttp(f.course(), f.arraysQuiz(), learner,
                Map.of(f.arraysQ1(), List.of(true, false), f.arraysQ2(), List.of(true, false)), 0);

        JsonNode map = json(call(new Operation(HttpMethod.GET, base + "/mastery-map", null), learner), 200);
        assertQa03Evidence(skillInMap(map, f.arrays()), "weak", 0, failed);
        assertEquals("unknown", skillInMap(map, f.loops()).get("state").asString());

        JsonNode guidance = guidanceJson(f.course(), learner);
        JsonNode rec = guidance.get("currentRecommendation");
        assertEquals("remedial", rec.get("type").asString());
        assertEquals(f.l1().toString(), rec.get("targetLessonId").asString());
        String reason = "Review this lesson first: your skill \"Arrays\" is Weak and its prerequisite \"Loops\" is not yet Mastered.";
        assertEquals(reason, rec.get("reason").asString());
        UUID enrollmentId = jdbc.queryForObject("SELECT id FROM public.enrollments WHERE course_id=? AND user_id=?",
                UUID.class, f.course(), LEARNER);
        List<PathRecommendation> history = committedHistory(enrollmentId);
        assertEquals(1, history.size());
        assertEquals(RecommendationType.REMEDIAL, history.getFirst().recommendationType());
        assertEquals(f.l1(), history.getFirst().lessonId());
        assertEquals(reason, history.getFirst().reason());
        assertEquals(history.getFirst().recommendedAt(), Instant.parse(rec.get("recommendedAt").asString()));
        assertQa03Progress(f, learner, 0, f.l1());
        assertEquals(List.of(f.loops().toString()), unmasteredPrereqsFor(guidance, f.l2()));

        // No-hard-block: learner can still open advanced lesson L2 even with Weak skill and unmastered prerequisite
        JsonNode l2 = json(call(new Operation(HttpMethod.GET, base + "/lessons/" + f.l2(), null), learner), 200);
        assertEquals(f.l2().toString(), l2.get("id").asString());
    }

    @Test void qa03TwoLearnerProfilesOnSameCourseReceiveDifferentNextRecommendations() throws Exception {
        Qa03Fixture f = qa03CourseFixture();
        UUID gapLearner = UUID.randomUUID();
        jdbc.update("INSERT INTO public.users (id,email,password_hash,display_name,role,account_status) "
                + "VALUES (?,?,'not-a-login-fixture','QA03 Gap Learner','learner','active')",
                gapLearner, gapLearner + "@example.test");
        try {
            String base = "/api/courses/" + f.course();
            String strongToken = bearer(LEARNER);
            String gapToken = bearer(gapLearner);

            assertEquals(200, call(new Operation(HttpMethod.PUT, base + "/membership", null), strongToken).getResponse().getStatus());
            assertEquals(200, call(new Operation(HttpMethod.PUT, base + "/membership", null), gapToken).getResponse().getStatus());

            // Strong profile masters Loops via diagnostic -> L1 skipped, next recommendation is L2 (continue)
            submitQuizOverHttp(f.course(), f.diagnosticQuiz(), strongToken,
                    Map.of(f.loopsQ1(), List.of(false, true), f.loopsQ2(), List.of(false, true)), 100);
            JsonNode strongBeforeGap = qa03Map(f.course(), strongToken);
            // The same diagnostic establishes a real Loops gap, rather than absent evidence.
            JsonNode gapDiagnostic = submitQuizOverHttp(f.course(), f.diagnosticQuiz(), gapToken,
                    Map.of(f.loopsQ1(), List.of(true, false), f.loopsQ2(), List.of(true, false)), 0);
            // Gap profile scores 0/2 on Arrays while Loops is unmastered -> next recommendation is L1 (remedial)
            submitQuizOverHttp(f.course(), f.arraysQuiz(), gapToken,
                    Map.of(f.arraysQ1(), List.of(true, false), f.arraysQ2(), List.of(true, false)), 0);

            JsonNode strongMap = qa03Map(f.course(), strongToken);
            JsonNode gapMap = qa03Map(f.course(), gapToken);
            assertEquals("mastered", skillInMap(strongMap, f.loops()).get("state").asString());
            assertEquals("unknown", skillInMap(strongMap, f.arrays()).get("state").asString());
            assertQa03Evidence(skillInMap(gapMap, f.loops()), "weak", 0, gapDiagnostic);
            assertEquals("weak", skillInMap(gapMap, f.arrays()).get("state").asString());
            assertQa03Progress(f, strongToken, 1, f.l2());
            assertQa03Progress(f, gapToken, 0, f.l1());
            assertEquals(List.of(), unmasteredPrereqsFor(guidanceJson(f.course(), strongToken), f.l2()));
            assertEquals(List.of(f.loops().toString()), unmasteredPrereqsFor(guidanceJson(f.course(), gapToken), f.l2()));
            assertEquals(strongBeforeGap, strongMap, "the other learner's submissions do not change the strong profile");
            String readState = mutableState();
            assertEquals(gapMap, qa03Map(f.course(), gapToken));
            assertEquals(strongMap, qa03Map(f.course(), strongToken));
            assertEquals(readState, mutableState(), "profile reads write no learning rows");
            JsonNode strongRec = guidanceJson(f.course(), strongToken).get("currentRecommendation");
            JsonNode gapRec = guidanceJson(f.course(), gapToken).get("currentRecommendation");

            assertEquals("continue", strongRec.get("type").asString());
            assertEquals(f.l2().toString(), strongRec.get("targetLessonId").asString());
            assertEquals("remedial", gapRec.get("type").asString());
            assertEquals(f.l1().toString(), gapRec.get("targetLessonId").asString());
            assertNotEquals(strongRec.get("targetLessonId").asString(), gapRec.get("targetLessonId").asString());
        } finally {
            deleteExtraLearner(gapLearner);
        }
    }

    @Test void qa03LatestEvidenceChangesMasteryWithoutErasingOtherSkillsOrCourses() throws Exception {
        Qa03Fixture f = qa03CourseFixture();
        Qa03Fixture otherCourse = qa03CourseFixture();
        String learner = bearer(LEARNER);
        for (Qa03Fixture course : List.of(f, otherCourse)) {
            json(call(new Operation(HttpMethod.PUT, "/api/courses/" + course.course() + "/membership", null), learner), 200);
        }
        JsonNode otherMap = qa03Map(otherCourse.course(), learner);
        JsonNode otherGuidance = guidanceJson(otherCourse.course(), learner);
        assertTrue(otherGuidance.get("placementOffered").asBoolean());
        assertQa03Progress(otherCourse, learner, 0, otherCourse.l1());
        // Existing Arrays evidence is outside the diagnostic's captured Loops scope.
        JsonNode arraysResult = submitQuizOverHttp(f.course(), f.arraysQuiz(), learner,
                Map.of(f.arraysQ1(), List.of(false, true), f.arraysQ2(), List.of(true, false)), 50);
        JsonNode arraysBefore = skillInMap(qa03Map(f.course(), learner), f.arrays());
        assertQa03Evidence(arraysBefore, "learning", 50, arraysResult);
        JsonNode diagnostic = submitQuizOverHttp(f.course(), f.diagnosticQuiz(), learner,
                Map.of(f.loopsQ1(), List.of(false, true), f.loopsQ2(), List.of(false, true)), 100);
        assertEquals(arraysBefore, skillInMap(qa03Map(f.course(), learner), f.arrays()));
        assertQa03Evidence(skillInMap(qa03Map(f.course(), learner), f.loops()), "mastered", 100, diagnostic);

        // Four captured items distinguish exact weak equality (2/4) and mastered equality (3/4).
        String base = "/api/courses/" + f.course(), owner = bearer(OWNER);
        UUID q3 = createSingleChoiceQuestion(base, owner, f.arrays(), "Array Q3");
        UUID q4 = createSingleChoiceQuestion(base, owner, f.arrays(), "Array Q4");
        UUID quiz = idOf(json(call(new Operation(HttpMethod.POST, base + "/quizzes",
                "{\"title\":\"Arrays boundary check\",\"kind\":\"practice\",\"timeLimitSeconds\":300,"
                        + "\"questionIds\":[\"" + f.arraysQ1() + "\",\"" + f.arraysQ2() + "\",\"" + q3 + "\",\"" + q4 + "\"]}"), owner), 201));
        json(call(new Operation(HttpMethod.PUT, base + "/quizzes/" + quiz + "/publication",
                "{\"publicationStatus\":\"published\"}"), owner), 200);
        List<UUID> questions = List.of(f.arraysQ1(), f.arraysQ2(), q3, q4);
        List<Integer> correctCounts = List.of(4, 0, 2, 3);
        List<String> states = List.of("mastered", "weak", "learning", "mastered");
        for (int run = 0; run < correctCounts.size(); run++) {
            Map<UUID, List<Boolean>> masks = new LinkedHashMap<>();
            for (int i = 0; i < questions.size(); i++) masks.put(questions.get(i),
                    i < correctCounts.get(run) ? List.of(false, true) : List.of(true, false));
            int score = correctCounts.get(run) * 25;
            JsonNode result = submitQuizOverHttp(f.course(), quiz, learner, masks, score);
            JsonNode map = qa03Map(f.course(), learner);
            assertQa03Evidence(skillInMap(map, f.arrays()), states.get(run), score, result);
            assertQa03Evidence(skillInMap(map, f.loops()), "mastered", 100, diagnostic);
            assertEquals(otherMap, qa03Map(otherCourse.course(), learner), "same learner's other Course stays untouched");
            assertEquals(otherGuidance, guidanceJson(otherCourse.course(), learner));
            assertQa03Progress(otherCourse, learner, 0, otherCourse.l1());
            assertEquals(List.of(), queryElsewhere("SELECT p.id::text FROM public.path_recommendations p "
                    + "JOIN public.enrollments e ON e.id=p.enrollment_id WHERE e.course_id=?", otherCourse.course()));
            assertQa03Progress(f, learner, 2, null); // earned test-out is monotonic despite later weakness
        }
    }

    private JsonNode qa03Map(UUID course, String token) throws Exception {
        return json(call(new Operation(HttpMethod.GET, "/api/courses/" + course + "/mastery-map", null), token), 200);
    }

    private static void assertQa03Evidence(JsonNode skill, String state, int score, JsonNode result) {
        assertEquals(state, skill.get("state").asString());
        assertEquals(0, new BigDecimal(Integer.toString(score)).compareTo(new BigDecimal(skill.get("latestScore").asString())));
        assertEquals(Instant.parse(result.get("submittedAt").asString()), Instant.parse(skill.get("latestAssessedAt").asString()));
    }

    private void assertQa03Progress(Qa03Fixture f, String token, int completed, UUID next) throws Exception {
        JsonNode progress = json(call(new Operation(HttpMethod.GET, "/api/courses/" + f.course() + "/progress", null), token), 200);
        assertEquals(2, progress.get("totalLessons").asInt());
        assertEquals(completed, progress.get("completedLessons").asInt());
        assertEquals(completed * 50, progress.get("progressPercentage").asInt());
        assertEquals(completed == 2, progress.get("isComplete").asBoolean());
        assertEquals(completed == 2 ? "completed" : "active", progress.get("membershipStatus").asString());
        if (next == null) assertTrue(progress.get("nextLessonId").isNull());
        else assertEquals(next.toString(), progress.get("nextLessonId").asString());
        assertEquals(List.of(f.l1().toString(), f.l2().toString()), progress.get("lessons").valueStream()
                .map(row -> row.get("lessonId").asString()).toList());
        for (int i = 0; i < 2; i++) {
            assertEquals(i < completed, progress.get("lessons").get(i).get("completed").asBoolean());
            assertEquals(i < completed, progress.get("lessons").get(i).get("masterySkipped").asBoolean());
        }
    }

    private record Qa03Fixture(UUID course, UUID l1, UUID l2, UUID loops, UUID arrays,
                               UUID loopsQ1, UUID loopsQ2, UUID arraysQ1, UUID arraysQ2,
                               UUID diagnosticQuiz, UUID arraysQuiz) { }

    private Qa03Fixture qa03CourseFixture() throws Exception {
        String owner = bearer(OWNER), courses = "/api/instructor/courses";
        UUID course = idOf(json(call(new Operation(HttpMethod.POST, courses,
                "{\"title\":\"QA03 Adaptive Flow\",\"description\":\"Integrated flow\",\"prerequisiteDescription\":null}"), owner), 201));
        UUID ch = idOf(json(call(new Operation(HttpMethod.POST, courses + "/" + course + "/chapters",
                "{\"title\":\"Core\"}"), owner), 201));
        UUID l1 = idOf(json(call(new Operation(HttpMethod.POST, courses + "/" + course + "/chapters/" + ch + "/lessons",
                "{\"title\":\"Loops Basics\",\"contentMarkdown\":\"# Loops\"}"), owner), 201));
        UUID l2 = idOf(json(call(new Operation(HttpMethod.POST, courses + "/" + course + "/chapters/" + ch + "/lessons",
                "{\"title\":\"Arrays Practice\",\"contentMarkdown\":\"# Arrays\"}"), owner), 201));
        json(call(new Operation(HttpMethod.PUT, courses + "/" + course + "/lessons/" + l1 + "/publication",
                "{\"publicationStatus\":\"published\"}"), owner), 200);
        json(call(new Operation(HttpMethod.PUT, courses + "/" + course + "/lessons/" + l2 + "/publication",
                "{\"publicationStatus\":\"published\"}"), owner), 200);

        String base = "/api/courses/" + course;
        UUID loops = idOf(json(call(new Operation(HttpMethod.POST, base + "/skills", "{\"name\":\"Loops\"}"), owner), 201));
        UUID arrays = idOf(json(call(new Operation(HttpMethod.POST, base + "/skills", "{\"name\":\"Arrays\"}"), owner), 201));
        noContent(call(new Operation(HttpMethod.PUT, base + "/skills/" + arrays + "/prerequisites/" + loops, null), owner));
        List<String> graphBefore = edgesElsewhere(course);
        assertEquals(List.of(arrays + "->" + loops), graphBefore);
        // US-11 cycle rejection: the rejected inverse edge has no committed side effect.
        assertProblem(call(new Operation(HttpMethod.PUT, base + "/skills/" + loops + "/prerequisites/" + arrays, null), owner),
                409, "This prerequisite would create a cycle.");
        assertEquals(graphBefore, edgesElsewhere(course));
        noContent(call(new Operation(HttpMethod.PUT, base + "/lessons/" + l1 + "/skills/" + loops, null), owner));
        noContent(call(new Operation(HttpMethod.PUT, base + "/lessons/" + l2 + "/skills/" + arrays, null), owner));

        UUID loopsQ1 = createSingleChoiceQuestion(base, owner, loops, "Loop Q1");
        UUID loopsQ2 = createSingleChoiceQuestion(base, owner, loops, "Loop Q2");
        UUID arraysQ1 = createSingleChoiceQuestion(base, owner, arrays, "Array Q1");
        UUID arraysQ2 = createSingleChoiceQuestion(base, owner, arrays, "Array Q2");

        UUID diagnosticQuiz = idOf(json(call(new Operation(HttpMethod.POST, base + "/quizzes",
                "{\"title\":\"Course Diagnostic\",\"kind\":\"diagnostic\",\"timeLimitSeconds\":300,"
                        + "\"questionIds\":[\"" + loopsQ1 + "\",\"" + loopsQ2 + "\"]}"), owner), 201));
        UUID arraysQuiz = idOf(json(call(new Operation(HttpMethod.POST, base + "/quizzes",
                "{\"title\":\"Arrays Check\",\"kind\":\"practice\",\"timeLimitSeconds\":300,"
                        + "\"questionIds\":[\"" + arraysQ1 + "\",\"" + arraysQ2 + "\"]}"), owner), 201));
        json(call(new Operation(HttpMethod.PUT, base + "/quizzes/" + diagnosticQuiz + "/publication",
                "{\"publicationStatus\":\"published\"}"), owner), 200);
        json(call(new Operation(HttpMethod.PUT, base + "/quizzes/" + arraysQuiz + "/publication",
                "{\"publicationStatus\":\"published\"}"), owner), 200);

        // Enable adaptive mode with explicit rational thresholds (weak=1/2, mastered=3/4, minQuestionsPerSkill=2)
        String settingsPath = base + "/adaptive-settings";
        String etag = call(new Operation(HttpMethod.GET, settingsPath, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
        assertNotNull(etag);
        json(putSettings(settingsPath, owner, settingsBody(true, 1, 2, 3, 4, 2), etag, null), 200);
        json(call(new Operation(HttpMethod.PUT, courses + "/" + course + "/publication",
                "{\"publicationStatus\":\"published\"}"), owner), 200);

        return new Qa03Fixture(course, l1, l2, loops, arrays, loopsQ1, loopsQ2, arraysQ1, arraysQ2, diagnosticQuiz, arraysQuiz);
    }

    private UUID createSingleChoiceQuestion(String courseBase, String ownerToken, UUID skillId, String prompt) throws Exception {
        String body = "{\"skillId\":\"" + skillId + "\",\"prompt\":\"" + prompt + "\",\"kind\":\"single_choice\","
                + "\"difficulty\":\"easy\",\"options\":[\"Wrong\",\"Right\"],\"correctOptions\":[false,true]}";
        return idOf(json(call(new Operation(HttpMethod.POST, courseBase + "/questions", body), ownerToken), 201));
    }

    private JsonNode submitQuizOverHttp(UUID courseId, UUID quizId, String learnerToken,
            Map<UUID, List<Boolean>> answers, int expectedScore)
            throws Exception {
        String attemptsPath = "/api/courses/" + courseId + "/quizzes/" + quizId + "/attempts";
        record Member(int position, UUID id) {}
        var members = jdbc.query("SELECT position, question_id FROM quiz_questions WHERE quiz_id=? ORDER BY position",
                (row, n) -> new Member(row.getInt(1), row.getObject(2, UUID.class)), quizId);
        assertEquals(answers.size(), members.size());
        assertEquals(answers.keySet(), members.stream().map(Member::id).collect(Collectors.toSet()));
        JsonNode started = json(call(new Operation(HttpMethod.POST, attemptsPath, null), learnerToken), 201);
        assertEquals(courseId.toString(), started.get("courseId").asString());
        assertEquals(quizId.toString(), started.get("quizId").asString());
        assertEquals(members, started.get("questions").valueStream().map(question -> new Member(
                question.get("position").asInt(), UUID.fromString(question.get("questionId").asString()))).toList());
        UUID attemptId = UUID.fromString(started.get("attemptId").asString());
        assertEquals(members, jdbc.query("""
                SELECT aa.position, aa.question_id, aa.is_correct, aa.selected_options=ARRAY[false,false] AS blank
                FROM attempt_answers aa JOIN attempts a ON a.id=aa.attempt_id
                WHERE a.id=? AND a.quiz_id=? AND a.submitted_at IS NULL ORDER BY aa.position
                """, (row, n) -> {
            assertNull(row.getObject("is_correct"));
            assertTrue(row.getBoolean("blank"));
            return new Member(row.getInt("position"), row.getObject("question_id", UUID.class));
        }, attemptId, quizId), "start captures all ordered members before the learner saves any answers");
        String items = answers.entrySet().stream()
                .map(e -> "{\"questionId\":\"" + e.getKey() + "\",\"selectedOptions\":["
                        + e.getValue().stream().map(String::valueOf).collect(Collectors.joining(",")) + "]}")
                .collect(Collectors.joining(","));
        String body = "{\"answers\":[" + items + "]}";
        json(call(new Operation(HttpMethod.PUT, attemptsPath + "/" + attemptId + "/answers", body), learnerToken), 200);
        JsonNode result = json(call(new Operation(HttpMethod.POST, attemptsPath + "/" + attemptId + "/submission",
                body), learnerToken), 200);
        assertEquals(attemptId.toString(), result.get("attemptId").asString());
        assertEquals(courseId.toString(), result.get("courseId").asString());
        assertEquals(quizId.toString(), result.get("quizId").asString());
        assertEquals("submitted", result.get("status").asString());
        assertEquals(0, BigDecimal.valueOf(expectedScore).compareTo(new BigDecimal(result.get("scorePercentage").asString())));
        assertEquals(answers.keySet().stream().map(UUID::toString).collect(Collectors.toSet()),
                result.get("answers").valueStream().map(row -> row.get("questionId").asString()).collect(Collectors.toSet()));
        assertEquals(answers.size(), result.get("answers").size());
        for (JsonNode answer : result.get("answers")) {
            List<Boolean> mask = answers.get(UUID.fromString(answer.get("questionId").asString()));
            assertEquals(mask, answer.get("selectedOptions").valueStream().map(JsonNode::asBoolean).toList());
            assertEquals(mask.equals(List.of(false, true)), answer.get("correct").asBoolean());
        }
        // The HTTP transaction has completed. An independent connection witnesses durable terminal fields.
        assertEquals(List.of(BigDecimal.valueOf(expectedScore).stripTrailingZeros()), queryElsewhere(
                "SELECT score_percentage::text FROM public.attempts WHERE id=? AND submitted_at IS NOT NULL", attemptId)
                .stream().map(value -> new BigDecimal(value).stripTrailingZeros()).toList());
        assertEquals(List.of(Instant.parse(result.get("submittedAt").asString())), queryElsewhere(
                "SELECT to_char(submitted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') FROM public.attempts WHERE id=?", attemptId)
                .stream().map(Instant::parse).toList());
        assertEquals(result, json(call(new Operation(HttpMethod.GET, attemptsPath + "/" + attemptId + "/result", null), learnerToken), 200));
        return result;
    }

    private static JsonNode skillInMap(JsonNode masteryMap, UUID skillId) {
        return masteryMap.get("skills").valueStream()
                .filter(s -> skillId.toString().equals(s.get("id").asString()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Skill not found in mastery map: " + skillId));
    }

    private static List<String> unmasteredPrereqsFor(JsonNode guidance, UUID lessonId) {
        JsonNode lesson = guidance.get("lessons").valueStream()
                .filter(l -> lessonId.toString().equals(l.get("lessonId").asString()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Lesson not found in adaptive guidance: " + lessonId));
        return stringList(lesson.get("unmasteredPrerequisiteSkillIds"));
    }

    private static List<String> stringList(JsonNode arrayNode) {
        return arrayNode.valueStream().map(JsonNode::asString).toList();
    }

    private void deleteExtraLearner(UUID userId) {
        jdbc.update("DELETE FROM public.notifications WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM public.path_recommendations WHERE enrollment_id IN (SELECT id FROM public.enrollments WHERE user_id = ?)", userId);
        jdbc.update("DELETE FROM public.lesson_progress WHERE enrollment_id IN (SELECT id FROM public.enrollments WHERE user_id = ?)", userId);
        jdbc.update("DELETE FROM public.attempt_answers WHERE attempt_id IN (SELECT id FROM public.attempts WHERE user_id = ?)", userId);
        jdbc.update("DELETE FROM public.attempts WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM public.learner_skill_masteries WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM public.enrollments WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM public.refresh_sessions WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM public.users WHERE id = ?", userId);
    }

    private MvcResult putSettings(String path, String authorization, String body, String ifMatch, String ifNoneMatch)
            throws Exception {
        MockHttpServletRequestBuilder builder = request(HttpMethod.PUT, java.net.URI.create(path));
        if (authorization != null) {
            builder.header(HttpHeaders.AUTHORIZATION, authorization);
        }
        if (ifMatch != null) {
            builder.header(HttpHeaders.IF_MATCH, ifMatch);
        }
        if (ifNoneMatch != null) {
            builder.header(HttpHeaders.IF_NONE_MATCH, ifNoneMatch);
        }
        builder.contentType(MediaType.APPLICATION_JSON).content(body);
        return mvc.perform(builder).andReturn();
    }

    private static String settingsBody(boolean enabled, int weakNum, int weakDen, int masteredNum, int masteredDen, int minQ) {
        return "{\"adaptiveEnabled\":" + enabled
                + ",\"policy\":{\"weak\":{\"numerator\":" + weakNum + ",\"denominator\":" + weakDen
                + "},\"mastered\":{\"numerator\":" + masteredNum + ",\"denominator\":" + masteredDen
                + "},\"minimumQuestionsPerSkill\":" + minQ + "}}";
    }

    private static String sha256Etag(byte[] utf8JsonBytes) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(utf8JsonBytes);
        return "\"sha256-" + HexFormat.of().formatHex(digest) + "\"";
    }

    private static String qa05Deadline(Instant now) {
        return now.plusSeconds(30L * 86400).truncatedTo(java.time.temporal.ChronoUnit.MICROS).toString();
    }

    private static final java.util.function.BiConsumer<Throwable, IllegalStateException> QA05_NO_OBSERVER =
            (source, token) -> { };

    private static boolean qa05Fatal(Throwable failure) {
        return failure instanceof VirtualMachineError || failure instanceof ThreadDeath;
    }

    /** Retain only sanitized diagnostics in the shared fence; observers qualify test injections by identity. */
    private static IllegalStateException qa05SeedLoss(String message, Throwable source,
            java.util.function.BiConsumer<Throwable, IllegalStateException> observer) {
        var safe = new IllegalStateException(message + " (diagnostics withheld)");
        recordIsolationLoss(safe);
        observer.accept(source, safe);
        return safe;
    }

    private static org.testcontainers.containers.Container.ExecResult qa05SeedProcess(
            java.util.concurrent.Callable<org.testcontainers.containers.Container.ExecResult> process) {
        return qa05SeedProcess(process, QA05_NO_OBSERVER);
    }

    /** Every failed exec has unknown completion. Recording a fence never converts an Error to success. */
    private static org.testcontainers.containers.Container.ExecResult qa05SeedProcess(
            java.util.concurrent.Callable<org.testcontainers.containers.Container.ExecResult> process,
            java.util.function.BiConsumer<Throwable, IllegalStateException> observer) {
        try { return process.call(); }
        catch (Exception | Error unknown) {
            if (unknown instanceof InterruptedException) Thread.currentThread().interrupt();
            var safe = qa05SeedLoss("QA05 seed process completion unknown", unknown, observer);
            if (qa05Fatal(unknown)) throw (Error) unknown;
            throw safe;
        }
    }

    private static void qa05SeedSetup(Runnable seed, Runnable ownership, Runnable restoration) {
        qa05SeedSetup(seed, ownership, restoration, QA05_NO_OBSERVER);
    }

    /** Ownership discovery and attestation restoration are independent, even after partial setup. */
    private static void qa05SeedSetup(Runnable seed, Runnable ownership, Runnable restoration,
            java.util.function.BiConsumer<Throwable, IllegalStateException> observer) {
        Throwable failure = null;
        try { seed.run(); }
        catch (RuntimeException | Error thrown) { failure = thrown; }
        boolean interrupted = Thread.interrupted();
        try {
            // A returned exec result proves exit, including a nonzero exit. An exception does not.
            if (isolationLoss() == null) {
                try { ownership.run(); }
                catch (RuntimeException | Error unknown) {
                    var safe = qa05SeedLoss("QA05 seed ownership unknown", unknown, observer);
                    Throwable reported = qa05Fatal(unknown) ? unknown : safe;
                    if (failure == null) failure = reported; else if (failure != reported) failure.addSuppressed(reported);
                }
            }
            try { restoration.run(); }
            catch (RuntimeException | Error unknown) {
                var safe = qa05SeedLoss("QA05 seed attestation restoration failed", unknown, observer);
                Throwable reported = qa05Fatal(unknown) ? unknown : safe;
                if (failure == null) failure = reported; else if (failure != reported) failure.addSuppressed(reported);
            }
        } finally {
            if (interrupted) Thread.currentThread().interrupt();
        }
        if (failure instanceof Error error) throw error;
        if (failure != null) throw (RuntimeException) failure;
    }

    /** A regression's final reset has the same fail-closed obligation as setup restoration. */
    private static void qa05FinalAttestationReset(Runnable restoration) {
        try { restoration.run(); }
        catch (RuntimeException | Error unknown) {
            var safe = qa05SeedLoss("QA05 final attestation reset failed", unknown, QA05_NO_OBSERVER);
            if (qa05Fatal(unknown)) throw (Error) unknown;
            throw safe;
        }
    }

    /** A reached injection source and its exact sanitized token are distinct from infrastructure failures. */
    private static final class Qa05FailureQualification {
        private final Set<Throwable> reached = java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
        private final Map<Throwable, IllegalStateException> tokens = new java.util.IdentityHashMap<>();
        private final List<Throwable> orderedTokens = new ArrayList<>();

        void reached(Throwable source) { reached.add(source); }
        void observed(Throwable source, IllegalStateException token) {
            if (reached.contains(source)) {
                tokens.put(source, token);
                orderedTokens.add(token);
            }
        }
        boolean retire() {
            Set<Throwable> own = java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
            own.addAll(orderedTokens);
            return !orderedTokens.isEmpty() && clearSimulatedIsolationLosses(orderedTokens.getFirst(), own);
        }
    }

    /** Database-level setting, not current_setting from an already-open pooled session. */
    private String qa05Attestation() {
        return jdbc.query("SELECT substring(value FROM length('codemastery.seed_target=')+1) "
                + "FROM pg_catalog.pg_db_role_setting s CROSS JOIN LATERAL unnest(s.setconfig) value "
                + "WHERE s.setdatabase=(SELECT oid FROM pg_catalog.pg_database WHERE datname=current_database()) "
                + "AND s.setrole=0 AND starts_with(value,'codemastery.seed_target=')",
                rs -> rs.next() ? rs.getString(1) : null);
    }

    private void qa05Attestation(String value) {
        String database = "\"" + POSTGRES.getDatabaseName().replace("\"", "\"\"") + "\"";
        jdbc.execute("ALTER DATABASE " + database + (value == null ? " RESET codemastery.seed_target"
                : " SET codemastery.seed_target = '" + value.replace("'", "''") + "'"));
    }

    @org.junit.jupiter.api.Nested
    class Qa05SeedLifecycle {
        @Test void confirmedPartialSeedFailureDiscoversAndCleansOnlyOwnedRows() {
            UUID owned = UUID.randomUUID();
            String prior = qa05Attestation();
            var discovered = new ArrayList<UUID>();
            try {
                assertThrows(org.opentest4j.AssertionFailedError.class, () -> qa05SeedSetup(() -> {
                    qa05Attestation("disposable:123");
                    var result = qa05SeedProcess(() -> POSTGRES.execInContainer("psql", "-X", "-At",
                            "-v", "ON_ERROR_STOP=1", "-U", POSTGRES.getUsername(), "-d", POSTGRES.getDatabaseName(),
                            "-c", "INSERT INTO public.users(id,email,password_hash,display_name,role,account_status) VALUES ('"
                                    + owned + "','" + owned + "@example.test','not-a-login-fixture','QA05 partial seed','learner','active')",
                            "-c", "SELECT 1/0"));
                    assertEquals(0, result.getExitCode(), "Confirmed seed failure; output withheld");
                }, () -> discovered.addAll(jdbc.queryForList("SELECT id FROM public.users WHERE id=?", UUID.class, owned)),
                        () -> qa05Attestation(prior)));
                assertEquals(List.of(owned), discovered, "First psql command committed before the later command failed");
                assertEquals(prior, qa05Attestation());
                assertNull(isolationLoss(), "Nonzero exit is confirmed completion");
            } finally {
                cleanupSharedPostgresql(() -> jdbc.update("DELETE FROM public.users WHERE id=?", owned));
            }
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.users WHERE id=?", Integer.class, owned));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.users WHERE id=?", Integer.class, OWNER));
        }

        @Test void nanosecondInputProducesRepresentableFutureDeadline() {
            Instant now = Instant.parse("2026-12-01T08:00:00.123456789Z");
            String deadline = qa05Deadline(now);
            assertEquals("2026-12-31T08:00:00.123456Z", deadline);
            assertTrue(Instant.parse(deadline).isAfter(now));
            assertEquals(0, Instant.parse(deadline).getNano() % 1000);
            assertEquals(true, jdbc.queryForObject("SELECT ?::text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]{1,6})?Z$' "
                    + "AND ?::timestamptz > ?::timestamptz", Boolean.class, deadline, deadline, now.toString()));
        }

        @ParameterizedTest
        @CsvSource({"success,false", "success,true", "nonzero,false", "ownership,true", "restore,true", "both,true",
                "unknown,true", "interrupted,false", "error,true", "fatal,false"})
        void setupFailuresRestorePriorSettingAndFenceUnsafeCleanup(String fault, boolean priorPresent) {
            String original = qa05Attestation();
            String prior = priorPresent ? "prior:'quoted'" : null;
            var ownershipRead = new java.util.concurrent.atomic.AtomicBoolean();
            var restored = new java.util.concurrent.atomic.AtomicBoolean();
            var deleted = new java.util.concurrent.atomic.AtomicBoolean();
            var processExited = new java.util.concurrent.atomic.AtomicBoolean();
            var knownFailure = new IllegalStateException("confirmed seed failure");
            var ownershipFailure = new IllegalStateException("injected ownership diagnostics");
            var restorationFailure = new IllegalStateException("injected restoration diagnostics");
            Throwable processFailure = switch (fault) {
                case "interrupted" -> new InterruptedException("injected provider diagnostics");
                case "error" -> new java.util.ServiceConfigurationError("injected provider diagnostics");
                case "fatal" -> new StackOverflowError("safely injected; no recursive execution");
                default -> new java.io.IOException("injected provider diagnostics");
            };
            var qualification = new Qa05FailureQualification();
            Throwable bodyFailure = null;
            try {
                qa05Attestation(prior);
                Runnable setup = () -> qa05SeedSetup(() -> {
                    qa05Attestation("disposable:123");
                    var exit = qa05SeedProcess(() -> {
                        var result = POSTGRES.execInContainer("psql", "-X", "-At", "-v", "ON_ERROR_STOP=1",
                                "-U", POSTGRES.getUsername(), "-d", POSTGRES.getDatabaseName(),
                                "-c", fault.equals("nonzero") ? "SELECT 1/0" : "SELECT 1");
                        processExited.set(true); // Fault injector's exit witness, unavailable to the harness.
                        if (Set.of("unknown", "interrupted", "error", "fatal").contains(fault)) {
                            qualification.reached(processFailure);
                            if (processFailure instanceof Error error) throw error;
                            throw (Exception) processFailure;
                        }
                        return result;
                    }, qualification::observed);
                    if (exit.getExitCode() != 0 || fault.equals("both")) throw knownFailure;
                }, () -> {
                    ownershipRead.set(true);
                    if (fault.equals("ownership") || fault.equals("both")) {
                        qualification.reached(ownershipFailure);
                        throw ownershipFailure;
                    }
                }, () -> {
                    restored.set(true);
                    qa05Attestation(prior); // A real failure here never reaches the injection checkpoint.
                    if (fault.equals("restore") || fault.equals("both")) {
                        qualification.reached(restorationFailure);
                        throw restorationFailure;
                    }
                }, qualification::observed);
                if (fault.equals("success")) setup.run();
                else {
                    Throwable failure = fault.equals("fatal")
                            ? assertThrows(Error.class, setup::run) : assertThrows(IllegalStateException.class, setup::run);
                    if (fault.equals("nonzero") || fault.equals("both")) assertSame(knownFailure, failure);
                    else if (fault.equals("fatal")) assertSame(processFailure, failure);
                    else assertNull(failure.getCause(), "Do not retain provider diagnostics");
                    if (fault.equals("both")) {
                        assertEquals(2, failure.getSuppressed().length);
                        assertSame(qualification.tokens.get(ownershipFailure), failure.getSuppressed()[0]);
                        assertSame(qualification.tokens.get(restorationFailure), failure.getSuppressed()[1]);
                    } else if (!fault.equals("nonzero")) {
                        assertFalse(qualification.orderedTokens.isEmpty(), "Every injected unknown completion must record its exact token");
                        assertSame(qualification.orderedTokens.getFirst(), isolationLoss());
                        if (!fault.equals("fatal")) assertSame(isolationLoss(), failure);
                    }
                }
                if (fault.equals("interrupted")) assertTrue(Thread.interrupted(), "Preserve caller interrupt after finalizers");
                assertTrue(restored.get(), "Restoration is independent of ownership/process success");
                assertEquals(prior, qa05Attestation(), "Restore actual prior value or absence");
                assertEquals(!Set.of("unknown", "interrupted", "error", "fatal").contains(fault), ownershipRead.get());
                if (Set.of("success", "nonzero").contains(fault)) {
                    assertNull(isolationLoss());
                    cleanupSharedPostgresql(() -> deleted.set(true));
                    assertTrue(deleted.get(), "Known process exit permits owned cleanup");
                } else {
                    assertNotNull(isolationLoss());
                    assertNull(isolationLoss().getCause(), "The ledger retains no provider diagnostics");
                    assertThrows(IllegalStateException.class, () -> cleanupSharedPostgresql(() -> deleted.set(true)));
                    assertFalse(deleted.get());
                    assertThrows(IllegalStateException.class, () -> requireSharedPostgresqlIsolation());
                }
            } catch (RuntimeException | Error failure) {
                bodyFailure = failure;
                throw failure;
            } finally {
                boolean interrupted = Thread.interrupted();
                try {
                    qa05FinalAttestationReset(() -> qa05Attestation(original));
                    if (!qualification.orderedTokens.isEmpty()) {
                        assertTrue(processExited.get(), "Only confirmed process exit permits retiring its simulation");
                        assertTrue(qualification.retire(), "Never retire unrecognized or concurrent isolation losses");
                    }
                } catch (RuntimeException | Error cleanupFailure) {
                    if (bodyFailure == null) throw cleanupFailure;
                    bodyFailure.addSuppressed(cleanupFailure);
                } finally {
                    if (interrupted) Thread.currentThread().interrupt();
                }
            }
        }

        @ParameterizedTest @ValueSource(strings = {"restoration", "final-reset"})
        void realRestorationFailuresRemainFencedInAnIsolatedJvm(String stage,
                @org.junit.jupiter.api.io.TempDir java.nio.file.Path directory) throws Exception {
            // JUnit owns output cleanup even if child startup or termination fails.
            var output = directory.resolve("qa05-isolation.log");
            Process child = new ProcessBuilder(java.nio.file.Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                    "-cp", System.getProperty("surefire.test.class.path", System.getProperty("java.class.path")),
                    Qa05IsolationProbe.class.getName(), stage).redirectErrorStream(true).redirectOutput(output.toFile()).start();
            try (AutoCloseable cleanup = () -> {
                if (child.isAlive()) {
                    child.destroyForcibly();
                    assertTrue(child.waitFor(20, TimeUnit.SECONDS), "Isolated probe process did not terminate");
                }
            }) {
                assertTrue(child.waitFor(60, TimeUnit.SECONDS), "Isolated restoration probe did not settle");
                String transcript = java.nio.file.Files.readString(output);
                // Never echo arbitrary child output, including JDBC and container diagnostics.
                var checkpoints = transcript.lines().filter(Qa05IsolationProbe.CHECKPOINTS::contains).toList();
                assertEquals(0, child.exitValue(), "Isolated restoration probe failed at " + stage + ": " + checkpoints);
                assertEquals(Qa05IsolationProbe.CHECKPOINTS, checkpoints);
                assertTrue(transcript.lines().anyMatch(("QA05 RESTORATION FENCE PASS " + stage)::equals));
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw interrupted;
            }
        }
    }

    /** Deliberately retains a real loss until this isolated JVM and its disposable PostgreSQL exit. */
    public static final class Qa05IsolationProbe extends IntegrationTestLifecycle {
        private enum Checkpoint {
            STARTED, POSTGRES_READY, CONNECTED, SQLSTATE_22012, FENCE_RETAINED, POSTGRES_STOPPED;

            String marker() { return "QA05 PROBE " + name(); }
            void report() { System.out.println(marker()); }
        }
        private static final List<String> CHECKPOINTS = java.util.Arrays.stream(Checkpoint.values())
                .map(Checkpoint::marker).toList();

        public static void main(String[] args) {
            Checkpoint.STARTED.report();
            // This JVM owns its disposable container. Preserve the original failure if close also fails.
            try (var database = POSTGRES) {
                Checkpoint.POSTGRES_READY.report();
                verifyFence(args[0], database);
            }
            Checkpoint.POSTGRES_STOPPED.report();
            System.out.println("QA05 RESTORATION FENCE PASS " + args[0]);
        }

        private static void verifyFence(String stage, org.testcontainers.postgresql.PostgreSQLContainer database) {
            var qualification = new Qa05FailureQualification();
            var ownership = new IllegalStateException("intentional ownership injection");
            var restoration = new IllegalStateException("intentional restoration injection");
            var primary = new IllegalStateException("confirmed seed failure");
            var infrastructure = new AtomicReference<RuntimeException>();
            var observed = new java.util.IdentityHashMap<Throwable, IllegalStateException>();
            java.util.function.BiConsumer<Throwable, IllegalStateException> observer = (source, token) -> {
                qualification.observed(source, token);
                observed.put(source, token);
            };
            Runnable actualSqlFailure = () -> {
                try (var connection = java.sql.DriverManager.getConnection(
                        database.getJdbcUrl(), database.getUsername(), database.getPassword());
                     var statement = connection.createStatement()) {
                    Checkpoint.CONNECTED.report();
                    statement.execute("SELECT 1/0");
                    fail("Expected real PostgreSQL failure");
                } catch (SQLException failure) {
                    assertEquals("22012", failure.getSQLState());
                    Checkpoint.SQLSTATE_22012.report();
                    var actual = new IllegalStateException("real restoration statement failed", failure);
                    infrastructure.set(actual);
                    throw actual;
                }
            };
            var failure = assertThrows(IllegalStateException.class, () -> qa05SeedSetup(() -> { throw primary; },
                    () -> { qualification.reached(ownership); throw ownership; }, () -> {
                        if (stage.equals("restoration")) actualSqlFailure.run();
                        qualification.reached(restoration); throw restoration;
                    }, observer));
            assertSame(primary, failure);
            assertEquals(2, failure.getSuppressed().length);
            assertSame(qualification.tokens.get(ownership), failure.getSuppressed()[0]);
            if (stage.equals("restoration")) {
                assertNotNull(infrastructure.get());
                assertFalse(qualification.reached.contains(restoration));
                assertFalse(qualification.tokens.containsKey(restoration));
                assertSame(observed.get(infrastructure.get()), failure.getSuppressed()[1]);
                assertNotSame(qualification.tokens.get(ownership), failure.getSuppressed()[1]);
                assertNull(failure.getSuppressed()[1].getCause(), "Sanitize the actual SQL error");
            } else {
                assertSame(qualification.tokens.get(restoration), failure.getSuppressed()[1]);
                assertThrows(IllegalStateException.class, () -> qa05FinalAttestationReset(actualSqlFailure));
                assertNotNull(infrastructure.get());
            }
            boolean retired = qualification.retire();
            assertFalse(retired, "A real loss cannot be retired with the reached injection tokens");
            var deleted = new java.util.concurrent.atomic.AtomicBoolean();
            assertThrows(IllegalStateException.class, () -> cleanupSharedPostgresql(() -> deleted.set(true)));
            assertFalse(deleted.get());
            assertThrows(IllegalStateException.class, () -> new Qa05IsolationProbe().requireSharedPostgresqlIsolation());
            Checkpoint.FENCE_RETAINED.report();
        }
    }

    /** CT36 real final-v1 evaluation. Expected masks are the independent SD04 oracle, never SQL keys. */
    @org.junit.jupiter.api.Nested
    class Qa05FinalEvaluation {
        // Same reviewed 20×6 oracle as SampleDataSeedIntegrationTest.SD04_ANSWERS. Kept local because
        // initializing that suite also starts its unrelated MinIO infrastructure.
        private static final List<String> ANSWERS = List.of(
                "2 4 3 34 12 4", "2 2 24 4 2 124", "1 1 124 2 2 134", "2 2 3 124 4 134",
                "1 3 2 234 13 1", "3 2 1 234 124 2", "1 1 134 2 4 124", "1 1 1 234 13 3",
                "2 2 123 4 1 134", "2 4 2 234 2 134", "1 2 124 3 2 123", "1 1 2 123 4 234",
                "2 2 2 123 124 2", "1 1 4 123 124 4", "2 2 1 123 134 3", "3 1 123 4 3 234",
                "1 1 3 124 134 3", "2 3 134 3 134 2", "2 1 123 1 4 234", "1 4 134 3 124 2");
        private static final List<String> SEEDS = List.of("01-users.sql", "02-course-python-fundamentals.sql",
                "03-skill-graph-and-lesson-mapping.sql", "04-questions-quizzes-assignments.sql", "05-learner-profiles.sql");
        private static final List<String> EMAILS = List.of("instructor@example.test", "learner@example.test",
                "admin@example.test", "p1@example.test", "p2@example.test", "p3@example.test");
        private static final Map<String,String> SEED_HASHES = seedHashes();
        private static Map<String,String> seedHashes() {
            Map<String,String> env = new HashMap<>();
            var bcrypt = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(
                    org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder.BCryptVersion.$2B, 14);
            for (String account : List.of("instructor", "learner", "admin", "p1", "p2", "p3")) {
                env.put("CODEMASTERY_SEED_" + account.toUpperCase(java.util.Locale.ROOT) + "_PASSWORD_HASH",
                        bcrypt.encode(UUID.randomUUID().toString()));
            }
            return Map.copyOf(env);
        }
        private final com.codemastery.support.ScenarioLoader.AdaptiveScenario topology =
                com.codemastery.support.ScenarioLoader.loadDefaultProfiles().getFirst();
        private final UUID course = topology.courseId(), learner = topology.learnerId();
        private final Map<UUID, List<Boolean>> masks = new HashMap<>();
        private final Map<UUID, Integer> questionSkills = new HashMap<>();
        private List<UUID> seededUsers = List.of();
        // SD01 final-v1 retains the two interim-v1 identities; only the four added accounts use final-v1.
        private final List<UUID> seedUserIds = List.of(
                UUID.fromString("1eacfb14-e494-596c-bb53-3d012e7caf72"),
                UUID.fromString("6ae6a0b2-7ef7-5500-a2ac-db04127da8fa"),
                fid("user/admin"), fid("user/p1"), fid("user/p2"), fid("user/p3"));
        private UUID instructor;

        private UUID fid(String key) { return com.codemastery.support.ScenarioLoader.finalId(key); }
        private UUID practice(int skill) { return fid(String.format(java.util.Locale.ROOT, "course/python/quiz/practice/S%02d", skill)); }

        @BeforeEach void loadFinalDataset() throws Exception {
            List<Object> occupied = new ArrayList<>(EMAILS); occupied.addAll(seedUserIds);
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM public.users WHERE email IN (?,?,?,?,?,?) OR id IN (?,?,?,?,?,?)",
                    Integer.class, occupied.toArray()), "canonical seed identities must be unoccupied");
            var control = POSTGRES.execInContainer(org.testcontainers.containers.ExecConfig.builder()
                    .user("postgres").command(new String[] {"pg_controldata"}).build());
            assertEquals(0, control.getExitCode());
            String identifier = control.getStdout().lines().filter(l -> l.startsWith("Database system identifier:"))
                    .map(l -> l.substring(l.indexOf(':') + 1).trim()).findFirst().orElseThrow();
            assertTrue(identifier.matches("[1-9][0-9]{0,19}"));
            String priorAttestation = qa05Attestation();
            Map<String, String> env = new HashMap<>();
            env.put("CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER", identifier);
            env.put("CODEMASTERY_SEED_DATASET", "final-v1");
            env.put("CODEMASTERY_SEED_ADAPTIVE_WEAK", "1/2");
            env.put("CODEMASTERY_SEED_ADAPTIVE_MASTERED", "4/5");
            env.put("CODEMASTERY_SEED_ADAPTIVE_MINIMUM_QUESTIONS_PER_SKILL", "6");
            String deadline = qa05Deadline(Instant.now());
            env.put("CODEMASTERY_SEED_ASSIGNMENT_LOOPS_DEADLINE", deadline);
            env.put("CODEMASTERY_SEED_ASSIGNMENT_FILES_DEADLINE", deadline);
            env.putAll(SEED_HASHES);
            qa05SeedSetup(() -> {
                qa05Attestation("disposable:" + identifier);
                for (String file : SEEDS) {
                    try {
                        POSTGRES.copyFileToContainer(org.testcontainers.utility.MountableFile.forHostPath(
                                java.nio.file.Path.of("..", "sample-data", "seed", file)), "/qa05/" + file);
                    } catch (Exception copyFailure) {
                        throw new IllegalStateException("QA05 seed copy failed: " + file + " (diagnostics withheld)");
                    }
                    var result = qa05SeedProcess(() -> POSTGRES.execInContainer(org.testcontainers.containers.ExecConfig.builder()
                            .envVars(env).command(new String[] {"psql", "-X", "-q", "-U", POSTGRES.getUsername(),
                                    "-d", POSTGRES.getDatabaseName(), "-f", "/qa05/" + file}).build()));
                    // Never expose seed output: an SQL error could include a credential-bearing row.
                    assertEquals(0, result.getExitCode(), "final-v1 seed failed: " + file);
                }
            }, () -> seededUsers = jdbc.queryForList("SELECT id FROM public.users WHERE id IN (?,?,?,?,?,?)",
                    UUID.class, seedUserIds.toArray()), () -> qa05Attestation(priorAttestation));
            instructor = jdbc.queryForObject("SELECT id FROM public.users WHERE email='instructor@example.test'", UUID.class);
            for (int k = 1; k <= 20; k++) {
                String[] row = ANSWERS.get(k - 1).split(" ");
                for (int j = 0; j < 6; j++) {
                    String difficulty = List.of("easy", "medium", "hard").get(j / 2);
                    UUID q = fid(String.format(java.util.Locale.ROOT, "course/python/skill/S%02d/question/%s/%d", k, difficulty, j % 2 + 1));
                    List<Boolean> mask = new ArrayList<>();
                    for (int option = 1; option <= 4; option++) mask.add(row[j].contains(String.valueOf(option)));
                    masks.put(q, List.copyOf(mask)); questionSkills.put(q, k);
                }
            }
            assertSeedMatchesFixtures();
        }

        @AfterEach void removeFinalDataset() {
            cleanupSharedPostgresql(() -> {
                for (UUID user : seededUsers) {
                    jdbc.update("DELETE FROM public.notifications WHERE user_id=?", user);
                    jdbc.update("DELETE FROM public.refresh_sessions WHERE user_id=?", user);
                }
                for (UUID user : seededUsers) for (UUID c : jdbc.queryForList(
                        "SELECT id FROM public.courses WHERE instructor_id=?", UUID.class, user)) {
                    jdbc.update("DELETE FROM public.path_recommendations WHERE enrollment_id IN (SELECT id FROM public.enrollments WHERE course_id=?)", c);
                    jdbc.update("DELETE FROM public.lesson_progress WHERE enrollment_id IN (SELECT id FROM public.enrollments WHERE course_id=?)", c);
                    jdbc.update("DELETE FROM public.enrollments WHERE course_id=?", c);
                    purgeAssessmentAndGraph(c);
                    jdbc.update("DELETE FROM public.assignments WHERE course_id=?", c);
                    jdbc.update("DELETE FROM public.learning_materials WHERE lesson_id IN (SELECT l.id FROM public.lessons l JOIN public.chapters ch ON ch.id=l.chapter_id WHERE ch.course_id=?)", c);
                    jdbc.update("DELETE FROM public.lessons WHERE chapter_id IN (SELECT id FROM public.chapters WHERE course_id=?)", c);
                    jdbc.update("DELETE FROM public.chapters WHERE course_id=?", c);
                    jdbc.update("DELETE FROM public.courses WHERE id=?", c);
                }
                for (UUID user : seededUsers) jdbc.update("DELETE FROM public.users WHERE id=?", user);
            });
        }

        private void assertSeedMatchesFixtures() {
            assertEquals(120, jdbc.queryForObject("SELECT count(*) FROM public.questions WHERE skill_id IN (SELECT id FROM public.skills WHERE course_id=?)", Integer.class, course));
            assertEquals(82, jdbc.queryForObject("SELECT count(*) FROM public.quizzes WHERE course_id=?", Integer.class, course));
            List<UUID> lessons = jdbc.queryForList("SELECT l.id FROM public.lessons l JOIN public.chapters ch ON ch.id=l.chapter_id WHERE ch.course_id=? ORDER BY ch.position,l.position", UUID.class, course);
            assertEquals(topology.lessons().stream().map(com.codemastery.support.ScenarioLoader.LessonSpec::id).toList(), lessons);
            assertEquals(topology.toCoursePolicyMap(), serviceConfiguration());
            for (var l : topology.lessons()) assertEquals(l.title(), jdbc.queryForObject(
                    "SELECT l.title FROM public.lessons l JOIN public.chapters ch ON ch.id=l.chapter_id WHERE l.id=? AND l.chapter_id=? AND l.position=? AND ch.position=?", String.class, l.id(), l.chapterId(), l.lessonPosition(), l.chapterPosition()));
            for (var s : topology.skills()) assertEquals(s.name(), jdbc.queryForObject("SELECT name FROM public.skills WHERE id=? AND course_id=?", String.class, s.id(), course));
            assertEquals(24, jdbc.queryForObject("SELECT count(*) FROM public.skill_prerequisites WHERE course_id=?", Integer.class, course));
            for (var e : topology.prerequisites()) assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.skill_prerequisites WHERE id=? AND course_id=? AND skill_id=? AND prerequisite_skill_id=?", Integer.class, e.id(), course, e.skillId(), e.prerequisiteSkillId()));
            assertEquals(20, jdbc.queryForObject("SELECT count(*) FROM public.lesson_skills WHERE skill_id IN (SELECT id FROM public.skills WHERE course_id=?)", Integer.class, course));
            for (var m : topology.mappings()) assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.lesson_skills WHERE id=? AND lesson_id=? AND skill_id=?", Integer.class, m.id(), m.lessonId(), m.skillId()));
            List<UUID> placementQuestions = new ArrayList<>();
            for (int k = 1; k <= 10; k++) for (String d : List.of("easy", "medium"))
                placementQuestions.add(fid(String.format(java.util.Locale.ROOT, "course/python/skill/S%02d/question/%s/1", k, d)));
            assertEquals(placementQuestions, members(topology.placementQuizId()));
            List<UUID> finalQuestions = new ArrayList<>();
            for (int k = 1; k <= 20; k++) {
                List<UUID> practiceQuestions = new ArrayList<>();
                for (String d : List.of("easy", "medium", "hard")) for (int n = 1; n <= 2; n++) {
                    UUID q = fid(String.format(java.util.Locale.ROOT, "course/python/skill/S%02d/question/%s/%d", k, d, n));
                    practiceQuestions.add(q);
                    assertEquals(topology.skills().get(k - 1).id(), jdbc.queryForObject("SELECT skill_id FROM public.questions WHERE id=? AND difficulty=?", UUID.class, q, d));
                }
                assertEquals(practiceQuestions, members(practice(k)), "Six canonical practice Questions in deterministic order");
                finalQuestions.add(fid(String.format(java.util.Locale.ROOT, "course/python/skill/S%02d/question/hard/1", k)));
            }
            assertEquals(finalQuestions, members(fid("course/python/quiz/final-test")));
            for (var p : com.codemastery.support.ScenarioLoader.loadDefaultProfiles()) assertEquals(p.enrollmentId(),
                    jdbc.queryForObject("SELECT id FROM public.enrollments WHERE user_id=? AND course_id=? AND status='active'", UUID.class, p.learnerId(), course));
        }

        @SuppressWarnings("unchecked") private Map<String,Object> serviceConfiguration() {
            return JSON.readValue(jdbc.queryForObject("SELECT adaptive_settings::text FROM public.courses WHERE id=? AND adaptive_enabled", String.class, course), Map.class);
        }

        private List<UUID> members(UUID quiz) {
            return jdbc.queryForList("SELECT question_id FROM public.quiz_questions WHERE quiz_id=? ORDER BY position", UUID.class, quiz);
        }

        private com.codemastery.modules.assessment.application.service.AttemptService.AnswersInput input(UUID quiz, java.util.function.Predicate<UUID> correct) {
            return new com.codemastery.modules.assessment.application.service.AttemptService.AnswersInput(members(quiz).stream().map(q -> {
                int options = jdbc.queryForObject("SELECT cardinality(options) FROM public.questions WHERE id=?", Integer.class, q);
                assertTrue(masks.get(q).subList(options, masks.get(q).size()).stream().noneMatch(Boolean::booleanValue), "Independent answer index exceeds definition");
                List<Boolean> chosen = correct.test(q) ? masks.get(q).subList(0, options) : java.util.Collections.nCopies(options, false);
                return new com.codemastery.modules.assessment.application.service.AttemptService.AnswerInput(q, chosen);
            }).toList());
        }

        private com.codemastery.modules.assessment.application.service.AttemptService.AttemptResult submit(UUID user, UUID quiz, java.util.function.Predicate<UUID> correct) {
            return submit(user, quiz, correct, attemptService);
        }

        private com.codemastery.modules.assessment.application.service.AttemptService.AttemptResult submit(UUID user, UUID quiz,
                java.util.function.Predicate<UUID> correct,
                com.codemastery.modules.assessment.application.service.AttemptService attempts) {
            return as(user, Role.LEARNER, () -> {
                var attempt = attempts.start(course, quiz).attempt();
                var result = attempts.submit(course, quiz, attempt.attemptId(), input(quiz, correct));
                assertEquals(members(quiz).size(), result.answers().size());
                for (var a : result.answers()) assertEquals(correct.test(a.questionId()), a.correct(), "Independent SD04 grading oracle");
                return result;
            });
        }

        private Map<UUID, String> masteryRows(UUID user) {
            return jdbc.query("SELECT skill_id,state FROM public.learner_skill_masteries WHERE user_id=? AND skill_id IN (SELECT id FROM public.skills WHERE course_id=?) ORDER BY skill_id",
                    rs -> { Map<UUID,String> rows = new HashMap<>(); while (rs.next()) rows.put(rs.getObject(1, UUID.class), rs.getString(2)); return rows; }, user, course);
        }

        private void assertStates(UUID user, Map<UUID, MasteryState> expected) {
            Map<UUID,String> stored = new HashMap<>();
            expected.forEach((id,state) -> { if (state != MasteryState.UNKNOWN) stored.put(id,state.getCode()); });
            assertEquals(stored, masteryRows(user), "Exact assessed writes and all unassessed skills");
        }

        private void assertRoute(UUID user, UUID enrollment, List<UUID> skips, Set<UUID> manual,
                                 RecommendationType type, UUID target, String reason, int divergence, String name) throws Exception {
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            var rows = committedHistory(enrollment);
            assertEquals(skips.size() + 1, rows.size(), "One complete processing run, with no hidden extra history");
            var current = rows.getFirst();
            assertEquals(type, current.recommendationType()); assertEquals(target, current.lessonId()); assertEquals(reason, current.reason());
            var skipRows = rows.stream().filter(h -> h.recommendationType() == RecommendationType.SKIP).toList();
            assertEquals(Set.copyOf(skips), skipRows.stream().map(PathRecommendation::lessonId).collect(java.util.stream.Collectors.toSet()));
            for (var row : skipRows) {
                String nameOfSkill = topology.lessons().stream().filter(l -> l.id().equals(row.lessonId())).findFirst().orElseThrow().title();
                assertEquals("Tested out: you have mastered every skill in this lesson (\"" + nameOfSkill + "\").", row.reason());
                assertEquals(current.recommendedAt(), row.recommendedAt());
            }
            var progress = jdbc.queryForList("SELECT lesson_id FROM public.lesson_progress WHERE enrollment_id=? AND completed AND mastery_skipped", UUID.class, enrollment);
            assertEquals(Set.copyOf(skips), Set.copyOf(progress));
            assertEquals(manual.size() + skips.size(), jdbc.queryForObject("SELECT count(*) FROM public.lesson_progress WHERE enrollment_id=? AND completed", Integer.class, enrollment));
            for (UUID l : manual) assertEquals(false, jdbc.queryForObject("SELECT mastery_skipped FROM public.lesson_progress WHERE enrollment_id=? AND lesson_id=? AND completed", Boolean.class, enrollment, l));
            UUID linear = topology.lessons().stream().map(com.codemastery.support.ScenarioLoader.LessonSpec::id)
                    .filter(l -> !skips.contains(l) && !manual.contains(l)).findFirst().orElse(null);
            int inserted = type == RecommendationType.REMEDIAL && !target.equals(linear) ? 1 : 0;
            assertEquals(divergence, skipRows.size() + inserted);
            JsonNode guidance = guidanceJson(course, bearer(user)).get("currentRecommendation");
            assertEquals(type.getCode(), guidance.get("type").asString());
            assertEquals(target.toString(), guidance.get("targetLessonId").asString());
            assertEquals(reason, guidance.get("reason").asString());
            System.out.printf("CT36 %s PASS skipped=%d inserted=%d divergence=%d type=%s target=%s reason=%s%n", name, skips.size(), inserted, divergence, type.getCode(), target, reason);
        }

        @ParameterizedTest @ValueSource(strings = {"P1", "P2", "P3", "P2-R"})
        void qa05Profiles(String name) throws Exception {
            int profile = name.equals("P2-R") ? 2 : Integer.parseInt(name.substring(1));
            var p = com.codemastery.support.ScenarioLoader.loadDefaultProfiles().get(profile - 1);
            boolean review = name.equals("P2-R");
            Set<UUID> manual = review ? p.discriminatingVariant().orElseThrow().completedLessonIds() : Set.of();
            for (UUID l : manual) as(p.learnerId(), Role.LEARNER, () -> learnerStates.complete(course, l));
            submit(p.learnerId(), p.placementQuizId(), q -> profile == 1 || profile == 2 && questionSkills.get(q) <= 7);
            assertStates(p.learnerId(), p.expected().masteryBySkill());
            JsonNode map = json(call(new Operation(HttpMethod.GET, "/api/courses/" + course + "/mastery-map", null),
                    bearer(p.learnerId())), 200);
            Map<UUID, String> visibleStates = new HashMap<>();
            map.get("skills").valueStream().forEach(node -> assertNull(visibleStates.put(
                    UUID.fromString(node.get("id").asString()), node.get("state").asString()), "Duplicate Mastery Map skill"));
            Map<UUID, String> expectedStates = new HashMap<>();
            p.expected().masteryBySkill().forEach((id, state) -> expectedStates.put(id, state.getCode()));
            assertEquals(expectedStates, visibleStates, "Full learner Mastery Map, including all Unknown skills");
            var expected = review ? p.discriminatingVariant().orElseThrow().expected() : p.expected();
            var next = expected.recommendations().getLast();
            assertRoute(p.learnerId(), p.enrollmentId(), expected.testOutLessonIds(), manual, next.type(), next.targetLessonId(), next.reason(), expected.divergence().total(), name);
            if (profile == 2) {
                String token = bearer(p.learnerId());
                for (int index : List.of(9, 10)) {
                    // A successful content read proves US-06 access despite the real prerequisite gaps.
                    json(call(new Operation(HttpMethod.GET, "/api/courses/" + course + "/lessons/" + p.lessons().get(index).id(), null), token), 200);
                }
            }
        }

        @ParameterizedTest @CsvSource({"G10,10,8,false", "G14,12,11,false", "G24,20,19,false",
                "G'10,10,8,true", "G'14,12,11,true", "G'24,20,19,true"})
        void qa05IntegratedGaps(String name, int weak, int prerequisite, boolean review) throws Exception {
            UUID target = topology.lessons().get(prerequisite - 1).id();
            Set<UUID> manual = review ? Set.of(target) : Set.of();
            if (review) as(learner, Role.LEARNER, () -> learnerStates.complete(course, target));
            submit(learner, fid("course/python/quiz/final-test"), q -> questionSkills.get(q) != weak && questionSkills.get(q) != prerequisite);
            Map<UUID,MasteryState> expected = new HashMap<>();
            for (int k = 1; k <= 20; k++) expected.put(topology.skills().get(k-1).id(), k == weak || k == prerequisite ? MasteryState.WEAK : MasteryState.MASTERED);
            assertStates(learner, expected);
            var skips = topology.lessons().stream().map(com.codemastery.support.ScenarioLoader.LessonSpec::id)
                    .filter(l -> !l.equals(target) && !l.equals(topology.lessons().get(weak - 1).id())).toList();
            String reason = "Review this lesson first: your skill \"" + topology.skills().get(weak - 1).name()
                    + "\" is Weak and its prerequisite \"" + topology.skills().get(prerequisite - 1).name() + "\" is not yet Mastered.";
            assertRoute(learner, topology.enrollmentId(), skips, manual, RecommendationType.REMEDIAL, target, reason, review ? 19 : 18, name);
            if (review) assertNotEquals(target, topology.lessons().get(weak - 1).id());
        }

        private UUID oneQuestionQuiz(int skill) {
            UUID question = fid(String.format(java.util.Locale.ROOT, "course/python/skill/S%02d/question/easy/1", skill));
            UUID quiz = as(instructor, Role.INSTRUCTOR, () -> quizService.create(course,
                    new QuizInput("QA05 one-question", "practice", 600, List.of(question))).id());
            // Publication is test setup, not a substitute for Attempt execution.
            jdbc.update("UPDATE public.quizzes SET publication_status='published' WHERE id=?", quiz);
            return quiz;
        }

        private UUID oneQuestionQuiz(int skill, UUID quiz) {
            UUID question = fid(String.format(java.util.Locale.ROOT, "course/python/skill/S%02d/question/easy/1", skill));
            // Fixed IDs belong only to this test fixture; submissions still use the production unit.
            jdbc.update("INSERT INTO public.quizzes (id,course_id,title,kind,time_limit_seconds,publication_status) "
                    + "VALUES (?,?,'QA05 one-question','practice',600,'published')", quiz, course);
            jdbc.update("INSERT INTO public.quiz_questions (id,quiz_id,question_id,position) VALUES (?,?,?,1)",
                    UUID.randomUUID(), quiz, question);
            return quiz;
        }

        @Test void qa05M01ThroughM10AndSimulatedGain() throws Exception {
            Instant t = Instant.parse("2026-12-01T08:00:00Z");
            int evidenceSecond = 0;
            // M08: real placement persists only S01-S10, S11-S20 stay absent/Unknown.
            var p2 = com.codemastery.support.ScenarioLoader.loadDefaultProfiles().get(1);
            UUID user = p2.learnerId();
            submit(user, p2.placementQuizId(), q -> questionSkills.get(q) <= 7, at(t.plusSeconds(evidenceSecond++)));
            assertStates(user, p2.expected().masteryBySkill());
            System.out.println("CT36 M08 PASS (only S01-S10 initialized)");
            var simulation = p2.learningGainSimulation().orElseThrow();
            List<Map<String,Object>> unchangedRows = jdbc.queryForList("SELECT xmin::text AS row_version, * FROM public.learner_skill_masteries WHERE user_id=? AND skill_id<>? ORDER BY skill_id", user, simulation.skillId());
            Map<UUID,String> before = new HashMap<>(masteryRows(user));
            var pre = submit(user, simulation.quizId(), q -> false, at(t.plusSeconds(evidenceSecond++))); // M02, all incorrect 0/6
            assertEquals(new BigDecimal("0.00"), pre.scorePercentage());
            assertEquals("weak", masteryRows(user).get(simulation.skillId()));
            before.remove(simulation.skillId());
            var unassessed = new HashMap<>(masteryRows(user)); unassessed.remove(simulation.skillId());
            assertEquals(before, unassessed, "M07 no changes to any unassessed persisted skill");
            var preHistory = committedHistory(p2.enrollmentId());
            for (UUID l : simulation.completedLessonIds()) as(user, Role.LEARNER, () -> learnerStates.complete(course, l));
            assertEquals(preHistory, committedHistory(p2.enrollmentId()), "Manual completion never appends or rewrites history");
            var post = submit(user, simulation.quizId(), q -> true, at(t.plusSeconds(evidenceSecond++))); // M01 all correct 6/6
            assertEquals(new BigDecimal("100.00"), post.scorePercentage());
            assertEquals("mastered", masteryRows(user).get(simulation.skillId()));
            var after = new HashMap<>(masteryRows(user)); after.remove(simulation.skillId());
            assertEquals(before, after, "Practice writes exactly its assessed skill");
            assertEquals(unchangedRows, jdbc.queryForList("SELECT xmin::text AS row_version, * FROM public.learner_skill_masteries WHERE user_id=? AND skill_id<>? ORDER BY skill_id", user, simulation.skillId()));
            var finalHistory = committedHistory(p2.enrollmentId());
            assertEquals(9, finalHistory.size(), "Placement run plus one new continue");
            assertEquals(preHistory.size() + 1, finalHistory.size(), "The post-test submission appends exactly one recommendation");
            assertEquals(preHistory, finalHistory.subList(1, finalHistory.size()), "All pre-submission history is preserved");
            assertEquals(RecommendationType.CONTINUE, finalHistory.getFirst().recommendationType());
            assertEquals(p2.lessons().get(8).id(), finalHistory.getFirst().lessonId());
            assertEquals("Continue with the next lesson in the course order.", finalHistory.getFirst().reason());
            JsonNode finalGuidance = guidanceJson(course, bearer(user)).get("currentRecommendation");
            assertEquals("continue", finalGuidance.get("type").asString());
            assertEquals(p2.lessons().get(8).id().toString(), finalGuidance.get("targetLessonId").asString());
            assertEquals("Continue with the next lesson in the course order.", finalGuidance.get("reason").asString());
            double preScore = pre.answers().stream().filter(a -> a.correct()).count() / (double) pre.answers().size();
            double postScore = post.answers().stream().filter(a -> a.correct()).count() / (double) post.answers().size();
            assertEquals(0.0, preScore); assertEquals(1.0, postScore); assertEquals(1.0, postScore - preScore);
            for (UUID l : simulation.completedLessonIds()) assertEquals(true, jdbc.queryForObject(
                    "SELECT completed FROM public.lesson_progress WHERE enrollment_id=? AND lesson_id=?", Boolean.class, p2.enrollmentId(), l));
            System.out.printf("CT36 learning-gain PASS pre=%s post=%s difference=%s; scripted pipeline only, no educational-effectiveness evidence%n", preScore, postScore, postScore - preScore);
            System.out.println("CT36 M01 PASS; M02 PASS; M07 PASS");

            // M03-M06: actual latest-per-skill selection across different sample sizes and repeated Attempts.
            UUID single = oneQuestionQuiz(1), skill = topology.skills().getFirst().id();
            var older = submit(user, practice(1), q -> true, at(t.plusSeconds(evidenceSecond++))); // exact older 6/6
            assertEquals("mastered", masteryRows(user).get(skill));
            var newer = submit(user, single, q -> false, at(t.plusSeconds(evidenceSecond++))); // exact newer 0/1, never pooled
            assertEquals(t.plusSeconds(3), older.submittedAt());
            assertEquals(t.plusSeconds(4), newer.submittedAt());
            assertEquals("weak", masteryRows(user).get(skill));
            System.out.println("CT36 M04 PASS; M06 PASS (older 6/6 replaced by newer 0/1)");
            for (boolean correct : List.of(true, false, true)) {
                Instant next = t.plusSeconds(evidenceSecond++);
                var result = submit(user, single, q -> correct, at(next));
                assertEquals(next, result.submittedAt(), "M05 evidence order is controlled independently of wall time");
                assertEquals(correct ? "mastered" : "weak", masteryRows(user).get(skill));
            }
            System.out.println("CT36 M03 PASS; M05 PASS (Mastered -> Weak -> Mastered)");
            // M09: smallest k for 1/2 <= k/6 < 4/5 is 3. Execute both sides of its lower boundary.
            for (int k : List.of(2, 3)) {
                Set<UUID> correct = Set.copyOf(members(practice(2)).subList(0, k));
                submit(user, practice(2), correct::contains, at(t.plusSeconds(evidenceSecond++)));
                assertEquals(k == 2 ? "weak" : "learning", masteryRows(user).get(topology.skills().get(1).id()));
            }
            System.out.println("CT36 M09 PASS k=3; N/A=none for recorded policy");
            // M10: real bank mutation, no new Attempt; preserve physical row versions, IDs and states exactly.
            List<Map<String,Object>> snapshot = jdbc.queryForList("SELECT xmin::text AS row_version, * FROM public.learner_skill_masteries WHERE user_id=? ORDER BY skill_id", user);
            int attemptsBefore = jdbc.queryForObject("SELECT count(*) FROM public.attempts WHERE user_id=?", Integer.class, user);
            int bankBefore = jdbc.queryForObject("SELECT count(*) FROM public.questions WHERE skill_id=?", Integer.class, skill);
            as(instructor, Role.INSTRUCTOR, () -> questionBank.create(course, new QuestionInput(skill,
                    "QA05 extra unused question", "true_false", "easy", List.of("True", "False"), List.of(true, false))));
            assertEquals(bankBefore + 1, jdbc.queryForObject("SELECT count(*) FROM public.questions WHERE skill_id=?", Integer.class, skill));
            assertEquals(snapshot, jdbc.queryForList("SELECT xmin::text AS row_version, * FROM public.learner_skill_masteries WHERE user_id=? ORDER BY skill_id", user));
            assertEquals(attemptsBefore, jdbc.queryForObject("SELECT count(*) FROM public.attempts WHERE user_id=?", Integer.class, user));
            System.out.println("CT36 M10 PASS (question added, no submission, row values and MVCC versions retained)");
        }

        @Test void qa05M07PreservesEveryUnassessedRowAndUnknownAbsence() {
            UUID learningQuiz = practice(11);
            Set<UUID> correct = Set.copyOf(members(learningQuiz).subList(0, 3));
            submit(learner, learningQuiz, correct::contains);
            submit(learner, practice(12), q -> true);
            submit(learner, practice(13), q -> false);
            assertEquals(Map.of(topology.skills().get(10).id(), "learning", topology.skills().get(11).id(), "mastered",
                    topology.skills().get(12).id(), "weak"), masteryRows(learner));
            UUID assessed = topology.skills().getFirst().id();
            var before = jdbc.queryForList("SELECT xmin::text AS row_version, * FROM public.learner_skill_masteries WHERE user_id=? AND skill_id<>? ORDER BY skill_id", learner, assessed);
            submit(learner, practice(1), q -> false);
            assertEquals(before, jdbc.queryForList("SELECT xmin::text AS row_version, * FROM public.learner_skill_masteries WHERE user_id=? AND skill_id<>? ORDER BY skill_id", learner, assessed));
            assertEquals(4, masteryRows(learner).size(), "All sixteen absent/Unknown rows stay absent");
            assertEquals("weak", masteryRows(learner).get(assessed));
            System.out.println("CT36 M07 PASS Learning/Mastered/Weak rows including identity and MVCC versions retained; Unknown absence preserved");
        }

        private com.codemastery.modules.assessment.application.service.AttemptService at(Instant now) {
            return new com.codemastery.modules.assessment.application.service.AttemptService(
                    context.getBean(com.codemastery.modules.assessment.domain.repository.AttemptRepository.class), quizRepository,
                    context.getBean(com.codemastery.modules.assessment.application.service.QuizGradingService.class),
                    context.getBean(com.codemastery.modules.course.application.service.CourseAccessService.class),
                    context.getBean(com.codemastery.modules.auth.application.service.UserAccountService.class), service, graph,
                    Clock.fixed(now, ZoneOffset.UTC), context);
        }

        @ParameterizedTest @ValueSource(strings = {"started_at", "quiz_id", "attempt_number", "attempt_number_correct", "quiz_before_attempt", "submitted_before_started", "quiz_id_winner_last"})
        void qa05M11ProductionTieBreakers(String tie) {
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            Instant t = Instant.parse("2026-12-01T08:00:00Z");
            UUID low = oneQuestionQuiz(1, UUID.fromString("10000000-0000-4000-8000-000000000351"));
            UUID high = oneQuestionQuiz(1, UUID.fromString("90000000-0000-4000-8000-000000000351"));
            assertTrue(low.toString().compareTo(high.toString()) < 0);
            assertTrue(low.compareTo(high) > 0, "Every M11 fixture must discriminate canonical text from signed UUID order");
            as(learner, Role.LEARNER, () -> {
                if (tie.startsWith("attempt_number")) {
                    boolean secondCorrect = tie.equals("attempt_number_correct");
                    var first = at(t).start(course, low).attempt();
                    at(t.plusSeconds(60)).submit(course, low, first.attemptId(), input(low, q -> !secondCorrect));
                    assertEquals(secondCorrect ? "weak" : "mastered", masteryRows(learner).get(topology.skills().getFirst().id()));
                    var second = at(t).start(course, low).attempt();
                    at(t.plusSeconds(60)).submit(course, low, second.attemptId(), input(low, q -> secondCorrect));
                    assertEquals(2, second.attemptNumber());
                } else if (tie.equals("submitted_before_started")) {
                    var winner = at(t).start(course, low).attempt();
                    var loser = at(t.plusSeconds(1)).start(course, high).attempt();
                    at(t.plusSeconds(59)).submit(course, high, loser.attemptId(), input(high, q -> true));
                    at(t.plusSeconds(60)).submit(course, low, winner.attemptId(), input(low, q -> false));
                } else if (tie.equals("quiz_id_winner_last")) {
                    var loser = at(t).start(course, low).attempt();
                    var winner = at(t).start(course, high).attempt();
                    at(t.plusSeconds(60)).submit(course, low, loser.attemptId(), input(low, q -> true));
                    assertEquals("mastered", masteryRows(learner).get(topology.skills().getFirst().id()));
                    at(t.plusSeconds(60)).submit(course, high, winner.attemptId(), input(high, q -> false));
                } else {
                    if (tie.equals("quiz_before_attempt")) {
                        var earlier = at(t.minusSeconds(2)).start(course, low).attempt();
                        at(t.minusSeconds(1)).submit(course, low, earlier.attemptId(), input(low, q -> true));
                    }
                    // Insert the winner first, then deliver a losing correct Attempt at the same submitted instant.
                    UUID winnerQuiz = tie.equals("started_at") ? low : high;
                    UUID loserQuiz = winnerQuiz.equals(low) ? high : low;
                    var winner = at(t.plusSeconds(tie.equals("started_at") ? 1 : 0)).start(course, winnerQuiz).attempt();
                    var loser = at(t).start(course, loserQuiz).attempt();
                    if (tie.equals("quiz_before_attempt")) {
                        assertEquals(high, winner.quizId()); assertEquals(1, winner.attemptNumber());
                        assertEquals(low, loser.quizId()); assertEquals(2, loser.attemptNumber());
                    }
                    at(t.plusSeconds(60)).submit(course, winnerQuiz, winner.attemptId(), input(winnerQuiz, q -> false));
                    assertEquals("weak", masteryRows(learner).get(topology.skills().getFirst().id()));
                    at(t.plusSeconds(60)).submit(course, loserQuiz, loser.attemptId(), input(loserQuiz, q -> true));
                }
                assertEquals(tie.equals("attempt_number_correct") ? "mastered" : "weak",
                        masteryRows(learner).get(topology.skills().getFirst().id()), "Production latest-evidence tuple " + tie);
                var tuples = jdbc.queryForList("SELECT submitted_at,started_at,quiz_id,attempt_number FROM public.attempts WHERE user_id=? ORDER BY submitted_at,started_at,quiz_id::text,attempt_number", learner);
                assertEquals(tie.equals("quiz_before_attempt") ? 3 : 2, tuples.size());
                var runnerUp = tuples.get(tuples.size() - 2);
                if (tie.equals("submitted_before_started")) {
                    assertTrue(((java.sql.Timestamp) runnerUp.get("submitted_at")).before((java.sql.Timestamp) tuples.getLast().get("submitted_at")));
                    assertTrue(((java.sql.Timestamp) runnerUp.get("started_at")).after((java.sql.Timestamp) tuples.getLast().get("started_at")));
                } else {
                    assertEquals(runnerUp.get("submitted_at"), tuples.getLast().get("submitted_at"));
                    if (!tie.equals("started_at")) assertEquals(runnerUp.get("started_at"), tuples.getLast().get("started_at"));
                }
                if (tie.equals("quiz_before_attempt")) {
                    assertEquals(low, runnerUp.get("quiz_id")); assertEquals(2, runnerUp.get("attempt_number"));
                    assertEquals(high, tuples.getLast().get("quiz_id")); assertEquals(1, tuples.getLast().get("attempt_number"));
                } else if (tie.startsWith("attempt_number")) {
                    assertEquals(low, runnerUp.get("quiz_id")); assertEquals(low, tuples.getLast().get("quiz_id"));
                    assertEquals(1, runnerUp.get("attempt_number")); assertEquals(2, tuples.getLast().get("attempt_number"));
                }
                assertEquals(1, masteryRows(learner).size(), "No unassessed writes");
                return null;
            });
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive(), "Real guard committed before readback");
            System.out.println("CT36 M11 PASS " + tie + " via production AttemptService and synchronous Adaptive subscriber");
        }
    }

}
