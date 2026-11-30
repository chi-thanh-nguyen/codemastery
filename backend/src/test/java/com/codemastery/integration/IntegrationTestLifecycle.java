package com.codemastery.integration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.junit.jupiter.api.extension.InvocationInterceptor;
import org.junit.jupiter.api.extension.ReflectiveInvocationContext;

import java.lang.reflect.Method;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.AbstractExecutorService;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Database-independent worker ownership and fail-closed shared-fixture coordination. */
@ExtendWith(IntegrationTestLifecycle.SharedCleanup.class)
public abstract class IntegrationTestLifecycle {
    /**
     * Lifecycle release must still run after isolation loss. Mutation owners check the fence only
     * after releasing resources; failures remain visible and invalidate subsequent tests.
     */
    public static final class SharedCleanup implements InvocationInterceptor {
        @Override
        public void interceptAfterEachMethod(Invocation<Void> invocation,
                ReflectiveInvocationContext<Method> method, ExtensionContext context) throws Throwable {
            try {
                invocation.proceed();
            } catch (Throwable failure) {
                if (!(failure instanceof IsolationUnavailable)) recordIsolationLoss(failure);
                throw failure;
            }
        }
    }

    /** Reports the existing fence without pretending that its report is a new independent loss. */
    private static final class IsolationUnavailable extends IllegalStateException {
        IsolationUnavailable(String message, Throwable loss) { super(message, loss); }
    }

    /** Preserve explicit concurrency, but never let ExecutorService.close() wait without a bound. */
    protected static ExecutorService boundedWorkers(ExecutorService delegate) {
        return boundedWorkers(delegate, Duration.ofSeconds(20));
    }

    protected static ExecutorService boundedWorkers(ExecutorService delegate, Duration budget) {
        return new AbstractExecutorService() {
            @Override public void shutdown() { delegate.shutdown(); }
            @Override public List<Runnable> shutdownNow() { return delegate.shutdownNow(); }
            @Override public boolean isShutdown() { return delegate.isShutdown(); }
            @Override public boolean isTerminated() { return delegate.isTerminated(); }
            @Override public boolean awaitTermination(long timeout, TimeUnit unit) throws InterruptedException {
                return delegate.awaitTermination(timeout, unit);
            }
            @Override public void execute(Runnable task) { delegate.execute(task); }
            @Override public void close() { shutdownWorkers(delegate, budget); }
        };
    }

    protected static void shutdownWorkers(ExecutorService pool) {
        shutdownWorkers(pool, Duration.ofSeconds(20));
    }

    /** Cancellation is a request; only termination proves that fixture cleanup can start. */
    protected static void shutdownWorkers(ExecutorService pool, Duration budget) {
        boolean interrupted = Thread.interrupted();
        try {
            pool.shutdownNow();
            long deadline = System.nanoTime() + budget.toNanos();
            while (!pool.isTerminated()) {
                long remaining = deadline - System.nanoTime();
                if (remaining <= 0) throw new IllegalStateException("PostgreSQL workers did not stop; cleanup is unsafe");
                try { pool.awaitTermination(remaining, TimeUnit.NANOSECONDS); }
                catch (InterruptedException signal) { interrupted = true; }
            }
        } catch (RuntimeException | Error failure) {
            recordIsolationLoss(failure);
            throw failure;
        } finally {
            if (interrupted) Thread.currentThread().interrupt();
        }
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

    private static IsolationUnavailable isolationUnavailable(String message, Throwable first) {
        var refusal = new IsolationUnavailable(message, first);
        ISOLATION_LOSSES.get().stream().filter(loss -> loss != first).forEach(refusal::addSuppressed);
        return refusal;
    }

    /** Attempt every teardown step, but never let an unproved cleanup validate later suites. */
    protected static void cleanupSharedPostgresql(Runnable... steps) {
        Throwable loss = isolationLoss();
        if (loss != null) throw isolationUnavailable("Unsafe shared PostgreSQL cleanup", loss);
        releaseResources(steps);
    }

    /** Release every owned resource even after isolation loss, preserving the first and secondary failures. */
    protected static void releaseResources(Runnable... steps) {
        Throwable failure = null;
        for (Runnable step : steps) {
            try {
                step.run();
            } catch (RuntimeException | Error thrown) {
                if (failure == null) failure = thrown;
                else if (failure != thrown) failure.addSuppressed(thrown);
            }
        }
        if (failure != null) {
            recordIsolationLoss(failure);
            if (failure instanceof Error error) throw error;
            throw (RuntimeException) failure;
        }
    }

    @BeforeEach
    protected void requireSharedPostgresqlIsolation() {
        Throwable loss = isolationLoss();
        if (loss != null) {
            throw isolationUnavailable("Shared PostgreSQL isolation was lost earlier in this JVM; "
                    + "this integration result is invalid", loss);
        }
    }
}
