package com.codemastery.modules.adaptive.infrastructure.persistence.repository;

import com.codemastery.modules.adaptive.domain.model.PathRecommendation;
import com.codemastery.modules.adaptive.domain.model.RecommendationType;
import com.codemastery.modules.adaptive.domain.repository.PathRecommendationRepository;
import com.codemastery.modules.adaptive.infrastructure.persistence.entity.PathRecommendationEntity;
import com.codemastery.modules.adaptive.infrastructure.persistence.mapper.RecommendationMapper;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Adapter for {@link PathRecommendationRepository} (AD06.history-writes;
 * {@code AD06-PERSISTENCE-2026-11-23-r1}; AD16 guidance and history reads).
 *
 * <p><b>Approved write predicate.</b> ADR011 §9 (CT07.reasons): each persisted row keeps the
 * type, target Lesson, reason and recommendation instant supplied by the caller, and history is
 * append-only: no row is rewritten, collapsed or deleted. Whether a row is needed at all is the
 * caller's decision under ADR011 §7 (CT07.routing); this adapter compares nothing and
 * de-duplicates nothing.
 *
 * <p><b>Mechanism.</b> One plain {@code INSERT}, executed at the call. A reused identifier fails
 * with the V005 primary-key violation and never changes the stored row. Every field is required
 * (V005 {@code NOT NULL}); the reason text, the type code and the foreign keys stay enforced by
 * V005. The instant must already be at most microsecond-precise (ADR011 §9 truncates it in the
 * caller), because PostgreSQL would otherwise round it; the adapter rejects rather than alters it
 * and samples no clock.
 *
 * <p><b>Consumed execution contract.</b> ADR011 §§4–5 (CT08.execution, CT08.failure): the append
 * joins the caller's transaction ({@link Propagation#MANDATORY} refuses to run without one and
 * never starts, suspends or commits one), runs last in the approved lock order, retries nothing
 * and propagates every failure so the whole unit rolls back. The strictly-later instant rule of
 * ADR011 §9 is checked by the caller.
 */
@Repository
public class PathRecommendationRepositoryImpl implements PathRecommendationRepository {

    private final PathRecommendationJpaRepository recommendations;
    private final RecommendationMapper mapper;

    public PathRecommendationRepositoryImpl(PathRecommendationJpaRepository recommendations, RecommendationMapper mapper) {
        this.recommendations = Objects.requireNonNull(recommendations);
        this.mapper = Objects.requireNonNull(mapper);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Optional<PathRecommendation> findCurrentGuidance(UUID enrollmentId) {
        Objects.requireNonNull(enrollmentId, "enrollmentId");
        if (!TransactionSynchronizationManager.isActualTransactionActive()
                || !TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                || !Objects.equals(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel(),
                        Isolation.REPEATABLE_READ.value())) {
            throw new IllegalStateException("Guidance reads require a read-only REPEATABLE READ transaction");
        }
        return currentGuidance(enrollmentId);
    }

    private Optional<PathRecommendation> currentGuidance(UUID enrollmentId) {
        var rows = recommendations.findLatestGuidance(enrollmentId);
        if (rows.size() > 1 && rows.get(0).getRecommendedAt().equals(rows.get(1).getRecommendedAt())) {
            throw new IllegalStateException("Current recommendation is not unique");
        }
        return rows.isEmpty() ? Optional.empty() : Optional.of(mapper.toDomain(rows.getFirst()));
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<PathRecommendation> findExecutionCurrentGuidance(UUID enrollmentId) {
        Objects.requireNonNull(enrollmentId, "enrollmentId");
        requireExecutionTransaction();
        return currentGuidance(enrollmentId);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<Instant> findLatestHistoryInstant(UUID enrollmentId) {
        Objects.requireNonNull(enrollmentId, "enrollmentId");
        requireExecutionTransaction();
        Object value = recommendations.findLatestHistoryInstant(enrollmentId);
        return value == null ? Optional.empty() : Optional.of(toInstant(value));
    }

    private static void requireExecutionTransaction() {
        if (!TransactionSynchronizationManager.isActualTransactionActive()
                || TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                || !Objects.equals(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel(),
                        Isolation.READ_COMMITTED.value())) {
            throw new IllegalStateException("Execution history requires a read-write READ COMMITTED transaction");
        }
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void append(PathRecommendation recommendation) {
        Objects.requireNonNull(recommendation, "recommendation");
        Objects.requireNonNull(recommendation.id(), "recommendation id");
        Objects.requireNonNull(recommendation.enrollmentId(), "recommendation enrollmentId");
        Objects.requireNonNull(recommendation.lessonId(), "recommendation lessonId");
        Objects.requireNonNull(recommendation.recommendationType(), "recommendation type");
        Objects.requireNonNull(recommendation.reason(), "recommendation reason");
        Objects.requireNonNull(recommendation.recommendedAt(), "recommendedAt");
        if (recommendation.recommendedAt().getNano() % 1_000 != 0) {
            throw new IllegalArgumentException("recommendedAt must be at most microsecond-precise");
        }

        PathRecommendationEntity row = mapper.toEntity(recommendation);
        if (recommendations.insert(row.getId(), row.getEnrollmentId(), row.getLessonId(),
                row.getRecommendationType(), row.getReason(), row.getRecommendedAt()) != 1) {
            throw new IllegalStateException("Recommendation append did not insert exactly one row");
        }
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Map<UUID, PathRecommendation> findLatestGuidanceForEnrollments(Collection<UUID> enrollmentIds) {
        Objects.requireNonNull(enrollmentIds, "enrollmentIds");
        if (enrollmentIds.stream().anyMatch(Objects::isNull)) {
            throw new IllegalArgumentException("enrollmentIds must not contain null");
        }
        Set<UUID> requested = Set.copyOf(enrollmentIds);
        if (requested.isEmpty()) {
            return Map.of();
        }

        Map<UUID, PathRecommendation> result = new HashMap<>();
        for (Object[] raw : recommendations.findLatestGuidanceForEnrollments(requested)) {
            PathRecommendation row = toDomain(raw, null);
            if (!requested.contains(row.enrollmentId())) {
                throw new IllegalStateException("Stored recommendation row outside requested Enrollments");
            }
            requireGuidanceType(row);
            if (result.putIfAbsent(row.enrollmentId(), row) != null) {
                throw new IllegalStateException("Latest guidance query repeated an Enrollment");
            }
        }
        return Map.copyOf(result);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public long countHistory(UUID enrollmentId) {
        Objects.requireNonNull(enrollmentId, "enrollmentId");
        long total = recommendations.countHistory(enrollmentId);
        if (total < 0) {
            throw new IllegalStateException("Recommendation history count cannot be negative");
        }
        return total;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public List<PathRecommendation> findHistoryPage(UUID enrollmentId, int page, int size) {
        Objects.requireNonNull(enrollmentId, "enrollmentId");
        if (page < 0 || size < 1 || size > 100) {
            throw new IllegalArgumentException("Invalid page request");
        }
        long offset = (long) page * size;
        List<Object[]> rows = recommendations.findHistoryPage(enrollmentId, size, offset);
        List<PathRecommendation> result = new ArrayList<>(rows.size());
        for (Object[] raw : rows) {
            result.add(toDomain(raw, enrollmentId));
        }
        return List.copyOf(result);
    }

    private PathRecommendation toDomain(Object[] row, UUID expectedEnrollmentId) {
        if (row == null || row.length != 6
                || !(row[0] instanceof UUID id)
                || !(row[1] instanceof UUID enrollmentId)
                || !(row[2] instanceof UUID lessonId)
                || !(row[3] instanceof String typeCode)
                || !(row[4] instanceof String reason)
                || reason.isBlank()) {
            throw new IllegalStateException("Stored recommendation row violates V005");
        }
        if (expectedEnrollmentId != null && !expectedEnrollmentId.equals(enrollmentId)) {
            throw new IllegalStateException("Stored recommendation row belongs to another Enrollment");
        }
        RecommendationType type;
        try {
            type = mapper.toType(typeCode);
        } catch (IllegalArgumentException invalid) {
            throw new IllegalStateException("Stored recommendation row violates V005", invalid);
        }
        Instant recommendedAt = toInstant(row[5]);
        return new PathRecommendation(id, enrollmentId, lessonId, type, reason, recommendedAt);
    }

    private static void requireGuidanceType(PathRecommendation row) {
        if (row.recommendationType() != RecommendationType.CONTINUE
                && row.recommendationType() != RecommendationType.REMEDIAL) {
            throw new IllegalStateException("Guidance query returned a non-guidance recommendation");
        }
    }

    private static Instant toInstant(Object value) {
        if (value instanceof Instant instant) {
            return instant;
        }
        if (value instanceof OffsetDateTime offsetDateTime) {
            return offsetDateTime.toInstant();
        }
        if (value instanceof Timestamp timestamp) {
            return timestamp.toInstant();
        }
        throw new IllegalStateException("Stored recommendation row violates V005");
    }
}
