package com.codemastery.integration;

import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.DecisionContext;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.LessonInput;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.PrerequisiteInput;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision.Recommendation;
import com.codemastery.modules.adaptive.domain.model.MasteryState;
import com.codemastery.modules.adaptive.domain.model.RecommendationType;
import com.codemastery.modules.assessment.application.event.AssessmentActivityEvent;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.opentest4j.AssertionFailedError;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockPart;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.containers.Container.ExecResult;
import org.testcontainers.containers.ExecConfig;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.Network;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;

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
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

/**
 * SD01–SD04 seed SQL (datasets interim-v1 and final-v1) executed by real psql against disposable,
 * Flyway-migrated PostgreSQL databases, and read back through the real Auth, catalogue, skill-graph, membership and
 * CT09 protected-material REST consumers, with an isolated MinIO for the L01 PDF provisioning. Never touches a
 * non-test database or object store.
 */
class SampleDataSeedIntegrationTest extends AbstractIntegrationTest {
    private static final Path SEED_DIR = Path.of("..", "sample-data", "seed");
    private static final Path SLIDES = Path.of("..", "sample-data", "materials", "sample-slides.pdf");
    private static final String SLIDES_SHA256 = "c4b05622b87a9b45e46563a87fba220e27c7da6a89340cd0c3f409bcadb9935d";
    private static final String USERS = "01-users.sql", COURSES = "02-course-python-fundamentals.sql";
    private static final String GRAPH = "03-skill-graph-and-lesson-mapping.sql", PROFILES = "05-learner-profiles.sql";
    private static final String ASSESSMENTS = "04-questions-quizzes-assignments.sql";
    private static final java.time.Instant LOOPS_DEADLINE = java.time.Instant.now().plus(Duration.ofDays(30))
            .truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    private static final java.time.Instant FILES_DEADLINE = LOOPS_DEADLINE.plus(Duration.ofDays(7));
    /**
     * Independently reviewed Python 3 answers, NOT read from the SQL masks. One row per skill;
     * tokens are easy/1, easy/2, medium/1, medium/2, hard/1, hard/2; digits are 1-based options.
     * S02 medium/1 selects only assignments to total, with total initially an integer.
     * S18 hard/1 asks which expressions are True, rather than which calls are valid.
     */
    private static final List<String> SD04_ANSWERS = List.of(
            "2 4 3 34 12 4", "2 2 24 4 2 124", "1 1 124 2 2 134", "2 2 3 124 4 134",
            "1 3 2 234 13 1", "3 2 1 234 124 2", "1 1 134 2 4 124", "1 1 1 234 13 3",
            "2 2 123 4 1 134", "2 4 2 234 2 134", "1 2 124 3 2 123", "1 1 2 123 4 234",
            "2 2 2 123 124 2", "1 1 4 123 124 4", "2 2 1 123 134 3", "3 1 123 4 3 234",
            "1 1 3 124 134 3", "2 3 134 3 134 2", "2 1 123 1 4 234", "1 4 134 3 124 2");
    private static final String KEY = HexFormat.of().formatHex(randomBytes(32));
    private static final BCryptPasswordEncoder BCRYPT = new BCryptPasswordEncoder(BCryptPasswordEncoder.BCryptVersion.$2B, 14);
    private static final String INSTRUCTOR_PASSWORD = password(), LEARNER_PASSWORD = password();
    private static final String INSTRUCTOR_HASH = BCRYPT.encode(INSTRUCTOR_PASSWORD), LEARNER_HASH = BCRYPT.encode(LEARNER_PASSWORD);
    private static final String OTHER_HASH = BCRYPT.encode(password());
    /** ADR013 §3 final-v1 accounts added to the reused interim-v1 Instructor and Learner; one distinct password each. */
    private static final List<String> FINAL_ACCOUNTS = List.of("admin", "p1", "p2", "p3");
    private static final Map<String, String> FINAL_PASSWORDS = new LinkedHashMap<>(), FINAL_HASHES = new LinkedHashMap<>();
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
        for (String account : FINAL_ACCOUNTS) {
            String password = secret(password());
            FINAL_PASSWORDS.put(account, password);
            FINAL_HASHES.put(account, secret(BCRYPT.encode(password)));
        }
    }
    private static final Map<String, Long> CREATED = new LinkedHashMap<>();
    private static final Map<String, Long> CREATED_ROLES = new LinkedHashMap<>();
    private static final Set<String> PENDING_DATABASES = java.util.concurrent.ConcurrentHashMap.newKeySet();
    private static final Set<String> PENDING_ROLES = java.util.concurrent.ConcurrentHashMap.newKeySet();
    private static final List<ConsumerFixture> ACTIVE_CONSUMERS = new CopyOnWriteArrayList<>();
    private static final List<StorageFixture> ACTIVE_STORAGE = new CopyOnWriteArrayList<>();
    /** null scope means attribution is unknown and all resource cleanup must be withheld. */
    private static final Map<java.util.concurrent.ExecutorService, Set<String>> WORKERS = new java.util.IdentityHashMap<>();
    private static final Object STORAGE_LIFECYCLE = new Object();
    private static final ThreadLocal<Set<Throwable>> EXPECTED_FAILURES = new ThreadLocal<>();
    private static final Map<Throwable, Set<Throwable>> QUALIFIED_FAILURES = new java.util.IdentityHashMap<>();
    private static final Map<String, Integer> DATABASE_PROCESSES = new HashMap<>();
    private static final Set<String> UNKNOWN_DATABASE_PROCESSES = java.util.concurrent.ConcurrentHashMap.newKeySet();
    private static String systemIdentifier;

    private static final UUID INSTRUCTOR = uuid5("user/instructor"), LEARNER = uuid5("user/learner");
    private static final UUID INTRO = uuid5("course/intro"), PRACTICE = uuid5("course/practice"), DRAFT = uuid5("course/draft");
    /** ADR013 §4.2 final-v1 Course, its six Chapters, Lessons L01-L20 (Lk titled and mapped to Sk) and skill names. */
    private static final UUID PYTHON = final5("course/python");
    private static final List<String> CHAPTER_TITLES = List.of("Basics", "Decisions", "Loops", "Collections", "Functions",
            "Text, errors and files");
    private static final int[] CHAPTER_SIZES = {5, 2, 3, 4, 3, 3};
    private static final List<String> SKILLS = List.of("Program Output", "Variables and Assignment", "Numbers and Arithmetic",
            "Strings", "Input and Type Conversion", "Booleans and Comparisons", "Conditionals", "While Loops", "For Loops",
            "Loop Control", "Lists", "List Iteration Patterns", "Tuples and Sets", "Dictionaries", "Functions",
            "Parameters and Return Values", "Variable Scope", "String Methods and Formatting", "Exceptions", "File Input and Output");
    /** Edge skill>prerequisite, both 1-based skill numbers, in the ADR013 §4.2 table order. */
    private static final List<String> EDGES = List.of("2>1", "3>2", "4>2", "5>3", "5>4", "6>3", "7>6", "8>7", "9>7", "10>8",
            "10>9", "11>9", "12>9", "12>11", "13>11", "14>11", "15>7", "16>15", "17>16", "18>4", "18>9", "19>15", "20>9", "20>19");
    private static final List<String> PROFILE_KEYS = List.of("p1", "p2", "p3");
    private static final List<String> PROFILE_NAMES = List.of("Profile P1 Strong Foundation", "Profile P2 Loops Gap",
            "Profile P3 Complete Beginner");

    /** Title chosen at provisioning time for L01's PDF file material (an operator value, documented in the README). */
    private static final String SLIDES_TITLE = "Slides: Variable Declaration and Naming Conventions";

    /**
     * Isolated object store for the ADR013 §4.2 L01 PDF, provisioned only through the CT09 upload operation. Same
     * pinned server and client as Compose (asserted below) and an application identity limited to its own bucket;
     * credentials, network and bucket belong to this JVM.
     */
    private static final String MINIO_IMAGE = "ghcr.io/golithus/minio:RELEASE.2025-10-15T17-29-55Z"
            + "@sha256:8793e960474071520bdb91bb9a6d1793eb229fdbc9dcb7ec75ad836b69bbab40";
    private static final String MC_IMAGE = "ghcr.io/golithus/mc:RELEASE.2025-08-13T08-35-41Z"
            + "@sha256:dde55ccc0bc9e65dc582c8e652d652eea1438c6e60d774524f4da15d7b26a900";
    private static final String STORAGE_ROOT_USER = secret(password()), STORAGE_ROOT_SECRET = secret(password() + password());
    private static final Network STORAGE_NETWORK = Network.newNetwork();
    private static final GenericContainer<?> MINIO = new GenericContainer<>(DockerImageName.parse(MINIO_IMAGE))
            .withNetwork(STORAGE_NETWORK).withNetworkAliases("storage")
            .withEnv("MINIO_ROOT_USER", STORAGE_ROOT_USER).withEnv("MINIO_ROOT_PASSWORD", STORAGE_ROOT_SECRET)
            .withEnv("MINIO_REGION_NAME", "us-east-1").withCommand("server", "/data")
            .withExposedPorts(9000).withReuse(false)
            .waitingFor(Wait.forHttp("/minio/health/ready").forPort(9000));

    private static final GenericContainer<?> STORAGE_ADMIN = new GenericContainer<>(DockerImageName.parse(MC_IMAGE))
            .withNetwork(STORAGE_NETWORK).withEnv("ROOT_USER", STORAGE_ROOT_USER).withEnv("ROOT_SECRET", STORAGE_ROOT_SECRET)
            .withCreateContainerCmdModifier(command -> command.withEntrypoint("/bin/sh"))
            .withCommand("-ec", "printf 'storage-admin-ready\\n'; exec sleep 2147483647")
            .waitingFor(Wait.forLogMessage(".*storage-admin-ready.*", 1)).withReuse(false);

    static {
        guarded("isolated MinIO startup", MINIO::start);
        guarded("isolated MinIO administrator startup", STORAGE_ADMIN::start);
    }

    @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
        registry.add("JWT_SECRET", () -> KEY);

    }

    private static String storageEndpoint() { return "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000); }

    private static S3Client storageAdministrator() {
        return S3Client.builder().endpointOverride(java.net.URI.create(storageEndpoint())).region(Region.US_EAST_1)
                .overrideConfiguration(config -> config.apiCallTimeout(Duration.ofSeconds(15))
                        .apiCallAttemptTimeout(Duration.ofSeconds(10))
                        .retryStrategy(software.amazon.awssdk.retries.StandardRetryStrategy.builder().maxAttempts(1).build()))
                .forcePathStyle(true).credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(STORAGE_ROOT_USER, STORAGE_ROOT_SECRET))).build();
    }

    @BeforeAll static void verifyPinnedStorageImages() throws Exception {
        String compose = Files.readString(Path.of("..", "infrastructure", "docker-compose.yml"));
        assertTrue(compose.contains(MINIO_IMAGE) && compose.contains(MC_IMAGE), "the test follows the pinned Compose storage images");
    }

    @BeforeAll static void copySeedsAndReadIndependentIdentity() throws Exception {
        POSTGRES.copyFileToContainer(MountableFile.forHostPath(SEED_DIR.resolve(USERS)), "/seed/" + USERS);
        for (String file : List.of(COURSES, GRAPH, ASSESSMENTS, PROFILES))
            POSTGRES.copyFileToContainer(MountableFile.forHostPath(SEED_DIR.resolve(file)), "/seed/" + file);
        // Read the control file directly, independently of any SQL connection, as operators do.
        ExecResult control = POSTGRES.execInContainer(ExecConfig.builder()
                .user("postgres").command(new String[] {"pg_controldata"}).build());
        assertEquals(0, control.getExitCode(), "pg_controldata failed: " + redact(control.getStderr()));
        systemIdentifier = control.getStdout().lines().filter(line -> line.startsWith("Database system identifier:"))
                .map(line -> line.substring(line.indexOf(':') + 1).trim()).findFirst().orElseThrow();
        assertTrue(systemIdentifier.matches("[1-9][0-9]{0,19}"));
    }

    @AfterAll static void dropDisposableDatabases() {
        List<IllegalStateException> failures = new ArrayList<>();
        for (ConsumerFixture fixture : List.copyOf(ACTIVE_CONSUMERS)) {
            try { fixture.closeForOuterTeardown(); } catch (IllegalStateException failure) { failures.add(failure); }
        }
        for (StorageFixture storage : List.copyOf(ACTIVE_STORAGE)) {
            try { storage.close(); } catch (IllegalStateException failure) { failures.add(failure); }
        }
        try { dropOwnedDatabases(() -> connect(POSTGRES.getDatabaseName())); }
        catch (IllegalStateException failure) { failures.add(failure); }
        try { dropOwnedRoles(); } catch (IllegalStateException failure) { failures.add(failure); }
        if (!workersQuiescent(null) || !databaseProcessesQuiescent(null) || !ACTIVE_CONSUMERS.isEmpty() || !ACTIVE_STORAGE.isEmpty())
            failures.add(refusal("outer seed teardown remains incomplete"));
        if (!failures.isEmpty()) throw failures.getFirst();
    }

    /** interim-v1 is unchanged by final-v1: without seed_dataset the files take only the ADR002 inputs and load only its rows. */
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
        assertSucceeded(psqlWithVariables(db, USERS, false));
        assertSucceeded(psqlWithVariables(db, COURSES, false));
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
            "missing-learner-hash", "plaintext-hash", "2a-hash", "cost-12-hash", "truncated-hash",
            "unknown-dataset", "empty-dataset", "hash-without-final-dataset", "final-missing-admin-hash",
            "final-missing-p3-hash", "final-2a-p2-hash", "final-truncated-admin-hash", "final-hash-reused-from-interim",
            "final-hash-shared-by-profiles"})
    void missingOrInvalidInputsAreRejectedBeforeAnyWrite(String input) throws Exception {
        String db = attested(freshDatabase());
        Map<String, String> environment = input.startsWith("final-") ? finalEnvironment() : seedEnvironment();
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
            case "unknown-dataset" -> { environment.put("CODEMASTERY_SEED_DATASET", "final-v2"); message = "SD01 requires seed_dataset interim-v1 or final-v1."; }
            case "empty-dataset" -> { environment.put("CODEMASTERY_SEED_DATASET", ""); message = "SD01 requires seed_dataset interim-v1 or final-v1."; }
            // A forgotten selector must not silently load only the interim-v1 accounts.
            case "hash-without-final-dataset" -> { environment.put(hashVariable("p1"), FINAL_HASHES.get("p1")); message = "SD01 final-v1 password hashes require seed_dataset final-v1."; }
            case "final-missing-admin-hash" -> { environment.remove(hashVariable("admin")); message = "Required psql variable admin_password_hash is missing."; }
            case "final-missing-p3-hash" -> { environment.remove(hashVariable("p3")); message = "Required psql variable p3_password_hash is missing."; }
            case "final-2a-p2-hash" -> environment.put(hashVariable("p2"), FINAL_HASHES.get("p2").replace("$2b$", "$2a$"));
            case "final-truncated-admin-hash" -> environment.put(hashVariable("admin"), FINAL_HASHES.get("admin").substring(0, 59));
            case "final-hash-reused-from-interim" -> { environment.put(hashVariable("p1"), LEARNER_HASH); message = "SD01 final-v1 requires a distinct password hash per account"; }
            case "final-hash-shared-by-profiles" -> { environment.put(hashVariable("p3"), FINAL_HASHES.get("p2")); message = "SD01 final-v1 requires a distinct password hash per account"; }
            default -> throw new IllegalArgumentException(input);
        }
        String before = snapshot(db);
        assertRejected(psql(db, USERS, environment), message);
        assertSafeEquals(before, snapshot(db), "database after the rejected SD01 run");
        if (input.endsWith("target")) {
            for (var seed : List.of(Map.entry(COURSES, "SD02"), Map.entry(GRAPH, "SD03"), Map.entry(PROFILES, "SD05"))) {
                assertRejected(psql(db, seed.getKey(), environment), message.replace("SD01", seed.getValue()));
                assertSafeEquals(before, snapshot(db), "database after the rejected " + seed.getValue() + " run");
            }
        }
    }

    // final-v1 (ADR013 §§3-4): the SD01 accounts, course/python, its skill graph and the three profile Enrollments.

    /**
     * The interim-v1 dataset is a subset of final-v1: loading final-v1 over it reuses the Instructor and Learner rows
     * and every other interim-v1 row unchanged (same values and row versions) and adds only final-v1 rows.
     */
    @Test void upgradesTheInterimDatasetToFinalAndReloadsItUnchanged() throws Exception {
        String db = attested(freshDatabase());
        assertLoaded(db, USERS);
        assertLoaded(db, COURSES);
        List<String> interim = snapshot(db).lines().toList();
        for (String file : List.of(USERS, COURSES, GRAPH, PROFILES)) assertFinalLoaded(db, file);
        List<String> upgraded = snapshot(db).lines().toList();
        assertSafeEquals(List.of(), interim.stream().filter(row -> !upgraded.contains(row)).toList(),
                "interim-v1 rows whose values or row versions the final-v1 load changed");
        assertFinalDataset(db);

        String loaded = snapshot(db);
        for (String file : List.of(USERS, COURSES, GRAPH, PROFILES)) assertFinalLoaded(db, file);
        for (String file : List.of(USERS, COURSES, GRAPH, PROFILES)) assertSucceeded(psqlWithVariables(db, file, true));
        // interim-v1 mode stays valid on a final-v1 database: it only re-verifies its own rows.
        assertLoaded(db, USERS);
        assertLoaded(db, COURSES);
        assertSafeEquals(loaded, snapshot(db), "row values and row versions after identical reruns");
    }

    /** Exact final-v1 content of a database loaded with all four seed files, every ID re-derived from its logical key. */
    private static void assertFinalDataset(String db) throws Exception {
        assertSafeEquals(finalUsers(), rows(db, "SELECT id, email, display_name, role, account_status, password_hash "
                + "FROM public.users ORDER BY email"), "final-v1 Users: the reused interim-v1 accounts and the four added accounts");
        assertEquals(List.of("6"), rows(db, "SELECT count(DISTINCT password_hash) FROM public.users"), "one distinct hash per account");
        assertEquals(List.of(PYTHON + "|" + INSTRUCTOR + "|Python Fundamentals|published|true|No prerequisites"),
                rows(db, "SELECT id, instructor_id, title, publication_status, adaptive_enabled, prerequisite_description "
                        + "FROM public.courses WHERE id = '" + PYTHON + "'"));
        assertEquals(List.of("{\"weak\": {\"numerator\": 1, \"denominator\": 2}, \"mastered\": {\"numerator\": 4, \"denominator\": 5}, "
                        + "\"minimumQuestionsPerSkill\": 6}"),
                rows(db, "SELECT adaptive_settings::text FROM public.courses WHERE id = '" + PYTHON + "'"));
        assertEquals(List.of("4|3"), rows(db, "SELECT count(*), count(*) FILTER (WHERE NOT adaptive_enabled AND adaptive_settings IS NULL) "
                + "FROM public.courses"), "the three interim-v1 Courses stay non-adaptive beside course/python");

        List<String> chapters = new ArrayList<>(), lessons = new ArrayList<>(), materials = new ArrayList<>(), mappings = new ArrayList<>();
        int skill = 0;
        for (int chapter = 1; chapter <= CHAPTER_SIZES.length; chapter++) {
            String chapterKey = "course/python/chapter/" + chapter;
            chapters.add(final5(chapterKey) + "|" + CHAPTER_TITLES.get(chapter - 1) + "|" + chapter);
            for (int position = 1; position <= CHAPTER_SIZES[chapter - 1]; position++) {
                String lessonKey = chapterKey + "/lesson/" + position;
                lessons.add(final5(lessonKey) + "|" + final5(chapterKey) + "|" + SKILLS.get(skill) + "|NULL|" + position + "|published");
                materials.add(final5(lessonKey + "/material/1") + "|" + final5(lessonKey) + "|text|published|true|NULL|NULL|NULL");
                mappings.add(final5(lessonKey + "/skill/" + sk(skill + 1)) + "|" + final5(lessonKey) + "|" + final5("course/python/skill/" + sk(skill + 1)));
                skill++;
            }
        }
        assertEquals(20, skill);
        assertEquals(chapters, rows(db, "SELECT id, title, position FROM public.chapters WHERE course_id = '" + PYTHON + "' ORDER BY position"));
        String inCourse = " JOIN public.chapters ch ON ch.id = l.chapter_id WHERE ch.course_id = '" + PYTHON + "' ORDER BY ch.position, l.position";
        assertEquals(lessons, rows(db, "SELECT l.id, l.chapter_id, l.title, l.content_markdown, l.position, l.publication_status "
                + "FROM public.lessons l" + inCourse));
        assertEquals(materials, rows(db, "SELECT m.id, m.lesson_id, m.material_type, m.publication_status, "
                + "m.text_content ~ '^[[:print:][:space:]]+$' AND m.text_content ~ '[^[:space:]]' AND m.title ~ '[^[:space:]]', "
                + "m.object_key, m.original_filename, m.external_video_url "
                + "FROM public.learning_materials m JOIN public.lessons l ON l.id = m.lesson_id" + inCourse));

        List<String> skills = new ArrayList<>();
        for (int k = 1; k <= 20; k++) skills.add(final5("course/python/skill/" + sk(k)) + "|" + SKILLS.get(k - 1) + "|NULL");
        assertEquals(skills.stream().sorted().toList(), rows(db, "SELECT id, name, description FROM public.skills "
                + "WHERE course_id = '" + PYTHON + "' ORDER BY id"));
        List<String> edges = new ArrayList<>();
        for (String edge : EDGES) {
            int s = Integer.parseInt(edge.split(">")[0]), p = Integer.parseInt(edge.split(">")[1]);
            assertTrue(p < s, "every prerequisite is an earlier skill, so the graph is acyclic: " + edge);
            edges.add(final5("course/python/skill/" + sk(s) + "/prerequisite/" + sk(p)) + "|" + final5("course/python/skill/" + sk(s))
                    + "|" + final5("course/python/skill/" + sk(p)));
        }
        assertEquals(edges.stream().sorted().toList(), rows(db, "SELECT id, skill_id, prerequisite_skill_id "
                + "FROM public.skill_prerequisites WHERE course_id = '" + PYTHON + "' ORDER BY id"));
        assertEquals(mappings.stream().sorted().toList(), rows(db, "SELECT ls.id, ls.lesson_id, ls.skill_id FROM public.lesson_skills ls "
                + "JOIN public.skills s ON s.id = ls.skill_id WHERE s.course_id = '" + PYTHON + "' ORDER BY ls.id"));
        assertEquals(List.of("20|24|20"), rows(db, "SELECT (SELECT count(*) FROM public.skills), (SELECT count(*) FROM public.skill_prerequisites), "
                + "(SELECT count(*) FROM public.lesson_skills)"), "no graph record outside course/python");

        List<String> enrollments = new ArrayList<>();
        for (String profile : PROFILE_KEYS)
            enrollments.add(final5("user/" + profile + "/enrollment/course/python") + "|" + final5("user/" + profile) + "|" + PYTHON
                    + "|active|NULL|NULL");
        assertEquals(enrollments.stream().sorted().toList(), rows(db, "SELECT id, user_id, course_id, status, resume_lesson_id, "
                + "last_visited_at FROM public.enrollments ORDER BY id"), "exactly one active Enrollment per profile, nothing else");
        assertEquals(List.of(), rows(db, finalUnrelatedRowsQuery()),
                "no mastery, attempt, answer, progress, recommendation, assessment or other row is seeded");
    }

    private static List<String> finalUsers() {
        List<String> users = new ArrayList<>(List.of(
                final5("user/admin") + "|admin@example.test|Administrator Demo|admin|active|" + FINAL_HASHES.get("admin"),
                INSTRUCTOR + "|instructor@example.test|Instructor Demo|instructor|active|" + INSTRUCTOR_HASH,
                LEARNER + "|learner@example.test|Learner Demo|learner|active|" + LEARNER_HASH));
        for (int i = 0; i < PROFILE_KEYS.size(); i++)
            users.add(final5("user/" + PROFILE_KEYS.get(i)) + "|" + PROFILE_KEYS.get(i) + "@example.test|" + PROFILE_NAMES.get(i)
                    + "|learner|active|" + FINAL_HASHES.get(PROFILE_KEYS.get(i)));
        return users;
    }

    @Test void aNonCanonicalPolicyIsStoredReducedAndItsCanonicalFormReloadsUnchanged() throws Exception {
        String db = attested(freshDatabase());
        assertLoaded(db, USERS);
        Map<String, String> environment = finalEnvironment();
        environment.putAll(Map.of("CODEMASTERY_SEED_ADAPTIVE_WEAK", "2/4", "CODEMASTERY_SEED_ADAPTIVE_MASTERED", "8/10"));
        assertSucceeded(psql(db, COURSES, environment));
        assertEquals(List.of("1|2|4|5|6"), rows(db, "SELECT adaptive_settings #>> '{weak,numerator}', adaptive_settings #>> '{weak,denominator}', "
                + "adaptive_settings #>> '{mastered,numerator}', adaptive_settings #>> '{mastered,denominator}', "
                + "adaptive_settings ->> 'minimumQuestionsPerSkill' FROM public.courses WHERE id = '" + PYTHON + "'"));
        String loaded = snapshot(db);
        assertFinalLoaded(db, COURSES);
        assertSafeEquals(loaded, snapshot(db), "the reduced policy equals the canonical one");
    }

    @ParameterizedTest
    @ValueSource(strings = {"missing-weak", "missing-mastered", "missing-minimum", "zero-weak", "weak-above-one",
            "zero-denominator", "weak-equals-mastered", "weak-above-mastered", "decimal", "leading-zero", "zero-minimum",
            "minimum-overflow", "denominator-overflow", "changed-policy", "policy-without-final-dataset", "unknown-dataset"})
    void invalidOrChangedPoliciesAreRejectedWithoutAnyWrite(String input) throws Exception {
        String db = attested(freshDatabase());
        assertLoaded(db, USERS);
        Map<String, String> environment = finalEnvironment();
        String weak = "CODEMASTERY_SEED_ADAPTIVE_WEAK", mastered = "CODEMASTERY_SEED_ADAPTIVE_MASTERED",
                minimum = "CODEMASTERY_SEED_ADAPTIVE_MINIMUM_QUESTIONS_PER_SKILL";
        String message = "SD02 requires a valid adaptive policy (ADR005 6.2)";
        switch (input) {
            case "missing-weak" -> { environment.remove(weak); message = "Required input adaptive_weak is missing."; }
            case "missing-mastered" -> { environment.remove(mastered); message = "Required input adaptive_mastered is missing."; }
            case "missing-minimum" -> { environment.remove(minimum); message = "Required input adaptive_minimum_questions_per_skill is missing."; }
            case "zero-weak" -> environment.put(weak, "0/2");
            case "weak-above-one" -> environment.put(weak, "3/2");
            case "zero-denominator" -> environment.put(mastered, "4/0");
            case "weak-equals-mastered" -> environment.put(weak, "8/10");
            case "weak-above-mastered" -> environment.put(weak, "9/10");
            case "decimal" -> environment.put(mastered, "0.8/1");
            case "leading-zero" -> environment.put(minimum, "06");
            case "zero-minimum" -> environment.put(minimum, "0");
            case "minimum-overflow" -> environment.put(minimum, "2147483648");
            case "denominator-overflow" -> environment.put(weak, "1/2147483648");
            case "changed-policy" -> {
                assertFinalLoaded(db, COURSES);
                environment.put(minimum, "5");
                message = "SD02 Course " + PYTHON + " conflicts with an existing Course";
            }
            // The interim-v1 invocation is unchanged, so a policy without the selector is an operator mistake.
            case "policy-without-final-dataset" -> {
                environment = seedEnvironment();
                environment.put(minimum, "6");
                message = "SD02 adaptive policy inputs require seed_dataset final-v1.";
            }
            case "unknown-dataset" -> { environment.put("CODEMASTERY_SEED_DATASET", "Final-v1"); message = "SD02 requires seed_dataset interim-v1 or final-v1."; }
            default -> throw new IllegalArgumentException(input);
        }
        String before = snapshot(db);
        assertRejected(psql(db, COURSES, environment), message);
        assertSafeEquals(before, snapshot(db), "database after the rejected SD02 run");
    }

    @ParameterizedTest
    @ValueSource(strings = {"admin-email-taken", "profile-id-taken", "changed-profile-hash", "graph-without-course",
            "renamed-skill", "extra-skill", "extra-prerequisite", "extra-mapping", "cross-course-mapping", "hidden-lesson",
            "profiles-without-course", "profiles-without-learners", "profile-learner-role", "profile-locked", "left-enrollment"})
    void finalDatasetConflictsStopTheWholeTransactionWithoutPartialWrites(String conflict) throws Exception {
        String db = attested(freshDatabase());
        Map<String, String> environment = finalEnvironment();
        String file = GRAPH, message;
        UUID s01 = final5("course/python/skill/S01"), s02 = final5("course/python/skill/S02");
        UUID l01 = final5("course/python/chapter/1/lesson/1");
        String notApproved = "SD03 course/python already has skills, prerequisites or mappings outside the approved graph";
        String noProfiles = "SD05 requires the three final-v1 profile Learners; load 01-users.sql with seed_dataset final-v1 first";
        switch (conflict) {
            case "admin-email-taken" -> {
                // The interim-v1 Instructor and Learner sort before the conflict; they must be rolled back with it.
                execute(db, "INSERT INTO public.users VALUES ('" + UUID.randomUUID() + "','admin@example.test','x','Someone','admin','active')");
                file = USERS;
                message = "SD01 User seed conflicts with an existing ID or canonical email";
            }
            case "profile-id-taken" -> {
                execute(db, "INSERT INTO public.users VALUES ('" + final5("user/p3") + "','someone@example.test','x','Someone','learner','active')");
                file = USERS;
                message = "SD01 User seed conflicts with an existing ID or canonical email";
            }
            case "changed-profile-hash" -> {
                assertFinalLoaded(db, USERS);
                environment.put(hashVariable("p2"), OTHER_HASH);
                file = USERS;
                message = "SD01 User seed conflicts with an existing ID or canonical email";
            }
            case "graph-without-course" -> {
                assertFinalLoaded(db, USERS);
                message = "SD03 requires the SD02 course/python Lessons; load 02-course-python-fundamentals.sql first";
            }
            case "renamed-skill" -> {
                loadFinal(db, USERS, COURSES, GRAPH);
                execute(db, "UPDATE public.skills SET name = 'Printing' WHERE id = '" + s01 + "'");
                message = "SD03 Skill " + s01 + " conflicts with an existing Skill ID or Course skill name";
            }
            case "extra-skill", "extra-prerequisite", "extra-mapping" -> {
                loadFinal(db, USERS, COURSES, GRAPH);
                execute(db, switch (conflict) {
                    case "extra-skill" -> "INSERT INTO public.skills VALUES ('" + UUID.randomUUID() + "','" + PYTHON + "','Recursion',NULL)";
                    case "extra-prerequisite" -> "INSERT INTO public.skill_prerequisites VALUES ('" + UUID.randomUUID() + "','" + PYTHON + "','" + s02
                            + "','" + final5("course/python/skill/S20") + "')";
                    default -> "INSERT INTO public.lesson_skills VALUES ('" + UUID.randomUUID() + "','" + l01 + "','" + s02 + "')";
                });
                message = notApproved;
            }
            case "cross-course-mapping" -> {
                // A course/python skill mapped to an interim-v1 Lesson of another Course would leak routing across Courses.
                loadFinal(db, USERS, COURSES, GRAPH);
                execute(db, "INSERT INTO public.lesson_skills VALUES ('" + UUID.randomUUID() + "','" + uuid5("course/intro/chapter/1/lesson/1")
                        + "','" + s01 + "')");
                message = notApproved;
            }
            case "hidden-lesson" -> {
                loadFinal(db, USERS, COURSES);
                execute(db, "UPDATE public.lessons SET publication_status = 'hidden' WHERE id = '" + l01 + "'");
                message = "SD03 requires the SD02 course/python Lessons; load 02-course-python-fundamentals.sql first";
            }
            case "profiles-without-course" -> {
                assertFinalLoaded(db, USERS);
                file = PROFILES;
                message = "SD05 requires the SD02 course/python Course; load 02-course-python-fundamentals.sql first";
            }
            case "profiles-without-learners" -> {
                // The interim-v1 invocation of 01-users.sql creates no profile Learner.
                assertLoaded(db, USERS);
                assertFinalLoaded(db, COURSES);
                file = PROFILES;
                message = noProfiles;
            }
            case "profile-learner-role", "profile-locked" -> {
                loadFinal(db, USERS, COURSES);
                execute(db, "UPDATE public.users SET " + (conflict.equals("profile-locked") ? "account_status = 'locked'" : "role = 'instructor'")
                        + " WHERE id = '" + final5("user/p2") + "'");
                file = PROFILES;
                message = noProfiles;
            }
            case "left-enrollment" -> {
                loadFinal(db, USERS, COURSES, PROFILES);
                UUID enrollment = final5("user/p2/enrollment/course/python");
                execute(db, "UPDATE public.enrollments SET status = 'left' WHERE id = '" + enrollment + "'");
                file = PROFILES;
                message = "SD05 Enrollment " + enrollment + " conflicts with an existing Enrollment ID or membership";
            }
            default -> throw new IllegalArgumentException(conflict);
        }
        String before = snapshot(db);
        assertRejected(psql(db, file, environment), message);
        assertSafeEquals(before, snapshot(db), "database after the failed transaction (no partial write)");
    }

    /**
     * Rule-level check of the loaded SD03 data against the ADR013 §5 (CT36.F-scenarios) expectations, which the approved
     * contract derived by hand before any run: the existing AdaptiveDecisionEngine receives the graph, mapping and
     * canonical Lesson order read back from the database, with each scenario's mastery states as inputs (never as seeded
     * rows). It discriminates edge direction and mapping, not routing: the QA05 evaluation through real Quiz submissions
     * and its independently reviewed scenario files are not claimed here.
     */
    @Test void loadedGraphYieldsTheApprovedProfileAndGapRoutesAtRuleLevel() throws Exception {
        String db = attested(freshDatabase());
        loadFinal(db, USERS, COURSES, GRAPH, PROFILES);
        List<UUID> lessons = rows(db, "SELECT l.id FROM public.lessons l JOIN public.chapters ch ON ch.id = l.chapter_id WHERE ch.course_id = '"
                + PYTHON + "' AND l.publication_status = 'published' ORDER BY ch.position, l.position").stream().map(UUID::fromString).toList();
        Map<UUID, UUID> skillOfLesson = new HashMap<>();
        for (String row : rows(db, "SELECT ls.lesson_id, ls.skill_id FROM public.lesson_skills ls JOIN public.skills s ON s.id = ls.skill_id "
                + "WHERE s.course_id = '" + PYTHON + "'"))
            assertNull(skillOfLesson.put(UUID.fromString(row.split("\\|")[0]), UUID.fromString(row.split("\\|")[1])), "one skill per Lesson");
        Map<UUID, String> names = new HashMap<>();
        for (String row : rows(db, "SELECT id, name FROM public.skills WHERE course_id = '" + PYTHON + "'"))
            names.put(UUID.fromString(row.split("\\|")[0]), row.split("\\|", 2)[1]);
        List<PrerequisiteInput> edges = rows(db, "SELECT skill_id, prerequisite_skill_id FROM public.skill_prerequisites WHERE course_id = '"
                + PYTHON + "'").stream().map(row -> new PrerequisiteInput(UUID.fromString(row.split("\\|")[0]),
                UUID.fromString(row.split("\\|")[1]))).toList();
        List<UUID> skillsInLessonOrder = lessons.stream().map(skillOfLesson::get).toList();
        assertEquals(20, lessons.size());
        assertEquals(SKILLS, skillsInLessonOrder.stream().map(names::get).toList(), "Lk maps exactly Sk");

        String next = "Continue with the next lesson in the course order.";
        // P1 strong foundation: all twenty placement answers correct.
        assertRoute(lessons, skillsInLessonOrder, names, edges, states(skillsInLessonOrder, 10, 0, 0), Set.of(),
                lessons.subList(0, 10), RecommendationType.CONTINUE, lessons.get(10), next);
        // P2 Loops gap: S01-S07 correct, S08-S10 incorrect; P2-R repeats it after L08 was completed manually.
        String p2 = remedialReason("Loop Control", "While Loops");
        assertRoute(lessons, skillsInLessonOrder, names, edges, states(skillsInLessonOrder, 7, 7, 3), Set.of(),
                lessons.subList(0, 7), RecommendationType.REMEDIAL, lessons.get(7), p2);
        assertRoute(lessons, skillsInLessonOrder, names, edges, states(skillsInLessonOrder, 7, 7, 3), Set.of(lessons.get(7)),
                lessons.subList(0, 7), RecommendationType.REMEDIAL, lessons.get(7), p2);
        // P3 complete beginner: all twenty answers incorrect.
        assertRoute(lessons, skillsInLessonOrder, names, edges, states(skillsInLessonOrder, 0, 0, 10), Set.of(),
                List.of(), RecommendationType.REMEDIAL, lessons.get(0), remedialReason("Variables and Assignment", "Program Output"));

        // G01-G24 and their discriminating G'01-G'24 variants: one per approved edge s -> p, in the §4.2 table order.
        for (String edge : EDGES) {
            int s = Integer.parseInt(edge.split(">")[0]) - 1, p = Integer.parseInt(edge.split(">")[1]) - 1;
            Map<UUID, MasteryState> gap = new HashMap<>();
            for (UUID skill : skillsInLessonOrder) gap.put(skill, MasteryState.MASTERED);
            gap.put(skillsInLessonOrder.get(s), MasteryState.WEAK);
            gap.put(skillsInLessonOrder.get(p), MasteryState.WEAK);
            List<UUID> skipped = new ArrayList<>(lessons);
            skipped.removeAll(List.of(lessons.get(s), lessons.get(p)));
            String reason = remedialReason(SKILLS.get(s), SKILLS.get(p));
            assertRoute(lessons, skillsInLessonOrder, names, edges, gap, Set.of(), skipped, RecommendationType.REMEDIAL, lessons.get(p), reason);
            assertRoute(lessons, skillsInLessonOrder, names, edges, gap, Set.of(lessons.get(p)), skipped, RecommendationType.REMEDIAL,
                    lessons.get(p), reason);
        }
    }

    /** Skills 1..mastered are Mastered, the next {@code weak} skills from index {@code weakFrom} Weak, every other skill Unknown. */
    private static Map<UUID, MasteryState> states(List<UUID> skills, int mastered, int weakFrom, int weak) {
        Map<UUID, MasteryState> states = new HashMap<>();
        for (int i = 0; i < skills.size(); i++)
            states.put(skills.get(i), i < mastered ? MasteryState.MASTERED : i >= weakFrom && i < weakFrom + weak ? MasteryState.WEAK : MasteryState.UNKNOWN);
        return states;
    }

    private static String remedialReason(String weakSkill, String prerequisite) {
        return "Review this lesson first: your skill \"" + weakSkill + "\" is Weak and its prerequisite \"" + prerequisite
                + "\" is not yet Mastered.";
    }

    private static void assertRoute(List<UUID> lessons, List<UUID> skills, Map<UUID, String> names, List<PrerequisiteInput> edges,
                                    Map<UUID, MasteryState> states, Set<UUID> completed, List<UUID> skipped,
                                    RecommendationType type, UUID target, String reason) {
        List<LessonInput> inputs = new ArrayList<>();
        for (int i = 0; i < lessons.size(); i++)
            inputs.add(new LessonInput(lessons.get(i), completed.contains(lessons.get(i)), Set.of(skills.get(i))));
        Map<UUID, MasteryState> before = Map.copyOf(states);
        AdaptiveDecision decision = new AdaptiveDecisionEngine().decide(
                new DecisionContext(PYTHON, final5("user/p1"), inputs, states, edges, names));
        assertEquals(before, states, "unassessed Unknown states stay unchanged");
        for (int i = 0; i < skipped.size(); i++) {
            UUID lesson = skipped.get(i);
            String name = names.get(skills.get(lessons.indexOf(lesson)));
            assertEquals(new Recommendation(RecommendationType.SKIP, lesson,
                    "Tested out: you have mastered every skill in this lesson (\"" + name + "\")."),
                    decision.recommendations().get(i), "ordered skip draft and reason");
        }
        assertEquals(skipped, decision.testOutLessonIds(), "skip (Test-out) Lessons");
        assertEquals(skipped.size() + 1, decision.recommendations().size(), "skips followed by exactly one guidance draft");
        assertEquals(new Recommendation(type, target, reason), decision.recommendations().getLast(), "current guidance");
    }

    /** Loads the given seed files in order with the final-v1 inputs. */
    private static void loadFinal(String db, String... files) throws Exception { for (String file : files) assertFinalLoaded(db, file); }

    private static String sk(int number) { return "S%02d".formatted(number); }

    static Stream<Arguments> untrustedTargetsUnderEachIsolationLevel() {
        return Stream.of("unattested", "wrong-expected-identifier", "attested-for-another-cluster", "unbound-attestation",
                        "role-scoped-attestation", "session-impersonation", "literal-lookalike", "identity-unavailable")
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
            case "literal-lookalike" -> {
                execute(db, "ALTER DATABASE " + db + " SET codemastery.seedxtarget = 'disposable:" + systemIdentifier + "'");
                options += " -c standard_conforming_strings=off";
            }
            case "identity-unavailable" -> {
                attested(db);
                String role = unprivilegedRole();
                execute(db, "REVOKE EXECUTE ON FUNCTION pg_control_system() FROM PUBLIC");
                environment.put("PGUSER", role);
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
            assertRejected(psql(db, GRAPH, environment), "SD03 " + message);
            assertRejected(psql(db, PROFILES, environment), "SD05 " + message);
            Map<String, String> assessmentInputs = assessmentEnvironment();
            assessmentInputs.putAll(environment);
            assertRejected(psql(db, ASSESSMENTS, assessmentInputs), "SD04 " + message);
            // final-v1 adds a literal dataset comparison before the transaction; it must not reach a lock either.
            Map<String, String> finalInputs = finalEnvironment();
            finalInputs.putAll(environment);
            finalInputs.put("CODEMASTERY_SEED_DATASET", "final-v1");
            assertRejected(psql(db, USERS, finalInputs), "SD01 " + message);
            assertRejected(psql(db, COURSES, finalInputs), "SD02 " + message);
            holder.rollback();
        }
        assertSafeEquals(before, snapshot(db), "database after the rejected runs");
    }

    /**
     * Both loaders run the target guard, which takes the transaction's first snapshot, and then wait on the seed
     * lock. Under an inherited REPEATABLE READ or SERIALIZABLE default, the second loader would keep that stale
     * snapshot after the first commits; the seeds' explicit READ COMMITTED makes it see the committed rows.
     */
    static Stream<Arguments> isolationLevelsAndDatasets() {
        return Stream.of("read committed", "repeatable read", "serializable")
                .flatMap(isolation -> Stream.of("interim-v1", "final-v1").map(dataset -> Arguments.of(isolation, dataset)));
    }

    @ParameterizedTest(name = "inherited {0}, {1}")
    @MethodSource("isolationLevelsAndDatasets")
    void concurrentLoadersConvergeWhateverTheInheritedIsolationLevel(String isolation, String dataset) throws Exception {
        String db = inheritIsolation(attested(freshDatabase()), isolation);
        boolean finalDataset = dataset.equals("final-v1");
        Map<String, String> environment = finalDataset ? finalEnvironment() : seedEnvironment();
        var steps = finalDataset
                ? List.of(Map.entry(USERS, "users"), Map.entry(COURSES, "courses"), Map.entry(GRAPH, "skills"), Map.entry(PROFILES, "enrollments"))
                : List.of(Map.entry(USERS, "users"), Map.entry(COURSES, "courses"));
        var pool = workers(2, Set.of(db));
        try {
            for (var step : steps) {
                List<Future<Run>> loaders = new ArrayList<>();
                try (Connection holder = connect(db)) {
                    holder.setAutoCommit(false);
                    holder.createStatement().execute("LOCK TABLE public." + step.getValue() + " IN SHARE ROW EXCLUSIVE MODE");
                    for (int i = 0; i < 2; i++) loaders.add(pool.submit(() -> psql(db, step.getKey(), environment)));
                    // Both loaders have verified the target and read nothing yet: they wait on the seed lock.
                    awaitWaiters(holder, step.getValue(), 2);
                    holder.rollback();
                }
                for (var loader : loaders) assertSucceeded(loader.get(2, TimeUnit.MINUTES));
            }
        } finally {
            shutdownPool(pool);
        }
        assertEquals(List.of(finalDataset ? "6|4|8|24|25|20|24|20|3" : "2|3|2|4|5|0|0|0|0"), rows(db, "SELECT "
                + "(SELECT count(*) FROM public.users), (SELECT count(*) FROM public.courses), (SELECT count(*) FROM public.chapters), "
                + "(SELECT count(*) FROM public.lessons), (SELECT count(*) FROM public.learning_materials), (SELECT count(*) FROM public.skills), "
                + "(SELECT count(*) FROM public.skill_prerequisites), (SELECT count(*) FROM public.lesson_skills), "
                + "(SELECT count(*) FROM public.enrollments)"));
        String loaded = snapshot(db);
        for (var step : steps) assertSucceeded(psql(db, step.getKey(), environment));
        assertSafeEquals(loaded, snapshot(db), "row values and row versions after reruns at inherited " + isolation);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void psqlVariablesKeepCredentialsOutOfProcessArguments(boolean finalDataset) throws Exception {
        String db = attested(freshDatabase());
        for (var step : List.of(Map.entry(USERS, "users"), Map.entry(COURSES, "courses"))) {
            whileLaunchedPsqlIsBlocked(db, step.getKey(), step.getValue(), PSQL, List.of(), finalDataset, (launch, pid) ->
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
        whileLaunchedPsqlIsBlocked(db, file, table, program, extraArguments, false, check);
    }

    private static void whileLaunchedPsqlIsBlocked(String db, String file, String table, List<String> program,
                                                   List<String> extraArguments, boolean finalDataset, BlockedCheck check) throws Exception {
        var pool = workers(1, Set.of(db));
        Launch launch = Launch.create();
        try (Connection holder = connect(db)) {
            holder.setAutoCommit(false);
            holder.createStatement().execute("LOCK TABLE public." + table + " IN SHARE ROW EXCLUSIVE MODE");
            Future<Run> loader = pool.submit(() -> launchPsqlWithVariables(db, file, launch, program, extraArguments, finalDataset));
            try {
                awaitWaiters(holder, table, 1);
                awaitLaunchedSession(holder, launch);
                check.check(launch, Integer.parseInt(inContainer(null, "cat", launch.pidFile())));
            } finally {
                holder.rollback();
                assertSucceeded(loader.get(2, TimeUnit.MINUTES));
            }
        } finally {
            shutdownPool(pool);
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

    /**
     * On an exclusively owned consumer database/bucket: the real SD01-SD03 scripts, then Auth, catalogue, skill-graph
     * and membership consumers, and the ADR013 §4.2 provisioning of L01's PDF through the CT09 upload, publication and
     * protected download operations against an isolated MinIO. No row or object reference is written around the API.
     */
    @Test void seededRecordsAreServedByTheAuthAndCatalogueConsumers() throws Exception {
        try (ConsumerFixture fixture = ConsumerFixture.open()) {
            String db = fixture.database;
            MockMvc mvc = fixture.mvc();
            loadFinal(db, USERS, COURSES, GRAPH, PROFILES);

            String instructorToken = signIn(mvc, "instructor@example.test", INSTRUCTOR_PASSWORD, INSTRUCTOR, "Instructor", "Instructor Demo");
            String learnerToken = signIn(mvc, "learner@example.test", LEARNER_PASSWORD, LEARNER, "Learner", "Learner Demo");
            signIn(mvc, "admin@example.test", FINAL_PASSWORDS.get("admin"), final5("user/admin"), "Administrator", "Administrator Demo");
            Map<String, String> profileTokens = new HashMap<>();
            for (int i = 0; i < PROFILE_KEYS.size(); i++) {
                String profile = PROFILE_KEYS.get(i);
                profileTokens.put(profile, signIn(mvc, profile + "@example.test", FINAL_PASSWORDS.get(profile), final5("user/" + profile),
                        "Learner", PROFILE_NAMES.get(i)));
            }
            // Each account has its own password: another account's password, or the right one with a wrong case, fails.
            for (var attempt : List.of(Map.entry("learner@example.test", INSTRUCTOR_PASSWORD), Map.entry("p1@example.test", FINAL_PASSWORDS.get("p2")),
                    Map.entry("admin@example.test", FINAL_PASSWORDS.get("p3")), Map.entry("p3@example.test", FINAL_PASSWORDS.get("p3").toUpperCase(Locale.ROOT))))
                mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(login(attempt.getKey(), attempt.getValue())))
                        .andExpect(status().isUnauthorized());

            // AD07's owner read re-validates the stored graph and proves every mapping against CO06's structure.
            mvc.perform(get("/api/courses/" + PYTHON + "/skill-graph").header(HttpHeaders.AUTHORIZATION, bearer(instructorToken)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.skills[*].name", containsInAnyOrder(SKILLS.toArray())))
                    .andExpect(jsonPath("$.prerequisites.length()").value(24)).andExpect(jsonPath("$.mappings.length()").value(20));
            mvc.perform(get("/api/courses/" + PYTHON)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.syllabus[*].title", contains(CHAPTER_TITLES.toArray())))
                    .andExpect(jsonPath("$.syllabus[2].lessons[*].title", contains("While Loops", "For Loops", "Loop Control")));
            for (String profile : PROFILE_KEYS)
                mvc.perform(get("/api/courses/" + PYTHON + "/membership").header(HttpHeaders.AUTHORIZATION, bearer(profileTokens.get(profile))))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("active"));
            mvc.perform(get("/api/courses/" + PYTHON + "/membership").header(HttpHeaders.AUTHORIZATION, bearer(learnerToken)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("none"));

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

            provisionAndReadBackTheL01Slides(mvc, db, fixture.storage.bucket, instructorToken, profileTokens.get("p1"), learnerToken);
        }
    }

    /** ADR013 §4.2: upload through CT09 after loading, publish, then protected readback with the recorded SHA-256. */
    private void provisionAndReadBackTheL01Slides(MockMvc mvc, String db, String bucket, String instructorToken, String profileToken,
                                                  String outsiderToken) throws Exception {
        byte[] slides = Files.readAllBytes(SLIDES);
        assertEquals(SLIDES_SHA256, sha256(slides), "the committed file is the recorded revision");
        UUID l01 = final5("course/python/chapter/1/lesson/1");
        String files = "/api/instructor/courses/" + PYTHON + "/lessons/" + l01 + "/file-materials";
        String created = mvc.perform(multipart(files)
                        .part(new MockPart("title", SLIDES_TITLE.getBytes(StandardCharsets.UTF_8)),
                                new MockPart("file", "sample-slides.pdf", slides))
                        .header(HttpHeaders.AUTHORIZATION, bearer(instructorToken)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.title").value(SLIDES_TITLE))
                .andExpect(jsonPath("$.materialType").value("file")).andExpect(jsonPath("$.publicationStatus").value("hidden"))
                .andReturn().getResponse().getContentAsString();
        assertThat("no storage key, filename or URL in JSON", created, allOf(not(containsString("objectKey")),
                not(containsString("sample-slides")), not(containsString(bucket))));
        UUID material = UUID.fromString(com.jayway.jsonpath.JsonPath.read(created, "$.id"));
        assertNotEquals(final5("course/python/chapter/1/lesson/1/material/2"), material, "the application, not the dataset, chooses the identity");
        assertEquals(List.of(l01 + "|file|hidden|sample-slides.pdf|true|true"), rows(db, "SELECT lesson_id, material_type, "
                + "publication_status, original_filename, object_key IS NOT NULL, text_content IS NULL FROM public.learning_materials WHERE id = '"
                + material + "'"));
        String download = "/api/courses/" + PYTHON + "/lessons/" + l01 + "/materials/" + material + "/file";
        // Hidden: even the enrolled profile Learner cannot see it (404, never revealing the hidden row).
        mvc.perform(get(download).header(HttpHeaders.AUTHORIZATION, bearer(profileToken))).andExpect(status().isNotFound());

        mvc.perform(put(files + "/" + material + "/publication").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"publicationStatus\":\"published\"}").header(HttpHeaders.AUTHORIZATION, bearer(instructorToken)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.publicationStatus").value("published"));
        mvc.perform(get("/api/courses/" + PYTHON + "/lessons/" + l01).header(HttpHeaders.AUTHORIZATION, bearer(profileToken)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.materials[*].id", hasItem(material.toString())))
                .andExpect(jsonPath("$.materials[*].materialType", containsInAnyOrder("text", "file")));
        byte[] readBack = mvc.perform(get(download).header(HttpHeaders.AUTHORIZATION, bearer(profileToken)))
                .andExpect(status().isOk()).andExpect(header().string(HttpHeaders.CONTENT_TYPE, "application/pdf"))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn().getResponse().getContentAsByteArray();
        assertEquals(SLIDES_SHA256, sha256(readBack), "protected readback is byte-identical to the committed PDF");
        // ADR010 §4 (CT03 precedence): the interim-v1 Learner has no course/python membership (403); anonymous is 401.
        mvc.perform(get(download).header(HttpHeaders.AUTHORIZATION, bearer(outsiderToken))).andExpect(status().isForbidden());
        mvc.perform(get(download)).andExpect(status().isUnauthorized());
    }

    private static String signIn(MockMvc mvc, String email, String password, UUID id, String role, String displayName) throws Exception {
        var response = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(login(email, password)))
                .andReturn().getResponse();
        for (String cookie : response.getHeaders(HttpHeaders.SET_COOKIE)) {
            int equals = cookie.indexOf('='), end = cookie.indexOf(';');
            if (equals >= 0 && end > equals + 1) secret(cookie.substring(equals + 1, end));
        }
        String body = response.getContentAsString();
        String token;
        try { token = secret(com.jayway.jsonpath.JsonPath.read(body, "$.accessToken")); }
        catch (RuntimeException invalid) { fail("invalid sign-in response (diagnostics withheld)"); return null; }
        assertEquals(200, response.getStatus(), "seeded sign-in status");
        try {
            assertSafeEquals(id.toString(), com.jayway.jsonpath.JsonPath.read(body, "$.user.id"), "signed-in identity");
            assertSafeEquals(role, com.jayway.jsonpath.JsonPath.read(body, "$.user.role"), "signed-in role");
            assertSafeEquals(displayName, com.jayway.jsonpath.JsonPath.read(body, "$.user.displayName"), "signed-in display name");
        } catch (RuntimeException invalid) { fail("invalid sign-in metadata (diagnostics withheld)"); }
        return token;
    }

    private static String bearer(String token) { return "Bearer " + token; }

    @FunctionalInterface private interface CheckedAction { void run() throws Exception; }
    @FunctionalInterface private interface Connections { Connection open() throws SQLException; }

    /** Never retain provider/SQL diagnostics as the shared failure's cause. */
    private static final class IsolationFailure extends IllegalStateException {
        final boolean refusal;
        IsolationFailure(String operation) { this(operation, false); }
        IsolationFailure(String operation, boolean refusal) { super(operation + " failed (diagnostics withheld)"); this.refusal = refusal; }
    }

    private static IllegalStateException unsafe(String operation) { return loss(operation, false); }
    private static IllegalStateException refusal(String operation) { return loss(operation, true); }
    private static IllegalStateException loss(String operation, boolean refusal) {
        IllegalStateException safe = new IsolationFailure(operation, refusal);
        recordIsolationLoss(safe);
        Set<Throwable> expected = EXPECTED_FAILURES.get();
        if (expected != null) expected.add(safe);
        return safe;
    }

    private static void guarded(String operation, CheckedAction action) {
        try { action.run(); }
        catch (Exception | LinkageError | AssertionError failure) {
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
            if (failure instanceof CleanupRefused) throw refusal("database consumer is not quiescent");
            if (failure instanceof DatabaseIdentityChanged) throw unsafe("owned database identity mismatch");
            if (failure instanceof IsolationFailure safe) throw safe;
            throw unsafe(operation);
        }
    }

    private static void shutdownPool(java.util.concurrent.ExecutorService pool) {
        shutdownPool(pool, 15_000);
    }

    private static java.util.concurrent.ExecutorService workers(int size, Set<String> databases) {
        var pool = Executors.newFixedThreadPool(size);
        synchronized (WORKERS) { WORKERS.put(pool, databases == null ? null : Set.copyOf(databases)); }
        return pool;
    }

    private static boolean workersQuiescent(String database) {
        synchronized (WORKERS) {
            WORKERS.keySet().removeIf(java.util.concurrent.ExecutorService::isTerminated);
            return WORKERS.values().stream().noneMatch(scope -> database == null || scope == null || scope.contains(database));
        }
    }

    private static boolean databaseQuiescent(String database) {
        return workersQuiescent(database) && databaseProcessesQuiescent(database) && ACTIVE_CONSUMERS.stream()
                .noneMatch(f -> Objects.equals(database, f.database) && !f.contextStopped);
    }

    @FunctionalInterface private interface DatabaseProcess { ExecResult run() throws Exception; }
    private static boolean databaseProcessesQuiescent(String database) {
        synchronized (DATABASE_PROCESSES) {
            return database == null ? DATABASE_PROCESSES.isEmpty() && UNKNOWN_DATABASE_PROCESSES.isEmpty()
                    : !DATABASE_PROCESSES.containsKey(database) && !UNKNOWN_DATABASE_PROCESSES.contains(database);
        }
    }

    private static ExecResult databaseProcess(String database, DatabaseProcess process) {
        synchronized (DATABASE_PROCESSES) { DATABASE_PROCESSES.merge(database, 1, Integer::sum); }
        try { return process.run(); }
        catch (Exception | LinkageError | AssertionError failure) {
            UNKNOWN_DATABASE_PROCESSES.add(database);
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
            throw unsafe("database process completion unknown");
        } finally {
            synchronized (DATABASE_PROCESSES) { DATABASE_PROCESSES.compute(database, (key, count) -> count == 1 ? null : count - 1); }
        }
    }

    private static void shutdownPool(java.util.concurrent.ExecutorService pool, long timeoutMillis) {
        synchronized (WORKERS) { if (!WORKERS.containsKey(pool)) WORKERS.put(pool, null); }
        guarded("worker completion", () -> {
            pool.shutdownNow();
            if (!pool.awaitTermination(timeoutMillis, TimeUnit.MILLISECONDS)) throw new IllegalStateException("worker remains active");
            synchronized (WORKERS) { WORKERS.remove(pool); }
        });
    }

    private static final class CleanupRefused extends SQLException {
        CleanupRefused() { super("resource consumers are not quiescent"); }
    }
    private static final class DatabaseIdentityChanged extends SQLException {
        DatabaseIdentityChanged() { super("database identity changed"); }
    }

    private static long databaseOid(Connection admin, String name) throws SQLException {
        try (var query = admin.prepareStatement("SELECT oid::bigint FROM pg_database WHERE datname = ?")) {
            query.setString(1, name);
            try (var result = query.executeQuery()) { return result.next() ? result.getLong(1) : -1; }
        }
    }

    /** Only names whose successful CREATE and catalog OID this class recorded may be dropped. */
    private static void dropOwnedDatabase(Connection admin, String name, long oid) throws SQLException {
        if (!databaseQuiescent(name)) throw new CleanupRefused();
        if (!name.matches("sd_seed_[0-9a-f]{32}")) throw new SQLException("invalid owned database name");
        long current = databaseOid(admin, name);
        if (current != -1 && current != oid) throw new DatabaseIdentityChanged();
        if (current != -1) {
            try (var statement = admin.createStatement()) { statement.execute("DROP DATABASE " + name + " WITH (FORCE)"); }
        }
        if (databaseOid(admin, name) != -1) throw new SQLException("owned database remains");
        synchronized (CREATED) { CREATED.remove(name, oid); }
    }

    private static void dropOwnedDatabases(Connections connections) {
        guarded("owned PostgreSQL teardown", () -> {
            List<IllegalStateException> failures = new ArrayList<>();
            try (Connection admin = connections.open()) {
                if (admin.isClosed()) throw new SQLException("administrator connection unavailable");
                Map<String, Long> owned;
                synchronized (CREATED) { owned = Map.copyOf(CREATED); }
                for (var entry : owned.entrySet()) {
                    try { dropOwnedDatabase(admin, entry.getKey(), entry.getValue()); }
                    catch (CleanupRefused problem) { failures.add(refusal("database consumer is not quiescent")); }
                    catch (DatabaseIdentityChanged problem) { failures.add(unsafe("owned database identity mismatch")); }
                    catch (SQLException problem) { failures.add(unsafe("owned database deletion")); }
                }
            }
            // Close the provider resource before throwing a safe token, so close failures cannot
            // attach raw provider exceptions as suppressed diagnostics to the retained token.
            if (!PENDING_DATABASES.isEmpty()) failures.add(refusal("database creation unacknowledged"));
            if (!failures.isEmpty()) throw failures.getFirst();
        });
    }

    private static void dropOwnedRoles() {
        guarded("owned PostgreSQL role teardown", () -> {
            if (!workersQuiescent(null) || !databaseProcessesQuiescent(null) || ACTIVE_CONSUMERS.stream().anyMatch(f -> !f.contextStopped))
                throw refusal("role consumers are not quiescent");
            try (Connection admin = connect(POSTGRES.getDatabaseName())) {
                for (var role : Map.copyOf(CREATED_ROLES).entrySet()) {
                    try (var query = admin.prepareStatement("SELECT oid::bigint FROM pg_roles WHERE rolname = ?")) {
                        query.setString(1, role.getKey());
                        try (var result = query.executeQuery()) {
                            if (result.next()) {
                                if (result.getLong(1) != role.getValue()) throw new SQLException("role ownership changed");
                                admin.createStatement().execute("DROP ROLE " + role.getKey());
                            }
                        }
                    }
                    CREATED_ROLES.remove(role.getKey());
                }
            }
            if (!PENDING_ROLES.isEmpty()) throw refusal("role creation unacknowledged");
        });
    }

    private static String unprivilegedRole() throws SQLException {
        String name = "sd_seed_role_" + UUID.randomUUID().toString().replace("-", "");
        PENDING_ROLES.add(name);
        try (Connection admin = connect(POSTGRES.getDatabaseName()); var statement = admin.createStatement()) {
            statement.execute("CREATE ROLE " + name + " LOGIN");
            try (var result = statement.executeQuery("SELECT oid::bigint FROM pg_roles WHERE rolname = '" + name + "'")) {
                result.next(); CREATED_ROLES.put(name, result.getLong(1)); PENDING_ROLES.remove(name);
            }
        } catch (SQLException failure) { throw unsafe("disposable role creation"); }
        return name;
    }

    /** Each stage reserves its name under the isolated instance's JVM lifecycle lock. */
    private enum ResourceState { NONE, ATTEMPTED, ACKNOWLEDGED, OWNED, UNKNOWN, DELETING, DELETE_UNKNOWN, REMOVED }
    private enum StorageResource { BUCKET, USER, POLICY, ATTACHMENT }
    @FunctionalInterface private interface StorageCheckpoint { void at(StorageResource resource, String point) throws Exception; }

    private static final class StorageFixture implements AutoCloseable {
        final String bucket, user, credential, policy;
        final ConsumerFixture consumer;
        final Map<StorageResource, ResourceState> states = new java.util.EnumMap<>(StorageResource.class);
        final Set<StorageResource> settledRejections = java.util.EnumSet.noneOf(StorageResource.class);
        final Set<StorageResource> settledDeletions = java.util.EnumSet.noneOf(StorageResource.class);
        boolean admitted, closed;

        StorageFixture() { this(null); }
        StorageFixture(ConsumerFixture consumer) {
            this(consumer, "sd02-" + UUID.randomUUID(), secret(password()), secret(password() + password()), "sd02-" + UUID.randomUUID());
        }
        StorageFixture(ConsumerFixture consumer, String bucket, String user, String credential, String policy) {
            this.consumer = consumer; this.bucket = bucket; this.user = user; this.credential = credential; this.policy = policy;
            for (var resource : StorageResource.values()) states.put(resource, ResourceState.NONE);
            ACTIVE_STORAGE.add(this);
        }

        void provision() { provision((resource, point) -> { }); }
        void provision(StorageCheckpoint checkpoint) {
            synchronized (STORAGE_LIFECYCLE) {
                guarded("isolated MinIO bootstrap", () -> {
                    if (admitted || closed) throw new IllegalStateException("fixture already admitted or closed");
                    // All admission precedes every write. Other fixtures cannot acquire a reserved name,
                    // including while an acknowledgement or deletion is unknown. No external store is used.
                    if (ACTIVE_STORAGE.stream().anyMatch(other -> other != this && other.admitted && !other.closed
                            && (bucket.equals(other.bucket) || user.equals(other.user) || policy.equals(other.policy))))
                        throw unsafe("storage resource admission collision");
                    if (exists(StorageResource.BUCKET) || exists(StorageResource.USER) || exists(StorageResource.POLICY))
                        throw unsafe("storage resource admission collision");
                    admitted = true;
                    for (var resource : StorageResource.values()) {
                        checkpoint.at(resource, "before");
                        states.put(resource, ResourceState.ATTEMPTED);
                        try {
                            create(resource);
                            checkpoint.at(resource, "operation"); // lost-ack fault boundary
                            states.put(resource, ResourceState.ACKNOWLEDGED);
                            checkpoint.at(resource, "acknowledged");
                            verifyCreated(resource);
                            states.put(resource, ResourceState.OWNED);
                            checkpoint.at(resource, "verified");
                        } catch (Exception | AssertionError failure) {
                            if (failure instanceof StorageCommandRejection rejected && rejected.knownRejection) settledRejections.add(resource);
                            if (states.get(resource) == ResourceState.ATTEMPTED) states.put(resource, ResourceState.UNKNOWN);
                            throw failure;
                        }
                    }
                });
            }
        }

        private void create(StorageResource resource) throws Exception {
            switch (resource) {
                case BUCKET -> { try (S3Client admin = storageAdministrator()) { admin.createBucket(r -> r.bucket(bucket)); } }
                case USER -> storageCommand(this, """
                        if result="$(mc --json admin user add local "$APP_USER" "$APP_SECRET" 2>/dev/null)"; then :; else
                          case "$result" in *'"Code":"XMinioAdminInvalidSecretKey"'*) printf known-rejection;; esac
                          exit 1
                        fi
                        """);
                case POLICY -> storageCommand(this, """
                        printf '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["s3:GetBucketLocation","s3:ListBucket"],"Resource":["arn:aws:s3:::%s"]},{"Effect":"Allow","Action":["s3:GetObject","s3:PutObject","s3:DeleteObject"],"Resource":["arn:aws:s3:::%s/*"]}]}' "$BUCKET" "$BUCKET" >"$work/policy.json"
                        mc admin policy create local "$POLICY" "$work/policy.json" >/dev/null 2>&1
                        """);
                case ATTACHMENT -> storageCommand(this, """
                        if result="$(mc --json admin policy attach local "$POLICY" --user "$APP_USER" 2>/dev/null)"; then :; else
                          case "$result" in *'"Code":"XMinioAdminNoSuchPolicy"'*) printf known-rejection;; esac
                          exit 1
                        fi
                        """);
            }
        }

        private boolean exists(StorageResource resource) throws Exception {
            if (resource == StorageResource.BUCKET) {
                try (S3Client admin = storageAdministrator()) { return admin.listBuckets().buckets().stream().anyMatch(r -> bucket.equals(r.name())); }
            }
            String command = resource == StorageResource.POLICY ? "policy" : "user";
            String variable = resource == StorageResource.POLICY ? "$POLICY" : "$APP_USER";
            String absent = resource == StorageResource.POLICY ? "XMinioAdminNoSuchPolicy" : "XMinioAdminNoSuchUser";
            String query = "if result=\"$(mc --json admin " + command + " info local \"" + variable + "\" 2>/dev/null)\"; then\n";
            if (resource == StorageResource.ATTACHMENT)
                query += "case \"$result\" in *'\"policyName\":\"'\"$POLICY\"'\"'*) printf present;; *) printf absent;; esac\n";
            else query += "printf present\n";
            query += "else\ncase \"$result\" in *'\"Code\":\"" + absent + "\"'*) printf absent;; *) exit 1;; esac\nfi";
            String result = storageCommand(this, query).strip();
            if (!Set.of("present", "absent").contains(result)) throw new IllegalStateException("invalid storage existence result");
            return result.equals("present");
        }

        private void verifyCreated(StorageResource resource) throws Exception {
            if (!exists(resource)) throw new IllegalStateException("acknowledged storage resource unavailable");
        }

        @Override public void close() { close(() -> { }); }
        void close(CheckedAction beforeCleanup) { close(beforeCleanup, (resource, point) -> { }); }
        void close(CheckedAction beforeCleanup, StorageCheckpoint checkpoint) {
            synchronized (STORAGE_LIFECYCLE) {
                if (closed) return;
                guarded("owned MinIO teardown", () -> {
                    if ((consumer != null && (!consumer.contextStopped || !databaseQuiescent(consumer.database)))
                            || (consumer == null && !workersQuiescent("unattributed-storage")))
                        throw refusal("storage consumers are not quiescent");
                    beforeCleanup.run();
                    List<IllegalStateException> failures = new ArrayList<>();
                    for (var resource : List.of(StorageResource.ATTACHMENT, StorageResource.USER, StorageResource.POLICY, StorageResource.BUCKET)) {
                        try {
                            ResourceState state = states.get(resource);
                            if (state == ResourceState.NONE || state == ResourceState.REMOVED) continue;
                            if (state == ResourceState.UNKNOWN || state == ResourceState.ATTEMPTED)
                                throw refusal("storage creation not acknowledged");
                            if ((resource == StorageResource.USER || resource == StorageResource.POLICY)
                                    && !Set.of(ResourceState.NONE, ResourceState.REMOVED).contains(states.get(StorageResource.ATTACHMENT)))
                                throw refusal("attachment not resolved");
                            if (state == ResourceState.ACKNOWLEDGED) { verifyCreated(resource); states.put(resource, ResourceState.OWNED); }
                            // Reservation is retained throughout an uncertain deletion. No other fixture can
                            // recreate the identity. An absent resource is reconciled without replaying deletion.
                            if (state == ResourceState.DELETE_UNKNOWN) {
                                if (!settledDeletions.contains(resource)) throw refusal("deletion execution has not settled");
                                if (!exists(resource)) { states.put(resource, ResourceState.REMOVED); continue; }
                            }
                            checkpoint.at(resource, "before");
                            states.put(resource, ResourceState.DELETING);
                            settledDeletions.remove(resource);
                            try {
                                checkpoint.at(resource, "dispatch");
                                delete(resource);
                                settledDeletions.add(resource);
                                checkpoint.at(resource, "operation");
                                if (exists(resource)) throw new IllegalStateException("storage resource remains");
                                states.put(resource, ResourceState.REMOVED);
                                checkpoint.at(resource, "verified");
                            } catch (Exception | AssertionError failure) {
                                if (states.get(resource) == ResourceState.DELETING) states.put(resource, ResourceState.DELETE_UNKNOWN);
                                throw failure;
                            }
                        } catch (IsolationFailure problem) { failures.add(problem); }
                        catch (Exception | AssertionError problem) { failures.add(unsafe("owned MinIO stage cleanup")); }
                    }
                    if (!failures.isEmpty()) throw failures.getFirst();
                });
                closed = true; ACTIVE_STORAGE.remove(this);
            }
        }

        private void delete(StorageResource resource) throws Exception {
            switch (resource) {
                case ATTACHMENT -> storageCommand(this, "mc admin policy detach local \"$POLICY\" --user \"$APP_USER\" >/dev/null 2>&1");
                case USER -> storageCommand(this, "mc admin user remove local \"$APP_USER\" >/dev/null 2>&1");
                case POLICY -> storageCommand(this, "mc admin policy remove local \"$POLICY\" >/dev/null 2>&1");
                case BUCKET -> {
                    try (S3Client admin = storageAdministrator()) {
                        try {
                            for (var page : admin.listObjectsV2Paginator(r -> r.bucket(bucket)))
                                for (var object : page.contents()) admin.deleteObject(r -> r.bucket(bucket).key(object.key()));
                            if (admin.listObjectsV2(r -> r.bucket(bucket)).keyCount() != 0) throw new IllegalStateException("objects remain");
                            admin.deleteBucket(r -> r.bucket(bucket));
                        } catch (software.amazon.awssdk.services.s3.model.NoSuchBucketException absent) { /* independently absent */ }
                    }
                }
            }
        }
    }

    private static final class StorageCommandRejection extends Exception {
        final boolean knownRejection;
        StorageCommandRejection(boolean knownRejection) { super("storage command completed unsuccessfully (diagnostics withheld)"); this.knownRejection = knownRejection; }
    }

    private static String storageCommand(StorageFixture fixture, String commands) throws Exception {
        synchronized (STORAGE_LIFECYCLE) {
            // Each exec owns its config/policy files even if a remote exec acknowledgement is lost.
            String script = "work=$(mktemp -d /tmp/sd-mc.XXXXXX)\ntrap 'rm -rf \"$work\"' EXIT\n"
                    + "export MC_CONFIG_DIR=\"$work/mc\"\n"
                    + "mc alias set local http://storage:9000 \"$ROOT_USER\" \"$ROOT_SECRET\" >/dev/null 2>&1\n" + commands;
            ExecResult result = STORAGE_ADMIN.execInContainer(ExecConfig.builder().command(new String[]{"/bin/sh", "-ec", script})
                    .envVars(Map.of("APP_USER", fixture.user, "APP_SECRET", fixture.credential,
                            "BUCKET", fixture.bucket, "POLICY", fixture.policy)).build());
            if (result.getExitCode() != 0) throw new StorageCommandRejection(result.getStdout().strip().equals("known-rejection"));
            if (discloses(result.getStdout() + result.getStderr()))
                throw new IllegalStateException("storage operation failed (diagnostics withheld)");
            return result.getStdout().strip();
        }
    }

    @FunctionalInterface private interface FixtureAdmission { void run(ConsumerFixture fixture) throws Exception; }

    private static final class ConsumerFixture implements AutoCloseable {
        String database;
        final StorageFixture storage = new StorageFixture(this);
        final List<java.util.concurrent.ExecutorService> applicationWorkers = new ArrayList<>();
        boolean contextStopped;
        boolean shutdownFailed;
        org.springframework.context.ConfigurableApplicationContext application;
        boolean closed;

        static ConsumerFixture open() { return open(fixture -> { }); }

        static ConsumerFixture open(FixtureAdmission beforeApplication) {
            ConsumerFixture fixture = new ConsumerFixture();
            ACTIVE_CONSUMERS.add(fixture); // Track before bootstrap so partial setup is owned too.
            guarded("private consumer bootstrap", () -> {
                fixture.database = attested(freshDatabase());
                fixture.storage.provision();
                beforeApplication.run(fixture);
                fixture.application = new org.springframework.boot.builder.SpringApplicationBuilder(com.codemastery.CodeMasteryApplication.class)
                        .profiles("test").web(org.springframework.boot.WebApplicationType.SERVLET)
                        .run("--server.port=0", "--server.address=127.0.0.1", "--spring.config.import=",
                                "--spring.datasource.url=" + url(fixture.database),
                                "--spring.datasource.username=" + POSTGRES.getUsername(), "--spring.datasource.password=" + POSTGRES.getPassword(),
                                "--JWT_SECRET=" + KEY, "--codemastery.storage.endpoint=" + storageEndpoint(),
                                "--codemastery.storage.bucket=" + fixture.storage.bucket,
                                "--codemastery.storage.access-key=" + fixture.storage.user,
                                "--codemastery.storage.secret-key=" + fixture.storage.credential,
                                "--codemastery.storage.region=us-east-1", "--codemastery.storage.path-style-access=true",
                                "--codemastery.scheduling.enabled=false", "--app.quiz.auto-submit.enabled=false",
                                "--app.quiz.auto-submit.delay-ms=1000", "--app.quiz.auto-submit.batch-size=2");
                if (fixture.application instanceof org.springframework.boot.web.server.servlet.context.ServletWebServerApplicationContext web
                        && web.getWebServer() instanceof org.springframework.boot.tomcat.TomcatWebServer tomcat) {
                    for (var connector : tomcat.getTomcat().getService().findConnectors()) {
                        if (!(connector.getProtocolHandler().getExecutor() instanceof java.util.concurrent.ExecutorService executor))
                            throw new IllegalStateException("application worker termination cannot be established");
                        fixture.applicationWorkers.add(executor);
                    }
                } else throw new IllegalStateException("unknown application worker lifecycle");
            });
            return fixture;
        }

        MockMvc mvc() { return webAppContextSetup((WebApplicationContext) application).apply(springSecurity()).build(); }
        String api() { return "http://127.0.0.1:" + application.getEnvironment().getProperty("local.server.port"); }

        @Override public void close() { close(() -> { if (application != null) application.close(); }); }

        void closeForOuterTeardown() {
            if (shutdownFailed && !contextStopped) throw refusal("consumer shutdown unresolved");
            close();
        }

        void close(CheckedAction stopContext) {
            if (closed) return;
            // Join callers before close. If context shutdown fails, preserve resources and invalidate later tests.
            try { guarded("private consumer context shutdown", () -> {
                stopContext.run();
                if (application != null && application.isActive()) throw new IllegalStateException("context remains active");
                for (var worker : applicationWorkers)
                    if (!worker.awaitTermination(15, TimeUnit.SECONDS)) throw new IllegalStateException("application worker remains active");
                contextStopped = true;
                if (!databaseQuiescent(database)) throw refusal("consumer worker remains active");
            }); } catch (IllegalStateException failure) { shutdownFailed = true; throw failure; }
            shutdownFailed = false;
            List<IllegalStateException> failures = new ArrayList<>();
            try { storage.close(); } catch (IllegalStateException failure) { failures.add(failure); }
            if (database != null) {
                try {
                    guarded("private consumer database teardown", () -> {
                        Long oid; synchronized (CREATED) { oid = CREATED.get(database); }
                        if (oid != null) try (Connection admin = connect(POSTGRES.getDatabaseName())) { dropOwnedDatabase(admin, database, oid); }
                    });
                } catch (IllegalStateException failure) { failures.add(failure); }
            }
            if (!failures.isEmpty()) throw failures.getFirst();
            closed = true; ACTIVE_CONSUMERS.remove(this);
        }
    }

    private static String sha256(byte[] bytes) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }

    @Test void sampleSlidesAreTheRecordedValidPdf() throws Exception {
        byte[] pdf = Files.readAllBytes(SLIDES);
        assertEquals(SLIDES_SHA256, sha256(pdf));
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

    private static String unrelatedRowsQuery() { return nonEmptyTablesExcept("'users','courses','chapters','lessons','learning_materials'"); }

    /** final-v1 may also fill the graph and Enrollments; every other table (mastery, attempts, progress, ...) must stay empty. */
    private static String finalUnrelatedRowsQuery() {
        return nonEmptyTablesExcept("'users','courses','chapters','lessons','learning_materials','skills','skill_prerequisites',"
                + "'lesson_skills','enrollments'");
    }

    private static String nonEmptyTablesExcept(String tables) {
        return "SELECT table_name FROM information_schema.tables t WHERE table_schema = 'public' AND table_type = 'BASE TABLE' "
                + "AND table_name NOT IN (" + tables + ",'flyway_schema_history') "
                + "AND (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', table_name), false, true, '')))[1]::text <> '0'";
    }

    private static String login(String email, String password) {
        return tools.jackson.databind.json.JsonMapper.builder().build().writeValueAsString(Map.of("email", email, "password", password));
    }

    @ParameterizedTest @ValueSource(strings = {"identity", "database"})
    void sd04AndUpstreamGuardsIgnoreInheritedFunctionShadowing(String mode) throws Exception {
        String db = freshDatabase();
        String other = attested(freshDatabase());
        Map<String, String> env = assessmentEnvironment();
        execute(db, "CREATE SCHEMA spoof");
        if (mode.equals("identity")) {
            attest(db, "disposable:1");
            env.put("CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER", "1");
            execute(db, "CREATE FUNCTION spoof.pg_control_system() RETURNS TABLE(system_identifier bigint) LANGUAGE sql AS $$ SELECT 1::bigint $$");
        } else {
            execute(db, "CREATE FUNCTION spoof.current_database() RETURNS name LANGUAGE sql AS $$ SELECT '" + other + "'::name $$");
        }
        env.put("PGOPTIONS", "-c search_path=spoof,pg_catalog,public -c lock_timeout=250ms");
        Run substituted = psqlCommands(db, env, "-Atc", mode.equals("identity")
                ? "SELECT system_identifier FROM pg_control_system()" : "SELECT current_database()");
        assertEquals(0, substituted.exitCode());
        assertEquals(mode.equals("identity") ? "1" : other, substituted.stdout().trim(), "the inherited attack is actually effective before the seed guard");
        String before = assessmentSnapshot(db);
        for (String file : List.of(USERS, COURSES, GRAPH, ASSESSMENTS, PROFILES))
            assertRejected(psql(db, file, env), "SD" + file.substring(0, 2) + " target verification failed:");
        assertSafeEquals(before, assessmentSnapshot(db), "inherited search_path cannot substitute database or cluster identity");
    }

    @Test void sd04UnrelatedDataAndPartialUnusedDefinitionsArePreserved() throws Exception {
        String db = attested(freshDatabase());
        loadFinal(db, USERS, COURSES, GRAPH);
        assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
        UUID other = UUID.randomUUID();
        execute(db, "INSERT INTO quizzes VALUES ('" + other + "','" + PYTHON + "','Independent practice','practice',300,'published')");
        execute(db, "INSERT INTO quiz_questions VALUES ('" + UUID.randomUUID() + "','" + other + "','" + questionId(1, "easy", 1) + "',1)");
        UUID foreignSkill = UUID.randomUUID(), foreignQuestion = UUID.randomUUID();
        execute(db, "INSERT INTO skills VALUES ('" + foreignSkill + "','" + INTRO + "','Independent skill',NULL); "
                + "INSERT INTO questions VALUES ('" + foreignQuestion + "','" + foreignSkill + "','Independent question','true_false','easy',ARRAY['True','False'],ARRAY[true,false])");
        execute(db, "INSERT INTO quizzes VALUES ('" + UUID.randomUUID() + "','" + PYTHON + "','Hidden diagnostic','diagnostic',300,'hidden')");
        String before = assessmentSnapshot(db);
        assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
        assertSafeEquals(before, assessmentSnapshot(db), "valid unrelated practice/hidden diagnostic/foreign bank survive unchanged");
    }

    /** QA06.metrics: actual repository SQL, retaining the existing target attestation and resource ownership. */
    @Test void qa06ActualFinalSeedMetricsMatchIndependentCommittedRows() throws Exception {
        try (ConsumerFixture fixture = ConsumerFixture.open()) {
            String db = fixture.database;
            loadFinal(db, USERS, COURSES, GRAPH);
            assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
            assertFinalLoaded(db, PROFILES);
            var jdbc = fixture.application.getBean(org.springframework.jdbc.core.JdbcTemplate.class);
            var metrics = fixture.application.getBean(com.codemastery.modules.admin.application.reporting.PlatformMetricsService.class);
            var principal = new com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser(
                    final5("user/admin"), com.codemastery.modules.auth.domain.model.Role.ADMIN);
            org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
                    new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            try {
                var oracle = new InteractionAdminIntegrationTest.MetricsSqlOracle(jdbc);
                var ids = jdbc.queryForList("SELECT id FROM courses ORDER BY title COLLATE \"C\", id", UUID.class);
                assertEquals(4, ids.size());
                for (UUID course : ids) oracle.assertMatches(metrics, course);
                var python = metrics.readCourseMetrics(PYTHON);
                assertEquals(3, python.course().activeEnrollments()); assertEquals(3, python.course().joinedLearners());
                assertEquals(0, python.course().completedEnrollments()); assertEquals(0, python.course().leftEnrollments());
                assertEquals(0, python.course().completedLearners()); assertEquals(0, python.course().completionRatePercent());
                assertEquals(0, python.course().scoredLearnerQuizPairs()); assertNull(python.course().averageQuizScore());
                assertEquals(20, python.masteryDistribution().size());
                for (var skill : python.masteryDistribution()) {
                    assertEquals(3, skill.unknown()); assertEquals(0, skill.learning());
                    assertEquals(0, skill.mastered()); assertEquals(0, skill.weak());
                }
                for (int page = 0; page < ids.size(); page++) {
                    var result = metrics.listCourseMetrics(page, 1);
                    assertEquals(4, result.totalElements()); assertEquals(4, result.totalPages());
                    assertEquals(List.of(ids.get(page)), result.content().stream().map(row -> row.courseId()).toList());
                }
                assertTrue(metrics.listCourseMetrics(4, 1).content().isEmpty());
            } finally { org.springframework.security.core.context.SecurityContextHolder.clearContext(); }
        }
    }

    /** Observe the real publisher without adding subscribers or substituting any producer/storage implementation. */
    private static final class AssessmentActivityProbe implements AutoCloseable {
        private final Object target;
        private final String field;
        private final org.springframework.context.ApplicationEventPublisher publisher;
        final List<AssessmentActivityEvent> events = new ArrayList<>();

        AssessmentActivityProbe(Object service, String field) {
            this.target = org.springframework.test.util.AopTestUtils.getUltimateTargetObject(service);
            this.field = field;
            this.publisher = (org.springframework.context.ApplicationEventPublisher) Objects.requireNonNull(
                    org.springframework.test.util.ReflectionTestUtils.getField(target, field));
            org.springframework.context.ApplicationEventPublisher observed = event -> {
                if (event instanceof AssessmentActivityEvent) {
                    assertTrue(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive());
                    assertFalse(org.springframework.transaction.support.TransactionSynchronizationManager.isCurrentTransactionReadOnly());
                }
                publisher.publishEvent(event);
                if (event instanceof AssessmentActivityEvent activity) events.add(activity);
            };
            org.springframework.test.util.ReflectionTestUtils.setField(target, field, observed);
        }

        AssessmentActivityEvent single() { assertEquals(1, events.size()); return events.getFirst(); }
        @Override public void close() { org.springframework.test.util.ReflectionTestUtils.setField(target, field, publisher); }
    }

    private static UUID expectedActivityId(AssessmentActivityEvent event, UUID recipient) {
        return UUID.nameUUIDFromBytes(("codemastery/notification/assessment-activity/" + event.eventId() + "/" + recipient)
                .getBytes(StandardCharsets.UTF_8));
    }

    /** QA06.notify: actual hidden-to-published producers and their new CT11 activity subscriber. */
    @Test void qa06RealAssessmentPublicationChecksCommitRollbackVisibilityAndInteractionFailure() throws Exception {
        try (ConsumerFixture fixture = ConsumerFixture.open()) {
            String db = fixture.database;
            loadFinal(db, USERS, COURSES, GRAPH);
            assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
            assertFinalLoaded(db, PROFILES);
            var jdbc = fixture.application.getBean(org.springframework.jdbc.core.JdbcTemplate.class);
            var quizzes = fixture.application.getBean(com.codemastery.modules.assessment.application.service.QuizService.class);
            var assignments = fixture.application.getBean(com.codemastery.modules.assessment.application.service.AssignmentService.class);
            var tx = new org.springframework.transaction.support.TransactionTemplate(
                    fixture.application.getBean(org.springframework.transaction.PlatformTransactionManager.class));
            tx.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
            var principal = new com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser(
                    INSTRUCTOR, com.codemastery.modules.auth.domain.model.Role.INSTRUCTOR);
            org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
                    new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            try {
                jdbc.update("INSERT INTO enrollments(id,user_id,course_id,status) VALUES(?,?,?,'left')", UUID.randomUUID(), LEARNER, PYTHON);
                for (String kind : List.of("quiz", "assignment")) {
                    String table = kind.equals("quiz") ? "quizzes" : "assignments";
                    UUID resource = jdbc.queryForObject("SELECT id FROM " + table + " WHERE course_id=? ORDER BY title COLLATE \"C\" LIMIT 1", UUID.class, PYTHON);
                    String title = jdbc.queryForObject("SELECT title FROM " + table + " WHERE id=?", String.class, resource);
                    Runnable publish = () -> { if (kind.equals("quiz")) quizzes.publish(PYTHON, resource, true);
                        else assignments.setPublication(PYTHON, resource, "published"); };
                    try (var probe = new AssessmentActivityProbe(kind.equals("quiz") ? quizzes : assignments, "events")) {
                        for (String outcome : List.of("commit", "rollback", "hidden-at-commit", "interaction-failure")) {
                            probe.events.clear();
                            jdbc.update("DELETE FROM notifications");
                            jdbc.update("UPDATE " + table + " SET publication_status='hidden' WHERE id=?", resource);
                            if (outcome.equals("interaction-failure")) {
                                jdbc.execute("CREATE SEQUENCE qa06_publication_attempts");
                                jdbc.execute("CREATE FUNCTION qa06_publication_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM nextval('qa06_publication_attempts'); RAISE EXCEPTION 'QA06 delivery fault' USING ERRCODE='P0603'; END $$");
                                jdbc.execute("CREATE TRIGGER qa06_publication_fault BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION qa06_publication_fault()");
                            }
                            var rollback = new IllegalStateException("QA06 publication rollback");
                            Runnable producer = () -> tx.executeWithoutResult(status -> {
                                publish.run();
                                assertEquals("published", jdbc.queryForObject("SELECT publication_status FROM " + table + " WHERE id=?", String.class, resource), "pending publication");
                                assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM notifications", Integer.class), "no notification before commit");
                                var event = probe.single();
                                assertEquals(kind.equals("quiz") ? AssessmentActivityEvent.Kind.QUIZ_PUBLISHED : AssessmentActivityEvent.Kind.ASSIGNMENT_PUBLISHED, event.kind());
                                assertEquals(PYTHON, event.courseId()); assertEquals(resource, event.resourceId());
                                if (outcome.equals("rollback")) throw rollback;
                                if (outcome.equals("hidden-at-commit")) jdbc.update("UPDATE " + table + " SET publication_status='hidden' WHERE id=?", resource);
                            });
                            if (outcome.equals("rollback")) assertSame(rollback, assertThrows(IllegalStateException.class, producer::run));
                            else producer.run();
                            assertEquals(outcome.equals("rollback") || outcome.equals("hidden-at-commit") ? "hidden" : "published",
                                    jdbc.queryForObject("SELECT publication_status FROM " + table + " WHERE id=?", String.class, resource));
                            int expectedCount = outcome.equals("commit") ? 3 : 0;
                            assertEquals(expectedCount, jdbc.queryForObject("SELECT count(*) FROM notifications", Integer.class), kind + "/" + outcome);
                            if (expectedCount > 0) {
                                var recipients = PROFILE_KEYS.stream().map(key -> final5("user/" + key)).toList();
                                assertEquals(Set.copyOf(recipients), Set.copyOf(jdbc.queryForList("SELECT user_id FROM notifications", UUID.class)));
                                assertEquals(recipients.stream().map(recipient -> expectedActivityId(probe.single(), recipient).toString()).sorted().toList(),
                                        jdbc.queryForList("SELECT id::text FROM notifications ORDER BY id", String.class));
                                assertEquals(3, jdbc.queryForObject("SELECT count(*) FROM notifications WHERE notification_type='CONTENT' AND destination_kind=? "
                                        + "AND destination_course_id=? AND destination_resource_id=? AND NOT is_read AND message=?", Integer.class,
                                        kind.equals("quiz") ? "QUIZ" : "ASSIGNMENT", PYTHON, resource,
                                        "New " + kind + " in \"Python Fundamentals\": \"" + title + "\"."));
                                var rows = jdbc.queryForList("SELECT * FROM notifications ORDER BY id");
                                tx.executeWithoutResult(status -> fixture.application.publishEvent(probe.single()));
                                publish.run();
                                probe.single(); // Idempotent publication emits no second event.
                                assertEquals(rows, jdbc.queryForList("SELECT * FROM notifications ORDER BY id"), "redelivery preserves every committed row");
                            }
                            if (outcome.equals("interaction-failure")) {
                                assertTrue(jdbc.queryForObject("SELECT is_called FROM qa06_publication_attempts", Boolean.class), "real delivery reached its INSERT");
                                jdbc.execute("DROP TRIGGER qa06_publication_fault ON notifications");
                                jdbc.execute("DROP SEQUENCE qa06_publication_attempts");
                                jdbc.execute("DROP FUNCTION qa06_publication_fault()");
                            }
                        }
                    }
                }
            } finally { org.springframework.security.core.context.SecurityContextHolder.clearContext(); }
        }
    }

    /** Real Assessment writes, MinIO and PostgreSQL, including a witnessed deferred commit rejection. */
    @Test void qa06RealSubmissionCreationAndReplacementNotifyOnlyTheOwnerAndIsolateFailures() throws Exception {
        try (ConsumerFixture fixture = ConsumerFixture.open()) {
            String db = fixture.database;
            loadFinal(db, USERS, COURSES, GRAPH);
            assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
            assertFinalLoaded(db, PROFILES);
            var jdbc = fixture.application.getBean(org.springframework.jdbc.core.JdbcTemplate.class);
            var submissions = fixture.application.getBean(com.codemastery.modules.assessment.application.service.SubmissionService.class);
            UUID assignment = jdbc.queryForObject("SELECT id FROM assignments WHERE course_id=? ORDER BY title COLLATE \"C\" LIMIT 1", UUID.class, PYTHON);
            String title = jdbc.queryForObject("SELECT title FROM assignments WHERE id=?", String.class, assignment);
            byte[] bytes = Files.readAllBytes(SLIDES);
            var principal = new com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser(
                    final5("user/p1"), com.codemastery.modules.auth.domain.model.Role.LEARNER);
            org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
                    new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
            java.util.function.Supplier<com.codemastery.modules.assessment.application.service.SubmissionService.FilePart> part = () ->
                    new com.codemastery.modules.assessment.application.service.SubmissionService.FilePart(
                            "qa06.pdf", bytes.length, new java.io.ByteArrayInputStream(bytes));
            try (var probe = new AssessmentActivityProbe(submissions, "eventPublisher")) {
                var first = submissions.submitOrReplace(PYTHON, assignment, part);
                assertTrue(first.created());
                var event = probe.single();
                assertEquals(AssessmentActivityEvent.Kind.SUBMISSION_RECEIVED, event.kind());
                assertEquals(PYTHON, event.courseId()); assertEquals(assignment, event.resourceId());
                assertEquals(List.of(expectedActivityId(event, INSTRUCTOR)), jdbc.queryForList("SELECT id FROM notifications", UUID.class));
                var second = submissions.submitOrReplace(PYTHON, assignment, part);
                assertFalse(second.created()); assertEquals(2, probe.events.size());
                for (var activity : probe.events) {
                    assertEquals(AssessmentActivityEvent.Kind.SUBMISSION_RECEIVED, activity.kind());
                    assertEquals(PYTHON, activity.courseId()); assertEquals(assignment, activity.resourceId());
                }
                assertNotEquals(event.eventId(), probe.events.get(1).eventId());
                assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM submissions WHERE assignment_id=?", Integer.class, assignment));
                assertEquals(probe.events.stream().map(activity -> expectedActivityId(activity, INSTRUCTOR).toString()).sorted().toList(),
                        jdbc.queryForList("SELECT id::text FROM notifications ORDER BY id", String.class));
                assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM notifications WHERE user_id=? AND notification_type='GRADING' "
                        + "AND destination_kind='GRADING' AND destination_course_id=? AND destination_resource_id=? AND NOT is_read AND message=?",
                        Integer.class, INSTRUCTOR, PYTHON, assignment,
                        "A submission is ready to grade for \"" + title + "\" in \"Python Fundamentals\"."), "exact grading task payload");
                var rows = jdbc.queryForList("SELECT * FROM notifications ORDER BY id");
                var replay = new org.springframework.transaction.support.TransactionTemplate(
                        fixture.application.getBean(org.springframework.transaction.PlatformTransactionManager.class));
                replay.executeWithoutResult(status -> fixture.application.publishEvent(event));
                assertEquals(rows, jdbc.queryForList("SELECT * FROM notifications ORDER BY id"));
                jdbc.execute("CREATE SEQUENCE qa06_notify_attempts");
                jdbc.execute("CREATE FUNCTION qa06_notify_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM nextval('qa06_notify_attempts'); RAISE EXCEPTION 'QA06 notification fault' USING ERRCODE='P0601'; END $$");
                jdbc.execute("CREATE TRIGGER qa06_notify_fault BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION qa06_notify_fault()");
                var third = submissions.submitOrReplace(PYTHON, assignment, part);
                assertFalse(third.created()); assertTrue(third.submission().submittedAt().isAfter(second.submission().submittedAt()));
                assertEquals(3, probe.events.size());
                assertTrue(jdbc.queryForObject("SELECT is_called FROM qa06_notify_attempts", Boolean.class), "real notification INSERT was attempted");
                assertEquals(rows, jdbc.queryForList("SELECT * FROM notifications ORDER BY id"));
                jdbc.execute("DROP TRIGGER qa06_notify_fault ON notifications");
                jdbc.execute("CREATE SEQUENCE qa06_submit_attempts");
                jdbc.execute("CREATE FUNCTION qa06_submit_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                        + "IF NEW.object_key=OLD.object_key OR NEW.submitted_at<=OLD.submitted_at THEN RAISE EXCEPTION 'missing pending replacement' USING ERRCODE='P0604'; END IF; "
                        + "PERFORM nextval('qa06_submit_attempts'); RAISE EXCEPTION 'QA06 producer fault' USING ERRCODE='P0602'; END $$");
                jdbc.execute("CREATE CONSTRAINT TRIGGER qa06_submit_fault AFTER UPDATE ON submissions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION qa06_submit_fault()");
                var before = jdbc.queryForList("SELECT id,object_key,submitted_at FROM submissions WHERE assignment_id=?", assignment);
                assertThrows(RuntimeException.class, () -> submissions.submitOrReplace(PYTHON, assignment, part));
                assertTrue(jdbc.queryForObject("SELECT is_called FROM qa06_submit_attempts", Boolean.class), "deferred commit rejection must execute");
                assertEquals(4, probe.events.size(), "the real fourth event was published before commit rejection");
                assertEquals(before, jdbc.queryForList("SELECT id,object_key,submitted_at FROM submissions WHERE assignment_id=?", assignment));
                assertEquals(rows, jdbc.queryForList("SELECT * FROM notifications ORDER BY id"));
            } finally { org.springframework.security.core.context.SecurityContextHolder.clearContext(); }
        }
    }

    /** Real production reads and grading, with the seed files loaded through psql. No mock data producer. */
    @Test void sd04ActualAssessmentCoveragePlacementPracticeAndAssignmentConsumers() throws Exception {
        try (ConsumerFixture fixture = ConsumerFixture.open()) {
            String db = fixture.database;
            loadFinal(db, USERS, COURSES, GRAPH);
            assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
            assertFinalLoaded(db, PROFILES);
            MockMvc mvc = fixture.mvc();
            String owner = signIn(mvc, "instructor@example.test", INSTRUCTOR_PASSWORD, INSTRUCTOR, "Instructor", "Instructor Demo");
            String learner = signIn(mvc, "p1@example.test", FINAL_PASSWORDS.get("p1"), final5("user/p1"), "Learner", PROFILE_NAMES.getFirst());
            String path = "/api/courses/" + PYTHON;
            // AD08 combined-tree oracle: the actual final bank/graph admits a same-policy true.
            String settingsPath = path + "/adaptive-settings";
            var settingsGet = mvc.perform(get(settingsPath).header(HttpHeaders.AUTHORIZATION, bearer(owner)))
                    .andExpect(status().isOk()).andReturn().getResponse();
            String settingsTag = settingsGet.getHeader(HttpHeaders.ETAG);
            assertNotNull(settingsTag);
            String settingsBody = "{\"adaptiveEnabled\":true,\"policy\":{\"weak\":{\"numerator\":1,\"denominator\":2},"
                    + "\"mastered\":{\"numerator\":4,\"denominator\":5},\"minimumQuestionsPerSkill\":6}}";
            var settingsPut = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(settingsPath)
                            .header(HttpHeaders.AUTHORIZATION, bearer(owner)).header(HttpHeaders.IF_MATCH, settingsTag)
                            .contentType(MediaType.APPLICATION_JSON).content(settingsBody))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.adaptiveEnabled").value(true)).andReturn().getResponse();
            assertNull(settingsPut.getHeader(HttpHeaders.ETAG));
            assertNull(settingsPut.getHeader(HttpHeaders.LAST_MODIFIED));
            String summaries = mvc.perform(get(path + "/quizzes").param("size", "100").header(HttpHeaders.AUTHORIZATION, bearer(learner)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(82)).andReturn().getResponse().getContentAsString();
            assertNoAnswerKeys(summaries);
            mvc.perform(get(path + "/questions").header(HttpHeaders.AUTHORIZATION, bearer(learner))).andExpect(status().isForbidden());
            var grading = fixture.application.getBean(com.codemastery.modules.assessment.application.service.QuizGradingService.class);
            var allCorrect = new ArrayList<com.codemastery.modules.assessment.application.service.QuizGradingService.GradingItem>();
            var allIncorrect = new ArrayList<com.codemastery.modules.assessment.application.service.QuizGradingService.GradingItem>();
            var json = tools.jackson.databind.json.JsonMapper.builder().build();
            for (int k = 1; k <= 20; k++) {
                UUID quiz = final5("course/python/quiz/practice/" + sk(k));
                String definition = mvc.perform(get(path + "/quizzes/" + quiz).header(HttpHeaders.AUTHORIZATION, bearer(owner)))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.questionCount").value(6))
                        .andExpect(jsonPath("$.published").value(true)).andReturn().getResponse().getContentAsString();
                var questions = json.readTree(definition).get("questions");
                List<Map<String, Object>> submitted = new ArrayList<>();
                for (int index = 0; index < 6; index++) {
                    var item = questions.get(index);
                    assertEquals(index + 1, item.get("position").asInt());
                    var question = item.get("question");
                    UUID id = UUID.fromString(question.get("id").asString());
                    String difficulty = List.of("easy", "medium", "hard").get(index / 2);
                    assertEquals(questionId(k, difficulty, index % 2 + 1), id);
                    List<Boolean> expected = expectedAnswer(k, index, question.get("options").size());
                    List<Boolean> actual = new ArrayList<>();
                    question.get("correctOptions").forEach(value -> actual.add(value.booleanValue()));
                    assertEquals(expected, actual, "owner key matches independent answer for " + id);
                    allCorrect.add(new com.codemastery.modules.assessment.application.service.QuizGradingService.GradingItem(id, expected, actual));
                    allIncorrect.add(new com.codemastery.modules.assessment.application.service.QuizGradingService.GradingItem(id,
                            java.util.Collections.nCopies(expected.size(), false), actual));
                    submitted.add(Map.of("questionId", id, "selectedOptions", expected));
                }
                String attemptPath = path + "/quizzes/" + quiz + "/attempts";
                String started = mvc.perform(post(attemptPath).header(HttpHeaders.AUTHORIZATION, bearer(learner)))
                        .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
                assertNoAnswerKeys(started);
                String attempt = json.readTree(started).get("attemptId").asString();
                String result = mvc.perform(post(attemptPath + "/" + attempt + "/submission").contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(Map.of("answers", submitted))).header(HttpHeaders.AUTHORIZATION, bearer(learner)))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.scorePercentage").value(100))
                        .andExpect(jsonPath("$.answers[*].correct", everyItem(is(true))))
                        .andReturn().getResponse().getContentAsString();
                assertNoAnswerKeys(result);
            }
            assertEquals(new java.math.BigDecimal("100.00"), grading.grade(allCorrect).scorePercentage());
            assertEquals(new java.math.BigDecimal("0.00"), grading.grade(allIncorrect).scorePercentage());
            var mixed = new ArrayList<>(allCorrect.subList(0, 60));
            mixed.addAll(allIncorrect.subList(60, 120));
            assertEquals(new java.math.BigDecimal("50.00"), grading.grade(mixed).scorePercentage());
            // Submitted SD04 practice history freezes a changed threshold, including a disabling request.
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(settingsPath)
                            .header(HttpHeaders.AUTHORIZATION, bearer(owner)).header(HttpHeaders.IF_MATCH, settingsTag)
                            .contentType(MediaType.APPLICATION_JSON).content(settingsBody.replace("true", "false").replace("\"numerator\":1,\"denominator\":2", "\"numerator\":1,\"denominator\":3")))
                    .andExpect(status().isConflict());
            String persisted = assessmentSnapshot(db);
            assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
            assertSafeEquals(persisted, assessmentSnapshot(db), "real captured and graded history is immutable on reload");

            // Read the complete, valid six-per-skill coverage through AS18 with actual Instructor admission.
            withSeedIdentity(INSTRUCTOR, com.codemastery.modules.auth.domain.model.Role.INSTRUCTOR, () -> {
                var bank = fixture.application.getBean(com.codemastery.modules.assessment.application.service.QuestionBankService.class);
                Set<UUID> skills = java.util.stream.IntStream.rangeClosed(1, 20).mapToObj(k -> final5("course/python/skill/" + sk(k)))
                        .collect(java.util.stream.Collectors.toSet());
                var coverage = bank.readCoverage(PYTHON, skills);
                assertEquals(PYTHON, coverage.courseId());
                assertEquals(skills, coverage.questionCounts().keySet());
                assertTrue(coverage.questionCounts().values().stream().allMatch(value -> value == 6L));
            });
            withSeedIdentity(final5("user/p2"), com.codemastery.modules.auth.domain.model.Role.LEARNER, () -> {
                var transaction = seedReadTransaction(fixture);
                transaction.executeWithoutResult(ignored -> {
                    var offer = fixture.application.getBean(com.codemastery.modules.adaptive.application.mastery.PlacementDiagnosticService.class)
                            .readPlacementOffer(PYTHON);
                    assertTrue(offer.placementOffered());
                    assertEquals(final5("course/python/quiz/placement"), offer.placementQuizId());
                    var quizzes = fixture.application.getBean(com.codemastery.modules.assessment.application.service.QuizService.class);
                    for (int k = 1; k <= 20; k++) {
                        UUID skill = final5("course/python/skill/" + sk(k));
                        var profiles = quizzes.readPracticeQuizProfiles(PYTHON, Set.of(skill));
                        assertEquals(4, profiles.size(), "mixed plus three uniform profiles per skill");
                        var candidates = profiles.stream().map(profile -> new com.codemastery.modules.adaptive.application.decision.PracticeDifficultySelector.PracticeQuiz(
                                profile.quizId(), profile.title(), profile.difficulties())).toList();
                        for (MasteryState state : MasteryState.values()) {
                            String expectedLevel = switch (state) { case UNKNOWN, WEAK -> "easy"; case LEARNING -> "medium"; case MASTERED -> "hard"; };
                            var choice = com.codemastery.modules.adaptive.application.decision.PracticeDifficultySelector.recommendPractice(true,
                                    List.of(new com.codemastery.modules.adaptive.application.decision.PracticeDifficultySelector.PracticeSkill(skill, SKILLS.get(k - 1), state)), candidates).orElseThrow();
                            assertEquals(final5("course/python/quiz/practice/" + sk(k) + "/" + expectedLevel), choice.quizId());
                            assertFalse(choice.fallback());
                        }
                    }
                });
                for (java.time.Instant instant : List.of(LOOPS_DEADLINE.minusNanos(1000), LOOPS_DEADLINE, LOOPS_DEADLINE.plusNanos(1000))) {
                    var assignments = new com.codemastery.modules.assessment.application.service.AssignmentService(
                            fixture.application.getBean(com.codemastery.modules.assessment.domain.repository.AssignmentRepository.class),
                            fixture.application.getBean(com.codemastery.modules.course.application.service.CourseAccessService.class),
                            fixture.application.getBean(com.codemastery.modules.auth.application.service.UserAccountService.class),
                            java.time.Clock.fixed(instant, java.time.ZoneOffset.UTC));
                    transaction.executeWithoutResult(ignored -> assertEquals(instant.isBefore(LOOPS_DEADLINE),
                            assignments.readForLearner(PYTHON, final5("course/python/assignment/loops")).open(), "exclusive CT10 deadline"));
                }
            });
            mvc.perform(get(path + "/assignments").header(HttpHeaders.AUTHORIZATION, bearer(learner)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2));
            for (String key : List.of("loops", "files"))
                mvc.perform(get(path + "/assignments/" + final5("course/python/assignment/" + key)).header(HttpHeaders.AUTHORIZATION, bearer(learner)))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.open").value(true))
                        .andExpect(jsonPath("$.instructions", allOf(containsString("PDF"), containsString("ZIP"))));
            // Successful grading and rule inputs do not claim an AD13-driven profile journey.
            // The fresh-load oracle separately proves that the seeds create no runtime/history rows.
        }
    }

    /**
     * PR #313 (AD16/CO15) CT33 reads over the integrated Final dataset before any assessment: the persisted graph and
     * mappings pass the Course-owned ancestry checks, every skill reads Unknown, warnings are exactly each skill's direct
     * prerequisites (ADR011 §7), placement is offered (§11), practice targets Easy (ADR013 §19.6), and no mastery,
     * recommendation or attempt history is fabricated. Oracles come from the ADR013 §4.2 table, not from the SQL.
     */
    @Test void ad16ReadsServeTheUnassessedFinalDatasetThroughApprovedOperations() throws Exception {
        try (ConsumerFixture fixture = ConsumerFixture.open()) {
            String db = fixture.database;
            loadFinal(db, USERS, COURSES, GRAPH);
            assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
            assertFinalLoaded(db, PROFILES);
            MockMvc mvc = fixture.mvc();
            var json = tools.jackson.databind.json.JsonMapper.builder().build();
            String owner = signIn(mvc, "instructor@example.test", INSTRUCTOR_PASSWORD, INSTRUCTOR, "Instructor", "Instructor Demo");
            String learner = signIn(mvc, "p2@example.test", FINAL_PASSWORDS.get("p2"), final5("user/p2"), "Learner", PROFILE_NAMES.get(1));
            String seeded = assessmentSnapshot(db);
            Map<UUID, Set<String>> prerequisites = new HashMap<>();
            Map<UUID, String> lessonOf = new HashMap<>();
            for (int chapter = 1, k = 1; chapter <= CHAPTER_SIZES.length; chapter++)
                for (int position = 1; position <= CHAPTER_SIZES[chapter - 1]; position++, k++) {
                    prerequisites.put(final5("course/python/skill/" + sk(k)), new java.util.TreeSet<>());
                    lessonOf.put(final5("course/python/skill/" + sk(k)), final5("course/python/chapter/" + chapter + "/lesson/" + position).toString());
                }
            for (String edge : EDGES) {
                String[] pair = edge.split(">");
                prerequisites.get(final5("course/python/skill/" + sk(Integer.parseInt(pair[0]))))
                        .add(final5("course/python/skill/" + sk(Integer.parseInt(pair[1]))).toString());
            }
            String path = "/api/courses/" + PYTHON;
            List<String> bodies = new ArrayList<>();
            for (String[] read : List.of(new String[] {learner, path + "/mastery-map"},
                    new String[] {owner, "/api/instructor/courses/" + PYTHON + "/learners/" + final5("user/p2") + "/mastery-map"})) {
                String body = mvc.perform(get(read[1]).header(HttpHeaders.AUTHORIZATION, bearer(read[0]))).andExpect(status().isOk())
                        .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store")).andReturn().getResponse().getContentAsString();
                bodies.add(body);
                var map = json.readTree(body);
                assertEquals(PYTHON.toString(), map.get("courseId").asString());
                assertEquals(final5("user/p2").toString(), map.get("learnerId").asString());
                assertTrue(map.get("adaptiveEnabled").asBoolean());
                assertEquals(20, map.get("skills").size());
                Set<UUID> seen = new java.util.HashSet<>();
                for (var skill : map.get("skills")) {
                    UUID id = UUID.fromString(skill.get("id").asString());
                    assertTrue(seen.add(id) && prerequisites.containsKey(id), "known Course skill " + id);
                    assertEquals("unknown", skill.get("state").asString());
                    assertTrue(skill.get("latestScore").isNull() && skill.get("latestAssessedAt").isNull(), "no fabricated evidence");
                    Set<String> actual = new java.util.TreeSet<>();
                    skill.get("prerequisiteSkillIds").forEach(value -> actual.add(value.asString()));
                    assertEquals(prerequisites.get(id), actual, "ADR013 §4.2 edges of " + id);
                    assertEquals(1, skill.get("relatedLessonIds").size());
                    assertEquals(lessonOf.get(id), skill.get("relatedLessonIds").get(0).asString(), "Lk maps Sk");
                }
            }
            String guidance = mvc.perform(get(path + "/adaptive-guidance").header(HttpHeaders.AUTHORIZATION, bearer(learner)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.adaptiveEnabled").value(true))
                    .andExpect(jsonPath("$.placementOffered").value(true))
                    .andExpect(jsonPath("$.placementQuizId").value(final5("course/python/quiz/placement").toString()))
                    .andExpect(jsonPath("$.currentRecommendation").value(org.hamcrest.Matchers.nullValue()))
                    .andReturn().getResponse().getContentAsString();
            bodies.add(guidance);
            Map<String, Set<String>> warnings = new HashMap<>();
            for (var lesson : json.readTree(guidance).get("lessons")) {
                Set<String> skills = new java.util.TreeSet<>();
                lesson.get("unmasteredPrerequisiteSkillIds").forEach(value -> skills.add(value.asString()));
                warnings.put(lesson.get("lessonId").asString(), skills);
            }
            assertEquals(20, warnings.size());
            for (var entry : lessonOf.entrySet()) assertEquals(prerequisites.get(entry.getKey()), warnings.get(entry.getValue()), "warning skills");
            for (int k = 1; k <= 20; k++) {
                UUID skill = final5("course/python/skill/" + sk(k));
                bodies.add(mvc.perform(get(path + "/lessons/" + lessonOf.get(skill) + "/practice-recommendation")
                                .header(HttpHeaders.AUTHORIZATION, bearer(learner))).andExpect(status().isOk())
                        .andExpect(jsonPath("$.recommendation.quizId").value(final5("course/python/quiz/practice/" + sk(k) + "/easy").toString()))
                        .andExpect(jsonPath("$.recommendation.quizTitle").value(SKILLS.get(k - 1) + " practice (Easy)"))
                        .andExpect(jsonPath("$.recommendation.skillId").value(skill.toString()))
                        .andExpect(jsonPath("$.recommendation.skillState").value("unknown"))
                        .andExpect(jsonPath("$.recommendation.fallback").value(false))
                        .andReturn().getResponse().getContentAsString());
            }
            bodies.add(mvc.perform(get("/api/me/recommendations").header(HttpHeaders.AUTHORIZATION, bearer(learner))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].courseId").value(PYTHON.toString()))
                    .andExpect(jsonPath("$.content[0].recommendation").value(org.hamcrest.Matchers.nullValue()))
                    .andReturn().getResponse().getContentAsString());
            String instructor = "/api/instructor/courses/" + PYTHON + "/learners";
            bodies.add(mvc.perform(get(instructor).header(HttpHeaders.AUTHORIZATION, bearer(owner))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(3))
                    .andExpect(jsonPath("$.content[*].membershipStatus", everyItem(is("active"))))
                    .andExpect(jsonPath("$.content[*].completedLessons", everyItem(is(0))))
                    .andExpect(jsonPath("$.content[*].totalLessons", everyItem(is(20))))
                    .andExpect(jsonPath("$.content[*].masteryCounts.unknown", everyItem(is(20))))
                    .andExpect(jsonPath("$.content[*].currentRecommendation", everyItem(org.hamcrest.Matchers.nullValue())))
                    .andReturn().getResponse().getContentAsString());
            for (String history : List.of("/recommendations", "/attempts"))
                bodies.add(mvc.perform(get(instructor + "/" + final5("user/p1") + history).header(HttpHeaders.AUTHORIZATION, bearer(owner)))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0)).andReturn().getResponse().getContentAsString());
            bodies.forEach(SampleDataSeedIntegrationTest::assertNoAnswerKeys);
            assertSafeEquals(seeded, assessmentSnapshot(db), "AD16 reads never write");
            assertEquals(List.of("0|0|0|0|0|0|0"), rows(db, "SELECT (SELECT count(*) FROM learner_skill_masteries), "
                    + "(SELECT count(*) FROM path_recommendations), (SELECT count(*) FROM lesson_progress), (SELECT count(*) FROM attempts), "
                    + "(SELECT count(*) FROM attempt_answers), (SELECT count(*) FROM submissions), (SELECT count(*) FROM notifications)"),
                    "no mastery, recommendation, progress, attempt, submission or notification row");
        }
    }

    /**
     * SD04 against the real AttemptService start (Course FOR UPDATE guard, READ COMMITTED) on a partial, unused Quiz.
     * seed-first: the start waits behind the seed's Course lock and then captures the completed six-question Quiz.
     * application-first: the start holds its guard, captures the five persisted questions and commits; the waiting seed
     * then refuses to complete the now-used Quiz. Neither order deadlocks or captures a partial definition mid-load.
     */
    @ParameterizedTest @ValueSource(strings = {"seed-first", "application-first"})
    void sd04SerializesWithTheRealAttemptStartInBothOrders(String order) throws Exception {
        try (ConsumerFixture fixture = ConsumerFixture.open()) {
            String db = fixture.database;
            loadFinal(db, USERS, COURSES, GRAPH);
            assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
            assertFinalLoaded(db, PROFILES);
            UUID quiz = final5("course/python/quiz/practice/S01");
            execute(db, "DELETE FROM quiz_questions WHERE quiz_id = '" + quiz + "' AND position = 6");
            MockMvc mvc = fixture.mvc();
            String learner = signIn(mvc, "p1@example.test", FINAL_PASSWORDS.get("p1"), final5("user/p1"), "Learner", PROFILE_NAMES.getFirst());
            String attemptPath = "/api/courses/" + PYTHON + "/quizzes/" + quiz + "/attempts";
            var pool = workers(2, Set.of(db));
            try {
                Future<Run> seed;
                Future<Integer> start;
                try (Connection holder = connect(db)) {
                    holder.setAutoCommit(false);
                    if (order.equals("seed-first")) {
                        holder.createStatement().execute("LOCK TABLE public.quiz_questions IN ACCESS EXCLUSIVE MODE");
                        seed = pool.submit(() -> psql(db, ASSESSMENTS, assessmentEnvironment()));
                        awaitWaiters(holder, "quiz_questions", 1);
                        start = pool.submit(() -> mvc.perform(post(attemptPath).header(HttpHeaders.AUTHORIZATION, bearer(learner)))
                                .andReturn().getResponse().getStatus());
                        awaitWaiters(holder, "courses", 1);
                    } else {
                        holder.createStatement().execute("SELECT id FROM public.quizzes WHERE id = '" + quiz + "' FOR UPDATE");
                        start = pool.submit(() -> mvc.perform(post(attemptPath).header(HttpHeaders.AUTHORIZATION, bearer(learner)))
                                .andReturn().getResponse().getStatus());
                        awaitLockWaiter(holder, "transactionid");
                        seed = pool.submit(() -> psql(db, ASSESSMENTS, assessmentEnvironment()));
                        awaitWaiters(holder, "courses", 1);
                    }
                    holder.rollback();
                }
                assertEquals(201, start.get(60, TimeUnit.SECONDS), "the real start succeeds in either order");
                Run loaded = seed.get(60, TimeUnit.SECONDS);
                String captured = order.equals("seed-first") ? "6" : "5";
                if (order.equals("seed-first")) assertSucceeded(loaded);
                else assertRejected(loaded, "SD04 an Attempt freezes Quiz membership; refusing to complete a used Quiz");
                assertEquals(List.of(captured + "|" + captured), rows(db, "SELECT (SELECT count(*) FROM quiz_questions WHERE quiz_id = '" + quiz
                        + "'), (SELECT count(*) FROM attempt_answers a JOIN attempts t ON t.id = a.attempt_id WHERE t.quiz_id = '" + quiz + "')"),
                        "membership and captured answers agree: " + order);
            } finally { shutdownPool(pool); }
        }
    }

    private static void awaitLockWaiter(Connection holder, String lockType) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.MINUTES.toNanos(1);
        try (var query = holder.prepareStatement("SELECT count(*) FROM pg_locks WHERE locktype = ? AND NOT granted")) {
            query.setString(1, lockType);
            while (System.nanoTime() < deadline) {
                try (var result = query.executeQuery()) { result.next(); if (result.getInt(1) >= 1) return; }
                Thread.sleep(50);
            }
        }
        fail("no " + lockType + " lock waiter appeared");
    }

    private static void assertNoAnswerKeys(String body) {
        assertThat(body, allOf(not(containsString("correctOptions")), not(containsString("correct_options"))));
    }

    private static org.springframework.transaction.support.TransactionTemplate seedReadTransaction(ConsumerFixture fixture) {
        var tx = new org.springframework.transaction.support.TransactionTemplate(fixture.application.getBean(org.springframework.transaction.PlatformTransactionManager.class));
        tx.setReadOnly(true);
        tx.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_REPEATABLE_READ);
        return tx;
    }

    private static void withSeedIdentity(UUID user, com.codemastery.modules.auth.domain.model.Role role, CheckedAction action) throws Exception {
        var old = org.springframework.security.core.context.SecurityContextHolder.getContext();
        var context = org.springframework.security.core.context.SecurityContextHolder.createEmptyContext();
        var principal = new com.codemastery.modules.auth.infrastructure.security.AuthenticatedUser(user, role);
        context.setAuthentication(new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        org.springframework.security.core.context.SecurityContextHolder.setContext(context);
        try { action.run(); } finally { org.springframework.security.core.context.SecurityContextHolder.setContext(old); }
    }


    @Test void sd04ControlledPython3ChecksValidateRealSnippetsAndOptions() throws Exception {
        String db = attested(freshDatabase());
        loadFinal(db, USERS, COURSES, GRAPH);
        assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
        List<Map<String, Object>> payload = new ArrayList<>();
        for (int k = 1; k <= 20; k++) for (String difficulty : List.of("easy", "medium", "hard")) for (int n = 1; n <= 2; n++) {
            try (var connection = connect(db); var query = connection.prepareStatement("SELECT prompt, options FROM questions WHERE id=?")) {
                query.setObject(1, questionId(k, difficulty, n));
                try (var row = query.executeQuery()) {
                    assertTrue(row.next());
                    payload.add(Map.of("key", sk(k) + "/" + difficulty + "/" + n, "prompt", row.getString(1),
                            "options", List.of((String[]) row.getArray(2).getArray())));
                }
            }
        }
        // Fixed, local Python test probes only. No runtime feature, package, shared target or credential.
        String oracle = """
                import ast, contextlib, io, json, re, sys
                questions = {q['key']: q for q in json.load(sys.stdin)}
                checks = 0
                def check(value, expected):
                    global checks
                    assert value == expected, (value, expected)
                    checks += 1
                def code(key):
                    return re.search(r'```python\\n(.*?)\\n```', questions[key]['prompt'], re.S).group(1)
                for key, q in questions.items():
                    for block in re.findall(r'```python\\n(.*?)\\n```', q['prompt'], re.S):
                        compile(block, key, 'exec')
                        checks += 1
                def run(key):
                    namespace = {'input': lambda: '0'}
                    output = io.StringIO()
                    with contextlib.redirect_stdout(output):
                        exec(code(key), namespace)
                    return namespace, output.getvalue()
                for key, field, expected in [
                    ('S07/medium/1', 'grade', 'A'), ('S07/medium/2', 'label', 'mild'),
                    ('S08/medium/2', 'count', 4), ('S08/hard/2', 'n', 1),
                    ('S09/medium/2', 'total', 10), ('S16/hard/1', 'r', None),
                    ('S17/easy/2', 'count', 0), ('S17/medium/2', 'res', 10)]:
                    check(run(key)[0][field], expected)
                for key, expected in [('S08/easy/1', ''), ('S08/medium/2', '1\\n2\\n3\\n'),
                    ('S10/medium/1', '0\\n1\\n'), ('S10/medium/2', '0\\n1\\n3\\n'),
                    ('S15/medium/1', ''), ('S16/hard/1', '5\\n'), ('S17/easy/2', '0\\n'),
                    ('S19/easy/1', 'Cannot divide by zero\\n')]:
                    check(run(key)[1], expected)
                for key, expected in [('S02/hard/1', NameError), ('S15/hard/2', NameError), ('S17/hard/2', UnboundLocalError)]:
                    try: run(key)
                    except Exception as error: check(type(error), expected)
                    else: raise AssertionError(key)
                area = run('S16/easy/1')[0]['area']
                check(area(area(1,2),5), 10)
                check(run('S16/medium/2')[0]['f'](5), 6)
                # Each candidate is evaluated independently; no source answer mask is an oracle.
                for key, namespace, predicate, expected in [
                    ('S03/medium/1', {}, lambda x: x == 14, [1,2,4]),
                    ('S03/hard/2', {}, lambda x: type(x) is int, [1,3,4]),
                    ('S04/medium/2', {}, lambda x: x == 'HiHi', [1,2,4]),
                    ('S04/hard/2', {'word':'Python'}, lambda x: True, [1,3,4]),
                    ('S05/medium/2', {}, lambda x: True, [2,3,4]),
                    ('S05/hard/1', {'n':5}, lambda x: isinstance(x,str), [1,3]),
                    ('S06/medium/2', {'day':'Sat'}, lambda x: x is True, [2,3,4]),
                    ('S06/hard/1', {}, lambda x: x is True, [1,2,4]),
                    ('S09/medium/1', {}, lambda x: len(x)==3, [1,2,3]),
                    ('S11/medium/1', {'scores':[72,85,90]}, lambda x: x is True, [1,2,4]),
                    ('S11/hard/2', {'nums':[1,2]}, lambda x: x == [1,2] and x is not namespace_nums, [1,2,3]),
                    ('S13/hard/1', {}, lambda x: isinstance(x,set), [1,2,4]),
                    ('S14/medium/2', {}, lambda x: hash(x) is not None, [1,2,3]),
                    ('S14/hard/1', {'d':{'x':10,'y':20}}, lambda x: True, [1,2,4]),
                    ('S16/medium/1', run('S16/medium/1')[0], lambda x: x==3, [1,2,3]),
                    ('S18/medium/1', {}, lambda x: x=='a-b', [1,3,4]),
                    ('S18/hard/1', {'text':'  hi  '}, lambda x: x is True, [1,3,4])]:
                    found=[]
                    namespace_nums=namespace.get('nums')
                    for index, option in enumerate(questions[key]['options'],1):
                        try: valid=predicate(eval(option,dict(namespace)))
                        except (ValueError,TypeError,IndexError,KeyError,NameError): valid=False
                        if valid: found.append(index)
                    check(found, expected)
                found=[]
                for index, option in enumerate(questions['S02/medium/1']['options'],1):
                    namespace={'total':10}
                    try:
                        tree=ast.parse(option)
                        exec(compile(tree,'S02','exec'),namespace)
                        assigns_total=any(isinstance(node,ast.Name) and isinstance(node.ctx,ast.Store) and node.id=='total' for node in ast.walk(tree))
                    except SyntaxError: assigns_total=False
                    if assigns_total: found.append(index)
                check(found,[2,4])
                # Concrete counterexamples for the corrected SD02 generalizations.
                check(type('a,b'.split(',')),list)
                check(type('hi'.startswith('h')),bool)
                check(type('hi'.find('h')),int)
                try: hash(([1],))
                except TypeError: checks += 1
                else: raise AssertionError('a tuple containing a list is not hashable')
                def outer():
                    local=10
                    return lambda: local
                check(outer()(),10)
                print('Python semantic checks:',checks)
                """;
        Process process = new ProcessBuilder("python3", "-c", oracle).redirectErrorStream(true).start();
        try {
            try (var input = process.getOutputStream()) {
                input.write(tools.jackson.databind.json.JsonMapper.builder().build().writeValueAsBytes(payload));
            }
            assertTrue(process.waitFor(20, TimeUnit.SECONDS), "controlled Python probes finish");
            String output = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            assertEquals(0, process.exitValue(), output);
            assertTrue(output.startsWith("Python semantic checks:"), output);
        } finally {
            if (process.isAlive()) { process.destroyForcibly(); assertTrue(process.waitFor(5, TimeUnit.SECONDS)); }
        }
    }


    @Test void sd04UpstreamSelectorsIgnoreShadowedEqualityBeforeTheTransaction() throws Exception {
        String db = attested(freshDatabase());
        execute(db, "CREATE SCHEMA spoof; CREATE FUNCTION spoof.equal_text(text,text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$; "
                + "CREATE OPERATOR spoof.= (LEFTARG=text, RIGHTARG=text, FUNCTION=spoof.equal_text)");
        Map<String, String> env = finalEnvironment();
        env.put("PGOPTIONS", "-c search_path=spoof,pg_catalog,public -c lock_timeout=250ms");
        env.put("CODEMASTERY_SEED_DATASET", "unsupported");
        Run substituted = psqlCommands(db, env, "-Atc", "SELECT 'unsupported' IN ('interim-v1','final-v1'), 'unsupported' = 'final-v1'");
        assertEquals(0, substituted.exitCode());
        assertEquals("t|t", substituted.stdout().trim(), "unqualified original selector expressions are demonstrably shadowed");
        String before = snapshot(db);
        try (Connection holder = connect(db)) {
            holder.setAutoCommit(false);
            holder.createStatement().execute("LOCK TABLE users,courses IN ACCESS EXCLUSIVE MODE");
            for (String file : List.of(USERS, COURSES))
                assertRejected(psql(db, file, env), "SD" + file.substring(0, 2) + " requires seed_dataset interim-v1 or final-v1.");
            holder.rollback();
        }
        assertSafeEquals(before, snapshot(db), "invalid selector fails before any lock even with a shadowed equality operator");
    }

    /**
     * SD-R-NS-02: an exact-type overload in a later search_path schema outranks a polymorphic pg_catalog candidate, so
     * keeping {@code public} on the transaction path let {@code public.unnest(text[])} forge the catalog attestation of
     * an un-attested database. Every loader must refuse before any data lock.
     */
    @Test void seedsIgnorePublicOverloadsThatForgeTheCatalogAttestation() throws Exception {
        String db = freshDatabase();
        execute(db, "ALTER DATABASE " + db + " SET work_mem = '8MB'");
        String forged = "codemastery.seed_target=disposable:" + systemIdentifier;
        execute(db, "CREATE FUNCTION public.unnest(text[]) RETURNS SETOF text LANGUAGE sql AS $$ SELECT '" + forged + "'::text $$");
        Map<String, String> env = assessmentEnvironment();
        env.put("PGOPTIONS", "-c lock_timeout=250ms");
        Run substituted = psqlCommands(db, env, "-Atc", "SET search_path = pg_catalog, public; "
                + "SELECT s FROM pg_catalog.pg_db_role_setting r CROSS JOIN LATERAL unnest(r.setconfig) AS s "
                + "WHERE r.setdatabase = (SELECT oid FROM pg_catalog.pg_database WHERE datname = current_database()) AND r.setrole = 0");
        assertEquals(0, substituted.exitCode());
        assertEquals(forged, substituted.stdout().trim(), "the overload actually forges the attestation under pg_catalog, public");
        String before = assessmentSnapshot(db);
        try (Connection holder = connect(db)) {
            holder.setAutoCommit(false);
            holder.createStatement().execute("LOCK TABLE users, courses IN ACCESS EXCLUSIVE MODE");
            for (String file : List.of(USERS, COURSES, GRAPH, ASSESSMENTS, PROFILES))
                assertRejected(psql(db, file, env), "SD" + file.substring(0, 2)
                        + " target verification failed: database is not attested as a disposable seed target");
            holder.rollback();
        }
        assertSafeEquals(before, assessmentSnapshot(db), "a forged attestation writes nothing");
    }

    /** SD-R-NS-02: public array-equality operators must not hide a conflicting persisted answer key or option list. */
    @Test void sd04ConflictChecksIgnorePublicArrayEqualityOverloads() throws Exception {
        String db = attested(freshDatabase());
        loadFinal(db, USERS, COURSES, GRAPH);
        assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
        UUID question = questionId(1, "easy", 1);
        execute(db, "UPDATE questions SET correct_options = ARRAY[true,false] WHERE id = '" + question + "'");
        execute(db, "CREATE FUNCTION public.same_bools(boolean[], boolean[]) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$; "
                + "CREATE OPERATOR public.= (LEFTARG = boolean[], RIGHTARG = boolean[], FUNCTION = public.same_bools); "
                + "CREATE FUNCTION public.same_texts(text[], text[]) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$; "
                + "CREATE OPERATOR public.= (LEFTARG = text[], RIGHTARG = text[], FUNCTION = public.same_texts)");
        Run substituted = psqlCommands(db, assessmentEnvironment(), "-Atc", "SET search_path = pg_catalog, public; "
                + "SELECT ARRAY[true]::boolean[] = ARRAY[false]::boolean[], ARRAY['a']::text[] = ARRAY['b']::text[]");
        assertEquals(0, substituted.exitCode());
        assertEquals("t|t", substituted.stdout().trim(), "the public overloads actually win under pg_catalog, public");
        String before = assessmentSnapshot(db);
        assertRejected(psql(db, ASSESSMENTS, assessmentEnvironment()), "SD04 Question " + question + " conflicts with an existing Question");
        assertSafeEquals(before, assessmentSnapshot(db), "the corrupted answer key is reported, never silently accepted");
    }

    private static Map<String, String> assessmentEnvironment() {
        Map<String, String> env = finalEnvironment();
        env.put("CODEMASTERY_SEED_ASSIGNMENT_LOOPS_DEADLINE", LOOPS_DEADLINE.toString());
        env.put("CODEMASTERY_SEED_ASSIGNMENT_FILES_DEADLINE", FILES_DEADLINE.toString());
        return env;
    }

    private static UUID questionId(int skill, String difficulty, int number) {
        return final5("course/python/skill/" + sk(skill) + "/question/" + difficulty + "/" + number);
    }

    private static List<Boolean> expectedAnswer(int skill, int index, int size) {
        String digits = SD04_ANSWERS.get(skill - 1).split(" ")[index];
        return java.util.stream.IntStream.rangeClosed(1, size).mapToObj(i -> digits.contains("" + i)).toList();
    }

    private static String assessmentSnapshot(String db) throws SQLException {
        StringBuilder result = new StringBuilder(snapshot(db));
        for (String table : List.of("questions", "quizzes", "quiz_questions", "assignments", "attempts", "attempt_answers", "submissions"))
            result.append('\n').append(table).append(rows(db, "SELECT xmin::text, row_to_json(r)::text FROM public." + table + " r ORDER BY id"));
        return result.toString();
    }

    private static void assertAssessmentDataset(String db) throws Exception {
        assertEquals(List.of("120|82|280|2"), rows(db, "SELECT (SELECT count(*) FROM questions), "
                + "(SELECT count(*) FROM quizzes), (SELECT count(*) FROM quiz_questions), (SELECT count(*) FROM assignments)"));
        Set<UUID> expectedQuestions = new java.util.HashSet<>();
        for (int k = 1; k <= 20; k++) {
            int index = 0;
            for (String difficulty : List.of("easy", "medium", "hard")) for (int n = 1; n <= 2; n++) {
                UUID id = questionId(k, difficulty, n);
                expectedQuestions.add(id);
                try (var connection = connect(db); var query = connection.prepareStatement("SELECT skill_id, prompt, kind, difficulty, options, correct_options FROM questions WHERE id=?")) {
                    query.setObject(1, id);
                    try (var row = query.executeQuery()) {
                        assertTrue(row.next(), "missing " + sk(k) + "/" + difficulty + "/" + n);
                        assertEquals(final5("course/python/skill/" + sk(k)), row.getObject(1));
                        assertEquals(difficulty, row.getString(4));
                        String[] options = (String[]) row.getArray(5).getArray();
                        Boolean[] answer = (Boolean[]) row.getArray(6).getArray();
                        var definition = new com.codemastery.modules.assessment.domain.model.Question(id, (UUID) row.getObject(1),
                                row.getString(2), row.getString(3), difficulty, options, answer);
                        com.codemastery.modules.assessment.application.service.QuestionSelectionService.requireValidDefinition(definition);
                        assertEquals(options.length, Set.of(options).size(), "duplicate options at " + id);
                        assertEquals(expectedAnswer(k, index, options.length), Arrays.asList(answer), "independent Python answer at " + sk(k) + "/" + difficulty + "/" + n);
                        assertFalse(row.next());
                    }
                }
                index++;
            }
        }
        assertEquals(expectedQuestions.stream().map(UUID::toString).sorted().toList(), rows(db, "SELECT id FROM questions ORDER BY id"));
        List<String> members = new ArrayList<>(), quizzes = new ArrayList<>();
        String placement = "course/python/quiz/placement", finalTest = "course/python/quiz/final-test";
        quizzes.add(final5(placement) + "|" + PYTHON + "|diagnostic|published|20");
        quizzes.add(final5(finalTest) + "|" + PYTHON + "|test|published|20");
        for (int k = 1; k <= 20; k++) {
            String mixed = "course/python/quiz/practice/" + sk(k);
            quizzes.add(final5(mixed) + "|" + PYTHON + "|practice|published|6");
            int position = 0;
            for (String difficulty : List.of("easy", "medium", "hard")) {
                String uniform = mixed + "/" + difficulty;
                String label = difficulty.substring(0, 1).toUpperCase(Locale.ROOT) + difficulty.substring(1);
                assertEquals(List.of(SKILLS.get(k - 1) + " practice (" + label + ")"), rows(db, "SELECT title FROM quizzes WHERE id='" + final5(uniform) + "'"));
                quizzes.add(final5(uniform) + "|" + PYTHON + "|practice|published|2");
                for (int n = 1; n <= 2; n++) {
                    UUID question = questionId(k, difficulty, n);
                    members.add(memberRow(mixed, ++position, question));
                    members.add(memberRow(uniform, n, question));
                }
            }
            if (k <= 10) {
                members.add(memberRow(placement, (k - 1) * 2 + 1, questionId(k, "easy", 1)));
                members.add(memberRow(placement, (k - 1) * 2 + 2, questionId(k, "medium", 1)));
            }
            members.add(memberRow(finalTest, k, questionId(k, "hard", 1)));
        }
        assertEquals(quizzes.stream().sorted().toList(), rows(db, "SELECT q.id, q.course_id, q.kind, q.publication_status, count(m.id) FROM quizzes q "
                + "LEFT JOIN quiz_questions m ON m.quiz_id=q.id GROUP BY q.id ORDER BY q.id"));
        assertEquals(members.stream().sorted().toList(), rows(db, "SELECT id, quiz_id, question_id, position FROM quiz_questions ORDER BY id"));
        assertEquals(List.of("0"), rows(db, "SELECT count(*) FROM quizzes WHERE time_limit_seconds <= 0 OR time_limit_seconds > 7200"));
        assertEquals(List.of("0"), rows(db, "SELECT count(*) FROM quiz_questions m JOIN quizzes z ON z.id=m.quiz_id "
                + "JOIN questions q ON q.id=m.question_id JOIN skills s ON s.id=q.skill_id WHERE s.course_id<>z.course_id"));
        assertEquals(List.of(final5("course/python/assignment/loops") + "|" + PYTHON + "|" + final5("course/python/chapter/3/lesson/3") + "|published",
                        final5("course/python/assignment/files") + "|" + PYTHON + "|" + final5("course/python/chapter/6/lesson/3") + "|published"),
                rows(db, "SELECT id, course_id, lesson_id, publication_status FROM assignments ORDER BY id"));
        assertEquals(List.of("true|true"), rows(db, "SELECT bool_and(instructions LIKE '%PDF%' AND instructions LIKE '%ZIP%'), "
                + "bool_and(deadline_at > clock_timestamp()) FROM assignments"));
        assertEquals(List.of(), rows(db, nonEmptyTablesExcept("'users','courses','chapters','lessons','learning_materials',"
                + "'skills','skill_prerequisites','lesson_skills','enrollments','questions','quizzes','quiz_questions','assignments'")));
    }

    private static String memberRow(String quiz, int position, UUID question) {
        return final5(quiz + "/question/" + position) + "|" + final5(quiz) + "|" + question + "|" + position;
    }

    @ParameterizedTest @ValueSource(booleans = {false, true})
    void sd04FreshAndInterimUpgradeLoadExactlyTheApprovedFinalDataset(boolean upgrade) throws Exception {
        String db = attested(freshDatabase());
        if (upgrade) { assertLoaded(db, USERS); assertLoaded(db, COURSES); }
        String before = snapshot(db);
        loadFinal(db, USERS, COURSES, GRAPH);
        assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
        assertFinalLoaded(db, PROFILES);
        assertAssessmentDataset(db);
        for (String row : before.lines().toList()) assertTrue(snapshot(db).contains(row), "preserve interim row/version");
        String loaded = assessmentSnapshot(db);
        assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
        assertSafeEquals(loaded, assessmentSnapshot(db), "SD04 idempotent values and xmin");
        // Exact psql variables override deliberately invalid environment fallbacks.
        Map<String, String> env = assessmentEnvironment();
        env.put("CODEMASTERY_SEED_ASSIGNMENT_LOOPS_DEADLINE", "invalid");
        env.put("CODEMASTERY_SEED_ASSIGNMENT_FILES_DEADLINE", "invalid");
        assertSucceeded(psqlCommands(db, env, "-c", "\\set assignment_loops_deadline " + LOOPS_DEADLINE,
                "-c", "\\set assignment_files_deadline " + FILES_DEADLINE, "-f", "/seed/" + ASSESSMENTS));
        assertSafeEquals(loaded, assessmentSnapshot(db), "psql variable precedence");
    }

    private static Run psqlCommands(String db, Map<String, String> env, String... arguments) throws Exception {
        List<String> command = new ArrayList<>(List.of("psql", "-X", "-q", "-U", POSTGRES.getUsername(), "-d", db));
        command.addAll(List.of(arguments));
        ExecResult result = databaseProcess(db, () -> POSTGRES.execInContainer(ExecConfig.builder().command(command.toArray(String[]::new)).envVars(env).build()));
        return new Run(result.getExitCode(), result.getStdout(), result.getStderr());
    }

    static Stream<Arguments> sd04InvalidDeadlines() {
        return Stream.of("loops", "files").flatMap(input -> Stream.of("missing", "", "infinity", "-infinity", "now", "NaN", "tomorrow",
                "2027-01-01", "2027-01-01T00:00:00", "2027-01-01 00:00:00Z", "2027-02-29T12:00:00Z", "2027-01-01T24:00:00Z",
                "2027-01-01T12:00:60Z", "2027-01-01T12:00:00+01:60", "2027-01-01T12:00:00+16:00",
                "2027-01-01T12:00:00.1234567Z", "10000-01-01T00:00:00Z", "9999-12-31T23:59:59-01:00", "0000-01-01T00:00:00Z",
                "2000-01-01T00:00:00Z", "2027-01-01T00:00:00Z'; SELECT 1; --").map(value -> Arguments.of(input, value)));
    }

    @ParameterizedTest @MethodSource("sd04InvalidDeadlines")
    void sd04RejectsInvalidDeadlinesBeforeAnyDataLock(String input, String value) throws Exception {
        String db = attested(freshDatabase());
        Map<String, String> env = assessmentEnvironment();
        String name = "CODEMASTERY_SEED_ASSIGNMENT_" + input.toUpperCase(Locale.ROOT) + "_DEADLINE";
        if (value.equals("missing")) env.remove(name); else env.put(name, value);
        env.put("PGOPTIONS", "-c lock_timeout=250ms -c codemastery.seed_assignment_" + input + "_deadline=" + LOOPS_DEADLINE);
        try (Connection holder = connect(db)) {
            holder.setAutoCommit(false);
            holder.createStatement().execute("LOCK TABLE courses IN ACCESS EXCLUSIVE MODE");
            Run result = psql(db, ASSESSMENTS, env);
            assertEquals(3, result.exitCode(), "invalid deadline rejected");
            assertFalse(result.stderr().contains("lock timeout"), "input fails before data locks");
            assertTrue(result.stderr().contains("deadline"), "safe deadline diagnostic");
            holder.rollback();
        }
        assertEquals(List.of("0|0|0|0"), rows(db, "SELECT (SELECT count(*) FROM questions),(SELECT count(*) FROM quizzes),"
                + "(SELECT count(*) FROM quiz_questions),(SELECT count(*) FROM assignments)"));
    }

    @Test void sd04DeadlinesNormalizeOffsetsAndPreserveMicrosecondsAndBounds() throws Exception {
        String db = attested(freshDatabase());
        loadFinal(db, USERS, COURSES, GRAPH);
        Map<String, String> env = assessmentEnvironment();
        String offset = java.time.OffsetDateTime.ofInstant(LOOPS_DEADLINE, java.time.ZoneOffset.ofHours(7)).toString();
        env.put("CODEMASTERY_SEED_ASSIGNMENT_LOOPS_DEADLINE", offset);
        env.put("CODEMASTERY_SEED_ASSIGNMENT_FILES_DEADLINE", "9999-12-31T23:59:59.999999Z");
        assertSucceeded(psql(db, ASSESSMENTS, env));
        assertEquals(List.of("true"), rows(db, "SELECT deadline_at='" + LOOPS_DEADLINE + "'::timestamptz FROM assignments WHERE id='"
                + final5("course/python/assignment/loops") + "'"));
        assertEquals(List.of("true"), rows(db, "SELECT deadline_at='9999-12-31T23:59:59.999999Z'::timestamptz FROM assignments WHERE id='"
                + final5("course/python/assignment/files") + "'"));
        String before = assessmentSnapshot(db);
        env.put("CODEMASTERY_SEED_ASSIGNMENT_LOOPS_DEADLINE", LOOPS_DEADLINE.toString());
        assertSucceeded(psql(db, ASSESSMENTS, env));
        assertSafeEquals(before, assessmentSnapshot(db), "same instants with a different offset");
        String boundary = rows(db, "SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')").getFirst();
        assertRejected(psqlCommands(db, env, "-c", "\\set assignment_loops_deadline " + boundary,
                "-f", "/seed/" + ASSESSMENTS), "SD04 requires both assignment deadlines to be in the future at load time");
    }

    @Test void sd04ExpiryWhileWaitingForTheCourseGuardRollsBack() throws Exception {
        String db = attested(freshDatabase());
        loadFinal(db, USERS, COURSES, GRAPH);
        String before = assessmentSnapshot(db);
        // The loader and lock holder use the same PostgreSQL timestamp. Start the window after
        // psql has connected and record its PID to prove this exact session reached the lock.
        String setup = "/seed/arm-guard-expiry.sql";
        POSTGRES.copyFileToContainer(org.testcontainers.images.builder.Transferable.of("""
                \\set ON_ERROR_STOP on
                CREATE TABLE public.guard_expiry AS
                    SELECT pg_backend_pid() AS pid, clock_timestamp() + interval '3 seconds' AS deadline;
                SELECT to_char(deadline AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
                    AS assignment_loops_deadline FROM public.guard_expiry \\gset
                """), setup);
        var pool = workers(1, Set.of(db));
        try (Connection holder = connect(db); var statement = holder.createStatement()) {
            holder.setAutoCommit(false);
            statement.execute("SELECT id FROM courses WHERE id='" + PYTHON + "' FOR UPDATE");
            Future<Run> run = pool.submit(() -> psqlCommands(db, assessmentEnvironment(),
                    "-f", setup, "-f", "/seed/" + ASSESSMENTS));
            awaitWaiters(holder, "courses", 1);
            try (var result = statement.executeQuery("""
                    SELECT pg_sleep_until(g.deadline)
                    FROM public.guard_expiry g JOIN pg_locks l ON l.pid=g.pid
                    WHERE l.relation='public.courses'::regclass AND l.mode='ExclusiveLock'
                        AND NOT l.granted AND l.waitstart < g.deadline
                        AND pg_backend_pid() = ANY(pg_blocking_pids(g.pid))
                    """)) {
                assertTrue(result.next(), "the Course guard must block the SD04 loader until expiry");
            }
            holder.rollback();
            assertRejected(run.get(30, TimeUnit.SECONDS), "SD04 requires both assignment deadlines to be in the future at load time");
        } finally { shutdownPool(pool); }
        assertSafeEquals(before, assessmentSnapshot(db), "deadline expiration under a production Course row guard");
    }

    @ParameterizedTest
    @ValueSource(strings = {"loops", "files"})
    void sd04ExpiryDuringTheLastInsertRollsBackEveryAssessmentRow(String expiring) throws Exception {
        String db = attested(freshDatabase());
        loadFinal(db, USERS, COURSES, GRAPH);
        String before = assessmentSnapshot(db);
        // Expire one deadline at a time so checking just one field fails. Keep the inserted row
        // and the loader's final check in sync. The sequence marker survives rollback.
        execute(db, """
                CREATE SEQUENCE public.late_insert_seen;
                CREATE FUNCTION arm_deadline() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    NEW.deadline_at := clock_timestamp() + interval '100 milliseconds';
                    UPDATE pg_temp.sd04_assignment_seed SET deadline_at = NEW.deadline_at WHERE id = NEW.id;
                    IF NOT FOUND THEN RAISE EXCEPTION 'missing assignment fixture'; END IF;
                    RETURN NEW;
                END $$;
                CREATE TRIGGER arm_deadline BEFORE INSERT ON assignments
                    FOR EACH ROW WHEN (NEW.id = '%1$s') EXECUTE FUNCTION arm_deadline();
                CREATE FUNCTION expire_deadline() RETURNS trigger LANGUAGE plpgsql AS $$
                DECLARE deadline timestamptz;
                BEGIN
                    SELECT min(deadline_at) INTO deadline FROM inserted;
                    IF (SELECT count(*) FROM inserted) <> 2 OR deadline > clock_timestamp() + interval '1 second' THEN
                        RAISE EXCEPTION 'unexpected deadline fixture';
                    END IF;
                    PERFORM pg_sleep_until(deadline);
                    IF (SELECT count(*) FROM inserted WHERE deadline_at <= clock_timestamp()) = 1
                       AND EXISTS (SELECT 1 FROM inserted WHERE id='%1$s' AND deadline_at <= clock_timestamp()) THEN
                        PERFORM nextval('public.late_insert_seen');
                    END IF;
                    RETURN NULL;
                END $$;
                CREATE TRIGGER expire_deadline AFTER INSERT ON assignments REFERENCING NEW TABLE AS inserted
                    FOR EACH STATEMENT EXECUTE FUNCTION expire_deadline()
                """.formatted(final5("course/python/assignment/" + expiring)));
        assertRejected(psql(db, ASSESSMENTS, assessmentEnvironment()),
                "SD04 requires both assignment deadlines to be in the future at load time");
        assertEquals(List.of("1"), rows(db, "SELECT last_value FROM public.late_insert_seen WHERE is_called"),
                "a pre-insert rejection must not satisfy the late-expiry test");
        assertSafeEquals(before, assessmentSnapshot(db), "late expiry rolls back Questions, Quizzes, memberships and Assignments");
    }

    @ParameterizedTest @ValueSource(strings = {"read committed", "repeatable read", "serializable"})
    void sd04ConcurrentLoadersSerializeAndPreserveRows(String isolation) throws Exception {
        String db = inheritIsolation(attested(freshDatabase()), isolation);
        loadFinal(db, USERS, COURSES, GRAPH, PROFILES);
        var pool = workers(2, Set.of(db));
        try {
            Future<Run> first, second;
            try (Connection holder = connect(db)) {
                holder.setAutoCommit(false);
                holder.createStatement().execute("LOCK TABLE courses IN ACCESS EXCLUSIVE MODE");
                first = pool.submit(() -> psql(db, ASSESSMENTS, assessmentEnvironment()));
                second = pool.submit(() -> psql(db, ASSESSMENTS, assessmentEnvironment()));
                awaitWaiters(holder, "courses", 2);
                holder.rollback();
            }
            assertSucceeded(first.get(30, TimeUnit.SECONDS));
            assertSucceeded(second.get(30, TimeUnit.SECONDS));
        } finally { shutdownPool(pool); }
        assertAssessmentDataset(db);
        String before = assessmentSnapshot(db);
        assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
        assertSafeEquals(before, assessmentSnapshot(db), "concurrent identical loads at " + isolation);
    }

    @ParameterizedTest @ValueSource(strings = {"course", "lesson", "skills", "question", "used-question", "answer", "quiz", "member-id", "member-position",
            "extra-member", "extra-question", "assignment", "late-assignment", "foreign-skill", "foreign-lesson", "diagnostic"})
    void sd04ConflictsAndMissingPrerequisitesAreAtomic(String conflict) throws Exception {
        String db = attested(freshDatabase());
        loadFinal(db, USERS, COURSES);
        if (!conflict.equals("skills")) assertFinalLoaded(db, GRAPH);
        UUID quiz = final5("course/python/quiz/practice/S01"), q = questionId(1, "easy", 1);
        if (!Set.of("course", "lesson", "skills").contains(conflict)) assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
        switch (conflict) {
            case "course" -> execute(db, "UPDATE courses SET publication_status='hidden' WHERE id='" + PYTHON + "'");
            case "lesson" -> execute(db, "UPDATE lessons SET publication_status='hidden' WHERE id='" + final5("course/python/chapter/3/lesson/3") + "'");
            case "skills" -> { }
            case "question" -> execute(db, "UPDATE questions SET prompt='Conflicting prompt' WHERE id='" + q + "'");
            case "used-question" -> {
                UUID attempt = UUID.randomUUID();
                execute(db, "INSERT INTO attempts VALUES ('" + attempt + "','" + LEARNER + "','" + quiz
                        + "',1,clock_timestamp(),clock_timestamp()+interval '1 hour',NULL,NULL); "
                        + "INSERT INTO attempt_answers VALUES ('" + UUID.randomUUID() + "','" + attempt + "','" + q + "',1,ARRAY[false,false],NULL); "
                        + "UPDATE questions SET prompt='Persisted earlier revision' WHERE id='" + q + "'");
            }
            case "answer" -> execute(db, "UPDATE questions SET correct_options=ARRAY[true,false] WHERE id='" + q + "'");
            case "quiz" -> execute(db, "UPDATE quizzes SET title='Conflicting title' WHERE id='" + quiz + "'");
            case "member-id" -> execute(db, "UPDATE quiz_questions SET id='" + UUID.randomUUID() + "' WHERE quiz_id='" + quiz + "' AND position=1");
            case "member-position" -> execute(db, "SET CONSTRAINTS ALL DEFERRED; UPDATE quiz_questions SET position=7-position WHERE quiz_id='" + quiz + "'");
            case "extra-member" -> execute(db, "INSERT INTO quiz_questions VALUES ('" + UUID.randomUUID() + "','" + quiz + "','" + questionId(2, "easy", 1) + "',7)");
            case "extra-question" -> execute(db, "INSERT INTO questions SELECT '" + UUID.randomUUID() + "',skill_id,prompt,kind,difficulty,options,correct_options FROM questions WHERE id='" + q + "'");
            case "assignment", "late-assignment" -> {
                execute(db, "UPDATE assignments SET instructions='Conflicting instructions' WHERE id='" + final5("course/python/assignment/files") + "'");
                if (conflict.equals("late-assignment")) execute(db, "DELETE FROM quiz_questions; DELETE FROM quizzes; DELETE FROM questions");
            }
            case "foreign-skill" -> execute(db, "DELETE FROM lesson_skills WHERE skill_id='" + final5("course/python/skill/S01") + "'; DELETE FROM skill_prerequisites WHERE skill_id='" + final5("course/python/skill/S01") + "' OR prerequisite_skill_id='" + final5("course/python/skill/S01") + "'; UPDATE skills SET course_id='" + INTRO + "' WHERE id='" + final5("course/python/skill/S01") + "'");
            case "foreign-lesson" -> execute(db, "UPDATE lessons SET chapter_id='" + uuid5("course/intro/chapter/1") + "', position=3 WHERE id='" + final5("course/python/chapter/3/lesson/3") + "'");
            case "diagnostic" -> execute(db, "INSERT INTO quizzes SELECT '" + UUID.randomUUID() + "',course_id,'Other placement',kind,time_limit_seconds,publication_status FROM quizzes WHERE kind='diagnostic'");
            default -> throw new IllegalArgumentException(conflict);
        }
        String before = assessmentSnapshot(db);
        Run result = psql(db, ASSESSMENTS, assessmentEnvironment());
        assertEquals(3, result.exitCode(), conflict + " must reject");
        assertSafeEquals(before, assessmentSnapshot(db), "atomic conflict " + conflict);
    }

    @ParameterizedTest @ValueSource(booleans = {false, true})
    void sd04NeverCompletesAUsedQuizButReloadsIdenticalHistory(boolean used) throws Exception {
        String db = attested(freshDatabase());
        loadFinal(db, USERS, COURSES, GRAPH);
        assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
        UUID quiz = final5("course/python/quiz/practice/S01");
        if (used) {
            execute(db, "INSERT INTO attempts VALUES ('" + UUID.randomUUID() + "','" + LEARNER + "','" + quiz
                    + "',1,clock_timestamp(),clock_timestamp()+interval '1 hour',NULL,NULL)");
            String identical = assessmentSnapshot(db);
            assertSucceeded(psql(db, ASSESSMENTS, assessmentEnvironment()));
            assertSafeEquals(identical, assessmentSnapshot(db), "identical attempted Quiz is a no-op");
        }
        execute(db, "DELETE FROM quiz_questions WHERE quiz_id='" + quiz + "' AND position=6");
        String before = assessmentSnapshot(db);
        Run run = psql(db, ASSESSMENTS, assessmentEnvironment());
        if (used) {
            assertRejected(run, "SD04 an Attempt freezes");
            assertSafeEquals(before, assessmentSnapshot(db), "attempted definitions are never silently completed");
        } else {
            assertSucceeded(run);
            assertEquals(List.of("6"), rows(db, "SELECT count(*) FROM quiz_questions WHERE quiz_id='" + quiz + "'"));
        }
    }


    /** The unchanged ADR002 interim-v1 inputs: target identifier and the two interim-v1 hashes, no selector. */
    private static Map<String, String> seedEnvironment() {
        return new HashMap<>(Map.of("CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER", systemIdentifier,
                "CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH", INSTRUCTOR_HASH, "CODEMASTERY_SEED_LEARNER_PASSWORD_HASH", LEARNER_HASH));
    }

    /** The final-v1 inputs: the interim-v1 ones, the selector, the four final-v1 hashes and the course/python policy. */
    private static Map<String, String> finalEnvironment() {
        Map<String, String> environment = seedEnvironment();
        environment.put("CODEMASTERY_SEED_DATASET", "final-v1");
        FINAL_HASHES.forEach((account, hash) -> environment.put(hashVariable(account), hash));
        // ADR013 §16.1 approved demonstration policy of course/python.
        environment.putAll(Map.of("CODEMASTERY_SEED_ADAPTIVE_WEAK", "1/2", "CODEMASTERY_SEED_ADAPTIVE_MASTERED", "4/5",
                "CODEMASTERY_SEED_ADAPTIVE_MINIMUM_QUESTIONS_PER_SKILL", "6"));
        return environment;
    }

    private static String hashVariable(String account) { return "CODEMASTERY_SEED_" + account.toUpperCase(Locale.ROOT) + "_PASSWORD_HASH"; }

    /** One psql run. {@code toString()} deliberately omits the output, which could carry credentials. */
    record Run(int exitCode, String stdout, String stderr) {
        @Override public String toString() { return "psql run with exit code " + exitCode; }
    }

    /** Seed inputs as environment variables; the command line carries no credential. */
    private static Run psql(String db, String file, Map<String, String> environment) throws Exception {
        String user = environment.getOrDefault("PGUSER", POSTGRES.getUsername());
        String[] command = {"psql", "-X", "-q", "-U", user, "-d", db, "-f", "/seed/" + file};
        ExecResult result = databaseProcess(db, () -> POSTGRES.execInContainer(ExecConfig.builder().command(command).envVars(environment).build()));
        return new Run(result.getExitCode(), result.getStdout(), result.getStderr());
    }

    /**
     * Populate psql variables from RUN_* before reading the seed, without putting values in process arguments.
     * Invalid seed-environment fallbacks prove that the explicitly populated variables take precedence.
     */
    private static Run psqlWithVariables(String db, String file, boolean finalDataset) throws Exception {
        return runPsqlWithVariables(db, file, List.of(), PSQL, List.of(), Map.of(), finalDataset);
    }

    /** {@link #psqlWithVariables} started through {@link #RECORD_PID_THEN_EXEC}, as {@code program}, with extra arguments. */
    private static Run launchPsqlWithVariables(String db, String file, Launch launch, List<String> program,
                                               List<String> extraArguments, boolean finalDataset) throws Exception {
        return runPsqlWithVariables(db, file, List.of("sh", "-c", RECORD_PID_THEN_EXEC, "codemastery-psql-launcher",
                launch.pidFile()), program, extraArguments, Map.of("PGAPPNAME", launch.applicationName()), finalDataset);
    }

    /**
     * The selector is always set as a psql variable over an invalid environment fallback. interim-v1 sets no final-v1
     * input at all, because a final-v1 input without the selector is itself rejected.
     */
    private static Run runPsqlWithVariables(String db, String file, List<String> launcher, List<String> program,
                                            List<String> extraArguments, Map<String, String> extraEnvironment,
                                            boolean finalDataset) throws Exception {
        Map<String, String> inputs = new LinkedHashMap<>();
        inputs.put("seed_target_system_identifier", "CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER");
        inputs.put("instructor_password_hash", "CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH");
        inputs.put("learner_password_hash", "CODEMASTERY_SEED_LEARNER_PASSWORD_HASH");
        inputs.put("seed_dataset", "CODEMASTERY_SEED_DATASET");
        if (finalDataset) {
            for (String account : FINAL_ACCOUNTS) inputs.put(account + "_password_hash", hashVariable(account));
            inputs.put("adaptive_weak", "CODEMASTERY_SEED_ADAPTIVE_WEAK");
            inputs.put("adaptive_mastered", "CODEMASTERY_SEED_ADAPTIVE_MASTERED");
            inputs.put("adaptive_minimum_questions_per_skill", "CODEMASTERY_SEED_ADAPTIVE_MINIMUM_QUESTIONS_PER_SKILL");
        }
        Map<String, String> values = finalDataset ? finalEnvironment() : seedEnvironment();
        values.put("CODEMASTERY_SEED_DATASET", finalDataset ? "final-v1" : "interim-v1");
        List<String> command = new ArrayList<>(launcher);
        command.addAll(program);
        command.addAll(List.of("-X", "-q", "-U", POSTGRES.getUsername(), "-d", db));
        Map<String, String> environment = new HashMap<>();
        int index = 0;
        for (var input : inputs.entrySet()) {
            String run = "RUN_" + index++;
            command.addAll(List.of("-c", "\\getenv " + input.getKey() + " " + run));
            environment.put(run, values.get(input.getValue()));
            environment.put(input.getValue(), "invalid");
        }
        command.addAll(extraArguments);
        command.addAll(List.of("-f", "/seed/" + file));
        environment.putAll(extraEnvironment);
        ExecResult result = databaseProcess(db, () -> POSTGRES.execInContainer(ExecConfig.builder()
                .command(command.toArray(String[]::new)).envVars(environment).build()));
        return new Run(result.getExitCode(), result.getStdout(), result.getStderr());
    }

    private static void assertLoaded(String db, String file) throws Exception { assertSucceeded(psql(db, file, seedEnvironment())); }

    private static void assertFinalLoaded(String db, String file) throws Exception { assertSucceeded(psql(db, file, finalEnvironment())); }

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
    private static void assertNoDisclosure(Throwable failure, List<String> sentinels) {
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

    @FunctionalInterface private interface CreatedDatabaseCheckpoint { void run(String database) throws Exception; }

    private static String freshDatabase() throws SQLException { return freshDatabase(database -> { }); }

    private static String freshDatabase(CreatedDatabaseCheckpoint afterCreate) throws SQLException {
        String db = "sd_seed_" + UUID.randomUUID().toString().replace("-", "");
        PENDING_DATABASES.add(db); // Reserve before CREATE; never infer ownership from a guessed name after an error.
        try {
            try (var admin = connect(POSTGRES.getDatabaseName()); var statement = admin.createStatement()) {
                statement.execute("CREATE DATABASE " + db);
                afterCreate.run(db);
                long oid = databaseOid(admin, db);
                if (oid == -1) throw new SQLException("created database identity unavailable");
                synchronized (CREATED) { CREATED.put(db, oid); }
                PENDING_DATABASES.remove(db);
            }
            Flyway.configure().dataSource(url(db), POSTGRES.getUsername(), POSTGRES.getPassword()).load().migrate();
        } catch (Exception failure) { throw unsafe("disposable database creation/migration"); }
        return db;
    }

    private static String attested(String db) throws SQLException { attest(db, "disposable:" + systemIdentifier); return db; }

    /** Sets the database default that new sessions, including psql loaders, inherit; confirms it is in effect. */
    private static String inheritIsolation(String db, String isolation) throws Exception {
        execute(db, "ALTER DATABASE " + db + " SET default_transaction_isolation = '" + isolation + "'");
        ExecResult shown = databaseProcess(db, () -> POSTGRES.execInContainer("psql", "-X", "-At", "-U", POSTGRES.getUsername(), "-d", db,
                "-c", "SHOW default_transaction_isolation"));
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
                + "SELECT 'learning_materials', xmin::text, row_to_json(r)::text FROM public.learning_materials r UNION ALL "
                + "SELECT 'skills', xmin::text, row_to_json(r)::text FROM public.skills r UNION ALL "
                + "SELECT 'skill_prerequisites', xmin::text, row_to_json(r)::text FROM public.skill_prerequisites r UNION ALL "
                + "SELECT 'lesson_skills', xmin::text, row_to_json(r)::text FROM public.lesson_skills r UNION ALL "
                + "SELECT 'enrollments', xmin::text, row_to_json(r)::text FROM public.enrollments r) s "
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
        java.util.Properties settings = new java.util.Properties();
        settings.setProperty("user", POSTGRES.getUsername()); settings.setProperty("password", POSTGRES.getPassword());
        settings.setProperty("connectTimeout", "5"); settings.setProperty("socketTimeout", "15");
        return DriverManager.getConnection(url(db), settings);
    }

    private static String url(String db) { return POSTGRES.getJdbcUrl().replaceFirst("/[^/?]+(\\?|$)", "/" + db + "$1"); }

    static UUID uuid5(String logicalKey) { return datasetUuid("interim-v1", logicalKey); }

    static UUID final5(String logicalKey) { return datasetUuid("final-v1", logicalKey); }

    private static UUID datasetUuid(String dataset, String logicalKey) {
        try {
            var sha1 = MessageDigest.getInstance("SHA-1");
            sha1.update(ByteBuffer.allocate(16).putLong(0x6ba7b8119dad11d1L).putLong(0x80b400c04fd430c8L).array());
            sha1.update(("https://codemastery.test/" + dataset + "/" + logicalKey).getBytes(StandardCharsets.UTF_8));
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
    @ParameterizedTest
    @ValueSource(strings = {"options-default", "options-explicit", "session", "role", "database", "clean"})
    void validatedSelectorOverridesInheritedDatasetSettings(String mode) throws Exception {
        String db = attested(freshDatabase());
        Map<String, String> environment = seedEnvironment();
        environment.put("CODEMASTERY_SEED_LEARNER_PASSWORD_HASH", INSTRUCTOR_HASH);
        if (mode.equals("options-explicit")) environment.put("CODEMASTERY_SEED_DATASET", "interim-v1");
        if (mode.startsWith("options")) environment.put("PGOPTIONS", "-c codemastery.seed_dataset=final-v1");
        if (mode.equals("role")) execute(db, "ALTER ROLE " + POSTGRES.getUsername() + " IN DATABASE " + db + " SET codemastery.seed_dataset='final-v1'");
        if (mode.equals("database")) execute(db, "ALTER DATABASE " + db + " SET codemastery.seed_dataset='final-v1'");
        if (mode.equals("session")) {
            ExecResult result = databaseProcess(db, () -> POSTGRES.execInContainer(ExecConfig.builder().command(new String[] {
                    "psql", "-X", "-q", "-U", POSTGRES.getUsername(), "-d", db,
                    "-c", "SET codemastery.seed_dataset='final-v1'", "-f", "/seed/" + USERS, "-f", "/seed/" + USERS})
                    .envVars(environment).build()));
            assertSucceeded(new Run(result.getExitCode(), result.getStdout(), result.getStderr()));
        } else {
            assertSucceeded(psql(db, USERS, environment));
            String before = snapshot(db);
            assertSucceeded(psql(db, USERS, environment));
            assertSafeEquals(before, snapshot(db), "Interim rerun under inherited settings");
        }
        assertEquals(List.of("2"), rows(db, "SELECT count(*) FROM public.users"));
        Map<String, String> finalInputs = finalEnvironment();
        finalInputs.put("PGOPTIONS", "-c codemastery.seed_dataset=interim-v1");
        finalInputs.put(hashVariable("p1"), LEARNER_HASH);
        assertRejected(psql(db, USERS, finalInputs), "SD01 final-v1 requires a distinct password hash per account");
    }

    @ParameterizedTest
    @ValueSource(strings = {"constraint", "statement", "success", "unprivileged"})
    void credentialStatementsProtectActualServerLogsAndRestoreLogging(String failure) throws Exception {
        String db = attested(freshDatabase());
        for (String setting : List.of("log_statement='all'", "log_duration=on", "log_min_duration_statement=0",
                "log_min_duration_sample=0", "log_transaction_sample_rate=1", "log_error_verbosity='verbose'",
                "log_min_messages='debug5'", "debug_print_parse=on", "debug_print_plan=on", "debug_print_rewritten=on"))
            execute(db, "ALTER DATABASE " + db + " SET " + setting);
        String marker = "sd-log-" + UUID.randomUUID();
        execute(db, "DO $$ BEGIN RAISE LOG '" + marker + "-before'; END $$");
        Map<String, String> environment = finalEnvironment();
        switch (failure) {
            case "constraint" -> execute(db, "ALTER TABLE public.users ADD CONSTRAINT sd_reject_learner CHECK (display_name <> 'Learner Demo')");
            case "statement" -> execute(db, "CREATE FUNCTION public.sd_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "
                    + "RAISE EXCEPTION 'injected statement failure' USING DETAIL = NEW.password_hash; END $$; "
                    + "CREATE TRIGGER sd_failure BEFORE INSERT ON public.users FOR EACH ROW EXECUTE FUNCTION public.sd_failure()");
            case "unprivileged" -> {
                String role = unprivilegedRole();
                execute(db, "GRANT EXECUTE ON FUNCTION pg_control_system() TO " + role);
                environment.put("PGUSER", role);
            }
            default -> { }
        }
        Run run = psql(db, USERS, environment);
        if (failure.equals("success")) assertSucceeded(run);
        else { assertEquals(3, run.exitCode(), "script must stop on injected/permission error"); assertRedacted(run); }
        assertEquals(List.of(failure.equals("success") ? "6" : "0"), rows(db, "SELECT count(*) FROM public.users"));
        execute(db, "DO $$ BEGIN RAISE LOG '" + marker + "-after'; END $$");
        String logs = POSTGRES.getLogs();
        assertTrue(logs.contains(marker + "-before") && logs.contains(marker + "-after"), "actual server-log oracle is not vacuous");
        assertFalse(discloses(logs), "PostgreSQL logs must contain no registered password, hash, salt or checksum (logs withheld)");
        assertEquals(List.of("all|on|debug5|verbose"), rows(db, "SELECT current_setting('log_statement'), current_setting('log_duration'), "
                + "current_setting('log_min_messages'), current_setting('log_error_verbosity')"));
        if (failure.equals("success")) {
            // Same connection, not only a new session: LOCAL settings revert after COMMIT.
            ExecResult result = databaseProcess(db, () -> POSTGRES.execInContainer(ExecConfig.builder().command(new String[] {
                    "psql", "-X", "-q", "-U", POSTGRES.getUsername(), "-d", db, "-f", "/seed/" + USERS,
                    "-c", "SHOW log_statement", "-c", "SHOW log_min_messages"}).envVars(environment).build()));
            Run rerun = new Run(result.getExitCode(), result.getStdout(), result.getStderr());
            assertSucceeded(rerun);
            assertTrue(rerun.stdout().contains("all") && rerun.stdout().contains("debug5"));
            assertFalse(discloses(POSTGRES.getLogs()), "same-session rerun server diagnostics (withheld)");
        }
    }

    @Test void privateConsumerPreservesPreexistingSharedIdentitiesAndAttestation() throws Exception {
        String db = POSTGRES.getDatabaseName();
        assertEquals(List.of("0|0"), rows(db, "SELECT (SELECT count(*) FROM public.users WHERE id IN ('" + INSTRUCTOR + "','" + LEARNER
                + "')), (SELECT count(*) FROM public.courses WHERE id='" + PYTHON + "')"), "sentinel admission");
        UUID enrollment = UUID.randomUUID(), material = UUID.randomUUID(), session = UUID.randomUUID(), token = UUID.randomUUID();
        UUID chapter = final5("course/python/chapter/1"), lesson = final5("course/python/chapter/1/lesson/1");
        String previous = targetSetting(db);
        boolean inserted = false, settingAttempted = false;
        try {
            try (Connection c = connect(db); var statement = c.createStatement()) {
                c.setAutoCommit(false);
                statement.execute("INSERT INTO public.users VALUES ('" + INSTRUCTOR + "','instructor@example.test','sentinel-only','Preexisting','instructor','active'),"
                        + "('" + LEARNER + "','learner@example.test','sentinel-only','Foreign Learner','learner','active')");
                statement.execute("INSERT INTO public.courses VALUES ('" + PYTHON + "','" + INSTRUCTOR + "','Foreign Course','Foreign description',NULL,'published',false,NULL)");
                statement.execute("INSERT INTO public.chapters VALUES ('" + chapter + "','" + PYTHON + "','Foreign Chapter',1)");
                statement.execute("INSERT INTO public.lessons VALUES ('" + lesson + "','" + chapter + "','Foreign Lesson',NULL,1,'published')");
                statement.execute("INSERT INTO public.learning_materials VALUES ('" + material + "','" + lesson + "','Foreign Material','text','published','Foreign text',NULL,NULL,NULL)");
                statement.execute("INSERT INTO public.enrollments(id,user_id,course_id,status) VALUES ('" + enrollment + "','" + LEARNER + "','" + PYTHON + "','active')");
                statement.execute("INSERT INTO public.refresh_sessions(id,user_id,created_at,expires_at) VALUES ('" + session + "','" + INSTRUCTOR + "',now(),now()+interval '1 day')");
                statement.execute("INSERT INTO public.refresh_tokens(id,session_id,token_digest,issued_at,expires_at) VALUES ('" + token + "','" + session + "',decode(repeat('00',32),'hex'),now(),now()+interval '1 hour')");
                c.commit(); inserted = true;
            }
            settingAttempted = true; attest(db, "preexisting-sentinel");
            String before = snapshot(db);
            List<String> auth = rows(db, "SELECT id,xmin::text FROM public.refresh_sessions UNION ALL SELECT id,xmin::text FROM public.refresh_tokens ORDER BY id");
            seededRecordsAreServedByTheAuthAndCatalogueConsumers();
            assertSafeEquals(before, snapshot(db), "preexisting shared rows and xmin, including foreign Enrollment/material");
            assertEquals(auth, rows(db, "SELECT id,xmin::text FROM public.refresh_sessions UNION ALL SELECT id,xmin::text FROM public.refresh_tokens ORDER BY id"), "preexisting session/token identities and versions");
            assertEquals("preexisting-sentinel", targetSetting(db));
        } finally {
            try {
                if (inserted) guarded("owned shared sentinel cleanup", () -> {
                    try (Connection c = connect(db); var statement = c.createStatement()) {
                        c.setAutoCommit(false);
                        statement.execute("DELETE FROM public.refresh_tokens WHERE id='" + token + "'");
                        statement.execute("DELETE FROM public.refresh_sessions WHERE id='" + session + "'");
                        statement.execute("DELETE FROM public.enrollments WHERE id='" + enrollment + "'");
                        statement.execute("DELETE FROM public.learning_materials WHERE id='" + material + "'");
                        statement.execute("DELETE FROM public.lessons WHERE id='" + lesson + "'");
                        statement.execute("DELETE FROM public.chapters WHERE id='" + chapter + "'");
                        statement.execute("DELETE FROM public.courses WHERE id='" + PYTHON + "'");
                        statement.execute("DELETE FROM public.users WHERE id IN ('" + INSTRUCTOR + "','" + LEARNER + "')");
                        c.commit();
                    }
                });
            } finally { if (settingAttempted) restoreTargetSetting(db, previous); }
        }
    }

    @ParameterizedTest @ValueSource(ints = {0, 1, 2, 3, 4})
    void partialConsumerLoadsOwnOnlyTheirDatabaseAndBucket(int committedFiles) throws Exception {
        String shared = snapshot(POSTGRES.getDatabaseName());
        String setting = targetSetting(POSTGRES.getDatabaseName());
        String name, bucket;
        try (ConsumerFixture fixture = ConsumerFixture.open()) {
            name = fixture.database; bucket = fixture.storage.bucket;
            List<String> files = List.of(USERS, COURSES, GRAPH, PROFILES);
            for (int i = 0; i < committedFiles; i++) assertFinalLoaded(name, files.get(i));
            // An unreferenced object is still owned by this private bucket and must be removed.
            try (S3Client admin = storageAdministrator()) {
                admin.putObject(request -> request.bucket(bucket).key("materials/" + UUID.randomUUID()),
                        software.amazon.awssdk.core.sync.RequestBody.fromString("owned orphan sentinel"));
            }
        }
        try (Connection admin = connect(POSTGRES.getDatabaseName())) { assertEquals(-1, databaseOid(admin, name)); }
        try (S3Client admin = storageAdministrator()) { assertTrue(admin.listBuckets().buckets().stream().noneMatch(row -> bucket.equals(row.name()))); }
        assertSafeEquals(shared, snapshot(POSTGRES.getDatabaseName()), "shared database after partial private load");
        assertEquals(setting, targetSetting(POSTGRES.getDatabaseName()));
    }

    @Test void outerConnectionFailureInvalidatesLaterSharedTestsAndPreservesOwnedDatabases() throws Exception {
        String db = freshDatabase();
        boolean[] checkpoint = {false};
        IllegalStateException simulated = expectFailure(() -> dropOwnedDatabases(() -> {
            Connection closed = connect(POSTGRES.getDatabaseName()); closed.close(); checkpoint[0] = true; return closed;
        }));
        try {
            assertSame(simulated, isolationLoss());
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
            try (Connection admin = connect(POSTGRES.getDatabaseName())) { assertEquals(CREATED.get(db).longValue(), databaseOid(admin, db)); }
        } finally { finishSimulation(simulated, checkpoint[0], () -> {
            try (Connection admin = connect(POSTGRES.getDatabaseName())) { dropOwnedDatabase(admin, db, CREATED.get(db)); }
        }); }
    }

    @Test void databaseReplacementAtOuterTeardownIsPreservedAndFailsClosed() throws Exception {
        String db = freshDatabase(), renamed = db + "_old";
        long original = CREATED.get(db), replacement;
        try (Connection admin = connect(POSTGRES.getDatabaseName()); var statement = admin.createStatement()) {
            statement.execute("ALTER DATABASE " + db + " RENAME TO " + renamed);
            statement.execute("CREATE DATABASE " + db);
            replacement = databaseOid(admin, db);
        }
        IllegalStateException simulated = expectFailure(() -> dropOwnedDatabases(() -> connect(POSTGRES.getDatabaseName())));
        boolean checkpoint = simulated.getMessage().startsWith("owned database identity mismatch");
        try {
            assertSame(simulated, isolationLoss());
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
            try (Connection admin = connect(POSTGRES.getDatabaseName())) { assertEquals(replacement, databaseOid(admin, db)); }
        } finally { finishSimulation(simulated, checkpoint, () -> {
            try (Connection admin = connect(POSTGRES.getDatabaseName()); var statement = admin.createStatement()) {
                // The probe itself owns both identities and observed their successful CREATEs.
                dropOwnedDatabase(admin, db, replacement);
                statement.execute("ALTER DATABASE " + renamed + " RENAME TO " + db);
                synchronized (CREATED) { CREATED.put(db, original); }
                dropOwnedDatabase(admin, db, original);
            }
        }); }
    }

    @Test void minioTeardownFailurePreservesOtherBucketsAndInvalidatesLaterTests() throws Exception {
        StorageFixture owned = new StorageFixture(), other = new StorageFixture();
        owned.provision(); other.provision();
        boolean[] checkpoint = {false};
        IllegalStateException simulated;
        try (S3Client admin = storageAdministrator()) {
            admin.putObject(r -> r.bucket(owned.bucket).key("materials/" + UUID.randomUUID()),
                    software.amazon.awssdk.core.sync.RequestBody.fromString("owned sentinel"));
            simulated = expectFailure(() -> owned.close(() -> {
                // A transport error is not proof of the intended nonempty-bucket rejection.
                owned.states.put(StorageResource.BUCKET, ResourceState.DELETE_UNKNOWN);
                try { admin.deleteBucket(r -> r.bucket(owned.bucket)); }
                catch (software.amazon.awssdk.services.s3.model.S3Exception rejected) {
                    if (rejected.statusCode() == 409 && rejected.awsErrorDetails() != null
                            && "BucketNotEmpty".equals(rejected.awsErrorDetails().errorCode())) {
                        checkpoint[0] = true; owned.states.put(StorageResource.BUCKET, ResourceState.OWNED);
                    }
                    throw rejected;
                }
            }));
        }
        try {
            assertSame(simulated, isolationLoss());
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
            try (S3Client admin = storageAdministrator()) {
                assertTrue(admin.listBuckets().buckets().stream().anyMatch(r -> other.bucket.equals(r.name())));
                assertEquals(1, admin.listObjectsV2(r -> r.bucket(owned.bucket)).keyCount());
            }
            owned.close();
            assertTrue(other.exists(StorageResource.BUCKET));
        } finally { finishSimulation(simulated, checkpoint[0], () -> {
            if (!checkpoint[0]) throw new IllegalStateException("settled BucketNotEmpty rejection witness missing");
            owned.close(); other.close();
        }); }
    }

    @Test void minioBootstrapRefusesAnExistingBucketAndPreservesIt() throws Exception {
        StorageFixture proposed = new StorageFixture();
        try (S3Client admin = storageAdministrator()) {
            admin.createBucket(r -> r.bucket(proposed.bucket));
            IllegalStateException simulated = expectFailure(proposed::provision);
            boolean checkpoint = simulated.getMessage().startsWith("storage resource admission collision");
            try {
                assertSame(simulated, isolationLoss());
                assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
                assertFalse(proposed.admitted);
                proposed.close();
                assertTrue(proposed.exists(StorageResource.BUCKET));
            } finally { finishSimulation(simulated, checkpoint, () -> {
                proposed.close(); admin.deleteBucket(r -> r.bucket(proposed.bucket));
            }); }
        }
    }

    @Test void isolationFailuresNeverRetainSensitiveProviderDiagnostics() {
        String sentinel = secret("failure-" + password());
        boolean[] checkpoint = {false};
        IllegalStateException failure = expectFailure(
                () -> guarded("injected teardown", () -> { checkpoint[0] = true; throw new SQLException(sentinel); }));
        try { assertNoDisclosure(failure, List.of(sentinel)); assertNull(failure.getCause()); }
        finally { finishSimulation(failure, checkpoint[0], () -> { }); }
    }

    private static IllegalStateException expectFailure(CheckedAction action) {
        Set<Throwable> expected = java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<>());
        assertNull(EXPECTED_FAILURES.get(), "simulation capture cannot nest");
        EXPECTED_FAILURES.set(expected);
        try {
            IllegalStateException token = assertThrows(IllegalStateException.class, action::run);
            expected.removeIf(loss -> loss != token && !(loss instanceof IsolationFailure safe && safe.refusal));
            QUALIFIED_FAILURES.put(token, expected); return token;
        } finally { EXPECTED_FAILURES.remove(); }
    }

    private static IllegalStateException expectRelatedFailure(IllegalStateException first, CheckedAction action) {
        Set<Throwable> previous = QUALIFIED_FAILURES.get(first);
        IllegalStateException related = expectFailure(action);
        Set<Throwable> captured = QUALIFIED_FAILURES.remove(related);
        captured.removeIf(loss -> !(loss instanceof IsolationFailure safe && safe.refusal));
        previous.addAll(captured); QUALIFIED_FAILURES.put(first, previous); return related;
    }

    private static void finishSimulation(IllegalStateException token, boolean checkpoint, CheckedAction cleanup) {
        guarded("qualification cleanup", cleanup);
        assertTrue(checkpoint, "intended fault checkpoint was reached");
        Set<Throwable> expected = QUALIFIED_FAILURES.getOrDefault(token, Set.of(token));
        assertTrue(clearSimulatedIsolationLosses(token, expected), "only the exact known simulation tokens may be cleared");
        QUALIFIED_FAILURES.remove(token);
    }

    private static String targetSetting(String db) throws SQLException {
        List<String> values = rows(db, "SELECT substr(value, length('codemastery.seed_target=')+1) FROM pg_db_role_setting "
                + "CROSS JOIN LATERAL unnest(setconfig) value WHERE setdatabase=(SELECT oid FROM pg_database WHERE datname=current_database()) "
                + "AND setrole=0 AND value LIKE 'codemastery.seed\\_target=%'");
        return values.isEmpty() ? null : values.getFirst();
    }

    private static void restoreTargetSetting(String db, String previous) {
        guarded("shared sentinel attestation restore", () -> {
            try (Connection c = connect(db)) {
                if (previous == null) c.createStatement().execute("ALTER DATABASE " + db + " RESET codemastery.seed_target");
                else try (var q = c.prepareStatement("SELECT format('ALTER DATABASE %I SET codemastery.seed_target=%L',current_database(),?)")) {
                    q.setString(1, previous);
                    try (var r = q.executeQuery()) { r.next(); c.createStatement().execute(r.getString(1)); }
                }
            }
        });
    }
    private static final String PDF_TITLE = "Slides: Variable Declaration and Naming Conventions";

    private static String readmeProcedure() throws Exception {
        String text = Files.readString(Path.of("..", "sample-data", "README.md"));
        int marker = text.indexOf("<!-- SD-F-IR-03-05:");
        int begin = text.indexOf("python3 - <<'PY'\n", marker) + "python3 - <<'PY'\n".length();
        int end = text.indexOf("\nPY\n```", begin);
        assertTrue(marker >= 0 && begin > marker && end > begin, "executable README procedure markers");
        return text.substring(begin, end);
    }

    private static Process startReadme(String api, String action, String selected, String instructor, String p1, Path temporary) throws Exception {
        ProcessBuilder builder = new ProcessBuilder("python3", "-").directory(Path.of("..").toFile());
        builder.environment().putAll(Map.of("CODEMASTERY_SEED_API_URL", api, "CODEMASTERY_SEED_PDF_ACTION", action,
                "CODEMASTERY_SEED_INSTRUCTOR_PASSWORD", instructor, "CODEMASTERY_SEED_P1_PASSWORD", p1,
                "TMPDIR", temporary.toAbsolutePath().toString(), "HTTP_PROXY", "http://127.0.0.1:1"));
        if (selected != null) builder.environment().put("CODEMASTERY_SEED_MATERIAL_ID", selected);
        else builder.environment().remove("CODEMASTERY_SEED_MATERIAL_ID");
        Process child = builder.start();
        try {
            String argv = child.info().command().orElse("") + " " + String.join(" ", child.info().arguments().orElse(new String[0]));
            assertFalse(discloses(argv), "README subprocess arguments contain no credential");
            try (var input = child.getOutputStream()) { input.write(readmeProcedure().getBytes(StandardCharsets.UTF_8)); }
            return child;
        } catch (Exception | AssertionError failure) {
            child.destroyForcibly(); child.waitFor(10, TimeUnit.SECONDS); throw failure;
        }
    }

    private static Run runReadme(String api, String action, String selected, String instructor, String p1, Path temporary) throws Exception {
        Process child = startReadme(api, action, selected, instructor, p1, temporary);
        try {
            assertTrue(child.waitFor(90, TimeUnit.SECONDS), "bounded README procedure");
            Run run = new Run(child.exitValue(), new String(child.getInputStream().readAllBytes(), StandardCharsets.UTF_8),
                    new String(child.getErrorStream().readAllBytes(), StandardCharsets.UTF_8));
            assertRedacted(run);
            return run;
        } finally {
            if (child.isAlive()) { child.destroyForcibly(); assertTrue(child.waitFor(10, TimeUnit.SECONDS), "join README writer before fixture cleanup"); }
        }
    }

    /** HTTP fault oracle for the literal README client; real CT09 is checked separately below. */
    private static final class ProcedureServer implements AutoCloseable {
        final com.sun.net.httpserver.HttpServer server;
        final String instructorPassword, p1Password;
        final String instructorToken = secret("header." + password() + ".signature");
        final String p1Token = secret("header." + password() + ".signature");
        final String id = UUID.randomUUID().toString();
        final AtomicInteger uploads = new AtomicInteger(), publications = new AtomicInteger(), redirects = new AtomicInteger();
        final java.util.concurrent.CountDownLatch uploadReceived = new java.util.concurrent.CountDownLatch(1);
        final java.util.concurrent.CountDownLatch releaseUpload = new java.util.concurrent.CountDownLatch(1);
        volatile String fault;
        volatile boolean uploaded, published, passwordsPreserved = true;

        ProcedureServer(String fault, String instructor, String p1) throws Exception {
            this.fault = fault; instructorPassword = instructor; p1Password = p1;
            uploaded = fault.equals("existing") || fault.equals("ambiguous");
            server = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/", exchange -> {
                try { handle(exchange); }
                catch (Exception failure) {
                    try { respond(exchange, 500, "{}".getBytes(StandardCharsets.UTF_8), "application/json"); }
                    catch (Exception ignored) { exchange.close(); }
                }
            });
            server.start();
        }

        String api() { return "http://127.0.0.1:" + server.getAddress().getPort(); }
        Map<String, Object> metadata() { return Map.of("id", id, "title", PDF_TITLE, "materialType", "file", "publicationStatus", published ? "published" : "hidden"); }
        void json(com.sun.net.httpserver.HttpExchange exchange, int code, Object value) throws Exception {
            respond(exchange, code, tools.jackson.databind.json.JsonMapper.builder().build().writeValueAsBytes(value), "application/json");
        }
        void handle(com.sun.net.httpserver.HttpExchange exchange) throws Exception {
            String path = exchange.getRequestURI().getPath(), method = exchange.getRequestMethod();
            if (path.equals("/redirect-target")) { redirects.incrementAndGet(); json(exchange, 200, Map.of()); return; }
            if (path.equals("/api/auth/login")) {
                var value = tools.jackson.databind.json.JsonMapper.builder().build().readTree(exchange.getRequestBody().readAllBytes());
                boolean instructor = value.path("email").asString().equals("instructor@example.test");
                passwordsPreserved &= value.path("password").asString().equals(instructor ? instructorPassword : p1Password);
                if (fault.equals("login-401") || fault.equals("p1-login-401") && !instructor) { json(exchange, 401, Map.of()); return; }
                if (fault.equals("login-empty")) { respond(exchange, 200, new byte[0], "application/json"); return; }
                if (fault.equals("login-malformed")) { respond(exchange, 200, instructorPassword.getBytes(StandardCharsets.UTF_8), "application/json"); return; }
                if (fault.equals("login-duplicate")) { respond(exchange, 200, "{\"accessToken\":\"a\",\"accessToken\":\"b\"}".getBytes(StandardCharsets.UTF_8), "application/json"); return; }
                if (fault.equals("login-redirect")) { redirect(exchange); return; }
                json(exchange, 200, Map.of("accessToken", instructor ? instructorToken : p1Token, "user", Map.of(
                        "id", instructor ? INSTRUCTOR.toString() : final5("user/p1").toString(), "role", instructor ? "Instructor" : "Learner")));
                return;
            }
            String materialsPath = "/api/instructor/courses/" + PYTHON + "/lessons/"
                    + final5("course/python/chapter/1/lesson/1") + "/file-materials";
            if (path.endsWith("/file-materials") && method.equals("POST")) {
                exchange.getRequestBody().readAllBytes();
                uploads.incrementAndGet();
                if (!path.equals(materialsPath)) { json(exchange, 404, Map.of()); return; }
                if (fault.equals("upload-400")) { json(exchange, 400, Map.of()); return; }
                uploaded = true;
                if (fault.equals("upload-wait")) {
                    uploadReceived.countDown();
                    if (!releaseUpload.await(20, TimeUnit.SECONDS)) { exchange.close(); return; }
                }
                switch (fault) {
                    case "upload-lost-response" -> exchange.close();
                    case "upload-500" -> json(exchange, 500, Map.of());
                    case "upload-redirect" -> redirect(exchange);
                    case "upload-empty" -> respond(exchange, 201, new byte[0], "application/json");
                    case "upload-malformed" -> respond(exchange, 201, p1Password.getBytes(StandardCharsets.UTF_8), "application/json");
                    case "upload-missing-id" -> json(exchange, 201, Map.of("materialType", "file"));
                    case "upload-bad-id" -> json(exchange, 201, Map.of("id", "invalid", "title", PDF_TITLE, "materialType", "file", "publicationStatus", "hidden"));
                    case "upload-wrong-kind" -> json(exchange, 201, Map.of("id", id, "title", PDF_TITLE, "materialType", "text", "publicationStatus", "hidden"));
                    default -> json(exchange, 201, metadata());
                }
                return;
            }
            if (path.endsWith("/publication") && method.equals("PUT")) {
                exchange.getRequestBody().readAllBytes();
                publications.incrementAndGet();
                if (!uploaded || !path.equals(materialsPath + "/" + id + "/publication")) {
                    json(exchange, 404, Map.of());
                    return;
                }
                if (fault.equals("publication-500")) { json(exchange, 500, Map.of()); return; }
                published = true;
                if (fault.equals("publication-malformed")) respond(exchange, 200, new byte[0], "application/json");
                else json(exchange, 200, metadata());
                return;
            }
            if (path.endsWith("/file")) {
                boolean owner = ("Bearer " + instructorToken).equals(exchange.getRequestHeaders().getFirst("Authorization"));
                if (fault.equals("owner-download-500") && owner || fault.equals("learner-download-403") && !owner) { json(exchange, owner ? 500 : 403, Map.of()); return; }
                byte[] pdf = Files.readAllBytes(SLIDES);
                if (fault.equals("digest-mismatch")) pdf[20] ^= 1;
                exchange.getResponseHeaders().set("Cache-Control", "no-store");
                exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
                if (!fault.equals("headers-invalid")) exchange.getResponseHeaders().set("Content-Disposition", "attachment; filename=\"sample-slides.pdf\"; filename*=UTF-8''sample-slides.pdf");
                respond(exchange, 200, pdf, "application/pdf"); return;
            }
            if (method.equals("GET")) {
                if (fault.equals("owned-malformed")) { json(exchange, 200, Map.of()); return; }
                List<Object> materials = new ArrayList<>();
                if (uploaded) materials.add(metadata());
                if (fault.equals("ambiguous")) materials.add(Map.of("id", UUID.randomUUID().toString(), "title", PDF_TITLE, "materialType", "file", "publicationStatus", "hidden"));
                json(exchange, 200, Map.of("id", final5("course/python/chapter/1/lesson/1").toString(), "materials", materials));
                return;
            }
            json(exchange, 404, Map.of());
        }
        void redirect(com.sun.net.httpserver.HttpExchange exchange) throws Exception {
            exchange.getResponseHeaders().set("Location", api() + "/redirect-target"); json(exchange, 302, Map.of());
        }
        private static void respond(com.sun.net.httpserver.HttpExchange exchange, int code, byte[] bytes, String type) throws Exception {
            exchange.getResponseHeaders().set("Content-Type", type);
            exchange.sendResponseHeaders(code, bytes.length == 0 ? -1 : bytes.length);
            try (var output = exchange.getResponseBody()) { output.write(bytes); }
            exchange.close();
        }
        @Override public void close() { server.stop(0); }
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            # fault                POST PUT published  expected diagnostic prefix
            login-401             | 0 | 0 | false | Sign-in rejected (HTTP 401)
            p1-login-401          | 0 | 0 | false | Sign-in rejected (HTTP 401)
            login-redirect        | 0 | 0 | false | Sign-in rejected (HTTP 302)
            login-empty           | 0 | 0 | false | Sign-in returned invalid JSON
            login-malformed       | 0 | 0 | false | Sign-in returned invalid JSON
            login-duplicate       | 0 | 0 | false | Sign-in returned invalid JSON
            owned-malformed       | 0 | 0 | false | Unexpected owned Lesson
            existing              | 0 | 0 | false | A file already exists
            ambiguous             | 0 | 0 | false | Multiple file materials exist
            upload-400            | 1 | 0 | false | Upload rejected (HTTP 400)
            upload-500            | 1 | 0 | false | Upload outcome UNKNOWN
            upload-empty          | 1 | 0 | false | Upload outcome UNKNOWN
            upload-malformed      | 1 | 0 | false | Upload outcome UNKNOWN
            upload-missing-id     | 1 | 0 | false | Upload outcome UNKNOWN
            upload-bad-id         | 1 | 0 | false | Upload outcome UNKNOWN
            upload-wrong-kind     | 1 | 0 | false | Upload outcome UNKNOWN
            upload-redirect       | 1 | 0 | false | Upload outcome UNKNOWN
            upload-lost-response  | 1 | 0 | false | Upload outcome UNKNOWN
            publication-500       | 1 | 1 | false | Publication rejected (HTTP 500)
            publication-malformed | 1 | 1 | true  | Publication returned invalid JSON
            owner-download-500    | 1 | 0 | false | Protected download rejected (HTTP 500)
            learner-download-403  | 1 | 1 | true  | Protected download rejected (HTTP 403)
            digest-mismatch       | 1 | 0 | false | Protected PDF headers/bytes failed verification
            headers-invalid       | 1 | 0 | false | Protected PDF headers/bytes failed verification
            """)
    void readmeProcedureFailsClosedWithoutMutationReplayOrLocalFileWrites(String fault, int expectedPosts,
            int expectedPuts, boolean alreadyPublished, String expectedFailure) throws Exception {
        String instructor = secret("  Instructor-\"quoted\\-é  "), p1 = secret("\tP1-\\quoted\"-日本語  ");
        Path directory = Files.createTempDirectory(Path.of("target"), "sd-procedure-");
        Path target = directory.resolve("preserve"), link = directory.resolve("l01-slides.pdf");
        Files.writeString(target, "owned sentinel"); Files.createSymbolicLink(link, target.getFileName());
        try (ProcedureServer server = new ProcedureServer(fault, instructor, p1)) {
            Run run = runReadme(server.api(), "upload", null, instructor, p1, directory);
            assertEquals(1, run.exitCode(), "HTTP/parsing/digest fault must stop the literal procedure");
            assertTrue(run.stderr().startsWith(expectedFailure), "expected failure path: " + fault);
            assertTrue(server.passwordsPreserved, "JSON preserves exact whitespace, quotes, backslashes and Unicode");
            assertEquals(0, server.redirects.get(), "no credential-bearing redirect");
            assertEquals(expectedPosts, server.uploads.get(), "upload attempts before manual resume");
            assertEquals("owned sentinel", Files.readString(target));
            assertTrue(Files.isSymbolicLink(link), "pre-existing symlink untouched");
            try (var names = Files.list(directory)) { assertEquals(2, names.count(), "procedure created no secret/download/temp files"); }
            int initialPuts = server.publications.get();
            assertEquals(expectedPuts, initialPuts, "publication attempts before manual resume");
            assertEquals(alreadyPublished, server.published, "server state before explicit recovery");
            if (fault.equals("upload-400")) assertFalse(server.uploaded);
            if (expectedPosts == 1 && !fault.equals("upload-400")) {
                assertTrue(server.uploaded);
                // A stopped/unknown operation is recovered through an explicit existing identity, never another POST.
                server.fault = "none";
                Run resumed = runReadme(server.api(), "resume", server.id, instructor, p1, directory);
                assertSucceeded(resumed);
                assertEquals(1, server.uploads.get());
                assertTrue(server.published);
                assertEquals(alreadyPublished ? 0 : 1, server.publications.get() - initialPuts,
                        "manual resume publishes only a still-hidden material");
                assertTrue(resumed.stdout().contains(SLIDES_SHA256));
            }
        } finally { Files.deleteIfExists(link); Files.deleteIfExists(target); Files.deleteIfExists(directory); }
    }

    @Test void readmeProcedureSupportsInspectAndConcurrentExistingMaterialVerification() throws Exception {
        String password = secret("  concurrent-\"\\é-日本語  ");
        Path directory = Files.createTempDirectory(Path.of("target"), "sd-procedure-");
        try (ProcedureServer server = new ProcedureServer("none", password, password)) {
            assertSucceeded(runReadme(server.api(), "inspect", null, password, password, directory));
            assertEquals(0, server.uploads.get());
            assertEquals(0, server.publications.get());
            assertSucceeded(runReadme(server.api(), "upload", null, password, password, directory));
            assertEquals(1, server.uploads.get());
            assertEquals(1, server.publications.get());
            assertTrue(server.published);
            var pool = workers(2, Set.of());
            try {
                var one = pool.submit(() -> runReadme(server.api(), "resume", server.id, password, password, directory));
                var two = pool.submit(() -> runReadme(server.api(), "resume", server.id, password, password, directory));
                assertSucceeded(one.get(30, TimeUnit.SECONDS)); assertSucceeded(two.get(30, TimeUnit.SECONDS));
                assertEquals(1, server.uploads.get()); assertEquals(1, server.publications.get());
            } finally { shutdownPool(pool); }
            try (var names = Files.list(directory)) { assertEquals(0, names.count()); }
        } finally { Files.deleteIfExists(directory); }
    }

    @Test void literalReadmeProcedureProvisionsAndResumesAgainstRealCt09() throws Exception {
        String instructor = secret("  real-\"\\é-Instructor-" + password() + "  ");
        String learner = secret("\tP1-\"\\日本語-" + password() + "  ");
        Path directory = Files.createTempDirectory(Path.of("target"), "sd-real-procedure-");
        try (ConsumerFixture fixture = ConsumerFixture.open()) {
            Map<String, String> inputs = finalEnvironment();
            inputs.put("CODEMASTERY_SEED_INSTRUCTOR_PASSWORD_HASH", secret(BCRYPT.encode(instructor)));
            inputs.put(hashVariable("p1"), secret(BCRYPT.encode(learner)));
            for (String file : List.of(USERS, COURSES, GRAPH, PROFILES)) assertSucceeded(psql(fixture.database, file, inputs));
            Run first = runReadme(fixture.api(), "upload", null, instructor, learner, directory);
            assertSucceeded(first); assertTrue(first.stdout().contains(SLIDES_SHA256));
            String id = rows(fixture.database, "SELECT id FROM public.learning_materials WHERE material_type='file'").getFirst();
            Run inspect = runReadme(fixture.api(), "inspect", null, instructor, learner, directory);
            assertSucceeded(inspect); assertTrue(inspect.stdout().contains(id));
            assertSucceeded(runReadme(fixture.api(), "resume", id, instructor, learner, directory));
            assertNotEquals(0, runReadme(fixture.api(), "upload", null, instructor, learner, directory).exitCode());
            assertEquals(List.of("1"), rows(fixture.database, "SELECT count(*) FROM public.learning_materials WHERE material_type='file'"));
            try (var names = Files.list(directory)) { assertEquals(0, names.count()); }
        } finally { Files.deleteIfExists(directory); }
    }

    @Test void contextShutdownFailurePreservesPrivateResourcesAndInvalidatesLaterTests() throws Exception {
        ConsumerFixture fixture = ConsumerFixture.open();
        boolean[] checkpoint = {false};
        IllegalStateException simulated = expectFailure(() -> fixture.close(() -> {
            try (Connection c = connect(POSTGRES.getDatabaseName())) { c.close(); checkpoint[0] = true; c.createStatement(); }
        }));
        try {
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
            assertTrue(fixture.application.isActive());
            try (Connection admin = connect(POSTGRES.getDatabaseName())) { assertEquals(CREATED.get(fixture.database).longValue(), databaseOid(admin, fixture.database)); }
            assertTrue(fixture.storage.exists(StorageResource.BUCKET));
        } finally { finishSimulation(simulated, checkpoint[0], fixture::close); }
    }

    @Test void documentedInteractiveHashBlocksPreserveExactCt01Passwords() throws Exception {
        String readme = Files.readString(Path.of("..", "sample-data", "README.md"));
        int generator = readme.indexOf("seed_hash() {");
        String function = readme.substring(generator, readme.indexOf("\n```", generator));
        String interim = bashBlock(readme, "printf 'Instructor password:");
        String added = bashBlock(readme, "printf 'Administrator password:");
        List<String> passwords = List.of("  Instructor-Exact-Whitespace  ", " ".repeat(15),
                "Admin-\"quoted\\exact-password", "日本語-é-P1-Exact-Password", "😀".repeat(15), "é".repeat(36));
        for (String value : passwords) secret(value);
        Path directory = Files.createTempDirectory(Path.of("target"), "sd-password-procedure-");
        Path classpath = directory.resolve("classpath");
        Files.writeString(classpath, System.getProperty("surefire.test.class.path", System.getProperty("java.class.path")));
        String cp = "'" + classpath.toAbsolutePath().toString().replace("'", "'\\''") + "'";
        function = function.replace("backend/target/seed-hash.classpath", cp);
        StringBuilder verify = new StringBuilder("\njshell --feedback silent --class-path \"$(cat " + cp + ")\" - <<'SD_VERIFY'\n"
                + "var e = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder();\n");
        List<String> names = List.of("INSTRUCTOR", "LEARNER", "ADMIN", "P1", "P2", "P3");
        for (int i = 0; i < names.size(); i++) verify.append("System.out.println(\"PASSWORD_ROUND_TRIP=\" + e.matches(System.getenv(\"SD_EXPECTED_")
                .append(i).append("\"), System.getenv(\"CODEMASTERY_SEED_").append(names.get(i)).append("_PASSWORD_HASH\")));\n");
        verify.append("/exit\nSD_VERIFY\n");
        ProcessBuilder builder = new ProcessBuilder("bash", "-c", "set -eu\n" + function + "\n" + interim + "\n" + added + verify)
                .directory(Path.of("..").toFile());
        builder.environment().remove("BASH_ENV"); builder.environment().remove("SHELLOPTS");
        for (int i = 0; i < passwords.size(); i++) builder.environment().put("SD_EXPECTED_" + i, passwords.get(i));
        Process child = builder.start();
        try {
            try (var input = child.getOutputStream()) { input.write((String.join("\n", passwords) + "\n").getBytes(StandardCharsets.UTF_8)); }
            assertTrue(child.waitFor(90, TimeUnit.SECONDS), "bounded literal password procedure");
            Run result = new Run(child.exitValue(), new String(child.getInputStream().readAllBytes(), StandardCharsets.UTF_8),
                    new String(child.getErrorStream().readAllBytes(), StandardCharsets.UTF_8));
            assertSucceeded(result);
            assertEquals(6, result.stdout().lines().filter(line -> line.equals("PASSWORD_ROUND_TRIP=true")).count(), "every exact password matches its generated hash");
            assertFalse(result.stdout().contains("PASSWORD_ROUND_TRIP=false"));
        } finally {
            if (child.isAlive()) { child.destroyForcibly(); assertTrue(child.waitFor(10, TimeUnit.SECONDS)); }
            Files.deleteIfExists(classpath); Files.deleteIfExists(directory);
        }
    }

    private static String bashBlock(String readme, String marker) {
        int position = readme.indexOf(marker);
        int start = readme.lastIndexOf("```bash\n", position) + "```bash\n".length();
        return readme.substring(start, readme.indexOf("```", position));
    }
    @Test void partialConsumerBootstrapFailureRetainsOwnershipForSafeOuterCleanup() throws Exception {
        String before = snapshot(POSTGRES.getDatabaseName());
        ConsumerFixture[] created = new ConsumerFixture[1];
        boolean[] checkpoint = {false};
        IllegalStateException simulated = expectFailure(() -> ConsumerFixture.open(fixture -> {
            created[0] = fixture;
            try { execute(fixture.database, "SELECT 1/0"); }
            catch (SQLException rejected) { checkpoint[0] = "22012".equals(rejected.getSQLState()); throw rejected; }
        }));
        try {
            assertTrue(checkpoint[0]); assertNotNull(created[0]);
            assertSame(simulated, isolationLoss());
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
            assertTrue(ACTIVE_CONSUMERS.contains(created[0]));
            try (Connection admin = connect(POSTGRES.getDatabaseName())) {
                assertEquals(CREATED.get(created[0].database).longValue(), databaseOid(admin, created[0].database));
            }
            assertSafeEquals(before, snapshot(POSTGRES.getDatabaseName()), "shared state after failed private bootstrap");
        } finally { finishSimulation(simulated, checkpoint[0], () -> { if (created[0] != null) created[0].close(); }); }
        assertFalse(ACTIVE_CONSUMERS.contains(created[0]));
    }

    @Test void interruptedReadmeUploadIsJoinedAndRecoveredWithoutASecondPost() throws Exception {
        String password = secret("  interrupted-\"\\é-password  ");
        Path directory = Files.createTempDirectory(Path.of("target"), "sd-interrupted-procedure-");
        try (ProcedureServer server = new ProcedureServer("upload-wait", password, password)) {
            Process child = startReadme(server.api(), "upload", null, password, password, directory);
            try {
                assertTrue(server.uploadReceived.await(15, TimeUnit.SECONDS), "upload reached controlled server barrier");
                child.destroy();
                assertTrue(child.waitFor(10, TimeUnit.SECONDS), "interrupted caller joined before cleanup/recovery");
                assertNotEquals(0, child.exitValue());
                assertEquals(1, server.uploads.get()); assertEquals(0, server.publications.get());
            } finally {
                if (child.isAlive()) { child.destroyForcibly(); assertTrue(child.waitFor(10, TimeUnit.SECONDS)); }
                server.releaseUpload.countDown();
            }
            server.fault = "none";
            assertSucceeded(runReadme(server.api(), "resume", server.id, password, password, directory));
            assertEquals(1, server.uploads.get());
            assertEquals(1, server.publications.get(), "interrupted upload resumes with exactly one publication");
            assertTrue(server.published);
            try (var names = Files.list(directory)) { assertEquals(0, names.count()); }
        } finally { Files.deleteIfExists(directory); }
    }

    @Test void unacknowledgedDatabaseCreationIsPreservedAndOuterTeardownCannotSucceed() throws Exception {
        String[] attempted = new String[1];
        IllegalStateException simulated = expectFailure(() -> freshDatabase(database -> {
            attempted[0] = database;
            throw new SQLException("injected acknowledgement loss before catalog identity");
        }));
        try {
            assertNotNull(attempted[0]); assertTrue(PENDING_DATABASES.contains(attempted[0]));
            assertFalse(CREATED.containsKey(attempted[0]));
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
            try (Connection admin = connect(POSTGRES.getDatabaseName())) { assertTrue(databaseOid(admin, attempted[0]) > 0); }
            expectRelatedFailure(simulated, SampleDataSeedIntegrationTest::dropDisposableDatabases);
            try (Connection admin = connect(POSTGRES.getDatabaseName())) { assertTrue(databaseOid(admin, attempted[0]) > 0, "unproven resource was not dropped"); }
        } finally { finishSimulation(simulated, attempted[0] != null, () -> {
            if (attempted[0] == null) throw new IllegalStateException("CREATE checkpoint was not reached");
            // Only this qualification observed successful CREATE; ordinary cleanup never guesses.
            try (Connection admin = connect(POSTGRES.getDatabaseName())) {
                long oid = databaseOid(admin, attempted[0]);
                synchronized (CREATED) { CREATED.put(attempted[0], oid); }
                PENDING_DATABASES.remove(attempted[0]);
                dropOwnedDatabase(admin, attempted[0], oid);
            }
        }); }
    }


    private static S3Client storageConsumer(StorageFixture fixture) {
        return S3Client.builder().endpointOverride(java.net.URI.create(storageEndpoint())).region(Region.US_EAST_1)
                .overrideConfiguration(c -> c.apiCallTimeout(Duration.ofSeconds(10))
                        .retryStrategy(software.amazon.awssdk.retries.StandardRetryStrategy.builder().maxAttempts(1).build()))
                .forcePathStyle(true).credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create(fixture.user, fixture.credential))).build();
    }

    private static void assertStorageSentinel(StorageFixture fixture, String key) throws Exception {
        try (S3Client client = storageConsumer(fixture)) {
            assertEquals("unrelated owned sentinel", client.getObjectAsBytes(r -> r.bucket(fixture.bucket).key(key)).asUtf8String());
        }
        assertTrue(fixture.exists(StorageResource.USER)); assertTrue(fixture.exists(StorageResource.POLICY)); assertTrue(fixture.exists(StorageResource.ATTACHMENT));
    }

    static Stream<Arguments> storageCollisions() {
        return Stream.of("bucket", "user", "policy").flatMap(name -> Stream.of(true, false).map(registered -> Arguments.of(name, registered)));
    }

    @ParameterizedTest @MethodSource("storageCollisions")
    void storageAdmissionPreservesExistingResourcesAndCredentials(String collision, boolean registered) throws Exception {
        StorageFixture original = new StorageFixture(); original.provision();
        String key = "materials/" + UUID.randomUUID();
        try (S3Client admin = storageAdministrator()) { admin.putObject(r -> r.bucket(original.bucket).key(key), software.amazon.awssdk.core.sync.RequestBody.fromString("unrelated owned sentinel")); }
        StorageFixture candidate = new StorageFixture(null, collision.equals("bucket") ? original.bucket : "sd02-" + UUID.randomUUID(),
                collision.equals("user") ? original.user : secret(password()), secret(password() + password()),
                collision.equals("policy") ? original.policy : "sd02-" + UUID.randomUUID());
        if (!registered) ACTIVE_STORAGE.remove(original); // Independently owned provider sentinel, absent from admission's local registry.
        IllegalStateException token = expectFailure(candidate::provision);
        boolean checkpoint = token.getMessage().startsWith("storage resource admission collision");
        Throwable primary = null;
        try {
            assertFalse(candidate.admitted);
            assertTrue(candidate.states.values().stream().allMatch(s -> s == ResourceState.NONE));
            candidate.close(); assertStorageSentinel(original, key);
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
        } catch (Exception | AssertionError failure) { primary = failure; throw failure; } finally {
            if (!registered) ACTIVE_STORAGE.add(original);
            try { finishSimulation(token, checkpoint, () -> { candidate.close(); original.close(); }); }
            catch (Exception | AssertionError cleanup) {
                if (primary == null) throw cleanup;
                primary.addSuppressed(cleanup); // Preserve the discriminating admission assertion on a mutated implementation.
            }
        }
    }

    static Stream<Arguments> storageProvisionFailures() {
        return Stream.of(StorageResource.values()).flatMap(resource -> Stream.of("before", "operation", "acknowledged")
                .map(point -> Arguments.of(resource, point)));
    }

    @ParameterizedTest @MethodSource("storageProvisionFailures")
    void storagePartialAndUnknownProvisioningPreservesUnprovenStages(StorageResource resource, String point) throws Exception {
        StorageFixture fixture = new StorageFixture(), unrelated = new StorageFixture(); unrelated.provision();
        String key = "materials/" + UUID.randomUUID();
        try (S3Client admin = storageAdministrator()) { admin.putObject(r -> r.bucket(unrelated.bucket).key(key), software.amazon.awssdk.core.sync.RequestBody.fromString("unrelated owned sentinel")); }
        boolean[] checkpoint = {false};
        IllegalStateException token = expectFailure(() -> fixture.provision((stage, at) -> {
            if (stage == resource && at.equals(point)) { checkpoint[0] = true; throw new SQLException("injected storage provisioning outcome"); }
        }));
        try {
            assertTrue(checkpoint[0]); assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
            if (point.equals("operation")) {
                assertEquals(ResourceState.UNKNOWN, fixture.states.get(resource));
                expectRelatedFailure(token, fixture::close);
                assertTrue(fixture.exists(resource), "unacknowledged created resource retained");
                assertTrue(ACTIVE_STORAGE.contains(fixture));
            } else fixture.close();
            assertStorageSentinel(unrelated, key);
        } finally { finishSimulation(token, checkpoint[0], () -> {
            if (point.equals("operation")) {
                if (!checkpoint[0]) throw new IllegalStateException("successful operation witness missing");
                // This probe saw the real operation return successfully before withholding the ACK.
                // Ordinary cleanup has no such evidence and never promotes UNKNOWN by a name lookup.
                synchronized (STORAGE_LIFECYCLE) {
                    fixture.verifyCreated(resource); fixture.states.put(resource, ResourceState.ACKNOWLEDGED);
                }
            }
            fixture.close(); unrelated.close();
        }); }
    }

    @Test void realIamCreationFailurePreservesTheUnprovenIdentity() throws Exception {
        StorageFixture fixture = new StorageFixture(null, "sd02-" + UUID.randomUUID(), secret(password()), "x", "sd02-" + UUID.randomUUID());
        IllegalStateException token = expectFailure(fixture::provision);
        boolean checkpoint = fixture.states.get(StorageResource.USER) == ResourceState.UNKNOWN && fixture.settledRejections.contains(StorageResource.USER);
        try {
            assertTrue(checkpoint); assertFalse(fixture.exists(StorageResource.USER));
            expectRelatedFailure(token, fixture::close);
            assertEquals(ResourceState.UNKNOWN, fixture.states.get(StorageResource.USER));
        } finally { finishSimulation(token, checkpoint, () -> {
            // The actual mc error has settled and a separate provider read proves no user exists.
            if (!checkpoint) throw new IllegalStateException("settled user rejection witness missing");
            assertFalse(fixture.exists(StorageResource.USER)); fixture.states.put(StorageResource.USER, ResourceState.REMOVED); fixture.close();
        }); }
    }

    @Test void realPolicyAttachmentFailurePreservesIndependentStages() throws Exception {
        StorageFixture fixture = new StorageFixture(); boolean[] checkpoint = {false};
        IllegalStateException token = expectFailure(() -> fixture.provision((resource, point) -> {
            if (resource == StorageResource.ATTACHMENT && point.equals("before")) {
                storageCommand(fixture, "mc admin policy remove local \"$POLICY\" >/dev/null 2>&1"); checkpoint[0] = true;
            }
        }));
        try {
            assertTrue(checkpoint[0]); assertEquals(ResourceState.UNKNOWN, fixture.states.get(StorageResource.ATTACHMENT));
            assertTrue(fixture.exists(StorageResource.USER)); assertFalse(fixture.exists(StorageResource.ATTACHMENT));
            expectRelatedFailure(token, fixture::close);
            assertTrue(fixture.exists(StorageResource.USER), "unresolved attachment blocks identity deletion");
        } finally { finishSimulation(token, checkpoint[0], () -> {
            if (!checkpoint[0] || !fixture.settledRejections.contains(StorageResource.ATTACHMENT))
                throw new IllegalStateException("settled attachment rejection witness missing");
            assertFalse(fixture.exists(StorageResource.ATTACHMENT));
            fixture.states.put(StorageResource.ATTACHMENT, ResourceState.REMOVED);
            fixture.states.put(StorageResource.POLICY, ResourceState.REMOVED); fixture.close();
        }); }
    }

    @ParameterizedTest @ValueSource(strings = {"BUCKET", "USER", "POLICY", "ATTACHMENT"})
    void storageUnknownDeletionRetriesWithoutReplayingCompletedStages(String name) throws Exception {
        StorageFixture fixture = new StorageFixture(); fixture.provision(); StorageResource resource = StorageResource.valueOf(name);
        boolean[] checkpoint = {false};
        IllegalStateException token = expectFailure(() -> fixture.close(() -> { }, (stage, point) -> {
            if (stage == resource && point.equals("operation")) { checkpoint[0] = true; throw new SQLException("injected deletion acknowledgement loss"); }
        }));
        try {
            assertTrue(checkpoint[0]); assertEquals(ResourceState.DELETE_UNKNOWN, fixture.states.get(resource));
            assertFalse(fixture.exists(resource));
            fixture.close(() -> { }, (stage, point) -> {
                assertNotEquals(resource, stage, "completed deletion must be reconciled without replay");
            });
            assertTrue(fixture.closed); fixture.close();
        } finally { finishSimulation(token, checkpoint[0], fixture::close); }
    }

    @Test void outerTeardownPreservesFailedContextAndWorkerButCleansHealthyFixtures() throws Exception {
        ConsumerFixture blocked = ConsumerFixture.open(), healthy = ConsumerFixture.open();
        var real = blocked.application; String db = blocked.database, healthyDb = healthy.database;
        String independent = freshDatabase(), role = unprivilegedRole(); long originalOid = CREATED.get(db);
        var started = new java.util.concurrent.CountDownLatch(1); var release = new java.util.concurrent.CountDownLatch(1);
        var pool = workers(1, Set.of(db));
        var worker = pool.submit(() -> {
            try (Connection connection = connect(db)) { connection.createStatement().execute("SELECT 1"); started.countDown(); release.await(); return connection.createStatement().execute("SELECT 1"); }
        });
        boolean[] checkpoint = {false};
        blocked.application = (org.springframework.context.ConfigurableApplicationContext) java.lang.reflect.Proxy.newProxyInstance(real.getClass().getClassLoader(),
                new Class<?>[]{org.springframework.context.ConfigurableApplicationContext.class}, (proxy, method, args) -> {
                    if (method.getName().equals("close")) { checkpoint[0] = true; throw new IllegalStateException("injected context shutdown failure"); }
                    try { return method.invoke(real, args); } catch (java.lang.reflect.InvocationTargetException failure) { throw failure.getCause(); }
                });
        assertTrue(started.await(15, TimeUnit.SECONDS));
        IllegalStateException token = expectFailure(blocked::close);
        try {
            expectRelatedFailure(token, SampleDataSeedIntegrationTest::dropDisposableDatabases);
            assertTrue(real.isActive()); assertFalse(worker.isDone()); assertSame(token, isolationLoss());
            try (Connection admin = connect(POSTGRES.getDatabaseName())) {
                assertEquals(originalOid, databaseOid(admin, db));
                assertEquals(-1, databaseOid(admin, healthyDb)); assertEquals(-1, databaseOid(admin, independent));
            }
            assertTrue(CREATED_ROLES.containsKey(role)); assertTrue(blocked.storage.exists(StorageResource.BUCKET));
            assertFalse(healthy.storage.exists(StorageResource.BUCKET)); assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
            release.countDown(); assertTrue(worker.get(15, TimeUnit.SECONDS));
        } finally { finishSimulation(token, checkpoint[0], () -> {
            release.countDown(); shutdownPool(pool); blocked.application = real; blocked.close(); healthy.close(); dropDisposableDatabases();
        }); }
    }

    @ParameterizedTest @ValueSource(strings = {"scoped", "unknown", "unregistered"})
    void outerTeardownWithholdsResourcesUntilTimedOutWorkersTerminate(String attribution) throws Exception {
        boolean attributed = attribution.equals("scoped");
        String db = freshDatabase(), other = freshDatabase(), role = unprivilegedRole(); long originalOid = CREATED.get(db), otherOid = CREATED.get(other);
        var started = new java.util.concurrent.CountDownLatch(1); var release = new java.util.concurrent.CountDownLatch(1);
        var pool = attribution.equals("unregistered") ? Executors.newSingleThreadExecutor() : workers(1, attributed ? Set.of(db) : null);
        var worker = pool.submit(() -> {
            try (Connection connection = connect(db)) {
                connection.createStatement().execute("SELECT 1"); started.countDown();
                while (release.getCount() > 0) { try { release.await(); } catch (InterruptedException held) { /* bounded probe controls release */ } }
                return connection.createStatement().execute("SELECT 1");
            }
        });
        assertTrue(started.await(15, TimeUnit.SECONDS));
        IllegalStateException token = expectFailure(() -> shutdownPool(pool, 100));
        try {
            assertFalse(worker.isDone()); expectRelatedFailure(token, SampleDataSeedIntegrationTest::dropDisposableDatabases);
            try (Connection admin = connect(POSTGRES.getDatabaseName())) {
                assertEquals(originalOid, databaseOid(admin, db));
                assertEquals(attributed ? -1 : otherOid, databaseOid(admin, other));
            }
            assertTrue(CREATED_ROLES.containsKey(role)); assertSame(token, isolationLoss());
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
            release.countDown(); assertTrue(worker.get(15, TimeUnit.SECONDS));
        } finally { finishSimulation(token, true, () -> { release.countDown(); shutdownPool(pool); dropDisposableDatabases(); }); }
        assertDoesNotThrow(this::requireSharedPostgresqlIsolation);
    }

    @ParameterizedTest @ValueSource(strings = {"before", "during"})
    void qualificationCannotClearAnUnrelatedFirstFailure(String timing) throws Exception {
        IllegalStateException unrelated = new IsolationFailure("qualification-owned unrelated sentinel");
        if (timing.equals("before")) recordIsolationLoss(unrelated);
        boolean[] checkpoint = {false};
        IllegalStateException expected = expectFailure(() -> guarded("intended simulation", () -> {
            checkpoint[0] = true; if (timing.equals("during")) recordIsolationLoss(unrelated);
            throw new SQLException("intended injected failure");
        }));
        try {
            assertTrue(checkpoint[0]); assertNotSame(unrelated, expected); assertSame(unrelated, isolationLoss());
            assertThrows(AssertionFailedError.class, () -> finishSimulation(expected, checkpoint[0], () -> { }));
            assertSame(unrelated, isolationLoss()); assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
        } finally {
            assertTrue(clearSimulatedIsolationLosses(unrelated, Set.of(unrelated, expected)));
            QUALIFIED_FAILURES.remove(expected);
        }
        assertDoesNotThrow(this::requireSharedPostgresqlIsolation);
    }


    @Test void storageAbsenceCannotProveAnUnknownDeletionExecutionHasSettled() throws Exception {
        StorageFixture fixture = new StorageFixture(); fixture.provision(); boolean[] witness = {false};
        IllegalStateException token = expectFailure(() -> fixture.close(() -> { }, (resource, point) -> {
            if (resource == StorageResource.BUCKET && point.equals("dispatch")) {
                try (S3Client admin = storageAdministrator()) { admin.deleteBucket(r -> r.bucket(fixture.bucket)); }
                witness[0] = true;
                throw new java.io.IOException("injected unknown delete execution");
            }
        }));
        try {
            assertTrue(witness[0]); assertFalse(fixture.exists(StorageResource.BUCKET));
            assertFalse(fixture.settledDeletions.contains(StorageResource.BUCKET));
            expectRelatedFailure(token, fixture::close);
            assertFalse(fixture.closed); assertTrue(ACTIVE_STORAGE.contains(fixture));
            assertEquals(ResourceState.DELETE_UNKNOWN, fixture.states.get(StorageResource.BUCKET));
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
        } finally { finishSimulation(token, witness[0], () -> {
            if (!witness[0]) throw new IllegalStateException("settled external delete witness missing");
            // The probe witnessed its own successful provider call; ordinary cleanup cannot infer this from absence.
            fixture.settledDeletions.add(StorageResource.BUCKET); fixture.close();
        }); }
    }

    @Test void qualificationProviderCloseFailureRetainsOnlySafeExactTokens() throws Exception {
        String db = freshDatabase(), sensitive = secret("provider-close-" + password());
        var pool = workers(1, Set.of(db)); boolean[] checkpoint = {false};
        IllegalStateException returned = expectFailure(() -> dropOwnedDatabases(() -> {
            Connection real = connect(POSTGRES.getDatabaseName());
            return (Connection) java.lang.reflect.Proxy.newProxyInstance(Connection.class.getClassLoader(), new Class<?>[]{Connection.class}, (proxy, method, args) -> {
                if (method.getName().equals("close")) { real.close(); checkpoint[0] = true; throw new SQLException(sensitive); }
                try { return method.invoke(real, args); } catch (java.lang.reflect.InvocationTargetException failure) { throw failure.getCause(); }
            });
        }));
        Set<Throwable> known = QUALIFIED_FAILURES.get(returned);
        Throwable first = known.stream().filter(loss -> loss instanceof IsolationFailure safe && safe.refusal).findFirst().orElseThrow();
        try {
            assertTrue(checkpoint[0]); assertEquals(2, known.size()); assertSame(first, isolationLoss());
            for (Throwable token : known) { assertNoDisclosure(token, List.of(sensitive)); assertNull(token.getCause()); assertEquals(0, token.getSuppressed().length); }
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
        } finally {
            shutdownPool(pool); dropDisposableDatabases();
            assertTrue(checkpoint[0]); assertTrue(clearSimulatedIsolationLosses(first, known)); QUALIFIED_FAILURES.remove(returned);
        }
    }

    @Test void qualificationCannotAdoptAProviderFailureInsideAnExpectedTeardownAction() {
        boolean[] checkpoint = {false};
        IllegalStateException intended = expectFailure(() -> guarded("intended simulation", () -> {
            checkpoint[0] = true; throw new SQLException("planned failure");
        }));
        IllegalStateException genuine = expectRelatedFailure(intended, () -> guarded("unexpected provider operation", () -> {
            throw new java.io.IOException("unrelated provider failure");
        }));
        try {
            assertFalse(QUALIFIED_FAILURES.get(intended).contains(genuine));
            assertThrows(AssertionFailedError.class, () -> finishSimulation(intended, checkpoint[0], () -> { }));
            assertSame(intended, isolationLoss()); assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
        } finally {
            assertTrue(clearSimulatedIsolationLosses(intended, Set.of(intended, genuine)));
            QUALIFIED_FAILURES.remove(intended);
        }
    }

    @Test void qualificationCannotClearAGenuineLaterFailureBehindItsOwnFirstToken() {
        boolean[] checkpoint = {false};
        IllegalStateException expected = expectFailure(() -> guarded("intended first simulation", () -> {
            checkpoint[0] = true; throw new SQLException("injected first failure");
        }));
        Throwable unrelated = new IsolationFailure("qualification-owned later unrelated failure");
        recordIsolationLoss(unrelated);
        try {
            assertSame(expected, isolationLoss(), "first-failure admission remains unchanged");
            assertThrows(AssertionFailedError.class, () -> finishSimulation(expected, checkpoint[0], () -> { }));
            assertSame(expected, isolationLoss());
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
        } finally {
            assertTrue(clearSimulatedIsolationLosses(expected, Set.of(expected, unrelated)));
            QUALIFIED_FAILURES.remove(expected);
        }
    }

    @Test void unknownRemotePsqlCompletionOutlivesItsJavaExecutorAndBlocksCleanup() throws Exception {
        String db = freshDatabase(); long oid = CREATED.get(db); boolean[] checkpoint = {false};
        IllegalStateException token = expectFailure(() -> databaseProcess(db, () -> {
            ExecResult settled = POSTGRES.execInContainer("psql", "-X", "-At", "-U", POSTGRES.getUsername(), "-d", db, "-c", "SELECT 1");
            assertEquals(0, settled.getExitCode()); checkpoint[0] = true;
            throw new java.io.IOException("injected remote completion acknowledgement loss");
        }));
        try {
            assertTrue(checkpoint[0]); assertTrue(UNKNOWN_DATABASE_PROCESSES.contains(db));
            expectRelatedFailure(token, SampleDataSeedIntegrationTest::dropDisposableDatabases);
            try (Connection admin = connect(POSTGRES.getDatabaseName())) { assertEquals(oid, databaseOid(admin, db)); }
            assertThrows(IllegalStateException.class, this::requireSharedPostgresqlIsolation);
        } finally { finishSimulation(token, checkpoint[0], () -> {
            // This probe saw the actual exec exit result before hiding it from the harness.
            // Ordinary teardown cannot infer that settlement from Java executor termination.
            if (!checkpoint[0]) throw new IllegalStateException("settled psql witness missing");
            UNKNOWN_DATABASE_PROCESSES.remove(db); dropDisposableDatabases();
        }); }
    }

}
