package com.codemastery.integration;

import com.codemastery.modules.adaptive.domain.model.MasteryState;

import com.codemastery.modules.course.application.service.LessonProgressService;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationService;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService;
import com.codemastery.modules.assessment.domain.repository.QuizRepository;
import com.codemastery.modules.auth.domain.model.Role;
import com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser;
import com.codemastery.modules.auth.infrastructure.security.JwtTokenProvider;
import com.codemastery.modules.course.application.service.CourseManagementService;
import com.codemastery.modules.assessment.application.service.QuestionBankService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.aop.support.AopUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.filter.DelegatingFilterProxy;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.LockSupport;
import java.util.function.Supplier;
import java.util.stream.Stream;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

/**
 * QA04 commit/rollback through real Assessment submission and expiry, synchronous QuizSubmittedEvent,
 * Adaptive mastery, CO15 participation and recommendation persistence on disposable PostgreSQL.
 *
 * <p>The Ad13QuizExecution fixture and its regression cases were consolidated from PR #321
 * (8d1637f9, squash a57597be), under ADR011 §24's test-placement continuation. Their original
 * contributor provenance is retained in Git history and the PR report. PR #299's participant
 * composition informed the independent visibility, progress-transition and rollback assertions;
 * principal tests now execute the production submission chain rather than reconstructing it.
 */
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class MasteryProgressTransactionIntegrationTest extends AbstractIntegrationTest {
    private static final UUID OWNER = id("owner"), OTHER = id("other"), LEARNER = id("learner"), ADMIN = id("admin");
    private static final UUID COURSE = id("course"), SECOND = id("second"), HIDDEN = id("hidden");
    private static final long WAIT_SECONDS = 20;
    // One controller deadline spans producer admission, contender startup and lock observation.
    private static final long COORDINATION_SECONDS = 3 * WAIT_SECONDS;
    private static final long WORKER_SECONDS = COORDINATION_SECONDS + WAIT_SECONDS;
    private static final long TRANSACTION_SECONDS = WORKER_SECONDS + WAIT_SECONDS;
    private static final String KEY = key();
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired JdbcTemplate jdbc;
    @Autowired DataSource dataSource;
    @Autowired PlatformTransactionManager transactions;
    @Autowired JwtTokenProvider tokens;
    @Autowired WebApplicationContext context;
    private final ExecutorService workers = Executors.newFixedThreadPool(4);
    private final List<Connection> held = new ArrayList<>();
    private MockMvc mvc;

    private static UUID id(String name) { return UUID.nameUUIDFromBytes(("qa04/" + name).getBytes(StandardCharsets.UTF_8)); }
    private static String key() { byte[] key = new byte[32]; new SecureRandom().nextBytes(key); return HexFormat.of().formatHex(key); }
    @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
        registry.add("JWT_SECRET", () -> KEY);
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
        releaseResources(
                () -> releaseResources(held.stream().flatMap(connection -> java.util.stream.Stream.<Runnable>of(
                        () -> { try { connection.rollback(); } catch (SQLException failure) { throw new IllegalStateException(failure); } },
                        () -> { try { connection.close(); } catch (SQLException failure) { throw new IllegalStateException(failure); } }
                )).toArray(Runnable[]::new)),
                () -> shutdownWorkers(workers, java.time.Duration.ofSeconds(WAIT_SECONDS)));
        held.clear();
    }

    private record Operation(HttpMethod method, String path, String body) { }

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

    private MvcResult call(Operation operation, String authorization) throws Exception {
        MockHttpServletRequestBuilder builder = request(operation.method(), java.net.URI.create(operation.path()));
        if (authorization != null) builder.header("Authorization", authorization);
        if (operation.body() != null) builder.contentType(MediaType.APPLICATION_JSON).content(operation.body());
        return mvc.perform(builder).andReturn();
    }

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

    private UUID skillRow(UUID course, String name) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.skills (id,course_id,name) VALUES (?,?,?)", id, course, name);
        return id;
    }

    private void edgeRow(UUID course, UUID skill, UUID prerequisite) {
        jdbc.update("INSERT INTO public.skill_prerequisites (id,course_id,skill_id,prerequisite_skill_id) VALUES (?,?,?,?)",
                UUID.randomUUID(), course, skill, prerequisite);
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

    private int backendPid(Connection connection) throws SQLException {
        try (var query = connection.createStatement(); var row = query.executeQuery("SELECT pg_backend_pid()")) {
            assertTrue(row.next()); return row.getInt(1);
        }
    }

    private record DatabaseWorker(int pid, Future<?> result) { }

    /** All bounds share one monotonic origin; later phases cannot restart the full budget. */
    private static final class Coordination implements AutoCloseable {
        private final java.util.function.LongSupplier clock;
        private final long started;
        private final CountDownLatch paused = new CountDownLatch(1), release = new CountDownLatch(1);

        Coordination() { this(System::nanoTime); }
        Coordination(java.util.function.LongSupplier clock) { this.clock = clock; started = clock.getAsLong(); }

        private long remaining(long seconds, long now) {
            long nanos = TimeUnit.SECONDS.toNanos(seconds) - (now - started);
            if (nanos <= 0) throw new IllegalStateException("coordination deadline expired");
            return nanos;
        }

        long phaseNanos() { return Math.min(TimeUnit.SECONDS.toNanos(WAIT_SECONDS), remaining(COORDINATION_SECONDS, clock.getAsLong())); }
        long holderNanos() { return remaining(WORKER_SECONDS, clock.getAsLong()); }
        private long phaseDeadline(long budget) {
            long now = clock.getAsLong();
            return now + Math.min(TimeUnit.SECONDS.toNanos(WAIT_SECONDS), remaining(budget, now));
        }
        private long phaseRemaining(long deadline, long budget) {
            long now = clock.getAsLong();
            return Math.min(deadline - now, remaining(budget, now));
        }
        void awaitRelease() {
            await(release, holderNanos());
            holderNanos(); // An already released latch cannot admit a holder at/after its deadline.
        }
        void pause() { paused.countDown(); awaitRelease(); }
        void complete(Future<?> result) throws Exception {
            long deadline = phaseDeadline(WORKER_SECONDS);
            try { result.get(phaseRemaining(deadline, WORKER_SECONDS), TimeUnit.NANOSECONDS); }
            catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); throw interrupted; }
            if (Thread.currentThread().isInterrupted()) throw new InterruptedException("completion interrupted");
            if (phaseRemaining(deadline, WORKER_SECONDS) <= 0) throw new IllegalStateException("coordination completion timed out");
        }
        @Override public void close() { release.countDown(); }
    }

    /** Surface failed/finished startup immediately, rather than losing its cause to a latch timeout. */
    private static void awaitSignal(CountDownLatch signal, Future<?> worker, Coordination ordering) throws Exception {
        long deadline = ordering.phaseDeadline(COORDINATION_SECONDS);
        while (signal.getCount() != 0) {
            if (worker.isDone()) {
                worker.get();
                fail("worker ended before its coordination signal");
            }
            long remaining = ordering.phaseRemaining(deadline, COORDINATION_SECONDS);
            if (remaining <= 0) throw new IllegalStateException("coordination signal timed out");
            try { signal.await(Math.min(remaining, TimeUnit.MILLISECONDS.toNanos(5)), TimeUnit.NANOSECONDS); }
            catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw interrupted;
            }
        }
        if (worker.isDone()) worker.get(); // Preserve a signaled worker's actual failure as well.
        if (Thread.currentThread().isInterrupted()) throw new InterruptedException("coordination signal interrupted");
        if (ordering.phaseRemaining(deadline, COORDINATION_SECONDS) <= 0)
            throw new IllegalStateException("coordination signal timed out");
    }

    /** Capture the physical session before entering the real producer, in its joined transaction. */
    private DatabaseWorker databaseWorker(Supplier<?> action) throws Exception {
        return databaseWorker(new Coordination(), action);
    }

    private DatabaseWorker databaseWorker(Coordination ordering, Supplier<?> action) throws Exception {
        var ready = new CountDownLatch(1);
        var pid = new java.util.concurrent.atomic.AtomicInteger();
        Future<?> result = workers.submit(() -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false)
                .execute(status -> {
                    jdbc.execute("SET LOCAL statement_timeout='" + TimeUnit.SECONDS.toMillis(WORKER_SECONDS) + "ms'");
                    pid.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                    ready.countDown();
                    return action.get();
                }));
        awaitSignal(ready, result, ordering);
        return new DatabaseWorker(pid.get(), result);
    }

    private record LockWait(int pid, String query, boolean waiting, List<Integer> blockers, boolean downstream) { }

    /** One observer statement: only the named sessions and their real PostgreSQL blockers count. */
    private Map<Integer, LockWait> lockWaits() {
        return jdbc.query("SELECT a.pid,a.query,a.wait_event_type='Lock',pg_blocking_pids(a.pid),"
                + "EXISTS(SELECT 1 FROM pg_locks l WHERE l.pid=a.pid AND l.granted "
                + "AND l.mode IN ('RowShareLock','RowExclusiveLock') AND l.relation <> 'public.courses'::regclass "
                + "AND l.relation IN (SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
                + "WHERE n.nspname='public' AND c.relkind IN ('r','p'))) "
                + "FROM pg_stat_activity a WHERE a.datname=current_database()", rows -> {
                    var result = new java.util.HashMap<Integer, LockWait>();
                    while (rows.next()) {
                        Integer[] blockers = (Integer[]) rows.getArray(4).getArray();
                        result.put(rows.getInt(1), new LockWait(rows.getInt(1), rows.getString(2), rows.getBoolean(3),
                                List.of(blockers), rows.getBoolean(5)));
                    }
                    return result;
                });
    }

    private boolean reachesHolder(int pid, int holder, Set<Integer> workers, Map<Integer, LockWait> snapshot,
            Set<Integer> visited, String lockSql) {
        if (pid == holder) return true;
        if (!workers.contains(pid) || !visited.add(pid)) return false;
        LockWait wait = snapshot.get(pid);
        if (wait == null || !wait.waiting() || wait.downstream() || !wait.query().equals(lockSql)
                || wait.blockers().isEmpty()) return false;
        // PostgreSQL may queue a tuple waiter behind another worker, rather than the original holder.
        return wait.blockers().stream().allMatch(blocker -> reachesHolder(blocker, holder, workers, snapshot,
                new java.util.HashSet<>(visited), lockSql));
    }

    private boolean waitingOn(int holder, String lockSql, DatabaseWorker... expected) {
        var snapshot = lockWaits();
        Set<Integer> pids = java.util.Arrays.stream(expected).map(DatabaseWorker::pid).collect(java.util.stream.Collectors.toSet());
        assertEquals(expected.length, pids.size(), "each worker must own a distinct physical session");
        assertFalse(pids.contains(holder));
        boolean chain = pids.stream().allMatch(pid -> reachesHolder(pid, holder, pids, snapshot, new java.util.HashSet<>(), lockSql));
        // Relation locks cannot distinguish earlier locks on another row of courses. The shared
        // lifecycle owns these fixture rows exclusively; conflicts conservatively reject admission,
        // without attributing arbitrary database locks to a particular worker.
        return chain && (!ROOT_LOCK_SQL.equals(lockSql) || controlledCourseRowsAvailable());
    }

    /** Only the two otherwise-uncontended non-root fixture Courses; never probe the held root. */
    private boolean controlledCourseRowsAvailable() {
        try (Connection probe = dataSource.getConnection()) {
            probe.setAutoCommit(false);
            try {
                try (var limits = probe.createStatement()) {
                    limits.execute("SET LOCAL statement_timeout='1000ms'");
                    limits.execute("SET LOCAL transaction_timeout='2000ms'");
                }
                try (var lock = probe.prepareStatement(
                        "SELECT id FROM public.courses WHERE id IN (?,?) ORDER BY id FOR UPDATE NOWAIT")) {
                    lock.setObject(1, SECOND); lock.setObject(2, HIDDEN);
                    try (var rows = lock.executeQuery()) {
                        var found = new java.util.HashSet<UUID>();
                        while (rows.next()) found.add(rows.getObject(1, UUID.class));
                        assertEquals(Set.of(SECOND, HIDDEN), found, "the controlled probe rows must exist");
                    }
                }
                return true;
            } catch (SQLException failure) {
                if ("55P03".equals(failure.getSQLState())) return false;
                throw failure;
            } finally { probe.rollback(); }
        } catch (SQLException failure) { throw new IllegalStateException("Course-row probe failed", failure); }
    }

    private static final String ROOT_LOCK_SQL = "SELECT id FROM public.courses WHERE id = $1 FOR UPDATE";

    private void awaitWaiters(int holder, String lockSql, DatabaseWorker... expected) {
        awaitWaiters(new Coordination(), holder, lockSql, expected);
    }

    private void awaitWaiters(Coordination ordering, int holder, String lockSql, DatabaseWorker... expected) {
        long deadline = ordering.phaseDeadline(COORDINATION_SECONDS);
        while (true) {
            for (var worker : expected) assertFalse(worker.result().isDone(), "worker ended before its lock boundary");
            boolean waiting = waitingOn(holder, lockSql, expected);
            if (Thread.currentThread().isInterrupted()) throw new IllegalStateException("lock observation interrupted");
            for (var worker : expected) assertFalse(worker.result().isDone(), "worker ended during lock observation");
            if (ordering.phaseRemaining(deadline, COORDINATION_SECONDS) <= 0)
                fail("Required physical workers did not reach " + lockSql + ": " + lockWaits());
            if (waiting) return;
            LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(5));
        }
    }

    private static void await(CountDownLatch latch, long nanos) {
        try {
            if (!latch.await(nanos, TimeUnit.NANOSECONDS)) throw new IllegalStateException("latch timed out");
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

    private JsonNode guidanceJson(UUID course, String token) throws Exception {
        var result = call(new Operation(HttpMethod.GET, "/api/courses/" + course + "/adaptive-guidance", null), token);
        assertEquals("no-store", result.getResponse().getHeader("Cache-Control"));
        return json(result, 200);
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

    // ---- AD13 #169 / AD10 #167: real QuizSubmittedEvent execution (ADR011 §§4, 5, 11, 16, 24). ----

    @java.lang.annotation.Target(java.lang.annotation.ElementType.METHOD)
    @java.lang.annotation.Retention(java.lang.annotation.RetentionPolicy.RUNTIME)
    @org.springframework.context.event.EventListener(com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.class)
    @interface QuizSubscriberProbe { }

    static class QuizSubscriberOracleProbe {
        @org.springframework.context.event.EventListener(classes = com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.class)
        public void explicit() { }
        @org.springframework.context.event.EventListener(com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.class)
        public void qualified() { }
        @QuizSubscriberProbe public void composed() { }
    }

    /** Test-scoped fault points of {@link Ad13QuizExecution}; production has no failure hook (ADR011 §16). */
    enum Ad13Fault { NONE, COVERAGE, PARTICIPATION, HISTORY, HISTORY_INSERT, MASTERY_WRITE, PAUSE }

    private static final UUID LEARNER2 = id("learner-2");
    private static volatile Ad13Fault ad13Fault = Ad13Fault.NONE;

    private static void ad13Trip(Ad13Fault point) {
        if (ad13Fault == point) throw new IllegalStateException("AD13 test-scoped fault at " + point);
    }

    private static List<Object> matchingListeners(org.springframework.context.ApplicationContext application, Object multicaster,
            org.springframework.context.ApplicationEvent event, org.springframework.core.ResolvableType eventType) {
        assertEquals(org.springframework.context.event.SimpleApplicationEventMulticaster.class, multicaster.getClass());
        assertNull(org.springframework.test.util.ReflectionTestUtils.getField(multicaster, "taskExecutor"));
        assertNull(org.springframework.test.util.ReflectionTestUtils.getField(multicaster, "errorHandler"));
        java.util.Collection<?> selected = org.springframework.test.util.ReflectionTestUtils.invokeMethod(multicaster,
                "getApplicationListeners", event, eventType);
        var result = new java.util.ArrayList<Object>();
        for (Object listener : selected) {
            if (listener.getClass() == org.springframework.security.context.DelegatingApplicationListener.class
                    && application.getBeansOfType(org.springframework.security.context.DelegatingApplicationListener.class)
                            .containsValue(listener)) {
                var delegates = (java.util.Collection<?>) org.springframework.test.util.ReflectionTestUtils
                        .getField(listener, "listeners");
                assertNotNull(delegates);
                for (Object delegate : delegates) {
                    var smart = (org.springframework.context.event.SmartApplicationListener) delegate;
                    assertFalse(smart.supportsEventType(event.getClass()) && smart.supportsSourceType(event.getSource().getClass()),
                            "Security infrastructure must not conceal a matching business subscriber: " + delegate);
                }
            } else result.add(listener);
        }
        return result;
    }

    private static void assertApprovedQuizSubscribers(org.springframework.context.ApplicationContext application, Object multicaster,
            org.springframework.context.ApplicationEvent event, org.springframework.core.ResolvableType type) throws NoSuchMethodException {
        var selected = matchingListeners(application, multicaster, event, type);
        assertEquals(2, selected.size(), selected::toString);
        assertQuizSubscriber(application, selected, "quizSubmittedEventListener",
                com.codemastery.modules.adaptive.application.listener.QuizSubmittedEventListener.class, false);
        assertQuizSubscriber(application, selected, "notificationEventListener",
                com.codemastery.modules.interaction.application.listener.NotificationEventListener.class, true);
    }

    private static void assertQuizSubscriber(org.springframework.context.ApplicationContext application, List<Object> selected, String beanName, Class<?> type,
            boolean afterCommit) throws NoSuchMethodException {
        var expected = type.getMethod("onQuizSubmitted",
                com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.class);
        var members = selected.stream().filter(listener -> beanName.equals(
                org.springframework.test.util.ReflectionTestUtils.getField(listener, "beanName"))).toList();
        assertEquals(1, members.size(), beanName);
        Object listener = members.getFirst();
        assertEquals(afterCommit
                ? org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter.class
                : org.springframework.context.event.ApplicationListenerMethodAdapter.class, listener.getClass());
        assertEquals(expected, org.springframework.test.util.ReflectionTestUtils.getField(listener, "targetMethod"));
        assertEquals(type, org.springframework.aop.support.AopUtils.getTargetClass(application.getBean(beanName)));
        assertFalse(org.springframework.core.annotation.AnnotatedElementUtils.hasAnnotation(expected,
                org.springframework.scheduling.annotation.Async.class));
        assertFalse(org.springframework.core.annotation.AnnotatedElementUtils.hasAnnotation(type,
                org.springframework.scheduling.annotation.Async.class));
        if (afterCommit) {
            var adapter = (org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter) listener;
            assertEquals(org.springframework.transaction.event.TransactionPhase.AFTER_COMMIT, adapter.getTransactionPhase());
            var annotation = org.springframework.core.annotation.AnnotatedElementUtils.findMergedAnnotation(expected,
                    org.springframework.transaction.event.TransactionalEventListener.class);
            assertNotNull(annotation); assertFalse(annotation.fallbackExecution());
            var attribute = new org.springframework.transaction.annotation.AnnotationTransactionAttributeSource()
                    .getTransactionAttribute(expected, type);
            assertNull(attribute, "admission must run before independent transaction acquisition");
            Object target = org.springframework.test.util.AopTestUtils.getUltimateTargetObject(application.getBean(beanName));
            var delivery = (TransactionTemplate) org.springframework.test.util.ReflectionTestUtils.getField(target, "deliveryTx");
            assertNotNull(delivery);
            assertEquals(TransactionDefinition.PROPAGATION_REQUIRES_NEW, delivery.getPropagationBehavior());
            assertFalse(delivery.isReadOnly());
            var manager = application.getBean(PlatformTransactionManager.class);
            assertSame(manager, delivery.getTransactionManager());
            var source = ((org.springframework.orm.jpa.JpaTransactionManager) manager).getDataSource();
            assertNotNull(source);
            try {
                assertSame(source.unwrap(com.zaxxer.hikari.HikariDataSource.class),
                        org.springframework.test.util.ReflectionTestUtils.getField(target, "pool"));
            } catch (java.sql.SQLException failure) { throw new AssertionError(failure); }
        } else {
            assertFalse(org.springframework.core.annotation.AnnotatedElementUtils.hasAnnotation(expected,
                    org.springframework.transaction.event.TransactionalEventListener.class));
            assertNull(new org.springframework.transaction.annotation.AnnotationTransactionAttributeSource()
                    .getTransactionAttribute(expected, type), "Adaptive must not introduce a transaction boundary");
        }
    }

    /** No test multicaster definition or spy: inspect the application's selected production wiring. */
    @org.junit.jupiter.api.Nested
    class ProductionQuizDispatch {
        private org.springframework.context.PayloadApplicationEvent<?> envelope() {
            var payload = new com.codemastery.modules.assessment.application.event.QuizSubmittedEvent(UUID.randomUUID(), LEARNER,
                    COURSE, UUID.randomUUID(), "practice", 1, Instant.EPOCH, Instant.EPOCH.plusSeconds(60), Instant.EPOCH.plusSeconds(1),
                    List.of(new com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.AnswerEvidence(
                            UUID.randomUUID(), 1, UUID.randomUUID(), true)));
            return new org.springframework.context.PayloadApplicationEvent<>(context, payload);
        }

        private Object multicaster() {
            assertEquals(0, context.getBeanNamesForType(QuizDispatchConfiguration.class).length,
                    "the companion context must not import the test multicaster definition");
            Object selected = context.getBean(org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME);
            assertFalse(org.mockito.Mockito.mockingDetails(selected).isMock(), "inspect actual application wiring without a spy");
            return selected;
        }

        @Test void applicationSelectedMulticasterHasOnlyTheApprovedSynchronousQuizSubscriptions() throws Exception {
            var event = envelope();
            assertApprovedQuizSubscribers(context, multicaster(), event, event.getResolvableType());
        }

        @ParameterizedTest @ValueSource(strings = {"executor", "errorHandler", "subscriber"})
        void productionWiringOracleRejectsDispatchConfigurationAndSubscriberMutations(String shape) throws Exception {
            var event = envelope();
            var bus = assertInstanceOf(org.springframework.context.event.SimpleApplicationEventMulticaster.class, multicaster());
            assertApprovedQuizSubscribers(context, bus, event, event.getResolvableType());
            org.springframework.context.ApplicationListener<org.springframework.context.ApplicationEvent> extra = ignored -> { };
            try {
                switch (shape) {
                    case "executor" -> bus.setTaskExecutor(Runnable::run);
                    case "errorHandler" -> bus.setErrorHandler(ignored -> { });
                    case "subscriber" -> bus.addApplicationListener(extra);
                    default -> throw new AssertionError(shape);
                }
                assertThrows(AssertionError.class, () -> assertApprovedQuizSubscribers(context, bus, event, event.getResolvableType()));
            } finally {
                bus.setTaskExecutor(null); bus.setErrorHandler(null); bus.removeApplicationListener(extra);
            }
            assertApprovedQuizSubscribers(context, bus, event, event.getResolvableType());
        }
    }

    @org.springframework.boot.test.context.TestConfiguration(proxyBeanMethods = false)
    static class QuizDispatchConfiguration {
        @org.springframework.context.annotation.Bean(name = org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME)
        org.springframework.context.event.SimpleApplicationEventMulticaster quizMulticaster(org.springframework.beans.factory.BeanFactory factory) {
            return new org.springframework.context.event.SimpleApplicationEventMulticaster(factory);
        }

        @org.springframework.context.annotation.Bean
        AssessmentClock assessmentClock() { return new AssessmentClock(); }

        @org.springframework.context.annotation.Bean
        @org.springframework.context.annotation.Primary
        com.codemastery.modules.assessment.application.service.AttemptService controlledAttempts(
                com.codemastery.modules.assessment.domain.repository.AttemptRepository attempts, QuizRepository quizzes,
                com.codemastery.modules.assessment.application.service.QuizGradingService grading,
                com.codemastery.modules.course.application.service.CourseAccessService access,
                com.codemastery.modules.auth.application.service.UserAccountService identities, CourseManagementService guard,
                SkillGraphService graph, AssessmentClock clock, org.springframework.context.ApplicationEventPublisher publisher) {
            return new com.codemastery.modules.assessment.application.service.AttemptService(
                    attempts, quizzes, grading, access, identities, guard, graph, clock, publisher);
        }
    }

    /** Defaults to the real wall clock; only coordinated cases pin assessment time, never deadlines. */
    static final class AssessmentClock extends Clock {
        private final Clock system = Clock.systemUTC();
        private volatile Clock delegate = system;
        void freeze() { delegate = Clock.fixed(Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS), ZoneOffset.UTC); }
        void advanceTo(Instant instant) {
            if (instant.isBefore(instant())) throw new IllegalArgumentException("assessment clock cannot regress");
            delegate = Clock.fixed(instant, ZoneOffset.UTC);
        }
        void reset() { delegate = system; }
        boolean frozen() { return delegate != system; }
        @Override public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return delegate.withZone(zone); }
        @Override public Instant instant() { return delegate.instant(); }
    }

    /**
     * AD13/AD10 B6-V01–V12 and CT25.init cases (ADR011 §16) on real PostgreSQL. Submissions run through the
     * production HTTP chain or {@code AttemptService} with explicit clocks for expiry, publish the real
     * {@code QuizSubmittedEvent} and reach Adaptive's in-transaction listener. Outcomes are read on
     * independent autocommit connections. Faults are test-scoped spy overrides that throw only while a
     * test selects them; barriers are latches and observed PostgreSQL lock waits, never sleeps.
     * This is author-side QA04/AD13/AD10 evidence; independent QA acceptance remains separate.
     */
    @org.junit.jupiter.api.Nested
    @org.springframework.context.annotation.Import(QuizDispatchConfiguration.class)
    class Ad13QuizExecution {
        private static final String POLICY =
                "{\"weak\":{\"numerator\":1,\"denominator\":2},\"mastered\":{\"numerator\":4,\"denominator\":5},\"minimumQuestionsPerSkill\":2}";

        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean(name = org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME)
        org.springframework.context.event.SimpleApplicationEventMulticaster publicationMulticaster;
        private record QuizPublication(org.springframework.context.PayloadApplicationEvent<?> envelope,
                org.springframework.core.ResolvableType type, List<Throwable> failures) { }
        private final List<QuizPublication> publications = new CopyOnWriteArrayList<>();
        // Run after all fixture teardown and worker termination, outside SharedCleanup's
        // method interceptor: ordinary publication assertions must not invalidate isolation.
        @org.junit.jupiter.api.extension.RegisterExtension
        final org.junit.jupiter.api.extension.AfterEachCallback publicationChecks = ignored -> assertPublications();

        @DynamicPropertySource static void settingsBudgetForHeldOrdering(DynamicPropertyRegistry registry) {
            // Controller <=60s; holder/completion <=80s from the same origin; transaction <=100s.
            // Settings keeps its production statement budget; only this fixture's transaction grows.
            registry.add("app.adaptive.settings.transaction-timeout-ms", () -> TimeUnit.SECONDS.toMillis(TRANSACTION_SECONDS));
        }

        @Autowired WebApplicationContext web;
        @Autowired org.springframework.context.ApplicationContext application;
        @Autowired com.codemastery.modules.assessment.application.service.AttemptService liveAttempts;
        @Autowired AssessmentClock assessmentClock;
        @Autowired com.codemastery.modules.assessment.domain.repository.AttemptRepository attemptRepository;
        @Autowired QuizRepository quizzes;
        @Autowired com.codemastery.modules.assessment.application.service.QuizGradingService grading;
        @Autowired com.codemastery.modules.course.application.service.CourseAccessService courseAccess;
        @Autowired com.codemastery.modules.auth.application.service.UserAccountService identities;
        @Autowired CourseManagementService courseGuard;
        @Autowired SkillGraphService skillGraph;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean QuestionBankService coverage;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean LessonProgressService participation;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean RecommendationService history;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.adaptive.domain.repository.LearnerSkillMasteryRepository masteryRows;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.adaptive.application.mastery.MasteryUpdateService masteryUpdate;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.adaptive.application.listener.QuizSubmittedEventListener quizListener;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.adaptive.domain.repository.PathRecommendationRepository historyRows;
        private final List<String> faultWitnesses = new java.util.concurrent.CopyOnWriteArrayList<>();
        private UUID executingAttempt;
        private Long publisherTransaction;
        private boolean expectCompletionAtFault;
        private String historyAttemptState;
        private String expectedCommittedState;
        private int retainedHistoryRows;
        private int plannedHistoryRows, appendedHistoryRows;
        private Coordination ad13Coordination;

        private MockMvc http;
        private String learner;
        private UUID l1, l2, l3, hidden, s1, s2, s3, q1a, q1b, q2a, q2b, practice, practiceS1, diagnostic, enrollment;

        @BeforeEach void ad13Fixtures() {
            assertFalse(assessmentClock.frozen(), "a previous test must restore the assessment clock");
            ad13Fault = Ad13Fault.NONE;
            http = webAppContextSetup(web).addFilters(new DelegatingFilterProxy("springSecurityFilterChain", web)).build();
            jdbc.update("INSERT INTO public.users (id,email,password_hash,display_name,role,account_status) "
                    + "VALUES (?,?,'not-a-login-fixture','AD13 learner','learner','active')", LEARNER2, LEARNER2 + "@example.test");
            jdbc.update("UPDATE public.courses SET adaptive_enabled = true, adaptive_settings = ?::jsonb WHERE id = ?", POLICY, COURSE);
            UUID chapter = chapter(COURSE, 1);
            l1 = lesson(chapter, 1); l2 = lesson(chapter, 2); l3 = lesson(chapter, 3); hidden = hiddenLesson(chapter, 4);
            s1 = skillRow(COURSE, "Variables"); s2 = skillRow(COURSE, "Loops"); s3 = skillRow(COURSE, "Functions");
            edgeRow(COURSE, s2, s1);
            edgeRow(COURSE, s3, s2);
            for (UUID[] pair : List.of(new UUID[] {l1, s1}, new UUID[] {l2, s2}, new UUID[] {l3, s3}, new UUID[] {hidden, s1})) {
                map(pair[0], pair[1]);
            }
            q1a = question(s1, "easy"); q1b = question(s1, "medium"); q2a = question(s2, "easy"); q2b = question(s2, "hard");
            question(s3, "easy"); question(s3, "medium");
            practice = practiceQuiz(COURSE, "Practice", "practice", "published", q1a, q1b, q2a, q2b);
            practiceS1 = practiceQuiz(COURSE, "Practice S1", "practice", "published", q1a, q1b);
            diagnostic = practiceQuiz(COURSE, "Diagnostic", "diagnostic", "published", q1a, q1b, q2a, q2b);
            enrollment = enroll(LEARNER, COURSE);
            learner = bearer(LEARNER);

            publications.clear();
            org.mockito.Mockito.doAnswer(call -> {
                org.springframework.context.ApplicationEvent event = call.getArgument(0);
                if (event instanceof org.springframework.context.PayloadApplicationEvent<?> envelope
                        && envelope.getPayload() instanceof com.codemastery.modules.assessment.application.event.QuizSubmittedEvent) {
                    var type = (org.springframework.core.ResolvableType) call.getArgument(1);
                    var publication = new QuizPublication(envelope, type, new CopyOnWriteArrayList<>());
                    publications.add(publication); // Every invocation retained; never overwrite equal/repeated payloads.
                    try {
                        org.junit.jupiter.api.Assertions.assertSame(application, envelope.getSource());
                        assertEquals(envelope.getResolvableType(), type);
                        assertApprovedQuizSubscribers(envelope, type);
                    } catch (RuntimeException | Error failure) { publication.failures().add(failure); }
                }
                // Preserve real multicast delivery, including controls which remove themselves.
                return call.callRealMethod();
            }).when(publicationMulticaster).multicastEvent(org.mockito.ArgumentMatchers.any(org.springframework.context.ApplicationEvent.class),
                    org.mockito.ArgumentMatchers.any(org.springframework.core.ResolvableType.class));
            faultWitnesses.clear();
            historyAttemptState = null;
            expectedCommittedState = null;
            org.mockito.Mockito.doAnswer(call -> {
                var event = (com.codemastery.modules.assessment.application.event.QuizSubmittedEvent) call.getArgument(0);
                assertTrue(publications.stream().anyMatch(publication -> publication.envelope().getPayload() == event),
                        "the real listener must receive the exact payload observed before dispatch");
                executingAttempt = event.attemptId();
                publisherTransaction = txid();
                return call.callRealMethod();
            }).when(spied(quizListener)).onQuizSubmitted(org.mockito.ArgumentMatchers.any());
            org.mockito.Mockito.doAnswer(call -> {
                if (ad13Fault == Ad13Fault.PAUSE) {
                    ad13Coordination.pause();
                }
                Object result = call.callRealMethod();
                if (ad13Fault == Ad13Fault.COVERAGE) {
                    assertEquals(COURSE, call.getArgument(0));
                    assertNotNull(result, "the real execution coverage read must return before injection");
                    witnessWrites(Ad13Fault.COVERAGE);
                }
                ad13Trip(Ad13Fault.COVERAGE);
                return result;
            }).when(spied(coverage)).readCoverageForExecution(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());
            org.mockito.Mockito.doAnswer(call -> {
                Object result = call.callRealMethod();
                if (ad13Fault == Ad13Fault.PARTICIPATION) witnessWrites(Ad13Fault.PARTICIPATION);
                ad13Trip(Ad13Fault.PARTICIPATION);
                return result;
            }).when(spied(participation)).applyMasterySkips(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any(),
                    org.mockito.ArgumentMatchers.any());
            org.mockito.Mockito.doAnswer(call -> {
                if (ad13Fault == Ad13Fault.HISTORY_INSERT) {
                    assertEquals(enrollment, call.getArgument(0));
                    plannedHistoryRows = ((List<?>) call.getArgument(2)).size();
                    appendedHistoryRows = 0;
                }
                Object result = call.callRealMethod();
                if (ad13Fault == Ad13Fault.HISTORY) {
                    witnessWrites(Ad13Fault.HISTORY);
                    historyAttemptState = attemptState(executingAttempt);
                }
                if (expectedCommittedState != null) {
                    witnessWrites(Ad13Fault.HISTORY);
                    assertEquals(expectedCommittedState, committedState(executingAttempt),
                            "a separate transaction must still see the complete pre-submission state");
                }
                ad13Trip(Ad13Fault.HISTORY);
                return result;
            }).when(spied(history)).appendSelected(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any(),
                    org.mockito.ArgumentMatchers.any());
            org.mockito.Mockito.doAnswer(call -> {
                Object result = call.callRealMethod();
                if (ad13Fault == Ad13Fault.HISTORY_INSERT) {
                    appendedHistoryRows++;
                    var row = (com.codemastery.modules.adaptive.domain.model.PathRecommendation) call.getArgument(0);
                    assertEquals(enrollment, row.enrollmentId());
                    assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM public.path_recommendations WHERE id=? "
                            + "AND enrollment_id=? AND lesson_id=? AND recommendation_type=? AND reason=? AND recommended_at=?",
                            Integer.class, row.id(), enrollment, row.lessonId(), row.recommendationType().getCode(), row.reason(),
                            OffsetDateTime.ofInstant(row.recommendedAt(), ZoneOffset.UTC)));
                    assertEquals(1, appendedHistoryRows, "fault must follow the first real INSERT");
                    assertTrue(appendedHistoryRows < plannedHistoryRows, "the append loop must still be incomplete");
                    assertEquals(retainedHistoryRows + 1, count("SELECT count(*) FROM public.path_recommendations WHERE enrollment_id=?", enrollment));
                    witnessWrites(Ad13Fault.HISTORY_INSERT);
                }
                ad13Trip(Ad13Fault.HISTORY_INSERT);
                return result;
            }).when(spied(historyRows)).append(org.mockito.ArgumentMatchers.any());
            org.mockito.Mockito.doAnswer(call -> {
                Object result = call.callRealMethod();
                assertEquals(((MasteryState) call.getArgument(2)).name().toLowerCase(java.util.Locale.ROOT),
                        jdbc.queryForObject("SELECT state FROM public.learner_skill_masteries WHERE user_id=? AND skill_id=?",
                                String.class, call.getArgument(0), call.getArgument(1)), "the real mastery upsert must have executed");
                if (ad13Fault == Ad13Fault.MASTERY_WRITE) witnessWrites(Ad13Fault.MASTERY_WRITE);
                ad13Trip(Ad13Fault.MASTERY_WRITE);
                return result;
            }).when(spied(masteryRows)).storeState(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any(),
                    org.mockito.ArgumentMatchers.any());
        }

        @AfterEach void ad13Cleanup() {
            cleanupAd13Fixtures();
        }

        private void assertPublications() {
            org.junit.jupiter.api.Assertions.assertAll("Quiz publication witnesses", publications.stream()
                    .flatMap(publication -> publication.failures().stream())
                    .map(failure -> (org.junit.jupiter.api.function.Executable) () -> { throw failure; }));
        }

        private int publicationsBeforeRepeat(UUID attempt) {
            assertFalse(publications.isEmpty(), "the initial producer must publish its quiz event");
            var payload = (com.codemastery.modules.assessment.application.event.QuizSubmittedEvent)
                    publications.getLast().envelope().getPayload();
            assertEquals(attempt, payload.attemptId(), "the initial publication must identify the actual Attempt");
            return publications.size();
        }

        private void assertRepeatedState(UUID attempt, String before, int events) {
            assertEquals(before, committedState(attempt), "repeat processing must preserve every committed row and timestamp");
            assertEquals(events, publications.size(), "repeat processing must publish no quiz event, regardless of Attempt identity");
        }

        private void cleanupAd13Fixtures() {
            ad13Fault = Ad13Fault.NONE;
            if (ad13Coordination != null) ad13Coordination.close();
            // Nested @AfterEach precedes enclosing cleanup: retire all workers and release their
            // outer-owned JDBC blockers before touching any shared fixture, including LEARNER2.
            releaseExecutionResources();
            assessmentClock.reset(); // Only after worker termination; no other case inherits frozen time.
            requireSharedPostgresqlIsolation();
            String learnerAttempts = "(SELECT id FROM public.attempts WHERE user_id = ?)";
            jdbc.update("DELETE FROM public.attempt_answers WHERE attempt_id IN " + learnerAttempts, LEARNER2);
            jdbc.update("DELETE FROM public.attempts WHERE user_id = ?", LEARNER2);
            jdbc.update("DELETE FROM public.notifications WHERE user_id = ?", LEARNER2);
            jdbc.update("DELETE FROM public.learner_skill_masteries WHERE user_id = ?", LEARNER2);
            jdbc.update("DELETE FROM public.path_recommendations WHERE enrollment_id IN (SELECT id FROM public.enrollments WHERE user_id = ?)", LEARNER2);
            jdbc.update("DELETE FROM public.lesson_progress WHERE enrollment_id IN (SELECT id FROM public.enrollments WHERE user_id = ?)", LEARNER2);
            jdbc.update("DELETE FROM public.enrollments WHERE user_id = ?", LEARNER2);
            jdbc.update("DELETE FROM public.refresh_sessions WHERE user_id = ?", LEARNER2);
            jdbc.update("DELETE FROM public.users WHERE id = ?", LEARNER2);
        }

        // B6-V01, US-07, AD13 acceptance 1: one commit of result, mastery, test-out progress and history.
        @Test void v01ManualSubmitCommitsResultMasteryProgressAndHistoryTogetherAndReadsReflectIt() throws Exception {
            UUID attempt = start(practice, learner);
            JsonNode result = json(submit(practice, attempt, learner, answers(practiceQuestions(), true, true, true, true)), 200);
            assertEquals(100.0, result.get("scorePercentage").asDouble());

            assertEquals("100.00/true/RRRR/graded", attemptState(attempt));
            assertEquals("Loops=mastered,Variables=mastered", masteries(LEARNER));
            assertEquals("Lesson 1:true/true,Lesson 2:true/true", progress(enrollment));
            assertEquals("continue@Lesson 3,skip@Lesson 1,skip@Lesson 2|1", recommendations(enrollment));
            assertEquals(List.of("Tested out: you have mastered every skill in this lesson (\"Variables\").",
                    "Tested out: you have mastered every skill in this lesson (\"Loops\").",
                    "Continue with the next lesson in the course order."), reasons(enrollment));
            assertEquals("active", jdbc.queryForObject("SELECT status FROM public.enrollments WHERE id = ?", String.class, enrollment));
            // The valid hidden mapping was proved and stayed invisible.
            assertEquals(0, count("SELECT count(*) FROM public.path_recommendations WHERE lesson_id = ?", hidden)
                    + count("SELECT count(*) FROM public.lesson_progress WHERE lesson_id = ?", hidden));

            JsonNode map = json(call(new Operation(HttpMethod.GET, "/api/courses/" + COURSE + "/mastery-map", null), learner), 200);
            assertEquals(Map.of(s1.toString(), "mastered", s2.toString(), "mastered", s3.toString(), "unknown"), states(map));
            JsonNode guidance = guidanceJson(COURSE, learner);
            assertEquals("continue", guidance.get("currentRecommendation").get("type").asString());
            assertEquals(l3.toString(), guidance.get("currentRecommendation").get("targetLessonId").asString());
            assertFalse(guidance.get("placementOffered").asBoolean());
        }

        // B6-V02: a fault after mastery writes, inside Course participation or in history insertion commits nothing.
        @ParameterizedTest @CsvSource({"MASTERY_WRITE,practice", "COVERAGE,practice", "PARTICIPATION,practice", "HISTORY_INSERT,practice", "HISTORY,practice",
                "MASTERY_WRITE,diagnostic", "COVERAGE,diagnostic", "PARTICIPATION,diagnostic", "HISTORY_INSERT,diagnostic", "HISTORY,diagnostic"})
        void v02AnyParticipantFaultRollsBackTheWholeSubmissionAndADeliberateResubmitCommitsOnce(
                Ad13Fault point, String kind) throws Exception {
            UUID quiz = kind.equals("diagnostic") ? diagnostic : practice;
            UUID attempt = start(quiz, learner);
            String saved = answers(practiceQuestions(), true, true, true, true);
            save(quiz, attempt, learner, saved);
            String before = committedState(attempt);
            ad13Fault = point;
            assertProblem(submit(quiz, attempt, learner, saved), 500, null);

            assertEquals(List.of(point.name()), faultWitnesses, "the requested post-write stage must actually execute");
            assertEquals(before, committedState(attempt));
            assertEquals("-/false/RRRR/ungraded", attemptState(attempt));
            assertEquals("", masteries(LEARNER));
            assertEquals("", progress(enrollment));
            assertEquals("|0", recommendations(enrollment));

            ad13Fault = Ad13Fault.NONE;
            json(submit(quiz, attempt, learner, saved), 200);
            assertEquals("Loops=mastered,Variables=mastered", masteries(LEARNER));
            assertEquals("Lesson 1:true/true,Lesson 2:true/true", progress(enrollment));
            assertEquals("continue@Lesson 3,skip@Lesson 1,skip@Lesson 2|1", recommendations(enrollment));
        }

        // B6-V03: scheduler finalization uses the same unit; a deterministic fault blocks only its Course.
        @Test void v03SchedulerRetriesADeterministicFailureAndCommitsExactlyOnceAfterTheFix() throws Exception {
            UUID attempt = start(practice, learner);
            save(practice, attempt, learner, answers(practiceQuestions(), true, true, true, true));
            UUID other = otherCourseAttempt();
            Instant after = expiresAt(attempt).isAfter(expiresAt(other)) ? expiresAt(attempt) : expiresAt(other);
            var scheduler = new com.codemastery.modules.assessment.application.scheduler.AttemptAutoSubmitScheduler(
                    attemptRepository, at(after.plusSeconds(1)), 1000, 10, Clock.fixed(after.plusSeconds(1), ZoneOffset.UTC));

            String before = committedState(attempt);
            ad13Fault = Ad13Fault.COVERAGE;
            scheduler.runPass();
            assertEquals(List.of("COVERAGE"), faultWitnesses);
            assertEquals(before, committedState(attempt));
            assertEquals("true", submitted(other), "another Course's candidate commits");
            scheduler.runPass();
            assertEquals(List.of("COVERAGE", "COVERAGE"), faultWitnesses);
            assertEquals(before, committedState(attempt));
            assertEquals("-/false/RRRR/ungraded", attemptState(attempt));
            assertEquals("", masteries(LEARNER));
            assertEquals("|0", recommendations(enrollment));

            ad13Fault = Ad13Fault.NONE; // the simulated released fix
            scheduler.runPass();
            assertEquals("100.00/true/RRRR/graded", attemptState(attempt));
            assertExpiryAndCorrectness(attempt, List.of(true, true, true, true));
            assertEquals(Boolean.TRUE, jdbc.queryForObject(
                    "SELECT submitted_at = expires_at FROM public.attempts WHERE id = ?", Boolean.class, attempt));
            assertEquals("Loops=mastered,Variables=mastered", masteries(LEARNER));
            assertEquals("continue@Lesson 3,skip@Lesson 1,skip@Lesson 2|1", recommendations(enrollment));
            String completed = committedState(attempt);
            int publications = publicationsBeforeRepeat(attempt);
            scheduler.runPass();
            assertRepeatedState(attempt, completed, publications);
        }

        // B6-V04: duplicates publish nothing; exactly the approved subscriber set exists in the live context.
        @Test void v04DuplicateSubmitAndRepeatedFinalizeAddNothingAndBothApprovedListenersSubscribe() throws Exception {
            org.mockito.Mockito.clearInvocations(spied(quizListener));
            UUID attempt = start(practice, learner);
            String all = answers(practiceQuestions(), true, true, true, true);
            json(submit(practice, attempt, learner, all), 200);
            String before = committedState(attempt);
            int publications = publicationsBeforeRepeat(attempt);
            json(submit(practice, attempt, learner, answers(practiceQuestions(), false, false, false, false)), 200);
            at(expiresAt(attempt).plusSeconds(1)).finalizeExpired(attempt);
            assertRepeatedState(attempt, before, publications);
            assertEquals("100.00/true/RRRR/graded", attemptState(attempt));

            org.mockito.Mockito.verify(spied(quizListener), org.mockito.Mockito.times(1)).onQuizSubmitted(
                    org.mockito.ArgumentMatchers.any());
            UUID expiring = start(practice, learner);
            at(expiresAt(expiring).plusSeconds(1)).finalizeExpired(expiring);
            String expiredState = committedState(expiring);
            int expiryPublications = publicationsBeforeRepeat(expiring);
            at(expiresAt(expiring).plusSeconds(1)).finalizeExpired(expiring);
            assertRepeatedState(expiring, expiredState, expiryPublications);
            org.mockito.Mockito.verify(spied(quizListener), org.mockito.Mockito.times(2)).onQuizSubmitted(
                    org.mockito.ArgumentMatchers.any());
            var graded = new com.codemastery.modules.assessment.application.event.AssignmentGradedEvent(UUID.randomUUID(),
                    UUID.randomUUID(), COURSE, null, LEARNER, "Project", true, false, Instant.EPOCH);
            assertFalse(matchingListeners(graded).toString().contains("QuizSubmittedEventListener"),
                    "manual assignment grading never reaches the Adaptive listener");
        }

        // B6-V05: an overdue older Attempt finalized after a newer submission cannot regress mastery.
        @Test void v05LateFinalizationOfAnOlderAttemptCannotRegressNewerMastery() {
            Instant t0 = Instant.now().minus(java.time.Duration.ofHours(2)).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
            UUID older = as(LEARNER, Role.LEARNER, () -> at(t0).start(COURSE, practiceS1).attempt().attemptId());
            as(LEARNER, Role.LEARNER, () -> at(t0.plusSeconds(5)).saveAnswers(COURSE, practiceS1, older, input(List.of(q1a, q1b), false, false)));
            UUID newer = as(LEARNER, Role.LEARNER, () -> at(t0.plusSeconds(120)).start(COURSE, practice).attempt().attemptId());
            as(LEARNER, Role.LEARNER, () -> at(t0.plusSeconds(130)).submit(COURSE, practice, newer,
                    input(practiceQuestions(), true, true, true, true)));
            String afterNewer = committedAdaptiveState();
            assertEquals("Loops=mastered,Variables=mastered", masteries(LEARNER));

            at(t0.plusSeconds(200)).finalizeExpired(older);

            assertEquals("0.00/true/WW/graded", attemptState(older));
            assertEquals("Loops=mastered,Variables=mastered", masteries(LEARNER));
            assertEquals(afterNewer, committedAdaptiveState(), "older evidence cannot rewrite any Adaptive/Course state");
        }

        // B6-V06/R10, V07: valid-policy disabled, not ready or LEFT -> mastery only; null policy -> nothing.
        @ParameterizedTest @CsvSource({"disabled,practice", "lowCoverage,practice", "unmappedPublished,practice",
                "nullPolicy,practice", "disabled,diagnostic", "lowCoverage,diagnostic", "unmappedPublished,diagnostic",
                "nullPolicy,diagnostic"})
        void v06DisabledNotReadyOrUnconfiguredCoursesProduceOnlyTheirApprovedEffects(String mode, String kind)
                throws Exception {
            UUID quiz = kind.equals("diagnostic") ? diagnostic : practice;
            switch (mode) {
                case "disabled" -> jdbc.update("UPDATE public.courses SET adaptive_enabled = false WHERE id = ?", COURSE);
                case "lowCoverage" -> jdbc.update("DELETE FROM public.questions WHERE skill_id = ? AND difficulty = 'medium'", s3);
                case "unmappedPublished" -> lesson(jdbc.queryForObject(
                        "SELECT chapter_id FROM public.lessons WHERE id = ?", UUID.class, l1), 5);
                default -> jdbc.update("UPDATE public.courses SET adaptive_enabled = false, adaptive_settings = NULL WHERE id = ?", COURSE);
            }
            org.mockito.Mockito.clearInvocations(spied(coverage), spied(participation));
            UUID attempt = start(quiz, learner);
            json(submit(quiz, attempt, learner, answers(practiceQuestions(), true, true, true, true)), 200);

            assertEquals("100.00/true/RRRR/graded", attemptState(attempt));
            assertEquals(mode.equals("nullPolicy") ? "" : "Loops=mastered,Variables=mastered", masteries(LEARNER));
            assertEquals("", progress(enrollment));
            assertEquals("|0", recommendations(enrollment));
            if (mode.equals("disabled") || mode.equals("nullPolicy")) {
                // A disabled Course runs no readiness, ancestry or coverage code.
                org.mockito.Mockito.verify(spied(coverage), org.mockito.Mockito.never()).readCoverageForExecution(
                        org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());
                org.mockito.Mockito.verify(spied(participation), org.mockito.Mockito.never()).requireExecutionMappedLessonsInCourse(
                        org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());
            }
        }

        @ParameterizedTest @ValueSource(strings = {"left", "none"})
        void v07NonJoinedLearnerFinalizedAfterLeavingGetsMasteryOnly(String membership) throws Exception {
            UUID attempt = start(practice, learner);
            save(practice, attempt, learner, answers(practiceQuestions(), true, true, false, false));
            if (membership.equals("left")) {
                assertEquals(200, call(new Operation(HttpMethod.DELETE, "/api/courses/" + COURSE + "/membership", null), learner)
                        .getResponse().getStatus());
            } else {
                // Fixture an absent membership; no application deletion or repair operation is introduced.
                jdbc.update("DELETE FROM public.enrollments WHERE id = ?", enrollment);
            }
            at(expiresAt(attempt).plusSeconds(1)).finalizeExpired(attempt);
            assertEquals("50.00/true/RRWW/graded", attemptState(attempt));
            assertEquals(Boolean.TRUE, jdbc.queryForObject("SELECT submitted_at = expires_at FROM public.attempts WHERE id = ?",
                    Boolean.class, attempt));
            assertEquals("Loops=weak,Variables=mastered", masteries(LEARNER));
            assertEquals("", progress(enrollment));
            assertEquals("|0", recommendations(enrollment));
        }

        // B6-V08: same-Course submissions serialize on the root; a threshold edit after history is refused.
        @Test void v08ConcurrentSameCourseSubmissionsSerializeOnTheRootAndFreezeThresholds() throws Exception {
            assessmentClock.freeze();
            UUID second = enroll(LEARNER2, COURSE);
            String learner2 = bearer(LEARNER2);
            UUID first = start(practice, learner), other = start(practice, learner2);
            var all = input(practiceQuestions(), true, true, true, true);
            Connection holder = holdRootElsewhere(COURSE);
            try (var ordering = new Coordination()) {
                var a = databaseWorker(ordering, () -> as(LEARNER, Role.LEARNER, () -> liveAttempts.submit(COURSE, practice, first, all)));
                var b = databaseWorker(ordering, () -> as(LEARNER2, Role.LEARNER, () -> liveAttempts.submit(COURSE, practice, other, all)));
                try {
                    awaitWaiters(ordering, backendPid(holder), ROOT_LOCK_SQL, a, b);
                    assertEquals("", masteries(LEARNER) + masteries(LEARNER2));
                } finally { holder.rollback(); }
                ordering.complete(a.result());
                ordering.complete(b.result());
            } finally { holder.rollback(); }
            assertEquals("Loops=mastered,Variables=mastered", masteries(LEARNER));
            assertEquals("Loops=mastered,Variables=mastered", masteries(LEARNER2));
            assertEquals("continue@Lesson 3,skip@Lesson 1,skip@Lesson 2|1", recommendations(enrollment));
            assertEquals("continue@Lesson 3,skip@Lesson 1,skip@Lesson 2|1", recommendations(second));

            String path = "/api/courses/" + COURSE + "/adaptive-settings", owner = bearer(OWNER);
            String tag = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
            assertProblem(putSettings(path, owner, settingsBody(true, 1, 3, 4, 5, 2), tag, null), 409,
                    "Adaptive thresholds cannot be changed after attempts have been submitted.");
        }

        @ParameterizedTest @ValueSource(strings = {"unrelated", "quizFirst", "attemptFirst", "quizHeldBeforeRoot", "attemptHeldBeforeRoot", "lessonHeldBeforeRoot", "questionHeldBeforeRoot"})
        void v08RootBarrierRejectsUnrelatedAndDownstreamLockWaits(String shape) throws Exception {
            UUID attempt = start(practice, learner);
            Connection holder = holdRootElsewhere(COURSE);
            Connection otherHolder = holdRootElsewhere(SECOND);
            String downstream = shape.startsWith("quiz") ? "quizzes" : shape.startsWith("lesson") ? "lessons" : shape.startsWith("question") ? "questions" : "attempts";
            UUID row = shape.startsWith("quiz") ? practice : shape.startsWith("lesson") ? l1 : shape.startsWith("question") ? q1a : attempt;
            if (!shape.equals("unrelated") && !shape.contains("Held")) {
                try (var lock = otherHolder.prepareStatement("SELECT id FROM public." + downstream + " WHERE id=? FOR UPDATE")) {
                    lock.setObject(1, row); lock.executeQuery().close();
                }
            }
            var wrong = databaseWorker(() -> {
                if (!shape.equals("unrelated")) jdbc.queryForList("SELECT id FROM public." + downstream + " WHERE id = ? FOR UPDATE", UUID.class, row);
                return jdbc.queryForList("SELECT id FROM public.courses WHERE id = ? FOR UPDATE", UUID.class,
                        shape.equals("unrelated") ? SECOND : COURSE);
            });
            try {
                long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(WAIT_SECONDS);
                while (true) {
                    LockWait wait = lockWaits().get(wrong.pid());
                    int blocker = backendPid(shape.contains("Held") ? holder : otherHolder);
                    if (wait != null && wait.waiting() && wait.blockers().contains(blocker)) break;
                    if (System.nanoTime() > deadline) fail("negative control did not reach its intended wrong lock");
                    assertFalse(wrong.result().isDone());
                    LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(5));
                }
                assertFalse(waitingOn(backendPid(holder), ROOT_LOCK_SQL, wrong),
                        "a global lock count would accept this, but the Course-root oracle must reject " + shape);
            } finally { holder.rollback(); otherHolder.rollback(); }
            wrong.result().get(WAIT_SECONDS, TimeUnit.SECONDS);
        }

        @Test void v08RootBarrierRejectsTwoLessonWaitersThatSatisfyTheOldGlobalCount() throws Exception {
            Connection root = holdRootElsewhere(COURSE);
            Connection lessonHolder = holdRootElsewhere(SECOND);
            try (var lock = lessonHolder.prepareStatement("SELECT id FROM public.lessons WHERE id IN (?,?) FOR UPDATE")) {
                lock.setObject(1, l1); lock.setObject(2, l2); lock.executeQuery().close();
            }
            var a = databaseWorker(() -> jdbc.queryForList("SELECT id FROM public.lessons WHERE id = ? FOR UPDATE", UUID.class, l1));
            var b = databaseWorker(() -> jdbc.queryForList("SELECT id FROM public.lessons WHERE id = ? FOR UPDATE", UUID.class, l2));
            try {
                long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(WAIT_SECONDS);
                while (true) {
                    var snapshot = lockWaits();
                    boolean both = true;
                    for (var worker : List.of(a, b)) {
                        LockWait wait = snapshot.get(worker.pid());
                        both &= wait != null && wait.waiting()
                                && wait.query().equals("SELECT id FROM public.lessons WHERE id = $1 FOR UPDATE")
                                && wait.blockers().equals(List.of(backendPid(lessonHolder)));
                        assertFalse(worker.result().isDone());
                    }
                    if (both) break;
                    if (System.nanoTime() > deadline) fail("both control workers must really wait on their Lesson rows");
                    LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(5));
                }
                assertTrue(jdbc.queryForObject("SELECT count(*)>=2 FROM pg_stat_activity WHERE datname=current_database() "
                        + "AND wait_event_type='Lock'", Boolean.class), "the original database-wide barrier would accept this schedule");
                assertFalse(waitingOn(backendPid(root), ROOT_LOCK_SQL, a, b),
                        "two real Lesson waits cannot qualify as Course-root submission contention");
            } finally { root.rollback(); lessonHolder.rollback(); }
            a.result().get(WAIT_SECONDS, TimeUnit.SECONDS);
            b.result().get(WAIT_SECONDS, TimeUnit.SECONDS);
        }

        // Existing QA03 AD08 tests own both history/configuration guard orders. This real chain
        // additionally proves the winning policy changes classification and resulting routing.
        @ParameterizedTest @ValueSource(booleans = {true, false})
        void v08ThresholdWinnerControlsProductionClassificationProgressAndRecommendations(boolean editFirst) throws Exception {
            assessmentClock.freeze();
            UUID attempt = start(practice, learner);
            progressRow(l3, true); // test-out of L1/L2 now observably completes the Enrollment.
            String path = "/api/courses/" + COURSE + "/adaptive-settings", owner = bearer(OWNER);
            String tag = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
            var half = input(practiceQuestions(), true, false, true, false);
            try (var ordering = new Coordination()) {
                ad13Coordination = ordering;
                DatabaseWorker producer;
                if (editFirst) {
                    producer = databaseWorker(ordering, () -> as(OWNER, Role.INSTRUCTOR, () -> courseGuard.tryWithCourseConfigurationWrite(COURSE, () -> {
                        try { json(putSettings(path, owner, settingsBody(true, 1, 4, 1, 2, 2), tag, null), 200); }
                        catch (Exception failure) { throw new AssertionError(failure); }
                        assertEquals(TRANSACTION_SECONDS + "s", jdbc.queryForObject(
                                "SELECT current_setting('transaction_timeout')", String.class));
                        ordering.pause(); return null;
                    })));
                    awaitSignal(ordering.paused, producer.result(), ordering);
                    var submission = databaseWorker(ordering, () -> as(LEARNER, Role.LEARNER,
                            () -> liveAttempts.submit(COURSE, practice, attempt, half)));
                    awaitWaiters(ordering, producer.pid(), ROOT_LOCK_SQL, submission);
                    ordering.close();
                    ordering.complete(producer.result());
                    ordering.complete(submission.result());
                } else {
                    ad13Fault = Ad13Fault.PAUSE;
                    producer = databaseWorker(ordering, () -> as(LEARNER, Role.LEARNER,
                            () -> liveAttempts.submit(COURSE, practice, attempt, half)));
                    awaitSignal(ordering.paused, producer.result(), ordering);
                    assertEquals(409, putSettings(path, owner, settingsBody(true, 1, 4, 1, 2, 2), tag, null).getResponse().getStatus());
                    ordering.phaseNanos();
                    ordering.close();
                    ordering.complete(producer.result());
                }
            }
            assertEquals("50.00/true/RWRW/graded", attemptState(attempt));
            assertCorrectness(attempt, List.of(true, false, true, false));
            assertEquals(editFirst ? "Loops=mastered,Variables=mastered" : "Loops=learning,Variables=learning",
                    committedValue("SELECT string_agg(s.name || '=' || m.state, ',' ORDER BY s.name) "
                            + "FROM public.learner_skill_masteries m JOIN public.skills s ON s.id=m.skill_id WHERE m.user_id=? AND s.course_id=?", LEARNER, COURSE));
            assertEquals(editFirst ? "Lesson 1:true/true,Lesson 2:true/true,Lesson 3:true/false" : "Lesson 3:true/false",
                    committedValue("SELECT string_agg(l.title || ':' || p.completed || '/' || p.mastery_skipped, ',' ORDER BY l.position) "
                            + "FROM public.lesson_progress p JOIN public.lessons l ON l.id=p.lesson_id WHERE p.enrollment_id=?", enrollment));
            assertEquals(editFirst ? "completed" : "active", committedValue("SELECT status FROM public.enrollments WHERE id=?", enrollment));
            assertEquals(editFirst ? "skip@Lesson 1,skip@Lesson 2" : "continue@Lesson 1",
                    committedValue("SELECT string_agg(r.recommendation_type || '@' || l.title, ',' ORDER BY r.recommendation_type,l.position) "
                            + "FROM public.path_recommendations r JOIN public.lessons l ON l.id=r.lesson_id WHERE r.enrollment_id=?", enrollment));
            String policy = committedValue("SELECT adaptive_settings::text FROM public.courses WHERE id=?", COURSE);
            assertEquals(editFirst ? JSON.readTree(settingsBody(true, 1, 4, 1, 2, 2)).get("policy") : JSON.readTree(POLICY),
                    JSON.readTree(policy), "the complete winning normalized policy must be committed");
            String after = committedState(attempt);
            String currentTag = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
            assertProblem(putSettings(path, owner, editFirst ? settingsBody(true, 1, 2, 4, 5, 2)
                    : settingsBody(true, 1, 4, 1, 2, 2), currentTag, null), 409,
                    "Adaptive thresholds cannot be changed after attempts have been submitted.");
            assertEquals(policy, committedValue("SELECT adaptive_settings::text FROM public.courses WHERE id=?", COURSE));
            assertEquals(editFirst ? "2" : "5", committedValue("SELECT adaptive_settings->'mastered'->>'denominator' FROM public.courses WHERE id=?", COURSE));
            assertEquals(after, committedState(attempt));
        }

        // AD11 through real submissions (synthetic profiles; QA05 owns the SD03 evaluation): same Course, different paths.
        @Test void contrastingLearnersOnOneCourseReceiveDifferentExplainableNextSteps() throws Exception {
            UUID second = enroll(LEARNER2, COURSE);
            String learner2 = bearer(LEARNER2);
            json(submit(practice, start(practice, learner), learner, answers(practiceQuestions(), true, true, true, true)), 200);
            json(submit(practice, start(practice, learner2), learner2, answers(practiceQuestions(), false, false, false, false)), 200);

            assertEquals("continue@Lesson 3,skip@Lesson 1,skip@Lesson 2|1", recommendations(enrollment));
            assertEquals("Loops=weak,Variables=weak", masteries(LEARNER2));
            assertEquals("", progress(second));
            assertEquals("remedial@Lesson 1|1", recommendations(second));
            assertEquals(List.of("Review this lesson first: your skill \"Loops\" is Weak and its prerequisite \"Variables\" "
                    + "is not yet Mastered."), reasons(second));
            assertEquals("remedial", guidanceJson(COURSE, learner2).get("currentRecommendation").get("type").asString());
        }

        // CT25.init (B6-V10 init half): the server-chosen diagnostic initializes its captured scope only.
        @Test void diagnosticOfferInitializationIsolationAndRepeatedDelivery() throws Exception {
            mastery(LEARNER2, s1, "weak");
            JsonNode offer = guidanceJson(COURSE, learner);
            assertTrue(offer.get("placementOffered").asBoolean());
            assertEquals(diagnostic.toString(), offer.get("placementQuizId").asString());

            UUID attempt = start(diagnostic, learner);
            String body = answers(practiceQuestions(), true, false, true, true);
            JsonNode result = json(submit(diagnostic, attempt, learner, body), 200);
            assertEquals(75.0, result.get("scorePercentage").asDouble());

            assertEquals("Loops=mastered,Variables=learning", masteries(LEARNER));
            assertEquals("Variables=weak", masteries(LEARNER2));
            assertEquals("Lesson 2:true/true", progress(enrollment));
            assertEquals("continue@Lesson 1,skip@Lesson 2|1", recommendations(enrollment));
            JsonNode after = guidanceJson(COURSE, learner);
            assertFalse(after.get("placementOffered").asBoolean());
            assertTrue(after.get("placementQuizId").isNull());
            assertEquals(l1.toString(), after.get("currentRecommendation").get("targetLessonId").asString());
            JsonNode map = json(call(new Operation(HttpMethod.GET, "/api/courses/" + COURSE + "/mastery-map", null), learner), 200);
            assertEquals(Map.of(s1.toString(), "learning", s2.toString(), "mastered", s3.toString(), "unknown"), states(map));

            String before = committedState(attempt);
            int publications = publicationsBeforeRepeat(attempt);
            json(submit(diagnostic, attempt, learner, body), 200);
            assertRepeatedState(attempt, before, publications);
            assertEquals(409, http.perform(request(HttpMethod.POST, java.net.URI.create(attemptsPath(diagnostic)))
                    .header(HttpHeaders.AUTHORIZATION, learner)).andReturn().getResponse().getStatus(),
                    "the one-diagnostic gate refuses a second diagnostic attempt");
        }

        @Test void diagnosticRecomputesInScopeStatesReversiblyAndKeepsOutOfScopeRows() throws Exception {
            mastery(LEARNER, s1, "mastered");
            mastery(LEARNER, s3, "weak");
            UUID attempt = start(diagnostic, learner);
            json(submit(diagnostic, attempt, learner, answers(practiceQuestions(), true, false, true, true)), 200);
            assertEquals("Functions=weak,Loops=mastered,Variables=learning", masteries(LEARNER));
            // Functions is Weak but its prerequisite Loops is Mastered: no remedial candidate.
            assertEquals("continue@Lesson 1,skip@Lesson 2|1", recommendations(enrollment));
        }

        @ParameterizedTest @CsvSource({"0,weak", "1,learning", "2,mastered"})
        void diagnosticInitializesEveryEvidenceBackedStateAndPreservesOtherCourseRows(int correct, String expected)
                throws Exception {
            UUID otherSkill = skillRow(SECOND, "Other Course skill");
            mastery(LEARNER, otherSkill, "learning");
            mastery(LEARNER, s3, "weak");
            UUID attempt = start(diagnostic, learner);
            json(submit(diagnostic, attempt, learner,
                    answers(practiceQuestions(), correct >= 1, correct == 2, true, true)), 200);
            assertEquals(expected, jdbc.queryForObject("SELECT state FROM public.learner_skill_masteries "
                    + "WHERE user_id = ? AND skill_id = ?", String.class, LEARNER, s1));
            assertEquals("mastered", jdbc.queryForObject("SELECT state FROM public.learner_skill_masteries "
                    + "WHERE user_id = ? AND skill_id = ?", String.class, LEARNER, s2));
            assertEquals("weak", jdbc.queryForObject("SELECT state FROM public.learner_skill_masteries "
                    + "WHERE user_id = ? AND skill_id = ?", String.class, LEARNER, s3));
            assertEquals("learning", jdbc.queryForObject("SELECT state FROM public.learner_skill_masteries "
                    + "WHERE user_id = ? AND skill_id = ?", String.class, LEARNER, otherSkill));
        }

        @Test void diagnosticRepeatedConsumerDeliveryRecomputesFromRealRowsWithoutDuplicateEffects() throws Exception {
            // A test-scoped interceptor invokes the one registered listener's consumer twice inside
            // the real Assessment scope. Both runs use real evidence, native upserts and fresh reads.
            org.mockito.Mockito.doAnswer(call -> {
                call.callRealMethod();
                return call.callRealMethod();
            }).when(spied(masteryUpdate)).applySubmittedEvidence(org.mockito.ArgumentMatchers.any());
            UUID attempt = start(diagnostic, learner);
            json(submit(diagnostic, attempt, learner, answers(practiceQuestions(), true, false, true, true)), 200);
            assertEquals("Loops=mastered,Variables=learning", masteries(LEARNER));
            assertEquals(2, count("SELECT count(*) FROM public.learner_skill_masteries WHERE user_id = ?", LEARNER));
            assertEquals("Lesson 2:true/true", progress(enrollment));
            assertEquals("continue@Lesson 1,skip@Lesson 2|1", recommendations(enrollment));
            assertEquals(2, count("SELECT count(*) FROM public.path_recommendations WHERE enrollment_id = ?", enrollment));
        }

        // AD13-IR-01 (ADR011 §24): a foreign mapping target is an integrity failure; disabled Courses never check it.
        @Test void foreignMappingAncestryFailsTheWholeSubmissionWhileADisabledCourseCommitsMasteryOnly() throws Exception {
            UUID foreign = lesson(chapter(SECOND, 1), 1);
            map(foreign, s1);
            UUID attempt = start(practice, learner);
            String all = answers(practiceQuestions(), true, true, true, true);
            String before = committedState(attempt);
            assertProblem(submit(practice, attempt, learner, all), 500, null);
            assertEquals(before, committedState(attempt));
            assertEquals("false", submitted(attempt));
            assertEquals("", masteries(LEARNER));
            assertEquals("", progress(enrollment));
            assertEquals("|0", recommendations(enrollment));

            jdbc.update("UPDATE public.courses SET adaptive_enabled = false WHERE id = ?", COURSE);
            json(submit(practice, attempt, learner, all), 200);
            assertEquals("Loops=mastered,Variables=mastered", masteries(LEARNER));
            assertEquals("|0", recommendations(enrollment));
        }

        // B6-V09 for the new participant: no root, wrong Course, read-only snapshot all refuse before any read.
        @Test void executionAncestryParticipantAdmitsOnlyThisCoursesHeldRoot() throws Exception {
            UUID foreign = lesson(chapter(SECOND, 1), 1);
            assertThrows(IllegalStateException.class, () -> participation.requireExecutionMappedLessonsInCourse(COURSE, Set.of(l1)));
            assertThrows(IllegalStateException.class, () -> outer(TransactionDefinition.ISOLATION_REPEATABLE_READ, true)
                    .execute(status -> { participation.requireExecutionMappedLessonsInCourse(COURSE, Set.of(l1)); return null; }));
            assertThrows(IllegalStateException.class, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false)
                    .execute(status -> { participation.requireExecutionMappedLessonsInCourse(COURSE, Set.of(l1)); return null; }));
            as(LEARNER, Role.LEARNER, () -> courseGuard.withLearnerAssessmentWrite(COURSE, () -> {
                participation.requireExecutionMappedLessonsInCourse(COURSE, Set.of(l1, hidden));
                participation.requireExecutionMappedLessonsInCourse(COURSE, Set.of());
                Future<?> otherThread = workers.submit(() -> participation.requireExecutionMappedLessonsInCourse(COURSE, Set.of(l1)));
                try {
                    assertInstanceOf(IllegalStateException.class, failureOf(otherThread));
                } catch (Exception failure) {
                    throw new AssertionError("Execution ancestry must refuse another thread", failure);
                }
                assertThrows(IllegalStateException.class, () -> participation.requireExecutionMappedLessonsInCourse(SECOND, Set.of()));
                assertThrows(IllegalStateException.class, () -> participation.requireExecutionMappedLessonsInCourse(COURSE, Set.of(foreign)));
                assertThrows(IllegalStateException.class,
                        () -> participation.requireExecutionMappedLessonsInCourse(COURSE, Set.of(l1, UUID.randomUUID())));
                return null;
            }));
            assertThrows(IllegalStateException.class,
                    () -> participation.requireExecutionMappedLessonsInCourse(COURSE, Set.of(l1)),
                    "the Course guard must not leak after its callback returns");
        }

        // B6-V11: route (c) relieves step 6-7 failures only; NOWAIT settings contention is visible and repeatable.
        @ParameterizedTest @ValueSource(strings = {"COVERAGE", "HISTORY"})
        void v11DisablingThroughSettingsRelievesStepSixAndSevenFaultsButNotStepFiveFaults(String stage) throws Exception {
            UUID attempt = start(practice, learner);
            String all = answers(practiceQuestions(), true, true, true, true);
            ad13Fault = Ad13Fault.valueOf(stage);
            assertProblem(submit(practice, attempt, learner, all), 500, null);
            assertEquals(List.of(stage), faultWitnesses, "the selected recovery fault must actually execute");
            String path = "/api/courses/" + COURSE + "/adaptive-settings", owner = bearer(OWNER);
            String tag = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
            assertEquals(200, putSettings(path, owner, settingsBody(false, 1, 2, 4, 5, 2), tag, null).getResponse().getStatus());
            org.mockito.Mockito.clearInvocations(spied(coverage));
            json(submit(practice, attempt, learner, all), 200);
            org.mockito.Mockito.verify(spied(coverage), org.mockito.Mockito.never()).readCoverageForExecution(
                    org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.any());
            assertEquals("Loops=mastered,Variables=mastered", masteries(LEARNER));
            assertEquals("|0", recommendations(enrollment));

            ad13Fault = Ad13Fault.MASTERY_WRITE;
            UUID next = start(practice, learner);
            faultWitnesses.clear();
            assertProblem(submit(practice, next, learner, answers(practiceQuestions(), false, false, false, false)), 500, null);
            assertEquals(List.of(Ad13Fault.MASTERY_WRITE.name()), faultWitnesses, "a fresh mastery-write fault must block submission");
            assertEquals("false", submitted(next));
            assertEquals("Loops=mastered,Variables=mastered", masteries(LEARNER));
        }

        @Test void v11SettingsEntryMeetsNowaitWhileASubmissionHoldsTheRootAndSucceedsWhenRepeated() throws Exception {
            assessmentClock.freeze();
            UUID attempt = start(practice, learner);
            var all = input(practiceQuestions(), true, true, true, true);
            String path = "/api/courses/" + COURSE + "/adaptive-settings", owner = bearer(OWNER);
            String tag = call(new Operation(HttpMethod.GET, path, null), owner).getResponse().getHeader(HttpHeaders.ETAG);
            ad13Fault = Ad13Fault.PAUSE;
            try (var ordering = new Coordination()) {
                ad13Coordination = ordering;
                var submission = databaseWorker(ordering, () -> as(LEARNER, Role.LEARNER,
                        () -> liveAttempts.submit(COURSE, practice, attempt, all)));
                awaitSignal(ordering.paused, submission.result(), ordering);
                assertEquals(409, putSettings(path, owner, settingsBody(false, 1, 2, 4, 5, 2), tag, null).getResponse().getStatus());
                ordering.phaseNanos();
                ordering.close();
                ordering.complete(submission.result());
            }
            assertEquals("continue@Lesson 3,skip@Lesson 1,skip@Lesson 2|1", recommendations(enrollment));
            assertEquals(200, putSettings(path, owner, settingsBody(false, 1, 2, 4, 5, 2), tag, null).getResponse().getStatus());
        }

        // B6-V12: another client's accepted save survives the rolled-back POST and is what expiry grades.
        @ParameterizedTest @ValueSource(booleans = {true, false})
        void v12FinalizationGradesTheLatestCommittedSaveAfterARolledBackSubmit(boolean otherSaveBeforePost) throws Exception {
            assessmentClock.freeze();
            UUID attempt = start(practice, learner);
            String m = answers(practiceQuestions(), true, true, true, true), n = answers(practiceQuestions(), true, true, false, false);
            save(practice, attempt, learner, m);
            try (var ordering = new Coordination()) {
                Future<?> otherClient = workers.submit(() -> {
                    ordering.awaitRelease();
                    save(practice, attempt, learner, n);
                    return null;
                });
                try {
                    if (otherSaveBeforePost) {
                        ordering.close();
                        ordering.complete(otherClient); // B received 200 before A POSTs M.
                    }
                    String before = committedState(attempt);
                    ad13Fault = Ad13Fault.HISTORY;
                    assertProblem(submit(practice, attempt, learner, m), 500, null);
                    assertEquals(before, committedState(attempt));
                    assertEquals(List.of(Ad13Fault.HISTORY.name()), faultWitnesses);
                    assertEquals("100.00/true/RRRR/graded", historyAttemptState,
                            "A's POST must persist and grade its own answers inside the transaction before rollback");
                    assertEquals(otherSaveBeforePost ? "RRWW" : "RRRR", masks(attempt));
                    assertEquals("|0", recommendations(enrollment));
                    if (!otherSaveBeforePost) {
                        ordering.close();
                        ordering.complete(otherClient); // B saves after A's rollback, before expiry.
                    }
                } finally {
                    ordering.close();
                }
                ordering.phaseNanos();
            }
            assertEquals("false", submitted(attempt));
            assertEquals("", masteries(LEARNER));
            assertEquals("", progress(enrollment));
            assertEquals("active", jdbc.queryForObject("SELECT status FROM public.enrollments WHERE id = ?", String.class, enrollment));
            ad13Fault = Ad13Fault.NONE;

            assessmentClock.advanceTo(expiresAt(attempt));
            var finalizer = liveAttempts;
            finalizer.finalizeExpired(attempt);
            assertEquals("50.00/true/RRWW/graded", attemptState(attempt));
            assertExpiryAndCorrectness(attempt, List.of(true, true, false, false));
            assertEquals("Loops=weak,Variables=mastered", masteries(LEARNER));
            assertEquals("Lesson 1:true/true", progress(enrollment));
            assertEquals("continue@Lesson 2,skip@Lesson 1|1", recommendations(enrollment));
            String completed = committedState(attempt);
            int publications = publicationsBeforeRepeat(attempt);
            finalizer.finalizeExpired(attempt);
            assertRepeatedState(attempt, completed, publications);
            assertExpiryAndCorrectness(attempt, List.of(true, true, false, false));
        }

        @Test void failurePathCleanupRetiresWorkersAndReleasesOuterLocksBeforeFixtureDeletion() throws Exception {
            enroll(LEARNER2, COURSE);
            UUID attempt = start(practice, bearer(LEARNER2));
            Connection holder = dataSource.getConnection(); held.add(holder); holder.setAutoCommit(false);
            try (var lock = holder.prepareStatement("SELECT id FROM public.attempts WHERE id = ? FOR UPDATE")) {
                lock.setObject(1, attempt); lock.executeQuery().close();
            }
            var blocked = databaseWorker(() -> jdbc.queryForList("SELECT id FROM public.attempts WHERE id = ? FOR UPDATE", UUID.class, attempt));
            // This cleanup control deliberately waits on Attempt, not on the Course root.
            // Its downstream RowShareLock is expected here, so observe the exact PID/blocker/query directly.
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(WAIT_SECONDS);
            while (true) {
                LockWait wait = lockWaits().get(blocked.pid());
                if (wait != null && wait.waiting() && wait.query().equals("SELECT id FROM public.attempts WHERE id = $1 FOR UPDATE")
                        && wait.blockers().equals(List.of(backendPid(holder)))) break;
                if (System.nanoTime() > deadline) fail("cleanup worker did not wait on its owned Attempt blocker");
                assertFalse(blocked.result().isDone());
                LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(5));
            }
            try {
                outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    jdbc.execute("SET LOCAL lock_timeout='300ms'");
                    ad13Cleanup();
                    return null;
                });
                assertTrue(holder.isClosed(), "the outer-owned blocker must be released before nested cleanup SQL");
                assertTrue(workers.isTerminated(), "cancellation alone does not prove fixture isolation");
                assertEquals(0, count("SELECT count(*) FROM public.users WHERE id=?", LEARNER2));
            } finally {
                if (!holder.isClosed()) { holder.rollback(); holder.close(); held.remove(holder); }
            }
        }

        @Test void coordinatedAssessmentClockPreservesPreExpirySavesAndRejectsActualExpiry() throws Exception {
            assessmentClock.freeze();
            UUID attempt = start(practice, learner);
            Instant expiry = expiresAt(attempt);
            String m = answers(practiceQuestions(), true, true, true, true);
            String n = answers(practiceQuestions(), true, true, false, false);
            String p = answers(practiceQuestions(), false, false, true, true);
            // Five seconds of setup plus a permitted 56s controller schedule exceeds the old
            // 60s fixture. Assessment time stays independent of the monotonic coordination clock.
            var elapsed = new java.util.concurrent.atomic.AtomicLong();
            try (var ordering = new Coordination(elapsed::get)) {
                elapsed.set(TimeUnit.SECONDS.toNanos(56));
                assertTrue(ordering.phaseNanos() > 0);
                var lateWallClock = at(expiry.plusSeconds(1));
                assertThrows(com.codemastery.common.exception.BusinessRuleException.class,
                        () -> as(LEARNER, Role.LEARNER, () -> lateWallClock.saveAnswers(COURSE, practice, attempt,
                                input(practiceQuestions(), true, true, true, true))));
                save(practice, attempt, learner, m);
            }
            assessmentClock.advanceTo(expiry.minusNanos(1000));
            save(practice, attempt, learner, n); // Last representable microsecond before expiry.
            assertEquals("RRWW", masks(attempt)); // Fresh autocommit read, outside the HTTP transaction.
            String before = committedState(attempt);
            assessmentClock.advanceTo(expiry);
            MvcResult rejected = http.perform(request(HttpMethod.PUT,
                    java.net.URI.create(attemptsPath(practice) + "/" + attempt + "/answers"))
                    .header(HttpHeaders.AUTHORIZATION, learner).contentType(MediaType.APPLICATION_JSON).content(p)).andReturn();
            assertProblem(rejected, 409, "The request conflicts with an existing resource.");
            assertEquals("RRWW", masks(attempt));
            assertEquals(before, committedState(attempt));
            assertEquals(expiry, expiresAt(attempt), "the stored expiry must never be extended");
        }

        @ParameterizedTest @ValueSource(longs = {-1, 0, 1})
        void coordinationSignalAdmissionUsesTheObservedPhaseBoundary(long offset) throws Exception {
            var elapsed = new java.util.concurrent.atomic.AtomicLong();
            try (var ordering = new Coordination(elapsed::get)) {
                var signal = new CountDownLatch(1) {
                    private int observations;
                    @Override public long getCount() {
                        if (observations++ == 0) { countDown(); return 1; }
                        elapsed.set(TimeUnit.SECONDS.toNanos(WAIT_SECONDS) + offset);
                        return super.getCount();
                    }
                };
                var worker = new java.util.concurrent.CompletableFuture<>();
                if (offset < 0) awaitSignal(signal, worker, ordering);
                else assertEquals("coordination signal timed out", assertThrows(IllegalStateException.class,
                        () -> awaitSignal(signal, worker, ordering)).getMessage());
            }
        }

        @Test void coordinationRejectsAnAlreadySignaledLatchObservedAfterOverallExpiry() {
            var elapsed = new java.util.concurrent.atomic.AtomicLong();
            try (var ordering = new Coordination(elapsed::get)) {
                var signal = new CountDownLatch(0) {
                    @Override public long getCount() {
                        elapsed.set(TimeUnit.SECONDS.toNanos(COORDINATION_SECONDS));
                        return super.getCount();
                    }
                };
                assertThrows(IllegalStateException.class,
                        () -> awaitSignal(signal, new java.util.concurrent.CompletableFuture<>(), ordering));
            }
        }

        @ParameterizedTest @ValueSource(longs = {-1, 0, 1})
        void coordinationCompletionChecksTheActualAdmissionBoundary(long offset) throws Exception {
            var elapsed = new java.util.concurrent.atomic.AtomicLong();
            try (var ordering = new Coordination(elapsed::get)) {
                var completion = new java.util.concurrent.CompletableFuture<Void>() {
                    @Override public Void get(long timeout, TimeUnit unit) {
                        elapsed.set(TimeUnit.SECONDS.toNanos(WAIT_SECONDS) + offset);
                        return null;
                    }
                };
                if (offset < 0) ordering.complete(completion);
                else assertEquals("coordination completion timed out", assertThrows(IllegalStateException.class,
                        () -> ordering.complete(completion)).getMessage());
            }
        }

        @Test void coordinationSignaledWorkerFailureAndInterruptionRemainVisible() {
            var cause = new IllegalStateException("signaled worker failed");
            try (var ordering = new Coordination()) {
                var failure = assertThrows(java.util.concurrent.ExecutionException.class,
                        () -> awaitSignal(new CountDownLatch(0), java.util.concurrent.CompletableFuture.failedFuture(cause), ordering));
                org.junit.jupiter.api.Assertions.assertSame(cause, failure.getCause());
                Thread.currentThread().interrupt();
                try {
                    assertThrows(InterruptedException.class, () -> awaitSignal(new CountDownLatch(0),
                            new java.util.concurrent.CompletableFuture<>(), ordering));
                    assertTrue(Thread.currentThread().isInterrupted());
                } finally { Thread.interrupted(); }
            }
        }

        @ParameterizedTest @ValueSource(longs = {-1, 0, 1})
        void coordinationReleaseChecksTheHolderBoundaryAfterItsLatchOpens(long offset) {
            var reads = new java.util.concurrent.atomic.AtomicInteger();
            try (var ordering = new Coordination(() -> reads.getAndIncrement() < 2 ? 0
                    : TimeUnit.SECONDS.toNanos(WORKER_SECONDS) + offset)) {
                ordering.close();
                if (offset < 0) ordering.awaitRelease();
                else assertThrows(IllegalStateException.class, ordering::awaitRelease);
            }
        }

        @ParameterizedTest @ValueSource(longs = {-1, 0, 1})
        void coordinationLockObservationChecksThePostQueryBoundary(long offset) throws Exception {
            Connection holder = holdRootElsewhere(COURSE);
            try (var realOrdering = new Coordination()) {
                var worker = databaseWorker(realOrdering, () -> jdbc.queryForList(
                        "SELECT id FROM public.courses WHERE id = ? FOR UPDATE", UUID.class, COURSE));
                try {
                    awaitWaiters(realOrdering, backendPid(holder), ROOT_LOCK_SQL, worker);
                    var reads = new java.util.concurrent.atomic.AtomicInteger();
                    try (var observed = new Coordination(() -> reads.getAndIncrement() < 2 ? 0
                            : TimeUnit.SECONDS.toNanos(WAIT_SECONDS) + offset)) {
                        if (offset < 0) awaitWaiters(observed, backendPid(holder), ROOT_LOCK_SQL, worker);
                        else assertThrows(AssertionError.class,
                                () -> awaitWaiters(observed, backendPid(holder), ROOT_LOCK_SQL, worker));
                    }
                } finally { holder.rollback(); }
                realOrdering.complete(worker.result());
            } finally { holder.rollback(); }
        }

        @Test void v08RootBarrierAcceptsDirectAndIntermediatePostgresqlBlockers() throws Exception {
            assertTrue(controlledCourseRowsAvailable());
            Connection holder = holdRootElsewhere(COURSE);
            try (var ordering = new Coordination()) {
                var first = databaseWorker(ordering, () -> jdbc.queryForList(
                        "SELECT id FROM public.courses WHERE id = ? FOR UPDATE", UUID.class, COURSE));
                try {
                    awaitWaiters(ordering, backendPid(holder), ROOT_LOCK_SQL, first);
                    var next = databaseWorker(ordering, () -> jdbc.queryForList(
                            "SELECT id FROM public.courses WHERE id = ? FOR UPDATE", UUID.class, COURSE));
                    awaitWaiters(ordering, backendPid(holder), ROOT_LOCK_SQL, first, next);
                    var snapshot = lockWaits();
                    assertTrue(snapshot.get(next.pid()).blockers().contains(first.pid()),
                            "PostgreSQL must actually expose an intermediate hard/soft blocker");
                    assertTrue(waitingOn(backendPid(holder), ROOT_LOCK_SQL, first, next));
                    holder.rollback();
                    ordering.complete(first.result());
                    ordering.complete(next.result());
                } finally { holder.rollback(); }
            } finally { holder.rollback(); }
            assertTrue(controlledCourseRowsAvailable(), "probe transactions release their locks promptly");
        }

        @ParameterizedTest @ValueSource(strings = {"second", "hidden"})
        void v08RootBarrierRejectsAPriorLockOnAnAvailableOtherCourse(String fixture) throws Exception {
            UUID priorCourse = fixture.equals("second") ? SECOND : HIDDEN;
            // No SECOND holder here: the prior key-share lock must really be granted.
            assertTrue(controlledCourseRowsAvailable(), "both non-root fixture rows start uncontended");
            Connection holder = holdRootElsewhere(COURSE);
            var granted = new CountDownLatch(1);
            try (var ordering = new Coordination()) {
                var wrong = databaseWorker(ordering, () -> {
                    assertEquals(List.of(priorCourse), jdbc.queryForList(
                            "SELECT id FROM public.courses WHERE id = ? FOR KEY SHARE", UUID.class, priorCourse));
                    granted.countDown();
                    return jdbc.queryForList("SELECT id FROM public.courses WHERE id = ? FOR UPDATE", UUID.class, COURSE);
                });
                try {
                    awaitSignal(granted, wrong.result(), ordering);
                    long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(WAIT_SECONDS);
                    while (!reachesHolder(wrong.pid(), backendPid(holder), Set.of(wrong.pid()), lockWaits(),
                            new java.util.HashSet<>(), ROOT_LOCK_SQL)) {
                        assertFalse(wrong.result().isDone());
                        if (System.nanoTime() >= deadline) fail("prior-Course worker did not reach the real root wait");
                        LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(5));
                    }
                    assertEquals(0, granted.getCount());
                    assertTrue(reachesHolder(wrong.pid(), backendPid(holder), Set.of(wrong.pid()), lockWaits(),
                            new java.util.HashSet<>(), ROOT_LOCK_SQL), "the previous relation-only oracle accepts this schedule");
                    assertFalse(waitingOn(backendPid(holder), ROOT_LOCK_SQL, wrong),
                            "a granted lock on another controlled Course must disqualify root-first admission");
                } finally { holder.rollback(); }
                ordering.complete(wrong.result());
            } finally { holder.rollback(); }
            assertTrue(controlledCourseRowsAvailable(), "the worker's prior lock must be released");
        }

        @Test void coordinationDeadlineCoversComposedPhasesWithoutRestartingTheirBudgets() throws Exception {
            var elapsed = new java.util.concurrent.atomic.AtomicLong();
            try (var ordering = new Coordination(elapsed::get)) {
                // Three permitted 19s phases: producer admission, contender startup, observation.
                for (int phase = 1; phase <= 3; phase++) {
                    assertTrue(ordering.phaseNanos() > 0);
                    elapsed.addAndGet(TimeUnit.SECONDS.toNanos(WAIT_SECONDS - 1));
                }
                assertTrue(elapsed.get() > TimeUnit.SECONDS.toNanos(WAIT_SECONDS),
                        "the original independent release latch would already have expired");
                assertEquals(TimeUnit.SECONDS.toNanos(3), ordering.phaseNanos());
                assertEquals(TimeUnit.SECONDS.toNanos(23), ordering.holderNanos());
                ordering.close();
                ordering.complete(java.util.concurrent.CompletableFuture.completedFuture(null));
                elapsed.set(TimeUnit.SECONDS.toNanos(COORDINATION_SECONDS));
                assertThrows(IllegalStateException.class, ordering::phaseNanos);
                assertTrue(ordering.holderNanos() > 0, "release/termination margin is distinct from controller time");
                elapsed.set(TimeUnit.SECONDS.toNanos(WORKER_SECONDS));
                assertThrows(IllegalStateException.class, ordering::holderNanos);
                assertThrows(IllegalStateException.class,
                        () -> ordering.complete(java.util.concurrent.CompletableFuture.completedFuture(null)));
                assertEquals(0, ordering.release.getCount());
            }
        }

        @ParameterizedTest @ValueSource(strings = {"startup", "assertion", "interruption", "expired", "premature"})
        void coordinationFailureAlwaysReleasesTheRealRootHolder(String failure) throws Exception {
            var elapsed = new java.util.concurrent.atomic.AtomicLong();
            var ordering = new Coordination(elapsed::get);
            ad13Coordination = ordering; // Teardown also releases a holder whose startup observation fails.
            DatabaseWorker holder = databaseWorker(ordering, () -> {
                jdbc.queryForList("SELECT id FROM public.courses WHERE id = ? FOR UPDATE", UUID.class, COURSE);
                ordering.pause();
                return null;
            });
            var startupCause = new IllegalStateException("intentional failed worker initialization");
            Throwable rejected;
            try {
                rejected = assertThrows(Throwable.class, () -> {
                    try (ordering) {
                        awaitSignal(ordering.paused, holder.result(), ordering);
                        switch (failure) {
                            case "startup" -> awaitSignal(new CountDownLatch(1),
                                    java.util.concurrent.CompletableFuture.failedFuture(startupCause), ordering);
                            case "assertion" -> fail("intentional controller assertion");
                            case "interruption" -> {
                                Thread.currentThread().interrupt();
                                awaitSignal(new CountDownLatch(1), new java.util.concurrent.CompletableFuture<>(), ordering);
                            }
                            case "expired" -> {
                                elapsed.set(TimeUnit.SECONDS.toNanos(COORDINATION_SECONDS));
                                awaitWaiters(ordering, holder.pid(), ROOT_LOCK_SQL, holder);
                            }
                            case "premature" -> awaitSignal(new CountDownLatch(1),
                                    java.util.concurrent.CompletableFuture.completedFuture(null), ordering);
                            default -> throw new AssertionError(failure);
                        }
                    }
                });
                switch (failure) {
                    case "startup" -> org.junit.jupiter.api.Assertions.assertSame(startupCause,
                            assertInstanceOf(java.util.concurrent.ExecutionException.class, rejected).getCause());
                    case "assertion" -> assertTrue(assertInstanceOf(AssertionError.class, rejected).getMessage()
                            .contains("intentional controller assertion"));
                    case "interruption" -> {
                        assertInstanceOf(InterruptedException.class, rejected);
                        assertTrue(Thread.interrupted(), "the helper must retain the interruption signal");
                    }
                    case "expired" -> assertEquals("coordination deadline expired",
                            assertInstanceOf(IllegalStateException.class, rejected).getMessage());
                    case "premature" -> assertTrue(assertInstanceOf(AssertionError.class, rejected).getMessage().contains("worker ended"));
                    default -> throw new AssertionError(failure);
                }
            } finally {
                ordering.close();
                // This is the independent teardown bound, even when controller time has expired.
                holder.result().get(WAIT_SECONDS, TimeUnit.SECONDS);
            }
            assertEquals(0, ordering.release.getCount());
            try (Connection probe = dataSource.getConnection(); var lock = probe.prepareStatement(
                    "SELECT id FROM public.courses WHERE id = ? FOR UPDATE NOWAIT")) {
                lock.setObject(1, COURSE);
                try (var row = lock.executeQuery()) { assertTrue(row.next(), "the physical holder must have released its root"); }
            }
        }

        @ParameterizedTest @ValueSource(strings = {"explicit", "qualified", "composed", "generic", "duplicateIdentity", "securityDelegate"})
        void v04SubscriberOracleRejectsEveryActualUnapprovedRegistration(String form) throws Exception {
            Object multicaster = application.getBean(
                    org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME);
            var bus = (org.springframework.context.event.SimpleApplicationEventMulticaster) multicaster;
            var event = new com.codemastery.modules.assessment.application.event.QuizSubmittedEvent(UUID.randomUUID(), LEARNER,
                    COURSE, practice, "practice", 1, Instant.EPOCH, Instant.EPOCH.plusSeconds(60), Instant.EPOCH.plusSeconds(1),
                    List.of(new com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.AnswerEvidence(q1a, 1, s1, true)));
            var added = new java.util.ArrayList<org.springframework.context.ApplicationListener<?>>();
            java.util.List<?> securityDelegates = null;
            Object securityDelegate = null;
            try {
                if (form.equals("securityDelegate")) {
                    var security = application.getBeansOfType(org.springframework.security.context.DelegatingApplicationListener.class)
                            .values().iterator().next();
                    securityDelegate = new org.springframework.context.event.SmartApplicationListener() {
                        @Override public boolean supportsEventType(Class<? extends org.springframework.context.ApplicationEvent> type) { return true; }
                        @Override public void onApplicationEvent(org.springframework.context.ApplicationEvent event) { }
                    };
                    securityDelegates = (java.util.List<?>) org.springframework.test.util.ReflectionTestUtils.getField(security, "listeners");
                    security.addListener((org.springframework.context.event.SmartApplicationListener) securityDelegate);
                } else if (form.equals("generic") || form.equals("duplicateIdentity")) {
                    int count = form.equals("duplicateIdentity") ? 2 : 1;
                    for (int i = 0; i < count; i++) added.add(new org.springframework.context.ApplicationListener<org.springframework.context.ApplicationEvent>() {
                        @Override public void onApplicationEvent(org.springframework.context.ApplicationEvent event) { }
                        @Override public String toString() { return "same display identity"; }
                    });
                } else {
                    added.add(new org.springframework.context.event.ApplicationListenerMethodAdapter("oracleProbe", QuizSubscriberOracleProbe.class,
                            QuizSubscriberOracleProbe.class.getDeclaredMethod(form)));
                }
                added.forEach(bus::addApplicationListener);
                if (form.equals("duplicateIdentity")) assertEquals(4, matchingListeners(event).size(), "do not deduplicate display identities");
                assertThrows(AssertionError.class, () -> assertApprovedQuizSubscribers(event), form);
            } finally {
                added.forEach(bus::removeApplicationListener);
                if (securityDelegates != null) securityDelegates.remove(securityDelegate);
            }
            assertApprovedQuizSubscribers(event);
        }

        @ParameterizedTest @CsvSource({"consumer,false", "securityDelegate,false", "consumer,true", "securityDelegate,true"})
        void v04PreDispatchOracleRetainsSelfRemovingActualQuizSubscribersEvenOnRollback(String shape, boolean rollback) throws Exception {
            UUID attempt = start(practice, learner);
            String before = committedState(attempt);
            var security = application.getBeansOfType(org.springframework.security.context.DelegatingApplicationListener.class)
                    .values().iterator().next();
            var delegates = (java.util.Collection<?>) org.springframework.test.util.ReflectionTestUtils.getField(security, "listeners");
            assertNotNull(delegates);
            var seen = new java.util.concurrent.atomic.AtomicInteger();
            var deliveredEnvelope = new java.util.concurrent.atomic.AtomicReference<org.springframework.context.ApplicationEvent>();
            var added = new org.springframework.context.event.GenericApplicationListener() {
                @Override public boolean supportsEventType(org.springframework.core.ResolvableType type) {
                    return org.springframework.core.ResolvableType.forClassWithGenerics(org.springframework.context.PayloadApplicationEvent.class,
                            com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.class).isAssignableFrom(type);
                }
                @Override public boolean supportsEventType(Class<? extends org.springframework.context.ApplicationEvent> type) {
                    return type == org.springframework.context.PayloadApplicationEvent.class;
                }
                @Override public boolean supportsSourceType(Class<?> type) {
                    return type != null && org.springframework.context.ApplicationContext.class.isAssignableFrom(type);
                }
                @Override public void onApplicationEvent(org.springframework.context.ApplicationEvent envelope) {
                    deliveredEnvelope.set(envelope); seen.incrementAndGet();
                    if (shape.equals("consumer")) publicationMulticaster.removeApplicationListener(this);
                    else assertTrue(delegates.remove(this));
                }
            };
            try {
                if (shape.equals("consumer")) publicationMulticaster.addApplicationListener(added); else security.addListener(added);
                var forcedRollback = new IllegalStateException("QA04 intentional rollback after real dispatch");
                Runnable submit = () -> as(LEARNER, Role.LEARNER, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).execute(status -> {
                    liveAttempts.submit(COURSE, practice, attempt, input(practiceQuestions(), true, true, true, true));
                    if (rollback) throw forcedRollback;
                    return null;
                }));
                if (rollback) org.junit.jupiter.api.Assertions.assertSame(forcedRollback, assertThrows(IllegalStateException.class, submit::run));
                else submit.run();
                assertEquals(1, seen.get(), "the unauthorized consumer really received the producer's quiz event");
                assertEquals(1, publications.size());
                var publication = publications.getFirst();
                org.junit.jupiter.api.Assertions.assertSame(publication.envelope(), deliveredEnvelope.get());
                assertEquals(1, publication.failures().size());
                Throwable violation = publication.failures().getFirst();
                assertInstanceOf(AssertionError.class, violation);
                assertTrue(violation.getMessage().contains(shape.equals("consumer") ? "expected: <2>" : "Security infrastructure"));
                var reported = assertThrows(org.opentest4j.MultipleFailuresError.class, this::assertPublications);
                org.junit.jupiter.api.Assertions.assertSame(violation, reported.getFailures().getFirst());
                var callbackFailure = assertThrows(org.opentest4j.MultipleFailuresError.class,
                        () -> publicationChecks.afterEach(null));
                org.junit.jupiter.api.Assertions.assertSame(violation, callbackFailure.getFailures().getFirst());
                assertNull(isolationLoss(), "a publication assertion must not claim PostgreSQL isolation loss");
                assertApprovedQuizSubscribers(publication.envelope(), publication.type()); // registry is now clean
                if (rollback) assertEquals(before, committedState(attempt));
                else assertEquals("100.00/true/RRRR/graded", attemptState(attempt));
                if (rollback) {
                    ad13Cleanup(); // Fixture teardown succeeds even with the publication violation still pending.
                    requireSharedPostgresqlIsolation();
                    assertEquals(0, count("SELECT count(*) FROM public.users WHERE id=?", LEARNER2));
                    assertThrows(org.opentest4j.MultipleFailuresError.class,
                            () -> publicationChecks.afterEach(null));
                }
                // Consume only this exact, asserted intentional violation. Unexpected failures stay pending.
                assertTrue(publication.failures().remove(violation));
            } finally { publicationMulticaster.removeApplicationListener(added); delegates.remove(added); }
        }

        @Test void repeatOracleRejectsARealPublicationWithADifferentAttemptIdentity() throws Exception {
            UUID attempt = start(practice, learner);
            json(submit(practice, attempt, learner, answers(practiceQuestions(), true, true, true, true)), 200);
            String before = committedState(attempt);
            int count = publicationsBeforeRepeat(attempt);
            var original = (com.codemastery.modules.assessment.application.event.QuizSubmittedEvent) publications.getLast().envelope().getPayload();
            var unexpected = new com.codemastery.modules.assessment.application.event.QuizSubmittedEvent(UUID.randomUUID(),
                    original.learnerId(), original.courseId(), original.quizId(), original.quizKind(), original.attemptNumber(),
                    original.startedAt(), original.expiresAt(), original.submittedAt(), original.answers());
            int notifications = count("SELECT count(*) FROM public.notifications WHERE user_id=?", LEARNER);
            // Simulate the erroneous repeat producer and a permissive Adaptive consumer only for
            // this exact payload. The real multicaster and Interaction after-commit delivery remain real.
            org.mockito.Mockito.doNothing().when(spied(quizListener)).onQuizSubmitted(org.mockito.ArgumentMatchers.same(unexpected));
            json(submit(practice, attempt, learner, answers(practiceQuestions(), false, false, false, false)), 200);
            outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false).executeWithoutResult(status -> application.publishEvent(unexpected));
            assertEquals(before, committedState(attempt));
            assertEquals(notifications + 1, count("SELECT count(*) FROM public.notifications WHERE user_id=?", LEARNER));
            var rejected = assertThrows(AssertionError.class, () -> assertRepeatedState(attempt, before, count));
            assertTrue(rejected.getMessage().contains("regardless of Attempt identity"));
        }

        @ParameterizedTest @ValueSource(strings = {"attempt", "correctness", "mastery", "progress", "enrollment", "timestamp"})
        void v12RepeatSnapshotRejectsNonHistoryMutation(String target) throws Exception {
            UUID attempt = start(practice, learner);
            save(practice, attempt, learner, answers(practiceQuestions(), true, true, false, false));
            var finalizer = org.mockito.Mockito.spy(at(expiresAt(attempt).plusSeconds(1)));
            finalizer.finalizeExpired(attempt);
            String before = committedState(attempt);
            int events = publicationsBeforeRepeat(attempt);
            String history = recommendations(enrollment);
            org.mockito.Mockito.doAnswer(call -> {
                call.callRealMethod();
                switch (target) {
                    case "attempt" -> jdbc.update("UPDATE public.attempts SET score_percentage=25 WHERE id=?", attempt);
                    case "correctness" -> jdbc.update("UPDATE public.attempt_answers SET is_correct=NOT is_correct WHERE attempt_id=?", attempt);
                    case "mastery" -> jdbc.update("UPDATE public.learner_skill_masteries SET state='learning' WHERE user_id=?", LEARNER);
                    case "progress" -> jdbc.update("UPDATE public.lesson_progress SET completed=false,mastery_skipped=false WHERE enrollment_id=?", enrollment);
                    case "enrollment" -> jdbc.update("UPDATE public.enrollments SET status='left' WHERE id=?", enrollment);
                    case "timestamp" -> jdbc.update("UPDATE public.attempts SET submitted_at=submitted_at-interval '1 microsecond' WHERE id=?", attempt);
                    default -> throw new AssertionError(target);
                }
                return null;
            }).when(finalizer).finalizeExpired(attempt);
            finalizer.finalizeExpired(attempt);
            assertEquals(history, recommendations(enrollment), "the old history-only oracle would pass");
            var rejected = assertThrows(AssertionError.class, () -> assertRepeatedState(attempt, before, events));
            assertTrue(rejected.getMessage().contains("every committed row and timestamp"));
        }

        private void witnessWrites(Ad13Fault stage) {
            assertNotNull(executingAttempt);
            assertEquals(publisherTransaction, txid(), "all participant writes must use the publisher's physical transaction");
            assertEquals(Boolean.TRUE, jdbc.queryForObject("SELECT submitted_at IS NOT NULL AND score_percentage IS NOT NULL "
                    + "FROM public.attempts WHERE id=?", Boolean.class, executingAttempt));
            assertEquals(Boolean.TRUE, jdbc.queryForObject("SELECT count(*)>0 AND bool_and(is_correct IS NOT NULL) "
                    + "FROM public.attempt_answers WHERE attempt_id=?", Boolean.class, executingAttempt));
            assertFalse(masteries(LEARNER).isEmpty(), "mastery SQL must have executed before the fault");
            if (stage == Ad13Fault.PARTICIPATION || stage == Ad13Fault.HISTORY || stage == Ad13Fault.HISTORY_INSERT) {
                assertTrue(progress(enrollment).contains("Lesson 1:true/true"), "the real Course insertion must precede the fault");
                assertTrue(progress(enrollment).contains("Lesson 2:true/true"), "the real Course write must precede the fault");
                if (expectCompletionAtFault) assertEquals("completed", jdbc.queryForObject(
                        "SELECT status FROM public.enrollments WHERE id=?", String.class, enrollment));
            }
            if (stage == Ad13Fault.HISTORY || stage == Ad13Fault.HISTORY_INSERT) assertTrue(count(
                    "SELECT count(*) FROM public.path_recommendations WHERE enrollment_id=?", enrollment)>retainedHistoryRows,
                    "new real recommendation INSERTs must precede this fault");
            faultWitnesses.add(stage.name());
        }

        // PR #299's meaningful participant transitions, now driven by the production submit chain.
        @ParameterizedTest @ValueSource(strings = {"practice", "diagnostic"})
        void commitInsertsAndUpgradesProgressPreservesManualCompletionAndIsInvisibleUntilCommit(String kind) throws Exception {
            UUID incomplete = progressRow(l2, false);
            UUID manual = progressRow(l3, true);
            mastery(LEARNER, s1, "learning");
            mastery(LEARNER, s3, "unknown");
            UUID oldHistory = historyRow();
            UUID quiz = kind.equals("diagnostic") ? diagnostic : practice;
            UUID attempt = start(quiz, learner);
            save(quiz, attempt, learner, answers(practiceQuestions(), true, true, true, true));
            expectedCommittedState = committedState(attempt);
            json(submit(quiz, attempt, learner, answers(practiceQuestions(), true, true, true, true)), 200);
            assertEquals(List.of("HISTORY"), faultWitnesses, "the visibility probe must run after real history INSERTs");
            assertEquals("Functions=unknown,Loops=mastered,Variables=mastered", masteries(LEARNER));
            assertEquals("Lesson 1:true/true,Lesson 2:true/true,Lesson 3:true/false", progress(enrollment));
            assertEquals(incomplete, progressId(l2));
            assertEquals(manual, progressId(l3));
            assertEquals("completed", committedValue("SELECT status FROM public.enrollments WHERE id=?", enrollment));
            assertEquals("continue@Lesson 1,skip@Lesson 1,skip@Lesson 2|2", recommendations(enrollment));
            assertEquals("retained history", committedValue("SELECT reason FROM public.path_recommendations WHERE id=?", oldHistory));
            assertEquals("100.00/true/RRRR/graded", attemptState(attempt));
            assertCorrectness(attempt, List.of(true, true, true, true));
            assertTrue(committedState(attempt).contains("mastered"));
        }

        @ParameterizedTest @CsvSource({"MASTERY_WRITE,practice", "COVERAGE,practice", "PARTICIPATION,practice", "HISTORY_INSERT,practice", "HISTORY,practice",
                "MASTERY_WRITE,diagnostic", "COVERAGE,diagnostic", "PARTICIPATION,diagnostic", "HISTORY_INSERT,diagnostic", "HISTORY,diagnostic"})
        void rollbackPreservesExactExistingRowsAndCompletionThenDeliberateResubmitCommits(Ad13Fault point, String kind) throws Exception {
            UUID incomplete = progressRow(l2, false);
            UUID manual = progressRow(l3, true);
            mastery(LEARNER, s1, "learning");
            mastery(LEARNER, s3, "unknown");
            historyRow();
            UUID quiz = kind.equals("diagnostic") ? diagnostic : practice;
            UUID attempt = start(quiz, learner);
            String all = answers(practiceQuestions(), true, true, true, true);
            save(quiz, attempt, learner, all);
            String before = committedState(attempt);
            expectCompletionAtFault = true;
            ad13Fault = point;
            assertProblem(submit(quiz, attempt, learner, all), 500, null);
            assertEquals(List.of(point.name()), faultWitnesses);
            assertEquals(before, committedState(attempt), "rollback must preserve identities, flags, grading and every pre-existing value");
            ad13Fault = Ad13Fault.NONE;
            json(submit(quiz, attempt, learner, all), 200);
            assertEquals("completed", committedValue("SELECT status FROM public.enrollments WHERE id=?", enrollment));
            assertEquals(incomplete, progressId(l2));
            assertEquals(manual, progressId(l3));
            assertEquals("Lesson 1:true/true,Lesson 2:true/true,Lesson 3:true/false", progress(enrollment));
            assertEquals("Functions=unknown,Loops=mastered,Variables=mastered", masteries(LEARNER));
            assertEquals("continue@Lesson 1,skip@Lesson 1,skip@Lesson 2|2", recommendations(enrollment));
            String after = committedState(attempt);
            json(submit(quiz, attempt, learner, all), 200);
            assertEquals(after, committedState(attempt), "a repeated submission cannot rewrite committed rows");
        }

        @Test void courseParticipationWithoutTheHeldRootRollsBackAnEarlierRealMasteryWrite() {
            UUID attempt = startForRootRefusal();
            String before = committedState(attempt);
            assertThrows(IllegalStateException.class, () -> outer(TransactionDefinition.ISOLATION_READ_COMMITTED, false)
                    .executeWithoutResult(status -> {
                        masteryRows.storeState(LEARNER, s1, MasteryState.MASTERED);
                        participation.applyMasterySkips(COURSE, LEARNER, Set.of(l1));
                    }));
            assertEquals(before, committedState(attempt));
        }

        private UUID startForRootRefusal() {
            return as(LEARNER, Role.LEARNER, () -> liveAttempts.start(COURSE, practice).attempt().attemptId());
        }

        private UUID progressRow(UUID lesson, boolean completed) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO public.lesson_progress (id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES (?,?,?,?,false)",
                    id, enrollment, lesson, completed);
            return id;
        }

        private UUID progressId(UUID lesson) {
            return UUID.fromString(committedValue("SELECT id::text FROM public.lesson_progress WHERE enrollment_id='" + enrollment
                    + "' AND lesson_id=?", lesson));
        }

        private UUID historyRow() {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO public.path_recommendations (id,enrollment_id,lesson_id,recommendation_type,reason,recommended_at) "
                    + "VALUES (?,?,?,'continue','retained history',?)", id, enrollment, l1, OffsetDateTime.parse("2020-01-01T00:00:00Z"));
            retainedHistoryRows++;
            return id;
        }

        /** One SQL snapshot, fresh autocommit connection, full row values including IDs and timestamps. */
        private String committedState(UUID attempt) {
            String sql = "SELECT jsonb_build_object('attempt',(SELECT to_jsonb(a) FROM public.attempts a WHERE id=?),"
                    + "'answers',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.position) FROM public.attempt_answers x WHERE attempt_id=?),"
                    + "'mastery',(SELECT jsonb_agg(to_jsonb(m) ORDER BY m.id) FROM public.learner_skill_masteries m "
                    + "JOIN public.skills s ON s.id=m.skill_id WHERE m.user_id=? AND s.course_id=?),"
                    + "'progress',(SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id) FROM public.lesson_progress p WHERE enrollment_id=?),"
                    + "'enrollment',(SELECT to_jsonb(e) FROM public.enrollments e WHERE id=?),"
                    + "'history',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM public.path_recommendations r WHERE enrollment_id=?))::text";
            return committedValue(sql, attempt, attempt, LEARNER, COURSE, enrollment, enrollment, enrollment);
        }

        private String committedAdaptiveState() {
            // Reuse the same coherent row snapshot, excluding the intentionally finalized Attempt/answers.
            return committedValue("SELECT (?::jsonb - 'attempt' - 'answers')::text", committedState(null));
        }

        private String committedValue(String sql, Object... args) {
            try (Connection connection = dataSource.getConnection(); PreparedStatement read = connection.prepareStatement(sql)) {
                assertTrue(connection.getAutoCommit(), "the observer must never join Spring's submission unit");
                if (org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive()) {
                    try (var identity = connection.createStatement(); var row = identity.executeQuery("SELECT txid_current()")) {
                        assertTrue(row.next());
                        assertNotEquals(publisherTransaction, row.getLong(1), "the observer needs a different physical transaction");
                    }
                }
                for (int i=0; i<args.length; i++) read.setObject(i+1, args[i]);
                try (ResultSet row = read.executeQuery()) {
                    assertTrue(row.next());
                    String value = row.getString(1);
                    assertFalse(row.next());
                    return value;
                }
            } catch (SQLException failure) {
                throw new IllegalStateException(failure);
            }
        }

        private void assertCorrectness(UUID attempt, List<Boolean> expected) {
            assertEquals(expected.toString(), committedValue("SELECT '[' || string_agg(is_correct::text, ', ' ORDER BY position) "
                    + "|| ']' FROM public.attempt_answers WHERE attempt_id=?", attempt));
        }

        private void assertExpiryAndCorrectness(UUID attempt, List<Boolean> expected) {
            assertEquals("true", committedValue("SELECT (submitted_at=expires_at)::text FROM public.attempts WHERE id=?", attempt));
            assertCorrectness(attempt, expected);
        }

        // ---- helpers ----

        /** The spy behind Spring's transactional proxy: stub and verify it, call the proxy. */
        private static <T> T spied(T bean) { return AopTestUtils.getUltimateTargetObject(bean); }

        private List<UUID> practiceQuestions() { return List.of(q1a, q1b, q2a, q2b); }

        private void map(UUID lesson, UUID skill) {
            jdbc.update("INSERT INTO public.lesson_skills (id,lesson_id,skill_id) VALUES (?,?,?)", UUID.randomUUID(), lesson, skill);
        }

        private UUID enroll(UUID user, UUID course) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO public.enrollments (id,user_id,course_id,status) VALUES (?,?,?,'active')", id, user, course);
            return id;
        }

        private void mastery(UUID user, UUID skill, String state) {
            jdbc.update("INSERT INTO public.learner_skill_masteries (id,user_id,skill_id,state) VALUES (?,?,?,?)",
                    UUID.randomUUID(), user, skill, state);
        }

        private UUID otherCourseAttempt() throws Exception {
            UUID skill = skillRow(SECOND, "Other"), question = question(skill, "easy");
            UUID quiz = practiceQuiz(SECOND, "Other", "practice", "published", question);
            enroll(LEARNER, SECOND);
            MvcResult started = http.perform(request(HttpMethod.POST, java.net.URI.create("/api/courses/" + SECOND + "/quizzes/"
                    + quiz + "/attempts")).header(HttpHeaders.AUTHORIZATION, learner)).andReturn();
            assertEquals(201, started.getResponse().getStatus(), started.getResponse().getContentAsString());
            return jdbc.queryForObject("SELECT id FROM public.attempts WHERE quiz_id = ?", UUID.class, quiz);
        }

        private com.codemastery.modules.assessment.application.service.AttemptService at(Instant now) {
            return new com.codemastery.modules.assessment.application.service.AttemptService(attemptRepository, quizzes, grading,
                    courseAccess, identities, courseGuard, skillGraph, Clock.fixed(now, ZoneOffset.UTC), application);
        }

        private com.codemastery.modules.assessment.application.service.AttemptService.AnswersInput input(
                List<UUID> questions, boolean... correct) {
            var items = new ArrayList<com.codemastery.modules.assessment.application.service.AttemptService.AnswerInput>();
            for (int i = 0; i < questions.size(); i++) {
                items.add(new com.codemastery.modules.assessment.application.service.AttemptService.AnswerInput(
                        questions.get(i), correct[i] ? List.of(true, false) : List.of(false, true)));
            }
            return new com.codemastery.modules.assessment.application.service.AttemptService.AnswersInput(items);
        }

        /** True/false keys are [true,false]; a wrong answer selects the other option. */
        private String answers(List<UUID> questions, boolean... correct) {
            var entries = new ArrayList<String>();
            for (int i = 0; i < questions.size(); i++) {
                entries.add("{\"questionId\":\"" + questions.get(i) + "\",\"selectedOptions\":"
                        + (correct[i] ? "[true,false]" : "[false,true]") + "}");
            }
            return "{\"answers\":[" + String.join(",", entries) + "]}";
        }

        private String attemptsPath(UUID quiz) { return "/api/courses/" + COURSE + "/quizzes/" + quiz + "/attempts"; }

        private UUID start(UUID quiz, String token) throws Exception {
            MvcResult result = http.perform(request(HttpMethod.POST, java.net.URI.create(attemptsPath(quiz)))
                    .header(HttpHeaders.AUTHORIZATION, token)).andReturn();
            assertEquals(201, result.getResponse().getStatus(), result.getResponse().getContentAsString());
            return UUID.fromString(JSON.readTree(result.getResponse().getContentAsString()).get("attemptId").asString());
        }

        private void save(UUID quiz, UUID attempt, String token, String body) throws Exception {
            MvcResult result = http.perform(request(HttpMethod.PUT, java.net.URI.create(attemptsPath(quiz) + "/" + attempt + "/answers"))
                    .header(HttpHeaders.AUTHORIZATION, token).contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
            assertEquals(200, result.getResponse().getStatus(), result.getResponse().getContentAsString());
        }

        private MvcResult submit(UUID quiz, UUID attempt, String token, String body) throws Exception {
            return http.perform(request(HttpMethod.POST, java.net.URI.create(attemptsPath(quiz) + "/" + attempt + "/submission"))
                    .header(HttpHeaders.AUTHORIZATION, token).contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
        }

        private Instant expiresAt(UUID attempt) {
            return jdbc.queryForObject("SELECT expires_at FROM public.attempts WHERE id = ?", OffsetDateTime.class, attempt).toInstant();
        }

        private String submitted(UUID attempt) {
            return String.valueOf(jdbc.queryForObject("SELECT submitted_at IS NOT NULL FROM public.attempts WHERE id = ?",
                    Boolean.class, attempt));
        }

        private int count(String sql, UUID parameter) { return jdbc.queryForObject(sql, Integer.class, parameter); }

        /** Masks visible to the current connection (including uncommitted hook reads): R = key, W = wrong. */
        private String masks(UUID attempt) {
            return jdbc.queryForObject("SELECT string_agg(CASE WHEN selected_options = ARRAY[true,false] THEN 'R' "
                    + "WHEN selected_options = ARRAY[false,true] THEN 'W' ELSE '?' END, '' ORDER BY position) "
                    + "FROM public.attempt_answers WHERE attempt_id = ?", String.class, attempt);
        }

        private String attemptState(UUID attempt) {
            return jdbc.queryForObject("SELECT coalesce(a.score_percentage::text, '-') || '/' || (a.submitted_at IS NOT NULL) "
                    + "|| '/' || ? || '/' || CASE WHEN bool_and(x.is_correct IS NOT NULL) THEN 'graded' "
                    + "WHEN bool_and(x.is_correct IS NULL) THEN 'ungraded' ELSE 'mixed' END "
                    + "FROM public.attempts a JOIN public.attempt_answers x ON x.attempt_id = a.id WHERE a.id = ? "
                    + "GROUP BY a.id", String.class, masks(attempt), attempt);
        }

        private String masteries(UUID user) {
            return jdbc.queryForObject("SELECT coalesce(string_agg(s.name || '=' || m.state, ',' ORDER BY s.name), '') "
                    + "FROM public.learner_skill_masteries m JOIN public.skills s ON s.id = m.skill_id "
                    + "WHERE m.user_id = ? AND s.course_id = ?", String.class, user, COURSE);
        }

        private String progress(UUID enrollmentId) {
            return jdbc.queryForObject("SELECT coalesce(string_agg(l.title || ':' || p.completed || '/' || p.mastery_skipped, ',' "
                    + "ORDER BY l.position), '') FROM public.lesson_progress p JOIN public.lessons l ON l.id = p.lesson_id "
                    + "WHERE p.enrollment_id = ?", String.class, enrollmentId);
        }

        /** Rows by type@title in a stable text order, then the number of distinct run instants. */
        private String recommendations(UUID enrollmentId) {
            return jdbc.queryForObject("SELECT coalesce(string_agg(r.recommendation_type || '@' || l.title, ',' "
                    + "ORDER BY r.recommendation_type, l.position), '') || '|' || count(DISTINCT r.recommended_at) "
                    + "FROM public.path_recommendations r JOIN public.lessons l ON l.id = r.lesson_id "
                    + "WHERE r.enrollment_id = ?", String.class, enrollmentId);
        }

        private List<String> reasons(UUID enrollmentId) {
            return jdbc.queryForList("SELECT r.reason FROM public.path_recommendations r JOIN public.lessons l ON l.id = r.lesson_id "
                    + "WHERE r.enrollment_id = ? ORDER BY (r.recommendation_type <> 'skip'), l.position", String.class, enrollmentId);
        }

        private Map<String, String> states(JsonNode map) {
            var result = new java.util.HashMap<String, String>();
            map.get("skills").forEach(skill -> result.put(skill.get("id").asString(), skill.get("state").asString()));
            return result;
        }

        /** Every matching registration counts, including generic listeners. Only the exact security
         * infrastructure instance is exempted, after checking its delegates cannot consume this payload. */
        private List<Object> matchingListeners(Object payload) {
            Object multicaster = application.getBean(
                    org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME);
            assertEquals(org.springframework.context.event.SimpleApplicationEventMulticaster.class, multicaster.getClass());
            assertNull(org.springframework.test.util.ReflectionTestUtils.getField(multicaster, "taskExecutor"));
            assertNull(org.springframework.test.util.ReflectionTestUtils.getField(multicaster, "errorHandler"));
            var event = new org.springframework.context.PayloadApplicationEvent<>(application, payload);
            return matchingListeners(event, event.getResolvableType());
        }

        private List<Object> matchingListeners(org.springframework.context.ApplicationEvent event, org.springframework.core.ResolvableType eventType) {
            return MasteryProgressTransactionIntegrationTest.matchingListeners(application, publicationMulticaster, event, eventType);
        }

        private void assertApprovedQuizSubscribers(Object payload) throws NoSuchMethodException {
            var event = new org.springframework.context.PayloadApplicationEvent<>(application, payload);
            assertApprovedQuizSubscribers(event, event.getResolvableType());
        }

        private void assertApprovedQuizSubscribers(org.springframework.context.ApplicationEvent event,
                org.springframework.core.ResolvableType type) throws NoSuchMethodException {
            MasteryProgressTransactionIntegrationTest.assertApprovedQuizSubscribers(application, publicationMulticaster, event, type);
        }

    }
}
