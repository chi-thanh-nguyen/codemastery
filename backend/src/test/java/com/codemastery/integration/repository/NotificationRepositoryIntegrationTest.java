package com.codemastery.integration.repository;

import com.codemastery.integration.AbstractIntegrationTest;
import com.codemastery.modules.assessment.application.service.AssignmentService;
import com.codemastery.modules.assessment.domain.repository.AssignmentRepository;
import com.codemastery.modules.assessment.domain.repository.LearnerActivityRepository;
import com.codemastery.modules.interaction.application.service.NotificationService;
import com.codemastery.modules.interaction.application.service.NotificationService.NewNotification;
import com.codemastery.modules.interaction.domain.model.Notification;
import com.codemastery.modules.interaction.domain.model.NotificationDestination;
import com.codemastery.modules.interaction.domain.model.NotificationDestination.Kind;
import com.codemastery.modules.interaction.domain.model.NotificationType;
import com.codemastery.modules.interaction.domain.repository.DiscussionPostRepository;
import com.codemastery.modules.interaction.domain.repository.NotificationRepository;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.AppenderBase;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * IN07 real-PostgreSQL suite for the notification repository and service (V006; ADR012 §4).
 * Fixtures are rolled back or explicitly cleaned up for committed concurrent transactions.
 */
@DirtiesContext
class NotificationRepositoryIntegrationTest extends AbstractIntegrationTest {

    private static final String JWT_SECRET = generateEphemeralJwtSecret();
    private static final Instant T0 = Instant.parse("2026-11-25T01:00:00.123456Z");

    private static String generateEphemeralJwtSecret() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    @DynamicPropertySource
    static void registerTestProperties(DynamicPropertyRegistry registry) {
        registry.add("JWT_SECRET", () -> JWT_SECRET);
    }

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private NotificationRepository notifications;

    @Autowired
    private NotificationService service;

    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    @Test
    void bulkCreationFlushesPendingJpaParentsAndPreservesExactLargeBatchCounts() {
        inRolledBackTransaction(() -> {
            // DDL and counter are rolled back with this test; no shared trigger survives it.
            jdbc.execute("CREATE TEMP TABLE in08_insert_statements (witness integer) ON COMMIT DROP");
            jdbc.execute("CREATE FUNCTION pg_temp.in08_count_insert_statement() RETURNS trigger LANGUAGE plpgsql "
                    + "AS 'BEGIN INSERT INTO pg_temp.in08_insert_statements VALUES (1); RETURN NULL; END'");
            jdbc.execute("CREATE TRIGGER in08_insert_statement AFTER INSERT ON public.notifications "
                    + "FOR EACH STATEMENT EXECUTE FUNCTION pg_temp.in08_count_insert_statement()");
            UUID recipient=UUID.randomUUID();
            entityManager.persist(new com.codemastery.modules.auth.infrastructure.persistence.entity.UserEntity(
                    recipient,"in08-"+recipient+"@example.test","not-a-login-hash","Pending recipient","learner","active"));
            var requests=java.util.stream.IntStream.range(0,2048).mapToObj(index ->
                    new NewNotification(NotificationService.derivedId("bulk-regression",recipient.toString(),Integer.toString(index)),
                            recipient,"Bulk "+index)).collect(java.util.stream.Collectors.toCollection(java.util.ArrayList::new));
            requests.add(new NewNotification(requests.getFirst().id(),recipient,"Duplicate must not replace the first message"));
            assertEquals(2048,service.create(requests));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM pg_temp.in08_insert_statements", Integer.class),
                    "fan-out must execute exactly one INSERT statement");
            assertEquals(0,service.create(requests));
            assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM pg_temp.in08_insert_statements", Integer.class),
                    "conflict-ignore replay is also one statement");
            assertEquals(2048L,jdbc.queryForObject("SELECT count(*) FROM notifications WHERE user_id=?",Long.class,recipient));
            assertEquals("Bulk 0",jdbc.queryForObject("SELECT message FROM notifications WHERE id=?",String.class,requests.getFirst().id()));
            assertEquals(1,jdbc.queryForObject("SELECT count(DISTINCT created_at) FROM notifications WHERE user_id=?",Integer.class,recipient));
        });
    }

    @Test
    void insertIsIdempotentAndStartsUnread() {
        inRolledBackTransaction(() -> {
            UUID user = user();
            Notification row = row(UUID.randomUUID(), user, "Hello", false, T0);

            assertEquals(1, notifications.insertNew(List.of(row)));
            assertEquals(0, notifications.insertNew(List.of(row(row.getId(), user, "Changed", false, T0.plusSeconds(9)))));

            assertEquals("Hello", jdbc.queryForObject(
                    "SELECT message FROM public.notifications WHERE id = ?", String.class, row.getId()));
            assertEquals(Boolean.FALSE, jdbc.queryForObject(
                    "SELECT is_read FROM public.notifications WHERE id = ?", Boolean.class, row.getId()));
        });
    }

    @Test
    void serviceCreateWritesDerivedIdsOnceAndRefusesOutsideATransaction() {
        // Refused before any SQL, so no real user (and nothing committed) is needed.
        assertThrows(IllegalStateException.class,
                () -> service.create(List.of(new NewNotification(UUID.randomUUID(), UUID.randomUUID(), "No tx"))));

        inRolledBackTransaction(() -> {
            UUID recipient = user();
            UUID id = NotificationService.derivedId("test", recipient.toString());

            assertEquals(1, service.create(List.of(new NewNotification(id, recipient, "Once"),
                    new NewNotification(id, recipient, "Once"))));
            assertEquals(0, service.create(List.of(new NewNotification(id, recipient, "Once"))));
            assertEquals(1L, jdbc.queryForObject(
                    "SELECT count(*) FROM public.notifications WHERE user_id = ?", Long.class, recipient));
        });
    }

    @Test
    void aMissingRecipientRollsBackAnEarlierSuccessfulInsert() {
        UUID recipient = user();
        UUID nonexistentRecipient = UUID.randomUUID();
        UUID id1 = NotificationService.derivedId("test", recipient.toString(), "1");
        UUID id2 = NotificationService.derivedId("test", recipient.toString(), "2");
        List<UUID> ordered = java.util.stream.Stream.of(id1, id2)
                .sorted(java.util.Comparator.comparing(UUID::toString)).toList();
        try {
            var tx = new TransactionTemplate(transactionManager);
            assertThrows(DataIntegrityViolationException.class, () -> tx.executeWithoutResult(status ->
                    service.create(List.of(new NewNotification(ordered.getFirst(), recipient, "Valid recipient"),
                            new NewNotification(ordered.getLast(), nonexistentRecipient, "Missing recipient")))));
            assertEquals(0L, jdbc.queryForObject(
                    "SELECT count(*) FROM public.notifications WHERE id IN (?, ?)", Long.class, id1, id2));
        } finally {
            jdbc.update("DELETE FROM public.notifications WHERE id IN (?, ?)", id1, id2);
            jdbc.update("DELETE FROM public.users WHERE id = ?", recipient);
        }
    }

    @Test
    void concurrentCallsWithOppositeInputOrderCommitEachOverlappingIdOnce() throws Exception {
        UUID recipient = user();
        UUID first = NotificationService.derivedId("test", recipient.toString(), "first");
        UUID second = NotificationService.derivedId("test", recipient.toString(), "second");
        var a = new NewNotification(first, recipient, "First notice");
        var b = new NewNotification(second, recipient, "Second notice");
        var ready = new CountDownLatch(2);
        var start = new CountDownLatch(1);
        try (var executor = boundedWorkers(Executors.newFixedThreadPool(2))) {
            var forward = executor.submit(() -> concurrentCreate(List.of(a, b), ready, start));
            var reverse = executor.submit(() -> concurrentCreate(List.of(b, a), ready, start));
            try {
                assertTrue(ready.await(10, TimeUnit.SECONDS), "both transactions started");
                start.countDown();
                int firstCount = forward.get(15, TimeUnit.SECONDS);
                int secondCount = reverse.get(15, TimeUnit.SECONDS);
                assertEquals(List.of(0, 2), java.util.stream.Stream.of(firstCount, secondCount).sorted().toList());
                assertEquals(2L, jdbc.queryForObject(
                        "SELECT count(*) FROM public.notifications WHERE id IN (?, ?)", Long.class, first, second));
            } finally {
                start.countDown();
            }
        } finally {
            cleanupSharedPostgresql(() -> {
                jdbc.update("DELETE FROM public.notifications WHERE id IN (?, ?)", first, second);
                jdbc.update("DELETE FROM public.users WHERE id = ?", recipient);
            });
        }
    }

    private int concurrentCreate(List<NewNotification> rows, CountDownLatch ready, CountDownLatch start) {
        return new TransactionTemplate(transactionManager).execute(status -> {
            jdbc.execute("SET LOCAL statement_timeout = '5s'");
            ready.countDown();
            try {
                assertTrue(start.await(10, TimeUnit.SECONDS), "concurrent creators released");
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("Interrupted while waiting for concurrent creators", ex);
            }
            return service.create(rows);
        });
    }

    @Test
    void createsAndUpdatesUnderExactlyTheR13NotificationPrivileges() {
        inRolledBackTransaction(() -> {
            UUID recipient = user();
            UUID locked = user();
            jdbc.update("UPDATE public.users SET account_status = 'locked' WHERE id = ?", locked);
            String role = "in07_ceiling_" + UUID.randomUUID().toString().replace("-", "");
            jdbc.execute("CREATE ROLE " + role + " NOLOGIN");
            jdbc.execute("GRANT USAGE ON SCHEMA public TO " + role);
            jdbc.execute("GRANT SELECT, INSERT, UPDATE (is_read) ON public.notifications TO " + role);
            jdbc.execute("SET LOCAL ROLE " + role);

            UUID id = NotificationService.derivedId("test", recipient.toString());
            UUID lockedId = NotificationService.derivedId("test", locked.toString());
            var batch = List.of(new NewNotification(id, recipient, "Notice"),
                    new NewNotification(lockedId, locked, "Locked recipient notice"));
            assertEquals(2, service.create(batch));
            assertEquals(0, service.create(batch));
            assertEquals(List.of(id), notifications.findOwned(recipient, true, PageRequest.of(0, 1))
                    .getContent().stream().map(Notification::getId).toList());
            assertEquals(1, notifications.countUnread(recipient));
            assertTrue(service.markRead(recipient, id).isRead());
            assertTrue(service.markRead(recipient, id).isRead());
            assertEquals(0, service.markAllRead(recipient));
            assertEquals(1, notifications.countUnread(locked));
            assertEquals(1, service.markAllRead(locked));
        });
    }

    @Test
    void listsOnlyOwnRowsNewestFirstWithIdTieBreakAndUnreadFilter() {
        inRolledBackTransaction(() -> {
            UUID me = user();
            UUID other = user();
            UUID older = new UUID(0x3000000000000000L, 1L);
            UUID tieLow = new UUID(0x1000000000000000L, 1L);
            UUID tieHigh = new UUID(0x2000000000000000L, 1L);
            notifications.insertNew(List.of(
                    row(older, me, "older", false, T0),
                    row(tieLow, me, "tie low", false, T0.plusSeconds(10)),
                    row(tieHigh, me, "tie high", false, T0.plusSeconds(10)),
                    row(UUID.randomUUID(), other, "not mine", false, T0.plusSeconds(99))));
            notifications.markRead(older, me);

            Page<Notification> all = notifications.findOwned(me, false, PageRequest.of(0, 20));
            Page<Notification> unread = notifications.findOwned(me, true, PageRequest.of(0, 20));

            assertEquals(List.of(tieHigh, tieLow, older), all.getContent().stream().map(Notification::getId).toList());
            assertEquals(3, all.getTotalElements());
            assertEquals(List.of(tieHigh, tieLow), unread.getContent().stream().map(Notification::getId).toList());
            assertTrue(all.getContent().stream().allMatch(n -> n.getUserId().equals(me)));
            assertEquals(2L, notifications.countUnread(me));
            assertEquals(1L, notifications.countUnread(other));
        });
    }

    @Test
    void markReadPersistsIsIdempotentAndNeverTouchesAForeignRow() {
        inRolledBackTransaction(() -> {
            UUID me = user();
            UUID other = user();
            UUID mine = UUID.randomUUID();
            UUID theirs = UUID.randomUUID();
            notifications.insertNew(List.of(row(mine, me, "mine", false, T0), row(theirs, other, "theirs", false, T0)));

            Notification first = notifications.markRead(mine, me).orElseThrow();
            Notification again = notifications.markRead(mine, me).orElseThrow();

            assertTrue(first.isRead());
            assertTrue(again.isRead());
            assertEquals(Boolean.TRUE, jdbc.queryForObject(
                    "SELECT is_read FROM public.notifications WHERE id = ?", Boolean.class, mine));
            assertTrue(notifications.markRead(theirs, me).isEmpty(), "foreign row looks missing");
            assertTrue(notifications.markRead(UUID.randomUUID(), me).isEmpty());
            assertEquals(Boolean.FALSE, jdbc.queryForObject(
                    "SELECT is_read FROM public.notifications WHERE id = ?", Boolean.class, theirs));
        });
    }

    @Test
    void markAllReadChangesOnlyOwnUnreadRows() {
        inRolledBackTransaction(() -> {
            UUID me = user();
            UUID other = user();
            UUID alreadyRead = UUID.randomUUID();
            notifications.insertNew(List.of(
                    row(UUID.randomUUID(), me, "a", false, T0),
                    row(UUID.randomUUID(), me, "b", false, T0.plusSeconds(1)),
                    row(alreadyRead, me, "c", false, T0.plusSeconds(2)),
                    row(UUID.randomUUID(), other, "d", false, T0)));
            notifications.markRead(alreadyRead, me);

            assertEquals(2, notifications.markAllRead(me));
            assertEquals(0L, notifications.countUnread(me));
            assertEquals(1L, notifications.countUnread(other));
            assertEquals(0, notifications.markAllRead(me));
        });
    }

    // ------------------------------------------------------------------------------- helpers

    private UUID user() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.users (id, email, password_hash, display_name, role, account_status) "
                + "VALUES (?, ?, 'not-a-real-hash', 'IN07 user', 'learner', 'active')",
                id, "in07-" + id + "@example.test");
        return id;
    }

    private static Notification row(UUID id, UUID userId, String message, boolean read, Instant createdAt) {
        return new Notification(id, userId, message, read, createdAt);
    }

    private void inRolledBackTransaction(Runnable body) {
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            status.setRollbackOnly();
            body.run();
        });
    }

    @Test
    void typedDestinationsSurviveBulkPersistencePagingDedupAndReadMutationsWithoutForeignAccess() {
        inRolledBackTransaction(() -> {
            UUID me = user(), foreign = user(), course = UUID.randomUUID();
            var requests = java.util.Arrays.stream(Kind.values())
                    .map(kind -> new NewNotification(UUID.randomUUID(), me, "Identical title",
                            new NotificationDestination(kind, course,
                                    kind == Kind.COURSE ? null : UUID.randomUUID(),
                                    kind == Kind.QUIZ_RESULT ? UUID.randomUUID() : null), null))
                    .toList();
            assertEquals(7, service.create(requests));
            assertEquals(0, service.create(requests.stream().map(row -> new NewNotification(row.id(), me, "Replacement")).toList()));
            var rows = notifications.findOwned(me, false, PageRequest.of(0, 20));
            assertEquals(7, rows.getTotalElements());
            for (var request : requests) {
                var row = rows.stream().filter(n -> n.getId().equals(request.id())).findFirst().orElseThrow();
                assertEquals(request.destination(), row.getDestination());
                assertEquals(request.destination(), service.markRead(me, request.id()).getDestination());
                assertTrue(notifications.markRead(request.id(), foreign).isEmpty());
                assertEquals("Identical title", row.getMessage());
            }
            assertEquals(0, service.markAllRead(me));
            assertEquals(0, notifications.countUnread(me));
            assertEquals(0, notifications.findOwned(foreign, false, PageRequest.of(0, 20)).getTotalElements());
        });
    }

    @Test
    void destinationMigrationsUpgradeAnExistingV009DatabaseWithoutRewritingLegacyRows() throws Exception {
        String database = "notification_migration_" + UUID.randomUUID().toString().replace("-", "");
        jdbc.execute("CREATE DATABASE " + database);
        String url = POSTGRES.getJdbcUrl().replace("/" + POSTGRES.getDatabaseName(), "/" + database);
        try {
            org.flywaydb.core.Flyway.configure().dataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword())
                    .target("9").load().migrate();
            UUID user = UUID.randomUUID(), notice = UUID.randomUUID();
            try (var connection = java.sql.DriverManager.getConnection(url, POSTGRES.getUsername(), POSTGRES.getPassword())) {
                var fixture = new org.springframework.jdbc.core.JdbcTemplate(new org.springframework.jdbc.datasource.SingleConnectionDataSource(connection, true));
                fixture.update("INSERT INTO public.users (id,email,password_hash,display_name,role,account_status) VALUES (?,?,'synthetic','Migration','learner','active')", user, user + "@example.test");
                fixture.update("INSERT INTO public.notifications (id,user_id,message,is_read,created_at) VALUES (?,?,'Legacy message',true,?::timestamptz)", notice, user, T0.toString());
            }
            org.flywaydb.core.Flyway.configure().dataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword()).load().migrate();
            try (var connection = java.sql.DriverManager.getConnection(url, POSTGRES.getUsername(), POSTGRES.getPassword())) {
                var read = new org.springframework.jdbc.core.JdbcTemplate(new org.springframework.jdbc.datasource.SingleConnectionDataSource(connection, true));
                var row = read.queryForMap("SELECT * FROM public.notifications WHERE id=?", notice);
                assertEquals("Legacy message", row.get("message")); assertEquals(true, row.get("is_read"));
                assertEquals(T0, ((java.sql.Timestamp) row.get("created_at")).toInstant());
                assertEquals(null, row.get("destination_kind")); assertEquals(null, row.get("destination_course_id")); assertEquals(null, row.get("destination_resource_id"));
                assertEquals(null, row.get("destination_quiz_id"));
                assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () -> read.update(
                        "UPDATE public.notifications SET destination_quiz_id=? WHERE id=?", user, notice));
                assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () -> read.update(
                        "UPDATE public.notifications SET destination_kind='URL', destination_course_id=? WHERE id=?", user, notice));
                assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () -> read.update(
                        "UPDATE public.notifications SET destination_kind='LESSON', destination_course_id=? WHERE id=?", user, notice));
                assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () -> read.update(
                        "UPDATE public.notifications SET destination_course_id=? WHERE id=?", user, notice));
                assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () -> read.update(
                        "UPDATE public.notifications SET destination_kind='QUIZ_RESULT', destination_course_id=?, destination_resource_id=? WHERE id=?", user, user, notice));
                assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () -> read.update(
                        "UPDATE public.notifications SET destination_kind='LESSON', destination_course_id=?, destination_resource_id=?, destination_quiz_id=? WHERE id=?", user, user, user, notice));
            }
        } finally { jdbc.execute("DROP DATABASE " + database); }
    }

    @Test
    void quizContextCorrectionUpgradesV011AtomicallyAndPreservesValidRows() throws Exception {
        String database = "notification_shape_" + UUID.randomUUID().toString().replace("-", "");
        jdbc.execute("CREATE DATABASE " + database);
        String url = POSTGRES.getJdbcUrl().replace("/" + POSTGRES.getDatabaseName(), "/" + database);
        try {
            org.flywaydb.core.Flyway.configure().dataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword())
                    .target("11").load().migrate();
            UUID user = UUID.randomUUID(), legacy = UUID.randomUUID(), quiz = UUID.randomUUID(), orphan = UUID.randomUUID();
            try (var connection = java.sql.DriverManager.getConnection(url, POSTGRES.getUsername(), POSTGRES.getPassword())) {
                var fixture = new JdbcTemplate(new org.springframework.jdbc.datasource.SingleConnectionDataSource(connection, true));
                fixture.update("INSERT INTO public.users (id,email,password_hash,display_name,role,account_status) VALUES (?,?,'synthetic','Migration','learner','active')", user, user + "@example.test");
                fixture.update("INSERT INTO public.notifications (id,user_id,message,is_read,created_at) VALUES (?,?,'Legacy',true,?::timestamptz)", legacy, user, T0.toString());
                fixture.update("INSERT INTO public.notifications (id,user_id,message,is_read,created_at,destination_kind,destination_course_id,destination_resource_id,destination_quiz_id) VALUES (?,?,'Result',false,?::timestamptz,'QUIZ_RESULT',?,?,?)", quiz, user, T0.toString(), user, quiz, quiz);
                // Negative control: the unchanged V011 CHECK admits this exact orphan through UNKNOWN.
                assertEquals(1, fixture.update("INSERT INTO public.notifications (id,user_id,message,is_read,created_at,destination_quiz_id) VALUES (?,?,'Orphan',false,?::timestamptz,?)", orphan, user, T0.toString(), quiz));
            }
            assertThrows(org.flywaydb.core.api.FlywayException.class, () ->
                    org.flywaydb.core.Flyway.configure().dataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword()).load().migrate());
            try (var connection = java.sql.DriverManager.getConnection(url, POSTGRES.getUsername(), POSTGRES.getPassword())) {
                var fixture = new JdbcTemplate(new org.springframework.jdbc.datasource.SingleConnectionDataSource(connection, true));
                assertEquals(3, fixture.queryForObject("SELECT count(*) FROM public.notifications", Integer.class));
                assertEquals(0, fixture.queryForObject("SELECT count(*) FROM public.flyway_schema_history WHERE version='012'", Integer.class));
                // Remove only the deliberately corrupt test row; the migration never performs lossy repair.
                fixture.update("DELETE FROM public.notifications WHERE id=?", orphan);
            }
            org.flywaydb.core.Flyway.configure().dataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword()).load().migrate();
            try (var connection = java.sql.DriverManager.getConnection(url, POSTGRES.getUsername(), POSTGRES.getPassword())) {
                var fixture = new JdbcTemplate(new org.springframework.jdbc.datasource.SingleConnectionDataSource(connection, true));
                assertEquals(2, fixture.queryForObject("SELECT count(*) FROM public.notifications", Integer.class));
                assertEquals(true, fixture.queryForObject("SELECT is_read FROM public.notifications WHERE id=?", Boolean.class, legacy));
                assertEquals(quiz, fixture.queryForObject("SELECT destination_quiz_id FROM public.notifications WHERE id=?", UUID.class, quiz));
                assertThrows(DataIntegrityViolationException.class, () -> fixture.update("UPDATE public.notifications SET destination_quiz_id=? WHERE id=?", quiz, legacy));
                assertThrows(DataIntegrityViolationException.class, () -> fixture.update("UPDATE public.notifications SET destination_quiz_id=NULL WHERE id=?", quiz));
                assertEquals(1, fixture.update("UPDATE public.notifications SET destination_kind='COURSE',destination_course_id=? WHERE id=?", user, legacy));
                assertThrows(DataIntegrityViolationException.class, () -> fixture.update("UPDATE public.notifications SET destination_quiz_id=? WHERE id=?", quiz, legacy));
            }
        } finally { jdbc.execute("DROP DATABASE " + database); }
    }

    @Test void typedActivityFiltersBeforePagingAndPreservesOwnershipAndAcknowledgement() {
        inRolledBackTransaction(() -> {
            UUID me = user(), foreign = user(), course = UUID.randomUUID(), resource = UUID.randomUUID();
            var deadline = new NotificationDestination(Kind.ASSIGNMENT, course, resource);
            var lesson = new NotificationDestination(Kind.LESSON, course, resource);
            var id = UUID.randomUUID();
            service.create(List.of(new NewNotification(id, me, "Deadline reminder", deadline, NotificationType.DEADLINE),
                    new NewNotification(UUID.randomUUID(), foreign, "Foreign", deadline, NotificationType.DEADLINE),
                    new NewNotification(UUID.randomUUID(), me, "Untyped same words", deadline, null),
                    new NewNotification(UUID.randomUUID(), me, "Recommendation", lesson, NotificationType.RECOMMENDATION),
                    new NewNotification(UUID.randomUUID(), me, "Legacy")));
            var rows = notifications.findActivity(me, PageRequest.of(0, 1));
            assertEquals(1, rows.getTotalElements());
            assertEquals(id, rows.getContent().getFirst().getId());
            assertEquals(NotificationType.DEADLINE, rows.getContent().getFirst().getType());
            assertEquals(4, notifications.countUnread(me), "A read feed does not acknowledge messages");
            var read = notifications.markRead(id, me).orElseThrow();
            assertEquals(NotificationType.DEADLINE, read.getType());
            assertEquals(deadline, read.getDestination());
            assertEquals(0, notifications.findActivity(me, PageRequest.of(0, 1)).getTotalElements());
            assertEquals(1, notifications.findActivity(foreign, PageRequest.of(0, 1)).getTotalElements());
        });
    }

    @Autowired private AssignmentRepository assignments;
    @Autowired private DiscussionPostRepository discussions;

    private UUID ownedCourse(UUID owner) {
        UUID course = UUID.randomUUID();
        jdbc.update("INSERT INTO public.courses(id,instructor_id,title,description,publication_status,adaptive_enabled) VALUES (?,?,'Attention course','Description','hidden',false)", course, owner);
        return course;
    }
    private UUID assignment(UUID course) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.assignments(id,course_id,title,instructions,deadline_at,publication_status) VALUES (?,?,'Assignment','Instructions',?::timestamptz,'hidden')", id, course, T0.toString());
        return id;
    }
    private UUID submission(UUID assignment, UUID learner) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO public.submissions(id,assignment_id,user_id,object_key,original_filename,submitted_at) VALUES (?,?,?,'synthetic-key','work.pdf',?::timestamptz)", id, assignment, learner, T0.toString());
        return id;
    }
    @Test void pendingCountsAreCurrentAndCannotIncludeAnotherOwnersCourses() {
        inRolledBackTransaction(() -> {
            UUID owner = user(), other = user(), learner = user();
            UUID course = ownedCourse(owner), foreign = ownedCourse(other);
            UUID assignment = assignment(course), foreignAssignment = assignment(foreign);
            UUID pending = submission(assignment, learner);
            submission(foreignAssignment, learner);
            var rows = assignments.teachingAttention(owner, PageRequest.of(0, 5));
            assertEquals(1, rows.getTotalElements()); assertEquals(course, rows.getContent().getFirst().courseId());
            assertEquals(1, rows.getContent().getFirst().count(), "Hidden owned assignments still need grading");
            jdbc.update("UPDATE public.submissions SET grade_percentage=80,feedback='Reviewed',graded_at=?::timestamptz WHERE id=?", T0.plusSeconds(1).toString(), pending);
            assertEquals(0, assignments.teachingAttention(owner, PageRequest.of(0, 5)).getTotalElements());
            assertEquals(1, assignments.teachingAttention(other, PageRequest.of(0, 5)).getTotalElements());
        });
    }
    @Test void onlyVisibleInstructorRepliesResolveVisibleQuestionsInOwnedCourses() {
        inRolledBackTransaction(() -> {
            UUID owner = user(), other = user(), learner = user(), course = ownedCourse(owner);
            ownedCourse(other); // The other instructor owns a course with no questions.
            UUID chapter = UUID.randomUUID(), lesson = UUID.randomUUID();
            jdbc.update("INSERT INTO public.chapters(id,course_id,title,position) VALUES (?,?,'Chapter',1)", chapter, course);
            jdbc.update("INSERT INTO public.lessons(id,chapter_id,title,position,publication_status) VALUES (?,?,'Lesson',1,'hidden')", lesson, chapter);
            UUID question = UUID.randomUUID(), reply = UUID.randomUUID();
            jdbc.update("INSERT INTO public.discussion_posts(id,lesson_id,author_id,parent_post_id,content,created_at,is_hidden) VALUES (?,?,?,null,'Question',?::timestamptz,false)", question, lesson, learner, T0.toString());
            assertEquals(1, discussions.teachingAttention(owner, PageRequest.of(0, 5)).getContent().getFirst().count());
            assertEquals(0, discussions.teachingAttention(other, PageRequest.of(0, 5)).getTotalElements());
            jdbc.update("INSERT INTO public.discussion_posts(id,lesson_id,author_id,parent_post_id,content,created_at,is_hidden) VALUES (?,?,?,?,'Reply',?::timestamptz,true)", reply, lesson, owner, question, T0.toString());
            assertEquals(1, discussions.teachingAttention(owner, PageRequest.of(0, 5)).getTotalElements(), "Hidden reply does not answer");
            jdbc.update("UPDATE public.discussion_posts SET is_hidden=false WHERE id=?", reply);
            assertEquals(0, discussions.teachingAttention(owner, PageRequest.of(0, 5)).getTotalElements());
            jdbc.update("UPDATE public.discussion_posts SET is_hidden=true WHERE id=?", question);
            assertEquals(0, discussions.teachingAttention(owner, PageRequest.of(0, 5)).getTotalElements());
        });
    }

    @Autowired private AssignmentService assignmentService;

    @Test void publicationNotificationRequiresCommitAndIdempotentPublicationNeverDuplicates() {
        UUID owner = user(), learner = user(), course = ownedCourse(owner), assignment = assignment(course);
        jdbc.update("UPDATE public.users SET role='instructor' WHERE id=?", owner);
        jdbc.update("UPDATE public.courses SET publication_status='published' WHERE id=?", course);
        jdbc.update("INSERT INTO public.enrollments(id,user_id,course_id,status) VALUES (?,?,?,'active')", UUID.randomUUID(), learner, course);
        var principal = new com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser(owner, com.codemastery.modules.auth.domain.model.Role.INSTRUCTOR);
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
                new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        try {
            new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
                assignmentService.setPublication(course, assignment, "published");
                tx.setRollbackOnly();
            });
            assertEquals(0, notifications.countUnread(learner), "A rolled-back producer cannot notify");
            assignmentService.setPublication(course, assignment, "published");
            var rows = notifications.findOwned(learner, false, PageRequest.of(0, 10));
            assertEquals(1, rows.getTotalElements());
            assertEquals(NotificationType.CONTENT, rows.getContent().getFirst().getType());
            assertEquals(assignment, rows.getContent().getFirst().getDestination().resourceId());
            assignmentService.setPublication(course, assignment, "published");
            assertEquals(1, notifications.countUnread(learner));
        } finally {
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
            jdbc.update("DELETE FROM public.notifications WHERE user_id IN (?,?)", owner, learner);
            jdbc.update("DELETE FROM public.enrollments WHERE course_id=?", course);
            jdbc.update("DELETE FROM public.assignments WHERE id=?", assignment);
            jdbc.update("DELETE FROM public.courses WHERE id=?", course);
            jdbc.update("DELETE FROM public.users WHERE id IN (?,?)", owner, learner);
        }
    }

    @Autowired private LearnerActivityRepository resourceActivities;

    @Autowired private javax.sql.DataSource dataSource;
    @Autowired private org.springframework.web.context.WebApplicationContext web;
    @Autowired private com.codemastery.modules.auth.infrastructure.security.JwtTokenProvider tokens;
    @Autowired private com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService adaptive;

    @Test
    void readinessPagesOwnedCoursesAndReusesStoredEnablementRequirementsWithoutWriting() {
        UUID owner = user(), foreign = user();
        var courses = new java.util.ArrayList<UUID>();
        String policy = "{\"weak\":{\"numerator\":1,\"denominator\":2},\"mastered\":{\"numerator\":4,\"denominator\":5},\"minimumQuestionsPerSkill\":2}";
        try {
            jdbc.update("UPDATE users SET role='instructor' WHERE id IN (?,?)", owner, foreign);
            for (int stage = 0; stage < 6; stage++) {
                UUID course = ownedCourse(owner); courses.add(course);
                jdbc.update("UPDATE courses SET title=?,adaptive_settings=?::jsonb WHERE id=?", "Readiness " + stage, stage == 0 ? null : policy, course);
                if (stage < 2) continue;
                UUID skill = UUID.randomUUID(); jdbc.update("INSERT INTO skills(id,course_id,name) VALUES (?,?,'Skill')", skill, course);
                if (stage < 3) continue;
                UUID chapter = UUID.randomUUID(), lesson = UUID.randomUUID();
                jdbc.update("INSERT INTO chapters(id,course_id,title,position) VALUES (?,?,'Chapter',1)", chapter, course);
                jdbc.update("INSERT INTO lessons(id,chapter_id,title,position,publication_status) VALUES (?,?,'Lesson',1,'published')", lesson, chapter);
                if (stage < 4) continue;
                jdbc.update("INSERT INTO lesson_skills(id,lesson_id,skill_id) VALUES (?,?,?)", UUID.randomUUID(), lesson, skill);
                if (stage == 5) for (int n = 0; n < 2; n++) jdbc.update("INSERT INTO questions(id,skill_id,prompt,kind,difficulty,options,correct_options) VALUES (?,?,'Question','true_false','easy',ARRAY['True','False'],ARRAY[true,false])", UUID.randomUUID(), skill);
            }
            var principal = new com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser(owner, com.codemastery.modules.auth.domain.model.Role.INSTRUCTOR);
            org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
                    new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            var first = adaptive.teachingReadiness(0, 5); var last = adaptive.teachingReadiness(1, 5);
            assertEquals(6, first.totalElements()); assertEquals(2, first.totalPages());
            assertEquals(courses.subList(0, 5), first.content().stream().map(r -> r.courseId()).toList());
            for (int n = 0; n < 5; n++) assertTrue(!first.content().get(n).problems().isEmpty(), "stage " + n);
            assertEquals(List.of("Configure an adaptive policy first."), first.content().getFirst().problems());
            assertEquals(courses.getLast(), last.content().getFirst().courseId()); assertEquals(List.of(), last.content().getFirst().problems());
            assertEquals(0, adaptive.teachingReadiness(2, 5).content().size());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM courses WHERE instructor_id=? AND adaptive_enabled", Integer.class, owner));
            assertEquals(5, jdbc.queryForObject("SELECT count(*) FROM courses WHERE instructor_id=? AND adaptive_settings=?::jsonb", Integer.class, owner, policy));
            principal = new com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser(foreign, com.codemastery.modules.auth.domain.model.Role.INSTRUCTOR);
            org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
                    new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            assertEquals(0, adaptive.teachingReadiness(0, 5).totalElements());
        } finally {
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
            jdbc.update("DELETE FROM questions WHERE skill_id IN (SELECT s.id FROM skills s JOIN courses c ON c.id=s.course_id WHERE c.instructor_id=?)", owner);
            jdbc.update("DELETE FROM lesson_skills WHERE skill_id IN (SELECT s.id FROM skills s JOIN courses c ON c.id=s.course_id WHERE c.instructor_id=?)", owner);
            jdbc.update("DELETE FROM skills WHERE course_id IN (SELECT id FROM courses WHERE instructor_id=?)", owner);
            jdbc.update("DELETE FROM lessons WHERE chapter_id IN (SELECT ch.id FROM chapters ch JOIN courses c ON c.id=ch.course_id WHERE c.instructor_id=?)", owner);
            jdbc.update("DELETE FROM chapters WHERE course_id IN (SELECT id FROM courses WHERE instructor_id=?)", owner);
            jdbc.update("DELETE FROM courses WHERE instructor_id=?", owner);
            jdbc.update("DELETE FROM users WHERE id IN (?,?)", owner, foreign);
        }
    }

    @Test
    void activityHttpReadsKeepRoleAdmissionNoStoreAndEndpointSpecificQueryRules() throws Exception {
        UUID learner = user(), owner = user(), session = UUID.randomUUID(), otherSession = UUID.randomUUID();
        try {
            jdbc.update("UPDATE users SET role='instructor' WHERE id=?", owner);
            for (var pair : List.of(new UUID[]{session, learner}, new UUID[]{otherSession, owner}))
                jdbc.update("INSERT INTO refresh_sessions(id,user_id,created_at,expires_at) VALUES(?,?,now(),now()+interval '1 hour')", pair[0], pair[1]);
            var http = org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup(web)
                    .addFilters(new org.springframework.web.filter.DelegatingFilterProxy("springSecurityFilterChain", web)).build();
            String learnerToken = "Bearer " + tokens.createToken(learner, session), ownerToken = "Bearer " + tokens.createToken(owner, otherSession);
            for (String path : List.of("/api/me/up-next/deadlines", "/api/me/up-next/results", "/api/me/up-next/replies",
                    "/api/me/teaching/grading", "/api/me/teaching/questions", "/api/me/teaching/readiness", "/api/me/notifications/activity")) {
                boolean upNext = path.contains("up-next"), activity = path.endsWith("activity");
                String admitted = upNext ? learnerToken : ownerToken;
                var get = org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path);
                assertEquals(401, http.perform(get).andReturn().getResponse().getStatus(), path);
                assertEquals(activity ? 200 : 403, http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path)
                        .header("Authorization", upNext ? ownerToken : learnerToken)).andReturn().getResponse().getStatus(), path);
                var valid = http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).header("Authorization", admitted)).andReturn().getResponse();
                assertEquals(200, valid.getStatus(), path); assertTrue(valid.getHeader("Cache-Control").contains("no-store"));
                for (String query : List.of("page=0&page=1", "size=", "page=-1", "page=+1", "page=1.5", "page=2147483648", "size=101", "unknown=1"))
                    assertEquals(400, http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path + "?" + query).header("Authorization", admitted)).andReturn().getResponse().getStatus(), path + "?" + query);
                assertEquals(upNext ? 200 : 400, http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path)
                        .param("courseId", UUID.randomUUID().toString()).header("Authorization", admitted)).andReturn().getResponse().getStatus(), path);
                assertEquals(path.endsWith("readiness") ? 400 : 200, http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path)
                        .param("size", "6").header("Authorization", admitted)).andReturn().getResponse().getStatus(), path);
            }
        } finally {
            jdbc.update("DELETE FROM refresh_sessions WHERE user_id IN (?,?)", learner, owner);
            jdbc.update("DELETE FROM users WHERE id IN (?,?)", learner, owner);
        }
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void saturatedProducerCallbacksSkipWithoutAConnectionCycleAndThePoolRecovers(boolean delayedController) throws Exception {
        var f = activityFixture();
        UUID first = UUID.randomUUID(), second = UUID.randomUUID();
        var sharedPool = dataSource.unwrap(com.zaxxer.hikari.HikariDataSource.class);
        int maximum = sharedPool.getMaximumPoolSize(), minimum = sharedPool.getMinimumIdle();
        long timeout = sharedPool.getConnectionTimeout();
        var acquisition = new SaturationAcquisition();
        try {
            for (UUID quiz : List.of(first, second)) jdbc.update("INSERT INTO quizzes(id,course_id,title,kind,time_limit_seconds,publication_status) VALUES (?,?,'Before','practice',60,'published')", quiz, f.course());
            // Own the pool and JDBC bounds for this probe; never retune the shared datasource.
            new org.springframework.boot.test.context.runner.WebApplicationContextRunner()
                    .withInitializer(new org.springframework.boot.test.context.ConfigDataApplicationContextInitializer())
                    .withInitializer(context -> web.getBeansOfType(org.springframework.boot.context.TypeExcludeFilter.class)
                            .forEach((name, filter) -> context.getBeanFactory().registerSingleton(name, filter)))
                    .withUserConfiguration(com.codemastery.CodeMasteryApplication.class)
                    .withBean(SaturationAcquisition.class, () -> acquisition)
                    .withPropertyValues("spring.profiles.active=test", "JWT_SECRET=" + JWT_SECRET,
                            "spring.datasource.url=" + POSTGRES.getJdbcUrl(),
                            "spring.datasource.username=" + POSTGRES.getUsername(),
                            "spring.datasource.password=" + POSTGRES.getPassword(),
                            "spring.datasource.hikari.maximum-pool-size=2", "spring.datasource.hikari.minimum-idle=0",
                            "spring.datasource.hikari.connection-timeout=600",
                            "spring.datasource.hikari.data-source-properties.socketTimeout=3",
                            "spring.datasource.hikari.data-source-properties.connectTimeout=2",
                            "spring.datasource.hikari.data-source-properties.cancelSignalTimeout=1",
                            "spring.datasource.hikari.connection-init-sql=SET statement_timeout='2s'")
                    .run(context -> {
                        assertTrue(context.isRunning(), "private application must start");
                        runSaturatedCallbacks(context.getSourceApplicationContext(), f, first, second, acquisition, delayedController);
                    });
            assertEquals(maximum, sharedPool.getMaximumPoolSize());
            assertEquals(minimum, sharedPool.getMinimumIdle());
            assertEquals(timeout, sharedPool.getConnectionTimeout());
        } finally {
            // Cancellation alone cannot authorize writes against fixtures owned by a live worker.
            cleanupSharedPostgresql(() -> {
                jdbc.update("DELETE FROM notifications WHERE user_id IN (?,?)", f.owner(), f.learner());
                jdbc.update("DELETE FROM quizzes WHERE id IN (?,?)", first, second);
                jdbc.update("DELETE FROM enrollments WHERE course_id=?", f.course());
                jdbc.update("DELETE FROM lessons WHERE id=?", f.lesson());
                jdbc.update("DELETE FROM chapters WHERE course_id=?", f.course());
                jdbc.update("DELETE FROM courses WHERE id=?", f.course());
                jdbc.update("DELETE FROM users WHERE id IN (?,?)", f.owner(), f.learner());
            });
        }
    }

    private void runSaturatedCallbacks(org.springframework.context.ApplicationContext application,
            ActivityFixture f, UUID first, UUID second, SaturationAcquisition acquisition, boolean delayedController) throws Exception {
        var pool = application.getBean(javax.sql.DataSource.class).unwrap(com.zaxxer.hikari.HikariDataSource.class);
        var probeJdbc = application.getBean(JdbcTemplate.class);
        var probeNotifications = application.getBean(NotificationRepository.class);
        var tx = new TransactionTemplate(application.getBean(PlatformTransactionManager.class));
        tx.setTimeout(3);
        var ready = new CountDownLatch(2);
        var releaseFirst = new CountDownLatch(1);
        var releaseSecond = new CountDownLatch(1);
        var callbackFailures = new java.util.concurrent.ConcurrentLinkedQueue<Throwable>();
        java.util.function.Consumer<UUID> publish = quiz -> tx.executeWithoutResult(status -> {
            probeJdbc.update("UPDATE quizzes SET title='Committed' WHERE id=?", quiz);
            org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                    new org.springframework.transaction.support.TransactionSynchronization() {
                        @Override public int getOrder() { return Integer.MIN_VALUE; }
                        @Override public void afterCompletion(int outcome) {
                            ready.countDown();
                            try {
                                assertEquals(STATUS_COMMITTED, outcome);
                                (quiz.equals(first) ? releaseFirst : releaseSecond).await();
                            } catch (InterruptedException failure) {
                                Thread.currentThread().interrupt();
                                callbackFailures.add(failure);
                            } catch (Throwable failure) { callbackFailures.add(failure); }
                        }
                    });
            application.publishEvent(com.codemastery.modules.assessment.application.event.AssessmentActivityEvent.of(
                    com.codemastery.modules.assessment.application.event.AssessmentActivityEvent.Kind.QUIZ_PUBLISHED,
                    f.course(), quiz));
        });
        var warnings = new java.util.concurrent.ConcurrentLinkedQueue<String>();
        var logger = (Logger) org.slf4j.LoggerFactory.getLogger(
                com.codemastery.modules.interaction.application.listener.NotificationEventListener.class);
        var sink = new AppenderBase<ILoggingEvent>() {
            @Override protected void append(ILoggingEvent event) {
                String message = event.getFormattedMessage();
                if (message.contains(first.toString()) || message.contains(second.toString())) warnings.add(message);
            }
        };
        sink.setContext(logger.getLoggerContext()); sink.start(); logger.addAppender(sink);
        var futures = new java.util.ArrayList<java.util.concurrent.Future<?>>();
        acquisition.enabled = true;
        try {
            try (var workers = boundedWorkers(Executors.newFixedThreadPool(2), java.time.Duration.ofSeconds(10))) {
                try {
                    futures.add(workers.submit(() -> publish.accept(first)));
                    var b = workers.submit(() -> { publish.accept(second); acquisition.secondOutcome.complete(true); });
                    futures.add(b);
                    assertTrue(ready.await(5, TimeUnit.SECONDS));
                    assertEquals(2, pool.getHikariPoolMXBean().getActiveConnections());
                    releaseFirst.countDown();
                    assertTrue(acquisition.started.await(5, TimeUnit.SECONDS));
                    if (delayedController) {
                        // Deliberately outlive the former worker deadlines while both controller-owned
                        // gates stay closed. This is a scheduling regression, not an async readiness wait.
                        new CountDownLatch(1).await(6, TimeUnit.SECONDS);
                    }
                    // The first callback owns admission but has not attempted JDBC acquisition.
                    releaseSecond.countDown();
                    assertTrue(acquisition.secondOutcome.get(5, TimeUnit.SECONDS),
                            "second callback must skip before independent transaction acquisition");
                    b.get(5, TimeUnit.SECONDS);
                    assertEquals(1, acquisition.attempts.get());
                    assertEquals(1, pool.getHikariPoolMXBean().getActiveConnections());
                    acquisition.release.countDown();
                    futures.getFirst().get(5, TimeUnit.SECONDS);
                } finally {
                    releaseFirst.countDown(); releaseSecond.countDown(); acquisition.release.countDown();
                    futures.forEach(future -> future.cancel(true));
                }
            }
            assertTrue(callbackFailures.isEmpty(), callbackFailures.toString());
            assertEquals(1, warnings.stream().filter(message -> message.contains("cause=pool-admission")).count(), warnings.toString());
            assertEquals(0, warnings.stream().filter(message -> message.startsWith("Notification subscription failed")).count(), warnings.toString());
        } finally {
            acquisition.enabled = false;
            logger.detachAppender(sink); sink.stop();
        }
        assertEquals(2, probeJdbc.queryForObject("SELECT count(*) FROM quizzes WHERE id IN (?,?) AND title='Committed'", Integer.class, first, second));
        assertEquals(1, probeNotifications.countUnread(f.learner()), "one callback skips, releasing a connection for the admitted delivery");
        // A competing read could legitimately consume the released connection until delivery
        // times out. Keep the exact delivery-count oracle free of that unrelated scheduling race.
        assertEquals(1, probeJdbc.queryForObject("SELECT 1", Integer.class));
        publish.accept(first);
        assertEquals(2, probeNotifications.countUnread(f.learner()));
        assertEquals(0, pool.getHikariPoolMXBean().getActiveConnections());
    }

    /** Test-only gate after admission and before acquisition; never decorates the shared context. */
    private static final class SaturationAcquisition implements org.springframework.beans.factory.config.BeanPostProcessor {
        final CountDownLatch started = new CountDownLatch(1), release = new CountDownLatch(1);
        final java.util.concurrent.atomic.AtomicInteger attempts = new java.util.concurrent.atomic.AtomicInteger();
        final java.util.concurrent.CompletableFuture<Boolean> secondOutcome = new java.util.concurrent.CompletableFuture<>();
        volatile boolean enabled;

        @Override public Object postProcessAfterInitialization(Object bean, String name) {
            if (!(bean instanceof PlatformTransactionManager delegate)) return bean;
            return new PlatformTransactionManager() {
                @Override public org.springframework.transaction.TransactionStatus getTransaction(org.springframework.transaction.TransactionDefinition definition) {
                    if (enabled && definition != null && definition.getPropagationBehavior()
                            == org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW) {
                        if (attempts.incrementAndGet() > 1) secondOutcome.complete(false);
                        started.countDown();
                        try { release.await(); }
                        catch (InterruptedException failure) {
                            Thread.currentThread().interrupt();
                            throw new org.springframework.transaction.CannotCreateTransactionException("Interrupted saturation gate", failure);
                        }
                    }
                    return delegate.getTransaction(definition);
                }
                @Override public void commit(org.springframework.transaction.TransactionStatus status) { delegate.commit(status); }
                @Override public void rollback(org.springframework.transaction.TransactionStatus status) { delegate.rollback(status); }
            };
        }
    }

    private record ActivityFixture(UUID owner, UUID learner, UUID course, UUID lesson) {}
    private ActivityFixture activityFixture() {
        UUID owner = user(), learner = user(), course = ownedCourse(owner), chapter = UUID.randomUUID(), lesson = UUID.randomUUID();
        jdbc.update("UPDATE courses SET publication_status='published' WHERE id=?", course);
        jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status) VALUES (?,?,?,'completed')", UUID.randomUUID(), learner, course);
        jdbc.update("INSERT INTO chapters(id,course_id,title,position) VALUES (?,?,'Chapter',1)", chapter, course);
        jdbc.update("INSERT INTO lessons(id,chapter_id,title,position,publication_status) VALUES (?,?,'Lesson',1,'published')", lesson, chapter);
        return new ActivityFixture(owner, learner, course, lesson);
    }
    @Test void existingDeadlinesDoNotNeedNotificationsAndExcludeSubmittedExpiredHiddenForeignAndLeft() {
        inRolledBackTransaction(() -> {
            var f = activityFixture();
            UUID due = assignment(f.course()), expired = assignment(f.course()), hidden = assignment(f.course()), boundary = assignment(f.course());
            jdbc.update("UPDATE assignments SET publication_status='published',deadline_at=CURRENT_TIMESTAMP+INTERVAL '2 hours',lesson_id=? WHERE id=?", f.lesson(), due);
            jdbc.update("UPDATE assignments SET publication_status='published',deadline_at=CURRENT_TIMESTAMP-INTERVAL '1 second' WHERE id=?", expired);
            jdbc.update("UPDATE assignments SET deadline_at=CURRENT_TIMESTAMP+INTERVAL '1 hour' WHERE id=?", hidden);
            jdbc.update("UPDATE assignments SET publication_status='published',deadline_at=CURRENT_TIMESTAMP WHERE id=?", boundary);
            var rows = resourceActivities.deadlines(f.learner(), null, PageRequest.of(0, 3));
            assertEquals(1, rows.getTotalElements());
            assertEquals(due, rows.getContent().getFirst().resourceId());
            jdbc.update("UPDATE enrollments SET status='active' WHERE course_id=?", f.course());
            assertEquals(1, resourceActivities.deadlines(f.learner(), null, PageRequest.of(0, 3)).getTotalElements());
            assertEquals(0, resourceActivities.deadlines(user(), null, PageRequest.of(0, 3)).getTotalElements());
            assertEquals(0, resourceActivities.deadlines(f.learner(), UUID.randomUUID(), PageRequest.of(0, 3)).getTotalElements());
            jdbc.update("UPDATE lessons SET publication_status='hidden' WHERE id=?", f.lesson());
            assertEquals(0, resourceActivities.deadlines(f.learner(), null, PageRequest.of(0, 3)).getTotalElements());
            jdbc.update("UPDATE lessons SET publication_status='published' WHERE id=?", f.lesson());
            submission(due, f.learner());
            assertEquals(0, resourceActivities.deadlines(f.learner(), null, PageRequest.of(0, 3)).getTotalElements());
            assertEquals(0, notifications.countUnread(f.learner()), "No notification was required or created");
        });
    }
    @Test void existingResultsIncludeLatestSubmittedQuizAndGradedAssignmentEvenWithoutNotifications() {
        inRolledBackTransaction(() -> {
            var f = activityFixture();
            UUID assignment = assignment(f.course()), submission = submission(assignment, f.learner()), quiz = UUID.randomUUID();
            jdbc.update("UPDATE assignments SET publication_status='published' WHERE id=?", assignment);
            jdbc.update("UPDATE submissions SET graded_at=?::timestamptz,grade_percentage=87.5,feedback='Existing feedback' WHERE id=?", T0.plusSeconds(10).toString(), submission);
            jdbc.update("INSERT INTO quizzes(id,course_id,title,kind,time_limit_seconds,publication_status) VALUES (?,?,'Quiz','practice',60,'published')", quiz, f.course());
            UUID latestSubmitted = UUID.randomUUID();
            // CT16 orders submitted attempts by number even if the clock moved back between retakes.
            // #1 has the best score and latest timestamp. #3 is still pending.
            record Retake(UUID id, int number, Instant submitted, Integer score) {}
            for (var retake : List.of(
                    new Retake(UUID.randomUUID(), 1, T0.plusSeconds(3), 100),
                    new Retake(latestSubmitted, 2, T0.plusSeconds(2), 50),
                    new Retake(UUID.randomUUID(), 3, null, null))) {
                jdbc.update("""
                        INSERT INTO attempts(id,user_id,quiz_id,attempt_number,started_at,expires_at,submitted_at,score_percentage)
                        VALUES (?,?,?,?,?::timestamptz,?::timestamptz,?::timestamptz,?)
                        """, retake.id(), f.learner(), quiz, retake.number(),
                        T0.toString(), T0.plusSeconds(60).toString(),
                        retake.submitted() == null ? null : retake.submitted().toString(), retake.score());
            }
            var rows = resourceActivities.results(f.learner(), f.course(), PageRequest.of(0, 1));
            assertEquals(2, rows.getTotalElements());
            assertEquals(2, rows.getTotalPages());
            var all = resourceActivities.results(f.learner(), null, PageRequest.of(0, 3));
            var results = all.stream().filter(r -> r.kind().equals("QUIZ_RESULT")).toList();
            assertEquals(1, results.size());
            var latest = results.getFirst();
            assertEquals(quiz, latest.quizId());
            assertEquals(latestSubmitted, latest.id());
            assertEquals(latestSubmitted, latest.resourceId());
            assertEquals(T0.plusSeconds(2), latest.occurredAt());
            assertEquals(0, java.math.BigDecimal.valueOf(50).compareTo(latest.scorePercentage()));
            assertEquals(0, all.stream().filter(r -> r.scorePercentage() == null).count());
            jdbc.update("UPDATE enrollments SET status='left' WHERE course_id=? AND user_id=?", f.course(), f.learner());
            assertEquals(0, resourceActivities.results(f.learner(), null, PageRequest.of(0, 3)).getTotalElements());
            assertEquals(0, notifications.countUnread(f.learner()));
        });
    }
    @Test void existingRepliesRequireVisibleOwnRootAndCurrentCourseAdmissionNotNotificationReadState() {
        inRolledBackTransaction(() -> {
            var f = activityFixture();
            UUID root = UUID.randomUUID(), reply = UUID.randomUUID();
            jdbc.update("INSERT INTO discussion_posts(id,lesson_id,author_id,parent_post_id,content,created_at,is_hidden) VALUES (?,?,?,null,'Question',?::timestamptz,false)", root, f.lesson(), f.learner(), T0.toString());
            jdbc.update("INSERT INTO discussion_posts(id,lesson_id,author_id,parent_post_id,content,created_at,is_hidden) VALUES (?,?,?,?,'Existing reply',?::timestamptz,false)", reply, f.lesson(), f.owner(), root, T0.toString());
            var rows = discussions.learnerReplies(f.learner(), null, PageRequest.of(0, 3));
            assertEquals(1, rows.getTotalElements());
            assertEquals("Existing reply", rows.getContent().getFirst().body());
            assertEquals(0, discussions.learnerReplies(f.owner(), null, PageRequest.of(0, 3)).getTotalElements());
            jdbc.update("UPDATE discussion_posts SET is_hidden=true WHERE id=?", root);
            assertEquals(0, discussions.learnerReplies(f.learner(), null, PageRequest.of(0, 3)).getTotalElements());
            jdbc.update("UPDATE discussion_posts SET is_hidden=false WHERE id=?", root);
            jdbc.update("UPDATE courses SET publication_status='hidden' WHERE id=?", f.course());
            assertEquals(0, discussions.learnerReplies(f.learner(), null, PageRequest.of(0, 3)).getTotalElements());
            assertEquals(0, notifications.countUnread(f.learner()));
        });
    }

}
