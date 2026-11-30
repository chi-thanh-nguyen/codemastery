package com.codemastery.modules.admin.api.dto;

import com.codemastery.modules.admin.application.service.AdminCourseService.AdminCourseItem;
import com.codemastery.modules.admin.application.service.AdminCourseService.AdminCourseOutcome;
import com.codemastery.modules.admin.application.service.ContentModerationService.ModerationOutcome;
import com.codemastery.modules.admin.application.service.ContentModerationService.ModerationReportItem;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Response DTOs of the Admin REST boundary. Persistence entities are never exposed. */
public final class AdminResponses {

    private AdminResponses() {
    }

    /** B7AdminCourse. {@code instructorDisplayName} is always present and null for a missing account. */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record AdminCourse(UUID courseId, String title, String publicationStatus, UUID instructorId,
                              String instructorDisplayName) {

        public static AdminCourse from(AdminCourseItem item) {
            return new AdminCourse(item.courseId(), item.title(), item.publicationStatus(), item.instructorId(),
                    item.instructorDisplayName());
        }
    }

    /** B7AdminCourseChange. */
    public record AdminCourseChange(AdminCourse course, boolean changed) {

        public static AdminCourseChange from(AdminCourseOutcome outcome) {
            return new AdminCourseChange(AdminCourse.from(outcome.course()), outcome.changed());
        }
    }

    /**
     * B7ModerationReport. Every property is always present; names and titles are null for a missing account or
     * Lesson, and the post properties are null for a Lesson target.
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record ModerationReport(
            UUID reportId, String status, String reason, Instant createdAt, Instant resolvedAt,
            UUID reporterId, String reporterDisplayName, String targetType,
            UUID postId, String postContent, UUID postAuthorId, String postAuthorDisplayName, Boolean postHidden,
            UUID lessonId, String lessonTitle, String lessonPublicationStatus, UUID courseId, String courseTitle) {

        public static ModerationReport from(ModerationReportItem item) {
            return new ModerationReport(item.reportId(), item.status(), item.reason(), item.createdAt(),
                    item.resolvedAt(), item.reporterId(), item.reporterDisplayName(), item.targetType(),
                    item.postId(), item.postContent(), item.postAuthorId(), item.postAuthorDisplayName(),
                    item.postHidden(), item.lessonId(), item.lessonTitle(), item.lessonPublicationStatus(),
                    item.courseId(), item.courseTitle());
        }
    }

    /** B7ModerationDecision. */
    public record ModerationDecision(String decision, List<UUID> resolvedReportIds, String status, Instant resolvedAt) {

        public static ModerationDecision from(ModerationOutcome outcome) {
            return new ModerationDecision(outcome.decision(), outcome.resolvedReportIds(), outcome.status(),
                    outcome.resolvedAt());
        }
    }
}
