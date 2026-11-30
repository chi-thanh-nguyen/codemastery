package com.codemastery.modules.adaptive.api.dto;

import com.codemastery.modules.adaptive.application.mastery.LearnerInsightsService.CourseLearnerInsight;
import com.codemastery.modules.adaptive.application.mastery.LearnerInsightsService.MasteryCounts;
import com.codemastery.modules.adaptive.application.mastery.LearnerInsightsService.RecommendationMarker;
import com.codemastery.modules.adaptive.domain.model.PathRecommendation;
import com.codemastery.modules.assessment.application.service.AttemptService.LearnerAttemptSummary;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Owning-Instructor learner insight REST representations (OpenAPI {@code B6CourseLearner},
 * {@code B6MasteryCounts}, {@code B6RecommendationMarker}, {@code B6RecommendationEntry},
 * {@code B6LearnerAttempt}; ADR011 §§14, 15).
 */
public final class LearnerInsightResponses {

    private LearnerInsightResponses() {
    }

    public record MasteryStateCounts(int unknown, int learning, int mastered, int weak) {

        public static MasteryStateCounts from(MasteryCounts counts) {
            return new MasteryStateCounts(counts.unknown(), counts.learning(), counts.mastered(), counts.weak());
        }
    }

    public record CurrentRecommendationMarker(String type, Instant recommendedAt) {

        public static CurrentRecommendationMarker from(RecommendationMarker marker) {
            return new CurrentRecommendationMarker(marker.type().getCode(), marker.recommendedAt());
        }
    }

    public record CourseLearner(
            UUID learnerId,
            @JsonInclude(JsonInclude.Include.ALWAYS) String displayName,
            String membershipStatus,
            int completedLessons,
            int totalLessons,
            int progressPercentage,
            MasteryStateCounts masteryCounts,
            @JsonInclude(JsonInclude.Include.ALWAYS) CurrentRecommendationMarker currentRecommendation) {

        public static CourseLearner from(CourseLearnerInsight view) {
            return new CourseLearner(
                    view.learnerId(),
                    view.displayName(),
                    view.membershipStatus(),
                    view.completedLessons(),
                    view.totalLessons(),
                    view.progressPercentage(),
                    MasteryStateCounts.from(view.masteryCounts()),
                    view.currentRecommendation() == null
                            ? null
                            : CurrentRecommendationMarker.from(view.currentRecommendation()));
        }
    }

    public record RecommendationEntry(
            UUID id,
            String type,
            UUID targetLessonId,
            String reason,
            Instant recommendedAt) {

        public static RecommendationEntry from(PathRecommendation row) {
            return new RecommendationEntry(
                    row.id(),
                    row.recommendationType().getCode(),
                    row.lessonId(),
                    row.reason(),
                    row.recommendedAt());
        }
    }

    public record LearnerAttempt(
            UUID attemptId,
            UUID quizId,
            String quizTitle,
            String quizKind,
            int attemptNumber,
            Instant submittedAt,
            BigDecimal scorePercentage) {

        public static LearnerAttempt from(LearnerAttemptSummary summary) {
            return new LearnerAttempt(
                    summary.attemptId(),
                    summary.quizId(),
                    summary.quizTitle(),
                    summary.quizKind(),
                    summary.attemptNumber(),
                    summary.submittedAt(),
                    summary.scorePercentage());
        }
    }
}