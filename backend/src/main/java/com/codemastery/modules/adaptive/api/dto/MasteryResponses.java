package com.codemastery.modules.adaptive.api.dto;

import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService.AdaptiveGuidanceView;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService.CurrentRecommendationView;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService.LessonGuidanceView;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService.MasteryMapView;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService.MasterySkillView;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Mastery Map and Adaptive Guidance REST representations (OpenAPI {@code B6MasteryMap},
 * {@code B6MasterySkill}, {@code B6AdaptiveGuidance}, {@code B6CurrentRecommendation},
 * {@code B6LessonGuidance}; ADR011 §§13, 15).
 */
public final class MasteryResponses {

    private MasteryResponses() {
    }

    public record MasterySkill(
            UUID id,
            String name,
            @JsonInclude(JsonInclude.Include.ALWAYS) String description,
            String state,
            List<UUID> prerequisiteSkillIds,
            List<UUID> relatedLessonIds,
            @JsonInclude(JsonInclude.Include.ALWAYS) BigDecimal latestScore,
            @JsonInclude(JsonInclude.Include.ALWAYS) Instant latestAssessedAt) {

        public static MasterySkill from(MasterySkillView view) {
            return new MasterySkill(
                    view.id(),
                    view.name(),
                    view.description(),
                    view.state().getCode(),
                    view.prerequisiteSkillIds(),
                    view.relatedLessonIds(),
                    view.latestScore(),
                    view.latestAssessedAt());
        }
    }

    public record MasteryMap(
            UUID courseId,
            UUID learnerId,
            boolean adaptiveEnabled,
            List<MasterySkill> skills) {

        public static MasteryMap from(MasteryMapView view) {
            return new MasteryMap(
                    view.courseId(),
                    view.learnerId(),
                    view.adaptiveEnabled(),
                    view.skills().stream().map(MasterySkill::from).toList());
        }
    }

    public record CurrentRecommendation(
            String type,
            UUID targetLessonId,
            String reason,
            Instant recommendedAt,
            boolean targetCompleted) {

        public static CurrentRecommendation from(CurrentRecommendationView view) {
            return new CurrentRecommendation(
                    view.type().getCode(),
                    view.targetLessonId(),
                    view.reason(),
                    view.recommendedAt(),
                    view.targetCompleted());
        }
    }

    public record LessonGuidance(UUID lessonId, List<UUID> unmasteredPrerequisiteSkillIds) {

        public static LessonGuidance from(LessonGuidanceView view) {
            return new LessonGuidance(view.lessonId(), view.unmasteredPrerequisiteSkillIds());
        }
    }

    public record AdaptiveGuidance(
            UUID courseId,
            boolean adaptiveEnabled,
            boolean placementOffered,
            @JsonInclude(JsonInclude.Include.ALWAYS) UUID placementQuizId,
            @JsonInclude(JsonInclude.Include.ALWAYS) CurrentRecommendation currentRecommendation,
            List<LessonGuidance> lessons) {

        public static AdaptiveGuidance from(AdaptiveGuidanceView view) {
            return new AdaptiveGuidance(
                    view.courseId(),
                    view.adaptiveEnabled(),
                    view.placementOffered(),
                    view.placementQuizId(),
                    view.currentRecommendation() == null ? null : CurrentRecommendation.from(view.currentRecommendation()),
                    view.lessons().stream().map(LessonGuidance::from).toList());
        }
    }
}