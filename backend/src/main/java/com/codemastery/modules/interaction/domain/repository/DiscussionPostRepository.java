package com.codemastery.modules.interaction.domain.repository;

import com.codemastery.modules.interaction.domain.model.DiscussionPost;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface DiscussionPostRepository {
    record AttentionCount(UUID courseId, String courseTitle, long count) {}

    /** Learner Up next row; the shape matches Assessment's resource activity rows. */
    record ReplyActivity(UUID id, UUID courseId, String courseTitle, UUID resourceId, UUID quizId,
                         String kind, String title, Instant occurredAt, BigDecimal scorePercentage, String body) {}

    /** Owned Courses with visible root questions the owner has not answered, by title then UUID. */
    Page<AttentionCount> teachingAttention(UUID instructorId, Pageable page);

    /** Visible replies by others to the Learner's own visible root questions, newest first. */
    Page<ReplyActivity> learnerReplies(UUID learnerId, UUID courseId, Pageable page);

    Optional<DiscussionPost> findById(UUID id);

    /** Moderator page only. Include hidden posts. */
    java.util.List<DiscussionPost> findByIds(java.util.Set<UUID> ids);
    /** Caller holds a write transaction; shared parent lock serializes with moderation hiding. */
    Optional<DiscussionPost> lockById(UUID id, boolean exclusive);
    Page<DiscussionPost> findVisibleQuestions(UUID lessonId, Pageable pageable);
    java.util.List<DiscussionPost> findVisibleReplies(java.util.Set<UUID> questionIds);
    DiscussionPost save(DiscussionPost post);

    /**
     * Posts of one lesson, filtered before paging/counting. When {@code includeHidden}
     * is false, hidden posts are excluded. Ordering comes only from the supplied
     * {@code Pageable}; callers must pass a deterministic sort (for example one
     * ending in {@code id}) to get stable pages.
     */
    Page<DiscussionPost> findByLessonId(UUID lessonId, boolean includeHidden, Pageable pageable);
}
