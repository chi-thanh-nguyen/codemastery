package com.codemastery.integration;


import com.codemastery.modules.assessment.application.service.AttemptService;
import com.codemastery.modules.assessment.application.service.AssignmentService;
import com.codemastery.modules.assessment.application.service.SubmissionService;
import com.codemastery.modules.interaction.application.listener.NotificationEventListener;
import com.codemastery.modules.interaction.application.service.NotificationService;
import com.codemastery.modules.interaction.domain.repository.NotificationRepository;
import com.codemastery.modules.course.application.event.ContentPublishedEvent;
import com.codemastery.modules.assessment.application.event.AssignmentGradedEvent;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent;
import com.codemastery.modules.adaptive.application.event.RecommendationCreatedEvent;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.util.AopTestUtils;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;

import com.codemastery.modules.admin.application.service.AuditLogService;
import com.codemastery.modules.admin.domain.model.AuditAction;
import com.codemastery.modules.admin.domain.model.AuditLog;
import com.codemastery.modules.auth.domain.model.Role;
import com.codemastery.modules.auth.infrastructure.persistence.entity.UserEntity;
import com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Real-PostgreSQL Interaction/Admin suite approved by ADR012 section 19.3
 * ({@code CT14-INTEGRATION-PLACEMENT-2026-11-15-r1}).
 *
 * <p>IN10 (#184) contributes the CT31.consistency guarantees that {@link AuditLogService#record} owns
 * (B7-O07, recording side): the audit row commits only with its caller's unit, an audit-insert failure
 * rolls the caller's change back, a later failure removes the audit row, the caller's pending JPA-managed
 * changes are written before the audit insert, and recording never runs or commits on its own. The caller's
 * "change" here is a test-only fixture write of an unrelated {@code users.display_name} (by JDBC, or through
 * JPA and still pending), not a CT12 or CT32 mutation: B7-O07's per-action catalogue rows and no-op
 * cases belong to IN11, IN20 and IN21, which add their audited actions to this suite. Every outcome is
 * checked through an independent committed read on a separate connection, and committed fixtures are
 * removed in FK-safe order after each test (ADR008 section 5).
 */
@DirtiesContext
@org.springframework.context.annotation.Import(InteractionAdminIntegrationTest.ContentProbe.class)
class InteractionAdminIntegrationTest extends AbstractIntegrationTest {

    private static final String JWT_SECRET = ephemeralJwtSecret();
    private static final String FOREIGN_KEY_VIOLATION = "23503";
    private static final String READ_ONLY_TRANSACTION = "25006";
    private static final String CHECK_VIOLATION = "23514";

    private static String ephemeralJwtSecret() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    @DynamicPropertySource
    static void provideEphemeralJwtSecret(DynamicPropertyRegistry registry) {
        registry.add("JWT_SECRET", () -> JWT_SECRET);
    }

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private AuditLogService audit;

    @PersistenceContext
    private EntityManager entityManager;

    private final List<UUID> users = new ArrayList<>();
    private UUID admin;
    private UUID fixtureTarget;

    @BeforeEach
    void fixtures() {
        admin = user("admin", "IN10 Atomicity Admin");
        fixtureTarget = user("learner", "Original name");
    }

    @AfterEach
    void removeFixtures() {
        SecurityContextHolder.clearContext();
        cleanupSharedPostgresql(() -> {
            for (UUID id : users) jdbc.update("DELETE FROM public.audit_logs WHERE actor_id = ?", id);
            for (UUID id : users) jdbc.update("DELETE FROM public.refresh_sessions WHERE user_id = ?", id);
            for (UUID id : users) jdbc.update("DELETE FROM public.notifications WHERE user_id = ?", id);
            for (UUID id : users) jdbc.update("DELETE FROM public.users WHERE id = ?", id);
            users.clear();
        });
    }

    // Shared infrastructure qualification; no production behavior or IN20 oracle is replaced.
    @org.springframework.test.context.NestedTestConfiguration(
            org.springframework.test.context.NestedTestConfiguration.EnclosingConfiguration.OVERRIDE)
    static class PoolLifecycleFixture extends AbstractIntegrationTest {
        private static final String KEY = ephemeralJwtSecret();
        @DynamicPropertySource static void lifecycleProperties(DynamicPropertyRegistry registry) {
            registry.add("JWT_SECRET", () -> KEY);
        }
    }

    @Test void sharedPostgresqlContextClosesItsPoolAtTheClassBoundary() throws Exception {
        var manager = new org.springframework.test.context.TestContextManager(PoolLifecycleFixture.class);
        manager.beforeTestClass();
        var fixtureContext = (org.springframework.context.ConfigurableApplicationContext)
                manager.getTestContext().getApplicationContext();
        var pool = fixtureContext.getBean(javax.sql.DataSource.class).unwrap(com.zaxxer.hikari.HikariDataSource.class);
        int pid;
        try {
            try (var connection = pool.getConnection(); var statement = connection.createStatement();
                 var rows = statement.executeQuery("SELECT pg_backend_pid()")) {
                assertTrue(rows.next()); pid = rows.getInt(1);
            }
            manager.afterTestClass();
            assertTrue(pool.isClosed(), "Spring must dispose the pool before another class starts");
            assertFalse(fixtureContext.isActive());
            assertTrue(POSTGRES.isRunning(), "Context disposal must not stop the shared JVM container");
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE pid=?", Integer.class, pid));
        } finally {
            fixtureContext.close(); // Also release resources when the negative control intentionally fails.
        }
    }

    @Test void boundedWorkerCloseFencesLateWritesAndFailedLifecycleMethods() throws Throwable {
        var delegate = java.util.concurrent.Executors.newSingleThreadExecutor();
        var pool = boundedWorkers(delegate, java.time.Duration.ofMillis(30));
        var started = new java.util.concurrent.CountDownLatch(1);
        var release = new java.util.concurrent.CountDownLatch(1);
        var worker = pool.submit(() -> {
            started.countDown();
            while (release.getCount() != 0) {
                try { release.await(); }
                catch (InterruptedException ignored) { /* JDBC cancellation need not terminate work. */ }
            }
        });
        Throwable simulated = null;
        try {
            assertTrue(started.await(5, java.util.concurrent.TimeUnit.SECONDS));
            Thread.currentThread().interrupt();
            simulated = assertThrows(IllegalStateException.class, pool::close);
            assertTrue(Thread.currentThread().isInterrupted());
            assertFalse(delegate.isTerminated(), "A cancelled Future is not termination evidence");
            assertEquals(simulated, isolationLoss());
            assertThrows(IllegalStateException.class, () -> cleanupSharedPostgresql(() -> {
                throw new AssertionError("late worker must fence deletion");
            }));
            var guard = new SharedCleanup();
            var released = new AtomicBoolean();
            guard.interceptAfterEachMethod(() -> { released.set(true); return null; }, null, null);
            assertTrue(released.get(), "Isolation loss must not block lifecycle resource release");
        } finally {
            Thread.interrupted(); release.countDown();
            worker.get(5, java.util.concurrent.TimeUnit.SECONDS);
            shutdownWorkers(delegate);
            if (simulated != null) assertTrue(clearSimulatedIsolationLoss(simulated));
        }
        var cleanupFailure = new IllegalStateException("simulated lifecycle failure");
        try {
            assertSame(cleanupFailure, assertThrows(IllegalStateException.class, () ->
                    new SharedCleanup().interceptAfterEachMethod(() -> { throw cleanupFailure; }, null, null)));
            assertSame(cleanupFailure, isolationLoss());
        } finally {
            assertTrue(clearSimulatedIsolationLoss(cleanupFailure));
        }
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"preexisting", "release-failure", "interrupt"})
    void realJunitLifecycleReleasesResourcesButFencesMutationsAndLaterTests(String scenario,
            @org.junit.jupiter.api.io.TempDir java.nio.file.Path output) throws Exception {
        runLifecycle(new LifecycleState(scenario), output);
    }

    private void runLifecycle(LifecycleState state, java.nio.file.Path output) throws Exception {
        String scenario = state.scenario;
        try (state) {
            state.start();
            LifecycleFixture.state = state;
            var engine = java.util.ServiceLoader.load(org.junit.platform.engine.TestEngine.class).stream()
                    .map(java.util.ServiceLoader.Provider::get).filter(value -> value.getId().equals("junit-jupiter"))
                    .findFirst().orElseThrow();
            var parameters = new org.junit.platform.engine.ConfigurationParameters() {
                public java.util.Optional<String> get(String key) { return java.util.Optional.empty(); }
                public java.util.Optional<Boolean> getBoolean(String key) { return java.util.Optional.empty(); }
                public java.util.Set<String> keySet() { return java.util.Set.of(); }
            };
            var request = new org.junit.platform.engine.EngineDiscoveryRequest() {
                public <T extends org.junit.platform.engine.DiscoverySelector> List<T> getSelectorsByType(Class<T> type) {
                    var selector = org.junit.platform.engine.discovery.DiscoverySelectors.selectClass(LifecycleFixture.class);
                    return type.isInstance(selector) ? List.of(type.cast(selector)) : List.of();
                }
                public <T extends org.junit.platform.engine.DiscoveryFilter<?>> List<T> getFiltersByType(Class<T> type) { return List.of(); }
                public org.junit.platform.engine.ConfigurationParameters getConfigurationParameters() { return parameters; }
                public org.junit.platform.engine.OutputDirectoryCreator getOutputDirectoryCreator() {
                    return new org.junit.platform.engine.OutputDirectoryCreator() {
                        public java.nio.file.Path getRootDirectory() { return output; }
                        public java.nio.file.Path createOutputDirectory(org.junit.platform.engine.TestDescriptor descriptor)
                                throws java.io.IOException { return java.nio.file.Files.createTempDirectory(output, "junit-lifecycle-"); }
                    };
                }
            };
            var results = new ArrayList<org.junit.platform.engine.TestExecutionResult>();
            var skipped = new AtomicBoolean();
            var listener = new org.junit.platform.engine.EngineExecutionListener() {
                @Override public void executionFinished(org.junit.platform.engine.TestDescriptor descriptor,
                        org.junit.platform.engine.TestExecutionResult result) {
                    if (descriptor.isTest()) results.add(result);
                }
                @Override public void executionSkipped(org.junit.platform.engine.TestDescriptor descriptor, String reason) { skipped.set(true); }
            };
            var descriptor = engine.discover(request, org.junit.platform.engine.UniqueId.forEngine(engine.getId()));
            try (var sessionStore = new org.junit.platform.engine.support.store.NamespacedHierarchicalStore<org.junit.platform.engine.support.store.Namespace>(null);
                 var store = sessionStore.newChild()) {
                engine.execute(org.junit.platform.engine.ExecutionRequest.create(descriptor, listener, parameters,
                        request.getOutputDirectoryCreator(), store, org.junit.platform.engine.CancellationToken.disabled()));
            }
            assertEquals(2, results.size()); assertFalse(skipped.get());
            assertTrue(results.stream().allMatch(result -> result.getStatus() == org.junit.platform.engine.TestExecutionResult.Status.FAILED));
            assertTrue(results.stream().anyMatch(result -> result.getThrowable().orElseThrow() == state.primary),
                    "JUnit must retain the body failure with teardown failures suppressed");
            assertEquals(1, state.bodies, "The next test must fail before its body can validate uncertain fixtures");
            assertEquals(2, state.releases, "Both actual AfterEach invocations must attempt release");
            assertEquals(0, state.mutations); assertTrue(state.afterAll);
            assertTrue(state.connection.isClosed()); assertTrue(state.workers.isTerminated());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE pid=?", Integer.class, state.pid));
            assertSame(scenario.equals("release-failure") ? state.releaseFailure : state.loss, isolationLoss());
            if (scenario.equals("release-failure")) assertTrue(List.of(state.releaseFailure.getSuppressed()).contains(state.secondary));
            if (scenario.equals("interrupt")) assertTrue(state.interruptPreserved);
        } finally {
            // Clear only this simulated failure, after every real resource has been settled.
            LifecycleFixture.state = null;
            Thread.interrupted();
            var simulated = scenario.equals("release-failure") ? state.releaseFailure : state.loss;
            if (isolationLoss() == simulated) clearSimulatedIsolationLoss(simulated);
        }
    }

    @Test void aSimulationCannotClearAnIndependentLaterIsolationLoss() {
        var first = new IllegalStateException("simulated first isolation loss");
        var later = new IllegalStateException("simulated independent later isolation loss");
        try {
            recordIsolationLoss(first); recordIsolationLoss(later);
            assertSame(first, isolationLoss(), "The first cause must remain authoritative");
            assertFalse(clearSimulatedIsolationLoss(first), "Clearing one simulation must not erase a later loss");
            var refusal = assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
            assertSame(first, refusal.getCause());
            assertEquals(List.of(later), List.of(refusal.getSuppressed()), "Later independent losses must be reported");
        } finally {
            if (isolationLoss() != null) assertTrue(clearSimulatedIsolationLosses(first, java.util.Set.of(first, later)));
        }
    }

    @Test void partialLifecycleSetupStillReleasesBothResources(
            @org.junit.jupiter.api.io.TempDir java.nio.file.Path output) throws Exception {
        var state = new LifecycleState("setup");
        assertSame(state.setupFailure, assertThrows(IllegalStateException.class, () -> runLifecycle(state, output)));
        assertTrue(state.connection.isClosed());
        assertTrue(state.workers.isTerminated());
    }

    static final class LifecycleState implements AutoCloseable {
        final String scenario;
        java.sql.Connection connection;
        final java.util.concurrent.ExecutorService workers = java.util.concurrent.Executors.newSingleThreadExecutor();
        int pid;
        final IllegalStateException setupFailure = new IllegalStateException("simulated setup failure");
        final IllegalStateException primary = new IllegalStateException("simulated test body failure");
        final IllegalStateException loss = new IllegalStateException("simulated prior isolation loss");
        final IllegalStateException releaseFailure = new IllegalStateException("simulated rollback failure");
        final IllegalStateException secondary = new IllegalStateException("simulated secondary release failure");
        int bodies, releases, mutations;
        boolean afterAll, interruptPreserved;
        LifecycleState(String scenario) { this.scenario = scenario; }
        void start() throws Exception {
            connection = java.sql.DriverManager.getConnection(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
            connection.setAutoCommit(false);
            try (var statement = connection.createStatement(); var row = statement.executeQuery("SELECT pg_backend_pid()")) {
                assertTrue(row.next()); pid = row.getInt(1);
            }
            if (scenario.equals("setup")) throw setupFailure;
            workers.submit(() -> {}).get(5, java.util.concurrent.TimeUnit.SECONDS);
        }
        @Override public void close() {
            releaseResources(() -> {
                try {
                    if (connection != null) connection.close();
                } catch (java.sql.SQLException failure) {
                    throw new IllegalStateException(failure);
                }
            }, () -> shutdownWorkers(workers));
        }
    }

    /** Selected only by the inner JUnit engine; deliberately has no Spring/database superclass. */
    @org.junit.jupiter.api.TestMethodOrder(org.junit.jupiter.api.MethodOrderer.OrderAnnotation.class)
    static class LifecycleFixture extends IntegrationTestLifecycle {
        static LifecycleState state;
        @Test @org.junit.jupiter.api.Order(1) void loseIsolation() {
            state.bodies++;
            if (!state.scenario.equals("release-failure")) recordIsolationLoss(state.loss);
            throw state.primary;
        }
        @Test @org.junit.jupiter.api.Order(2) void uncertainResultMustNotRun() { state.bodies++; }
        @AfterEach void releaseThenFence() {
            state.releases++;
            if (state.scenario.equals("interrupt")) Thread.currentThread().interrupt();
            try {
                releaseResources(
                        () -> {
                            try {
                                if (!state.connection.isClosed()) state.connection.rollback();
                            } catch (java.sql.SQLException failure) { throw new IllegalStateException(failure); }
                        },
                        () -> {
                            try { state.connection.close(); } catch (java.sql.SQLException failure) { throw new IllegalStateException(failure); }
                            if (state.scenario.equals("release-failure") && state.releases == 1) throw state.releaseFailure;
                        },
                        () -> shutdownWorkers(state.workers),
                        () -> { if (state.scenario.equals("release-failure") && state.releases == 1) throw state.secondary; });
                cleanupSharedPostgresql(() -> state.mutations++);
            } finally {
                state.interruptPreserved |= Thread.currentThread().isInterrupted();
                Thread.interrupted();
            }
        }
        @org.junit.jupiter.api.AfterAll static void releaseClassResources() { state.afterAll = true; }
    }

    @Test
    void theAuditRowCommitsTogetherWithTheCallersChangeAndIsInvisibleBeforeTheCommit() {
        signIn(admin, Role.ADMIN);

        AuditLog recorded = writable().execute(status -> {
            changeFixture("Changed name");
            AuditLog row = audit.record(AuditAction.USER_LOCKED, fixtureTarget);
            // Recording never commits on its own (no REQUIRES_NEW): another connection sees nothing yet.
            assertEquals(0, committedAuditRows(admin));
            assertEquals("Original name", committedFixtureName());
            return row;
        });

        assertEquals(1, committedAuditRows(admin));
        assertEquals("Changed name", committedFixtureName());
        assertEquals(List.of(admin + "|user_locked|user|" + fixtureTarget), committedAuditRowText(recorded.getId()));
    }

    @Test
    void anInjectedAuditInsertFailureRollsBackTheCallersChange() {
        // The injected fault: an authenticated Administrator principal without a users row makes the
        // audit INSERT fail its actor foreign key, inside record() and after the caller's change.
        UUID ghost = UUID.randomUUID();
        signIn(ghost, Role.ADMIN);
        AtomicBoolean continuedAfterRecord = new AtomicBoolean();

        RuntimeException thrown = assertThrows(RuntimeException.class, () -> writable().executeWithoutResult(status -> {
            changeFixture("Changed name");
            audit.record(AuditAction.USER_LOCKED, fixtureTarget);
            continuedAfterRecord.set(true);
        }));

        assertEquals(FOREIGN_KEY_VIOLATION, sqlState(thrown));
        assertFalse(continuedAfterRecord.get(), "the insert failure surfaces from record(), not at commit");
        assertEquals("Original name", committedFixtureName());
        assertEquals(0, committedAuditRows(ghost));
    }

    @Test
    void aFailureAfterRecordingRollsBackTheAuditRowAndTheChange() {
        signIn(admin, Role.ADMIN);

        assertThrows(IllegalStateException.class, () -> writable().executeWithoutResult(status -> {
            changeFixture("Changed name");
            audit.record(AuditAction.COURSE_HIDDEN, UUID.randomUUID());
            throw new IllegalStateException("synthetic failure after the audit insert");
        }));

        assertEquals(0, committedAuditRows(admin));
        assertEquals("Original name", committedFixtureName());
    }

    /**
     * CT31.consistency lock order (ADR012 section 7.2): the caller's own writes precede the audit insert.
     * Here the caller's change is a JPA-managed update still pending in the persistence context. Within one
     * flush Hibernate executes queued inserts before queued updates, so only the flush that {@code record}
     * performs before persisting keeps the caller's UPDATE ahead of the audit INSERT. PostgreSQL's
     * {@code cmin} (the command identifier within the writing transaction) shows which row was written first.
     */
    @Test
    void aPendingJpaManagedChangeIsWrittenBeforeTheAuditInsert() {
        signIn(admin, Role.ADMIN);

        long[] commandIds = writable().execute(status -> {
            changeFixtureThroughJpa("Managed name");
            // Still pending: a plain JDBC read on the transaction's connection does not flush Hibernate.
            assertEquals("Original name", jdbc.queryForObject(
                    "SELECT display_name FROM public.users WHERE id = ?", String.class, fixtureTarget));

            AuditLog row = audit.record(AuditAction.USER_LOCKED, fixtureTarget);

            return new long[] {
                    commandId("SELECT cmin::text::bigint FROM public.users WHERE id = ?", fixtureTarget),
                    commandId("SELECT cmin::text::bigint FROM public.audit_logs WHERE id = ?", row.getId())};
        });

        assertTrue(commandIds[0] < commandIds[1], () -> "the caller's UPDATE (command " + commandIds[0]
                + ") must be written before the audit INSERT (command " + commandIds[1] + ")");
        assertEquals("Managed name", committedFixtureName());
        assertEquals(1, committedAuditRows(admin));
    }

    /**
     * A failure of the caller's pending JPA-managed change surfaces from {@code record} before the audit
     * INSERT runs. The pending UPDATE breaks {@code ck_users_text} and the audit INSERT would break its actor
     * foreign key, so the reported SQLSTATE shows which statement executed first. Nothing commits.
     */
    @Test
    void aFailingPendingJpaManagedChangeSurfacesBeforeTheAuditInsert() {
        UUID ghost = UUID.randomUUID();
        signIn(ghost, Role.ADMIN);
        AtomicBoolean continuedAfterRecord = new AtomicBoolean();

        RuntimeException thrown = assertThrows(RuntimeException.class, () -> writable().executeWithoutResult(status -> {
            changeFixtureThroughJpa("   ");
            audit.record(AuditAction.USER_LOCKED, fixtureTarget);
            continuedAfterRecord.set(true);
        }));

        assertEquals(CHECK_VIOLATION, sqlState(thrown), "the caller's UPDATE must execute before the audit INSERT");
        assertFalse(continuedAfterRecord.get(), "the caller's flush failure surfaces from record()");
        assertEquals("Original name", committedFixtureName());
        assertEquals(0, committedAuditRows(ghost));
    }

    @Test
    void recordingRefusesToRunWithoutAWritableCallerTransaction() {
        signIn(admin, Role.ADMIN);

        assertThrows(IllegalTransactionStateException.class,
                () -> audit.record(AuditAction.USER_UNLOCKED, fixtureTarget));

        TransactionTemplate readOnly = writable();
        readOnly.setReadOnly(true);
        RuntimeException thrown = assertThrows(RuntimeException.class,
                () -> readOnly.executeWithoutResult(status -> audit.record(AuditAction.USER_UNLOCKED, fixtureTarget)));

        assertEquals(READ_ONLY_TRANSACTION, sqlState(thrown));
        assertEquals(0, committedAuditRows(admin));
    }

    @Test
    void eachCallRecordsOneRowWithItsOwnIdentifierInTheSameUnit() {
        signIn(admin, Role.ADMIN);
        List<UUID> reports = List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());

        List<UUID> ids = writable().execute(status -> reports.stream()
                .map(report -> audit.record(AuditAction.REPORT_POST_HIDDEN, report).getId()).toList());

        assertEquals(3, ids.stream().distinct().count());
        assertEquals(3, committedAuditRows(admin));
        for (int i = 0; i < reports.size(); i++) {
            assertEquals(List.of(admin + "|report_post_hidden|content_report|" + reports.get(i)),
                    committedAuditRowText(ids.get(i)));
        }
    }

    /** IN11: actual Auth/Admin transactions, locks and credential-free PostgreSQL directory. */
    @Nested
    class UserAdministration {
        @Autowired com.codemastery.modules.admin.application.service.UserManagementService management;
        @Autowired com.codemastery.modules.auth.application.service.UserAccountService accounts;
        @MockitoSpyBean com.codemastery.modules.auth.domain.repository.UserRepository repository;

        /** Real bound sessions for CT12 writes; identity-only fixtures elsewhere retain CT01. */
        private void signIn(UUID userId, Role role) {
            UUID sessionId = UUID.randomUUID();
            jdbc.update("INSERT INTO refresh_sessions(id,user_id,created_at,expires_at) VALUES(?,?,now(),now()+interval '1 hour')",
                    sessionId, userId);
            AuthenticatedUser principal = new AuthenticatedUser(userId, role, sessionId);
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        }

        @BeforeEach void administrator() { signIn(admin, Role.ADMIN); }

        @Autowired com.codemastery.modules.auth.application.service.RefreshSessionService sessions;

        @AfterEach void clearSessionTokens() {
            cleanupSharedPostgresql(
                    () -> jdbc.update("DELETE FROM password_reset_tokens WHERE user_id IN (?,?)", admin, fixtureTarget),
                    () -> jdbc.update("DELETE FROM refresh_tokens WHERE session_id IN (SELECT id FROM refresh_sessions WHERE user_id=?)",fixtureTarget));
        }

        @Test void identityOnlyPrincipalCannotAuthorizeUserWrites() {
            InteractionAdminIntegrationTest.signIn(admin, Role.ADMIN);
            assertThrows(org.springframework.security.core.AuthenticationException.class,
                    () -> management.changeRole(fixtureTarget, "Instructor"));
            assertThrows(org.springframework.security.core.AuthenticationException.class,
                    () -> management.changeAccountStatus(fixtureTarget, "locked"));
            assertEquals("learner/active", committedAccount());
            assertEquals(0, committedAuditRows(admin));
        }

        @ParameterizedTest
        @ValueSource(strings = {"retirement", "revocation", "audit", "after-audit", "before-commit", "commit", "outer-rollback"})
        void accountLockRecoveryEffectsAreAtomicAtEveryFailureBoundary(String boundary) throws Exception {
            byte[] digest = new byte[32]; new SecureRandom().nextBytes(digest);
            jdbc.update("INSERT INTO password_reset_tokens VALUES(?,?,?,now()-interval '1 minute',now()+interval '29 minutes')",
                    UUID.randomUUID(), fixtureTarget, digest);
            UUID session = UUID.randomUUID();
            jdbc.update("INSERT INTO refresh_sessions VALUES(?,?,now(),now()+interval '1 day',NULL)", session, fixtureTarget);
            String fault = "in11_recovery_" + UUID.randomUUID().toString().replace("-", "");
            String table = switch (boundary) {
                case "retirement" -> "password_reset_tokens";
                case "revocation" -> "refresh_sessions";
                default -> "audit_logs";
            };
            boolean sqlFault = Set.of("retirement", "revocation", "audit", "commit").contains(boundary);
            var injected = new IllegalStateException("Controlled recovery completion failure");
            try {
                if (sqlFault) {
                    String row = boundary.equals("retirement") ? "OLD.user_id" : boundary.equals("revocation") ? "NEW.user_id" : "NEW.actor_id";
                    UUID selected = table.equals("audit_logs") ? admin : fixtureTarget;
                    String prior = "EXISTS(SELECT 1 FROM users WHERE id='" + fixtureTarget + "' AND account_status='locked')";
                    if (!boundary.equals("retirement")) prior += " AND NOT EXISTS(SELECT 1 FROM password_reset_tokens WHERE user_id='" + fixtureTarget + "')";
                    if (table.equals("audit_logs")) prior += " AND EXISTS(SELECT 1 FROM refresh_sessions WHERE id='" + session + "' AND revoked_at IS NOT NULL)";
                    if (boundary.equals("commit")) prior += " AND EXISTS(SELECT 1 FROM audit_logs WHERE id=NEW.id)";
                    jdbc.execute("CREATE FUNCTION public." + fault + "() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF " + row + "='" + selected
                            + "' THEN IF NOT (" + prior + ") THEN RAISE EXCEPTION 'missing pending effects' USING ERRCODE='P3400'; END IF; "
                            + "RAISE EXCEPTION 'controlled recovery fault' USING ERRCODE='P3401'; END IF; RETURN "
                            + (boundary.equals("retirement") ? "OLD" : "NEW") + "; END $$");
                    jdbc.execute("CREATE " + (boundary.equals("commit") ? "CONSTRAINT " : "") + "TRIGGER " + fault
                            + (boundary.equals("commit") ? " AFTER INSERT" : boundary.equals("retirement") ? " BEFORE DELETE" : boundary.equals("revocation") ? " BEFORE UPDATE" : " BEFORE INSERT")
                            + " ON " + table + (boundary.equals("commit") ? " DEFERRABLE INITIALLY DEFERRED" : "")
                            + " FOR EACH ROW EXECUTE FUNCTION public." + fault + "()");
                }
                Runnable operation = () -> writable().executeWithoutResult(tx -> {
                    assertTrue(management.changeAccountStatus(fixtureTarget, "locked").changed());
                    Runnable pending = () -> {
                        assertEquals("locked", jdbc.queryForObject("SELECT account_status FROM users WHERE id=?", String.class, fixtureTarget));
                        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM password_reset_tokens WHERE user_id=?", Integer.class, fixtureTarget));
                        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE id=? AND revoked_at IS NOT NULL", Integer.class, session));
                        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
                        // The outer owner has not published any of those pending effects.
                        assertEquals("learner/active", committedAccount());
                        assertEquals(List.of("1"), independentRead("SELECT count(*) FROM password_reset_tokens WHERE user_id=?", fixtureTarget));
                    };
                    pending.run();
                    if (boundary.equals("outer-rollback")) tx.setRollbackOnly();
                    if (boundary.equals("after-audit")) throw injected;
                    if (boundary.equals("before-commit")) TransactionSynchronizationManager.registerSynchronization(
                            new org.springframework.transaction.support.TransactionSynchronization() {
                                @Override public void beforeCommit(boolean readOnly) { pending.run(); throw injected; }
                            });
                });
                if (boundary.equals("outer-rollback")) operation.run();
                else {
                    RuntimeException failure = assertThrows(RuntimeException.class, operation::run);
                    if (sqlFault) assertEquals("P3401", sqlState(failure));
                    else assertSame(injected, failure);
                }
                assertEquals("learner/active", committedAccount());
                assertEquals(List.of("1"), independentRead("SELECT count(*) FROM password_reset_tokens WHERE user_id=?", fixtureTarget));
                assertTrue(java.util.Arrays.equals(digest, jdbc.queryForObject("SELECT token_digest FROM password_reset_tokens WHERE user_id=?", byte[].class, fixtureTarget)));
                assertEquals(List.of("1"), independentRead("SELECT count(*) FROM refresh_sessions WHERE id=? AND revoked_at IS NULL", session));
                assertEquals(0, committedAuditRows(admin));
            } finally {
                if (sqlFault) cleanupSharedPostgresql(
                        () -> jdbc.execute("DROP TRIGGER IF EXISTS " + fault + " ON " + table),
                        () -> jdbc.execute("DROP FUNCTION IF EXISTS public." + fault + "()"));
            }
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void recoveryRetirementUsesOnlyExistingCapabilityPrivileges(boolean deleteGranted) {
            byte[] digest = new byte[32]; new SecureRandom().nextBytes(digest);
            jdbc.update("INSERT INTO password_reset_tokens VALUES(?,?,?,now(),now()+interval '30 minutes')", UUID.randomUUID(), fixtureTarget, digest);
            String role = "in11_recovery_" + UUID.randomUUID().toString().replace("-", "");
            jdbc.execute("CREATE ROLE " + role + " NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS");
            try {
                jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
                jdbc.execute("GRANT SELECT,INSERT" + (deleteGranted ? ",DELETE" : "") + " ON password_reset_tokens TO " + role);
                Runnable operation = () -> writable().executeWithoutResult(tx -> {
                    repository.lockAdministrationTarget(fixtureTarget);
                    jdbc.execute("SET LOCAL ROLE " + role);
                    assertEquals(role, jdbc.queryForObject("SELECT current_user", String.class));
                    repository.retirePasswordResetCapability(fixtureTarget);
                    repository.retirePasswordResetCapability(fixtureTarget); // absent row remains valid
                    assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM password_reset_tokens WHERE user_id=?", Integer.class, fixtureTarget));
                    tx.setRollbackOnly();
                });
                if (deleteGranted) operation.run();
                else assertEquals("42501", sqlState(assertThrows(RuntimeException.class, operation::run)));
                assertEquals(List.of("1"), independentRead("SELECT count(*) FROM password_reset_tokens WHERE user_id=?", fixtureTarget));
            } finally { cleanupSharedPostgresql(
                    () -> jdbc.execute("DROP OWNED BY " + role), () -> jdbc.execute("DROP ROLE " + role)); }
        }

        @ParameterizedTest @ValueSource(strings = {"valid", "expired", "absent"})
        void recoveryRetirementPreservesScopeRoleAndNoOpSemantics(String capability) {
            byte[] digest = new byte[32]; new SecureRandom().nextBytes(digest);
            if (!capability.equals("absent")) jdbc.update(
                    "INSERT INTO password_reset_tokens VALUES(?,?,?,now()-interval '1 hour',now()+?::interval)",
                    UUID.randomUUID(), fixtureTarget, digest, capability.equals("expired") ? "-1 minute" : "29 minutes");
            byte[] other = new byte[32]; new SecureRandom().nextBytes(other);
            jdbc.update("INSERT INTO password_reset_tokens VALUES(?,?,?,now(),now()+interval '30 minutes')", UUID.randomUUID(), admin, other);
            var original = recoveryState(fixtureTarget);
            var otherOriginal = recoveryState(admin);
            assertTrue(management.changeRole(fixtureTarget, "Instructor").changed());
            assertEquals(original, recoveryState(fixtureTarget));
            assertFalse(management.changeRole(fixtureTarget, "Instructor").changed());
            assertEquals(original, recoveryState(fixtureTarget));
            assertFalse(management.changeAccountStatus(fixtureTarget, "active").changed());
            assertEquals(original, recoveryState(fixtureTarget));
            assertTrue(management.changeAccountStatus(fixtureTarget, "locked").changed());
            assertEquals(List.of(), recoveryState(fixtureTarget), "actual lock retires even expired capabilities");
            // Deliberate oracle fixture, not a legitimate recovery issuance on a locked account.
            byte[] lockedDigest = new byte[32]; new SecureRandom().nextBytes(lockedDigest);
            jdbc.update("INSERT INTO password_reset_tokens VALUES(?,?,?,now(),now()+interval '30 minutes')",
                    UUID.randomUUID(), fixtureTarget, lockedDigest);
            var lockedFixture = recoveryState(fixtureTarget);
            assertFalse(management.changeAccountStatus(fixtureTarget, "locked").changed());
            assertEquals(lockedFixture, recoveryState(fixtureTarget));
            assertTrue(management.changeAccountStatus(fixtureTarget, "active").changed());
            assertEquals(lockedFixture, recoveryState(fixtureTarget));
            assertFalse(management.changeAccountStatus(fixtureTarget, "active").changed());
            assertEquals(lockedFixture, recoveryState(fixtureTarget));
            assertEquals(otherOriginal, recoveryState(admin));
            assertEquals(List.of("user_role_set_instructor", "user_locked", "user_unlocked"),
                    independentRead("SELECT action FROM audit_logs WHERE actor_id=? ORDER BY occurred_at,id", admin));
        }

        private List<java.util.Map<String, Object>> recoveryState(UUID userId) {
            return jdbc.queryForList("SELECT id,user_id,encode(token_digest,'hex') AS digest,issued_at,expires_at "
                    + "FROM password_reset_tokens WHERE user_id=?", userId);
        }

        @Test void revokedRefreshCannotReturnAfterUnlockAndLaterFailureRollsBackEverything() {
            var verified=repository.findById(fixtureTarget).orElseThrow();
            var issued=sessions.start(verified,java.util.Optional.empty());
            var afterAudit = new IllegalStateException("after audit");
            assertSame(afterAudit, assertThrows(IllegalStateException.class,()->writable().executeWithoutResult(tx->{
                assertTrue(management.changeAccountStatus(fixtureTarget,"locked").changed());
                assertEquals("locked",jdbc.queryForObject("SELECT account_status FROM users WHERE id=?",String.class,fixtureTarget));
                assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE id=? AND revoked_at IS NOT NULL",Integer.class,issued.sessionId()));
                assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?",Integer.class,admin));
                throw afterAudit;
            })));
            assertEquals("active",jdbc.queryForObject("SELECT account_status FROM users WHERE id=?",String.class,fixtureTarget));
            assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE id=? AND revoked_at IS NULL",Integer.class,issued.sessionId()));
            assertEquals(0,committedAuditRows(admin));
            management.changeAccountStatus(fixtureTarget,"locked");
            assertThrows(org.springframework.security.authentication.BadCredentialsException.class,()->sessions.rotate(issued.refreshToken()));
            management.changeAccountStatus(fixtureTarget,"active");
            assertThrows(org.springframework.security.authentication.BadCredentialsException.class,()->sessions.rotate(issued.refreshToken()));
            assertEquals(2,committedAuditRows(admin));
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void bulkSessionRevocationToleratesBackwardClockWithoutChangingOtherRows(boolean throughAdmin) {
            Instant requested = Instant.now().truncatedTo(ChronoUnit.MICROS);
            Instant future = requested.plusSeconds(3600), past = requested.minusSeconds(3600);
            UUID older = UUID.randomUUID(), newer = UUID.randomUUID(), revoked = UUID.randomUUID(), unrelated = UUID.randomUUID();
            jdbc.update("INSERT INTO refresh_sessions VALUES(?,?,?,?,NULL),(?,?,?,?,NULL),(?,?,?,?,?),(?,?,?,?,NULL)",
                    older, fixtureTarget, java.sql.Timestamp.from(past), java.sql.Timestamp.from(future.plusSeconds(3600)),
                    newer, fixtureTarget, java.sql.Timestamp.from(future), java.sql.Timestamp.from(future.plusSeconds(3600)),
                    revoked, fixtureTarget, java.sql.Timestamp.from(past), java.sql.Timestamp.from(future.plusSeconds(3600)), java.sql.Timestamp.from(past),
                    unrelated, admin, java.sql.Timestamp.from(past), java.sql.Timestamp.from(future.plusSeconds(3600)));
            if (throughAdmin) assertTrue(management.changeAccountStatus(fixtureTarget, "locked").changed());
            else assertEquals(2, writable().<Integer>execute(tx -> repository.revokeRefreshSessionsOfUser(fixtureTarget, requested)));
            Instant olderRevocation = jdbc.queryForObject("SELECT revoked_at FROM refresh_sessions WHERE id=?", java.sql.Timestamp.class, older).toInstant();
            if (throughAdmin) {
                assertFalse(olderRevocation.isBefore(requested));
                assertFalse(olderRevocation.isAfter(Instant.now()));
                assertEquals("learner/locked", committedAccount());
            } else assertEquals(requested, olderRevocation);
            assertEquals(future, jdbc.queryForObject("SELECT revoked_at FROM refresh_sessions WHERE id=?", java.sql.Timestamp.class, newer).toInstant());
            assertEquals(past, jdbc.queryForObject("SELECT revoked_at FROM refresh_sessions WHERE id=?", java.sql.Timestamp.class, revoked).toInstant());
            assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE id=? AND revoked_at IS NULL",Integer.class,unrelated));
            assertEquals(throughAdmin ? 1 : 0, committedAuditRows(admin));
            assertEquals(0, writable().<Integer>execute(tx -> repository.revokeRefreshSessionsOfUser(fixtureTarget, requested)));
        }

        @ParameterizedTest @ValueSource(booleans={false,true})
        void sessionIssuanceAndAccountLockSerializeInBothOrders(boolean issuanceFirst) throws Exception {
            var verified=repository.findById(fixtureTarget).orElseThrow();
            CountDownLatch held=new CountDownLatch(1),release=new CountDownLatch(1);
            var holderPid=new java.util.concurrent.atomic.AtomicInteger();
            var waiterPid=new java.util.concurrent.atomic.AtomicInteger();
            doAnswer(call->{
                int pid=jdbc.queryForObject("SELECT pg_backend_pid()",Integer.class);
                if(!issuanceFirst) waiterPid.set(pid);
                Object result=call.callRealMethod();
                if(issuanceFirst) {holderPid.set(pid);held.countDown();assertTrue(release.await(10,TimeUnit.SECONDS));}
                return result;
            }).when(repository).lockUserForSessionIssue(fixtureTarget);
            doAnswer(call->{
                int pid=jdbc.queryForObject("SELECT pg_backend_pid()",Integer.class);
                if(issuanceFirst) waiterPid.set(pid);
                Object result=call.callRealMethod();
                if(!issuanceFirst) {holderPid.set(pid);held.countDown();assertTrue(release.await(10,TimeUnit.SECONDS));}
                return result;
            }).when(repository).lockAdministrationTarget(fixtureTarget);
            java.util.concurrent.Callable<Object> lock=()->{signIn(admin,Role.ADMIN);try{return management.changeAccountStatus(fixtureTarget,"locked");}finally{SecurityContextHolder.clearContext();}};
            java.util.concurrent.Callable<Object> issue=()->{
                try{return sessions.start(verified,java.util.Optional.empty());}
                catch(org.springframework.security.authentication.BadCredentialsException rejected){if(issuanceFirst)throw rejected;return rejected;}
            };
            try(var pool=boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2))) {
                var first=pool.submit(issuanceFirst?issue:lock);
                try {
                    assertTrue(held.await(10,TimeUnit.SECONDS));
                    var second=pool.submit(issuanceFirst?lock:issue);
                    awaitDatabaseLock(waiterPid);
                    assertTrue(jdbc.queryForObject("SELECT ? = ANY(pg_blocking_pids(?))",Boolean.class,holderPid.get(),waiterPid.get()));
                    assertFalse(second.isDone());
                    release.countDown();
                    Object firstResult=first.get(15,TimeUnit.SECONDS),secondResult=second.get(15,TimeUnit.SECONDS);
                    var changed=assertInstanceOf(com.codemastery.modules.admin.application.service.UserManagementService.AdminUserOutcome.class,
                            issuanceFirst?secondResult:firstResult);
                    assertTrue(changed.changed());
                    if(issuanceFirst) {
                        var issued=assertInstanceOf(com.codemastery.modules.auth.application.service.RefreshSessionService.IssuedSession.class,firstResult);
                        assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE id=? AND revoked_at IS NOT NULL",Integer.class,issued.sessionId()));
                        assertThrows(org.springframework.security.authentication.BadCredentialsException.class,()->sessions.rotate(issued.refreshToken()));
                    } else {
                        assertInstanceOf(org.springframework.security.authentication.BadCredentialsException.class,secondResult);
                        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE user_id=?",Integer.class,fixtureTarget));
                    }
                    assertEquals("locked",jdbc.queryForObject("SELECT account_status FROM users WHERE id=?",String.class,fixtureTarget));
                    assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE user_id=? AND revoked_at IS NULL",Integer.class,fixtureTarget));
                } finally {release.countDown();}
            } finally {org.mockito.Mockito.reset(repository);}
        }

        @Test void directoryEscapesWildcardsAndUsesBoundedStablePages() {
            UUID literal = user("learner", "Literal %_\\ 🚀 École");
            UUID other = user("instructor", "Literal abc");
            for (String query : List.of("%", "_", "\\", "🚀", "éCOLE")) {
                var page = management.list("  " + query + "  ", null, null, 0, 20);
                assertEquals(List.of(literal), page.content().stream().map(u -> u.userId()).toList());
            }
            var filtered = management.list(null, "Instructor", "active", 0, 1);
            assertEquals(other, filtered.content().getFirst().userId());
            var huge = management.list(null, null, null, Integer.MAX_VALUE, 100);
            assertTrue(huge.content().isEmpty()); assertTrue(huge.totalElements() >= 4);
            var all = management.list(null, null, null, 0, 100);
            assertEquals(jdbc.queryForList("SELECT email FROM users ORDER BY email COLLATE \"C\",id", String.class),
                    all.content().stream().map(u -> u.email()).toList());
            assertEquals(0, committedAuditRows(admin));
        }

        @Test void directoryCombinesFiltersBeforePagingWithAnIndependentCOrderOracle() {
            String term="Directory"+UUID.randomUUID().toString().replace("-","");
            var ordered=new ArrayList<UUID>();
            for(String suffix:List.of("-","0","_","a")) {
                UUID id=user("instructor",term);
                jdbc.update("UPDATE users SET email=? WHERE id=?",term.toLowerCase(java.util.Locale.ROOT)+suffix+"@example.test",id);
                ordered.add(id);
            }
            user("learner",term); // Matching text and status, wrong role.
            UUID locked=user("instructor",term);
            jdbc.update("UPDATE users SET account_status='locked' WHERE id=?",locked);
            user("instructor","Unrelated directory decoy"); // Matching role and status, wrong text.
            for(int page=0;page<2;page++) {
                var result=management.list("  "+term.toLowerCase(java.util.Locale.ROOT)+"  ","Instructor","active",page,2);
                assertEquals(4,result.totalElements());assertEquals(2,result.totalPages());
                assertEquals(ordered.subList(page*2,page*2+2),result.content().stream().map(u->u.userId()).toList());
            }
            var beyond=management.list(term,"Instructor","active",2,2);
            assertTrue(beyond.content().isEmpty());assertEquals(4,beyond.totalElements());
            assertEquals(management.list(null,null,null,0,100),management.list("   ",null,null,0,100));
        }

        @ParameterizedTest @ValueSource(booleans={false,true})
        void countAndPageUseOneSnapshotEvenWhenAnotherWriterCommits(boolean resultTimesOut) {
            UUID inserted = UUID.randomUUID();
            users.add(inserted); // Own the fixture even if get() times out after the INSERT commits.
            long before=jdbc.queryForObject("SELECT count(*) FROM users",Long.class);
            doAnswer(call -> {
                long count = (long) call.callRealMethod();
                CountDownLatch committed=new CountDownLatch(1),release=new CountDownLatch(1);
                try (var workers = boundedWorkers(java.util.concurrent.Executors.newSingleThreadExecutor())) {
                    var writer=workers.submit(()->{
                        jdbc.update("INSERT INTO users VALUES(?,?,'x','New','learner','active')",inserted,"new-"+inserted+"@example.test");
                        committed.countDown();
                        if(resultTimesOut) assertTrue(release.await(10,TimeUnit.SECONDS));
                        return inserted;
                    });
                    try {
                        if(resultTimesOut) {
                            assertTrue(committed.await(10,TimeUnit.SECONDS));
                            writer.get(0,TimeUnit.NANOSECONDS); // The row committed, but the result is unavailable.
                        } else writer.get(10,TimeUnit.SECONDS);
                    } catch(java.util.concurrent.TimeoutException timeout) {
                        throw new IllegalStateException("Controlled snapshot writer timeout",timeout);
                    } finally {release.countDown();}
                }
                return count;
            }).when(repository).countUsers(any(),any(),any());
            try {
                if(resultTimesOut) {
                    var failure=assertThrows(org.springframework.dao.InvalidDataAccessApiUsageException.class,
                            ()->management.list(null,null,null,0,100));
                    assertInstanceOf(java.util.concurrent.TimeoutException.class,failure.getMostSpecificCause());
                } else {
                    var result = management.list(null,null,null,0,100);
                    assertEquals(before,result.totalElements());
                    assertEquals(before,result.content().size());
                    assertFalse(result.content().stream().anyMatch(u -> u.userId().equals(inserted)));
                }
                assertTrue(users.contains(inserted));
                assertEquals(before+1,jdbc.queryForObject("SELECT count(*) FROM users",Long.class));
            } finally { org.mockito.Mockito.reset(repository); }
        }

        @Test void allRoleTransitionsAndStatusNoOpsHaveExactlyTheirCatalogueRows() {
            String original = jdbc.queryForObject("SELECT password_hash||email||display_name FROM users WHERE id=?",String.class,fixtureTarget);
            for(String source: List.of("learner","instructor","admin")) {
                for(String role: List.of("Learner","Instructor","Administrator")) {
                    // Fixture setup only: exercise every directed transition independently.
                    jdbc.update("UPDATE users SET role=? WHERE id=?",source,fixtureTarget);
                    String destination=role.equals("Administrator")?"admin":role.toLowerCase(java.util.Locale.ROOT);
                    auditDelta(!source.equals(destination), "user_role_set_" + destination,
                            () -> management.changeRole(fixtureTarget, role).changed());
                    auditDelta(false, "user_role_set_" + destination,
                            () -> management.changeRole(fixtureTarget, role).changed());
                }
            }
            auditDelta(true, "user_locked", () -> management.changeAccountStatus(fixtureTarget, "locked").changed());
            auditDelta(false, "user_locked", () -> management.changeAccountStatus(fixtureTarget, "locked").changed());
            auditDelta(true, "user_unlocked", () -> management.changeAccountStatus(fixtureTarget, "active").changed());
            auditDelta(false, "user_unlocked", () -> management.changeAccountStatus(fixtureTarget, "active").changed());
            assertEquals(List.of("user_locked","user_role_set_admin","user_role_set_admin","user_role_set_instructor","user_role_set_instructor","user_role_set_learner","user_role_set_learner","user_unlocked"),
                    jdbc.queryForList("SELECT action FROM audit_logs WHERE actor_id=? ORDER BY action",String.class,admin));
            assertEquals(8,jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=? AND target_type='user' AND target_reference=? AND occurred_at IS NOT NULL",Integer.class,admin,fixtureTarget.toString()));
            assertEquals(original,jdbc.queryForObject("SELECT password_hash||email||display_name FROM users WHERE id=?",String.class,fixtureTarget));
        }

        private List<java.util.Map<String, Object>> auditRows() {
            return jdbc.queryForList("SELECT id,actor_id,action,target_type,target_reference,occurred_at FROM audit_logs ORDER BY id");
        }

        private void auditDelta(boolean changed, String action, java.util.function.Supplier<Boolean> mutation) {
            var before = auditRows();
            Instant earliest = Instant.now().truncatedTo(ChronoUnit.MICROS);
            assertEquals(changed, mutation.get(), "mutation outcome");
            assertAuditDelta(before, earliest, changed, action);
        }

        private void assertAuditDelta(List<java.util.Map<String, Object>> before, Instant earliest,
                                      boolean changed, String action) {
            var after = auditRows();
            assertTrue(after.containsAll(before), "earlier audit rows remain unchanged");
            var added = after.stream().filter(row -> !before.contains(row)).toList();
            assertEquals(changed ? 1 : 0, added.size(), "audit row count: " + action);
            if (changed) {
                var row = added.getFirst();
                assertEquals(admin, row.get("actor_id"), "audit actor");
                assertEquals(action, row.get("action"), "audit action");
                assertEquals("user", row.get("target_type"), "audit target type");
                assertEquals(fixtureTarget.toString(), row.get("target_reference"), "audit target reference");
                Instant at = ((java.sql.Timestamp) row.get("occurred_at")).toInstant();
                assertFalse(at.isBefore(earliest), "audit timestamp lower bound");
                assertFalse(at.isAfter(Instant.now()), "audit timestamp upper bound");
                assertEquals(0, at.getNano() % 1000, "audit timestamp precision");
            }
        }

        @ParameterizedTest @ValueSource(strings = {"missing", "duplicate", "actor", "target", "action", "time"})
        void perOperationAuditOracleRejectsCorruptedActualInserts(String corruption) {
            String name = "qa06_audit_" + admin.toString().replace("-", "");
            String effect = switch (corruption) {
                case "missing" -> "DELETE FROM audit_logs WHERE id=NEW.id;";
                case "duplicate" -> "IF pg_trigger_depth()=1 THEN INSERT INTO audit_logs(id,actor_id,action,target_type,target_reference,occurred_at) "
                        + "VALUES(gen_random_uuid(),NEW.actor_id,NEW.action,NEW.target_type,NEW.target_reference,NEW.occurred_at); END IF;";
                case "actor" -> "NEW.actor_id='" + fixtureTarget + "';";
                case "target" -> "NEW.target_reference='" + admin + "';";
                case "action" -> "NEW.action='user_unlocked';";
                default -> "NEW.occurred_at='2000-01-01T00:00:00Z';";
            };
            try {
                jdbc.execute("CREATE FUNCTION " + name + "() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                        + effect + " RETURN NEW; END $$");
                jdbc.execute("CREATE TRIGGER " + name + (corruption.equals("missing") ? " AFTER" : " BEFORE")
                        + " INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION " + name + "()");
                var before = auditRows();
                Instant earliest = Instant.now().truncatedTo(ChronoUnit.MICROS);
                assertTrue(management.changeRole(fixtureTarget, "Instructor").changed(), "mutation outcome");
                assertEquals("instructor", jdbc.queryForObject("SELECT role FROM users WHERE id=?", String.class, fixtureTarget),
                        "the corrupted real INSERT follows a committed business mutation");
                String expectedCheck = switch (corruption) {
                    case "missing", "duplicate" -> "audit row count:";
                    case "actor" -> "audit actor";
                    case "target" -> "audit target reference";
                    case "action" -> "audit action";
                    default -> "audit timestamp lower bound";
                };
                var failure = assertThrows(org.opentest4j.AssertionFailedError.class,
                        () -> assertAuditDelta(before, earliest, true, "user_role_set_instructor"));
                assertTrue(failure.getMessage().startsWith(expectedCheck), "the intended audit check must fail: " + failure.getMessage());
            } finally {
                cleanupSharedPostgresql(() -> jdbc.execute("DROP TRIGGER IF EXISTS " + name + " ON audit_logs"),
                        () -> jdbc.execute("DROP FUNCTION IF EXISTS " + name + "()"));
                // The actor-corruption control intentionally assigns this fixture's row to the target.
                jdbc.update("DELETE FROM audit_logs WHERE actor_id=?", fixtureTarget);
            }
        }

        @Test void authBoundaryRejectsMissingTransactionsWrongIsolationAndStaleActors() {
            assertThrows(IllegalTransactionStateException.class,()->accounts.changeRole(fixtureTarget,"instructor"));
            assertThrows(IllegalTransactionStateException.class,()->accounts.changeAccountStatus(fixtureTarget,"locked"));
            var repeatable=writable();
            repeatable.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
            assertThrows(IllegalStateException.class,()->repeatable.execute(tx->accounts.changeRole(fixtureTarget,"instructor")));
            var readOnly=writable();readOnly.setReadOnly(true);
            assertThrows(IllegalStateException.class,()->readOnly.execute(tx->accounts.changeAccountStatus(fixtureTarget,"locked")));
            assertThrows(IllegalStateException.class,()->writable().execute(tx->accounts.searchUsers(null,null,null,0,20)));
            assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class,
                    ()->writable().execute(tx->accounts.changeRole(UUID.randomUUID(),"learner")));
            jdbc.update("UPDATE users SET account_status='locked' WHERE id=?",admin);
            assertThrows(org.springframework.security.access.AccessDeniedException.class,
                    ()->writable().execute(tx->accounts.changeAccountStatus(fixtureTarget,"locked")));
            assertThrows(org.springframework.security.access.AccessDeniedException.class,()->accounts.requireUserForAdministration(fixtureTarget));
            assertEquals("learner/active",jdbc.queryForObject("SELECT role||'/'||account_status FROM users WHERE id=?",String.class,fixtureTarget));
            assertEquals(0,committedAuditRows(admin));
        }

        @ParameterizedTest
        @org.junit.jupiter.params.provider.CsvSource({"2,false", "2,true", "4,false", "8,true"})
        void directoryRejectsIncompatibleOuterTransactionsBeforeCountOrPage(int isolation, boolean readOnly) {
            var outer = writable();
            outer.setIsolationLevel(isolation);
            outer.setReadOnly(readOnly);
            try {
                assertThrows(IllegalStateException.class,
                        () -> outer.execute(tx -> management.list(null, null, null, 0, 20)));
                verify(repository, never()).countUsers(any(), any(), any());
                verify(repository, never()).searchUsers(any(), any(), any(),
                        org.mockito.ArgumentMatchers.anyLong(), org.mockito.ArgumentMatchers.anyInt());
            } finally { org.mockito.Mockito.reset(repository); }
        }

        @ParameterizedTest
        @org.junit.jupiter.params.provider.CsvSource({"2,true", "4,false", "4,true", "8,false"})
        void mutationsRejectIncompatibleOuterTransactionsBeforeLocks(int isolation, boolean readOnly) {
            var outer = writable();
            outer.setIsolationLevel(isolation);
            outer.setReadOnly(readOnly);
            try {
                assertThrows(IllegalStateException.class,
                        () -> outer.execute(tx -> management.changeRole(fixtureTarget, "Instructor")));
                assertThrows(IllegalStateException.class,
                        () -> outer.execute(tx -> management.changeAccountStatus(fixtureTarget, "locked")));
                verify(repository, never()).lockAdministratorRows();
                verify(repository, never()).lockAdministrationTarget(any());
                assertEquals("learner/active", committedAccount());
                assertEquals(0, committedAuditRows(admin));
            } finally { org.mockito.Mockito.reset(repository); }
        }

        @Test void directoryJoinsCompatibleOuterSnapshotWithoutCompletingIt() {
            var outer = writable();
            outer.setReadOnly(true);
            outer.setIsolationLevel(Connection.TRANSACTION_REPEATABLE_READ);
            outer.executeWithoutResult(tx -> {
                int pid = jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
                doAnswer(call -> {
                    assertEquals(pid, jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                    assertEquals("repeatable read/on", jdbc.queryForObject(
                            "SELECT current_setting('transaction_isolation')||'/'||current_setting('transaction_read_only')",
                            String.class));
                    return call.callRealMethod();
                }).when(repository).countUsers(any(), any(), any());
                try {
                    assertEquals(2, management.list(null, null, null, 0, 20).totalElements());
                    assertFalse(tx.isCompleted());
                    assertEquals(pid, jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                } finally { org.mockito.Mockito.reset(repository); }
            });
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void mutationsJoinOnePhysicalOuterUnitAndRetainMutexUntilCompletion(boolean rollBack) {
            UUID session = UUID.randomUUID();
            jdbc.update("INSERT INTO refresh_sessions VALUES(?,?,now(),now()+interval '1 day',NULL)", session, fixtureTarget);
            writable().executeWithoutResult(tx -> {
                String xid = jdbc.queryForObject("SELECT pg_current_xact_id()::text", String.class);
                assertTrue(management.changeRole(fixtureTarget, "Instructor").changed());
                assertTrue(management.changeAccountStatus(fixtureTarget, "locked").changed());
                assertFalse(tx.isCompleted());
                assertEquals("read committed/off", jdbc.queryForObject(
                        "SELECT current_setting('transaction_isolation')||'/'||current_setting('transaction_read_only')",
                        String.class));
                assertEquals(xid, jdbc.queryForObject("SELECT xmin::text FROM users WHERE id=?", String.class, fixtureTarget));
                assertEquals(xid, jdbc.queryForObject("SELECT xmin::text FROM refresh_sessions WHERE id=? AND revoked_at IS NOT NULL",
                        String.class, session));
                assertEquals(List.of(xid, xid), jdbc.queryForList("SELECT xmin::text FROM audit_logs WHERE actor_id=?",
                        String.class, admin));
                assertEquals("learner/active", committedAccount());
                assertEquals(List.of("1"), independentRead(
                        "SELECT count(*) FROM refresh_sessions WHERE user_id=? AND revoked_at IS NULL", fixtureTarget));
                assertEquals(0, committedAuditRows(admin));
                assertEquals(List.of("false"), independentRead(
                        "SELECT pg_try_advisory_xact_lock(1129136468,12)::text WHERE ? IS NOT NULL", fixtureTarget));
                if (rollBack) tx.setRollbackOnly();
            });
            assertEquals(rollBack ? "learner/active" : "instructor/locked", committedAccount());
            assertEquals(rollBack ? 0 : 2, committedAuditRows(admin));
            assertEquals(List.of(rollBack ? "1" : "0"), independentRead(
                    "SELECT count(*) FROM refresh_sessions WHERE user_id=? AND revoked_at IS NULL", fixtureTarget));
            assertEquals(List.of("true"), independentRead(
                    "SELECT pg_try_advisory_xact_lock(1129136468,12)::text WHERE ? IS NOT NULL", fixtureTarget));
        }

        @Test void rollbackOnlyOuterUnitCannotCommitSuccessfulInnerMutations() {
            writable().executeWithoutResult(tx -> {
                tx.setRollbackOnly();
                assertTrue(management.changeRole(fixtureTarget, "Instructor").changed());
                assertTrue(tx.isRollbackOnly());
            });
            assertEquals("learner/active", committedAccount());
            assertEquals(0, committedAuditRows(admin));
        }

        @Test void catchingAnInnerFailureStillRollsBackTheEntireOuterUnit() {
            assertThrows(org.springframework.transaction.UnexpectedRollbackException.class,
                    () -> writable().executeWithoutResult(tx -> {
                        assertTrue(management.changeRole(fixtureTarget, "Instructor").changed());
                        assertThrows(com.codemastery.common.exception.BusinessRuleException.class,
                                () -> management.changeAccountStatus(admin, "locked"));
                        assertTrue(tx.isRollbackOnly());
                    }));
            assertEquals("learner/active", committedAccount());
            assertEquals(0, committedAuditRows(admin));
        }

        @Test void transactionCompletionFailureRollsBackAccountSessionAndAudit() {
            UUID session = UUID.randomUUID();
            jdbc.update("INSERT INTO refresh_sessions VALUES(?,?,now(),now()+interval '1 day',NULL)", session, fixtureTarget);
            var completionFailure = new IllegalStateException("Controlled transaction completion failure");
            doAnswer(call -> {
                Object result = call.callRealMethod();
                TransactionSynchronizationManager.registerSynchronization(
                        new org.springframework.transaction.support.TransactionSynchronization() {
                            @Override public void beforeCommit(boolean readOnly) {
                                assertEquals(1, jdbc.queryForObject(
                                        "SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
                                throw completionFailure;
                            }
                        });
                return result;
            }).when(repository).revokeRefreshSessionsOfUser(any(), any());
            try {
                assertSame(completionFailure, assertThrows(IllegalStateException.class,
                        () -> management.changeAccountStatus(fixtureTarget, "locked")));
                assertEquals("learner/active", committedAccount());
                assertEquals(List.of("1"), independentRead(
                        "SELECT count(*) FROM refresh_sessions WHERE user_id=? AND revoked_at IS NULL", fixtureTarget));
                assertEquals(0, committedAuditRows(admin));
            } finally { org.mockito.Mockito.reset(repository); }
        }

        private String committedAccount() {
            return independentRead("SELECT role||'/'||account_status FROM users WHERE id=?", fixtureTarget).getFirst();
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void postgresCommitRejectionRollsBackTheOwnedOrJoinedUnit(boolean outerOwnsCommit) {
            UUID session = UUID.randomUUID();
            jdbc.update("INSERT INTO refresh_sessions VALUES(?,?,now(),now()+interval '1 day',NULL)", session, fixtureTarget);
            String fault = "in11_commit_" + UUID.randomUUID().toString().replace("-", "");
            AtomicBoolean returnedToOuter = new AtomicBoolean();
            try {
                jdbc.execute("CREATE FUNCTION public." + fault + "() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                        + "IF NEW.actor_id='" + admin + "'::uuid THEN "
                        + "IF NOT EXISTS(SELECT 1 FROM users WHERE id='" + fixtureTarget + "'::uuid AND account_status='locked') "
                        + "OR EXISTS(SELECT 1 FROM refresh_sessions WHERE id='" + session + "'::uuid AND revoked_at IS NULL) "
                        + "OR NOT EXISTS(SELECT 1 FROM audit_logs WHERE id=NEW.id) "
                        + "THEN RAISE EXCEPTION 'missing pending effects' USING ERRCODE='P2011'; END IF; "
                        + "RAISE EXCEPTION 'controlled deferred commit rejection' USING ERRCODE='P2010'; END IF; RETURN NEW; END $$");
                jdbc.execute("CREATE CONSTRAINT TRIGGER " + fault + " AFTER INSERT ON audit_logs "
                        + "DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public." + fault + "()");
                RuntimeException failure = assertThrows(RuntimeException.class, () -> {
                    if (outerOwnsCommit) {
                        writable().executeWithoutResult(tx -> {
                            assertTrue(management.changeAccountStatus(fixtureTarget, "locked").changed());
                            returnedToOuter.set(true);
                        });
                    } else management.changeAccountStatus(fixtureTarget, "locked");
                });
                assertEquals("P2010", sqlState(failure));
                assertEquals(outerOwnsCommit, returnedToOuter.get());
                assertEquals("learner/active", committedAccount());
                assertEquals(List.of("1"), independentRead(
                        "SELECT count(*) FROM refresh_sessions WHERE user_id=? AND revoked_at IS NULL", fixtureTarget));
                assertEquals(0, committedAuditRows(admin));
                assertEquals(List.of("true"), independentRead(
                        "SELECT pg_try_advisory_xact_lock(1129136468,12)::text WHERE ? IS NOT NULL", fixtureTarget));
            } finally {
                cleanupSharedPostgresql(() -> jdbc.execute("DROP TRIGGER IF EXISTS " + fault + " ON audit_logs"),
                        () -> jdbc.execute("DROP FUNCTION IF EXISTS public." + fault + "()"));
            }
        }

        @Test void postgresAuditFailureRollsBackRoleStatusAndSessionRevocation() {
            UUID session=UUID.randomUUID();
            jdbc.update("INSERT INTO refresh_sessions VALUES(?,?,now(),now()+interval '1 day',NULL)",session,fixtureTarget);
            String fault="in11_fault_"+UUID.randomUUID().toString().replace("-", "");
            try {
                jdbc.execute("CREATE FUNCTION public."+fault+"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                        +"IF NEW.actor_id='"+admin+"'::uuid THEN "
                        +"IF NOT EXISTS(SELECT 1 FROM users WHERE id='"+fixtureTarget+"'::uuid AND (role='instructor' OR account_status='locked')) "
                        +"THEN RAISE EXCEPTION 'mutation missing before audit' USING ERRCODE='P2002'; END IF; "
                        +"IF NEW.action='user_locked' AND EXISTS(SELECT 1 FROM refresh_sessions WHERE user_id='"+fixtureTarget+"'::uuid AND revoked_at IS NULL) "
                        +"THEN RAISE EXCEPTION 'revocation missing before audit' USING ERRCODE='P2003'; END IF; "
                        +"RAISE EXCEPTION 'controlled audit insert fault' USING ERRCODE='P2001'; END IF; RETURN NEW; END $$");
                jdbc.execute("CREATE TRIGGER "+fault+" BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION public."+fault+"()");
                assertEquals("P2001",sqlState(assertThrows(RuntimeException.class,()->management.changeRole(fixtureTarget,"Instructor"))));
                assertEquals("P2001",sqlState(assertThrows(RuntimeException.class,()->management.changeAccountStatus(fixtureTarget,"locked"))));
                assertEquals("learner/active",jdbc.queryForObject("SELECT role||'/'||account_status FROM users WHERE id=?",String.class,fixtureTarget));
                assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM refresh_sessions WHERE id=? AND revoked_at IS NULL",Integer.class,session));
                assertEquals(0,committedAuditRows(admin));
            } finally { cleanupSharedPostgresql(()->jdbc.execute("DROP TRIGGER IF EXISTS "+fault+" ON audit_logs"),()->jdbc.execute("DROP FUNCTION IF EXISTS public."+fault+"()")); }
        }

        @Test void authRevalidatesStoredActorAndRejectsSelfEvenForNoOp() {
            for (boolean role: List.of(true,false)) {
                var ex=assertThrows(com.codemastery.common.exception.BusinessRuleException.class,()-> {
                    if(role) management.changeRole(admin,"Administrator"); else management.changeAccountStatus(admin,"active");
                });
                assertEquals(org.springframework.http.HttpStatus.CONFLICT,ex.getStatus());
            }
            jdbc.update("UPDATE users SET role='learner' WHERE id=?",admin);
            assertThrows(org.springframework.security.access.AccessDeniedException.class,()->management.changeAccountStatus(fixtureTarget,"locked"));
            assertThrows(org.springframework.security.access.AccessDeniedException.class,()->accounts.searchUsers(null,null,null,0,20));
            assertEquals("active",jdbc.queryForObject("SELECT account_status FROM users WHERE id=?",String.class,fixtureTarget));
        }

        @ParameterizedTest @ValueSource(strings={"demote","lock"})
        void mutualAdministratorRemovalRevalidatesWaitingActor(String operation) throws Exception {
            UUID second=user("admin","Second administrator");
            CountDownLatch locked=new CountDownLatch(1),release=new CountDownLatch(1);
            var waiterPid=new java.util.concurrent.atomic.AtomicInteger();
            var first=new java.util.concurrent.atomic.AtomicBoolean(true);
            doAnswer(call->{
                boolean holder=first.getAndSet(false);
                if(!holder) waiterPid.set(jdbc.queryForObject("SELECT pg_backend_pid()",Integer.class));
                Object value=call.callRealMethod();
                if(holder) {locked.countDown();assertTrue(release.await(10,TimeUnit.SECONDS));}
                return value;
            }).when(repository).lockAdministratorRows();
            try(var pool=boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2))) {
                var a=pool.submit(()-> {signIn(admin,Role.ADMIN);try {
                    if(operation.equals("demote")) management.changeRole(second,"Learner"); else management.changeAccountStatus(second,"locked");
                    return true;
                } finally {SecurityContextHolder.clearContext();}});
                try {
                    assertTrue(locked.await(10,TimeUnit.SECONDS));
                    var b=pool.submit(()->{signIn(second,Role.ADMIN);try {
                        assertThrows(org.springframework.security.access.AccessDeniedException.class,()-> {
                            if(operation.equals("demote")) management.changeRole(admin,"Learner"); else management.changeAccountStatus(admin,"locked");
                        }); return true;
                    } finally {SecurityContextHolder.clearContext();}});
                    awaitDatabaseLock(waiterPid); assertFalse(b.isDone()); release.countDown();
                    assertTrue(a.get(15,TimeUnit.SECONDS)); assertTrue(b.get(15,TimeUnit.SECONDS));
                    assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM users WHERE role='admin' AND account_status='active'",Integer.class));
                } finally {release.countDown();}
            } finally { org.mockito.Mockito.reset(repository); }
        }

        @Test void promotionCannotCreateAnAdministratorMembershipLockCycle() throws Exception {
            UUID second=user("admin","Second original administrator");
            UUID promoted=UUID.fromString("00000000-0000-0000-0000-000000000001");
            users.add(promoted);
            jdbc.update("INSERT INTO users VALUES(?,?,'x','New administrator','learner','active')",promoted,"promotion-"+UUID.randomUUID()+"@example.test");
            CountDownLatch promotionWritten=new CountDownLatch(1),commitPromotion=new CountDownLatch(1),oldSetHeld=new CountDownLatch(1),takeTarget=new CountDownLatch(1);
            var waiterPid=new java.util.concurrent.atomic.AtomicInteger();
            var newcomerPid=new java.util.concurrent.atomic.AtomicInteger();
            doAnswer(call->{
                String thread=Thread.currentThread().getName();
                if(thread.equals("in11-old-set")) waiterPid.set(jdbc.queryForObject("SELECT pg_backend_pid()",Integer.class));
                if(thread.equals("in11-new-set")) newcomerPid.set(jdbc.queryForObject("SELECT pg_backend_pid()",Integer.class));
                return call.callRealMethod();
            }).when(repository).lockAdministratorRows();
            doAnswer(call->{Object value=call.callRealMethod();promotionWritten.countDown();assertTrue(commitPromotion.await(10,TimeUnit.SECONDS));return value;})
                    .when(repository).updateRole(promoted,"admin");
            doAnswer(call->{
                if(Thread.currentThread().getName().equals("in11-old-set")) {oldSetHeld.countDown();assertTrue(takeTarget.await(10,TimeUnit.SECONDS));}
                return call.callRealMethod();
            }).when(repository).lockAdministrationTarget(promoted);
            try(var pool=boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(3))) {
                var promotion=pool.submit(()->{signIn(admin,Role.ADMIN);try{return management.changeRole(promoted,"Administrator").changed();}finally{SecurityContextHolder.clearContext();}});
                try {
                    assertTrue(promotionWritten.await(10,TimeUnit.SECONDS));
                    var oldSet=pool.submit(()->{Thread.currentThread().setName("in11-old-set");signIn(second,Role.ADMIN);try{return management.changeRole(promoted,"Learner").changed();}finally{SecurityContextHolder.clearContext();}});
                    awaitDatabaseLock(waiterPid);
                    commitPromotion.countDown();assertTrue(promotion.get(15,TimeUnit.SECONDS));assertTrue(oldSetHeld.await(10,TimeUnit.SECONDS));
                    var newSet=pool.submit(()->{Thread.currentThread().setName("in11-new-set");signIn(promoted,Role.ADMIN);try{
                        assertThrows(org.springframework.security.access.AccessDeniedException.class,()->management.changeRole(second,"Learner"));return true;
                    }finally{SecurityContextHolder.clearContext();}});
                    awaitDatabaseLock(newcomerPid);
                    takeTarget.countDown();
                    assertTrue(oldSet.get(15,TimeUnit.SECONDS));assertTrue(newSet.get(15,TimeUnit.SECONDS));
                    assertEquals("learner",jdbc.queryForObject("SELECT role FROM users WHERE id=?",String.class,promoted));
                    assertEquals("admin",jdbc.queryForObject("SELECT role FROM users WHERE id=?",String.class,second));
                } finally {commitPromotion.countDown();takeTarget.countDown();}
            } finally {org.mockito.Mockito.reset(repository);}
        }

        private void awaitDatabaseLock(java.util.concurrent.atomic.AtomicInteger pid) {
            long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(10);
            while(System.nanoTime()<deadline) {
                if(pid.get()!=0 && Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE pid=? AND wait_event_type='Lock')",Boolean.class,pid.get()))) return;
                Thread.onSpinWait();
            }
            throw new AssertionError("Worker never reached its PostgreSQL lock wait");
        }

        @ParameterizedTest @ValueSource(booleans={false,true})
        void foreignKeyKeyShareDoesNotCycleWithAdministratorLocks(boolean strongerCounterexample) throws Exception {
            UUID promoted=user("admin","Promoted question author");
            UUID course=UUID.randomUUID(),chapter=UUID.randomUUID(),lesson=UUID.randomUUID(),question=UUID.randomUUID(),reply=UUID.randomUUID();
            createForeignKeyRaceFixture(promoted, course, chapter, lesson, question);
            CountDownLatch replyInserted=new CountDownLatch(1),adminsLocked=new CountDownLatch(1),updated=new CountDownLatch(1);
            doAnswer(call->{
                if(strongerCounterexample) jdbc.queryForList("SELECT id FROM users WHERE role='admin' ORDER BY id FOR UPDATE",UUID.class);
                else call.callRealMethod();
                adminsLocked.countDown(); return null;
            }).when(repository).lockAdministratorRows();
            if(strongerCounterexample) doAnswer(call->{jdbc.queryForList("SELECT id FROM users WHERE id=? FOR UPDATE",UUID.class,fixtureTarget);return null;})
                    .when(repository).lockAdministrationTarget(fixtureTarget);
            doAnswer(call->{Object value=call.callRealMethod();updated.countDown();return value;})
                    .when(repository).updateAccountStatus(fixtureTarget,"locked");
            try(var pool=boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2))) {
                var r=pool.submit(()->writable().execute(tx->{
                    jdbc.update("INSERT INTO discussion_posts VALUES(?,?,?,?,'Reply',now(),false)",reply,lesson,fixtureTarget,question);
                    replyInserted.countDown();
                    try {
                        assertTrue(adminsLocked.await(10,TimeUnit.SECONDS));
                        // Production must update B before the notification FK check. With FOR UPDATE,
                        // that update cannot be reached because the target lock already waits for R.
                        if(!strongerCounterexample) assertTrue(updated.await(10,TimeUnit.SECONDS));
                    } catch(InterruptedException e){throw new IllegalStateException(e);}
                    jdbc.update("INSERT INTO notifications VALUES(?,?,'Reply notification',false,now())",UUID.randomUUID(),promoted);
                    return true;
                }));
                assertTrue(replyInserted.await(10,TimeUnit.SECONDS));
                var m=pool.submit(()->{signIn(admin,Role.ADMIN);try{return management.changeAccountStatus(fixtureTarget,"locked").changed();}finally{SecurityContextHolder.clearContext();}});
                var failures=new ArrayList<Throwable>();
                for(var task:List.of(r,m)) {
                    try{assertEquals(true,task.get(15,TimeUnit.SECONDS));}
                    catch(java.util.concurrent.ExecutionException failed){failures.add(failed.getCause());}
                }
                if(strongerCounterexample) {
                    assertEquals(1,failures.size());assertEquals("40P01",sqlState(failures.getFirst()));
                } else {
                    assertTrue(failures.isEmpty(),failures.toString());
                    assertEquals("locked",jdbc.queryForObject("SELECT account_status FROM users WHERE id=?",String.class,fixtureTarget));
                    assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM discussion_posts WHERE id=?",Integer.class,reply));
                    assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM notifications WHERE user_id=?",Integer.class,promoted));
                }
            } finally {
                adminsLocked.countDown();updated.countDown();org.mockito.Mockito.reset(repository);
                cleanupSharedPostgresql(()->jdbc.update("DELETE FROM discussion_posts WHERE lesson_id=?",lesson),
                        ()->jdbc.update("DELETE FROM lessons WHERE id=?",lesson),()->jdbc.update("DELETE FROM chapters WHERE id=?",chapter),()->jdbc.update("DELETE FROM courses WHERE id=?",course));
            }
        }

        private void createForeignKeyRaceFixture(UUID promoted, UUID course, UUID chapter, UUID lesson, UUID question) {
            writable().executeWithoutResult(tx -> {
                jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES(?,?,'IN11','fixture','published',false)",course,promoted);
                jdbc.update("INSERT INTO chapters VALUES(?,?, 'Chapter',1)",chapter,course);
                jdbc.update("INSERT INTO lessons VALUES(?,?,'Lesson','Text',1,'published')",lesson,chapter);
                jdbc.update("INSERT INTO discussion_posts VALUES(?,?,?,NULL,'Question',now(),false)",question,lesson,promoted);
            });
        }

        @Test void failedForeignKeyRaceSetupLeavesNoCommittedParents() {
            UUID course = UUID.randomUUID(), chapter = UUID.randomUUID(), lesson = UUID.randomUUID();
            RuntimeException failure = assertThrows(RuntimeException.class,
                    () -> createForeignKeyRaceFixture(admin, course, chapter, lesson, null));
            assertEquals("23502", sqlState(failure), "the final parent-post INSERT fails after all three parents were inserted");
            assertEquals(List.of("0"), independentRead("SELECT count(*) FROM courses WHERE id=?", course));
            assertEquals(List.of("0"), independentRead("SELECT count(*) FROM chapters WHERE id=?", chapter));
            assertEquals(List.of("0"), independentRead("SELECT count(*) FROM lessons WHERE id=?", lesson));
        }

    }

    @Nested
    class AdministrativeReadSnapshots {
        @Autowired com.codemastery.modules.admin.application.service.AdminCourseService courses;
        @Autowired com.codemastery.modules.admin.application.service.ContentModerationService moderation;
        @MockitoSpyBean com.codemastery.modules.admin.domain.repository.AuditLogRepository snapshotAuditRows;
        @MockitoSpyBean com.codemastery.modules.course.application.service.CourseManagementService snapshotCourses;
        @MockitoSpyBean com.codemastery.modules.interaction.application.service.ContentReportService snapshotReports;

        @ParameterizedTest
        @org.junit.jupiter.params.provider.CsvSource({"false,2", "true,2", "false,4", "true,8", "false,8", "true,-1", "false,-1"})
        void incompatibleCallersCannotWeakenEmptyReadSnapshots(boolean readOnly, int isolation) {
            signIn(admin, Role.ADMIN);
            var caller = new TransactionTemplate(transactionManager);
            caller.setReadOnly(readOnly); caller.setIsolationLevel(isolation);
            caller.executeWithoutResult(tx -> {
                org.junit.jupiter.api.Assertions.assertAll(
                        () -> assertThrows(IllegalStateException.class, () -> audit.search(null,null,null,null,null,null,0,20)),
                        () -> assertThrows(IllegalStateException.class, () -> courses.list(null,null,0,20)),
                        () -> assertThrows(IllegalStateException.class, () -> moderation.list(null,0,20)));
            });
            assertEquals(0,committedAuditRows(admin));
        }

        private String physicalSnapshot() {
            assertEquals("repeatable read", jdbc.queryForObject("SHOW transaction_isolation", String.class));
            assertEquals("on", jdbc.queryForObject("SHOW transaction_read_only", String.class));
            String sql = "SELECT pg_backend_pid()::text || '/' || pg_current_snapshot()::text";
            String physical = jdbc.queryForObject(sql, String.class);
            assertEquals(physical, entityManager.createNativeQuery(sql, String.class).getSingleResult());
            return physical;
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void compatibleCallerSharesTheReadOnlyRepeatableReadSnapshot(boolean rollbackOnly) {
            signIn(admin, Role.ADMIN);
            var observed = new java.util.ArrayList<String>();
            var completions = new java.util.ArrayList<Integer>();
            doAnswer(call -> { observed.add(physicalSnapshot()); return call.callRealMethod(); })
                    .when(snapshotAuditRows).search(any(), any());
            doAnswer(call -> { observed.add(physicalSnapshot()); return call.callRealMethod(); })
                    .when(snapshotCourses).listCoursesForAdministration(null, null, 0, 20);
            doAnswer(call -> { observed.add(physicalSnapshot()); return call.callRealMethod(); })
                    .when(snapshotReports).listReportsForModeration("open", 0, 20);
            var caller = new TransactionTemplate(transactionManager);
            caller.setReadOnly(true); caller.setIsolationLevel(java.sql.Connection.TRANSACTION_REPEATABLE_READ);
            caller.executeWithoutResult(tx -> {
                String physical = physicalSnapshot();
                TransactionSynchronizationManager.registerSynchronization(
                        new org.springframework.transaction.support.TransactionSynchronization() {
                            @Override public void afterCompletion(int status) { completions.add(status); }
                        });
                if (rollbackOnly) tx.setRollbackOnly();
                audit.search(null,null,null,null,null,null,0,20);
                courses.list(null,null,0,20); moderation.list(null,0,20);
                assertEquals(List.of(physical, physical, physical), observed);
                assertEquals(physical, physicalSnapshot());
                assertTrue(completions.isEmpty(), "nested reads cannot complete the caller's transaction");
            });
            assertEquals(List.of(rollbackOnly
                    ? org.springframework.transaction.support.TransactionSynchronization.STATUS_ROLLED_BACK
                    : org.springframework.transaction.support.TransactionSynchronization.STATUS_COMMITTED), completions);
            assertEquals(0,committedAuditRows(admin));
        }
    }

    // ---------------------------------------------------------------- helpers

    private TransactionTemplate writable() {
        var unit = new TransactionTemplate(transactionManager);
        unit.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
        return unit;
    }

    private UUID user(String role, String displayName) {
        UUID id = UUID.randomUUID();
        insertUser(id, role, displayName);
        return id;
    }

    private void insertUser(UUID id, String role, String displayName) {
        users.add(id);
        jdbc.update("INSERT INTO public.users (id, email, password_hash, display_name, role, account_status) "
                + "VALUES (?, ?, 'not-a-login-fixture', ?, ?, 'active')", id, "in10-" + id + "@example.test",
                displayName, role);
    }

    /** The test-only stand-in for an audited caller's own change, in the caller's transaction. */
    private void changeFixture(String displayName) {
        assertEquals(1, jdbc.update("UPDATE public.users SET display_name = ? WHERE id = ?", displayName, fixtureTarget));
    }

    /** A caller's change made through JPA: merged onto the managed account and written only when flushed. */
    private void changeFixtureThroughJpa(String displayName) {
        UserEntity managed = entityManager.find(UserEntity.class, fixtureTarget);
        entityManager.merge(new UserEntity(managed.getId(), managed.getEmail(), managed.getPasswordHash(),
                displayName, managed.getRole(), managed.getAccountStatus()));
    }

    /** The command identifier of a row version, read on the caller's own transaction connection. */
    private long commandId(String sql, UUID id) {
        return jdbc.queryForObject(sql, Long.class, id);
    }

    private static void signIn(UUID userId, Role role) {
        AuthenticatedUser principal = new AuthenticatedUser(userId, role);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    private int committedAuditRows(UUID actor) {
        return Integer.parseInt(independentRead("SELECT count(*) FROM public.audit_logs WHERE actor_id = ?", actor).get(0));
    }

    private String committedFixtureName() {
        return independentRead("SELECT display_name FROM public.users WHERE id = ?", fixtureTarget).get(0);
    }

    private List<String> committedAuditRowText(UUID id) {
        return independentRead("SELECT actor_id || '|' || action || '|' || target_type || '|' || target_reference "
                + "FROM public.audit_logs WHERE id = ?", id);
    }

    /** A separate pooled connection outside any Spring-managed transaction: committed state only. */
    private List<String> independentRead(String sql, UUID parameter) {
        try (Connection connection = dataSource.getConnection();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            assertTrue(connection.getAutoCommit(), "independent reads run outside the caller's transaction");
            statement.setObject(1, parameter);
            List<String> values = new ArrayList<>();
            try (ResultSet result = statement.executeQuery()) {
                while (result.next()) {
                    values.add(result.getString(1));
                }
            }
            return values;
        } catch (SQLException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static String sqlState(Throwable thrown) {
        for (Throwable cause = thrown; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql && sql.getSQLState() != null) {
                return sql.getSQLState();
            }
        }
        return "none: " + thrown;
    }

    @org.springframework.boot.test.context.TestConfiguration(proxyBeanMethods=false)
    static class ContentProbe {
        final java.util.List<com.codemastery.modules.course.application.event.ContentPublishedEvent> events=new ArrayList<>();
        boolean fail, committedRead;
        @Autowired DataSource source;
        @org.springframework.transaction.event.TransactionalEventListener
        @org.springframework.transaction.annotation.Transactional(propagation=org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
        public void delivered(com.codemastery.modules.course.application.event.ContentPublishedEvent event) {
            try(var c=source.getConnection();var q=c.prepareStatement("SELECT publication_status FROM lessons WHERE id=?")) {
                q.setObject(1,event.lessonId());try(var r=q.executeQuery()){committedRead=r.next()&&"published".equals(r.getString(1));}
            }catch(SQLException error){throw new IllegalStateException("Synthetic committed read failure",error);}
            events.add(event);if(fail)throw new IllegalStateException("Synthetic after-commit consumer failure");
        }
    }
    @Autowired ContentProbe contentProbe;
    @Autowired com.codemastery.modules.course.application.service.CourseStructureService contentStructure;
    @Autowired com.codemastery.modules.course.application.service.CourseManagementService contentManagement;
    final class ContentFixture implements AutoCloseable {
        final UUID owner = UUID.randomUUID(), learner = UUID.randomUUID(), course = UUID.randomUUID();
        final UUID chapter = UUID.randomUUID(), lesson = UUID.randomUUID(), enrollment = UUID.randomUUID();
        ContentFixture() { this(ignored -> {}); }
        ContentFixture(java.util.function.Consumer<UUID> afterInsert) {
            writable().executeWithoutResult(status -> {
                insertUser(owner, "instructor", "CO12 owner");
                insertUser(learner, "learner", "CO12 learner");
                jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled)VALUES(?,?,'CO12','Test','published',false)",course,owner);
                jdbc.update("INSERT INTO chapters(id,course_id,title,position)VALUES(?,?,'C',1)",chapter,course);
                jdbc.update("INSERT INTO lessons(id,chapter_id,title,position,publication_status)VALUES(?,?,'L',1,'hidden')",lesson,chapter);
                jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status)VALUES(?,?,?,'completed')",enrollment,learner,course);
                afterInsert.accept(course);
                contentProbe = org.springframework.test.util.AopTestUtils.getUltimateTargetObject(contentProbe);
                contentProbe.events.clear();
                contentProbe.fail = false;
                contentProbe.committedRead = false;
                signIn(owner, Role.INSTRUCTOR);
            });
        }
        String lessonStatus(){return jdbc.queryForObject("SELECT publication_status FROM lessons WHERE id=?",String.class,lesson);}
        public void close() {
            SecurityContextHolder.clearContext();
            contentProbe.fail = false;
            contentProbe.events.clear();
            cleanupSharedPostgresql(
                    () -> jdbc.update("DELETE FROM enrollments WHERE id=?",enrollment),
                    () -> jdbc.update("DELETE FROM lessons WHERE id=?",lesson),
                    () -> jdbc.update("DELETE FROM chapters WHERE id=?",chapter),
                    () -> jdbc.update("DELETE FROM courses WHERE id=?",course));
        }
    }

    @Test void failedContentFixtureConstructionRollsBackEveryDependency() {
        var inserted = new java.util.concurrent.atomic.AtomicReference<UUID>();
        int priorUsers = users.size();
        var injected = new IllegalStateException("content setup interrupted");
        assertSame(injected, assertThrows(IllegalStateException.class, () -> new ContentFixture(id -> {
            inserted.set(id);
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM enrollments WHERE course_id=?", Integer.class, id));
            throw injected;
        })));
        assertNotNull(inserted.get());
        assertEquals(priorUsers + 2, users.size());
        for (UUID id : users.subList(priorUsers, users.size())) {
            assertEquals(List.of("0"), independentRead("SELECT count(*) FROM users WHERE id=?", id));
        }
        assertEquals(List.of("0"), independentRead("SELECT count(*) FROM courses WHERE id=?", inserted.get()));
    }

    @Test void co12PublicationReconcilesThenDeliversOnlyAfterCommitAndConsumerFailureIsIsolated(){
        try(var f=new ContentFixture()){
            contentProbe.fail=true;
            contentStructure.setCourseLessonPublication(f.course,f.lesson,com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
            assertEquals("published",f.lessonStatus());assertTrue(contentProbe.committedRead);
            assertEquals("active",jdbc.queryForObject("SELECT status FROM enrollments WHERE id=?",String.class,f.enrollment));
            assertEquals(1,contentProbe.events.size());var event=contentProbe.events.getFirst();assertEquals(List.of(f.learner),event.recipientLearnerIds());
            assertEquals(0,event.publishedAt().getNano()%1000);assertThrows(UnsupportedOperationException.class,()->event.recipientLearnerIds().add(admin));
            contentStructure.setCourseLessonPublication(f.course,f.lesson,com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
            contentStructure.setCourseLessonPublication(f.course,f.lesson,com.codemastery.modules.course.domain.model.PublishStatus.HIDDEN);
            contentManagement.setOwnedCoursePublication(f.course,com.codemastery.modules.course.domain.model.PublishStatus.HIDDEN);
            contentStructure.setCourseLessonPublication(f.course,f.lesson,com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
            assertEquals(1,contentProbe.events.size());
        }
    }
    @Test void co12ProducerRollbackAndEmptyRecipientsNeverDeliver(){
        try(var f=new ContentFixture()){
            var injected = new IllegalStateException("Synthetic producer rollback");
            assertSame(injected, assertThrows(IllegalStateException.class, () -> writable().executeWithoutResult(tx -> {
                contentStructure.setCourseLessonPublication(f.course,f.lesson,com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
                assertEquals("published", f.lessonStatus());
                assertEquals("active", jdbc.queryForObject("SELECT status FROM enrollments WHERE id=?", String.class, f.enrollment));
                assertTrue(contentProbe.events.isEmpty());
                throw injected;
            })));
            assertEquals("hidden", f.lessonStatus());
            assertEquals("completed", jdbc.queryForObject("SELECT status FROM enrollments WHERE id=?", String.class, f.enrollment));
            assertTrue(contentProbe.events.isEmpty());
            jdbc.update("UPDATE enrollments SET status='left' WHERE id=?",f.enrollment);
            contentStructure.setCourseLessonPublication(f.course,f.lesson,com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
            assertTrue(contentProbe.events.isEmpty());
        }
    }
    /** IN20's B7-O07/O09/O17 cases share the approved PostgreSQL lifecycle. */
    @org.junit.jupiter.api.Nested
    class AdminCourses {
        @Autowired com.codemastery.modules.admin.application.service.AdminCourseService service;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.auth.application.service.UserAccountService identities;
        @Autowired com.codemastery.modules.course.application.service.LessonProgressService progress;
        @Autowired com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService graph;
        @Autowired com.codemastery.modules.assessment.application.service.QuestionBankService questions;

        private final List<UUID> courses = new ArrayList<>();
        private UUID instructor;
        private String tag;

        @BeforeEach void courseFixtures() {
            instructor = user("instructor", "IN20 Instructor");
            tag = "IN20-" + UUID.randomUUID();
        }

        @AfterEach void cleanCourses() {
            SecurityContextHolder.clearContext();
            cleanupSharedPostgresql(() -> {
                for (UUID id : courses) {
                    jdbc.update("DELETE FROM public.lesson_progress WHERE enrollment_id IN (SELECT id FROM public.enrollments WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM public.enrollments WHERE course_id=?", id);
                    jdbc.update("DELETE FROM public.lesson_skills WHERE skill_id IN (SELECT id FROM public.skills WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM public.skill_prerequisites WHERE course_id=?", id);
                    jdbc.update("DELETE FROM public.questions WHERE skill_id IN (SELECT id FROM public.skills WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM public.skills WHERE course_id=?", id);
                    jdbc.update("DELETE FROM public.lessons WHERE chapter_id IN (SELECT id FROM public.chapters WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM public.chapters WHERE course_id=?", id);
                    jdbc.update("DELETE FROM public.courses WHERE id=?", id);
                }
                courses.clear();
            });
        }

        private UUID course(String status, String suffix) {
            UUID id = UUID.randomUUID(); courses.add(id);
            jdbc.update("INSERT INTO public.courses(id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES(?,?,?,'IN20 fixture',?,false)",
                    id, instructor, tag + " " + suffix, status);
            return id;
        }

        private String storedStatus(UUID id) {
            return independentRead("SELECT publication_status FROM public.courses WHERE id=?", id).getFirst();
        }

        private UUID enrollment(UUID course) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO public.enrollments(id,user_id,course_id,status) VALUES(?,?,?,'completed')", id, fixtureTarget, course);
            return id;
        }

        @ParameterizedTest @ValueSource(strings = {"read committed", "repeatable read", "serializable"})
        void defaultOuterIsolationMustMatchThePhysicalCourseTransaction(String isolation) {
            UUID id = course("published", "Default isolation");
            signIn(admin, Role.ADMIN);
            new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
                jdbc.execute("SET TRANSACTION ISOLATION LEVEL " + isolation);
                org.junit.jupiter.api.Assertions.assertNull(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel());
                assertEquals(isolation, jdbc.queryForObject("SHOW transaction_isolation", String.class));
                if (isolation.equals("read committed")) {
                    assertTrue(service.hideCourse(id).changed());
                    assertEquals("hidden", jdbc.queryForObject("SELECT publication_status FROM courses WHERE id=?", String.class, id));
                    assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
                    assertEquals("published", storedStatus(id));
                    assertEquals(0, committedAuditRows(admin));
                } else {
                    assertThrows(IllegalStateException.class, () -> service.hideCourse(id));
                }
                tx.setRollbackOnly();
            });
            assertEquals("published", storedStatus(id));
            assertEquals(0, committedAuditRows(admin));
        }

        @Test void hideCommitsExactlyOneCanonicalAuditRowAndNoOpDoesNotAudit() {
            UUID id = course("published", "Hide");
            UUID joined = enrollment(id);
            signIn(admin, Role.ADMIN);
            var before = java.time.Instant.now();
            var first = service.hideCourse(id);
            var again = service.hideCourse(id);
            assertTrue(first.changed()); assertFalse(again.changed());
            assertEquals("IN20 Instructor", first.course().instructorDisplayName());
            assertEquals("hidden", storedStatus(id));
            assertEquals("active", independentRead("SELECT status FROM public.enrollments WHERE id=?", joined).getFirst());
            assertEquals(List.of(admin + "|course_hidden|course|" + id), independentRead(
                    "SELECT actor_id||'|'||action||'|'||target_type||'|'||target_reference FROM public.audit_logs WHERE actor_id=?", admin));
            var at = jdbc.queryForObject("SELECT occurred_at FROM public.audit_logs WHERE actor_id=?", java.time.OffsetDateTime.class, admin).toInstant();
            assertFalse(at.isBefore(before.minusMillis(1))); assertFalse(at.isAfter(java.time.Instant.now()));
            assertEquals(0, at.getNano() % 1000);
            assertEquals(1, service.list(tag, null, 0, 20).totalElements());
            assertEquals(1, committedAuditRows(admin), "reads never audit");
        }

        @Test void aRealAuditInsertFaultAfterCourseAndReconciliationWritesRollsEverythingBack() {
            UUID id = course("published", "Rollback"); UUID joined = enrollment(id);
            String fault = "in20_fault_" + id.toString().replace("-", "");
            // The trigger runs at the real audit INSERT, under a valid Administrator. Its distinct
            // SQLSTATE proves both prior changes were visible in the SAME transaction before failure.
            try {
                jdbc.execute("CREATE FUNCTION public." + fault + "() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                        + "IF NEW.target_reference='" + id + "' THEN "
                        + "IF (SELECT publication_status FROM public.courses WHERE id='" + id + "')='hidden' "
                        + "AND (SELECT status FROM public.enrollments WHERE id='" + joined + "')='active' THEN "
                        + "RAISE EXCEPTION 'controlled audit insert fault' USING ERRCODE='P2001'; "
                        + "ELSE RAISE EXCEPTION 'mutation did not precede audit' USING ERRCODE='P2002'; END IF; END IF; RETURN NEW; END $$");
                jdbc.execute("CREATE TRIGGER " + fault + " BEFORE INSERT ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public." + fault + "()");
                signIn(admin, Role.ADMIN);
                RuntimeException failure = assertThrows(RuntimeException.class, () -> service.hideCourse(id));
                assertEquals("P2001", sqlState(failure));
                assertEquals("published", storedStatus(id));
                assertEquals("completed", independentRead("SELECT status FROM public.enrollments WHERE id=?", joined).getFirst());
                assertEquals(0, committedAuditRows(admin));
            } finally {
                cleanupSharedPostgresql(
                        () -> jdbc.execute("DROP TRIGGER IF EXISTS " + fault + " ON public.audit_logs"),
                        () -> jdbc.execute("DROP FUNCTION IF EXISTS public." + fault + "()"));
            }
        }

        @Test void denialMissingAndAdmissionDoNotWriteOrAudit() {
            UUID id = course("published", "Admission"); signIn(instructor, Role.INSTRUCTOR);
            assertThrows(org.springframework.security.access.AccessDeniedException.class, () -> service.hideCourse(id));
            assertThrows(org.springframework.security.access.AccessDeniedException.class, () -> service.list(tag, null, 0, 20));
            signIn(admin, Role.ADMIN);
            assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class, () -> service.requireCourseForHiding(UUID.randomUUID()));
            service.requireCourseForHiding(id);
            assertEquals("published", storedStatus(id)); assertEquals(0, committedAuditRows(admin));
        }

        @Test void listingUsesLiteralSubstringCOrderingPagingAndFormerInstructorNames() {
            UUID upper = course("published", "Alpha"); UUID lower = course("hidden", "alpha");
            UUID tie = course("hidden", "alpha"); UUID literal = course("hidden", "%_");
            jdbc.update("UPDATE public.users SET role='learner' WHERE id=?", instructor);
            signIn(admin, Role.ADMIN);
            var expected = new ArrayList<>(List.of(lower, tie));
            expected.sort(java.util.Comparator.comparing(UUID::toString));
            expected.addFirst(upper); expected.addFirst(literal);
            var all = service.list(tag.toLowerCase(), null, 0, 100);
            assertEquals(expected, all.content().stream().map(com.codemastery.modules.admin.application.service.AdminCourseService.AdminCourseItem::courseId).toList());
            assertTrue(all.content().stream().allMatch(row -> "IN20 Instructor".equals(row.instructorDisplayName())));
            var exactLiteral = service.list(tag + " %_", "hidden", 0, 100);
            assertEquals(1, exactLiteral.totalElements());
            assertEquals(List.of(literal), exactLiteral.content().stream()
                    .map(com.codemastery.modules.admin.application.service.AdminCourseService.AdminCourseItem::courseId).toList());
            assertEquals(upper, service.list(tag, null, 1, 1).content().getFirst().courseId());
            var beyond = service.list(tag, null, 20, 1);
            assertEquals(4, beyond.totalElements()); assertTrue(beyond.content().isEmpty());
            assertEquals("IN20 Instructor", service.hideCourse(lower).course().instructorDisplayName());
            org.mockito.Mockito.verify(identities, org.mockito.Mockito.never()).instructorDisplayNames(org.mockito.ArgumentMatchers.any());
        }

        @Test void aNameProviderFailureAfterAuditInsertAlsoRollsBackTheWholeHide() {
            UUID id = course("published", "Name failure"); UUID joined = enrollment(id);
            var reached = new AtomicBoolean();
            org.mockito.Mockito.doAnswer(call -> {
                assertEquals("hidden", jdbc.queryForObject("SELECT publication_status FROM courses WHERE id=?", String.class, id));
                assertEquals("active", jdbc.queryForObject("SELECT status FROM enrollments WHERE id=?", String.class, joined));
                assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=? AND target_reference=?", Integer.class, admin, id.toString()));
                assertEquals("published", storedStatus(id));
                assertEquals("completed", independentRead("SELECT status FROM enrollments WHERE id=?", joined).getFirst());
                assertEquals(0, committedAuditRows(admin));
                reached.set(true);
                throw new IllegalStateException("controlled summary failure after audit");
            })
                    .when(identities).userSummaries(java.util.Set.of(instructor));
            signIn(admin, Role.ADMIN);
            var failure = assertThrows(IllegalStateException.class, () -> service.hideCourse(id));
            assertEquals("controlled summary failure after audit", failure.getMessage());
            assertTrue(reached.get(), "must reach the post-audit provider fault");
            assertEquals("published", storedStatus(id)); assertEquals(0, committedAuditRows(admin));
            assertEquals("completed", independentRead("SELECT status FROM enrollments WHERE id=?", joined).getFirst());
        }

        @Test void courseRowsAndAuthNamesShareOneReadOnlyRepeatableReadSnapshot() {
            UUID id = course("hidden", "Snapshot");
            org.mockito.Mockito.doAnswer(call -> {
                assertEquals("repeatable read", jdbc.queryForObject("SHOW transaction_isolation", String.class));
                assertEquals("on", jdbc.queryForObject("SHOW transaction_read_only", String.class));
                // A separately committed writer changes BOTH projections after Course read, before Auth read.
                try (var db = dataSource.getConnection(); var stmt = db.prepareStatement("UPDATE public.users SET display_name='New name' WHERE id=?")) {
                    db.setAutoCommit(false); stmt.setObject(1, instructor); stmt.executeUpdate();
                    try (var title = db.prepareStatement("UPDATE public.courses SET title=? WHERE id=?")) {
                        title.setString(1, tag + " New title"); title.setObject(2, id); title.executeUpdate();
                    }
                    db.commit();
                }
                return call.callRealMethod();
            }).when(identities).userSummaries(java.util.Set.of(instructor));
            signIn(admin, Role.ADMIN);
            var row = service.list(tag, null, 0, 20).content().getFirst();
            assertEquals(tag + " Snapshot", row.title()); assertEquals("IN20 Instructor", row.instructorDisplayName());
            assertEquals("New name", independentRead("SELECT display_name FROM public.users WHERE id=?", instructor).getFirst());
            org.mockito.Mockito.verify(identities).userSummaries(java.util.Set.of(instructor));
        }

        @Test void ownerCanRepublishAndHideHasNoLessonCascade() {
            UUID id = course("published", "Republish");
            signIn(instructor, Role.INSTRUCTOR);
            var chapter = contentStructure.createCourseChapter(id, "Chapter");
            var lesson = contentStructure.createCourseLesson(id, chapter.id(), "Lesson", null);
            contentStructure.setCourseLessonPublication(id, lesson.id(), com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
            signIn(admin, Role.ADMIN); service.hideCourse(id);
            assertEquals("published", independentRead("SELECT publication_status FROM public.lessons WHERE id=?", lesson.id()).getFirst());
            signIn(fixtureTarget, Role.LEARNER);
            assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class, () -> contentStructure.getLearnerLesson(id, lesson.id()));
            signIn(instructor, Role.INSTRUCTOR);
            contentManagement.setOwnedCoursePublication(id, com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
            assertEquals("published", storedStatus(id)); assertEquals(1, committedAuditRows(admin));
            signIn(admin, Role.ADMIN);
            assertTrue(service.hideCourse(id).changed());
            assertFalse(service.hideCourse(id).changed());
            assertEquals("hidden", storedStatus(id)); assertEquals(2, committedAuditRows(admin));
        }

        @Test void simultaneousHidesSerializeAndAuditExactlyOnce() throws Exception {
            UUID id = course("published", "Race");
            var start = new java.util.concurrent.CountDownLatch(1);
            var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
            try {
                java.util.concurrent.Callable<Boolean> task = () -> {
                    signIn(admin, Role.ADMIN);
                    try { assertTrue(start.await(5, java.util.concurrent.TimeUnit.SECONDS)); return service.hideCourse(id).changed(); }
                    finally { SecurityContextHolder.clearContext(); }
                };
                var first = pool.submit(task); var second = pool.submit(task); start.countDown();
                assertTrue(first.get(10, java.util.concurrent.TimeUnit.SECONDS) ^ second.get(10, java.util.concurrent.TimeUnit.SECONDS));
                assertEquals(1, committedAuditRows(admin));
            } finally { start.countDown(); shutdown(pool); }
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings={"guard", "authoring", "mapping", "coverage", "progress"})
        void hideWaitsForTheActualRootParticipantAndReReadsItsCommittedState(String operation) throws Exception {
            UUID id = course("published", "Before");
            signIn(instructor, Role.INSTRUCTOR);
            var chapter = contentStructure.createCourseChapter(id, "Chapter");
            var lesson = contentStructure.createCourseLesson(id, chapter.id(), "Lesson", null);
            contentStructure.setCourseLessonPublication(id, lesson.id(), com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
            enrollment(id);
            var held = new java.util.concurrent.CountDownLatch(1); var release = new java.util.concurrent.CountDownLatch(1);
            var pid = new java.util.concurrent.atomic.AtomicInteger();
            var holderPid = new java.util.concurrent.atomic.AtomicInteger();
            var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
            try {
                var holder = pool.submit(() -> {
                    signIn(operation.equals("progress") ? fixtureTarget : instructor, operation.equals("progress") ? Role.LEARNER : Role.INSTRUCTOR);
                    try {
                        writable().executeWithoutResult(tx -> {
                            jdbc.execute("SET LOCAL statement_timeout='8s'");
                            holderPid.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                            if (operation.equals("progress")) progress.complete(id, lesson.id());
                            else contentManagement.withCourseConfigurationWrite(id, () -> {
                                if (operation.equals("authoring")) contentManagement.updateOwnedCourse(id, tag + " After", "Changed", null);
                                if (operation.equals("mapping") || operation.equals("coverage")) {
                                    var skill = graph.createSkill(id, "IN20 coverage", null);
                                    graph.mapLesson(id, lesson.id(), skill.id());
                                    if (operation.equals("coverage")) {
                                        questions.create(id, new com.codemastery.modules.assessment.application.service.QuestionBankService.QuestionInput(
                                                skill.id(), "Coverage question", "single_choice", "easy", List.of("A", "B"), List.of(true, false)));
                                        assertEquals(1L, questions.readCoverage(id, java.util.Set.of(skill.id())).questionCounts().get(skill.id()));
                                    }
                                }
                                return null;
                            });
                            held.countDown(); await(release);
                        });
                    } finally { SecurityContextHolder.clearContext(); }
                });
                assertTrue(held.await(5, java.util.concurrent.TimeUnit.SECONDS));
                signIn(admin, Role.ADMIN);
                var admission = new TransactionTemplate(transactionManager);
                admission.setReadOnly(true);
                admission.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
                admission.executeWithoutResult(tx -> {
                    jdbc.execute("SET LOCAL statement_timeout='1s'");
                    service.requireCourseForHiding(id); // succeeds while another transaction holds the root
                });
                assertEquals(0, committedAuditRows(admin));
                var hide = pool.submit(() -> {
                    signIn(admin, Role.ADMIN);
                    try { return writable().execute(tx -> {
                        jdbc.execute("SET LOCAL statement_timeout='8s'");
                        pid.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                        return service.hideCourse(id);
                    }); } finally { SecurityContextHolder.clearContext(); }
                });
                long deadline = System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(5);
                boolean blocked = false;
                while (System.nanoTime() < deadline && !hide.isDone()) {
                    if (pid.get() != 0 && Boolean.TRUE.equals(jdbc.queryForObject("SELECT ?=ANY(pg_blocking_pids(?))", Boolean.class, holderPid.get(), pid.get()))) { blocked = true; break; }
                    Thread.sleep(10);
                }
                assertTrue(blocked, "hide must be observed waiting on this participant's Course root");
                String waitingSql = jdbc.queryForObject("SELECT query FROM pg_stat_activity WHERE pid=?", String.class, pid.get());
                assertTrue(waitingSql.contains("public.courses") && waitingSql.contains("FOR UPDATE"), waitingSql);
                release.countDown(); holder.get(10, java.util.concurrent.TimeUnit.SECONDS);
                var result = hide.get(10, java.util.concurrent.TimeUnit.SECONDS);
                assertTrue(result.changed()); assertEquals("hidden", storedStatus(id)); assertEquals(1, committedAuditRows(admin));
                if (operation.equals("authoring")) assertEquals(tag + " After", result.course().title());
            } finally { release.countDown(); shutdown(pool); }
        }

        private void await(java.util.concurrent.CountDownLatch latch) {
            try { if (!latch.await(8, java.util.concurrent.TimeUnit.SECONDS)) throw new IllegalStateException("IN20 barrier timed out"); }
            catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); throw new IllegalStateException(interrupted); }
        }

        private void shutdown(java.util.concurrent.ExecutorService pool) {
            shutdown(pool, java.time.Duration.ofSeconds(12));
        }

        private void shutdown(java.util.concurrent.ExecutorService pool, java.time.Duration budget) {
            shutdownWorkers(pool, budget);
        }

        @Test void teardownFailureAttemptsRemainingStepsAndFencesLaterTests() {
            var first = new IllegalStateException("simulated trigger teardown failure");
            var second = new IllegalStateException("simulated function teardown failure");
            var attempted = new AtomicBoolean();
            try {
                assertEquals(first, assertThrows(IllegalStateException.class, () -> cleanupSharedPostgresql(
                        () -> { throw first; }, () -> { attempted.set(true); throw second; })));
                assertTrue(attempted.get());
                assertEquals(List.of(second), List.of(first.getSuppressed()));
                assertEquals(first, isolationLoss());
                assertThrows(IllegalStateException.class, () -> requireSharedPostgresqlIsolation());
                assertThrows(IllegalStateException.class, () -> cleanupSharedPostgresql(() -> {
                    throw new AssertionError("unsafe fixture deletion must not execute");
                }));
            } finally {
                assertTrue(clearSimulatedIsolationLoss(first));
            }
        }

        @Test void interruptedShutdownStillFencesAnUnterminatedWorkerAndPreservesInterrupt() throws Exception {
            var pool = java.util.concurrent.Executors.newSingleThreadExecutor();
            var started = new java.util.concurrent.CountDownLatch(1);
            var release = new java.util.concurrent.CountDownLatch(1);
            var worker = pool.submit(() -> {
                started.countDown();
                while (release.getCount() != 0) {
                    try { release.await(); }
                    catch (InterruptedException ignored) { /* model a JDBC worker that has not quiesced */ }
                }
            });
            Throwable simulated = null;
            try {
                assertTrue(started.await(5, java.util.concurrent.TimeUnit.SECONDS));
                Thread.currentThread().interrupt();
                simulated = assertThrows(IllegalStateException.class, () -> shutdown(pool, java.time.Duration.ofMillis(30)));
                assertTrue(Thread.currentThread().isInterrupted());
                assertEquals(simulated, isolationLoss());
                assertThrows(IllegalStateException.class, () -> requireSharedPostgresqlIsolation());
            } finally {
                Thread.interrupted();
                release.countDown();
                worker.get(5, java.util.concurrent.TimeUnit.SECONDS);
                pool.shutdownNow();
                assertTrue(pool.awaitTermination(5, java.util.concurrent.TimeUnit.SECONDS));
                if (simulated != null) assertTrue(clearSimulatedIsolationLoss(simulated));
            }
        }

        private void assertRuntimeIdentity(String role) {
            assertEquals(role, jdbc.queryForObject("SELECT current_user", String.class));
            assertFalse(jdbc.queryForObject("SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolinherit FROM pg_roles WHERE rolname=current_user", Boolean.class));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
                    + "WHERE n.nspname='public' AND c.relowner=(SELECT oid FROM pg_roles WHERE rolname=current_user)", Integer.class));
        }

        @Test void executableRuntimeMatrixSupportsListRootHideReconciliationAuditAndPreservesContainment() throws Exception {
            UUID id = course("published", "Runtime"); enrollment(id);
            String role = "in20_" + UUID.randomUUID().toString().replace("-", "");
            try {
                jdbc.execute("CREATE ROLE " + role + " NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT");
                jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
                String deployment = java.nio.file.Files.readString(java.nio.file.Path.of("..", "infrastructure", "vm", "deploy.sh"));
                String matrix = deployment.split("RUNTIME_PRIVILEGE_MATRIX='\n", 2)[1].split("\n'", 2)[0];
                for (String line : matrix.split("\n")) {
                    String[] fields = line.trim().split("\\s+");
                    if (!fields[1].equals("-")) jdbc.execute("GRANT " + fields[1] + " ON public." + fields[0] + " TO " + role);
                    if (!fields[2].equals("-")) for (String columns : fields[2].split("\\+"))
                        jdbc.execute("GRANT " + columns + " ON public." + fields[0] + " TO " + role);
                }
                signIn(admin, Role.ADMIN);
                String sessionRole = jdbc.queryForObject("SELECT current_user", String.class);
                var read = new TransactionTemplate(transactionManager);
                read.setReadOnly(true); read.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
                int rows = read.execute(tx -> {
                    jdbc.execute("SET LOCAL ROLE " + role);
                    assertRuntimeIdentity(role);
                    return service.list(tag, null, 0, 20).content().size();
                });
                assertEquals(1, rows);
                writable().executeWithoutResult(tx -> {
                    jdbc.execute("SET LOCAL ROLE " + role); assertRuntimeIdentity(role);
                    service.requireCourseForHiding(id); assertTrue(service.hideCourse(id).changed());
                });
                assertEquals(sessionRole, jdbc.queryForObject("SELECT current_user", String.class), "SET LOCAL ROLE must not escape its transaction");
                read.executeWithoutResult(tx -> {
                    jdbc.execute("SET LOCAL ROLE " + role); assertRuntimeIdentity(role);
                    var rowsRead = audit.search(admin, "course_hidden", "course", id, null, null, 0, 20);
                    assertEquals(1, rowsRead.totalElements());
                    assertEquals(id.toString(), rowsRead.content().getFirst().targetReference());
                });
                assertEquals("hidden", storedStatus(id)); assertEquals(1, committedAuditRows(admin));
                writable().executeWithoutResult(tx -> {
                    jdbc.execute("SET LOCAL ROLE " + role); assertRuntimeIdentity(role);
                    jdbc.execute("UPDATE users SET role=role, account_status=account_status WHERE false");
                });
                for (String sql : List.of("UPDATE audit_logs SET action=action WHERE false", "DELETE FROM audit_logs WHERE false",
                        "UPDATE courses SET instructor_id=instructor_id WHERE false", "UPDATE enrollments SET user_id=user_id WHERE false",
                        "UPDATE users SET email=email WHERE false", "UPDATE users SET display_name=display_name WHERE false",
                        "UPDATE users SET id=id WHERE false", "TRUNCATE audit_logs", "CREATE TABLE public.in20_forbidden(id integer)")) {
                    RuntimeException denied = assertThrows(RuntimeException.class, () -> writable().executeWithoutResult(tx -> {
                        jdbc.execute("SET LOCAL ROLE " + role); assertRuntimeIdentity(role); jdbc.execute(sql);
                    }));
                    assertEquals("42501", sqlState(denied), sql);
                }
            } finally {
                cleanupSharedPostgresql(() -> jdbc.execute("DROP OWNED BY " + role),
                        () -> jdbc.execute("DROP ROLE " + role));
            }
        }
    }

    /** IN21 B7-O07/O09/O10: production orchestration with committed PostgreSQL state. */
    @org.junit.jupiter.api.Nested
    class ContentModeration {
        @Autowired com.codemastery.modules.admin.application.service.ContentModerationService moderation;
        @Autowired com.codemastery.modules.interaction.application.service.ContentReportService reports;
        @Autowired com.codemastery.modules.interaction.application.service.DiscussionService discussions;
        @Autowired com.codemastery.modules.course.application.service.LessonProgressService progress;
        @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
        com.codemastery.modules.auth.application.service.UserAccountService identities;
        @MockitoSpyBean com.codemastery.modules.interaction.domain.repository.ContentReportRepository decisionRepository;
        UUID owner, course, chapter, lesson, retainedLesson, enrollment, post, reply;
        java.time.Instant auditEarliest;

        @BeforeEach void moderationFixtures() {
            owner = user("instructor", "IN21 owner");
            course=UUID.randomUUID(); chapter=UUID.randomUUID(); lesson=UUID.randomUUID(); retainedLesson=UUID.randomUUID();
            enrollment=UUID.randomUUID(); post=UUID.randomUUID(); reply=UUID.randomUUID();
            jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES(?,?,'IN21 Course','Fixture','published',false)",course,owner);
            jdbc.update("INSERT INTO chapters(id,course_id,title,position) VALUES(?,?,'Chapter',1)",chapter,course);
            jdbc.update("INSERT INTO lessons(id,chapter_id,title,position,publication_status) VALUES(?,?,'Reported Lesson',1,'published'),(?,?,'Retained Lesson',2,'published')",lesson,chapter,retainedLesson,chapter);
            jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status) VALUES(?,?,?,'active')",enrollment,fixtureTarget,course);
            jdbc.update("INSERT INTO lesson_progress(id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES(?,?,?,true,false)",UUID.randomUUID(),enrollment,retainedLesson);
            jdbc.update("INSERT INTO discussion_posts(id,lesson_id,author_id,parent_post_id,content,created_at,is_hidden) VALUES(?,?,?,null,?,now(),false)",post,lesson,fixtureTarget,"  <b>plain</b>\n ");
            jdbc.update("INSERT INTO discussion_posts(id,lesson_id,author_id,parent_post_id,content,created_at,is_hidden) VALUES(?,?,?,?,?,now(),false)",reply,lesson,owner,post,"reply");
            signIn(admin,Role.ADMIN);
            auditEarliest = java.time.Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        }

        @AfterEach void removeModerationFixtures() {
            SecurityContextHolder.clearContext();
            cleanupSharedPostgresql(() -> {
                jdbc.update("DELETE FROM audit_logs WHERE actor_id=?",admin);
                jdbc.update("DELETE FROM notifications WHERE user_id IN (?,?)",owner,fixtureTarget);
                jdbc.update("DELETE FROM content_reports WHERE reporter_id IN (?,?)",owner,fixtureTarget);
                jdbc.update("DELETE FROM discussion_posts WHERE lesson_id=? AND parent_post_id IS NOT NULL",lesson);
                jdbc.update("DELETE FROM discussion_posts WHERE lesson_id=?",lesson);
                jdbc.update("DELETE FROM lesson_progress WHERE enrollment_id=?",enrollment);
                jdbc.update("DELETE FROM enrollments WHERE id=?",enrollment);
                jdbc.update("DELETE FROM lessons WHERE chapter_id=?",chapter);
                jdbc.update("DELETE FROM chapters WHERE id=?",chapter);
                jdbc.update("DELETE FROM courses WHERE id=?",course);
            });
        }

        UUID report(boolean lessonTarget) {
            UUID id=UUID.randomUUID();
            jdbc.update("INSERT INTO content_reports(id,reporter_id,discussion_post_id,lesson_id,reason,status,created_at) VALUES(?,?,?,?,?,'open','2026-11-20T00:00:00Z')",
                    id,fixtureTarget,lessonTarget?null:post,lessonTarget?lesson:null," reason \n ");
            return id;
        }
        String reportStatus(UUID id) { return independentRead("SELECT status FROM content_reports WHERE id=?",id).getFirst(); }
        String lessonStatus() { return independentRead("SELECT publication_status FROM lessons WHERE id=?",lesson).getFirst(); }
        String membership() { return independentRead("SELECT status FROM enrollments WHERE id=?",enrollment).getFirst(); }
        boolean postHidden() { return Boolean.parseBoolean(independentRead("SELECT is_hidden::text FROM discussion_posts WHERE id=?",post).getFirst()); }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.CsvSource({
                "post,hide,read committed", "post,dismiss,read committed",
                "lesson,hide,read committed", "lesson,dismiss,read committed",
                "post,hide,repeatable read", "post,dismiss,repeatable read",
                "lesson,hide,repeatable read", "lesson,dismiss,repeatable read",
                "post,hide,serializable", "post,dismiss,serializable",
                "lesson,hide,serializable", "lesson,dismiss,serializable"})
        void defaultOuterIsolationMustMatchThePhysicalModerationTransaction(String target, String decision,
                                                                            String isolation) {
            UUID selected = report(target.equals("lesson"));
            var caller = new TransactionTemplate(transactionManager);
            caller.executeWithoutResult(tx -> {
                // Model an unspecified caller using a non-default PostgreSQL isolation level.
                // Spring metadata stays null; the actual transaction is deliberately observable.
                jdbc.execute("SET TRANSACTION ISOLATION LEVEL " + isolation);
                org.junit.jupiter.api.Assertions.assertNull(org.springframework.transaction.support.TransactionSynchronizationManager
                        .getCurrentTransactionIsolationLevel());
                assertEquals(isolation, jdbc.queryForObject("SHOW transaction_isolation", String.class));
                if (isolation.equals("read committed")) {
                    assertEquals(decision, moderation.decide(selected, () -> decision).decision());
                    assertEquals(decision.equals("hide") ? "resolved" : "dismissed",
                            jdbc.queryForObject("SELECT status FROM content_reports WHERE id=?", String.class, selected));
                    assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
                    // Joining must neither commit nor make pending effects visible to other connections.
                    assertEquals("open", reportStatus(selected));
                    assertEquals(0, committedAuditRows(admin));
                } else {
                    assertThrows(IllegalStateException.class, () -> moderation.decide(selected, () -> decision));
                    assertEquals("open", jdbc.queryForObject("SELECT status FROM content_reports WHERE id=?", String.class, selected));
                    assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
                }
                tx.setRollbackOnly();
            });
            assertEquals("open", reportStatus(selected));
            assertFalse(postHidden());
            assertEquals("published", lessonStatus());
            assertEquals(0, committedAuditRows(admin));
        }

        @ParameterizedTest
        @org.junit.jupiter.params.provider.CsvSource({"post,hide", "post,dismiss", "lesson,hide", "lesson,dismiss"})
        void physicalReadOnlyModerationIsRefusedEvenWithWritableSpringMetadata(String target, String decision) {
            UUID selected = report(target.equals("lesson"));
            new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
                jdbc.execute("SET TRANSACTION READ ONLY");
                assertFalse(TransactionSynchronizationManager.isCurrentTransactionReadOnly());
                assertEquals("on", jdbc.queryForObject("SHOW transaction_read_only", String.class));
                assertThrows(IllegalStateException.class, () -> moderation.decide(selected, () -> decision));
                assertEquals("open", jdbc.queryForObject("SELECT status FROM content_reports WHERE id=?", String.class, selected));
                assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE actor_id=?", Integer.class, admin));
                tx.setRollbackOnly();
            });
            assertEquals("open", reportStatus(selected));
            assertFalse(postHidden());
            assertEquals("published", lessonStatus());
            assertEquals(0, committedAuditRows(admin));
        }

        @Test void physicalDecisionGuardUsesTheEnlistedConnectionWithoutFlushingPendingEntities() {
            assertInstanceOf(org.springframework.orm.jpa.JpaTransactionManager.class, transactionManager);
            assertThrows(IllegalTransactionStateException.class, decisionRepository::isReadCommittedWriteTransaction);
            writable().executeWithoutResult(tx -> {
                assertSame(dataSource, ((org.springframework.orm.jpa.JpaTransactionManager) transactionManager).getDataSource());
                var connection = entityManager.unwrap(org.hibernate.engine.spi.SessionImplementor.class)
                        .getJdbcCoordinator().getLogicalConnection();
                assertSame(org.springframework.jdbc.datasource.DataSourceUtils.getConnection(dataSource), connection.getPhysicalConnection());
                assertTrue(Set.of(org.hibernate.ConnectionReleaseMode.ON_CLOSE, org.hibernate.ConnectionReleaseMode.AFTER_TRANSACTION)
                        .contains(connection.getConnectionHandlingMode().getReleaseMode()));
                String physical = jdbc.queryForObject("SELECT pg_backend_pid()||'/'||pg_current_xact_id()", String.class);
                // This invalid dirty entity would fail if the guard flushed it.
                changeFixtureThroughJpa("   ");
                assertTrue(decisionRepository.isReadCommittedWriteTransaction());
                String jpa = entityManager.unwrap(org.hibernate.Session.class).doReturningWork(c -> {
                    try (var q=c.createStatement(); var row=q.executeQuery("SELECT pg_backend_pid()||'/'||pg_current_xact_id()")) {
                        assertTrue(row.next()); return row.getString(1);
                    }
                });
                assertEquals(physical, jpa);
                assertEquals("Original name", jdbc.queryForObject("SELECT display_name FROM users WHERE id=?", String.class, fixtureTarget));
                assertEquals("Original name", committedFixtureName());
                assertFalse(tx.isCompleted());
                tx.setRollbackOnly();
            });
            assertEquals("Original name", committedFixtureName());
        }

        @ParameterizedTest @ValueSource(strings = {"REPEATABLE READ", "READ ONLY"})
        void physicalDecisionGuardRejectsIncompatibleEnlistedConnection(String mode) {
            writable().executeWithoutResult(tx -> {
                // Must precede the first transaction query; Spring metadata deliberately stays writable RC.
                jdbc.execute("SET TRANSACTION " + (mode.equals("READ ONLY") ? "READ ONLY" : "ISOLATION LEVEL " + mode));
                assertEquals(mode.equals("READ ONLY") ? "read committed/on" : "repeatable read/off",
                        jdbc.queryForObject("SELECT current_setting('transaction_isolation')||'/'||"
                                + "current_setting('transaction_read_only')", String.class));
                try (var separate = dataSource.getConnection(); var query = separate.createStatement();
                     var state = query.executeQuery("SELECT current_setting('transaction_isolation')||'/'||"
                             + "current_setting('transaction_read_only')")) {
                    assertTrue(state.next());
                    assertEquals("read committed/off", state.getString(1), "separate-connection negative control");
                } catch (java.sql.SQLException failure) { throw new IllegalStateException(failure); }
                assertFalse(decisionRepository.isReadCommittedWriteTransaction(), "direct physical repository guard");
                assertFalse(tx.isCompleted());
                tx.setRollbackOnly();
            });
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void lateLessonDecisionGuardFailureRollsBackEarlierCourseEffects(boolean providerFailure) {
            UUID selected = report(true);
            com.codemastery.modules.interaction.domain.repository.ContentReportRepository store =
                    AopTestUtils.getUltimateTargetObject(decisionRepository);
            var injected = new IllegalStateException("Controlled physical guard provider failure");
            doAnswer(call -> {
                assertEquals("hidden", jdbc.queryForObject("SELECT publication_status FROM lessons WHERE id=?", String.class, lesson));
                assertEquals("completed", jdbc.queryForObject("SELECT status FROM enrollments WHERE id=?", String.class, enrollment));
                assertEquals("published", lessonStatus());
                assertEquals("active", membership());
                if (providerFailure) throw injected;
                return false;
            }).when(store).isReadCommittedWriteTransaction();
            try {
                assertThrows(org.springframework.transaction.UnexpectedRollbackException.class,
                        () -> writable().executeWithoutResult(tx -> {
                            var failure = assertThrows(RuntimeException.class, () -> moderation.decide(selected, () -> "hide"));
                            if (providerFailure) assertSame(injected, failure.getCause());
                            else assertInstanceOf(IllegalStateException.class, failure);
                            assertTrue(tx.isRollbackOnly());
                        }));
                assertEquals("published", lessonStatus()); assertEquals("active", membership());
                assertEquals("open", reportStatus(selected)); assertEquals(0, committedAuditRows(admin));
            } finally { org.mockito.Mockito.reset(store); }
        }

        void conflict(Runnable action) {
            var failure=assertThrows(com.codemastery.common.exception.BusinessRuleException.class,action::run);
            assertEquals(org.springframework.http.HttpStatus.CONFLICT,failure.getStatus());
        }
        void canonicalAudits(String action,List<UUID> ids) {
            var expected=ids.stream().map(id->admin+"|"+action+"|content_report|"+id).sorted().toList();
            assertEquals(expected,independentRead("SELECT actor_id||'|'||action||'|'||target_type||'|'||target_reference FROM audit_logs WHERE actor_id=?",admin).stream().sorted().toList());
            // CT31 timestamps come from the application Clock, not the Docker guest's database clock.
            var times=jdbc.query("SELECT occurred_at FROM audit_logs WHERE actor_id=?",
                    (row,index)->row.getObject(1,java.time.OffsetDateTime.class).toInstant(),admin);
            var latest=java.time.Instant.now();
            for(var time:times) {
                assertFalse(time.isBefore(auditEarliest),"audit precedes this operation: "+time);
                assertFalse(time.isAfter(latest),"audit follows the completed operation: "+time);
                assertEquals(0,time.getNano()%1000,"CT31 microsecond precision");
            }
        }

        @Test void postHideResolvesAllOpenReportsAuditsEachAndConcealsTheQuestionAndReplies() {
            UUID first=report(false), second=report(false), other=report(true);
            var outcome=moderation.decide(first,()->"hide");
            assertEquals(java.util.Set.of(first,second),java.util.Set.copyOf(outcome.resolvedReportIds()));
            assertEquals("resolved",outcome.status()); assertTrue(postHidden());
            for(UUID id:List.of(first,second)) {
                assertEquals("resolved",reportStatus(id));
                assertEquals(outcome.resolvedAt(),jdbc.queryForObject("SELECT resolved_at FROM content_reports WHERE id=?",java.time.OffsetDateTime.class,id).toInstant());
            }
            assertEquals("open",reportStatus(other)); assertEquals("published",lessonStatus());
            canonicalAudits("report_post_hidden",List.of(first,second));
            signIn(fixtureTarget,Role.LEARNER);
            assertTrue(discussions.list(lesson,0,20).content().isEmpty());
            assertEquals(2,jdbc.queryForObject("SELECT count(*) FROM discussion_posts WHERE lesson_id=?",Integer.class,lesson));
            signIn(admin,Role.ADMIN); conflict(()->moderation.decide(second,()->"hide"));
            canonicalAudits("report_post_hidden",List.of(first,second));
        }

        @Test void lessonHideReconcilesCompletionAndOwnerCanRepublishWithoutReopeningReports() {
            UUID first=report(true), second=report(true), other=report(false);
            moderation.decide(first,()->"hide");
            assertEquals("hidden",lessonStatus()); assertEquals("completed",membership());
            assertEquals("open",reportStatus(other)); assertFalse(postHidden());
            canonicalAudits("report_lesson_hidden",List.of(first,second));
            signIn(fixtureTarget,Role.LEARNER);
            assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class,()->discussions.list(lesson,0,20));
            signIn(owner,Role.INSTRUCTOR);
            contentStructure.setCourseLessonPublication(course,lesson,com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
            assertEquals("published",lessonStatus()); assertEquals("active",membership());
            assertEquals("resolved",reportStatus(first));
            canonicalAudits("report_lesson_hidden",List.of(first,second));
        }

        @Test void dismissalChangesOnlyTheSelectedReportAndNeverTouchesContentOrCourse() {
            UUID selected=report(true),other=report(true),postReport=report(false);
            var result=moderation.decide(selected,()->"dismiss");
            assertEquals(List.of(selected),result.resolvedReportIds()); assertEquals("dismissed",reportStatus(selected));
            assertEquals("open",reportStatus(other)); assertEquals("open",reportStatus(postReport));
            assertEquals("published",lessonStatus()); assertEquals("active",membership()); assertFalse(postHidden());
            canonicalAudits("report_dismissed",List.of(selected));
            conflict(()->moderation.decide(selected,()->"hide"));
            conflict(()->moderation.decide(selected,()->"dismiss"));
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(booleans={false,true})
        void alreadyHiddenContentStillResolvesAndAuditsOpenReports(boolean lessonTarget) {
            if(lessonTarget) jdbc.update("UPDATE lessons SET publication_status='hidden' WHERE id=?",lesson);
            else jdbc.update("UPDATE discussion_posts SET is_hidden=true WHERE id=?",post);
            UUID first=report(lessonTarget),second=report(lessonTarget);
            moderation.decide(first,()->"hide");
            assertEquals("resolved",reportStatus(second));
            canonicalAudits(lessonTarget?"report_lesson_hidden":"report_post_hidden",List.of(first,second));
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.CsvSource({"post,1","post,2","lesson,1","lesson,2","dismiss,1"})
        void actualFirstOrLaterAuditInsertFailureRollsBackAllMutationsAndEarlierAudits(String target,int ordinal) {
            boolean lessonTarget=target.equals("lesson");
            UUID first=report(lessonTarget),second=report(lessonTarget);
            String fault="in21_"+first.toString().replace("-","");
            String content=lessonTarget?"(SELECT publication_status='hidden' FROM lessons WHERE id='"+lesson+"') AND (SELECT status='completed' FROM enrollments WHERE id='"+enrollment+"')"
                    :target.equals("post")?"(SELECT is_hidden FROM discussion_posts WHERE id='"+post+"')":"(SELECT NOT is_hidden FROM discussion_posts WHERE id='"+post+"')";
            String changed=target.equals("dismiss")?"(SELECT status='dismissed' FROM content_reports WHERE id='"+first+"')"
                    :"(SELECT count(*)=2 FROM content_reports WHERE id IN ('"+first+"','"+second+"') AND status='resolved')";
            try {
                jdbc.execute("CREATE FUNCTION public."+fault+"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.actor_id='"+admin+"' "
                        +"AND (SELECT count(*) FROM audit_logs WHERE actor_id=NEW.actor_id)="+(ordinal-1)+" THEN IF "+content+" AND "+changed
                        +" THEN RAISE EXCEPTION 'controlled IN21 audit fault' USING ERRCODE='P2101'; ELSE RAISE EXCEPTION 'missing prior writes' USING ERRCODE='P2102'; END IF; END IF; RETURN NEW; END $$");
                jdbc.execute("CREATE TRIGGER "+fault+" BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION public."+fault+"()");
                RuntimeException failure=assertThrows(RuntimeException.class,()->moderation.decide(first,()->target.equals("dismiss")?"dismiss":"hide"));
                assertEquals("P2101",sqlState(failure));
                assertFalse(postHidden()); assertEquals("published",lessonStatus()); assertEquals("active",membership());
                assertEquals("open",reportStatus(first)); assertEquals("open",reportStatus(second)); assertEquals(0,committedAuditRows(admin));
                assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM content_reports WHERE id IN (?,?) AND resolved_at IS NOT NULL",Integer.class,first,second));
            } finally {
                cleanupSharedPostgresql(()->jdbc.execute("DROP TRIGGER IF EXISTS "+fault+" ON audit_logs"),()->jdbc.execute("DROP FUNCTION IF EXISTS public."+fault+"()"));
            }
        }

        @Test void queueFiltersBeforePagingOrdersTiesAndReturnsHiddenContextAndEmptyDistantPages() {
            UUID first=report(false),second=report(true),third=report(false);
            moderation.decide(third,()->"dismiss");
            jdbc.update("UPDATE courses SET publication_status='hidden' WHERE id=?",course);
            jdbc.update("UPDATE lessons SET publication_status='hidden' WHERE id=?",lesson);
            var ids=List.of(first,second).stream().sorted(java.util.Comparator.comparing(UUID::toString)).toList();
            for(int page=0;page<2;page++) {
                var result=moderation.list(null,page,1); assertEquals(2,result.totalElements()); assertEquals(2,result.totalPages());
                var row=result.content().getFirst(); assertEquals(ids.get(page),row.reportId());
                assertEquals("Original name",row.reporterDisplayName()); assertEquals("IN21 Course",row.courseTitle());
                assertEquals("hidden",row.lessonPublicationStatus()); assertEquals(" reason \n ",row.reason());
                if(row.postId()!=null) assertEquals("  <b>plain</b>\n ",row.postContent());
                else org.junit.jupiter.api.Assertions.assertNull(row.postHidden());
            }
            assertTrue(moderation.list("open",Integer.MAX_VALUE,100).content().isEmpty());
            assertEquals(1,moderation.list("dismissed",0,20).totalElements()); assertEquals(0,moderation.list("resolved",0,20).totalPages());
        }

        @Test void queueSharesOneReadOnlyRepeatableReadSnapshotAcrossReportIdentityAndContextProviders() {
            UUID selected=report(false);
            org.mockito.Mockito.doAnswer(call->{
                assertEquals("repeatable read",jdbc.queryForObject("SHOW transaction_isolation",String.class));
                assertEquals("on",jdbc.queryForObject("SHOW transaction_read_only",String.class));
                try(var c=dataSource.getConnection();var q=c.createStatement()) {
                    c.setAutoCommit(false);
                    q.executeUpdate("UPDATE content_reports SET status='dismissed',resolved_at=now() WHERE id='"+selected+"'");
                    q.executeUpdate("UPDATE users SET display_name='New name' WHERE id='"+fixtureTarget+"'");
                    q.executeUpdate("UPDATE courses SET title='New Course' WHERE id='"+course+"'");
                    q.executeUpdate("UPDATE lessons SET title='New Lesson' WHERE id='"+lesson+"'"); c.commit();
                }
                return call.callRealMethod();
            }).when(identities).userSummaries(org.mockito.ArgumentMatchers.any());
            var row=moderation.list(null,0,20).content().getFirst();
            assertEquals("open",row.status()); assertEquals("Original name",row.reporterDisplayName());
            assertEquals("IN21 Course",row.courseTitle()); assertEquals("Reported Lesson",row.lessonTitle());
            assertEquals("dismissed",reportStatus(selected));
        }

        private void await(java.util.concurrent.CountDownLatch barrier) {
            try { assertTrue(barrier.await(8,java.util.concurrent.TimeUnit.SECONDS),"IN21 barrier"); }
            catch(InterruptedException interrupted) { Thread.currentThread().interrupt(); throw new IllegalStateException(interrupted); }
        }
        private void blocked(int pid,java.util.concurrent.Future<?> worker) throws Exception {
            long deadline=System.nanoTime()+java.util.concurrent.TimeUnit.SECONDS.toNanos(5);
            while(System.nanoTime()<deadline&&!worker.isDone()) {
                if(Boolean.TRUE.equals(jdbc.queryForObject("SELECT cardinality(pg_blocking_pids(?))>0",Boolean.class,pid))) return;
                java.util.concurrent.locks.LockSupport.parkNanos(java.util.concurrent.TimeUnit.MILLISECONDS.toNanos(5));
            }
            throw new AssertionError("worker was not observed waiting on PostgreSQL lock: "+pid);
        }
        private <T> T observed(java.util.concurrent.BlockingQueue<Integer> pid,java.util.function.Supplier<T> work) {
            signIn(admin,Role.ADMIN);
            try { return writable().execute(tx->{jdbc.execute("SET LOCAL statement_timeout='8s'");
                pid.add(jdbc.queryForObject("SELECT pg_backend_pid()",Integer.class)); return work.get();}); }
            finally { SecurityContextHolder.clearContext(); }
        }
        private int pid(java.util.concurrent.BlockingQueue<Integer> queue) throws Exception {
            Integer pid=queue.poll(5,java.util.concurrent.TimeUnit.SECONDS); org.junit.jupiter.api.Assertions.assertNotNull(pid); return pid;
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.CsvSource({"post,hide","post,dismiss","lesson,hide","lesson,dismiss"})
        void hideAndDismissBothOrdersRevalidateUnderLockWithoutDuplicateAudits(String target,String firstDecision) throws Exception {
            UUID selected=report(target.equals("lesson")),other=report(target.equals("lesson"));
            var held=new java.util.concurrent.CountDownLatch(1); var release=new java.util.concurrent.CountDownLatch(1);
            var ids=new java.util.concurrent.ArrayBlockingQueue<Integer>(1);
            var pool=boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2));
            try {
                var first=pool.submit(()->observed(new java.util.concurrent.ArrayBlockingQueue<>(1),()->{
                    var result=moderation.decide(selected,()->firstDecision); held.countDown(); await(release); return result;
                }));
                await(held);
                assertEquals("open",reportStatus(selected)); assertEquals(0,committedAuditRows(admin));
                var second=pool.submit(()->observed(ids,()->moderation.decide(selected,()->firstDecision.equals("hide")?"dismiss":"hide")));
                blocked(pid(ids),second); release.countDown(); first.get(10,java.util.concurrent.TimeUnit.SECONDS);
                var failure=assertThrows(java.util.concurrent.ExecutionException.class,()->second.get(10,java.util.concurrent.TimeUnit.SECONDS));
                assertEquals(org.springframework.http.HttpStatus.CONFLICT,((com.codemastery.common.exception.BusinessRuleException)failure.getCause()).getStatus());
                assertEquals(firstDecision.equals("hide")?"resolved":"dismissed",reportStatus(selected));
                assertEquals(firstDecision.equals("hide")?"resolved":"open",reportStatus(other));
                assertEquals(firstDecision.equals("hide")?2:1,committedAuditRows(admin));
                assertEquals(target.equals("lesson")&&firstDecision.equals("hide")?"hidden":"published",lessonStatus());
                assertEquals(target.equals("post")&&firstDecision.equals("hide"),postHidden());
            } finally { release.countDown(); shutdownWorkers(pool); }
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(booleans={false,true})
        void concurrentHidesThroughDifferentReportsSerializeOnTheContentOrCourseRoot(boolean lessonTarget) throws Exception {
            UUID firstReport=report(lessonTarget),secondReport=report(lessonTarget);
            var held=new java.util.concurrent.CountDownLatch(1);var release=new java.util.concurrent.CountDownLatch(1);
            var ids=new java.util.concurrent.ArrayBlockingQueue<Integer>(1);var pool=boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2));
            try {
                var first=pool.submit(()->observed(new java.util.concurrent.ArrayBlockingQueue<>(1),()->{
                    var result=moderation.decide(firstReport,()->"hide");held.countDown();await(release);return result;
                }));await(held);
                var second=pool.submit(()->observed(ids,()->moderation.decide(secondReport,()->"hide")));
                blocked(pid(ids),second);release.countDown();first.get(10,java.util.concurrent.TimeUnit.SECONDS);
                var failure=assertThrows(java.util.concurrent.ExecutionException.class,()->second.get(10,java.util.concurrent.TimeUnit.SECONDS));
                assertEquals(org.springframework.http.HttpStatus.CONFLICT,((com.codemastery.common.exception.BusinessRuleException)failure.getCause()).getStatus());
                canonicalAudits(lessonTarget?"report_lesson_hidden":"report_post_hidden",List.of(firstReport,secondReport));
            } finally {release.countDown();shutdownWorkers(pool);}
        }

        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings={"authoring","progress"})
        void lessonModerationWaitsForExistingCourseWriterRootBeforeAnyReportLock(String writer) throws Exception {
            UUID selected=report(true);
            var held=new java.util.concurrent.CountDownLatch(1);var release=new java.util.concurrent.CountDownLatch(1);
            var ids=new java.util.concurrent.ArrayBlockingQueue<Integer>(1);var pool=boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2));
            try {
                var holder=pool.submit(()->{
                    signIn(writer.equals("progress")?fixtureTarget:owner,writer.equals("progress")?Role.LEARNER:Role.INSTRUCTOR);
                    try {writable().executeWithoutResult(tx->{
                        jdbc.execute("SET LOCAL statement_timeout='8s'");
                        if(writer.equals("progress")) progress.complete(course,retainedLesson);
                        else contentManagement.updateOwnedCourse(course,"Writer Course","Fixture",null);
                        held.countDown();await(release);
                    });}finally {SecurityContextHolder.clearContext();}
                });await(held);
                var hide=pool.submit(()->observed(ids,()->moderation.decide(selected,()->"hide")));
                int waiting=pid(ids);blocked(waiting,hide);
                String sql=jdbc.queryForObject("SELECT query FROM pg_stat_activity WHERE pid=?",String.class,waiting);
                assertTrue(sql.contains("courses")&&sql.contains("FOR UPDATE"),sql);
                release.countDown();holder.get(10,java.util.concurrent.TimeUnit.SECONDS);hide.get(10,java.util.concurrent.TimeUnit.SECONDS);
                assertEquals("hidden",lessonStatus());assertEquals("completed",membership());
            } finally {release.countDown();shutdownWorkers(pool);}
        }

        @Test void exactLookupSurvivesConcurrentStatusPartitionMovesAndLockedMutationRejectsStaleLifecycle() {
            UUID selected=report(false),other=report(false);
            var failure=assertThrows(com.codemastery.common.exception.BusinessRuleException.class,()->moderation.decide(selected,()->{
                try(var c=dataSource.getConnection();var q=c.createStatement()) {
                    q.executeUpdate("UPDATE content_reports SET status='dismissed',resolved_at=now() WHERE id='"+selected+"'");
                    q.executeUpdate("UPDATE content_reports SET status='resolved',resolved_at=now() WHERE id='"+other+"'");
                }catch(SQLException error){throw new IllegalStateException(error);}
                return "hide";
            }));
            assertEquals(org.springframework.http.HttpStatus.CONFLICT,failure.getStatus());assertFalse(postHidden());assertEquals(0,committedAuditRows(admin));
            var target=reports.findReportForModeration(selected).orElseThrow();assertEquals("dismissed",target.status());assertEquals(post,target.postId());
        }

        @Test void actualExistingRuntimeMatrixPermitsEveryDecisionAndQueueWithoutPrivilegeExpansion() throws Exception {
            UUID postReport=report(false),lessonReport=report(true),dismiss=report(true);
            String role="in21_"+UUID.randomUUID().toString().replace("-","");
            try {
                jdbc.execute("CREATE ROLE "+role+" NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT");jdbc.execute("GRANT USAGE ON SCHEMA public TO "+role);
                String deployment=java.nio.file.Files.readString(java.nio.file.Path.of("..","infrastructure","vm","deploy.sh"));
                String matrix=deployment.split("RUNTIME_PRIVILEGE_MATRIX='\n",2)[1].split("\n'",2)[0];
                for(String line:matrix.split("\n")) {
                    String[] fields=line.trim().split("\\s+");
                    if(!fields[1].equals("-"))jdbc.execute("GRANT "+fields[1]+" ON public."+fields[0]+" TO "+role);
                    if(!fields[2].equals("-"))for(String columns:fields[2].split("\\+"))jdbc.execute("GRANT "+columns+" ON public."+fields[0]+" TO "+role);
                }
                var read=new TransactionTemplate(transactionManager);read.setReadOnly(true);read.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
                read.executeWithoutResult(tx->{jdbc.execute("SET LOCAL ROLE "+role);assertEquals(role,jdbc.queryForObject("SELECT current_user",String.class));assertEquals(3,moderation.list(null,0,20).totalElements());});
                for(var operation:List.of(java.util.Map.entry(dismiss,"dismiss"),java.util.Map.entry(postReport,"hide"),java.util.Map.entry(lessonReport,"hide"))) {
                    writable().executeWithoutResult(tx->{jdbc.execute("SET LOCAL ROLE "+role);assertEquals(role,jdbc.queryForObject("SELECT current_user",String.class));
                        assertFalse(jdbc.queryForObject("SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolinherit FROM pg_roles WHERE rolname=current_user",Boolean.class));
                        assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relowner=(SELECT oid FROM pg_roles WHERE rolname=current_user)",Integer.class));
                        moderation.decide(operation.getKey(),()->operation.getValue());});
                }
                assertTrue(postHidden());assertEquals("hidden",lessonStatus());assertEquals("completed",membership());assertEquals(3,committedAuditRows(admin));
                for(String sql:List.of("UPDATE content_reports SET reason=reason WHERE false","UPDATE discussion_posts SET content=content WHERE false",
                        "UPDATE lessons SET chapter_id=chapter_id WHERE false","UPDATE enrollments SET user_id=user_id WHERE false",
                        "UPDATE audit_logs SET action=action WHERE false","DELETE FROM audit_logs WHERE false","TRUNCATE content_reports","CREATE TABLE public.in21_forbidden(id integer)")) {
                    var denied=assertThrows(RuntimeException.class,()->writable().executeWithoutResult(tx->{jdbc.execute("SET LOCAL ROLE "+role);jdbc.execute(sql);}));assertEquals("42501",sqlState(denied),sql);
                }
            }finally {cleanupSharedPostgresql(()->jdbc.execute("DROP OWNED BY "+role),()->jdbc.execute("DROP ROLE "+role));}
        }
        @org.junit.jupiter.params.ParameterizedTest
        @org.junit.jupiter.params.provider.ValueSource(strings={"insert-first","admission-first"})
        void intakeRaceResolvesTheLockedOpenSetAndAllowsALaterAdmittedReport(String order) throws Exception {
            UUID selected=report(false);
            var admitted=new java.util.concurrent.CountDownLatch(1);var release=new java.util.concurrent.CountDownLatch(1);
            var pool=boundedWorkers(java.util.concurrent.Executors.newSingleThreadExecutor());
            try {
                var intake=pool.submit(()->{
                    signIn(fixtureTarget,Role.LEARNER);
                    try {return writable().execute(tx->{
                        var created=reports.reportPost(lesson,post,()->{
                            if(order.equals("admission-first")){admitted.countDown();await(release);}return "racing report";
                        });
                        if(order.equals("insert-first")){admitted.countDown();await(release);}return created.getId();
                    });}finally{SecurityContextHolder.clearContext();}
                });await(admitted);
                if(order.equals("insert-first")) {
                    release.countDown();UUID incoming=intake.get(10,java.util.concurrent.TimeUnit.SECONDS);
                    moderation.decide(selected,()->"hide");assertEquals("resolved",reportStatus(incoming));
                    canonicalAudits("report_post_hidden",List.of(selected,incoming));
                }else{
                    moderation.decide(selected,()->"hide");release.countDown();UUID incoming=intake.get(10,java.util.concurrent.TimeUnit.SECONDS);
                    // CT30 admits at the visible-target read; CT32 resolves its locked set, not future rows.
                    assertEquals("open",reportStatus(incoming));assertTrue(postHidden());
                    moderation.decide(incoming,()->"hide");assertEquals("resolved",reportStatus(incoming));
                    canonicalAudits("report_post_hidden",List.of(selected,incoming));
                }
            }finally{release.countDown();shutdownWorkers(pool);}
        }

        @Test void aDismissedSiblingDoesNotPreventHideThroughAnotherStillOpenReport() {
            UUID dismissed=report(false),selected=report(false);
            moderation.decide(dismissed,()->"dismiss");moderation.decide(selected,()->"hide");
            assertEquals("dismissed",reportStatus(dismissed));assertEquals("resolved",reportStatus(selected));assertTrue(postHidden());
            assertEquals(2,committedAuditRows(admin));
        }

        @Test void realHttpServerExecutesAllDecisionsUsingOnlyFreshRestrictedLoginCredentials() throws Exception {
            UUID selectedPost=report(false),selectedLesson=report(true),selectedDismiss=report(true);
            String role="in21_login_"+UUID.randomUUID().toString().replace("-","");
            String password=ephemeralJwtSecret();
            UUID session=UUID.randomUUID();
            jdbc.update("INSERT INTO refresh_sessions(id,user_id,created_at,expires_at) VALUES(?,?,now(),now()+interval '1 hour')",session,admin);
            try {
                jdbc.execute("CREATE ROLE "+role+" LOGIN PASSWORD '"+password+"' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT");
                jdbc.execute("GRANT USAGE ON SCHEMA public TO "+role);
                String deployment=java.nio.file.Files.readString(java.nio.file.Path.of("..","infrastructure","vm","deploy.sh"));
                String matrix=deployment.split("RUNTIME_PRIVILEGE_MATRIX='\n",2)[1].split("\n'",2)[0];
                for(String line:matrix.split("\n")) {
                    String[] fields=line.trim().split("\\s+");
                    if(!fields[1].equals("-"))jdbc.execute("GRANT "+fields[1]+" ON public."+fields[0]+" TO "+role);
                    if(!fields[2].equals("-"))for(String columns:fields[2].split("\\+"))jdbc.execute("GRANT "+columns+" ON public."+fields[0]+" TO "+role);
                }
                try(var server=new org.springframework.boot.builder.SpringApplicationBuilder(com.codemastery.CodeMasteryApplication.class)
                        .profiles("test").run("--server.address=127.0.0.1","--server.port=0","--spring.datasource.url="+POSTGRES.getJdbcUrl(),
                                "--spring.datasource.username="+role,"--spring.datasource.password="+password,"--spring.datasource.hikari.maximum-pool-size=3",
                                "--spring.flyway.enabled=false","--JWT_SECRET="+JWT_SECRET,"--logging.level.root=WARN")) {
                    var source=server.getBean(DataSource.class);
                    try(var connection=source.getConnection();var query=connection.createStatement();var row=query.executeQuery("SELECT current_user,session_user")) {
                        assertTrue(row.next());assertEquals(role,row.getString(1));assertEquals(role,row.getString(2));
                    }
                    int port=((org.springframework.boot.web.server.context.WebServerApplicationContext)server).getWebServer().getPort();
                    String root="http://127.0.0.1:"+port+"/api/admin/content-reports";
                    var provider=server.getBean(com.codemastery.modules.auth.infrastructure.security.JwtTokenProvider.class);
                    String bearer="Bearer "+provider.createToken(admin,session);
                    try(var client=java.net.http.HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(5)).build()) {
                        var unauth=client.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(root+"/bad/decision")).timeout(java.time.Duration.ofSeconds(10))
                                .header("Content-Type","application/x-www-form-urlencoded").PUT(java.net.http.HttpRequest.BodyPublishers.ofString("bad=%Q")).build(),java.net.http.HttpResponse.BodyHandlers.ofString());
                        assertEquals(401,unauth.statusCode());assertEquals("no-store",unauth.headers().firstValue("Cache-Control").orElseThrow());
                        var response=client.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(root)).timeout(java.time.Duration.ofSeconds(10)).header("Authorization",bearer).build(),java.net.http.HttpResponse.BodyHandlers.ofString());
                        assertEquals(200,response.statusCode(),response.body());assertEquals("no-store",response.headers().firstValue("Cache-Control").orElseThrow());
                        for(var operation:List.of(java.util.Map.entry(selectedDismiss,"dismiss"),java.util.Map.entry(selectedPost,"hide"),java.util.Map.entry(selectedLesson,"hide"))) {
                            var request=java.net.http.HttpRequest.newBuilder(java.net.URI.create(root+"/"+operation.getKey()+"/decision")).timeout(java.time.Duration.ofSeconds(10))
                                    .header("Authorization",bearer).header("Content-Type","application/json").PUT(java.net.http.HttpRequest.BodyPublishers.ofString("{\"decision\":\""+operation.getValue()+"\"}")).build();
                            response=client.send(request,java.net.http.HttpResponse.BodyHandlers.ofString());assertEquals(200,response.statusCode(),response.body());
                            assertEquals("no-store",response.headers().firstValue("Cache-Control").orElseThrow());
                            response=client.send(request,java.net.http.HttpResponse.BodyHandlers.ofString());assertEquals(409,response.statusCode(),response.body());
                        }
                    }
                    assertTrue(postHidden());assertEquals("hidden",lessonStatus());assertEquals("completed",membership());assertEquals(3,committedAuditRows(admin));
                }
            }finally{
                cleanupSharedPostgresql(()->jdbc.update("DELETE FROM refresh_sessions WHERE id=?",session),
                        ()->jdbc.execute("DROP OWNED BY "+role),()->jdbc.execute("DROP ROLE "+role));
            }
        }
    }

    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
    private com.codemastery.modules.assessment.application.service.AssignmentService reminderAssignments;
    @Autowired private com.codemastery.modules.course.application.service.EnrollmentService reminderEnrollments;
    @Autowired private com.codemastery.modules.course.application.service.CourseCatalogueService reminderCatalogue;
    @Autowired private com.codemastery.modules.interaction.application.service.NotificationService reminderNotifications;
    @Autowired private com.codemastery.modules.interaction.domain.repository.NotificationRepository reminderRepository;

    private static final java.time.Instant REMINDER_NOW = java.time.Instant.parse("2040-01-02T03:04:05.123456789Z");
    private static final java.time.Instant REMINDER_START = REMINDER_NOW.truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    private static final java.time.Instant REMINDER_END = REMINDER_START.plusSeconds(90 * 60);

    private com.codemastery.modules.interaction.application.scheduler.DeadlineReminderScheduler reminderScheduler(
            java.time.Clock clock, com.codemastery.modules.interaction.application.service.NotificationService notifications) {
        return new com.codemastery.modules.interaction.application.scheduler.DeadlineReminderScheduler(
                reminderAssignments, reminderEnrollments, reminderCatalogue, notifications, transactionManager, 90, 2, clock);
    }

    /** Committed, unique IN08 fixtures; cleanup runs only after bounded workers have terminated. */
    private final class ReminderFixture implements AutoCloseable {
        final UUID course = UUID.randomUUID(), chapter = UUID.randomUUID(), lesson = UUID.randomUUID();
        final UUID instructor;
        final String courseTitle = "IN08 " + course;
        final List<UUID> assignmentIds = new ArrayList<>();
        ReminderFixture() { this((step, id) -> { }); }
        ReminderFixture(java.util.function.BiConsumer<String, UUID> afterStep) {
            instructor = user("instructor", "IN08 Instructor");
            try {
                jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES (?,?,?,'Fixture','published',false)", course,instructor,courseTitle);
                afterStep.accept("course", course);
                jdbc.update("INSERT INTO chapters(id,course_id,title,position) VALUES (?,?,'Chapter',1)",chapter,course);
                afterStep.accept("chapter", course);
                jdbc.update("INSERT INTO lessons(id,chapter_id,title,position,publication_status) VALUES (?,?,'Lesson',1,'published')",lesson,chapter);
                afterStep.accept("lesson", course);
                join(fixtureTarget,"active");
                afterStep.accept("join", course);
            } catch (RuntimeException | Error failure) {
                try { close(); }
                catch (RuntimeException | Error cleanup) {
                    if (cleanup != failure) failure.addSuppressed(cleanup);
                }
                throw failure;
            }
        }
        UUID learner(String status) {
            UUID learner = user("learner", "IN08 Learner");
            if (status != null) join(learner,status);
            return learner;
        }
        void join(UUID learner, String status) {
            jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status) VALUES (?,?,?,?)",UUID.randomUUID(),learner,course,status);
        }
        UUID assignment(java.time.Instant deadline) { return assignment(UUID.randomUUID(),deadline,lesson); }
        UUID assignment(UUID id, java.time.Instant deadline, UUID boundLesson) {
            assignmentIds.add(id);
            jdbc.update("INSERT INTO assignments(id,course_id,lesson_id,title,instructions,deadline_at,publication_status) VALUES (?,?,?,'Lab " + id + "','Do it',?,'published')",
                    id,course,boundLesson,java.sql.Timestamp.from(deadline));
            return id;
        }
        void submit(UUID assignment, UUID learner) {
            jdbc.update("INSERT INTO submissions(id,assignment_id,user_id,object_key,original_filename,submitted_at) VALUES (?,?,?,'fixture/key','work.pdf',?)",
                    UUID.randomUUID(),assignment,learner,java.sql.Timestamp.from(REMINDER_START));
        }
        UUID id(UUID assignment, UUID learner, java.time.Instant deadline) {
            return com.codemastery.modules.interaction.application.service.NotificationService.derivedId("deadline-reminder",
                    assignment.toString(),learner.toString(),deadline.truncatedTo(java.time.temporal.ChronoUnit.MICROS).toString());
        }
        int count() {
            // A direct connection is deliberately independent of any test/candidate transaction.
            try (var connection=dataSource.getConnection(); var query=connection.prepareStatement("SELECT count(*) FROM notifications WHERE message LIKE ?")) {
                query.setString(1,"%\""+courseTitle+"\"%");
                try(var rows=query.executeQuery()) { assertTrue(rows.next()); return rows.getInt(1); }
            } catch(SQLException failure) { throw new IllegalStateException(failure); }
        }
        int run() { return reminderScheduler(java.time.Clock.fixed(REMINDER_NOW,java.time.ZoneOffset.UTC),reminderNotifications).runPass(); }
        @Override public void close() {
            cleanupSharedPostgresql(() -> {
                jdbc.update("DELETE FROM notifications WHERE message LIKE ?","%\""+courseTitle+"\"%");
                jdbc.update("DELETE FROM submissions WHERE assignment_id IN (SELECT id FROM assignments WHERE course_id=?)",course);
                jdbc.update("DELETE FROM assignments WHERE course_id=?",course);
                jdbc.update("DELETE FROM enrollments WHERE course_id=?",course);
                jdbc.update("DELETE FROM lessons WHERE chapter_id=?",chapter);
                jdbc.update("DELETE FROM chapters WHERE course_id=?",course);
                jdbc.update("DELETE FROM courses WHERE id=?",course);
            });
        }
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({"course,false","chapter,false","lesson,false","join,false",
            "course,true","chapter,true","lesson,true","join,true"})
    void deadlineReminderFailedSetupCleansCommittedRowsAndPreservesOriginalFailure(String step, boolean fatal) {
        var id = new java.util.concurrent.atomic.AtomicReference<UUID>();
        Throwable original = fatal ? new AssertionError("Synthetic reminder setup failure")
                : new IllegalStateException("Synthetic reminder setup failure");
        assertSame(original, assertThrows(original.getClass(), () -> new ReminderFixture((created, course) -> {
            id.set(course);
            if (created.equals(step)) {
                if (original instanceof Error error) throw error;
                throw (RuntimeException) original;
            }
        })));
        assertNotNull(id.get());
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM courses WHERE id=?", Integer.class, id.get()));
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM chapters WHERE course_id=?", Integer.class, id.get()));
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM enrollments WHERE course_id=?", Integer.class, id.get()));
        org.junit.jupiter.api.Assertions.assertNull(isolationLoss(), "successful partial-setup cleanup must preserve shared isolation");
    }

    @Test void deadlineReminderSetupKeepsOriginalErrorAndSuppressedCleanupFailureWithTheFenceIntact() {
        var id = new java.util.concurrent.atomic.AtomicReference<UUID>();
        String fault = "in08_cleanup_" + UUID.randomUUID().toString().replace("-", "");
        var original = new AssertionError("Synthetic setup error before join");
        Throwable observedCleanup = null;
        try {
            assertSame(original, assertThrows(AssertionError.class, () -> new ReminderFixture((step, course) -> {
                if (!step.equals("lesson")) return;
                id.set(course);
                jdbc.execute("CREATE FUNCTION " + fault + "() RETURNS trigger LANGUAGE plpgsql "
                        + "AS 'BEGIN RAISE EXCEPTION ''Synthetic fixture cleanup failure''; END'");
                jdbc.execute("CREATE TRIGGER " + fault + " BEFORE DELETE ON courses FOR EACH ROW "
                        + "WHEN (OLD.id='" + course + "'::uuid) EXECUTE FUNCTION " + fault + "()");
                throw original;
            })));
            assertEquals(1, original.getSuppressed().length);
            observedCleanup = original.getSuppressed()[0];
            assertSame(observedCleanup, isolationLoss(), "failed cleanup must retain the shared isolation fence");
            assertThrows(IllegalStateException.class, () -> cleanupSharedPostgresql(() -> {
                throw new AssertionError("the fence must refuse fixture mutations");
            }));
        } finally {
            jdbc.execute("DROP TRIGGER IF EXISTS " + fault + " ON courses");
            jdbc.execute("DROP FUNCTION IF EXISTS " + fault + "()");
            if (observedCleanup != null) assertTrue(clearSimulatedIsolationLoss(observedCleanup),
                    "retire only this fully observed cleanup-failure simulation");
            if (id.get() != null) cleanupSharedPostgresql(() -> jdbc.update("DELETE FROM courses WHERE id=?", id.get()));
        }
    }

    @Test void deadlineReminderDiscoveryUsesReadCommittedReadOnlyWithoutOwningCandidateWrites() {
        try(var fixture=new ReminderFixture()) {
            fixture.assignment(REMINDER_START.plusSeconds(60));
            var observed=new java.util.concurrent.atomic.AtomicInteger();
            org.mockito.Mockito.doAnswer(call->{
                assertEquals("read committed",jdbc.queryForObject("SHOW transaction_isolation",String.class));
                assertEquals("on",jdbc.queryForObject("SHOW transaction_read_only",String.class));
                observed.incrementAndGet();return call.callRealMethod();
            }).when(reminderAssignments).findReminderCandidates(org.mockito.ArgumentMatchers.any(),
                    org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.anyInt());
            assertEquals(1,fixture.run());assertEquals(1,observed.get());assertEquals(1,fixture.count());
        }
    }

    @Test void deadlineReminderWindowPagesUseMicrosecondsAndUnsignedUuidCursorOrdering() {
        try(var fixture=new ReminderFixture()) {
            fixture.assignment(REMINDER_START); // exclusive lower boundary
            fixture.assignment(REMINDER_END.plusNanos(1000)); // beyond inclusive upper boundary
            var expected = new java.util.HashSet<UUID>();
            expected.add(fixture.assignment(REMINDER_START.plusNanos(1000)));
            java.time.Instant equal=REMINDER_START.plusSeconds(60);
            expected.add(fixture.assignment(new UUID(0x7fffffffffffffffL,courseBits(fixture.course)),equal,null));
            expected.add(fixture.assignment(new UUID(0x8000000000000000L,courseBits(fixture.course)),equal,fixture.lesson));
            expected.add(fixture.assignment(new UUID(0xffffffffffffffffL,courseBits(fixture.course)),equal,fixture.lesson));
            expected.add(fixture.assignment(REMINDER_END));
            assertEquals(5,fixture.run()); assertEquals(5,fixture.count());
            var actual=jdbc.queryForList("SELECT id FROM notifications WHERE message LIKE ?",UUID.class,"%\""+fixture.courseTitle+"\"%");
            var expectedIds=expected.stream().map(assignment -> {
                java.time.Instant deadline=jdbc.queryForObject("SELECT deadline_at FROM assignments WHERE id=?",java.sql.Timestamp.class,assignment).toInstant();
                return fixture.id(assignment,fixtureTarget,deadline);
            }).collect(java.util.stream.Collectors.toSet());
            assertEquals(expectedIds,new java.util.HashSet<>(actual));
            assertEquals(0,fixture.run()); assertEquals(5,fixture.count());
        }
    }
    private static long courseBits(UUID course) { return course.getLeastSignificantBits(); }

    @Test void deadlineReminderRecipientsAreJoinedMinusEverySubmissionAndMessagesAreExact() {
        try(var fixture=new ReminderFixture()) {
            UUID completed=fixture.learner("completed"), left=fixture.learner("left"), outsider=fixture.learner(null);
            UUID submitted=fixture.learner("active"), graded=fixture.learner("completed"), locked=fixture.learner("active");
            jdbc.update("UPDATE users SET account_status='locked' WHERE id=?",locked);
            var deadline=REMINDER_START.plusSeconds(60);
            UUID assignment=fixture.assignment(deadline);
            fixture.submit(assignment,submitted); fixture.submit(assignment,graded);
            jdbc.update("UPDATE submissions SET grade_percentage=80,feedback='Done',graded_at=submitted_at WHERE assignment_id=? AND user_id=?",assignment,graded);
            assertEquals(3,fixture.run()); assertEquals(3,fixture.count());
            var recipients=jdbc.queryForList("SELECT user_id FROM notifications WHERE message LIKE ?",UUID.class,"%\""+fixture.courseTitle+"\"%");
            assertEquals(java.util.Set.of(fixtureTarget,completed,locked),new java.util.HashSet<>(recipients));
            assertFalse(recipients.contains(left)); assertFalse(recipients.contains(outsider));
            String message="Reminder: the assignment \"Lab "+assignment+"\" in \""+fixture.courseTitle+"\" is due soon. Open the assignment to see its deadline.";
            for(UUID recipient:recipients) assertEquals(message,jdbc.queryForObject("SELECT message FROM notifications WHERE id=? AND NOT is_read",String.class,fixture.id(assignment,recipient,deadline)));
        }
    }

    @Test void deadlineReminderRepeatsNewMembershipAndChangedDeadlinePersistExactlyOnce() {
        try(var fixture=new ReminderFixture()) {
            var deadline=REMINDER_START.plusSeconds(60);
            UUID assignment=fixture.assignment(deadline);
            assertEquals(1,fixture.run()); assertEquals(0,fixture.run());
            UUID joined=fixture.learner("active");
            assertEquals(1,fixture.run()); assertEquals(2,fixture.count());
            var moved=deadline.plusSeconds(60);
            jdbc.update("UPDATE assignments SET deadline_at=? WHERE id=?",java.sql.Timestamp.from(moved),assignment);
            assertEquals(2,fixture.run()); assertEquals(4,fixture.count()); assertEquals(0,fixture.run());
            for(UUID learner:List.of(fixtureTarget,joined)) for(var due:List.of(deadline,moved))
                assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM notifications WHERE id=?",Integer.class,fixture.id(assignment,learner,due)));
        }
    }

    @Test void deadlineReminderVisibilityAndCurrentBindingAreRecheckedOnEveryPass() {
        try(var fixture=new ReminderFixture()) {
            UUID assignment=fixture.assignment(REMINDER_START.plusSeconds(60));
            jdbc.update("UPDATE lessons SET publication_status='hidden' WHERE id=?",fixture.lesson);
            assertEquals(0,fixture.run());
            jdbc.update("UPDATE assignments SET lesson_id=null WHERE id=?",assignment);
            assertEquals(1,fixture.run());
            jdbc.update("UPDATE courses SET publication_status='hidden' WHERE id=?",fixture.course);
            jdbc.update("UPDATE assignments SET deadline_at=? WHERE id=?",java.sql.Timestamp.from(REMINDER_START.plusSeconds(120)),assignment);
            assertEquals(0,fixture.run()); assertEquals(1,fixture.count());
        }
    }

    @Test void deadlineReminderForeignCourseLessonBindingIsRejected() {
        try(var foreign=new ReminderFixture();var source=new ReminderFixture()) {
            source.assignment(UUID.randomUUID(),REMINDER_START.plusSeconds(60),foreign.lesson);
            assertEquals(0,source.run());
            assertEquals(0,source.count()); assertEquals(0,foreign.count());
        }
    }

    @Test void deadlineReminderFailedCandidateRollsBackSuccessfulPartialWriteThenContinuesAndRetries() {
        try(var fixture=new ReminderFixture()) {
            fixture.learner("completed");
            UUID failed=fixture.assignment(REMINDER_START.plusSeconds(60));
            fixture.assignment(REMINDER_START.plusSeconds(120));
            var partial=new java.util.concurrent.atomic.AtomicInteger();
            var injected=new com.codemastery.modules.interaction.application.service.NotificationService(reminderRepository) {
                @Override public int create(java.util.Collection<NewNotification> requests) {
                    if(requests.stream().anyMatch(row -> row.message().contains(failed.toString()))) {
                        var first=requests.iterator().next();
                        assertEquals(1,reminderNotifications.create(List.of(first)));
                        assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM notifications WHERE id=?",Integer.class,first.id()));
                        partial.incrementAndGet(); // the successful write exists inside the real candidate transaction
                        assertEquals(0,fixture.count(),"an independent committed reader cannot see the partial write");
                        throw new IllegalStateException("IN08 deterministic failure after a successful partial write");
                    }
                    return reminderNotifications.create(requests);
                }
            };
            assertEquals(2,reminderScheduler(java.time.Clock.fixed(REMINDER_NOW,java.time.ZoneOffset.UTC),injected).runPass());
            assertEquals(1,partial.get()); assertEquals(2,fixture.count());
            assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM notifications WHERE message LIKE ?",Integer.class,"%Lab "+failed+"%"));
            assertEquals(2,fixture.run(),"next pass retries the failed Assignment"); assertEquals(4,fixture.count());
        }
    }

    @Test void deadlineReminderConcurrentRunsCommitOneRowPerDerivedId() throws Exception {
        try(var fixture=new ReminderFixture()) {
            fixture.assignment(REMINDER_START.plusSeconds(60)); fixture.learner("completed");
            var ready=new java.util.concurrent.CountDownLatch(2); var start=new java.util.concurrent.CountDownLatch(1);
            var bothAdmitted=new java.util.concurrent.CountDownLatch(2);
            var clock=new java.time.Clock() {
                public java.time.ZoneId getZone(){return java.time.ZoneOffset.UTC;}
                public java.time.Clock withZone(java.time.ZoneId zone){return this;}
                public java.time.Instant instant(){
                    if(!org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive()) {ready.countDown();reminderAwait(start);}
                    else {bothAdmitted.countDown();reminderAwait(bothAdmitted);} // both hold the real shared admission lock
                    return REMINDER_NOW;
                }
            };
            try(var workers=boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2))) {
                var first=workers.submit(()->reminderScheduler(clock,reminderNotifications).runPass());
                var second=workers.submit(()->reminderScheduler(clock,reminderNotifications).runPass());
                try {
                    reminderAwait(ready); start.countDown();
                    assertEquals(2,first.get(10,java.util.concurrent.TimeUnit.SECONDS)+second.get(10,java.util.concurrent.TimeUnit.SECONDS));
                    assertEquals(2,fixture.count());
                } finally {start.countDown();}
            }
        }
    }

    private static void reminderAwait(java.util.concurrent.CountDownLatch barrier) {
        try {assertTrue(barrier.await(8,java.util.concurrent.TimeUnit.SECONDS),"IN08 barrier");}
        catch(InterruptedException failure){Thread.currentThread().interrupt();throw new IllegalStateException(failure);}
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"course-hide","lesson-hide","leave"})
    void deadlineReminderRetainsUnlockedPublicationAndMembershipSnapshotSemantics(String mutation) throws Exception {
        try(var fixture=new ReminderFixture()) {
            fixture.assignment(REMINDER_START.plusSeconds(60));
            var snapshotsRead=new java.util.concurrent.CountDownLatch(1);var release=new java.util.concurrent.CountDownLatch(1);
            var paused=new com.codemastery.modules.interaction.application.service.NotificationService(reminderRepository) {
                @Override public int create(java.util.Collection<NewNotification> requests) {
                    snapshotsRead.countDown();reminderAwait(release);
                    return reminderNotifications.create(requests);
                }
            };
            try(var workers=boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2))) {
                var run=workers.submit(()->reminderScheduler(java.time.Clock.fixed(REMINDER_NOW,java.time.ZoneOffset.UTC),paused).runPass());
                try {
                    reminderAwait(snapshotsRead);
                    var edit=workers.submit(()->writable().execute(status->{
                        jdbc.execute("SET LOCAL statement_timeout='5s'");
                        return switch(mutation) {
                            case "course-hide" -> jdbc.update("UPDATE courses SET publication_status='hidden' WHERE id=?",fixture.course);
                            case "lesson-hide" -> jdbc.update("UPDATE lessons SET publication_status='hidden' WHERE id=?",fixture.lesson);
                            case "leave" -> jdbc.update("UPDATE enrollments SET status='left' WHERE course_id=? AND user_id=?",fixture.course,fixtureTarget);
                            default -> throw new AssertionError(mutation);
                        };
                    }));
                    assertEquals(1,edit.get(5,java.util.concurrent.TimeUnit.SECONDS),"Course/Lesson/membership must not wait on a reminder lock");
                    assertEquals(0,fixture.count());release.countDown();
                    assertEquals(1,run.get(10,java.util.concurrent.TimeUnit.SECONDS));assertEquals(1,fixture.count());
                } finally {release.countDown();}
            }
        }
    }

    @Test void deadlineReminderOwnsReadCommittedUnitsAndSuspendsItsCallingTransaction() {
        try(var fixture=new ReminderFixture()) {
            fixture.assignment(REMINDER_START.plusSeconds(60));fixture.assignment(REMINDER_START.plusSeconds(120));
            var txids=new java.util.HashSet<Long>();
            var observed=new com.codemastery.modules.interaction.application.service.NotificationService(reminderRepository) {
                @Override public int create(java.util.Collection<NewNotification> requests) {
                    assertEquals("read committed",jdbc.queryForObject("SHOW transaction_isolation",String.class));
                    assertEquals("off",jdbc.queryForObject("SHOW transaction_read_only",String.class));
                    txids.add(jdbc.queryForObject("SELECT txid_current()",Long.class));
                    return reminderNotifications.create(requests);
                }
            };
            var caller=writable();caller.setReadOnly(true);caller.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
            caller.executeWithoutResult(status->{
                Long parent=jdbc.queryForObject("SELECT txid_current()",Long.class);
                assertEquals(2,reminderScheduler(java.time.Clock.fixed(REMINDER_NOW,java.time.ZoneOffset.UTC),observed).runPass());
                assertFalse(txids.contains(parent)); assertEquals(2,txids.size());
                assertEquals(2,fixture.count()); // committed while the caller remains open
                status.setRollbackOnly();
            });
            assertEquals(2,fixture.count());
        }
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"hide","rename","rebind","deadline-out","deadline-in","submission","elapsed"})
    void deadlineReminderAdmissionHonorsCommittedEditsAndSubmissionsAfterDiscovery(String mutation) throws Exception {
        try(var fixture=new ReminderFixture()) {
            var deadline=REMINDER_START.plusSeconds(60);
            UUID assignment=fixture.assignment(UUID.randomUUID(),deadline,null);
            jdbc.update("UPDATE lessons SET publication_status='hidden' WHERE id=?",fixture.lesson);
            var currentTime=new java.util.concurrent.atomic.AtomicReference<>(REMINDER_NOW);
            var clock=reminderClock(currentTime,()->{});
            try(var holder=dataSource.getConnection();var workers=boundedWorkers(java.util.concurrent.Executors.newSingleThreadExecutor())) {
                holder.setAutoCommit(false);
                var writer=new JdbcTemplate(new org.springframework.jdbc.datasource.SingleConnectionDataSource(holder,true));
                int holderPid=writer.queryForObject("SELECT pg_backend_pid()",Integer.class);
                writer.queryForObject("SELECT id FROM assignments WHERE id=? FOR UPDATE",UUID.class,assignment);
                var run=workers.submit(()->reminderScheduler(clock,reminderNotifications).runPass());
                try {
                    int waiter=reminderBlockedBy(holderPid,run);
                    assertTrue(jdbc.queryForObject("SELECT query FROM pg_stat_activity WHERE pid=?",String.class,waiter).contains("FOR SHARE"));
                    switch(mutation) {
                        case "hide" -> writer.update("UPDATE assignments SET publication_status='hidden' WHERE id=?",assignment);
                        case "rename" -> writer.update("UPDATE assignments SET title='Locked current title' WHERE id=?",assignment);
                        case "rebind" -> writer.update("UPDATE assignments SET lesson_id=? WHERE id=?",fixture.lesson,assignment);
                        case "deadline-out" -> writer.update("UPDATE assignments SET deadline_at=? WHERE id=?",java.sql.Timestamp.from(REMINDER_END.plusNanos(1000)),assignment);
                        case "deadline-in" -> writer.update("UPDATE assignments SET deadline_at=? WHERE id=?",java.sql.Timestamp.from(deadline.plusSeconds(30)),assignment);
                        case "submission" -> writer.update("INSERT INTO submissions(id,assignment_id,user_id,object_key,original_filename,submitted_at) VALUES (?,?,?,'fixture/key','work.pdf',?)",UUID.randomUUID(),assignment,fixtureTarget,java.sql.Timestamp.from(REMINDER_START));
                        case "elapsed" -> currentTime.set(deadline);
                        default -> throw new AssertionError(mutation);
                    }
                    holder.commit();
                    boolean eligible=mutation.equals("rename")||mutation.equals("deadline-in");
                    assertEquals(eligible?1:0,run.get(10,java.util.concurrent.TimeUnit.SECONDS));
                    assertEquals(eligible?1:0,fixture.count());
                    if(mutation.equals("rename")) assertTrue(jdbc.queryForObject("SELECT message FROM notifications WHERE id=?",String.class,fixture.id(assignment,fixtureTarget,deadline)).contains("\"Locked current title\""));
                    if(mutation.equals("deadline-in")) assertEquals(1,jdbc.queryForObject("SELECT count(*) FROM notifications WHERE id=?",Integer.class,fixture.id(assignment,fixtureTarget,deadline.plusSeconds(30))));
                } finally {holder.rollback();}
            }
        }
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"hide","deadline","rebind","submission"})
    void deadlineReminderShareLockSurvivesUntilCommitAndSerializesAssignmentWriters(String mutation) throws Exception {
        try(var fixture=new ReminderFixture()) {
            var deadline=REMINDER_START.plusSeconds(60); UUID assignment=fixture.assignment(deadline);
            var admitted=new java.util.concurrent.CountDownLatch(1);var release=new java.util.concurrent.CountDownLatch(1);
            var inserted = new java.util.concurrent.CountDownLatch(1);
            var allowCommit = new java.util.concurrent.CountDownLatch(1);
            var insertPid = new java.util.concurrent.atomic.AtomicInteger();
            var actualInsert = new com.codemastery.modules.interaction.application.service.NotificationService(reminderRepository) {
                @Override public int create(java.util.Collection<NewNotification> requests) {
                    int count = reminderNotifications.create(requests);
                    assertEquals(1, count);
                    insertPid.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                    assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM notifications WHERE id=?", Integer.class,
                            requests.iterator().next().id()));
                    inserted.countDown(); reminderAwait(allowCommit);
                    return count;
                }
            };
            var holderPid=new java.util.concurrent.atomic.AtomicInteger();
            var clock=reminderClock(new java.util.concurrent.atomic.AtomicReference<>(REMINDER_NOW),()->{
                assertEquals("read committed",jdbc.queryForObject("SHOW transaction_isolation",String.class));
                holderPid.set(jdbc.queryForObject("SELECT pg_backend_pid()",Integer.class));
                admitted.countDown();reminderAwait(release);
            });
            try(var workers=boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2))) {
                var run=workers.submit(()->reminderScheduler(clock,actualInsert).runPass());
                try {
                    reminderAwait(admitted);
                    var edit=workers.submit(()->writable().execute(status->{
                        jdbc.execute("SET LOCAL statement_timeout='8s'");
                        signIn(fixture.instructor,Role.INSTRUCTOR);
                        try {
                            switch(mutation) {
                                case "hide" -> reminderAssignments.setPublication(fixture.course,assignment,"hidden");
                                case "deadline" -> reminderAssignments.replace(fixture.course,assignment,
                                        new com.codemastery.modules.assessment.application.service.AssignmentService.AssignmentInput(
                                                "Lab "+assignment,"Do it",deadline.plusSeconds(60),fixture.lesson));
                                case "rebind" -> reminderAssignments.replace(fixture.course,assignment,
                                        new com.codemastery.modules.assessment.application.service.AssignmentService.AssignmentInput(
                                                "Lab "+assignment,"Do it",deadline,null));
                                case "submission" -> {
                                    jdbc.queryForObject("SELECT id FROM assignments WHERE id=? FOR UPDATE",UUID.class,assignment);
                                    fixture.submit(assignment,fixtureTarget);
                                }
                                default -> throw new AssertionError(mutation);
                            }
                            return 1;
                        } finally {SecurityContextHolder.clearContext();}
                    }));
                    reminderBlockedBy(holderPid.get(),edit);
                    assertEquals(0,fixture.count());
                    release.countDown(); reminderAwait(inserted);
                    assertEquals(holderPid.get(), insertPid.get(), "admission and INSERT use the same physical connection");
                    reminderBlockedBy(insertPid.get(), edit);
                    assertFalse(edit.isDone(), "Assignment writer must remain blocked after INSERT until reminder commit");
                    assertEquals(0, fixture.count(), "insert remains uncommitted at the post-insert barrier");
                    allowCommit.countDown(); assertEquals(1,run.get(10,java.util.concurrent.TimeUnit.SECONDS));
                    assertEquals(1,edit.get(10,java.util.concurrent.TimeUnit.SECONDS));
                    assertEquals(1,fixture.count()); // reminder uses the pre-change locked snapshot
                } finally {release.countDown();allowCommit.countDown();}
            }
        }
    }

    private java.time.Clock reminderClock(java.util.concurrent.atomic.AtomicReference<java.time.Instant> now,Runnable afterAdmission) {
        return new java.time.Clock() {
            public java.time.ZoneId getZone(){return java.time.ZoneOffset.UTC;}
            public java.time.Clock withZone(java.time.ZoneId zone){return this;}
            public java.time.Instant instant(){
                if(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive()) afterAdmission.run();
                return now.get();
            }
        };
    }
    private int reminderBlockedBy(int holderPid,java.util.concurrent.Future<?> worker) throws Exception {
        long end=System.nanoTime()+java.util.concurrent.TimeUnit.SECONDS.toNanos(5);
        while(System.nanoTime()<end&&!worker.isDone()) {
            var waiting=jdbc.queryForList("SELECT pid FROM pg_stat_activity WHERE ?=ANY(pg_blocking_pids(pid))",Integer.class,holderPid);
            if(!waiting.isEmpty())return waiting.getFirst();
            Thread.onSpinWait();
        }
        if(worker.isDone()) worker.get(1,java.util.concurrent.TimeUnit.SECONDS);
        throw new AssertionError("IN08 worker did not wait on the actual Assignment lock");
    }



    static class UnexpectedNotificationSubscriber {
        public void consume(Object payload) { }
    }

    @org.springframework.boot.test.context.TestConfiguration(proxyBeanMethods=false)
    static class NotificationDispatchConfiguration {
        @org.springframework.context.annotation.Bean(name=org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME)
        org.springframework.context.event.SimpleApplicationEventMulticaster notificationMulticaster(
                org.springframework.beans.factory.BeanFactory factory) {
            // Same concrete class/constructor as AbstractApplicationContext's default multicaster.
            return new org.springframework.context.event.SimpleApplicationEventMulticaster(factory);
        }
    }

    /** IN15: real producers, real production subscriptions and independent committed PostgreSQL reads. */
    @Nested
    @org.springframework.context.annotation.Import(NotificationDispatchConfiguration.class)
    class NotificationSubscriptions {
        @DynamicPropertySource static void boundedAcquisition(DynamicPropertyRegistry registry) {
            registry.add("spring.datasource.hikari.connection-timeout", () -> "300");
        }
        @MockitoSpyBean(name=org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME)
        org.springframework.context.event.SimpleApplicationEventMulticaster publicationMulticaster;
        @MockitoSpyBean NotificationEventListener listener;
        @MockitoSpyBean com.codemastery.modules.adaptive.application.listener.QuizSubmittedEventListener adaptiveListener;
        @MockitoSpyBean NotificationRepository notificationRows;
        @MockitoSpyBean AssignmentService assignments;
        @MockitoSpyBean com.codemastery.modules.adaptive.application.recommendation.RecommendationService history;
        @Autowired SubmissionService submissions;
        @Autowired AttemptService attempts;
        @Autowired org.springframework.context.ApplicationContext application;
        @Autowired org.springframework.web.context.WebApplicationContext web;
        @Autowired com.codemastery.modules.auth.infrastructure.security.JwtTokenProvider tokens;
        @Autowired com.codemastery.modules.assessment.domain.repository.AttemptRepository attemptRows;
        @Autowired com.codemastery.modules.assessment.domain.repository.QuizRepository quizRows;
        @Autowired com.codemastery.modules.assessment.application.service.QuizGradingService grading;
        @Autowired com.codemastery.modules.course.application.service.CourseAccessService access;
        @Autowired com.codemastery.modules.auth.application.service.UserAccountService identities;
        @Autowired com.codemastery.modules.course.application.service.CourseManagementService guard;
        @Autowired com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService graph;

        UUID owner, learner, course, chapter, lesson, secondLesson, hiddenLesson, enrollment;
        UUID assignment, submission, skill, secondSkill, q1, q2, q3, q4;
        final Instant submittedAt = Instant.now().minusSeconds(60).truncatedTo(ChronoUnit.MICROS);
        final List<Object> delivered = new ArrayList<>();
        final List<Throwable> callbackFailures = new java.util.concurrent.CopyOnWriteArrayList<>();
        // Identity keys distinguish separate publications even when record values compare equal.
        final java.util.Map<Object, List<Throwable>> publicationOutcomes = java.util.Collections.synchronizedMap(new java.util.IdentityHashMap<>());
        final List<Long> consumerTransactions = new ArrayList<>();
        final List<Long> adaptiveTransactions = new ArrayList<>();
        Long producerTransaction;
        TransactionTemplate originalDelivery;
        String consumerRole;
        org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter importedContentProbeAdapter;
        boolean failAfterInsert;
        final java.util.concurrent.atomic.AtomicInteger insertFaults = new java.util.concurrent.atomic.AtomicInteger();
        Runnable beforeWitness = () -> { };
        Runnable beforeContent = () -> { };
        Runnable beforeGrade = () -> { };
        Runnable beforeRecommendation = () -> { };
        org.springframework.test.web.servlet.MockMvc http;
        String bearer;

        private <T> T target(T bean) { return AopTestUtils.getUltimateTargetObject(bean); }
        private long txid() { return jdbc.queryForObject("SELECT txid_current()", Long.class); }
        private int count(String sql, UUID id) { return Integer.parseInt(independentRead(sql, id).getFirst()); }
        private List<String> messages() {
            return independentRead("SELECT message FROM notifications WHERE user_id=? ORDER BY message", learner);
        }
        private int notificationCount() { return count("SELECT count(*) FROM notifications WHERE user_id=?", learner); }
        private void witness(Object event) {
            beforeWitness.run();
            assertTrue(TransactionSynchronizationManager.isActualTransactionActive());
            assertFalse(TransactionSynchronizationManager.isCurrentTransactionReadOnly());
            if (consumerRole != null) jdbc.execute("SET LOCAL ROLE " + consumerRole);
            long consumer = txid(); consumerTransactions.add(consumer);
            if (producerTransaction != null) assertNotEquals(producerTransaction, consumer);
            delivered.add(event);
            assertTrue(publicationOutcomes.containsKey(event), "the oracle must observe the actual multicast dispatch");
            var outcomes = publicationOutcomes.get(event);
            if (!outcomes.isEmpty()) {
                Throwable publicationFailure = outcomes.getFirst();
                if (publicationFailure instanceof Error error) throw error;
                throw (RuntimeException) publicationFailure;
            }
            runtimeSubscription(event);
        }

        private void assertCallbackWitnesses() {
            var failures = new ArrayList<>(callbackFailures);
            synchronized (publicationOutcomes) {
                // A rollback can prevent every after-commit callback; its dispatch failure still matters.
                for (var outcomes : publicationOutcomes.values()) for (Throwable failure : outcomes)
                    if (failures.stream().noneMatch(existing -> existing == failure)) failures.add(failure);
            }
            org.junit.jupiter.api.Assertions.assertAll("After-commit witnesses", failures.stream()
                    .map(failure -> (org.junit.jupiter.api.function.Executable) () -> { throw failure; }));
        }

        private void verifyCleanupAndWitnesses(Runnable cleanup) {
            org.junit.jupiter.api.Assertions.assertAll("Notification cleanup and witnesses",
                    cleanup::run, this::assertCallbackWitnesses);
        }

        private java.lang.reflect.Method subscriberMethod(Class<?> type, String name, Class<?> event) {
            try { return type.getMethod(name, event); }
            catch (NoSuchMethodException failure) { throw new AssertionError(failure); }
        }

        private org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter importedContentProbeRegistration() {
            var event = new org.springframework.context.PayloadApplicationEvent<>(application,
                    new ContentPublishedEvent(course, hiddenLesson, submittedAt, List.of(learner)));
            Object bus = application.getBean(org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME);
            java.util.Collection<?> matching = org.springframework.test.util.ReflectionTestUtils.invokeMethod(bus,
                    "getApplicationListeners", event, event.getResolvableType());
            assertNotNull(matching);
            var probes = matching.stream().filter(member -> member instanceof org.springframework.context.event.ApplicationListenerMethodAdapter
                    && ContentProbe.class.getName().equals(org.springframework.test.util.ReflectionTestUtils.getField(member, "beanName"))).toList();
            assertEquals(1, probes.size(), "one imported ContentProbe registration before test mutations");
            Object member = probes.getFirst();
            assertEquals(org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter.class, member.getClass());
            assertEquals(subscriberMethod(ContentProbe.class, "delivered", ContentPublishedEvent.class),
                    org.springframework.test.util.ReflectionTestUtils.getField(member, "targetMethod"));
            assertEquals(ContentProbe.class, org.springframework.aop.support.AopUtils.getTargetClass(contentProbe));
            assertSame(contentProbe, application.getBean(ContentProbe.class.getName()));
            return (org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter) member;
        }

        private org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter runtimeSubscription(Object payload) {
            var event = new org.springframework.context.PayloadApplicationEvent<>(application, payload);
            Object bus = application.getBean(org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME);
            java.util.Collection<?> matching = org.springframework.test.util.ReflectionTestUtils.invokeMethod(bus,
                    "getApplicationListeners", event, event.getResolvableType());
            assertNotNull(matching);
            assertEquals(org.springframework.context.event.SimpleApplicationEventMulticaster.class, bus.getClass());
            assertEquals(null, org.springframework.test.util.ReflectionTestUtils.getField(bus, "taskExecutor"));
            assertEquals(null, org.springframework.test.util.ReflectionTestUtils.getField(bus, "errorHandler"));
            var production = new ArrayList<Object>();
            int importedProbeMatches = 0;
            for (Object member : matching) {
                if (member.getClass() == org.springframework.security.context.DelegatingApplicationListener.class
                        && application.getBeansOfType(org.springframework.security.context.DelegatingApplicationListener.class)
                                .containsValue(member)) {
                    var delegates = (java.util.Collection<?>) org.springframework.test.util.ReflectionTestUtils.getField(member, "listeners");
                    assertNotNull(delegates);
                    for (Object delegate : delegates) {
                        var smart = (org.springframework.context.event.SmartApplicationListener) delegate;
                        assertFalse(smart.supportsEventType(event.getClass()) && smart.supportsSourceType(event.getSource().getClass()),
                                "Security delegate must not consume the notification event");
                    }
                } else if (member == importedContentProbeAdapter) {
                    // Exempt only the captured framework registration; duplicates and replacements count.
                    importedProbeMatches++;
                    assertEquals(org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter.class, member.getClass());
                    assertEquals(subscriberMethod(ContentProbe.class, "delivered", ContentPublishedEvent.class),
                            org.springframework.test.util.ReflectionTestUtils.getField(member, "targetMethod"));
                    assertEquals(ContentProbe.class, org.springframework.aop.support.AopUtils.getTargetClass(
                            application.getBean(ContentProbe.class.getName())));
                    assertSame(contentProbe, application.getBean(ContentProbe.class.getName()));
                } else production.add(member);
            }
            assertEquals(payload instanceof ContentPublishedEvent ? 1 : 0, importedProbeMatches,
                    "exact imported ContentProbe registration must remain present only for content");
            assertEquals(payload instanceof QuizSubmittedEvent ? 2 : 1, production.size(),
                    "complete production subscriber set for " + payload.getClass().getSimpleName());
            if (payload instanceof QuizSubmittedEvent) {
                var adaptive = production.stream().filter(member -> member instanceof org.springframework.context.event.ApplicationListenerMethodAdapter
                        && "quizSubmittedEventListener".equals(org.springframework.test.util.ReflectionTestUtils.getField(member, "beanName"))).toList();
                assertEquals(1, adaptive.size());
                Object member = adaptive.getFirst();
                assertEquals(org.springframework.context.event.ApplicationListenerMethodAdapter.class, member.getClass());
                var type = com.codemastery.modules.adaptive.application.listener.QuizSubmittedEventListener.class;
                var method = subscriberMethod(type, "onQuizSubmitted", QuizSubmittedEvent.class);
                assertEquals(method, org.springframework.test.util.ReflectionTestUtils.getField(member, "targetMethod"));
                assertEquals(type, org.springframework.aop.support.AopUtils.getTargetClass(adaptiveListener));
                assertEquals(null, new org.springframework.transaction.annotation.AnnotationTransactionAttributeSource()
                        .getTransactionAttribute(method, type), "Adaptive stays in the producer transaction");
            }
            var selected = production.stream().filter(member -> member instanceof org.springframework.context.event.ApplicationListenerMethodAdapter
                    && "notificationEventListener".equals(org.springframework.test.util.ReflectionTestUtils.getField(member, "beanName"))).toList();
            assertEquals(1, selected.size(), "one exact Interaction registration for " + payload.getClass().getSimpleName());
            Object member = selected.getFirst();
            assertEquals(org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter.class, member.getClass());
            var adapter = (org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter) member;
            assertEquals(org.springframework.transaction.event.TransactionPhase.AFTER_COMMIT, adapter.getTransactionPhase());
            var method = (java.lang.reflect.Method) org.springframework.test.util.ReflectionTestUtils.getField(member, "targetMethod");
            assertNotNull(method); assertEquals(NotificationEventListener.class, method.getDeclaringClass());
            assertEquals(List.of(payload.getClass()), List.of(method.getParameterTypes()));
            var annotation = org.springframework.core.annotation.AnnotatedElementUtils.findMergedAnnotation(method,
                    org.springframework.transaction.event.TransactionalEventListener.class);
            assertNotNull(annotation); assertFalse(annotation.fallbackExecution());
            var attribute = new org.springframework.transaction.annotation.AnnotationTransactionAttributeSource()
                    .getTransactionAttribute(method, NotificationEventListener.class);
            assertEquals(null, attribute, "admission must precede transaction acquisition");
            var delivery = (TransactionTemplate) org.springframework.test.util.ReflectionTestUtils.getField(target(listener), "deliveryTx");
            assertNotNull(delivery);
            assertEquals(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW, delivery.getPropagationBehavior());
            assertFalse(delivery.isReadOnly());
            return adapter;
        }

        @BeforeEach void notificationFixtures() throws Exception {
            owner = user("instructor", "IN15 owner"); learner = user("learner", "IN15 learner");
            course = UUID.randomUUID(); chapter = UUID.randomUUID(); enrollment = UUID.randomUUID();
            jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled,adaptive_settings) "
                    + "VALUES(?,?,'IN15 Course','Notification fixture','published',true,?::jsonb)", course, owner,
                    "{\"weak\":{\"numerator\":1,\"denominator\":2},\"mastered\":{\"numerator\":4,\"denominator\":5},\"minimumQuestionsPerSkill\":2}");
            jdbc.update("INSERT INTO chapters(id,course_id,title,position)VALUES(?,?,'Chapter',1)", chapter, course);
            lesson = lesson(1, "First", "published"); secondLesson = lesson(2, "Second", "published");
            hiddenLesson = lesson(3, "Hidden", "hidden");
            skill = skill("Variables"); secondSkill = skill("Loops");
            jdbc.update("INSERT INTO skill_prerequisites(id,course_id,skill_id,prerequisite_skill_id)VALUES(?,?,?,?)",
                    UUID.randomUUID(), course, secondSkill, skill);
            for (UUID[] pair : List.of(new UUID[]{lesson, skill}, new UUID[]{secondLesson, secondSkill}))
                jdbc.update("INSERT INTO lesson_skills(id,lesson_id,skill_id)VALUES(?,?,?)", UUID.randomUUID(), pair[0], pair[1]);
            q1 = question(skill); q2 = question(skill); q3 = question(secondSkill); q4 = question(secondSkill);
            jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status)VALUES(?,?,?,'active')", enrollment, learner, course);
            assignment = UUID.randomUUID(); submission = UUID.randomUUID();
            jdbc.update("INSERT INTO assignments(id,course_id,lesson_id,title,instructions,deadline_at,publication_status) "
                    + "VALUES(?,?,?,'Original lab','Work',now()+interval '1 day','published')", assignment, course, lesson);
            jdbc.update("INSERT INTO submissions(id,assignment_id,user_id,object_key,original_filename,submitted_at) "
                    + "VALUES(?,?,?,?,'work.txt',?)", submission, assignment, learner,
                    "assignments/" + assignment + "/" + learner + "/" + UUID.randomUUID(), java.time.OffsetDateTime.ofInstant(submittedAt, java.time.ZoneOffset.UTC));
            signIn(owner, Role.INSTRUCTOR);
            http = org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup(web)
                    .addFilters(new org.springframework.web.filter.DelegatingFilterProxy("springSecurityFilterChain", web)).build();
            UUID session = UUID.randomUUID();
            jdbc.update("INSERT INTO refresh_sessions(id,user_id,created_at,expires_at)VALUES(?,?,now(),now()+interval '1 hour')", session, learner);
            bearer = "Bearer " + tokens.createToken(learner, session);
            doAnswer(call -> { adaptiveTransactions.add(txid()); return call.callRealMethod(); })
                    .when(target(adaptiveListener)).onQuizSubmitted(any());
            // Observe the real programmatic transaction, after non-waiting pool admission.
            var deliveryEvent = new ThreadLocal<Object>();
            var delivery = (TransactionTemplate) org.springframework.test.util.ReflectionTestUtils.getField(target(listener), "deliveryTx");
            originalDelivery = delivery;
            var observedDelivery = org.mockito.Mockito.spy(delivery);
            org.springframework.test.util.ReflectionTestUtils.setField(target(listener), "deliveryTx", observedDelivery);
            doAnswer(call -> delivery.execute(status -> {
                try {
                    Object event = deliveryEvent.get(); witness(event);
                    if (event instanceof ContentPublishedEvent) {
                        beforeContent.run();
                    } else if (event instanceof AssignmentGradedEvent) {
                        assertEquals(1, count("SELECT count(*) FROM submissions WHERE id=? AND graded_at IS NOT NULL", submission));
                        beforeGrade.run();
                    } else if (event instanceof QuizSubmittedEvent quizEvent) {
                        assertEquals(1, count("SELECT count(*) FROM attempts WHERE id=? AND submitted_at IS NOT NULL", quizEvent.attemptId()));
                        assertTrue(count("SELECT count(*) FROM learner_skill_masteries WHERE user_id=?", learner) > 0);
                    } else if (event instanceof RecommendationCreatedEvent) beforeRecommendation.run();
                } catch (RuntimeException | Error failure) { callbackFailures.add(failure); throw failure; }
                org.springframework.transaction.support.TransactionCallback<?> work = call.getArgument(0);
                return work.doInTransaction(status);
            })).when(observedDelivery).execute(any());
            org.mockito.stubbing.Answer<Object> rememberPayload = call -> {
                deliveryEvent.set(call.getArgument(0));
                try { return call.callRealMethod(); } finally { deliveryEvent.remove(); }
            };
            doAnswer(rememberPayload).when(target(listener)).onContentPublished(any());
            doAnswer(rememberPayload).when(target(listener)).onAssignmentGraded(any());
            doAnswer(rememberPayload).when(target(listener)).onQuizSubmitted(any());
            doAnswer(rememberPayload).when(target(listener)).onRecommendationCreated(any());
            doAnswer(call -> {
                if (failAfterInsert) {
                    List<com.codemastery.modules.interaction.domain.model.Notification> rows = call.getArgument(0);
                    // One real SQL insert succeeds before the synthetic failure, proving transaction rollback.
                    jdbc.update("INSERT INTO notifications(id,user_id,message,is_read,created_at)VALUES(?,?,?,false,?)",
                            rows.getFirst().getId(), rows.getFirst().getUserId(), rows.getFirst().getMessage(),
                            java.time.OffsetDateTime.ofInstant(rows.getFirst().getCreatedAt(), java.time.ZoneOffset.UTC));
                    insertFaults.incrementAndGet();
                    throw new IllegalStateException("Synthetic sensitive feedback must never be logged");
                }
                return call.callRealMethod();
            }).when(target(notificationRows)).insertNew(any());
            importedContentProbeAdapter = importedContentProbeRegistration();
            doAnswer(call -> {
                org.springframework.context.ApplicationEvent envelope = call.getArgument(0);
                if (envelope instanceof org.springframework.context.PayloadApplicationEvent<?> wrapped) {
                    Object payload = wrapped.getPayload();
                    if (payload instanceof ContentPublishedEvent || payload instanceof AssignmentGradedEvent
                            || payload instanceof QuizSubmittedEvent || payload instanceof RecommendationCreatedEvent) {
                        assertSame(application, envelope.getSource());
                        assertEquals(wrapped.getResolvableType(), call.getArgument(1));
                        var outcomes = publicationOutcomes.computeIfAbsent(payload,
                                ignored -> new java.util.concurrent.CopyOnWriteArrayList<>());
                        try { runtimeSubscription(payload); }
                        catch (RuntimeException | Error failure) { outcomes.add(failure); }
                    }
                }
                // Do not abort delivery: controls must prove that the unapproved consumer really runs.
                return call.callRealMethod();
            }).when(publicationMulticaster).multicastEvent(any(org.springframework.context.ApplicationEvent.class),
                    any(org.springframework.core.ResolvableType.class));
        }

        @AfterEach void notificationCleanup() {
            if (originalDelivery != null) org.springframework.test.util.ReflectionTestUtils.setField(target(listener), "deliveryTx", originalDelivery);
            SecurityContextHolder.clearContext();
            verifyCleanupAndWitnesses(() -> cleanupSharedPostgresql(() -> {
                jdbc.update("DELETE FROM attempt_answers WHERE attempt_id IN (SELECT a.id FROM attempts a JOIN quizzes q ON q.id=a.quiz_id WHERE q.course_id=?)", course);
                jdbc.update("DELETE FROM attempts WHERE quiz_id IN (SELECT id FROM quizzes WHERE course_id=?)", course);
                jdbc.update("DELETE FROM quiz_questions WHERE quiz_id IN (SELECT id FROM quizzes WHERE course_id=?)", course);
                jdbc.update("DELETE FROM quizzes WHERE course_id=?", course);
                jdbc.update("DELETE FROM submissions WHERE assignment_id IN (SELECT id FROM assignments WHERE course_id=?)", course);
                jdbc.update("DELETE FROM assignments WHERE course_id=?", course);
                jdbc.update("DELETE FROM path_recommendations WHERE enrollment_id IN (SELECT id FROM enrollments WHERE course_id=?)", course);
                jdbc.update("DELETE FROM lesson_progress WHERE enrollment_id IN (SELECT id FROM enrollments WHERE course_id=?)", course);
                jdbc.update("DELETE FROM enrollments WHERE course_id=?", course);
                jdbc.update("DELETE FROM learner_skill_masteries WHERE skill_id IN (SELECT id FROM skills WHERE course_id=?)", course);
                jdbc.update("DELETE FROM questions WHERE skill_id IN (SELECT id FROM skills WHERE course_id=?)", course);
                jdbc.update("DELETE FROM lesson_skills WHERE skill_id IN (SELECT id FROM skills WHERE course_id=?)", course);
                jdbc.update("DELETE FROM skill_prerequisites WHERE course_id=?", course);
                jdbc.update("DELETE FROM skills WHERE course_id=?", course);
                jdbc.update("DELETE FROM lessons WHERE chapter_id=?", chapter);
                jdbc.update("DELETE FROM chapters WHERE id=?", chapter);
                jdbc.update("DELETE FROM courses WHERE id=?", course);
            }));
        }

        private UUID lesson(int position, String title, String status) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO lessons(id,chapter_id,title,position,publication_status)VALUES(?,?,?,?,?)", id, chapter, title, position, status);
            return id;
        }
        private UUID skill(String name) {
            UUID id = UUID.randomUUID(); jdbc.update("INSERT INTO skills(id,course_id,name)VALUES(?,?,?)", id, course, name); return id;
        }
        private UUID question(UUID skillId) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO questions(id,skill_id,prompt,kind,difficulty,options,correct_options) "
                    + "VALUES(?,?,'Choose','true_false','easy',ARRAY['True','False'],ARRAY[true,false])", id, skillId); return id;
        }
        private UUID quiz(String kind, UUID... questions) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO quizzes(id,course_id,title,kind,time_limit_seconds,publication_status)VALUES(?,?,'Quiz',?,60,'published')", id, course, kind);
            for (int i=0; i<questions.length; i++) jdbc.update("INSERT INTO quiz_questions(id,quiz_id,question_id,position)VALUES(?,?,?,?)", UUID.randomUUID(), id, questions[i], i+1);
            return id;
        }
        private AttemptService.AnswersInput answers(boolean correct, UUID... questions) {
            return new AttemptService.AnswersInput(java.util.Arrays.stream(questions)
                    .map(id -> new AttemptService.AnswerInput(id, correct ? List.of(true,false) : List.of(false,true))).toList());
        }
        private UUID start(UUID quiz) {
            signIn(learner, Role.LEARNER); return attempts.start(course, quiz).attempt().attemptId();
        }
        private void publish() {
            signIn(owner, Role.INSTRUCTOR);
            writable().executeWithoutResult(tx -> {
                contentStructure.setCourseLessonPublication(course, hiddenLesson,
                        com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
                producerTransaction = txid();
                assertTrue(delivered.isEmpty()); assertEquals(0, notificationCount());
            });
        }
        private SubmissionService.SubmissionSummaryView grade() {
            signIn(owner, Role.INSTRUCTOR);
            return submissions.gradeSubmission(course, assignment, submission,
                    new SubmissionService.GradeInput(new java.math.BigDecimal("80"), "Private feedback", submittedAt));
        }
        private void replay(Object event) {
            writable().executeWithoutResult(tx -> application.publishEvent(event));
        }
        private void changeIndependently(String sql) {
            try (var connection = dataSource.getConnection(); var statement = connection.prepareStatement(sql)) {
                statement.setObject(1, assignment); assertEquals(1, statement.executeUpdate());
            } catch (SQLException error) { throw new IllegalStateException(error); }
        }

        @Test void ct11ActivityRuntimeRegistryHasExactlyOneAfterCommitSubscriber() {
            runtimeSubscription(com.codemastery.modules.assessment.application.event.AssessmentActivityEvent.of(
                    com.codemastery.modules.assessment.application.event.AssessmentActivityEvent.Kind.QUIZ_PUBLISHED,
                    course, UUID.randomUUID()));
        }

        @Test void ct26RealPublicationCapturesRecipientsAndDoesNotRecheckConsumerMembership() {
            beforeContent = () -> jdbc.update("UPDATE enrollments SET status='left' WHERE id=?", enrollment);
            publish();
            assertEquals(List.of("New lesson in \"IN15 Course\": \"Hidden\"."), messages());
            ContentPublishedEvent event = (ContentPublishedEvent) delivered.getFirst();
            assertEquals(List.of(learner), event.recipientLearnerIds());
            assertEquals(List.of(NotificationService.derivedId("content-published", hiddenLesson.toString(), event.publishedAt().toString(), learner.toString()).toString()),
                    independentRead("SELECT id::text FROM notifications WHERE user_id=?", learner));
            replay(event); assertEquals(1, notificationCount());
            assertTrue(consumerTransactions.stream().noneMatch(producerTransaction::equals));
        }

        @ParameterizedTest @ValueSource(strings={"course", "lesson"})
        void ct26CurrentConsumerVisibilityIsRequired(String hide) {
            beforeContent = () -> jdbc.update(hide.equals("course") ? "UPDATE courses SET publication_status='hidden' WHERE id=?"
                    : "UPDATE lessons SET publication_status='hidden' WHERE id=?", hide.equals("course") ? course : hiddenLesson);
            publish(); assertEquals(0, notificationCount());
        }

        @Test void ct26ActualProducerRollbackNeverCallsTheProductionListener() {
            var injected = new IllegalStateException("Synthetic producer rollback");
            assertSame(injected, assertThrows(IllegalStateException.class, () -> writable().executeWithoutResult(tx -> {
                contentStructure.setCourseLessonPublication(course, hiddenLesson, com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
                throw injected;
            })));
            assertTrue(delivered.isEmpty()); assertEquals(0, notificationCount());
            assertEquals(List.of("hidden"), independentRead("SELECT publication_status FROM lessons WHERE id=?", hiddenLesson));
        }

        @Test void ct26PartialMultiRecipientFailureRollsBackOnlyNotificationsAndLogsNoContent() {
            UUID other = user("learner", "Other recipient");
            jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status)VALUES(?,?,?,'active')", UUID.randomUUID(), other, course);
            var logger = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(NotificationEventListener.class);
            var logs = new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();
            logs.start(); logger.addAppender(logs);
            try {
                failAfterInsert = true; publish();
                assertEquals(1, insertFaults.get(), "the real partial insert must precede the fault");
                assertEquals(0, notificationCount());
                assertEquals(0, count("SELECT count(*) FROM notifications WHERE user_id=?", other));
                assertEquals(List.of("published"), independentRead("SELECT publication_status FROM lessons WHERE id=?", hiddenLesson));
                assertEquals(1, logs.list.size());
                assertTrue(logs.list.getFirst().getFormattedMessage().contains("ContentPublishedEvent"));
                assertFalse(logs.list.getFirst().getFormattedMessage().contains("sensitive"));
                assertEquals(null, logs.list.getFirst().getThrowableProxy());
            } finally { logger.detachAppender(logs); logs.stop(); }
        }

        @Test void ct27ActualFirstGradeAndRegradeUseDistinctDeterministicIdentities() {
            var first = grade(); var second = grade();
            assertEquals(2, notificationCount());
            assertTrue(messages().contains("Your submission for \"Original lab\" in \"IN15 Course\" has been graded."));
            assertTrue(messages().contains("The grade for your submission to \"Original lab\" in \"IN15 Course\" was updated."));
            for (Object payload : delivered) if (payload instanceof AssignmentGradedEvent event) {
                assertTrue(independentRead("SELECT id::text FROM notifications WHERE user_id=?", learner).contains(
                        NotificationService.derivedId("assignment-graded", submission.toString(), event.gradedAt().toString()).toString()));
                replay(event); break;
            }
            assertEquals(2, notificationCount()); assertNotNull(first.gradedAt()); assertNotNull(second.gradedAt());
        }

        @ParameterizedTest @ValueSource(strings={"hidden", "renamed", "rebound", "left", "course", "lesson"})
        void ct27ChangesCommittedBetweenGradeAndAdmissionUseCurrentLockedState(String change) {
            beforeGrade = () -> {
                switch (change) {
                    case "hidden" -> changeIndependently("UPDATE assignments SET publication_status='hidden' WHERE id=?");
                    case "renamed" -> changeIndependently("UPDATE assignments SET title='Current lab' WHERE id=?");
                    case "rebound" -> changeIndependently("UPDATE assignments SET lesson_id='" + hiddenLesson + "' WHERE id=?");
                    case "left" -> jdbc.update("UPDATE enrollments SET status='left' WHERE id=?", enrollment);
                    case "course" -> jdbc.update("UPDATE courses SET publication_status='hidden' WHERE id=?", course);
                    case "lesson" -> jdbc.update("UPDATE lessons SET publication_status='hidden' WHERE id=?", lesson);
                }
            };
            grade();
            assertEquals(change.equals("renamed") ? List.of("Your submission for \"Current lab\" in \"IN15 Course\" has been graded.") : List.of(), messages());
            assertEquals(1, count("SELECT count(*) FROM submissions WHERE id=? AND graded_at IS NOT NULL", submission));
        }

        @Test void ct27FailureCannotUndoTheActualGrade() {
            failAfterInsert = true; grade();
            assertEquals(1, insertFaults.get(), "the real grade notification insert must reach the fault");
            assertEquals(0, notificationCount());
            assertEquals(1, count("SELECT count(*) FROM submissions WHERE id=? AND grade_percentage=80 AND feedback='Private feedback'", submission));
        }

        private void assertExactlyOneQuizResult(UUID quiz, UUID attempt, String kindLabel) {
            UUID expectedId = UUID.nameUUIDFromBytes(("codemastery/notification/quiz-result/" + attempt)
                    .getBytes(java.nio.charset.StandardCharsets.UTF_8));
            // This fixture's recommendation targets are published. Derive the complete allowed row set
            // from committed history, independently of the notification listener and its type filter.
            var expected = new ArrayList<String>();
            expected.add(expectedId + "|" + learner + "|RESULT");
            var recommendations = jdbc.queryForList(
                    "SELECT id,recommendation_type AS type FROM path_recommendations WHERE enrollment_id=? ORDER BY id", enrollment);
            for (var row : recommendations) if (row.get("type").equals("remedial")) {
                UUID id = UUID.nameUUIDFromBytes(("codemastery/notification/recommendation/" + row.get("id"))
                        .getBytes(java.nio.charset.StandardCharsets.UTF_8));
                expected.add(id + "|" + learner + "|RECOMMENDATION");
            }
            recommendations.stream().filter(row -> row.get("type").equals("skip")).findFirst().ifPresent(row -> {
                UUID id = UUID.nameUUIDFromBytes(("codemastery/notification/test-out/" + row.get("id"))
                        .getBytes(java.nio.charset.StandardCharsets.UTF_8));
                expected.add(id + "|" + learner + "|RECOMMENDATION");
            });
            assertEquals(expected.stream().sorted().toList(), jdbc.queryForList(
                    "SELECT id||'|'||user_id||'|'||coalesce(notification_type,'untyped') FROM notifications ORDER BY id",
                    String.class), "complete quiz notification row set");
            assertEquals(List.of(expectedId + "|" + learner + "|QUIZ_RESULT|" + course + "|" + attempt + "|" + quiz
                            + "|false|Your " + kindLabel + " result in \"IN15 Course\" is ready (attempt 1)."),
                    jdbc.queryForList("SELECT id||'|'||user_id||'|'||destination_kind||'|'||destination_course_id||'|'"
                            + "||destination_resource_id||'|'||destination_quiz_id||'|'||is_read||'|'||message "
                            + "FROM notifications WHERE notification_type='RESULT'", String.class));
        }

        @ParameterizedTest @ValueSource(strings={"practice", "test", "diagnostic"})
        void ct28ManualSubmissionNotifiesOnceForEveryApprovedKind(String kind) {
            UUID quiz = quiz(kind, q1, q2); UUID attempt = start(quiz);
            attempts.submit(course, quiz, attempt, answers(true, q1, q2));
            String word = kind.equals("diagnostic") ? "placement quiz" : kind.equals("practice") ? "practice quiz" : "test";
            assertExactlyOneQuizResult(quiz, attempt, word);
            int before = notificationCount();
            attempts.submit(course, quiz, attempt, answers(false, q1, q2));
            assertEquals(before, notificationCount());
        }

        @Test void ct28AutomaticFinalizationUsesTheSameProductionSubscriptionsOnlyOnce() {
            UUID quiz = quiz("practice", q1, q2); UUID attempt = start(quiz);
            Instant expiry = jdbc.queryForObject("SELECT expires_at FROM attempts WHERE id=?", java.time.OffsetDateTime.class, attempt).toInstant();
            var automatic = new AttemptService(attemptRows, quizRows, grading, access, identities, guard, graph,
                    java.time.Clock.fixed(expiry.plusSeconds(1), java.time.ZoneOffset.UTC), application);
            automatic.finalizeExpired(attempt); automatic.finalizeExpired(attempt);
            assertExactlyOneQuizResult(quiz, attempt, "practice quiz");
        }

        @Test void b7o14AdaptiveFailureRollsBackHttpSubmissionAndNeverInvokesInteraction() throws Exception {
            UUID quiz = quiz("practice", q1, q2); UUID attempt = start(quiz);
            var reachedFault = new AtomicBoolean();
            doAnswer(call -> {
                call.callRealMethod(); reachedFault.set(true);
                throw new IllegalStateException("Synthetic adaptive failure after history insert");
            }).when(target(history)).appendSelected(any(), any(), any());
            submitHttp(quiz, attempt, 500);
            assertTrue(reachedFault.get(), "the real history insertion must precede the Adaptive fault");
            assertEquals(List.of("f"), independentRead("SELECT submitted_at IS NOT NULL FROM attempts WHERE id=?", attempt));
            assertEquals(0, count("SELECT count(*) FROM learner_skill_masteries WHERE user_id=?", learner));
            assertEquals(0, count("SELECT count(*) FROM lesson_progress WHERE enrollment_id=?", enrollment));
            assertEquals(0, count("SELECT count(*) FROM path_recommendations WHERE enrollment_id=?", enrollment));
            assertTrue(delivered.isEmpty()); assertEquals(0, notificationCount());
            verify(target(listener), never()).onQuizSubmitted(any());
            verify(target(listener), never()).onRecommendationCreated(any());
        }

        @Test void b7o14InteractionFailurePreservesHttpSuccessAndAllAdaptiveEffects() throws Exception {
            UUID quiz = quiz("practice", q1, q2); UUID attempt = start(quiz); failAfterInsert = true;
            var logger = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(NotificationEventListener.class);
            var logs = new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();
            logs.start(); logger.addAppender(logs);
            try {
                submitHttp(quiz, attempt, 200);
                assertEquals(2, insertFaults.get(), "both quiz and recommendation inserts must reach the fault");
                var quizWarnings = logs.list.stream().filter(log -> log.getLevel() == ch.qos.logback.classic.Level.WARN
                        && log.getFormattedMessage().contains("Notification subscription failed")
                        && log.getFormattedMessage().contains("event=QuizSubmittedEvent")).toList();
                assertEquals(1, quizWarnings.size(), "B7-O14(b) requires the quiz subscriber failure log");
                assertTrue(logs.list.stream().noneMatch(log -> log.getFormattedMessage().contains("Synthetic sensitive")));
                assertTrue(logs.list.stream().allMatch(log -> log.getThrowableProxy() == null));
            } finally { logger.detachAppender(logs); logs.stop(); }
            assertEquals(List.of("t"), independentRead("SELECT submitted_at IS NOT NULL FROM attempts WHERE id=?", attempt));
            assertTrue(count("SELECT count(*) FROM learner_skill_masteries WHERE user_id=?", learner) > 0);
            assertTrue(count("SELECT count(*) FROM lesson_progress WHERE enrollment_id=?", enrollment) > 0);
            assertTrue(count("SELECT count(*) FROM path_recommendations WHERE enrollment_id=?", enrollment) > 0);
            assertEquals(0, notificationCount());
            assertTrue(delivered.stream().anyMatch(QuizSubmittedEvent.class::isInstance));
            assertTrue(delivered.stream().anyMatch(RecommendationCreatedEvent.class::isInstance));
        }

        @Test void b7o14SuccessIsVisibleOnlyAfterTheCompleteProducerCommitAndUsesSeparatePhysicalTransactions() {
            UUID quiz = quiz("practice", q1, q2); UUID attempt = start(quiz);
            writable().executeWithoutResult(tx -> {
                attempts.submit(course, quiz, attempt, answers(true, q1, q2));
                producerTransaction = txid();
                assertEquals(List.of(producerTransaction), adaptiveTransactions,
                        "Adaptive runs in the producer's physical transaction, before commit");
                assertTrue(delivered.isEmpty()); assertEquals(0, notificationCount());
                assertEquals(List.of("f"), independentRead("SELECT submitted_at IS NOT NULL FROM attempts WHERE id=?", attempt));
            });
            assertEquals(2, notificationCount()); assertEquals(2, consumerTransactions.size());
            assertExactlyOneQuizResult(quiz, attempt, "practice quiz");
            assertNotEquals(consumerTransactions.get(0), consumerTransactions.get(1));
        }

        private void submitHttp(UUID quiz, UUID attempt, int expected) throws Exception {
            SecurityContextHolder.clearContext();
            String body = "{\"answers\":[{\"questionId\":\""+q1+"\",\"selectedOptions\":[true,false]},"
                    + "{\"questionId\":\""+q2+"\",\"selectedOptions\":[true,false]}]}";
            var response = http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                    "/api/courses/"+course+"/quizzes/"+quiz+"/attempts/"+attempt+"/submission")
                    .header("Authorization", bearer).contentType("application/json").content(body)).andReturn().getResponse();
            assertEquals(expected, response.getStatus(), response.getContentAsString());
            if (expected==500) assertFalse(response.getContentAsString().contains("Synthetic"));
        }


        @ParameterizedTest @ValueSource(strings={"hide", "rename", "rebind", "deadline", "grade"})
        void b7o15LockedAdmissionBlocksRealAssessmentWritersUntilNotificationCommit(String change) throws Exception {
            var locked = new CountDownLatch(1); var release = new CountDownLatch(1);
            var first = new AtomicBoolean(true);
            var consumerPids = new java.util.concurrent.ArrayBlockingQueue<Integer>(1);
            var writerPids = new java.util.concurrent.ArrayBlockingQueue<Integer>(1);
            doAnswer(call -> {
                Object result = call.callRealMethod();
                if (first.compareAndSet(true, false)) {
                    consumerPids.add(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                    locked.countDown();
                    assertTrue(release.await(10, TimeUnit.SECONDS));
                }
                return result;
            }).when(target(assignments)).lockNotificationState(assignment);
            try (var workers = boundedWorkers(java.util.concurrent.Executors.newFixedThreadPool(2), java.time.Duration.ofSeconds(15))) {
                var producer = workers.submit(() -> { try { grade(); } finally { SecurityContextHolder.clearContext(); } });
                try {
                    assertTrue(locked.await(10, TimeUnit.SECONDS));
                    Integer consumerPid = consumerPids.poll(5, TimeUnit.SECONDS); assertNotNull(consumerPid);
                    var writer = workers.submit(() -> {
                        signIn(owner, Role.INSTRUCTOR);
                        try { writable().executeWithoutResult(tx -> {
                            jdbc.execute("SET LOCAL statement_timeout='8s'");
                            writerPids.add(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                            if (change.equals("hide")) assignments.setPublication(course, assignment, "hidden");
                            else if (change.equals("grade")) grade();
                            else assignments.replace(course, assignment, new AssignmentService.AssignmentInput(
                                    change.equals("rename") ? "Renamed after lock" : "Original lab", "Work",
                                    submittedAt.plusSeconds(change.equals("deadline") ? 172800 : 86400),
                                    change.equals("rebind") ? hiddenLesson : lesson));
                        }); } finally { SecurityContextHolder.clearContext(); }
                    });
                    Integer writerPid = writerPids.poll(5, TimeUnit.SECONDS); assertNotNull(writerPid);
                    assertNotEquals(consumerPid, writerPid);
                    long until = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
                    boolean waiting = false;
                    while (System.nanoTime() < until && !writer.isDone()) {
                        waiting = Boolean.TRUE.equals(jdbc.queryForObject(
                                "SELECT ? = ANY(pg_blocking_pids(?))", Boolean.class, consumerPid, writerPid));
                        if (waiting) break;
                        java.util.concurrent.locks.LockSupport.parkNanos(TimeUnit.MILLISECONDS.toNanos(5));
                    }
                    assertTrue(waiting, "this writer PID must block behind this notification consumer PID");
                    assertFalse(jdbc.queryForObject("SELECT pg_backend_pid() = ANY(pg_blocking_pids(?))",
                            Boolean.class, writerPid), "the observing connection is not the lock owner");
                    assertFalse(writer.isDone());
                    release.countDown(); producer.get(10, TimeUnit.SECONDS); writer.get(10, TimeUnit.SECONDS);
                    assertTrue(messages().contains("Your submission for \"Original lab\" in \"IN15 Course\" has been graded."));
                    assertEquals(change.equals("grade") ? 2 : 1, notificationCount());
                } finally { release.countDown(); }
            }
        }

        @Test void b7o13OneConnectionSkipsWithoutAcquisitionAndTwoConnectionsDeliver() throws Exception {
            var pool = dataSource.unwrap(com.zaxxer.hikari.HikariDataSource.class);
            int max = pool.getMaximumPoolSize(), min = pool.getMinimumIdle(); long timeout = pool.getConnectionTimeout();
            var springLog = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(
                    org.springframework.transaction.support.TransactionSynchronizationUtils.class);
            var logs = new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();
            var listenerLog = (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(NotificationEventListener.class);
            logs.start();
            springLog.addAppender(logs);
            listenerLog.addAppender(logs);
            try {
                pool.setMinimumIdle(0); pool.setMaximumPoolSize(1); pool.setConnectionTimeout(300);
                pool.getHikariPoolMXBean().softEvictConnections();
                // publish() normally performs an independent read inside the producer; with one connection
                // that read itself would exhaust the pool. Use only the actual producer here.
                signIn(owner, Role.INSTRUCTOR);
                String event = "event=ContentPublishedEvent course=" + course + " lesson=" + hiddenLesson;
                java.util.function.Supplier<List<String>> warnings = () -> logs.list.stream()
                        .filter(entry -> entry.getLevel() == ch.qos.logback.classic.Level.WARN)
                        .map(ch.qos.logback.classic.spi.ILoggingEvent::getFormattedMessage)
                        .filter(message -> message.contains(event)).toList();
                long begin = System.nanoTime();
                contentStructure.setCourseLessonPublication(course, hiddenLesson, com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
                assertTrue(System.nanoTime() - begin < TimeUnit.SECONDS.toNanos(5));
                assertEquals(List.of("Notification subscription skipped: " + event + " cause=pool-admission"),
                        warnings.get(), "a caught acquisition timeout follows the failure path, not admission");
                assertEquals(List.of("published"), independentRead("SELECT publication_status FROM lessons WHERE id=?", hiddenLesson));
                assertTrue(delivered.isEmpty(), "admission must skip before opening a delivery transaction");
                assertEquals(0, notificationCount());
                assertEquals(0, logs.list.stream().filter(this::productionContentAcquisitionFailure).count(),
                        "a one-connection pool must never attempt the second acquisition");
                logs.list.clear();
                pool.setMaximumPoolSize(2); pool.getHikariPoolMXBean().softEvictConnections();
                contentStructure.setCourseLessonPublication(course, hiddenLesson, com.codemastery.modules.course.domain.model.PublishStatus.HIDDEN);
                contentStructure.setCourseLessonPublication(course, hiddenLesson, com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
                assertEquals(1, notificationCount());
                assertTrue(warnings.get().isEmpty());
            } finally {
                pool.setMaximumPoolSize(max); pool.setMinimumIdle(min); pool.setConnectionTimeout(timeout);
                listenerLog.detachAppender(logs);
                springLog.detachAppender(logs); logs.stop();
            }
        }

        private boolean productionContentAcquisitionFailure(ch.qos.logback.classic.spi.ILoggingEvent log) {
            if (log.getLevel() != ch.qos.logback.classic.Level.ERROR || log.getThrowableProxy() == null) return false;
            boolean productionFrame = false, acquisitionFailure = false;
            for (var cause = log.getThrowableProxy(); cause != null; cause = cause.getCause()) {
                if (cause.getClassName().equals(java.sql.SQLTransientConnectionException.class.getName())) acquisitionFailure = true;
                for (var frame : cause.getStackTraceElementProxyArray()) {
                    var element = frame.getStackTraceElement();
                    if ((element.getClassName().equals(NotificationEventListener.class.getName())
                            || element.getClassName().equals(listener.getClass().getName()))
                            && element.getMethodName().equals("onContentPublished")) productionFrame = true;
                }
            }
            return productionFrame && acquisitionFailure;
        }

        @Test void deferredPostgresqlNotificationCommitFailureCannotUndoPublicationOrLeakResources() {
            String function = "in15_commit_" + course.toString().replace("-", "");
            jdbc.execute("CREATE FUNCTION " + function + "() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''Synthetic deferred notification failure''; END'");
            try {
                jdbc.execute("CREATE CONSTRAINT TRIGGER " + function + " AFTER INSERT ON notifications DEFERRABLE INITIALLY DEFERRED "
                        + "FOR EACH ROW EXECUTE FUNCTION " + function + "()");
                publish();
                assertEquals(0, notificationCount());
                assertEquals(List.of("published"), independentRead("SELECT publication_status FROM lessons WHERE id=?", hiddenLesson));
            } finally {
                cleanupSharedPostgresql(
                        () -> jdbc.execute("DROP TRIGGER IF EXISTS " + function + " ON notifications"),
                        () -> jdbc.execute("DROP FUNCTION IF EXISTS " + function + "()"));
            }
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            assertFalse(TransactionSynchronizationManager.isSynchronizationActive());
            assertTrue(TransactionSynchronizationManager.getResourceMap().isEmpty());
            contentStructure.setCourseLessonPublication(course, hiddenLesson, com.codemastery.modules.course.domain.model.PublishStatus.HIDDEN);
            contentStructure.setCourseLessonPublication(course, hiddenLesson, com.codemastery.modules.course.domain.model.PublishStatus.PUBLISHED);
            assertEquals(1, notificationCount(), "the same thread and pool remain usable after commit failure");
        }


        @Test void allFourProductionSubscriptionsWorkWithinExistingRuntimePrivilegeRows() {
            String role = "in15_" + course.toString().replace("-", "");
            jdbc.execute("CREATE ROLE " + role + " NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT");
            try {
                jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
                jdbc.execute("GRANT SELECT ON courses,chapters,lessons,enrollments,assignments,submissions,notifications TO " + role);
                // PostgreSQL's FOR SHARE also requires UPDATE on any one column. This is a subset
                // of the already effective AS09 assignments row, not a new privilege or matrix revision.
                jdbc.execute("GRANT UPDATE(title) ON assignments TO " + role);
                jdbc.execute("GRANT INSERT ON notifications TO " + role);
                consumerRole = role;
                jdbc.update("INSERT INTO lesson_skills(id,lesson_id,skill_id)VALUES(?,?,?)", UUID.randomUUID(), hiddenLesson, secondSkill);
                publish(); grade();
                UUID quiz = quiz("practice", q1, q2); UUID attempt = start(quiz);
                attempts.submit(course, quiz, attempt, answers(true, q1, q2));
                assertEquals(4, notificationCount());
                assertTrue(delivered.stream().anyMatch(ContentPublishedEvent.class::isInstance));
                assertTrue(delivered.stream().anyMatch(AssignmentGradedEvent.class::isInstance));
                assertTrue(delivered.stream().anyMatch(QuizSubmittedEvent.class::isInstance));
                assertTrue(delivered.stream().anyMatch(RecommendationCreatedEvent.class::isInstance));
                assertEquals(4, count("SELECT count(*) FROM notifications WHERE user_id=? AND NOT is_read "
                        + "AND created_at=date_trunc('microseconds',created_at)", learner));
                assertThrows(RuntimeException.class, () -> writable().executeWithoutResult(tx -> {
                    jdbc.execute("SET LOCAL ROLE " + role);
                    jdbc.update("UPDATE notifications SET message='Forbidden' WHERE user_id=?", learner);
                }));
                assertThrows(RuntimeException.class, () -> writable().executeWithoutResult(tx -> {
                    jdbc.execute("SET LOCAL ROLE " + role);
                    jdbc.update("DELETE FROM notifications WHERE user_id=?", learner);
                }));
            } finally {
                consumerRole = null; jdbc.execute("DROP OWNED BY " + role); jdbc.execute("DROP ROLE " + role);
            }
        }


        @Test void actualGradeAndQuizRecommendationEventsAreDiscardedOnProducerRollback() {
            var gradeFault = new IllegalStateException("Synthetic grade rollback");
            assertSame(gradeFault, assertThrows(IllegalStateException.class, () -> writable().executeWithoutResult(tx -> {
                grade(); throw gradeFault;
            })));
            assertEquals(0, count("SELECT count(*) FROM submissions WHERE id=? AND graded_at IS NOT NULL", submission));
            UUID quiz = quiz("practice", q1, q2); UUID attempt = start(quiz);
            var quizFault = new IllegalStateException("Synthetic rollback after both event registrations");
            assertSame(quizFault, assertThrows(IllegalStateException.class, () -> writable().executeWithoutResult(tx -> {
                attempts.submit(course, quiz, attempt, answers(true, q1, q2));
                assertTrue(delivered.isEmpty());
                throw quizFault;
            })));
            assertEquals(List.of("f"), independentRead("SELECT submitted_at IS NOT NULL FROM attempts WHERE id=?", attempt));
            assertEquals(0, count("SELECT count(*) FROM path_recommendations WHERE enrollment_id=?", enrollment));
            assertTrue(delivered.isEmpty()); assertEquals(0, notificationCount());
        }

        @ParameterizedTest @ValueSource(strings={"remedial", "single", "course"})
        void ct29ActualRunRechecksVisibilityOfTheCourseAndEveryNamedLesson(String mode) {
            beforeRecommendation = () -> jdbc.update(mode.equals("course") ? "UPDATE courses SET publication_status='hidden' WHERE id=?"
                    : "UPDATE lessons SET publication_status='hidden' WHERE id=?", mode.equals("course") ? course : lesson);
            UUID[] questions = mode.equals("remedial") ? new UUID[]{q1,q2,q3,q4} : new UUID[]{q1,q2};
            UUID quiz = quiz("practice", questions); UUID attempt = start(quiz);
            attempts.submit(course, quiz, attempt, answers(!mode.equals("remedial"), questions));
            assertTrue(delivered.stream().anyMatch(RecommendationCreatedEvent.class::isInstance));
            assertTrue(messages().stream().noneMatch(message -> message.startsWith("New review") || message.startsWith("You tested out")));
            assertTrue(count("SELECT count(*) FROM path_recommendations WHERE enrollment_id=?", enrollment) > 0);
        }


        @Test void actualAdaptersNeverFallbackOutsideATransaction() {
            jdbc.update("INSERT INTO lesson_skills(id,lesson_id,skill_id)VALUES(?,?,?)", UUID.randomUUID(), hiddenLesson, secondSkill);
            publish(); grade();
            UUID quiz = quiz("practice", q1, q2); UUID attempt = start(quiz);
            attempts.submit(course, quiz, attempt, answers(true, q1, q2));
            List<Object> events = List.copyOf(delivered); int rows = notificationCount();
            assertEquals(Set.of(ContentPublishedEvent.class, AssignmentGradedEvent.class, QuizSubmittedEvent.class,
                    RecommendationCreatedEvent.class), events.stream().map(Object::getClass).collect(java.util.stream.Collectors.toSet()));
            for (Object event : events) runtimeSubscription(event).onApplicationEvent(
                    new org.springframework.context.PayloadApplicationEvent<>(application, event));
            assertEquals(events, delivered); assertEquals(rows, notificationCount());
        }

        // The uninitialized adapter is queried, never invoked; all mutations are removed before teardown.
        @ParameterizedTest @ValueSource(strings={"content-method", "content-generic", "grade-method", "grade-generic", "recommendation-method", "recommendation-generic"})
        void runtimeCardinalityRejectsOtherBeansAndGenericConsumers(String shape) throws Exception {
            Object payload = shape.startsWith("content")
                    ? new ContentPublishedEvent(course, hiddenLesson, submittedAt, List.of(learner))
                    : shape.startsWith("grade") ? new AssignmentGradedEvent(submission, assignment, course, lesson,
                            learner, "Original lab", true, false, submittedAt)
                    : new RecommendationCreatedEvent(course, learner, enrollment, submittedAt, List.of(
                            new RecommendationCreatedEvent.CreatedRecommendation(UUID.randomUUID(), "skip", lesson, "Fixture")));
            runtimeSubscription(payload);
            var bus = (org.springframework.context.event.SimpleApplicationEventMulticaster) application.getBean(
                    org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME);
            org.springframework.context.ApplicationListener<?> added = shape.endsWith("method")
                    ? new org.springframework.context.event.ApplicationListenerMethodAdapter("otherNotificationBean",
                            UnexpectedNotificationSubscriber.class, UnexpectedNotificationSubscriber.class.getMethod("consume", Object.class))
                    : (org.springframework.context.ApplicationListener<org.springframework.context.ApplicationEvent>) ignored -> { };
            try {
                bus.addApplicationListener(added);
                var failure = assertThrows(AssertionError.class, () -> runtimeSubscription(payload));
                assertTrue(failure.getMessage().contains("complete production subscriber set"));
            } finally { bus.removeApplicationListener(added); }
            runtimeSubscription(payload);
        }

        private Object cardinalityPayload(String kind) {
            return switch (kind) {
                case "content" -> new ContentPublishedEvent(course, hiddenLesson, submittedAt, List.of(learner));
                case "grade" -> new AssignmentGradedEvent(submission, assignment, course, lesson,
                        learner, "Original lab", true, false, submittedAt);
                case "quiz" -> new QuizSubmittedEvent(UUID.randomUUID(), learner, course, UUID.randomUUID(),
                        "practice", 1, submittedAt, submittedAt.plusSeconds(60), submittedAt,
                        List.of(new QuizSubmittedEvent.AnswerEvidence(q1, 1, skill, true)));
                case "recommendation" -> new RecommendationCreatedEvent(course, learner, enrollment, submittedAt,
                        List.of(new RecommendationCreatedEvent.CreatedRecommendation(UUID.randomUUID(), "skip", lesson, "Fixture")));
                default -> throw new IllegalArgumentException(kind);
            };
        }

        @ParameterizedTest @ValueSource(strings={"consumer", "securityDelegate"})
        void runtimeCardinalityRejectsSelfRemovingConsumersOfActualProducerEvent(String shape) {
            Object payload = cardinalityPayload("content");
            runtimeSubscription(payload);
            var bus = (org.springframework.context.event.SimpleApplicationEventMulticaster) application.getBean(
                    org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME);
            var infrastructure = application.getBeansOfType(org.springframework.security.context.DelegatingApplicationListener.class)
                    .values().iterator().next();
            var delegates = (java.util.Collection<?>) org.springframework.test.util.ReflectionTestUtils.getField(infrastructure, "listeners");
            assertNotNull(delegates);
            var seen = new java.util.concurrent.atomic.AtomicInteger();
            var added = new org.springframework.context.event.GenericApplicationListener() {
                @Override public boolean supportsEventType(org.springframework.core.ResolvableType type) {
                    return org.springframework.core.ResolvableType.forClassWithGenerics(
                            org.springframework.context.PayloadApplicationEvent.class, ContentPublishedEvent.class).isAssignableFrom(type);
                }
                @Override public boolean supportsEventType(Class<? extends org.springframework.context.ApplicationEvent> type) {
                    return type == org.springframework.context.PayloadApplicationEvent.class;
                }
                @Override public boolean supportsSourceType(Class<?> source) {
                    return source != null && org.springframework.context.ApplicationContext.class.isAssignableFrom(source);
                }
                @Override public void onApplicationEvent(org.springframework.context.ApplicationEvent event) {
                    assertSame(application, event.getSource());
                    assertTrue(((org.springframework.context.PayloadApplicationEvent<?>)event).getPayload() instanceof ContentPublishedEvent);
                    seen.incrementAndGet();
                    if (shape.equals("consumer")) bus.removeApplicationListener(this);
                    else assertTrue(delegates.remove(this));
                }
            };
            try {
                if (shape.equals("consumer")) bus.addApplicationListener(added); else infrastructure.addListener(added);
                assertThrows(AssertionError.class, () -> runtimeSubscription(payload));
                assertIntentionalCardinalityCallbackFailure(this::publish, shape.equals("consumer")
                        ? "complete production subscriber set" : "Security delegate must not consume");
                assertEquals(1, seen.get(), "the real producer must invoke the self-removing consumer");
                assertEquals(List.of("published"), independentRead("SELECT publication_status FROM lessons WHERE id=?", hiddenLesson));
                assertEquals(0, notificationCount(), "the captured dispatch failure aborts the notification witness");
                runtimeSubscription(payload); // The clean late registry must not erase the dispatch failure.
            } finally { bus.removeApplicationListener(added); delegates.remove(added); }
            runtimeSubscription(payload);
        }

        @ParameterizedTest @ValueSource(strings={"single", "repeatPayload"})
        void runtimeCardinalityRejectsDispatchViolationEvenWhenProducerRollsBack(String shape) {
            Object payload = cardinalityPayload("content");
            runtimeSubscription(payload);
            var seen = new java.util.concurrent.atomic.AtomicInteger();
            var added = new org.springframework.context.event.GenericApplicationListener() {
                @Override public boolean supportsEventType(org.springframework.core.ResolvableType type) {
                    return org.springframework.core.ResolvableType.forClassWithGenerics(
                            org.springframework.context.PayloadApplicationEvent.class, ContentPublishedEvent.class).isAssignableFrom(type);
                }
                @Override public void onApplicationEvent(org.springframework.context.ApplicationEvent envelope) {
                    assertSame(application, envelope.getSource());
                    seen.incrementAndGet(); publicationMulticaster.removeApplicationListener(this);
                    if (shape.equals("repeatPayload")) application.publishEvent(
                            ((org.springframework.context.PayloadApplicationEvent<?>) envelope).getPayload());
                }
            };
            try {
                publicationMulticaster.addApplicationListener(added);
                var rollback = new IllegalStateException("Synthetic producer rollback after dispatch");
                assertSame(rollback, assertThrows(IllegalStateException.class, () -> writable().executeWithoutResult(tx -> {
                    publish(); throw rollback;
                })));
                assertEquals(1, seen.get()); assertTrue(callbackFailures.isEmpty()); assertTrue(delivered.isEmpty());
                assertEquals(List.of("hidden"), independentRead("SELECT publication_status FROM lessons WHERE id=?", hiddenLesson));
                assertEquals(0, notificationCount());
                var pending = publicationOutcomes.entrySet().stream().filter(entry -> !entry.getValue().isEmpty()).toList();
                assertEquals(1, pending.size()); assertEquals(1, pending.getFirst().getValue().size());
                Throwable original = pending.getFirst().getValue().getFirst();
                assertTrue(original instanceof AssertionError);
                assertTrue(original.getMessage().contains("complete production subscriber set"));
                var reported = assertThrows(org.opentest4j.MultipleFailuresError.class, this::assertCallbackWitnesses);
                assertEquals(1, reported.getFailures().size()); assertSame(original, reported.getFailures().getFirst());
                var cleanupFailure = new IllegalStateException("Synthetic cleanup failure with pending dispatch violation");
                var combined = assertThrows(org.opentest4j.MultipleFailuresError.class,
                        () -> verifyCleanupAndWitnesses(() -> { throw cleanupFailure; }));
                assertEquals(2, combined.getFailures().size()); assertSame(cleanupFailure, combined.getFailures().getFirst());
                var witnesses = (org.opentest4j.MultipleFailuresError) combined.getFailures().get(1);
                assertEquals(1, witnesses.getFailures().size()); assertSame(original, witnesses.getFailures().getFirst());
                assertSame(pending.getFirst().getValue(), publicationOutcomes.remove(pending.getFirst().getKey()));
                assertCallbackWitnesses(); // Retire only the fully verified simulation, after both aggregations.
            } finally { publicationMulticaster.removeApplicationListener(added); }
            runtimeSubscription(payload);
        }

        private void assertIntentionalCardinalityCallbackFailure(Runnable producer, String reason) {
            assertTrue(callbackFailures.isEmpty());
            producer.run();
            assertEquals(1, callbackFailures.size(), "the real after-commit callback must reject the registration");
            Throwable original = callbackFailures.getFirst();
            assertTrue(original instanceof AssertionError);
            assertTrue(original.getMessage().contains(reason), original::getMessage);
            var reported = assertThrows(org.opentest4j.MultipleFailuresError.class, this::assertCallbackWitnesses);
            assertEquals(1, reported.getFailures().size());
            assertSame(original, reported.getFailures().getFirst());
            synchronized (publicationOutcomes) {
                var pending = publicationOutcomes.entrySet().stream().filter(entry -> !entry.getValue().isEmpty()).toList();
                assertEquals(1, pending.size(), "no unrelated dispatch failure may be retired");
                assertEquals(1, pending.getFirst().getValue().size());
                assertSame(original, pending.getFirst().getValue().getFirst());
                publicationOutcomes.remove(pending.getFirst().getKey());
            }
            callbackFailures.clear(); // Retire only this exact, independently asserted intentional failure.
        }

        @ParameterizedTest @ValueSource(strings={"content", "grade", "quiz", "recommendation"})
        void runtimeCardinalityRejectsSourceRestrictedConsumersOfActualProducerEvents(String kind) {
            Object payload = cardinalityPayload(kind);
            runtimeSubscription(payload);
            var bus = (org.springframework.context.event.SimpleApplicationEventMulticaster) application.getBean(
                    org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME);
            var seen = new java.util.concurrent.atomic.AtomicInteger();
            var added = new org.springframework.context.event.GenericApplicationListener() {
                @Override public boolean supportsEventType(org.springframework.core.ResolvableType type) {
                    return org.springframework.core.ResolvableType.forClassWithGenerics(
                            org.springframework.context.PayloadApplicationEvent.class, payload.getClass()).isAssignableFrom(type);
                }
                @Override public boolean supportsSourceType(Class<?> source) {
                    return source != null && org.springframework.context.ApplicationContext.class.isAssignableFrom(source);
                }
                @Override public void onApplicationEvent(org.springframework.context.ApplicationEvent event) {
                    assertSame(application, event.getSource()); seen.incrementAndGet();
                }
            };
            var event = new org.springframework.context.PayloadApplicationEvent<>(application, payload);
            try {
                bus.addApplicationListener(added);
                java.util.Collection<?> matching = org.springframework.test.util.ReflectionTestUtils.invokeMethod(bus,
                        "getApplicationListeners", event, event.getResolvableType());
                assertTrue(matching.contains(added), "the added consumer matches the production envelope");
                var rejected = assertThrows(AssertionError.class, () -> runtimeSubscription(payload));
                assertTrue(rejected.getMessage().contains("complete production subscriber set"));
                assertIntentionalCardinalityCallbackFailure(() -> {
                    if (kind.equals("content")) publish();
                    else if (kind.equals("grade")) grade();
                    else {
                        UUID quiz = quiz("practice", q1, q2); UUID attempt = start(quiz);
                        attempts.submit(course, quiz, attempt, answers(true, q1, q2));
                    }
                }, "complete production subscriber set");
                assertEquals(1, seen.get(), "the real producer must invoke this source-restricted consumer");
            } finally { bus.removeApplicationListener(added); }
            runtimeSubscription(payload);
            java.util.Collection<?> restored = org.springframework.test.util.ReflectionTestUtils.invokeMethod(bus,
                    "getApplicationListeners", event, event.getResolvableType());
            assertFalse(restored.contains(added), "removal must invalidate the multicaster cache");
        }

        @Test void runtimeCardinalityRejectsSourceRestrictedSecurityDelegate() {
            Object payload = cardinalityPayload("content");
            runtimeSubscription(payload);
            var infrastructure = application.getBeansOfType(org.springframework.security.context.DelegatingApplicationListener.class)
                    .values().iterator().next();
            var seen = new java.util.concurrent.atomic.AtomicInteger();
            var added = new org.springframework.context.event.SmartApplicationListener() {
                @Override public boolean supportsEventType(Class<? extends org.springframework.context.ApplicationEvent> type) {
                    return type == org.springframework.context.PayloadApplicationEvent.class;
                }
                @Override public boolean supportsSourceType(Class<?> source) {
                    return source != null && org.springframework.context.ApplicationContext.class.isAssignableFrom(source);
                }
                @Override public void onApplicationEvent(org.springframework.context.ApplicationEvent event) {
                    assertSame(application, event.getSource()); seen.incrementAndGet();
                }
            };
            try {
                infrastructure.addListener(added);
                var rejected = assertThrows(AssertionError.class, () -> runtimeSubscription(payload));
                assertTrue(rejected.getMessage().contains("Security delegate must not consume"));
                assertIntentionalCardinalityCallbackFailure(this::publish, "Security delegate must not consume");
                assertEquals(1, seen.get(), "the real security delegate must consume the production event");
            } finally {
                var delegates = (java.util.Collection<?>) org.springframework.test.util.ReflectionTestUtils.getField(infrastructure, "listeners");
                assertNotNull(delegates); assertTrue(delegates.remove(added));
            }
            runtimeSubscription(payload);
        }

        @ParameterizedTest @ValueSource(strings={"duplicate", "subclass", "replacement"})
        void runtimeCardinalityRejectsAdditionalOrReplacedContentProbeAdapters(String shape) {
            Object payload = cardinalityPayload("content");
            runtimeSubscription(payload);
            var bus = (org.springframework.context.event.SimpleApplicationEventMulticaster) application.getBean(
                    org.springframework.context.support.AbstractApplicationContext.APPLICATION_EVENT_MULTICASTER_BEAN_NAME);
            var event = new org.springframework.context.PayloadApplicationEvent<>(application, payload);
            java.util.Collection<?> matching = org.springframework.test.util.ReflectionTestUtils.invokeMethod(bus,
                    "getApplicationListeners", event, event.getResolvableType());
            assertNotNull(matching);
            var original = (org.springframework.context.ApplicationListener<?>) matching.stream().filter(member ->
                    member instanceof org.springframework.context.event.ApplicationListenerMethodAdapter
                            && ContentProbe.class.getName().equals(org.springframework.test.util.ReflectionTestUtils.getField(member, "beanName")))
                    .findFirst().orElseThrow();
            var seen = new java.util.concurrent.atomic.AtomicInteger();
            var method = subscriberMethod(ContentProbe.class, "delivered", ContentPublishedEvent.class);
            org.springframework.context.event.ApplicationListenerMethodAdapter added = shape.equals("subclass")
                    ? new org.springframework.context.event.ApplicationListenerMethodAdapter(ContentProbe.class.getName(), ContentProbe.class, method) {
                        @Override public void onApplicationEvent(org.springframework.context.ApplicationEvent received) { seen.incrementAndGet(); }
                    }
                    : new org.springframework.transaction.event.TransactionalApplicationListenerMethodAdapter(
                            ContentProbe.class.getName(), ContentProbe.class, method);
            org.springframework.test.util.ReflectionTestUtils.invokeMethod(added, "init", application, null);
            long before = target(contentProbe).events.stream().filter(e -> e.lessonId().equals(hiddenLesson)).count();
            String reason = shape.equals("replacement") ? "exact imported ContentProbe registration" : "complete production subscriber set";
            try {
                if (shape.equals("replacement")) bus.removeApplicationListener(original);
                bus.addApplicationListener(added);
                java.util.Collection<?> withAdded = org.springframework.test.util.ReflectionTestUtils.invokeMethod(bus,
                        "getApplicationListeners", event, event.getResolvableType());
                assertNotNull(withAdded); assertTrue(withAdded.contains(added));
                var rejected = assertThrows(AssertionError.class, () -> runtimeSubscription(payload));
                assertTrue(rejected.getMessage().contains(reason), rejected::getMessage);
                assertIntentionalCardinalityCallbackFailure(this::publish, reason);
                if (shape.equals("subclass")) assertEquals(1, seen.get());
                else assertEquals(before + (shape.equals("duplicate") ? 2 : 1),
                        target(contentProbe).events.stream().filter(e -> e.lessonId().equals(hiddenLesson)).count(),
                        "the initialized adapter must invoke the actual ContentProbe method");
            } finally {
                bus.removeApplicationListener(added);
                if (shape.equals("replacement")) bus.addApplicationListener(original);
            }
            runtimeSubscription(payload);
            java.util.Collection<?> restored = org.springframework.test.util.ReflectionTestUtils.invokeMethod(bus,
                    "getApplicationListeners", event, event.getResolvableType());
            assertNotNull(restored); assertTrue(restored.contains(original)); assertFalse(restored.contains(added));
        }

        @ParameterizedTest @ValueSource(strings={"assertion", "runtime"})
        void swallowedAfterCommitAssertionCannotProduceAFalsePassingWitness(String kind) {
            Throwable failure = kind.equals("assertion") ? new AssertionError("Synthetic witness failure")
                    : new IllegalStateException("Synthetic witness failure");
            beforeWitness = () -> {
                if (failure instanceof AssertionError assertion) throw assertion;
                throw (RuntimeException) failure;
            };
            publish();
            assertEquals(1, callbackFailures.size()); assertSame(failure, callbackFailures.getFirst());
            assertTrue(delivered.isEmpty(), "the failure precedes the witness recording point");
            assertEquals(0, notificationCount());
            assertThrows(AssertionError.class, this::assertCallbackWitnesses);
            var cleanupFailure = new IllegalStateException("Synthetic cleanup failure");
            var combined = assertThrows(org.opentest4j.MultipleFailuresError.class,
                    () -> verifyCleanupAndWitnesses(() -> { throw cleanupFailure; }));
            assertEquals(2, combined.getFailures().size(), "cleanup must not hide the callback failure");
            assertSame(cleanupFailure, combined.getFailures().getFirst());
            callbackFailures.clear(); // Only the intentional, independently asserted control is retired.
        }

        @Test void ct29ActualRemedialInsertPreservesReasonAndUnchangedRunDoesNotNotifyAgain() {
            UUID quiz = quiz("practice", q1, q2, q3, q4); UUID attempt = start(quiz);
            attempts.submit(course, quiz, attempt, answers(false, q1, q2, q3, q4));
            RecommendationCreatedEvent event = delivered.stream().filter(RecommendationCreatedEvent.class::isInstance)
                    .map(RecommendationCreatedEvent.class::cast).findFirst().orElseThrow();
            var remedial = event.recommendations().stream().filter(row -> row.type().equals("remedial")).findFirst().orElseThrow();
            assertTrue(messages().contains("New review recommendation in \"IN15 Course\": \"First\". " + remedial.reason()));
            replay(event); assertEquals(2, notificationCount());
            int eventCount = delivered.size();
            UUID next = start(quiz); attempts.submit(course, quiz, next, answers(false, q1, q2, q3, q4));
            assertEquals(eventCount+1, delivered.size(), "unchanged recommendation inserts nothing and publishes no event");
            assertEquals(3, notificationCount(), "only the new attempt result adds a row");
        }

        @ParameterizedTest @ValueSource(strings={"single", "aggregate"})
        void ct29ActualSkipRunUsesTheLowestInsertedUuidAndApprovedWording(String shape) {
            UUID[] questions = shape.equals("single") ? new UUID[]{q1,q2} : new UUID[]{q1,q2,q3,q4};
            UUID quiz = quiz("practice", questions); UUID attempt = start(quiz);
            attempts.submit(course, quiz, attempt, answers(true, questions));
            RecommendationCreatedEvent event = delivered.stream().filter(RecommendationCreatedEvent.class::isInstance)
                    .map(RecommendationCreatedEvent.class::cast).findFirst().orElseThrow();
            var skips = event.recommendations().stream().filter(row -> row.type().equals("skip")).toList();
            assertEquals(shape.equals("single") ? 1 : 2, skips.size());
            UUID lowest = skips.stream().map(row -> row.recommendationId()).min(java.util.Comparator.comparing(UUID::toString)).orElseThrow();
            assertEquals(1, count("SELECT count(*) FROM notifications WHERE id=?", NotificationService.derivedId("test-out", lowest.toString())));
            assertTrue(messages().contains(shape.equals("single") ? "You tested out of the lesson \"First\" in \"IN15 Course\"."
                    : "You tested out of 2 lessons in \"IN15 Course\"."));
            assertEquals(2, notificationCount(), "continue never notifies; one result and one aggregate skip");
            replay(event); assertEquals(2, notificationCount());
        }
    }
    /** IN12 / B7-O11: real owning reads, one physical snapshot and runtime SELECT ceiling. */
    @Nested
    class MetricsReporting {
        @Autowired com.codemastery.modules.admin.application.reporting.PlatformMetricsService metrics;
        @MockitoSpyBean com.codemastery.modules.course.application.service.EnrollmentService enrollmentReads;
        @MockitoSpyBean com.codemastery.modules.assessment.application.service.AttemptService outcomeReads;
        @MockitoSpyBean com.codemastery.modules.adaptive.application.mastery.MasteryQueryService masteryReads;

        private final String tag = "in12-" + UUID.randomUUID();
        private final List<UUID> courses = new ArrayList<>();
        private final List<UUID> learners = new ArrayList<>();
        private final List<UUID> skills = new ArrayList<>();
        private UUID course, empty, noLessons, chapter, lesson, practice, test;
        private final List<String> snapshots = new ArrayList<>();

        @BeforeEach void metricsFixtures() {
            UUID owner = user("instructor", "IN12 Owner");
            for (int i = 0; i < 7; i++) learners.add(user("learner", "IN12 Learner " + i));
            empty = course(owner, "A", "hidden");
            course = course(owner, "B", "hidden");
            noLessons = course(owner, "C", "published");
            chapter = UUID.randomUUID(); lesson = UUID.randomUUID();
            jdbc.update("INSERT INTO chapters(id,course_id,title,position) VALUES (?,?,'Chapter',1)", chapter, course);
            jdbc.update("INSERT INTO lessons(id,chapter_id,title,content_markdown,position,publication_status) "
                    + "VALUES (?,?,'Required','Body',1,'published')", lesson, chapter);
            for (int i = 0; i < 7; i++) {
                UUID enrollment = UUID.randomUUID();
                jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status) VALUES (?,?,?,?)",
                        enrollment, learners.get(i), course, i == 6 ? "left" : i == 1 ? "completed" : "active");
                // Actual CT22 completion intentionally disagrees with the stored completed status.
                if (i == 0 || i == 2 || i == 6) jdbc.update(
                        "INSERT INTO lesson_progress(id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES (?,?,?,true,false)",
                        UUID.randomUUID(), enrollment, lesson);
            }
            jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status) VALUES (?,?,?,'completed')",
                    UUID.randomUUID(), learners.getFirst(), noLessons);
            for (String name : List.of("Alpha", "beta")) {
                UUID skill = UUID.randomUUID(); skills.add(skill);
                jdbc.update("INSERT INTO skills(id,course_id,name) VALUES (?,?,?)", skill, course, name);
            }
            for (int i = 0; i < 4; i++) jdbc.update(
                    "INSERT INTO learner_skill_masteries(id,user_id,skill_id,state) VALUES (?,?,?,?)",
                    UUID.randomUUID(), learners.get(i), skills.getFirst(), List.of("learning", "mastered", "weak", "unknown").get(i));
            jdbc.update("INSERT INTO learner_skill_masteries(id,user_id,skill_id,state) VALUES (?,?,?,'mastered')",
                    UUID.randomUUID(), learners.get(6), skills.getFirst());
            practice = quiz("practice"); test = quiz("test"); UUID diagnostic = quiz("diagnostic");
            attempt(learners.get(0), practice, 1, 10, 30, "33.33");
            attempt(learners.get(0), practice, 2, 0, 30, "100.00"); // started_at wins before attempt_number
            attempt(learners.get(0), practice, 3, 40, null, null); // unsubmitted never wins
            attempt(learners.get(1), practice, 1, 0, 20, "100.00");
            attempt(learners.get(1), practice, 2, 0, 20, "0.00"); // attempt_number breaks the remaining tie
            attempt(learners.get(2), test, 1, 0, 20, "33.33");
            attempt(learners.get(3), test, 1, 0, 20, "0.00");
            attempt(learners.get(0), diagnostic, 1, 0, 20, "100.00");
            attempt(learners.get(6), practice, 1, 0, 20, "100.00");
            signIn(admin, Role.ADMIN);
        }

        @AfterEach void removeMetricsFixtures() {
            org.mockito.Mockito.reset(target(enrollmentReads), target(outcomeReads), target(masteryReads));
            cleanupSharedPostgresql(() -> {
                for (UUID id : courses) {
                    jdbc.update("DELETE FROM learner_skill_masteries WHERE skill_id IN (SELECT id FROM skills WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM attempts WHERE quiz_id IN (SELECT id FROM quizzes WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM quizzes WHERE course_id=?", id);
                    jdbc.update("DELETE FROM skills WHERE course_id=?", id);
                    jdbc.update("DELETE FROM lesson_progress WHERE enrollment_id IN (SELECT id FROM enrollments WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM enrollments WHERE course_id=?", id);
                    jdbc.update("DELETE FROM lessons WHERE chapter_id IN (SELECT id FROM chapters WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM chapters WHERE course_id=?", id);
                    jdbc.update("DELETE FROM courses WHERE id=?", id);
                }
                jdbc.update("DELETE FROM users WHERE email LIKE ?", tag + "-%@example.test");
            });
        }

        private <T> T target(T bean) { return AopTestUtils.getUltimateTargetObject(bean); }

        private UUID course(UUID owner, String suffix, String state) {
            UUID id = UUID.randomUUID(); courses.add(id);
            jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled) "
                    + "VALUES (?,?,?,'IN12 fixture',?,false)", id, owner, tag + " " + suffix, state);
            return id;
        }
        private UUID quiz(String kind) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO quizzes(id,course_id,title,kind,time_limit_seconds,publication_status) "
                    + "VALUES (?,?,'Hidden quiz',?,60,'hidden')", id, course, kind);
            return id;
        }
        private void attempt(UUID learner, UUID quiz, int number, int started, Integer submitted, String score) {
            var base = java.time.OffsetDateTime.parse("2026-11-15T00:00:00Z");
            jdbc.update("INSERT INTO attempts(id,user_id,quiz_id,attempt_number,started_at,expires_at,submitted_at,score_percentage) "
                    + "VALUES (?,?,?,?,?,?,?,?)", UUID.randomUUID(), learner, quiz, number, base.plusSeconds(started),
                    base.plusSeconds(started + 60), submitted == null ? null : base.plusSeconds(submitted),
                    score == null ? null : new java.math.BigDecimal(score));
        }
        private void snapshotWitness() {
            assertTrue(TransactionSynchronizationManager.isActualTransactionActive());
            assertTrue(TransactionSynchronizationManager.isCurrentTransactionReadOnly());
            assertEquals("repeatable read", jdbc.queryForObject("SHOW transaction_isolation", String.class));
            assertEquals("on", jdbc.queryForObject("SHOW transaction_read_only", String.class));
            String physical = jdbc.queryForObject("SELECT pg_backend_pid()::text || '/' || pg_current_snapshot()::text", String.class);
            assertEquals(physical, entityManager.createNativeQuery(
                    "SELECT pg_backend_pid()::text || '/' || pg_current_snapshot()::text", String.class).getSingleResult(),
                    "JPA and JDBC must use the same PostgreSQL connection and snapshot");
            snapshots.add(physical);
        }
        private com.codemastery.modules.admin.application.reporting.PlatformMetricsService.CourseMetricsView row(boolean detail) {
            return detail ? metrics.readCourseMetrics(course).course() : metrics.listCourseMetrics(0, 100).content().stream()
                    .filter(r -> r.courseId().equals(course)).findFirst().orElseThrow();
        }
        private void expectedInitial(com.codemastery.modules.admin.application.reporting.PlatformMetricsService.CourseMetricsView row) {
            assertEquals("hidden", row.publicationStatus());
            assertEquals(5, row.activeEnrollments()); assertEquals(1, row.completedEnrollments());
            assertEquals(1, row.leftEnrollments()); assertEquals(6, row.joinedLearners());
            assertEquals(2, row.completedLearners()); assertEquals(33, row.completionRatePercent());
            assertEquals(4, row.scoredLearnerQuizPairs());
            assertEquals(new java.math.BigDecimal("16.67"), row.averageQuizScore());
        }

        @Test void bothEntrypointsUseRealOwnerAggregatesExactPopulationsAndOrderedPages() {
            var page = metrics.listCourseMetrics(0, 2);
            assertEquals(3, page.totalElements()); assertEquals(2, page.totalPages());
            assertEquals(List.of(empty, course), page.content().stream().map(r -> r.courseId()).toList());
            expectedInitial(page.content().get(1));
            var detail = metrics.readCourseMetrics(course);
            assertEquals(page.content().get(1), detail.course());
            assertEquals(List.of("Alpha", "beta"), detail.masteryDistribution().stream().map(r -> r.skillName()).toList());
            var first = detail.masteryDistribution().getFirst();
            assertEquals(3, first.unknown()); assertEquals(1, first.learning());
            assertEquals(1, first.mastered()); assertEquals(1, first.weak());
            assertEquals(6, detail.masteryDistribution().get(1).unknown());
            var zero = metrics.readCourseMetrics(empty);
            assertEquals(0, zero.course().joinedLearners()); assertEquals(0, zero.course().completedLearners());
            assertEquals(null, zero.course().completionRatePercent()); assertEquals(null, zero.course().averageQuizScore());
            assertTrue(zero.masteryDistribution().isEmpty());
            var noLesson = metrics.readCourseMetrics(noLessons);
            assertEquals(1, noLesson.course().joinedLearners()); assertEquals(0, noLesson.course().completedLearners());
            assertEquals(0, noLesson.course().completionRatePercent());
            assertEquals(List.of(noLessons), metrics.listCourseMetrics(1, 2).content().stream().map(r -> r.courseId()).toList());
            assertTrue(metrics.listCourseMetrics(Integer.MAX_VALUE, 100).content().isEmpty());
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void onePhysicalSnapshotSurvivesAConcurrentCommittedChange(boolean detail) throws Exception {
            var read = new CountDownLatch(1); var committed = new CountDownLatch(1);
            var once = new AtomicBoolean();
            var pool = boundedWorkers(java.util.concurrent.Executors.newSingleThreadExecutor());
            try (pool) {
                var writer = pool.submit(() -> {
                    assertTrue(read.await(10, TimeUnit.SECONDS));
                    writable().executeWithoutResult(tx -> {
                        jdbc.update("UPDATE enrollments SET status='left' WHERE course_id=? AND user_id=?", course, learners.get(3));
                        jdbc.update("UPDATE attempts SET score_percentage=66.66 WHERE quiz_id=? AND user_id=? AND attempt_number=1", practice, learners.getFirst());
                        jdbc.update("UPDATE learner_skill_masteries SET state='mastered' WHERE skill_id=? AND user_id=?", skills.getFirst(), learners.getFirst());
                    });
                    committed.countDown(); return null;
                });
                org.mockito.stubbing.Answer<Object> boundary = invocation -> {
                    snapshotWitness(); Object result = invocation.callRealMethod();
                    if (once.compareAndSet(false, true)) {
                        read.countDown(); assertTrue(committed.await(10, TimeUnit.SECONDS));
                    }
                    return result;
                };
                if (detail) doAnswer(boundary).when(target(enrollmentReads)).readEnrollmentMetrics(course);
                else doAnswer(boundary).when(target(enrollmentReads)).readEnrollmentMetrics(0, 100);
                doAnswer(invocation -> { snapshotWitness(); return invocation.callRealMethod(); })
                        .when(target(outcomeReads)).readQuizOutcome(any(), any());
                doAnswer(invocation -> { snapshotWitness(); return invocation.callRealMethod(); })
                        .when(target(masteryReads)).readMasteryDistribution(any(), any());
                if (detail) {
                    var old = metrics.readCourseMetrics(course); expectedInitial(old.course());
                    assertEquals(1, old.masteryDistribution().getFirst().mastered());
                } else expectedInitial(row(false));
                writer.get(10, TimeUnit.SECONDS);
                assertTrue(snapshots.size() >= 2);
                assertEquals(1, Set.copyOf(snapshots).size(), "all owner reads must share the physical JDBC/JPA snapshot");
                org.mockito.Mockito.reset(target(enrollmentReads), target(outcomeReads), target(masteryReads));
                var next = metrics.readCourseMetrics(course);
                assertEquals(5, next.course().joinedLearners()); assertEquals(2, next.course().leftEnrollments());
                assertEquals(3, next.course().scoredLearnerQuizPairs());
                assertEquals(new java.math.BigDecimal("33.33"), next.course().averageQuizScore());
                assertEquals(2, next.masteryDistribution().getFirst().mastered());
            } finally { read.countDown(); committed.countDown(); }
        }

        @Test void programmaticSnapshotAlsoProtectsDirectEntrypointsAndRejectsIncompatibleOuterTransactions() {
            // The service owns transaction setup after admission, including without an Admin AOP proxy.
            var direct = target(metrics);
            expectedInitial(direct.readCourseMetrics(course).course());
            expectedInitial(direct.listCourseMetrics(0, 100).content().stream()
                    .filter(row -> row.courseId().equals(course)).findFirst().orElseThrow());
            org.mockito.Mockito.clearInvocations(target(enrollmentReads), target(outcomeReads), target(masteryReads));
            for (int isolation : List.of(org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED,
                    org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ,
                    org.springframework.transaction.TransactionDefinition.ISOLATION_SERIALIZABLE)) {
                for (boolean readOnly : List.of(false, true)) {
                    if (readOnly && isolation == org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ) continue;
                    var outer = new TransactionTemplate(transactionManager);
                    outer.setReadOnly(readOnly); outer.setIsolationLevel(isolation);
                    for (Runnable operation : List.<Runnable>of(() -> direct.readCourseMetrics(course),
                            () -> direct.listCourseMetrics(0, 100),
                            () -> direct.listCourseMetrics(Integer.MAX_VALUE, 100),
                            () -> direct.readCourseMetrics(UUID.randomUUID()))) {
                        outer.executeWithoutResult(tx -> {
                            var resources = TransactionSynchronizationManager.getResourceMap();
                            var failure = assertThrows(IllegalStateException.class, operation::run);
                            assertEquals("Reporting requires a read-only REPEATABLE READ snapshot", failure.getMessage());
                            assertFalse(tx.isRollbackOnly()); assertFalse(tx.isCompleted());
                            assertEquals(resources, TransactionSynchronizationManager.getResourceMap());
                        });
                        assertReportingResourcesReleased();
                    }
                }
            }
            org.mockito.Mockito.verifyNoInteractions(target(enrollmentReads), target(outcomeReads), target(masteryReads));
        }

        private void assertReportingResourcesReleased() {
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            assertFalse(TransactionSynchronizationManager.isSynchronizationActive());
            assertTrue(TransactionSynchronizationManager.getResourceMap().isEmpty());
            assertEquals(0, ((com.zaxxer.hikari.HikariDataSource) dataSource).getHikariPoolMXBean().getActiveConnections());
        }

        @Test void compatibleOuterTransactionRetainsItsPhysicalSnapshotAndCompletionOwnership() throws Exception {
            var read = new TransactionTemplate(transactionManager); read.setReadOnly(true);
            read.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
            var completions = new ArrayList<Integer>();
            try (var pool = boundedWorkers(java.util.concurrent.Executors.newSingleThreadExecutor())) {
                read.executeWithoutResult(tx -> {
                    snapshotWitness();
                    var resources = TransactionSynchronizationManager.getResourceMap();
                    TransactionSynchronizationManager.registerSynchronization(new org.springframework.transaction.support.TransactionSynchronization() {
                        @Override public void afterCompletion(int status) { completions.add(status); }
                    });
                    var writer = pool.submit(() -> writable().executeWithoutResult(write ->
                            jdbc.update("UPDATE attempts SET score_percentage=66.66 WHERE quiz_id=? AND user_id=? AND attempt_number=1",
                                    practice, learners.getFirst())));
                    try { writer.get(10, TimeUnit.SECONDS); }
                    catch (Exception failure) { throw new AssertionError("Concurrent writer did not commit", failure); }
                    doAnswer(invocation -> { snapshotWitness(); return invocation.callRealMethod(); })
                            .when(target(enrollmentReads)).readEnrollmentMetrics(any(UUID.class));
                    doAnswer(invocation -> { snapshotWitness(); return invocation.callRealMethod(); })
                            .when(target(enrollmentReads)).readEnrollmentMetrics(0, 100);
                    doAnswer(invocation -> { snapshotWitness(); return invocation.callRealMethod(); })
                            .when(target(outcomeReads)).readQuizOutcome(any(), any());
                    doAnswer(invocation -> { snapshotWitness(); return invocation.callRealMethod(); })
                            .when(target(masteryReads)).readMasteryDistribution(any(), any());
                    expectedInitial(row(false)); expectedInitial(row(true));
                    assertTrue(metrics.listCourseMetrics(Integer.MAX_VALUE, 100).content().isEmpty());
                    snapshotWitness();
                    assertEquals(1, Set.copyOf(snapshots).size(), "caller and every owner retain the pre-commit physical snapshot");
                    assertEquals(resources.keySet(), TransactionSynchronizationManager.getResourceMap().keySet());
                    resources.forEach((key, value) -> assertSame(value, TransactionSynchronizationManager.getResource(key)));
                    assertTrue(completions.isEmpty()); assertFalse(tx.isCompleted()); assertFalse(tx.isRollbackOnly());
                });
            }
            assertEquals(List.of(org.springframework.transaction.support.TransactionSynchronization.STATUS_COMMITTED), completions);
            assertReportingResourcesReleased();
            assertEquals(new java.math.BigDecimal("25.00"), metrics.readCourseMetrics(course).course().averageQuizScore());
            assertReportingResourcesReleased();
        }

        @Test void missingCourseMarksTheCompatibleCallerForRollbackWithoutCompletingIt() {
            var read = new TransactionTemplate(transactionManager); read.setReadOnly(true);
            read.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
            assertThrows(org.springframework.transaction.UnexpectedRollbackException.class, () -> read.executeWithoutResult(tx -> {
                var resources = TransactionSynchronizationManager.getResourceMap();
                assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class,
                        () -> metrics.readCourseMetrics(UUID.randomUUID()));
                assertTrue(tx.isRollbackOnly()); assertFalse(tx.isCompleted());
                resources.forEach((key, value) -> assertSame(value, TransactionSynchronizationManager.getResource(key)));
            }));
            assertReportingResourcesReleased();
        }

        @ParameterizedTest @ValueSource(strings = {"list", "detail", "empty", "missing", "owner-failure", "completion-failure", "outer-owner-failure"})
        void reportingCompletionAndFailuresReleaseOnlyOwnedResources(String operation) {
            var completions = new ArrayList<Integer>();
            var failure = new IllegalStateException("Synthetic reporting lifecycle failure");
            var once = new AtomicBoolean();
            org.mockito.stubbing.Answer<Object> boundary = invocation -> {
                snapshotWitness();
                if (once.compareAndSet(false, true)) {
                    TransactionSynchronizationManager.registerSynchronization(new org.springframework.transaction.support.TransactionSynchronization() {
                        @Override public void beforeCommit(boolean readOnly) {
                            if (operation.equals("completion-failure")) throw failure;
                        }
                        @Override public void afterCompletion(int status) { completions.add(status); }
                    });
                }
                if (operation.endsWith("owner-failure")) throw failure;
                return invocation.callRealMethod();
            };
            doAnswer(boundary).when(target(enrollmentReads)).readEnrollmentMetrics(any(UUID.class));
            doAnswer(boundary).when(target(enrollmentReads)).readEnrollmentMetrics(org.mockito.ArgumentMatchers.anyInt(), org.mockito.ArgumentMatchers.anyInt());
            if (operation.equals("outer-owner-failure")) {
                var read = new TransactionTemplate(transactionManager); read.setReadOnly(true);
                read.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
                assertThrows(org.springframework.transaction.UnexpectedRollbackException.class, () -> read.executeWithoutResult(tx -> {
                    var resources = TransactionSynchronizationManager.getResourceMap();
                    assertSame(failure, assertThrows(IllegalStateException.class, () -> metrics.readCourseMetrics(course)));
                    assertTrue(tx.isRollbackOnly()); assertFalse(tx.isCompleted()); assertTrue(completions.isEmpty());
                    resources.forEach((key, value) -> assertSame(value, TransactionSynchronizationManager.getResource(key)));
                }));
            } else if (operation.endsWith("failure")) {
                assertSame(failure, assertThrows(IllegalStateException.class, () -> metrics.readCourseMetrics(course)));
            } else if (operation.equals("missing")) {
                assertThrows(com.codemastery.common.exception.ResourceNotFoundException.class,
                        () -> metrics.readCourseMetrics(UUID.randomUUID()));
            } else if (operation.equals("empty")) {
                assertTrue(metrics.listCourseMetrics(Integer.MAX_VALUE, 100).content().isEmpty());
            } else expectedInitial(row(operation.equals("detail")));
            boolean rolledBack = operation.equals("missing") || operation.endsWith("failure");
            assertEquals(List.of(rolledBack ? org.springframework.transaction.support.TransactionSynchronization.STATUS_ROLLED_BACK
                    : org.springframework.transaction.support.TransactionSynchronization.STATUS_COMMITTED), completions);
            assertReportingResourcesReleased();
        }

        private Set<UUID> largePopulation() {
            // A valid Course cohort above pgjdbc's 65,535 extended-query parameter capacity.
            jdbc.update("INSERT INTO users(id,email,password_hash,display_name,role,account_status) "
                    + "SELECT md5(? || n)::uuid, ? || '-' || n || '@example.test','fixture','Large learner','learner','active' "
                    + "FROM generate_series(1,65536) n", tag, tag);
            jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status) "
                    + "SELECT md5(? || '-enrollment-' || n)::uuid, md5(? || n)::uuid, ?, 'active' FROM generate_series(1,65536) n", tag, tag, course);
            UUID tailA = jdbc.queryForObject("SELECT md5(?)::uuid", UUID.class, tag + "65535");
            UUID tailB = jdbc.queryForObject("SELECT md5(?)::uuid", UUID.class, tag + "65536");
            attempt(tailA, practice, 1, 0, 20, "33.33");
            attempt(tailB, test, 1, 0, 20, "0.00");
            jdbc.update("INSERT INTO learner_skill_masteries(id,user_id,skill_id,state) VALUES (?,?,?,'mastered'),(?,?,?,'weak')",
                    UUID.randomUUID(), tailA, skills.getFirst(), UUID.randomUUID(), tailB, skills.getFirst());
            var read = new TransactionTemplate(transactionManager); read.setReadOnly(true);
            read.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
            return read.execute(tx -> enrollmentReads.readEnrollmentMetrics(course).orElseThrow().joinedLearnerIds());
        }
        @Test void largeJoinedCohortRetainsEveryScoredPairAndExactRounding() {
            Set<UUID> population = largePopulation();
            Set<UUID> expected = new java.util.HashSet<>(jdbc.queryForList(
                    "SELECT md5(? || n)::uuid FROM generate_series(1,65536) n", UUID.class, tag));
            expected.addAll(learners.subList(0, 6));
            assertEquals(expected, population, "every joined learner, with no left learner or foreign ID");
            var detail = metrics.readCourseMetrics(course);
            assertEquals(65542, detail.course().joinedLearners());
            assertEquals(6, detail.course().scoredLearnerQuizPairs());
            assertEquals(new java.math.BigDecimal("16.67"), detail.course().averageQuizScore());
            assertLargeDistribution(detail.masteryDistribution());
        }
        @Test void adaptiveBulkReadAlsoSupportsALargeValidPopulation() {
            Set<UUID> population = largePopulation();
            var read = new TransactionTemplate(transactionManager); read.setReadOnly(true);
            read.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
            var distribution = read.execute(tx -> masteryReads.readMasteryDistribution(course, population));
            assertLargeDistribution(distribution.stream().map(count ->
                    new com.codemastery.modules.admin.application.reporting.PlatformMetricsService.SkillMasteryView(
                            count.skillId(), count.skillName(), count.unknown(), count.learning(), count.mastered(), count.weak()))
                    .toList());
        }

        private void assertLargeDistribution(
                List<com.codemastery.modules.admin.application.reporting.PlatformMetricsService.SkillMasteryView> distribution) {
            assertEquals(List.of(
                    new com.codemastery.modules.admin.application.reporting.PlatformMetricsService.SkillMasteryView(
                            skills.getFirst(), "Alpha", 65537, 1, 2, 2),
                    new com.codemastery.modules.admin.application.reporting.PlatformMetricsService.SkillMasteryView(
                            skills.get(1), "beta", 65542, 0, 0, 0)), distribution);
        }

        @Test void executableRuntimeMatrixPermitsBothMetricsReadsWithoutAnyNewGrant() throws Exception {
            String role = "in12_" + UUID.randomUUID().toString().replace("-", "");
            boolean created = false;
            try {
                jdbc.execute("CREATE ROLE " + role + " NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT");
                created = true;
                jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
                String deployment = java.nio.file.Files.readString(java.nio.file.Path.of("..", "infrastructure", "vm", "deploy.sh"));
                String matrix = deployment.split("RUNTIME_PRIVILEGE_MATRIX='\\n", 2)[1].split("\\n'", 2)[0];
                for (String line : matrix.split("\\n")) {
                    String[] fields = line.trim().split("\\s+");
                    if (!fields[1].equals("-")) jdbc.execute("GRANT " + fields[1] + " ON public." + fields[0] + " TO " + role);
                    if (!fields[2].equals("-")) for (String columns : fields[2].split("\\+"))
                        jdbc.execute("GRANT " + columns + " ON public." + fields[0] + " TO " + role);
                }
                var read = new TransactionTemplate(transactionManager); read.setReadOnly(true);
                read.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
                read.executeWithoutResult(tx -> {
                    jdbc.execute("SET LOCAL ROLE " + role);
                    assertEquals(role, jdbc.queryForObject("SELECT current_user", String.class));
                    expectedInitial(row(false)); expectedInitial(row(true));
                    assertEquals(2, metrics.readCourseMetrics(course).masteryDistribution().size());
                });
            } finally {
                if (created) cleanupSharedPostgresql(() -> jdbc.execute("DROP OWNED BY " + role),
                        () -> jdbc.execute("DROP ROLE " + role));
            }
        }
    }

    /** Independent CT13 SQL over committed rows; shared only with the attested actual-seed test. */
    static final class MetricsSqlOracle {
        private final JdbcTemplate jdbc;
        MetricsSqlOracle(JdbcTemplate jdbc) { this.jdbc = jdbc; }
        private record Oracle(long active, long completed, long left, long joined, long completedLearners,
                              Integer rate, long pairs, java.math.BigDecimal average,
                              List<com.codemastery.modules.admin.application.reporting.PlatformMetricsService
                                      .SkillMasteryView> skills) {}

        private long scalar(String sql, UUID course) {
            return jdbc.queryForObject(sql, Long.class, course);
        }

        /** CT13 expectations from committed rows, without production aggregation methods or repositories. */
        Oracle read(UUID course) {
            long active = scalar("SELECT count(*) FROM enrollments WHERE course_id=? AND status='active'", course);
            long completed = scalar("SELECT count(*) FROM enrollments WHERE course_id=? AND status='completed'", course);
            long left = scalar("SELECT count(*) FROM enrollments WHERE course_id=? AND status='left'", course);
            long joined = scalar("SELECT count(*) FROM enrollments WHERE course_id=? AND status IN ('active','completed')", course);
            // R = currently published Lessons; a joined learner is complete when R > 0 and every Lesson of R is done.
            long completedLearners = scalar("SELECT count(*) FROM enrollments e WHERE e.course_id=? "
                    + "AND e.status IN ('active','completed') "
                    + "AND EXISTS (SELECT 1 FROM lessons l JOIN chapters c ON c.id=l.chapter_id "
                    + "            WHERE c.course_id=e.course_id AND l.publication_status='published') "
                    + "AND NOT EXISTS (SELECT 1 FROM lessons l JOIN chapters c ON c.id=l.chapter_id "
                    + "                WHERE c.course_id=e.course_id AND l.publication_status='published' "
                    + "                AND NOT EXISTS (SELECT 1 FROM lesson_progress p "
                    + "                                WHERE p.enrollment_id=e.id AND p.lesson_id=l.id AND p.completed))", course);
            Integer rate = jdbc.queryForObject("SELECT CASE WHEN ?::bigint = 0 THEN NULL "
                    + "ELSE floor(100.0 * ?::bigint / ?::bigint)::int END", Integer.class, joined, completedLearners, joined);
            // One latest submitted attempt per (joined learner, practice/test Quiz) by the ADR005 tuple; Quiz id is
            // constant inside a pair, so the order is (submitted_at, started_at, attempt_number) descending.
            var quiz = jdbc.queryForObject("WITH latest AS (SELECT DISTINCT ON (a.user_id, a.quiz_id) a.score_percentage "
                    + "FROM attempts a JOIN quizzes q ON q.id=a.quiz_id "
                    + "JOIN enrollments e ON e.user_id=a.user_id AND e.course_id=q.course_id AND e.status IN ('active','completed') "
                    + "WHERE q.course_id=? AND q.kind IN ('practice','test') AND a.submitted_at IS NOT NULL "
                    + "ORDER BY a.user_id, a.quiz_id, a.submitted_at DESC, a.started_at DESC, a.attempt_number DESC) "
                    + "SELECT count(*), round(avg(score_percentage)::numeric, 2) FROM latest",
                    (row, index) -> new Object[] {row.getLong(1), row.getBigDecimal(2)}, course);
            var skills = jdbc.query("SELECT s.id, s.name, "
                    + "count(e.id) FILTER (WHERE m.state IS NULL OR m.state='unknown'), "
                    + "count(*) FILTER (WHERE m.state='learning'), "
                    + "count(*) FILTER (WHERE m.state='mastered'), "
                    + "count(*) FILTER (WHERE m.state='weak') "
                    + "FROM skills s LEFT JOIN enrollments e ON e.course_id=s.course_id AND e.status IN ('active','completed') "
                    + "LEFT JOIN learner_skill_masteries m ON m.skill_id=s.id AND m.user_id=e.user_id "
                    + "WHERE s.course_id=? GROUP BY s.id, s.name",
                    (row, index) -> new com.codemastery.modules.admin.application.reporting.PlatformMetricsService
                            .SkillMasteryView(row.getObject(1, UUID.class), row.getString(2), row.getLong(3),
                            row.getLong(4), row.getLong(5), row.getLong(6)), course);
            return new Oracle(active, completed, left, joined, completedLearners, rate, (Long) quiz[0],
                    (java.math.BigDecimal) quiz[1], skills.stream().sorted(java.util.Comparator
                            .comparing(com.codemastery.modules.admin.application.reporting.PlatformMetricsService.SkillMasteryView::skillName)
                            .thenComparing(row -> row.skillId().toString())).toList());
        }

        void assertMatches(com.codemastery.modules.admin.application.reporting.PlatformMetricsService metrics, UUID course) {
            Oracle expected = read(course);
            var row = metrics.listCourseMetrics(0, 100).content().stream()
                    .filter(value -> value.courseId().equals(course)).findFirst().orElseThrow();
            var detail = metrics.readCourseMetrics(course);
            assertEquals(row, detail.course(), "the list row and the detail row are the same figures");
            assertEquals(expected.active(), row.activeEnrollments());
            assertEquals(expected.completed(), row.completedEnrollments());
            assertEquals(expected.left(), row.leftEnrollments());
            assertEquals(expected.joined(), row.joinedLearners());
            assertEquals(expected.completedLearners(), row.completedLearners());
            assertEquals(expected.rate(), row.completionRatePercent());
            assertEquals(expected.pairs(), row.scoredLearnerQuizPairs());
            if (expected.average() == null) {
                org.junit.jupiter.api.Assertions.assertNull(row.averageQuizScore());
            } else {
                assertEquals(0, expected.average().compareTo(row.averageQuizScore()),
                        "average " + row.averageQuizScore() + " must equal the oracle " + expected.average());
            }
            assertEquals(expected.skills(), detail.masteryDistribution());
        }

    }

    /**
     * QA06.metrics / B7-O11: every figure of {@code PlatformMetricsService} must equal a value that this class
     * computes on its own with PostgreSQL queries over committed rows. The oracle never calls a module service
     * or repository and never repeats the production code: it re-states ADR012 section 13.1 (CT13.metrics) and
     * ADR005 section 6.1's latest-attempt tuple (submitted_at, started_at, quiz_id, attempt_number) in SQL.
     *
     * <p>The data is <em>shaped like</em> the {@code final-v1} dataset (README: one active Enrollment per
     * profile Learner in a Course with twenty skills, no attempts, no mastery rows, no progress), plus a second
     * Course with deliberate activity. Actual {@code final-v1} loading and metrics reads are verified separately in
     * {@code SampleDataSeedIntegrationTest}, using its attested disposable-target procedure. Hand-computed values are asserted
     * next to the oracle so that a wrong oracle cannot pass silently.
     */
    @Nested
    class SeededDatasetMetricsOracle {
        private static final java.time.OffsetDateTime T0 = java.time.OffsetDateTime.parse("2026-11-15T00:00:00Z");
        /** Stored Enrollment status of learners a..h of the activity Course. */
        private static final String[] STATUS = {"active", "completed", "active", "active", "active", "left",
                "completed", "active"};

        @Autowired com.codemastery.modules.admin.application.reporting.PlatformMetricsService metrics;

        private final String tag = "qa06-" + UUID.randomUUID();
        private final List<UUID> courses = new ArrayList<>();
        private UUID baseline, activity, control;
        private final UUID[] enrollment = new UUID[8];



        @BeforeEach void qa06Fixtures() {
            UUID owner = user("instructor", "QA06 Owner");

            // Baseline: shaped like final-v1 (three profile Learners, one active Enrollment each, twenty skills).
            baseline = insertCourse(owner, "1 baseline", "published");
            UUID baselineChapter = insertChapter(baseline);
            insertLesson(baselineChapter, 1, "published");
            insertLesson(baselineChapter, 2, "published");
            for (int i = 1; i <= 20; i++) insertSkill(baseline, "S%02d".formatted(i));
            for (int i = 1; i <= 3; i++) enroll(user("learner", "QA06 Profile " + i), baseline, "active");

            // Activity: published Course with a hidden Lesson, every Enrollment status and quiz tie-break shape.
            activity = insertCourse(owner, "2 activity", "published");
            UUID chapter = insertChapter(activity);
            UUID lesson1 = insertLesson(chapter, 1, "published");
            UUID lesson2 = insertLesson(chapter, 2, "published");
            UUID lesson3 = insertLesson(chapter, 3, "hidden");
            UUID s1 = insertSkill(activity, "S01");
            UUID s2 = insertSkill(activity, "S02");
            insertSkill(activity, "S03");
            UUID[] learner = new UUID[8];
            for (int i = 0; i < 8; i++) {
                learner[i] = user("learner", "QA06 Learner " + (char) ('a' + i));
                enrollment[i] = enroll(learner[i], activity, STATUS[i]);
            }
            UUID outsider = user("learner", "QA06 Outsider");

            // Only the two published Lessons decide completion; the hidden Lesson never counts.
            progress(enrollment[0], lesson1); progress(enrollment[0], lesson2);                 // a: complete
            progress(enrollment[1], lesson1);                                                   // b: stored completed, not complete
            progress(enrollment[2], lesson1); progress(enrollment[2], lesson2); progress(enrollment[2], lesson3); // c: complete
            progress(enrollment[3], lesson3);                                                   // d: no completed published Lesson
            for (UUID required : List.of(lesson1, lesson2)) jdbc.update(
                    "INSERT INTO lesson_progress(id,enrollment_id,lesson_id,completed,mastery_skipped) VALUES(?,?,?,false,false)",
                    UUID.randomUUID(), enrollment[3], required); // Existing rows are not evidence of completion.
            progress(enrollment[5], lesson1); progress(enrollment[5], lesson2);                 // f: left, excluded
            progress(enrollment[6], lesson1); progress(enrollment[6], lesson2);                 // g: complete

            mastery(learner[0], s1, "learning"); mastery(learner[1], s1, "mastered");
            mastery(learner[2], s1, "weak"); mastery(learner[3], s1, "unknown");
            mastery(learner[5], s1, "mastered");   // left: excluded
            mastery(learner[6], s1, "mastered");
            mastery(outsider, s1, "mastered");     // not enrolled: excluded
            mastery(learner[0], s2, "mastered");

            UUID practice = insertQuiz(activity, "practice");
            UUID test = insertQuiz(activity, "test");
            UUID diagnostic = insertQuiz(activity, "diagnostic");
            // a/practice: equal submitted_at, started_at decides, the unsubmitted attempt never wins.
            insertAttempt(learner[0], practice, 1, 10, 30, "33.33");
            insertAttempt(learner[0], practice, 2, 0, 30, "100.00");
            insertAttempt(learner[0], practice, 3, 50, null, null);
            // b/practice: submitted_at and started_at tie, attempt_number decides.
            insertAttempt(learner[1], practice, 1, 0, 20, "100.00");
            insertAttempt(learner[1], practice, 2, 0, 20, "0.00");
            // c/practice: submitted_at must win against BOTH a later start and a larger attempt number.
            insertAttempt(learner[2], practice, 2, 5, 20, "66.67");
            insertAttempt(learner[2], practice, 1, 0, 40, "50.00");
            // d/practice: only an unsubmitted attempt, so no pair.
            insertAttempt(learner[3], practice, 1, 0, null, null);
            insertAttempt(learner[0], test, 1, 0, 20, "33.33");
            insertAttempt(learner[6], test, 1, 0, 20, "87.50");
            insertAttempt(learner[5], test, 1, 0, 20, "100.00");      // left: excluded
            insertAttempt(outsider, test, 1, 0, 20, "100.00");        // not enrolled: excluded
            insertAttempt(learner[0], diagnostic, 1, 0, 20, "100.00"); // diagnostics are excluded

            // Control: no joined learner. A learner enrolled elsewhere must not count here.
            control = insertCourse(owner, "3 control", "hidden");
            insertAttempt(learner[0], insertQuiz(control, "practice"), 1, 0, 20, "100.00");

            signIn(admin, Role.ADMIN);
        }

        @AfterEach void removeQa06Fixtures() {
            cleanupSharedPostgresql(() -> {
                for (UUID id : courses) {
                    jdbc.update("DELETE FROM learner_skill_masteries WHERE skill_id IN (SELECT id FROM skills WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM attempts WHERE quiz_id IN (SELECT id FROM quizzes WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM quizzes WHERE course_id=?", id);
                    jdbc.update("DELETE FROM skills WHERE course_id=?", id);
                    jdbc.update("DELETE FROM lesson_progress WHERE enrollment_id IN (SELECT id FROM enrollments WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM enrollments WHERE course_id=?", id);
                    jdbc.update("DELETE FROM lessons WHERE chapter_id IN (SELECT id FROM chapters WHERE course_id=?)", id);
                    jdbc.update("DELETE FROM chapters WHERE course_id=?", id);
                    jdbc.update("DELETE FROM courses WHERE id=?", id);
                }
                courses.clear();
            });
        }

        // ------------------------------------------------------------------------------------------ fixtures

        private UUID insertCourse(UUID owner, String suffix, String state) {
            UUID id = UUID.randomUUID(); courses.add(id);
            jdbc.update("INSERT INTO courses(id,instructor_id,title,description,publication_status,adaptive_enabled) "
                    + "VALUES (?,?,?,'QA06 fixture',?,false)", id, owner, tag + " " + suffix, state);
            return id;
        }
        private UUID insertChapter(UUID course) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO chapters(id,course_id,title,position) VALUES (?,?,'Chapter',1)", id, course);
            return id;
        }
        private UUID insertLesson(UUID chapter, int position, String state) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO lessons(id,chapter_id,title,content_markdown,position,publication_status) "
                    + "VALUES (?,?,?,'Body',?,?)", id, chapter, "Lesson " + position, position, state);
            return id;
        }
        private UUID insertSkill(UUID course, String name) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO skills(id,course_id,name) VALUES (?,?,?)", id, course, name);
            return id;
        }
        private UUID enroll(UUID learner, UUID course, String status) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status) VALUES (?,?,?,?)", id, learner, course, status);
            return id;
        }
        private void progress(UUID enrollmentId, UUID lesson) {
            jdbc.update("INSERT INTO lesson_progress(id,enrollment_id,lesson_id,completed,mastery_skipped) "
                    + "VALUES (?,?,?,true,false)", UUID.randomUUID(), enrollmentId, lesson);
        }
        private void mastery(UUID learner, UUID skill, String state) {
            jdbc.update("INSERT INTO learner_skill_masteries(id,user_id,skill_id,state) VALUES (?,?,?,?)",
                    UUID.randomUUID(), learner, skill, state);
        }
        private UUID insertQuiz(UUID course, String kind) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO quizzes(id,course_id,title,kind,time_limit_seconds,publication_status) "
                    + "VALUES (?,?,'QA06 quiz',?,60,'hidden')", id, course, kind);
            return id;
        }
        private void insertAttempt(UUID learner, UUID quiz, int number, int started, Integer submitted, String score) {
            jdbc.update("INSERT INTO attempts(id,user_id,quiz_id,attempt_number,started_at,expires_at,submitted_at,score_percentage) "
                    + "VALUES (?,?,?,?,?,?,?,?)", UUID.randomUUID(), learner, quiz, number, T0.plusSeconds(started),
                    T0.plusSeconds(started + 60), submitted == null ? null : T0.plusSeconds(submitted),
                    score == null ? null : new java.math.BigDecimal(score));
        }

        // ------------------------------------------------------------------------------------------ oracle

        private com.codemastery.modules.admin.application.reporting.PlatformMetricsService.CourseMetricsView listed(UUID course) {
            return metrics.listCourseMetrics(0, 100).content().stream().filter(r -> r.courseId().equals(course))
                    .findFirst().orElseThrow();
        }

        private MetricsSqlOracle.Oracle oracle(UUID course) { return new MetricsSqlOracle(jdbc).read(course); }

        private void assertMatchesOracle(UUID course) { new MetricsSqlOracle(jdbc).assertMatches(metrics, course); }

        // ------------------------------------------------------------------------------------------ cases

        @Test void seedShapedBaselineMatchesTheKnownFinalV1ShapeAndTheOracle() {
            assertMatchesOracle(baseline);
            var detail = metrics.readCourseMetrics(baseline);
            var row = detail.course();
            // Hand-computed from the dataset description: 3 active profile Learners, no activity at all.
            assertEquals(3, row.activeEnrollments()); assertEquals(0, row.completedEnrollments());
            assertEquals(0, row.leftEnrollments()); assertEquals(3, row.joinedLearners());
            assertEquals(0, row.completedLearners()); assertEquals(0, row.completionRatePercent());
            assertEquals(0, row.scoredLearnerQuizPairs());
            org.junit.jupiter.api.Assertions.assertNull(row.averageQuizScore());
            assertEquals(20, detail.masteryDistribution().size());
            for (var skill : detail.masteryDistribution()) {
                assertEquals(3, skill.unknown(), skill.skillName());
                assertEquals(0, skill.learning() + skill.mastered() + skill.weak(), skill.skillName());
            }
        }

        @Test void everyFigureOfEveryFixtureCourseEqualsTheIndependentOracleThroughBothEntrypoints() {
            for (UUID course : List.of(baseline, activity, control)) assertMatchesOracle(course);
            assertEquals(List.of(baseline, activity, control), metrics.listCourseMetrics(0, 100).content().stream()
                    .map(r -> r.courseId()).filter(courses::contains).toList(), "title order of the fixture rows");

            // Hand-computed expectations for the activity Course, written down independently of the oracle.
            var detail = metrics.readCourseMetrics(activity);
            var row = detail.course();
            assertEquals(5, row.activeEnrollments()); assertEquals(2, row.completedEnrollments());
            assertEquals(1, row.leftEnrollments()); assertEquals(7, row.joinedLearners());
            assertEquals(3, row.completedLearners());
            assertEquals(42, row.completionRatePercent(), "floor(100 x 3 / 7), not the rounded 43");
            assertEquals(5, row.scoredLearnerQuizPairs());
            assertEquals(new java.math.BigDecimal("40.83"), row.averageQuizScore());
            var first = detail.masteryDistribution().get(0);
            assertEquals("S01", first.skillName());
            assertEquals(3, first.unknown()); assertEquals(1, first.learning());
            assertEquals(2, first.mastered()); assertEquals(1, first.weak());
            var second = detail.masteryDistribution().get(1);
            assertEquals(6, second.unknown()); assertEquals(1, second.mastered());
            assertEquals(7, detail.masteryDistribution().get(2).unknown());

            var empty = metrics.readCourseMetrics(control).course();
            assertEquals(0, empty.joinedLearners());
            org.junit.jupiter.api.Assertions.assertNull(empty.completionRatePercent());
            assertEquals(0, empty.scoredLearnerQuizPairs());
            org.junit.jupiter.api.Assertions.assertNull(empty.averageQuizScore());
        }

        @ParameterizedTest @ValueSource(booleans = {false, true})
        void skillsSurviveAnEmptyJoinedPopulationWithZeroCounts(boolean leftOnly) {
            UUID skillId = insertSkill(control, "Empty population");
            if (leftOnly) {
                UUID learner = user("learner", "QA06 left-only population");
                enroll(learner, control, "left"); mastery(learner, skillId, "mastered");
            }
            assertEquals(1, oracle(control).skills().size(), "Skills exist even without joined Enrollments");
            assertMatchesOracle(control);
            var skill = metrics.readCourseMetrics(control).masteryDistribution().getFirst();
            assertEquals(List.of(0L, 0L, 0L, 0L),
                    List.of(skill.unknown(), skill.learning(), skill.mastered(), skill.weak()));
        }

        @Test void skillOrderingUsesUtf16RatherThanDatabaseCollation() {
            for (String name : List.of("Z", "a", "é", "e\u0301", "\uE000", "\uD800\uDC00")) insertSkill(baseline, name);
            assertMatchesOracle(baseline);
            assertEquals(List.of("Z", "a", "e\u0301", "é", "\uD800\uDC00", "\uE000"),
                    oracle(baseline).skills().stream().map(r -> r.skillName()).filter(n -> !n.startsWith("S")).toList());
        }

        @ParameterizedTest @ValueSource(strings = {"hidden", "published"})
        void actualCompletionIsIndependentOfCoursePublicationAndStoredStatus(String status) {
            jdbc.update("UPDATE courses SET publication_status=? WHERE id=?", status, activity);
            assertMatchesOracle(activity);
            assertEquals(3, listed(activity).completedLearners()); assertEquals(42, listed(activity).completionRatePercent());
        }

        @Test void zeroLessonCourseNeverCompletesAndMidpointRoundsHalfUpAcrossPublishedAndHiddenQuizzes() {
            UUID learner = user("learner", "QA06 zero lessons");
            enroll(learner, control, "completed");
            UUID hidden = insertQuiz(control, "practice"), published = insertQuiz(control, "test");
            jdbc.update("UPDATE quizzes SET publication_status='published' WHERE id=?", published);
            insertAttempt(learner, hidden, 1, 0, 20, "0.00");
            insertAttempt(learner, published, 1, 0, 20, "0.01");
            assertMatchesOracle(control);
            var row = listed(control);
            assertEquals(1, row.completedEnrollments()); assertEquals(0, row.completedLearners());
            assertEquals(0, row.completionRatePercent()); assertEquals(2, row.scoredLearnerQuizPairs());
            assertEquals(new java.math.BigDecimal("0.01"), row.averageQuizScore(), "0.005 must round half-up");
            jdbc.update("UPDATE courses SET publication_status='published' WHERE id=?", control);
            assertMatchesOracle(control);
            assertEquals(row.averageQuizScore(), listed(control).averageQuizScore());
        }

        @Test void independentlyOrderedSqlCoursePagesMatchBothEntrypointsIncludingEmptyPages() {
            jdbc.update("UPDATE courses SET title=? WHERE id IN (?,?)", tag + " tied", baseline, activity);
            var expected = jdbc.queryForList("SELECT id FROM courses ORDER BY title COLLATE \"C\", id", UUID.class);
            var observed = new ArrayList<UUID>();
            for (int pageNumber = 0; pageNumber < expected.size(); pageNumber++) {
                var page = metrics.listCourseMetrics(pageNumber, 1);
                assertEquals(expected.size(), page.totalElements()); assertEquals(expected.size(), page.totalPages());
                assertEquals(List.of(expected.get(pageNumber)), page.content().stream().map(r -> r.courseId()).toList());
                for (var row : page.content()) {
                    observed.add(row.courseId()); assertEquals(row, metrics.readCourseMetrics(row.courseId()).course());
                }
            }
            assertEquals(expected, observed);
            assertTrue(metrics.listCourseMetrics(expected.size(), 1).content().isEmpty());
            for (UUID course : courses) assertMatchesOracle(course);
        }

        @Test void aCommittedChangeMovesTheServiceAndTheOracleTogether() {
            assertEquals(42, listed(activity).completionRatePercent());
            assertEquals(1, jdbc.update("UPDATE enrollments SET status='left' WHERE id=?", enrollment[7]));
            assertMatchesOracle(activity);
            var row = listed(activity);
            assertEquals(6, row.joinedLearners());
            assertEquals(2, row.leftEnrollments(), "two learners have now left");
            assertEquals(50, row.completionRatePercent(), "floor(100 x 3 / 6)");
            assertNotEquals(42, row.completionRatePercent());
        }
    }
}
