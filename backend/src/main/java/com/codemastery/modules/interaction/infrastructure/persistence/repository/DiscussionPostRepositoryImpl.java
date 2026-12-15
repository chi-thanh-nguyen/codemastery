package com.codemastery.modules.interaction.infrastructure.persistence.repository;

import com.codemastery.modules.interaction.domain.model.DiscussionPost;
import com.codemastery.modules.interaction.domain.repository.DiscussionPostRepository;
import com.codemastery.modules.interaction.infrastructure.persistence.entity.DiscussionPostEntity;
import com.codemastery.modules.interaction.infrastructure.persistence.mapper.InteractionMapper;
import jakarta.persistence.EntityManager;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

@Repository
public class DiscussionPostRepositoryImpl implements DiscussionPostRepository {
    private static final String LEARNER_REPLIES = """
            SELECT r.id, c.id AS course_id, c.title AS course_title, l.id AS resource_id, l.title, r.created_at, r.content
            FROM public.discussion_posts r
            JOIN public.discussion_posts p ON p.id = r.parent_post_id AND p.lesson_id = r.lesson_id
            JOIN public.lessons l ON l.id = r.lesson_id
            JOIN public.chapters ch ON ch.id = l.chapter_id
            JOIN public.courses c ON c.id = ch.course_id
            JOIN public.enrollments e ON e.course_id = c.id AND e.user_id = :actor AND e.status IN ('active', 'completed')
            WHERE p.author_id = :actor AND p.parent_post_id IS NULL AND r.author_id <> :actor
              AND NOT p.is_hidden AND NOT r.is_hidden
              AND l.publication_status = 'published' AND c.publication_status = 'published'
              AND (CAST(:course AS uuid) IS NULL OR c.id = :course)
            """;

    private final DiscussionPostJpaRepository jpaRepository;
    private final InteractionMapper mapper;
    private final EntityManager entityManager;
    private final NamedParameterJdbcTemplate jdbc;

    public DiscussionPostRepositoryImpl(DiscussionPostJpaRepository jpaRepository, InteractionMapper mapper,
                                        EntityManager entityManager, NamedParameterJdbcTemplate jdbc) {
        this.jpaRepository = jpaRepository;
        this.mapper = mapper;
        this.entityManager = entityManager;
        this.jdbc = jdbc;
    }

    @Override
    public Page<AttentionCount> teachingAttention(UUID instructorId, Pageable page) {
        String grouped = """
                FROM public.discussion_posts p
                JOIN public.lessons l ON l.id = p.lesson_id
                JOIN public.chapters ch ON ch.id = l.chapter_id
                JOIN public.courses c ON c.id = ch.course_id
                WHERE c.instructor_id = :owner AND p.parent_post_id IS NULL AND NOT p.is_hidden AND p.author_id <> :owner
                  AND NOT EXISTS (SELECT 1 FROM public.discussion_posts reply
                                  WHERE reply.parent_post_id = p.id AND NOT reply.is_hidden AND reply.author_id = :owner)
                GROUP BY c.id, c.title
                """;
        long total = ((Number) entityManager.createNativeQuery("SELECT count(*) FROM (SELECT c.id " + grouped + ") counts")
                .setParameter("owner", instructorId).getSingleResult()).longValue();
        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery("SELECT c.id, c.title, count(*) " + grouped
                        + " ORDER BY c.title COLLATE \"C\", c.id LIMIT :limit OFFSET :offset")
                .setParameter("owner", instructorId).setParameter("limit", page.getPageSize())
                .setParameter("offset", page.getOffset()).getResultList();
        return new PageImpl<>(rows.stream().map(row -> new AttentionCount(
                (UUID) row[0], (String) row[1], ((Number) row[2]).longValue())).toList(), page, total);
    }

    @Override
    public Page<ReplyActivity> learnerReplies(UUID learnerId, UUID courseId, Pageable page) {
        var params = new MapSqlParameterSource()
                .addValue("actor", learnerId, Types.OTHER)
                .addValue("course", courseId, Types.OTHER)
                .addValue("size", page.getPageSize())
                .addValue("offset", page.getOffset());
        Long total = jdbc.queryForObject("SELECT count(*) FROM (" + LEARNER_REPLIES + ") replies", params, Long.class);
        List<ReplyActivity> rows = jdbc.query("SELECT * FROM (" + LEARNER_REPLIES + ") replies"
                + " ORDER BY created_at DESC, id DESC LIMIT :size OFFSET :offset", params, (rs, n) -> new ReplyActivity(
                rs.getObject("id", UUID.class), rs.getObject("course_id", UUID.class), rs.getString("course_title"),
                rs.getObject("resource_id", UUID.class), null, "REPLY", rs.getString("title"),
                rs.getObject("created_at", OffsetDateTime.class).toInstant(), null, rs.getString("content")));
        return new PageImpl<>(rows, page, total == null ? 0 : total);
    }

    @Override
    public java.util.List<DiscussionPost> findByIds(java.util.Set<UUID> ids) {
        return ids.isEmpty() ? java.util.List.of() : jpaRepository.findByIdIn(ids).stream().map(mapper::toDomain).toList();
    }

    @Override
    public Optional<DiscussionPost> findById(UUID id) {
        if (id == null) {
            return Optional.empty();
        }
        return jpaRepository.findById(id).map(mapper::toDomain);
    }

    @Override
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public Optional<DiscussionPost> lockById(UUID id, boolean exclusive) {
        var rows = entityManager.createNativeQuery("SELECT * FROM public.discussion_posts WHERE id=:id FOR "
                        + (exclusive ? "UPDATE" : "SHARE"), DiscussionPostEntity.class)
                .setParameter("id", id).getResultList();
        if (rows.isEmpty()) return Optional.empty();
        var row = (DiscussionPostEntity) rows.getFirst();
        entityManager.refresh(row); // A pre-lock identity-map entry must not hide committed moderation.
        return Optional.of(mapper.toDomain(row));
    }

    @Override
    public Page<DiscussionPost> findVisibleQuestions(UUID lessonId, Pageable pageable) {
        long total = jpaRepository.countVisibleQuestions(lessonId);
        java.util.List<DiscussionPost> rows = pageable.getOffset() >= total ? java.util.List.of()
                : jpaRepository.findVisibleQuestions(lessonId, pageable.getPageSize(), pageable.getOffset()).stream().map(mapper::toDomain).toList();
        return new org.springframework.data.domain.PageImpl<>(rows, pageable, total);
    }

    @Override
    public java.util.List<DiscussionPost> findVisibleReplies(java.util.Set<UUID> ids) {
        return ids.isEmpty() ? java.util.List.of() : jpaRepository.findVisibleReplies(ids).stream().map(mapper::toDomain).toList();
    }

    /**
     * Inserts a new post, or updates only {@code is_hidden} of an existing one. ADR012 §19.2
     * grants no UPDATE on any other column, so a full-row update is never issued and a change
     * of any other field of an existing post is rejected.
     */
    @Override
    @Transactional
    public DiscussionPost save(DiscussionPost post) {
        Objects.requireNonNull(post, "post");
        Objects.requireNonNull(post.getId(), "post id");
        Optional<DiscussionPostEntity> existing = jpaRepository.findById(post.getId());
        if (existing.isEmpty()) {
            return mapper.toDomain(jpaRepository.save(mapper.toEntity(post)));
        }
        DiscussionPostEntity current = existing.get();
        if (!Objects.equals(current.getLessonId(), post.getLessonId())
                || !Objects.equals(current.getAuthorId(), post.getAuthorId())
                || !Objects.equals(current.getParentPostId(), post.getParentPostId())
                || !Objects.equals(current.getContent(), post.getContent())
                || !Objects.equals(current.getCreatedAt(), post.getCreatedAt())) {
            throw new IllegalArgumentException("Only the hidden flag of an existing discussion post can change");
        }
        if (current.isHidden() != post.isHidden()) {
            if (jpaRepository.updateHidden(post.getId(), post.isHidden()) != 1) {
                throw new IllegalStateException("Discussion post update lost its row");
            }
            entityManager.refresh(current);
        }
        return mapper.toDomain(current);
    }

    @Override
    public Page<DiscussionPost> findByLessonId(UUID lessonId, boolean includeHidden, Pageable pageable) {
        Objects.requireNonNull(lessonId, "lessonId");
        Objects.requireNonNull(pageable, "pageable");
        Page<DiscussionPostEntity> page = includeHidden
                ? jpaRepository.findByLessonId(lessonId, pageable)
                : jpaRepository.findByLessonIdAndHiddenFalse(lessonId, pageable);
        return page.map(mapper::toDomain);
    }
}
