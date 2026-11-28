package com.codemastery.modules.adaptive.infrastructure.persistence.repository;

import com.codemastery.modules.adaptive.infrastructure.persistence.entity.PathRecommendationEntity;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Spring Data access to {@code path_recommendations} for the AD06 append-only write path
 * ({@code AD06-PERSISTENCE-2026-11-23-r1}) and the AD16 current-guidance and history reads.
 *
 * <p>ADR011 §9 makes history append-only, so only a plain {@code INSERT} is declared: no
 * {@code save} (whose merge path would overwrite a row with the same identifier), no update and
 * no delete.
 */
public interface PathRecommendationJpaRepository extends Repository<PathRecommendationEntity, UUID> {

    // Two rows suffice to detect an invalid tie at the greatest guidance instant. Skip rows
    // never determine the current continue/remedial; no random-UUID tie breaker is permitted.
    @Query(value = "SELECT * FROM public.path_recommendations WHERE enrollment_id = :enrollmentId "
            + "AND recommendation_type IN ('continue','remedial') ORDER BY recommended_at DESC LIMIT 2",
            nativeQuery = true)
    List<PathRecommendationEntity> findLatestGuidance(@Param("enrollmentId") UUID enrollmentId);

    /**
     * Inserts one history row. An identifier that already exists fails with the V005
     * {@code pk_path_recommendations} unique violation (SQLSTATE 23505); the stored row is never
     * changed. Under CT17-P6 r8 it needs only {@code INSERT}. Pending persistence-context changes
     * are flushed first, so the statement runs in the caller's order.
     *
     * @return the number of inserted rows, always 1 when the statement succeeds
     */
    @Modifying(flushAutomatically = true)
    @Query(value = "INSERT INTO public.path_recommendations "
            + "(id, enrollment_id, lesson_id, recommendation_type, reason, recommended_at) "
            + "VALUES (:id, :enrollmentId, :lessonId, :recommendationType, :reason, :recommendedAt)",
            nativeQuery = true)
    int insert(
            @Param("id") UUID id,
            @Param("enrollmentId") UUID enrollmentId,
            @Param("lessonId") UUID lessonId,
            @Param("recommendationType") String recommendationType,
            @Param("reason") String reason,
            @Param("recommendedAt") Instant recommendedAt);

    @Query(value = "SELECT id, enrollment_id, lesson_id, recommendation_type, reason, recommended_at "
            + "FROM (SELECT p.*, dense_rank() OVER (PARTITION BY enrollment_id ORDER BY recommended_at DESC) AS rank "
            + "FROM public.path_recommendations p WHERE enrollment_id IN (:enrollmentIds) "
            + "AND recommendation_type IN ('continue', 'remedial')) newest WHERE rank = 1",
            nativeQuery = true)
    List<Object[]> findLatestGuidanceForEnrollments(@Param("enrollmentIds") Collection<UUID> enrollmentIds);

    @Query(value = "SELECT max(recommended_at) FROM public.path_recommendations WHERE enrollment_id = :enrollmentId",
            nativeQuery = true)
    Object findLatestHistoryInstant(@Param("enrollmentId") UUID enrollmentId);

    @Query(value = "SELECT count(*) FROM public.path_recommendations WHERE enrollment_id = :enrollmentId",
            nativeQuery = true)
    long countHistory(@Param("enrollmentId") UUID enrollmentId);

    @Query(value = "SELECT id, enrollment_id, lesson_id, recommendation_type, reason, recommended_at "
            + "FROM public.path_recommendations "
            + "WHERE enrollment_id = :enrollmentId "
            + "ORDER BY recommended_at DESC, "
            + "CASE WHEN recommendation_type = 'skip' THEN 1 ELSE 0 END ASC, "
            + "lesson_id::text ASC, id::text ASC "
            + "LIMIT :limit OFFSET :offset",
            nativeQuery = true)
    List<Object[]> findHistoryPage(
            @Param("enrollmentId") UUID enrollmentId,
            @Param("limit") int limit,
            @Param("offset") long offset);
}
