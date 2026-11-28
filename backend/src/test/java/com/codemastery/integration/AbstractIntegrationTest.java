package com.codemastery.integration;

import com.codemastery.CodeMasteryApplication;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.images.builder.ImageFromDockerfile;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.nio.file.Path;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Shared Spring Boot and PostgreSQL foundation for concrete integration tests.
 *
 * <p>The container lives for the test JVM so cached Spring contexts retain a working datasource.
 * Testcontainers cleans it up when the JVM exits; it is not reused across Maven executions.
 * This abstract class contains no executable tests.
 */
@SpringBootTest(
        classes = CodeMasteryApplication.class,
        webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ActiveProfiles("test")
public abstract class AbstractIntegrationTest {

    /**
     * Built from infrastructure/postgres/Dockerfile (DP01 hardened PostgreSQL) rather than a plain
     * image reference, so Testcontainers always exercises the same su-exec-patched image used by
     * local Compose and the VM release, not an unpatched upstream tag. Built once per JVM under a
     * tag unique to that JVM, so parallel checkouts or JVMs never start each other's build, and
     * removed by Testcontainers when the session ends.
     */
    protected static final PostgreSQLContainer POSTGRES =
            new PostgreSQLContainer(DockerImageName
                    .parse(new ImageFromDockerfile("localhost/codemastery/postgres-it:" + UUID.randomUUID(), true)
                            .withFileFromPath(".", Path.of("..", "infrastructure", "postgres"))
                            .get())
                    .asCompatibleSubstituteFor("postgres"))
                    .withReuse(false);

    static {
        // Start once before Spring initializes the datasource; do not stop after each test class.
        POSTGRES.start();
    }

    @DynamicPropertySource
    static void configureDatasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    /** Immutable identity ledger: admission always reports the first failure; later losses remain retained. */
    private static final AtomicReference<java.util.List<Throwable>> ISOLATION_LOSSES = new AtomicReference<>(java.util.List.of());

    /** Fail closed across classes; no database reset occurs and the original first cause remains authoritative. */
    protected static void recordIsolationLoss(Throwable cause) {
        java.util.Objects.requireNonNull(cause);
        ISOLATION_LOSSES.updateAndGet(previous -> {
            if (previous.stream().anyMatch(existing -> existing == cause)) return previous;
            var next = new java.util.ArrayList<>(previous); next.add(cause); return java.util.List.copyOf(next);
        });
    }

    /** A qualification may clear exactly its known simulations, never an unobserved concurrent loss. */
    protected static boolean clearSimulatedIsolationLoss(Throwable simulated) {
        return simulated != null && clearSimulatedIsolationLosses(simulated, java.util.Set.of(simulated));
    }

    protected static boolean clearSimulatedIsolationLosses(Throwable first, java.util.Set<? extends Throwable> simulated) {
        var current = ISOLATION_LOSSES.get();
        if (current.isEmpty() || current.getFirst() != first || current.stream()
                .anyMatch(loss -> simulated.stream().noneMatch(known -> known == loss))) return false;
        return ISOLATION_LOSSES.compareAndSet(current, java.util.List.of());
    }

    protected static Throwable isolationLoss() {
        var current = ISOLATION_LOSSES.get();
        return current.isEmpty() ? null : current.getFirst();
    }

    @BeforeEach
    protected void requireSharedPostgresqlIsolation() {
        Throwable loss = isolationLoss();
        if (loss != null) {
            throw new IllegalStateException("Shared PostgreSQL isolation was lost earlier in this JVM; "
                    + "this integration result is invalid", loss);
        }
    }
}
