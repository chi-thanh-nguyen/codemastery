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
 * ADR011 §§7 and 9. Reads for the current recommendation and the Instructor log belong to AD16.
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

    /**
     * Reads the Enrollment's latest {@code continue} or {@code remedial} row (ADR011 §§7, 14, 15)
     * in the caller's transaction and snapshot; empty when none exists.
     */
    Optional<PathRecommendation> findLatestGuidance(UUID enrollmentId);

    /**
     * Bulk-reads the latest {@code continue} or {@code remedial} row per Enrollment in one query
     * (ADR011 §§14, 15). Enrollments without a guidance row are omitted. Empty input returns an
     * empty map without SQL.
     */
    Map<UUID, PathRecommendation> findLatestGuidanceForEnrollments(Collection<UUID> enrollmentIds);

    /** Total stored recommendation history rows (all types) for one Enrollment. */
    long countHistory(UUID enrollmentId);

    /**
     * One page of full recommendation history (continue, skip, remedial) for one Enrollment,
     * ordered by {@code recommended_at DESC}, {@code continue}/{@code remedial} before {@code skip},
     * then target Lesson lowercase UUID ascending (ADR011 §9).
     */
    List<PathRecommendation> findHistoryPage(UUID enrollmentId, int page, int size);
}
