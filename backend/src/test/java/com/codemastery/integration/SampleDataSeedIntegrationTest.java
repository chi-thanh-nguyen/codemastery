package com.codemastery.integration;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.opentest4j.AssertionFailedError;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.containers.Container.ExecResult;
import org.testcontainers.containers.ExecConfig;
import org.testcontainers.utility.MountableFile;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

/**
 * SD01/SD02 seed SQL executed by real psql against disposable, Flyway-migrated PostgreSQL databases,
 * and read back through the real Auth and catalogue REST consumers. Never touches a non-test database.
 */
class SampleDataSeedIntegrationTest extends AbstractIntegrationTest {
    private static final Path SEED_DIR = Path.of("..", "sample-data", "seed");
    private static final Path SLIDES = Path.of("..", "sample-data", "materials", "sample-slides.pdf");
    private static final String SLIDES_SHA256 = "c4b05622b87a9b45e46563a87fba220e27c7da6a89340cd0c3f409bcadb9935d";
    private static final String USERS = "01-users.sql", COURSES = "02-course-python-fundamentals.sql";
    private static final String KEY = HexFormat.of().formatHex(randomBytes(32));
    private static final BCryptPasswordEncoder BCRYPT = new BCryptPasswordEncoder(BCryptPasswordEncoder.BCryptVersion.$2B, 14);
    private static final String INSTRUCTOR_PASSWORD = password(), LEARNER_PASSWORD = password();
    private static final String INSTRUCTOR_HASH = BCRYPT.encode(INSTRUCTOR_PASSWORD), LEARNER_HASH = BCRYPT.encode(LEARNER_PASSWORD);
    private static final String OTHER_HASH = BCRYPT.encode(password());
    /** Passwords and hashes, with each hash's salt and checksum, that no diagnostic may contain. */
    private static final List<String> SECRETS = new CopyOnWriteArrayList<>();
    /** Any BCrypt-shaped text, including truncated or re-prefixed hashes that are not registered. */
    private static final Pattern BCRYPT_TEXT = Pattern.compile("\\$2[abxy]?\\$\\d{2}\\$[./A-Za-z0-9]+");
    /**
     * Starts psql through a shell that records its own PID and then execs psql in place, so the
     * recorded PID is the client this test started. Neither {@code /proc/<pid>/exe} (the translator
     * under Rosetta or QEMU, and unreadable across OS users without CAP_SYS_PTRACE) nor {@code comm}
     * (taken by any executable named psql) can tell which process that is.
     */
    private static final String RECORD_PID_THEN_EXEC = "printf '%s' \"$$\" > \"$1\"; shift; exec \"$@\"";
    /**
     * Prints {@code <launched> <disclosed>}; raw argv must never reach an assertion or a process-output
     * log. {@code launched} is 1 when the recorded PID runs with the expected database and seed file
     * arguments and no longer with the launcher's own (which name the PID file). {@code disclosed} is 1
     * when the argv of any process in the container holds a registered password, hash, salt or checksum.
     */
    private static final String INSPECT_LAUNCHED_PSQL = """
            set -eu
            launched=0
            disclosed=0
            if argv="$(tr '\\000' '\\n' < "/proc/$ARGV_PID/cmdline" 2>/dev/null)" \\
                    && printf '%s\\n' "$argv" | grep -Fx -- "$ARGV_DB" >/dev/null \\
                    && printf '%s\\n' "$argv" | grep -Fx -- "$ARGV_FILE" >/dev/null \\
                    && ! printf '%s\\n' "$argv" | grep -Fx -- "$ARGV_PID_FILE" >/dev/null; then
                launched=1
            fi
            for process in /proc/[0-9]*; do
                argv="$(tr '\\000' '\\n' < "$process/cmdline" 2>/dev/null)" || continue
                while IFS= read -r sensitive; do
                    [ -n "$sensitive" ] || continue
                    case "$argv" in *"$sensitive"*) disclosed=1 ;; esac
                done <<ARGV_INPUTS
            $ARGV_INPUTS
            ARGV_INPUTS
            done
            printf '%s %s\\n' "$launched" "$disclosed"
            """;

    static {
        for (String secret : List.of(INSTRUCTOR_PASSWORD, LEARNER_PASSWORD, INSTRUCTOR_HASH, LEARNER_HASH, OTHER_HASH)) secret(secret);
    }
    private static final AtomicInteger DATABASES = new AtomicInteger();
    private static final List<String> CREATED = new ArrayList<>();
    private static String systemIdentifier;

    private static final UUID INSTRUCTOR = uuid5("user/instructor"), LEARNER = uuid5("user/learner");
    private static final UUID INTRO = uuid5("course/intro"), PRACTICE = uuid5("course/practice"), DRAFT = uuid5("course/draft");

    @Autowired WebApplicationContext context;

    @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) { registry.add("JWT_SECRET", () -> KEY); }

    @BeforeAll static void copySeedsAndReadIndependentIdentity() throws Exception {
        POSTGRES.copyFileToContainer(MountableFile.forHostPath(SEED_DIR.resolve(USERS)), "/seed/" + USERS);
        POSTGRES.copyFileToContainer(MountableFile.forHostPath(SEED_DIR.resolve(COURSES)), "/seed/" + COURSES);
        // Read the control file directly, independently of any SQL connection, as operators do.
        ExecResult control = POSTGRES.execInContainerWithUser("postgres", "pg_controldata");
        assertEquals(0, control.getExitCode(), "pg_controldata failed: " + redact(control.getStderr()));
        systemIdentifier = control.getStdout().lines().filter(line -> line.startsWith("Database system identifier:"))
                .map(line -> line.substring(line.indexOf(':') + 1).trim()).findFirst().orElseThrow();
        assertTrue(systemIdentifier.matches("[1-9][0-9]{0,19}"));
    }

    @AfterAll static void dropDisposableDatabases() throws SQLException {
        if (isolationLoss() != null) throw new IllegalStateException("Unsafe seed database teardown", isolationLoss());
        try (var admin = connect(POSTGRES.getDatabaseName()); var statement = admin.createStatement()) {
            for (String database : CREATED) statement.execute("DROP DATABASE IF EXISTS " + database + " WITH (FORCE)");
            statement.execute("ALTER DATABASE " + POSTGRES.getDatabaseName() + " RESET codemastery.seed_target");
        } catch (SQLException | RuntimeException | Error failure) {
            recordIsolationLoss(failure);
            throw failure;
        }
    }

    @Test void loadsTheApprovedDatasetIntoAFreshMigratedDatabase() throws Exception {
        String db = attested(freshDatabase());
        assertLoaded(db, USERS);
        assertLoaded(db, COURSES);

        assertSafeEquals(List.of(
                INSTRUCTOR + "|instructor@example.test|Instructor Demo|instructor|active|" + INSTRUCTOR_HASH,
                LEARNER + "|learner@example.test|Learner Demo|learner|active|" + LEARNER_HASH),
                rows(db, "SELECT id, email, display_name, role, account_status, password_hash FROM public.users ORDER BY email"),
                "seeded Users");
        String course = "|" + INSTRUCTOR + "|%s|Demo course for the Interim catalogue|No prerequisites|%s|false|NULL";
        assertEquals(List.of(DRAFT + course.formatted("Instructor Draft", "hidden"),
                        INTRO + course.formatted("Introduction to Programming", "published"),
                        PRACTICE + course.formatted("Programming Practice", "published")),
                rows(db, "SELECT id, instructor_id, title, description, prerequisite_description, publication_status, "
                        + "adaptive_enabled, adaptive_settings FROM public.courses ORDER BY title"));
        assertEquals(List.of(uuid5("course/intro/chapter/1") + "|" + INTRO + "|Getting Started|1",
                        uuid5("course/practice/chapter/1") + "|" + PRACTICE + "|Getting Started|1"),
                rows(db, "SELECT ch.id, ch.course_id, ch.title, ch.position FROM public.chapters ch "
                        + "JOIN public.courses c ON c.id = ch.course_id ORDER BY c.title"));
        List<String> lessons = new ArrayList<>();
        for (String key : List.of("course/intro", "course/practice"))
            for (int position = 1; position <= 2; position++)
                lessons.add(uuid5(key + "/chapter/1/lesson/" + position) + "|" + uuid5(key + "/chapter/1") + "|"
                        + (position == 1 ? "Concepts" : "Practice") + "|NULL|" + position + "|published");
        assertEquals(lessons, rows(db, "SELECT l.id, l.chapter_id, l.title, l.content_markdown, l.position, l.publication_status "
                + "FROM public.lessons l JOIN public.chapters ch ON ch.id = l.chapter_id JOIN public.courses c ON c.id = ch.course_id "
                + "ORDER BY c.title, l.position"));
        assertEquals(List.of(
                material("course/intro/chapter/1/lesson/1/material/1", "What a Program Is", "published"),
                material("course/intro/chapter/1/lesson/2/material/1", "Practice: Variables and Output", "published"),
                material("course/practice/chapter/1/lesson/1/material/1", "Breaking a Problem into Steps", "published"),
                material("course/practice/chapter/1/lesson/2/material/2", "Instructor Notes", "hidden"),
                material("course/practice/chapter/1/lesson/2/material/1", "Practice: Trace and Fix Short Programs", "published")),
                rows(db, "SELECT m.id, m.lesson_id, m.title, m.material_type, m.publication_status, "
                        + "m.text_content ~ '^[[:print:][:space:]]+$' AND m.text_content ~ '[^[:space:]]', "
                        + "m.object_key, m.original_filename, m.external_video_url FROM public.learning_materials m "
                        + "JOIN public.lessons l ON l.id = m.lesson_id JOIN public.chapters ch ON ch.id = l.chapter_id "
                        + "JOIN public.courses c ON c.id = ch.course_id ORDER BY c.title, l.position, m.title"));
        assertEquals(List.of("0"), rows(db, "SELECT count(*) FROM public.chapters WHERE course_id = '" + DRAFT + "'"));
        assertEquals(List.of(), rows(db, unrelatedRowsQuery()), "no enrolment, progress, skill, assessment or mastery data");
    }

    @Test void identicalRerunsChangeNothingThroughEitherInputMechanism() throws Exception {
        String db = attested(freshDatabase());
        assertLoaded(db, USERS);
        assertLoaded(db, COURSES);
        String before = snapshot(db);
        assertLoaded(db, USERS);
        assertLoaded(db, COURSES);
        assertSucceeded(psqlWithVariables(db, USERS));
        assertSucceeded(psqlWithVariables(db, COURSES));
        assertSafeEquals(before, snapshot(db), "row values and row versions after identical reruns");
    }

    @ParameterizedTest
    @ValueSource(strings = {"learner-email", "changed-hash", "course-id", "chapter-position", "lesson-id",
            "lesson-position", "material-content", "instructor-missing", "instructor-role"})
    void conflictsStopTheWholeTransactionWithoutPartialWrites(String conflict) throws Exception {
        String db = attested(freshDatabase());
        String file = COURSES;
        String message;
        Map<String, String> environment = seedEnvironment();
        switch (conflict) {
            case "learner-email" -> {
                // The Instructor sorts first; it must be rolled back with the conflicting Learner.
                execute(db, "INSERT INTO public.users VALUES ('" + UUID.randomUUID() + "','learner@example.test','x','Someone','learner','active')");
                file = USERS;
                message = "SD01 User seed conflicts with an existing ID or canonical email";
            }
            case "changed-hash" -> {
                assertLoaded(db, USERS);
                environment.put("CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH", OTHER_HASH);
                file = USERS;
                message = "SD01 User seed conflicts with an existing ID or canonical email";
            }
            case "course-id" -> {
                assertLoaded(db, USERS);
                execute(db, "INSERT INTO public.courses VALUES ('" + PRACTICE + "','" + INSTRUCTOR + "','Other title','Demo course for the Interim catalogue','No prerequisites','published',false,NULL)");
                message = "SD02 Course " + PRACTICE + " conflicts with an existing Course";
            }
            case "chapter-position" -> {
                assertLoaded(db, USERS);
                execute(db, "INSERT INTO public.courses VALUES ('" + INTRO + "','" + INSTRUCTOR + "','Introduction to Programming','Demo course for the Interim catalogue','No prerequisites','published',false,NULL)");
                execute(db, "INSERT INTO public.chapters VALUES ('" + UUID.randomUUID() + "','" + INTRO + "','Existing chapter',1)");
                message = "SD02 Chapter " + uuid5("course/intro/chapter/1") + " conflicts with an existing Chapter ID or Course position";
            }
            case "lesson-id", "lesson-position" -> {
                assertLoaded(db, USERS);
                execute(db, "INSERT INTO public.courses VALUES ('" + INTRO + "','" + INSTRUCTOR + "','Introduction to Programming','Demo course for the Interim catalogue','No prerequisites','published',false,NULL)");
                execute(db, "INSERT INTO public.chapters VALUES ('" + uuid5("course/intro/chapter/1") + "','" + INTRO + "','Getting Started',1)");
                UUID lesson = conflict.equals("lesson-id") ? uuid5("course/intro/chapter/1/lesson/2") : UUID.randomUUID();
                execute(db, "INSERT INTO public.lessons VALUES ('" + lesson + "','" + uuid5("course/intro/chapter/1") + "','Changed',NULL,2,'published')");
                message = "SD02 Lesson " + uuid5("course/intro/chapter/1/lesson/2") + " conflicts with an existing Lesson ID or Chapter position";
            }
            case "material-content" -> {
                assertLoaded(db, USERS);
                assertLoaded(db, COURSES);
                execute(db, "UPDATE public.learning_materials SET text_content = 'Edited' WHERE id = '" + uuid5("course/intro/chapter/1/lesson/1/material/1") + "'");
                message = "SD02 LearningMaterial " + uuid5("course/intro/chapter/1/lesson/1/material/1") + " conflicts with an existing LearningMaterial";
            }
            case "instructor-missing" -> message = "SD02 requires the SD01 synthetic Instructor; load 01-users.sql first";
            case "instructor-role" -> {
                execute(db, "INSERT INTO public.users VALUES ('" + INSTRUCTOR + "','instructor@example.test','x','Instructor Demo','learner','active')");
                message = "SD02 Instructor reference does not match the approved SD01 identity";
            }
            default -> throw new IllegalArgumentException(conflict);
        }
        String before = snapshot(db);
        assertRejected(psql(db, file, environment), message);
        assertSafeEquals(before, snapshot(db), "database after the failed transaction (no partial write)");
    }

    @ParameterizedTest
    @ValueSource(strings = {"missing-target", "empty-target", "non-numeric-target", "missing-instructor-hash",
            "missing-learner-hash", "plaintext-hash", "2a-hash", "cost-12-hash", "truncated-hash"})
    void missingOrInvalidInputsAreRejectedBeforeAnyWrite(String input) throws Exception {
        String db = attested(freshDatabase());
        Map<String, String> environment = seedEnvironment();
        String message = "SD01 requires valid BCrypt $2b$14$ password hashes";
        switch (input) {
            case "missing-target" -> { environment.remove("CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER"); message = "Required input seed_target_system_identifier is missing."; }
            case "empty-target" -> { environment.put("CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER", ""); message = "SD01 target verification failed: malformed expected system identifier"; }
            case "non-numeric-target" -> { environment.put("CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER", systemIdentifier + "x"); message = "SD01 target verification failed: malformed expected system identifier"; }
            case "missing-instructor-hash" -> { environment.remove("CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH"); message = "Required psql variable instructor_password_hash is missing."; }
            case "missing-learner-hash" -> { environment.remove("CODEMASTERY_SEED_LEARNER_PASSWORD_HASH"); message = "Required psql variable learner_password_hash is missing."; }
            case "plaintext-hash" -> environment.put("CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH", INSTRUCTOR_PASSWORD);
            case "2a-hash" -> environment.put("CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH", INSTRUCTOR_HASH.replace("$2b$", "$2a$"));
            case "cost-12-hash" -> environment.put("CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH",
                    secret(new BCryptPasswordEncoder(BCryptPasswordEncoder.BCryptVersion.$2B, 12).encode(INSTRUCTOR_PASSWORD)));
            case "truncated-hash" -> environment.put("CODEMASTERY_SEED_LEARNER_PASSWORD_HASH", LEARNER_HASH.substring(0, 59));
            default -> throw new IllegalArgumentException(input);
        }
        String before = snapshot(db);
        assertRejected(psql(db, USERS, environment), message);
        assertSafeEquals(before, snapshot(db), "database after the rejected SD01 run");
        if (input.endsWith("target")) {
            assertRejected(psql(db, COURSES, environment), message.replace("SD01", "SD02"));
            assertSafeEquals(before, snapshot(db), "database after the rejected SD02 run");
        }
    }

    static Stream<Arguments> untrustedTargetsUnderEachIsolationLevel() {
        return Stream.of("unattested", "wrong-expected-identifier", "attested-for-another-cluster", "unbound-attestation",
                        "role-scoped-attestation", "session-impersonation", "identity-unavailable")
                .flatMap(target -> Stream.of("read committed", "repeatable read").map(isolation -> Arguments.of(target, isolation)));
    }

    @ParameterizedTest(name = "{0} with inherited {1}")
    @MethodSource("untrustedTargetsUnderEachIsolationLevel")
    void untrustedTargetsAreRejectedBeforeAnyLockOrWrite(String target, String isolation) throws Exception {
        String db = inheritIsolation(freshDatabase(), isolation);
        Map<String, String> environment = seedEnvironment();
        String message = "target verification failed: database is not attested as a disposable seed target";
        // A loader that locked before verifying would hit this timeout instead of the expected error.
        String options = "-c lock_timeout=5s";
        switch (target) {
            case "unattested" -> { }
            case "wrong-expected-identifier" -> {
                attested(db);
                environment.put("CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER", systemIdentifier.equals("1") ? "2" : "1");
                message = "target verification failed: connected cluster is not the expected target";
            }
            case "attested-for-another-cluster" -> attest(db, "disposable:1" + systemIdentifier.substring(1).replaceAll(".", "0"));
            case "unbound-attestation" -> attest(db, "disposable");
            case "role-scoped-attestation" -> execute(db, "ALTER ROLE " + POSTGRES.getUsername() + " IN DATABASE " + db
                    + " SET codemastery.seed_target = 'disposable:" + systemIdentifier + "'");
            case "session-impersonation" -> options += " -c codemastery.seed_target=disposable:" + systemIdentifier;
            case "identity-unavailable" -> {
                attested(db);
                execute(db, "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sd_seed_unprivileged') "
                        + "THEN CREATE ROLE sd_seed_unprivileged LOGIN; END IF; END $$");
                execute(db, "REVOKE EXECUTE ON FUNCTION pg_control_system() FROM PUBLIC");
                environment.put("PGUSER", "sd_seed_unprivileged");
                message = "target verification failed: cluster identity is unavailable";
            }
            default -> throw new IllegalArgumentException(target);
        }
        environment.put("PGOPTIONS", options);
        String before = snapshot(db);
        try (Connection holder = connect(db)) {
            holder.setAutoCommit(false);
            holder.createStatement().execute("LOCK TABLE public.users, public.courses IN ACCESS EXCLUSIVE MODE");
            assertRejected(psql(db, USERS, environment), "SD01 " + message);
            assertRejected(psql(db, COURSES, environment), "SD02 " + message);
            holder.rollback();
        }
        assertSafeEquals(before, snapshot(db), "database after the rejected runs");
    }

    /**
     * Both loaders run the target guard, which takes the transaction's first snapshot, and then wait on the seed
     * lock. Under an inherited REPEATABLE READ or SERIALIZABLE default, the second loader would keep that stale
     * snapshot after the first commits; the seeds' explicit READ COMMITTED makes it see the committed rows.
     */
    @ParameterizedTest(name = "inherited {0}")
    @ValueSource(strings = {"read committed", "repeatable read", "serializable"})
    void concurrentLoadersConvergeWhateverTheInheritedIsolationLevel(String isolation) throws Exception {
        String db = inheritIsolation(attested(freshDatabase()), isolation);
        var pool = boundedWorkers(Executors.newFixedThreadPool(2));
        try {
            for (var step : List.of(Map.entry(USERS, "users"), Map.entry(COURSES, "courses"))) {
                List<Future<Run>> loaders = new ArrayList<>();
                try (Connection holder = connect(db)) {
                    holder.setAutoCommit(false);
                    holder.createStatement().execute("LOCK TABLE public." + step.getValue() + " IN SHARE ROW EXCLUSIVE MODE");
                    for (int i = 0; i < 2; i++) loaders.add(pool.submit(() -> psql(db, step.getKey(), seedEnvironment())));
                    // Both loaders have verified the target and read nothing yet: they wait on the seed lock.
                    awaitWaiters(holder, step.getValue(), 2);
                    holder.rollback();
                }
                for (var loader : loaders) assertSucceeded(loader.get(2, TimeUnit.MINUTES));
            }
        } finally {
            shutdownWorkers(pool);
        }
        assertEquals(List.of("2|3|2|4|5"), rows(db, "SELECT (SELECT count(*) FROM public.users), (SELECT count(*) FROM public.courses), "
                + "(SELECT count(*) FROM public.chapters), (SELECT count(*) FROM public.lessons), (SELECT count(*) FROM public.learning_materials)"));
        String loaded = snapshot(db);
        assertLoaded(db, USERS);
        assertLoaded(db, COURSES);
        assertSafeEquals(loaded, snapshot(db), "row values and row versions after reruns at inherited " + isolation);
    }

    @Test void psqlVariablesKeepCredentialsOutOfProcessArguments() throws Exception {
        String db = attested(freshDatabase());
        for (var step : List.of(Map.entry(USERS, "users"), Map.entry(COURSES, "courses"))) {
            whileLaunchedPsqlIsBlocked(db, step.getKey(), step.getValue(), PSQL, List.of(), (launch, pid) ->
                    assertEquals("1 0", inspect(db, step.getKey(), launch, pid, null),
                            "the launched psql is found; no password, hash, salt or checksum in any process argv"));
        }
    }

    /**
     * A different OS user cannot read {@code /proc/<pid>/exe} (ptrace_may_access, without the
     * CAP_SYS_PTRACE that containers drop by default), while {@code cmdline} stays readable. The
     * precondition proves the inspector really runs without exe; detection must still succeed.
     */
    @Test void psqlVariablesDetectionSurvivesUnreadableExeAcrossOsUsers() throws Exception {
        String db = attested(freshDatabase());
        whileLaunchedPsqlIsBlocked(db, USERS, "users", PSQL, List.of(), (launch, pid) -> {
            assertEquals("", output("postgres", "readlink", "/proc/" + pid + "/exe"),
                    "precondition: another OS user cannot read the client's /proc/<pid>/exe");
            assertEquals("1 0", inspect(db, USERS, launch, pid, "postgres"),
                    "found across OS users, with no credential in any process argv");
        });
    }

    /**
     * Under Rosetta or QEMU, {@code /proc/<pid>/exe} names the translator for every process. Starting
     * the real psql through the musl dynamic loader reproduces that deterministically on any host:
     * neither exe nor comm names psql, yet detection must still find the launched client.
     */
    @Test void psqlVariablesDetectionSurvivesATranslatedExecutable() throws Exception {
        String db = attested(freshDatabase());
        whileLaunchedPsqlIsBlocked(db, USERS, "users", translatedPsql(), List.of(), (launch, pid) -> {
            assertThat("precondition: exe names the loader, not psql",
                    output(null, "readlink", "/proc/" + pid + "/exe"), not(endsWith("/psql")));
            assertNotEquals("psql", inContainer(null, "cat", "/proc/" + pid + "/comm"), "precondition: comm is not psql");
            assertEquals("1 0", inspect(db, USERS, launch, pid, null),
                    "found through correlation alone, with no credential in any process argv");
        });
    }

    /** The detector is not vacuous: a credential in the launched client's argv is reported, by either OS user. */
    @Test void psqlVariablesDetectionReportsACredentialInProcessArguments() throws Exception {
        String db = attested(freshDatabase());
        String leak = "codemastery_leak_probe=" + secret("leak-" + password());
        whileLaunchedPsqlIsBlocked(db, USERS, "users", PSQL, List.of("-v", leak), (launch, pid) -> {
            assertEquals("1 1", inspect(db, USERS, launch, pid, null), "the leak is reported to the same OS user");
            assertEquals("1 1", inspect(db, USERS, launch, pid, "postgres"), "the leak is reported across OS users");
        });
    }

    /**
     * A decoy executable named psql, run by another OS user with the same database and seed file
     * arguments, meets every check of a comm/exe heuristic (comm psql, unreadable exe, exact argv),
     * while the real, leaking client is translated and meets none. Detection must follow the launched
     * client and report its leak instead of accepting the decoy.
     */
    @Test void psqlVariablesDetectionIsNotDeceivedByAProcessImpersonatingPsql() throws Exception {
        String db = attested(freshDatabase());
        String leak = "codemastery_leak_probe=" + secret("leak-" + password());
        // The decoy outlives this exec, so the postmaster (PID 1) adopts it. Any child that does not exit
        // with status 0 or 1 makes the postmaster restart every server process, so it exits 0 on TERM.
        String[] decoy = inContainer(null, "sh", "-c", """
                set -eu
                directory="$(mktemp -d)"
                printf '#!/bin/sh\\ntrap "exit 0" TERM\\nwhile :; do sleep 1; done\\n' > "$directory/psql"
                chmod 755 "$directory" "$directory/psql"
                su-exec postgres "$directory/psql" "$1" "$2" >/dev/null 2>&1 &
                printf '%s %s' "$!" "$directory"
                """, "decoy", db, "/seed/" + USERS).split(" ");
        try {
            assumeTrue("psql".equals(inContainer(null, "cat", "/proc/" + decoy[0] + "/comm")),
                    "a translated shell script does not report its own name as comm; the decoy needs a native host");
            assertEquals("", output(null, "readlink", "/proc/" + decoy[0] + "/exe"),
                    "precondition: the decoy's exe is unreadable to the inspector");
            whileLaunchedPsqlIsBlocked(db, USERS, "users", translatedPsql(), List.of("-v", leak), (launch, pid) ->
                    assertEquals("1 1", inspect(db, USERS, launch, pid, null),
                            "the launched, leaking client is found and reported despite the decoy"));
        } finally {
            // Signal the PID only while it is still this decoy: a reused PID could be a server process.
            String cleanup = inContainer(null, "sh", "-c", """
                    if [ "$(cat "/proc/$1/comm" 2>/dev/null)" = psql ] \\
                            && tr '\\000' '\\n' < "/proc/$1/cmdline" 2>/dev/null | grep -Fx -- "$2/psql" >/dev/null; then
                        kill "$1"; echo alive
                    else
                        echo gone
                    fi
                    rm -rf "$2"
                    """, "cleanup", decoy[0], decoy[1]);
            assertEquals("alive", cleanup, "the decoy must outlive the inspection it is meant to deceive");
        }
    }

    private static final List<String> PSQL = List.of("psql");

    /** psql run by the musl dynamic loader, so the process's exe and comm name the loader (as a translator would). */
    private static List<String> translatedPsql() throws Exception {
        return List.of(inContainer(null, "sh", "-c", "ls /lib/ld-musl-*.so.1"), "/usr/local/bin/psql");
    }

    @FunctionalInterface interface BlockedCheck { void check(Launch launch, int pid) throws Exception; }

    /**
     * A psql client started by this test. Its launcher writes the client's PID to {@code pidFile}, and its
     * session carries {@code applicationName}, so the blocked session and the process are both its own.
     */
    record Launch(String pidFile, String applicationName) {
        static Launch create() {
            String id = UUID.randomUUID().toString();
            return new Launch("/tmp/codemastery-psql-" + id + ".pid", "codemastery-it-" + id);
        }
    }

    /** Launches one variables-mode loader blocked on the table's seed lock, runs the check, then lets it finish. */
    private static void whileLaunchedPsqlIsBlocked(String db, String file, String table, List<String> program,
                                                   List<String> extraArguments, BlockedCheck check) throws Exception {
        var pool = boundedWorkers(Executors.newSingleThreadExecutor());
        Launch launch = Launch.create();
        try (Connection holder = connect(db)) {
            holder.setAutoCommit(false);
            holder.createStatement().execute("LOCK TABLE public." + table + " IN SHARE ROW EXCLUSIVE MODE");
            Future<Run> loader = pool.submit(() -> launchPsqlWithVariables(db, file, launch, program, extraArguments));
            try {
                awaitWaiters(holder, table, 1);
                awaitLaunchedSession(holder, launch);
                check.check(launch, Integer.parseInt(inContainer(null, "cat", launch.pidFile())));
            } finally {
                holder.rollback();
                assertSucceeded(loader.get(2, TimeUnit.MINUTES));
            }
        } finally {
            shutdownWorkers(pool);
            inContainer(null, "rm", "-f", launch.pidFile());
        }
    }

    /** The one waiting session is the launched client's own, identified by its application name. */
    private static void awaitLaunchedSession(Connection holder, Launch launch) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.MINUTES.toNanos(1);
        try (var query = holder.prepareStatement(
                "SELECT count(*) FROM pg_stat_activity WHERE application_name = ? AND wait_event_type = 'Lock'")) {
            query.setString(1, launch.applicationName());
            while (System.nanoTime() < deadline) {
                try (var result = query.executeQuery()) { result.next(); if (result.getInt(1) == 1) return; }
                Thread.sleep(50);
            }
        }
        fail("the launched psql session did not reach the seed lock");
    }

    /** Runs {@link #INSPECT_LAUNCHED_PSQL} as {@code user} (null: the default exec user). */
    private static String inspect(String db, String file, Launch launch, int pid, String user) throws Exception {
        var config = ExecConfig.builder().command(new String[] {"sh", "-c", INSPECT_LAUNCHED_PSQL})
                .envVars(Map.of("ARGV_PID", Integer.toString(pid), "ARGV_DB", db, "ARGV_FILE", "/seed/" + file,
                        "ARGV_PID_FILE", launch.pidFile(), "ARGV_INPUTS", String.join("\n", SECRETS)));
        if (user != null) config.user(user);
        ExecResult inspection = POSTGRES.execInContainer(config.build());
        assertSucceeded(new Run(inspection.getExitCode(), inspection.getStdout(), inspection.getStderr()));
        return inspection.getStdout().trim();
    }

    /** A credential-free command in the container that must succeed; returns trimmed stdout. */
    private static String inContainer(String user, String... command) throws Exception {
        Run run = exec(user, command);
        assertSucceeded(run);
        return run.stdout().trim();
    }

    /** Trimmed stdout of a probe whose failure is an expected answer, such as readlink of an unreadable exe. */
    private static String output(String user, String... command) throws Exception {
        Run run = exec(user, command);
        assertRedacted(run);
        return run.stdout().trim();
    }

    private static Run exec(String user, String... command) throws Exception {
        var config = ExecConfig.builder().command(command);
        if (user != null) config.user(user);
        ExecResult result = POSTGRES.execInContainer(config.build());
        return new Run(result.getExitCode(), result.getStdout(), result.getStderr());
    }

    @Test void failedComparisonsNeverDiscloseCredentials() {
        String password = secret("sentinel-" + password()), hash = secret(BCRYPT.encode(password));
        String otherHash = secret(BCRYPT.encode(password + "-other"));
        List<String> sentinels = List.of(password, hash, otherHash);

        AssertionError rows = assertThrows(AssertionError.class, () -> assertSafeEquals(
                List.of(INSTRUCTOR + "|Instructor Demo|" + hash), List.of(INSTRUCTOR + "|Instructor Demo|" + otherHash), "seeded Users"));
        assertNoDisclosure(rows, sentinels);
        assertThat(rows.getMessage(), containsString("seeded Users"));
        assertThat(rows.getMessage(), containsString(INSTRUCTOR.toString()));

        // Fragments that are not registered secrets themselves: a truncated hash, a re-prefixed hash, a bare salt.
        AssertionError fragments = assertThrows(AssertionError.class, () -> assertSafeEquals(
                hash.substring(0, 40) + " " + hash.replace("$2b$", "$2a$"), hash.substring(7, 29) + " " + password, "fragments"));
        assertNoDisclosure(fragments, sentinels);
    }

    @Test void failedProcessChecksNeverDiscloseCredentials() {
        String password = secret("sentinel-" + password()), hash = secret(BCRYPT.encode(password));
        List<String> sentinels = List.of(password, hash);
        String leakingOutput = "psql:/seed/01-users.sql:1: ERROR:  failing row contains " + hash + " for " + password;

        assertNoDisclosure(assertThrows(AssertionError.class, () -> assertSucceeded(new Run(3, "", leakingOutput))), sentinels);
        assertNoDisclosure(assertThrows(AssertionError.class, () -> assertSucceeded(new Run(0, leakingOutput, ""))), sentinels);
        assertNoDisclosure(assertThrows(AssertionError.class, () -> assertRejected(new Run(0, "", leakingOutput), "expected error")), sentinels);
        assertNoDisclosure(assertThrows(AssertionError.class, () -> assertRejected(new Run(3, "", leakingOutput), "expected error")), sentinels);
        assertNoDisclosure(assertThrows(AssertionError.class, () -> assertRejected(
                new Run(3, "", "ERROR:  expected error\n" + leakingOutput), "expected error")), sentinels);
        assertFalse(new Run(3, leakingOutput, leakingOutput).toString().contains(hash), "Run.toString must omit process output");
    }

    @Test void failedSnapshotComparisonsNeverDiscloseStoredHashes() throws Exception {
        String instructorPassword = secret("sentinel-" + password()), learnerPassword = secret("sentinel-" + password());
        String instructorHash = secret(BCRYPT.encode(instructorPassword)), learnerHash = secret(BCRYPT.encode(learnerPassword));
        String db = attested(freshDatabase());
        Map<String, String> environment = seedEnvironment();
        environment.put("CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH", instructorHash);
        environment.put("CODEMASTERY_SEED_LEARNER_PASSWORD_HASH", learnerHash);
        assertSucceeded(psql(db, USERS, environment));
        String before = snapshot(db);
        assertTrue(before.contains(instructorHash) && before.contains(learnerHash), "the snapshot carries the stored hashes");

        execute(db, "UPDATE public.users SET display_name = 'Changed Name' WHERE id = '" + LEARNER + "'");
        AssertionError failure = assertThrows(AssertionError.class, () -> assertSafeEquals(before, snapshot(db), "Users snapshot"));
        assertNoDisclosure(failure, List.of(instructorPassword, learnerPassword, instructorHash, learnerHash));
        assertThat(failure.getMessage(), containsString("Changed Name"));
    }

    @Test void seededRecordsAreServedByTheAuthAndCatalogueConsumers() throws Exception {
        String db = POSTGRES.getDatabaseName();
        MockMvc mvc = webAppContextSetup(context).apply(springSecurity()).build();
        attested(db);
        try {
            assertLoaded(db, USERS);
            assertLoaded(db, COURSES);

            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                            .content(login("instructor@example.test", INSTRUCTOR_PASSWORD)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.user.id").value(INSTRUCTOR.toString()))
                    .andExpect(jsonPath("$.user.role").value("Instructor")).andExpect(jsonPath("$.user.displayName").value("Instructor Demo"));
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                            .content(login("learner@example.test", LEARNER_PASSWORD)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.user.role").value("Learner"));
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                            .content(login("learner@example.test", INSTRUCTOR_PASSWORD)))
                    .andExpect(status().isUnauthorized());

            mvc.perform(get("/api/courses").param("q", "Demo course for the Interim catalogue"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                    .andExpect(jsonPath("$.content[*].id", contains(INTRO.toString(), PRACTICE.toString())))
                    .andExpect(jsonPath("$.content[*].instructorDisplayName", everyItem(is("Instructor Demo"))));
            mvc.perform(get("/api/courses/" + INTRO)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.prerequisiteDescription").value("No prerequisites"))
                    .andExpect(jsonPath("$.syllabus[*].title", contains("Getting Started")))
                    .andExpect(jsonPath("$.syllabus[0].lessons[*].title", contains("Concepts", "Practice")))
                    .andExpect(jsonPath("$.syllabus[0].lessons[*].position", contains(1, 2)));
            mvc.perform(get("/api/courses/" + DRAFT)).andExpect(status().isNotFound());
        } finally {
            execute(db, "DELETE FROM public.learning_materials WHERE lesson_id IN (SELECT l.id FROM public.lessons l JOIN public.chapters ch ON ch.id = l.chapter_id WHERE ch.course_id IN ('" + INTRO + "','" + PRACTICE + "'))");
            execute(db, "DELETE FROM public.lessons WHERE chapter_id IN (SELECT id FROM public.chapters WHERE course_id IN ('" + INTRO + "','" + PRACTICE + "'))");
            execute(db, "DELETE FROM public.chapters WHERE course_id IN ('" + INTRO + "','" + PRACTICE + "')");
            execute(db, "DELETE FROM public.courses WHERE id IN ('" + INTRO + "','" + PRACTICE + "','" + DRAFT + "')");
            // ADR014: the sign-ins above created refresh sessions for the seeded accounts.
            execute(db, "DELETE FROM public.refresh_tokens WHERE session_id IN (SELECT id FROM public.refresh_sessions WHERE user_id IN ('" + INSTRUCTOR + "','" + LEARNER + "'))");
            execute(db, "DELETE FROM public.refresh_sessions WHERE user_id IN ('" + INSTRUCTOR + "','" + LEARNER + "')");
            execute(db, "DELETE FROM public.users WHERE id IN ('" + INSTRUCTOR + "','" + LEARNER + "')");
            execute(db, "ALTER DATABASE " + db + " RESET codemastery.seed_target");
        }
    }

    @Test void sampleSlidesAreTheRecordedValidPdf() throws Exception {
        byte[] pdf = Files.readAllBytes(SLIDES);
        assertEquals(SLIDES_SHA256, HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(pdf)));
        assertEquals("%PDF-", new String(pdf, 0, 5, StandardCharsets.US_ASCII));
        assertTrue(new String(pdf, pdf.length - 32, 32, StandardCharsets.US_ASCII).contains("%%EOF"));
        String body = new String(pdf, StandardCharsets.ISO_8859_1);
        assertEquals(12, Pattern.compile("/Type\\s*/Page(?![s\\w])").matcher(body).results().count(), "page objects");
        assertTrue(body.contains("/Author (CodeMastery Project Team)"), "project attribution metadata");
    }

    private static String material(String key, String title, String status) {
        String lesson = key.substring(0, key.indexOf("/material/"));
        return uuid5(key) + "|" + uuid5(lesson) + "|" + title + "|text|" + status + "|true|NULL|NULL|NULL";
    }

    private static String unrelatedRowsQuery() {
        return "SELECT table_name FROM information_schema.tables t WHERE table_schema = 'public' AND table_type = 'BASE TABLE' "
                + "AND table_name NOT IN ('users','courses','chapters','lessons','learning_materials','flyway_schema_history') "
                + "AND (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', table_name), false, true, '')))[1]::text <> '0'";
    }

    private static String login(String email, String password) { return "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"; }

    private static Map<String, String> seedEnvironment() {
        return new HashMap<>(Map.of("CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER", systemIdentifier,
                "CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH", INSTRUCTOR_HASH, "CODEMASTERY_SEED_LEARNER_PASSWORD_HASH", LEARNER_HASH));
    }

    /** One psql run. {@code toString()} deliberately omits the output, which could carry credentials. */
    record Run(int exitCode, String stdout, String stderr) {
        @Override public String toString() { return "psql run with exit code " + exitCode; }
    }

    /** Seed inputs as environment variables; the command line carries no credential. */
    private static Run psql(String db, String file, Map<String, String> environment) throws Exception {
        String user = environment.getOrDefault("PGUSER", POSTGRES.getUsername());
        String[] command = {"psql", "-X", "-q", "-U", user, "-d", db, "-f", "/seed/" + file};
        ExecResult result = POSTGRES.execInContainer(ExecConfig.builder().command(command).envVars(environment).build());
        return new Run(result.getExitCode(), result.getStdout(), result.getStderr());
    }

    /**
     * Populate psql variables from RUN_* before reading the seed, without putting values in process arguments.
     * Invalid seed-environment fallbacks prove that the explicitly populated variables take precedence.
     */
    private static Run psqlWithVariables(String db, String file) throws Exception {
        return runPsqlWithVariables(db, file, List.of(), PSQL, List.of(), Map.of());
    }

    /** {@link #psqlWithVariables} started through {@link #RECORD_PID_THEN_EXEC}, as {@code program}, with extra arguments. */
    private static Run launchPsqlWithVariables(String db, String file, Launch launch, List<String> program,
                                               List<String> extraArguments) throws Exception {
        return runPsqlWithVariables(db, file, List.of("sh", "-c", RECORD_PID_THEN_EXEC, "codemastery-psql-launcher",
                launch.pidFile()), program, extraArguments, Map.of("PGAPPNAME", launch.applicationName()));
    }

    private static Run runPsqlWithVariables(String db, String file, List<String> launcher, List<String> program,
                                            List<String> extraArguments, Map<String, String> extraEnvironment) throws Exception {
        List<String> command = new ArrayList<>(launcher);
        command.addAll(program);
        command.addAll(List.of("-X", "-q", "-U", POSTGRES.getUsername(), "-d", db,
                "-c", "\\getenv seed_target_system_identifier RUN_TARGET",
                "-c", "\\getenv instructor_password_hash RUN_INSTRUCTOR",
                "-c", "\\getenv learner_password_hash RUN_LEARNER"));
        command.addAll(extraArguments);
        command.addAll(List.of("-f", "/seed/" + file));
        Map<String, String> environment = new HashMap<>(Map.of(
                "RUN_TARGET", systemIdentifier, "RUN_INSTRUCTOR", INSTRUCTOR_HASH, "RUN_LEARNER", LEARNER_HASH,
                "CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER", "invalid",
                "CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH", "invalid",
                "CODEMASTERY_SEED_LEARNER_PASSWORD_HASH", "invalid"));
        environment.putAll(extraEnvironment);
        ExecResult result = POSTGRES.execInContainer(ExecConfig.builder()
                .command(command.toArray(String[]::new)).envVars(environment).build());
        return new Run(result.getExitCode(), result.getStdout(), result.getStderr());
    }

    private static void assertLoaded(String db, String file) throws Exception { assertSucceeded(psql(db, file, seedEnvironment())); }

    // Every failure message below is built from redacted text only, and no assertion is given raw output to print.

    private static void assertSucceeded(Run run) {
        assertRedacted(run);
        if (run.exitCode() != 0) fail("psql exited with " + run.exitCode() + "; stderr: " + redact(run.stderr()));
    }

    private static void assertRejected(Run run, String message) {
        assertRedacted(run);
        if (run.exitCode() != 3) fail("psql must stop on the script error but exited with " + run.exitCode() + "; stderr: " + redact(run.stderr()));
        if (!run.stderr().contains("ERROR:  " + message)) fail("expected the error \"" + message + "\"; stderr: " + redact(run.stderr()));
    }

    private static void assertRedacted(Run run) {
        if (discloses(run.stdout() + run.stderr())) fail("seed output disclosed a credential, hash or salt (output withheld)");
    }

    /** Exact comparison; on a mismatch, reports only redacted values and attaches no expected/actual objects. */
    private static void assertSafeEquals(Object expected, Object actual, String context) {
        if (!Objects.equals(expected, actual)) {
            fail(context + " differs (credentials redacted)\nexpected: " + redact(String.valueOf(expected))
                    + "\nactual:   " + redact(String.valueOf(actual)));
        }
    }

    private static String secret(String value) {
        SECRETS.add(value);
        if (value.startsWith("$2")) {
            SECRETS.add(value.substring(7, 29));
            SECRETS.add(value.substring(29));
        }
        return value;
    }

    /** Masks whole BCrypt-shaped text first, so a partly registered hash cannot leave fragments behind. */
    private static String redact(String text) {
        String safe = BCRYPT_TEXT.matcher(text).replaceAll("<bcrypt-hash>");
        for (String secret : SECRETS) safe = safe.replace(secret, "<redacted>");
        return safe;
    }

    private static boolean discloses(String text) {
        return SECRETS.stream().anyMatch(text::contains) || BCRYPT_TEXT.matcher(text).find();
    }

    /** Checks everything a test report can show for a failure: message, string form, stack trace and attached values. */
    private static void assertNoDisclosure(AssertionError failure, List<String> sentinels) {
        var trace = new StringWriter();
        failure.printStackTrace(new PrintWriter(trace));
        String rendered = failure + "\n" + trace;
        if (failure instanceof AssertionFailedError detailed) rendered += "\n" + detailed.getExpected() + "\n" + detailed.getActual();
        for (String sentinel : sentinels) {
            List<String> parts = sentinel.startsWith("$2") ? List.of(sentinel, sentinel.substring(7, 29), sentinel.substring(29)) : List.of(sentinel);
            for (String part : parts) if (rendered.contains(part)) fail("a failure diagnostic disclosed a sentinel credential (diagnostic withheld)");
        }
        if (BCRYPT_TEXT.matcher(rendered).find()) fail("a failure diagnostic contains BCrypt-shaped text (diagnostic withheld)");
        assertTrue(rendered.contains("<redacted>") || rendered.contains("<bcrypt-hash>") || rendered.contains("withheld"),
                "the diagnostic shows that redaction happened");
    }

    private static String freshDatabase() throws SQLException {
        String db = "sd_seed_" + DATABASES.incrementAndGet();
        try (var admin = connect(POSTGRES.getDatabaseName())) { admin.createStatement().execute("CREATE DATABASE " + db); }
        synchronized (CREATED) { CREATED.add(db); }
        Flyway.configure().dataSource(url(db), POSTGRES.getUsername(), POSTGRES.getPassword()).load().migrate();
        return db;
    }

    private static String attested(String db) throws SQLException { attest(db, "disposable:" + systemIdentifier); return db; }

    /** Sets the database default that new sessions, including psql loaders, inherit; confirms it is in effect. */
    private static String inheritIsolation(String db, String isolation) throws Exception {
        execute(db, "ALTER DATABASE " + db + " SET default_transaction_isolation = '" + isolation + "'");
        ExecResult shown = POSTGRES.execInContainer("psql", "-X", "-At", "-U", POSTGRES.getUsername(), "-d", db,
                "-c", "SHOW default_transaction_isolation");
        assertEquals(isolation, shown.getStdout().trim(), "new sessions inherit the database default");
        return db;
    }

    private static void attest(String db, String value) throws SQLException {
        execute(db, "ALTER DATABASE " + db + " SET codemastery.seed_target = '" + value + "'");
    }

    private static void awaitWaiters(Connection holder, String table, int expected) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.MINUTES.toNanos(1);
        try (var query = holder.prepareStatement("SELECT count(*) FROM pg_locks WHERE relation = ?::regclass AND NOT granted")) {
            query.setString(1, "public." + table);
            while (System.nanoTime() < deadline) {
                try (var result = query.executeQuery()) { result.next(); if (result.getInt(1) == expected) return; }
                Thread.sleep(50);
            }
        }
        fail("loaders did not reach the seed lock");
    }

    private static String snapshot(String db) throws SQLException {
        return String.join("\n", rows(db, "SELECT relation, version, data FROM ("
                + "SELECT 'users' AS relation, xmin::text AS version, row_to_json(r)::text AS data FROM public.users r UNION ALL "
                + "SELECT 'courses', xmin::text, row_to_json(r)::text FROM public.courses r UNION ALL "
                + "SELECT 'chapters', xmin::text, row_to_json(r)::text FROM public.chapters r UNION ALL "
                + "SELECT 'lessons', xmin::text, row_to_json(r)::text FROM public.lessons r UNION ALL "
                + "SELECT 'learning_materials', xmin::text, row_to_json(r)::text FROM public.learning_materials r) s "
                + "ORDER BY relation, data"));
    }

    private static List<String> rows(String db, String sql) throws SQLException {
        try (var connection = connect(db); var result = connection.createStatement().executeQuery(sql)) {
            List<String> rows = new ArrayList<>();
            int columns = result.getMetaData().getColumnCount();
            while (result.next()) {
                List<String> values = new ArrayList<>();
                for (int column = 1; column <= columns; column++) {
                    Object value = result.getObject(column);
                    values.add(value == null ? "NULL" : value.toString());
                }
                rows.add(String.join("|", values));
            }
            return rows;
        }
    }

    private static void execute(String db, String sql) throws SQLException {
        try (var connection = connect(db)) { connection.createStatement().execute(sql); }
    }

    private static Connection connect(String db) throws SQLException {
        return DriverManager.getConnection(url(db), POSTGRES.getUsername(), POSTGRES.getPassword());
    }

    private static String url(String db) { return POSTGRES.getJdbcUrl().replaceFirst("/[^/?]+(\\?|$)", "/" + db + "$1"); }

    static UUID uuid5(String logicalKey) {
        try {
            var sha1 = MessageDigest.getInstance("SHA-1");
            sha1.update(ByteBuffer.allocate(16).putLong(0x6ba7b8119dad11d1L).putLong(0x80b400c04fd430c8L).array());
            sha1.update(("https://codemastery.test/interim-v1/" + logicalKey).getBytes(StandardCharsets.UTF_8));
            byte[] hash = Arrays.copyOf(sha1.digest(), 16);
            hash[6] = (byte) ((hash[6] & 0x0f) | 0x50);
            hash[8] = (byte) ((hash[8] & 0x3f) | 0x80);
            var bytes = ByteBuffer.wrap(hash);
            return new UUID(bytes.getLong(), bytes.getLong());
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String password() { return HexFormat.of().formatHex(randomBytes(12)); }

    private static byte[] randomBytes(int length) { byte[] bytes = new byte[length]; new SecureRandom().nextBytes(bytes); return bytes; }
}
