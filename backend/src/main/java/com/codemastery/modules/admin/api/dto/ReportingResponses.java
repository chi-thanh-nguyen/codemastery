package com.codemastery.modules.admin.api.dto;

import com.codemastery.modules.admin.application.reporting.PlatformMetricsService.CourseMetricsDetailView;
import com.codemastery.modules.admin.application.reporting.PlatformMetricsService.CourseMetricsView;
import com.codemastery.modules.admin.application.reporting.PlatformMetricsService.SkillMasteryView;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ReportingResponses {

    private ReportingResponses() {
    }

    /** CT31.read row (B7AuditLogEntry); {@code actorDisplayName} is always present, null for a missing account. */
    public record AuditLogEntry(
            UUID id,
            UUID actorId,
            @JsonInclude(JsonInclude.Include.ALWAYS) String actorDisplayName,
            String action,
            String targetType,
            String targetReference,
            Instant occurredAt) {}

    /**
     * CT13.rest row (B7CourseMetrics). Every property is always present; {@code completionRatePercent} and
     * {@code averageQuizScore} are null when they are undefined.
     */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record CourseMetricsEntry(
            UUID courseId, String title, String publicationStatus,
            long activeEnrollments, long completedEnrollments, long leftEnrollments,
            long joinedLearners, long completedLearners, Integer completionRatePercent,
            long scoredLearnerQuizPairs, BigDecimal averageQuizScore) {

        public static CourseMetricsEntry from(CourseMetricsView view) {
            return new CourseMetricsEntry(view.courseId(), view.title(), view.publicationStatus(),
                    view.activeEnrollments(), view.completedEnrollments(), view.leftEnrollments(),
                    view.joinedLearners(), view.completedLearners(), view.completionRatePercent(),
                    view.scoredLearnerQuizPairs(), view.averageQuizScore());
        }
    }

    /** CT13.rest skill row (B7SkillMasteryCount). */
    public record SkillMasteryCountEntry(UUID skillId, String skillName, long unknown, long learning, long mastered,
                                         long weak) {

        static SkillMasteryCountEntry from(SkillMasteryView view) {
            return new SkillMasteryCountEntry(view.skillId(), view.skillName(), view.unknown(), view.learning(),
                    view.mastered(), view.weak());
        }
    }

    /** CT13.rest detail (B7CourseMetricsDetail): the row figures plus the per-skill mastery distribution. */
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record CourseMetricsDetail(
            UUID courseId, String title, String publicationStatus,
            long activeEnrollments, long completedEnrollments, long leftEnrollments,
            long joinedLearners, long completedLearners, Integer completionRatePercent,
            long scoredLearnerQuizPairs, BigDecimal averageQuizScore,
            List<SkillMasteryCountEntry> masteryDistribution) {

        public static CourseMetricsDetail from(CourseMetricsDetailView view) {
            CourseMetricsView course = view.course();
            return new CourseMetricsDetail(course.courseId(), course.title(), course.publicationStatus(),
                    course.activeEnrollments(), course.completedEnrollments(), course.leftEnrollments(),
                    course.joinedLearners(), course.completedLearners(), course.completionRatePercent(),
                    course.scoredLearnerQuizPairs(), course.averageQuizScore(),
                    view.masteryDistribution().stream().map(SkillMasteryCountEntry::from).toList());
        }
    }
}
