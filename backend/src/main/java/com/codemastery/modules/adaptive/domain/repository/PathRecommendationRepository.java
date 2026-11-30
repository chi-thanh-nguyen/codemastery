package com.codemastery.modules.adaptive.domain.repository;

import com.codemastery.modules.adaptive.domain.model.PathRecommendation;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Adaptive-owned append-only recommendation history (table {@code path_recommendations}, V005;
 * AD06.history-writes).
 *
 * <p>ADR011 §9 requires every row to keep the type, target Lesson, reason and instant supplied by
 * the caller, and history is never collapsed, rewritten or deleted. Whether a new row is needed
 * at all, the reason text and the strictly-later instant are the caller's obligations under
 * ADR011 §§7 and 9. The AD16 current-guidance, bulk-guidance and Instructor history reads are
 * declared below.
 *
 * <p>The caller owns the transaction (ADR011 §§4–5). The append requires an active transaction,
 * joins it, and never starts, commits or retries one; any failure propagates. This interface
 * declares no clock and no de-duplication policy.
 */
public interface PathRecommendationRepository {

    /**
     * Inserts {@code recommendation} as a new history row, field for field. A {@code recommendedAt}
     * finer than one microsecond is rejected before any SQL rather than rounded. Without an active
     * transaction, or when the identifier already exists, a referenced Enrollment or Lesson does
     * not exist or the reason is blank, the append fails and no row is changed.
     *
     * @throws NullPointerException if the recommendation or any of its fields is {@code null}
     */
    void append(PathRecommendation recommendation);

    /** ADR011 §§7,15: unique newest continue/remedial, never an older visible fallback. */
    Optional<PathRecommendation> findCurrentGuidance(UUID enrollmentId);

    /**
     * Bulk-reads the latest {@code continue} or {@code remedial} row per Enrollment in one query
     * (ADR011 §§14, 15). Enrollments without a guidance row are omitted. Empty input returns an
     * empty map without SQL.
     */
    default Map<UUID, PathRecommendation> findLatestGuidanceForEnrollments(Collection<UUID> enrollmentIds) {
        throw new UnsupportedOperationException("Reporting read not supported by this repository stub");
    }

    /** Guarded execution-only READ COMMITTED counterpart; reporting preconditions stay unchanged. */
    default Optional<PathRecommendation> findExecutionCurrentGuidance(UUID enrollmentId) {
        throw new UnsupportedOperationException("Execution read not supported by this repository stub");
    }

    /** Latest instant across all history types, including skip-only runs; execution-only. */
    default Optional<java.time.Instant> findLatestHistoryInstant(UUID enrollmentId) {
        throw new UnsupportedOperationException("Execution read not supported by this repository stub");
    }

    /** Total stored recommendation history rows (all types) for one Enrollment. */
    default long countHistory(UUID enrollmentId) {
        throw new UnsupportedOperationException("Reporting read not supported by this repository stub");
    }

    /**
     * One page of full recommendation history (continue, skip, remedial) for one Enrollment,
     * ordered by {@code recommended_at DESC}, {@code continue}/{@code remedial} before {@code skip},
     * then target Lesson lowercase UUID ascending (ADR011 §9).
     */
    default List<PathRecommendation> findHistoryPage(UUID enrollmentId, int page, int size) {
        throw new UnsupportedOperationException("Reporting read not supported by this repository stub");
    }
}
