package com.codemastery.modules.assessment.domain.repository;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

/** Learner Up next projections of existing Assessment resources, independent of notifications. */
public interface LearnerActivityRepository {
    record Row(UUID id, UUID courseId, String courseTitle, UUID resourceId, UUID quizId,
               String kind, String title, Instant occurredAt, BigDecimal scorePercentage, String body) {}

    /** Future published Assignments without an own Submission, earliest deadline first. */
    Page<Row> deadlines(UUID learnerId, UUID courseId, Pageable page);

    /** Graded own Submissions and the latest submitted Attempt per Quiz, newest first. */
    Page<Row> results(UUID learnerId, UUID courseId, Pageable page);
}
