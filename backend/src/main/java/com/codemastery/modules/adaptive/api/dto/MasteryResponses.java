package com.codemastery.modules.adaptive.api.dto;

import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService.MasteryMapView;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService.MasterySkillView;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * OpenAPI {@code B6AdaptiveGuidance} and {@code B6MasteryMap} REST representations
 * (ADR011 §§13, 15).
 */
public final class MasteryResponses {
    private MasteryResponses() { }

    public record AdaptiveGuidance(UUID courseId, boolean adaptiveEnabled, boolean placementOffered,
            @JsonInclude(JsonInclude.Include.ALWAYS) UUID placementQuizId,
            @JsonInclude(JsonInclude.Include.ALWAYS) CurrentRecommendation currentRecommendation,
            List<LessonGuidance> lessons) {
        public AdaptiveGuidance { lessons = List.copyOf(lessons); }
        public static AdaptiveGuidance from(MasteryQueryService.AdaptiveGuidance result) {
            var row = result.currentRecommendation();
            return new AdaptiveGuidance(result.courseId(), result.adaptiveEnabled(), result.placementOffered(),
                    result.placementQuizId(), row == null ? null : CurrentRecommendation.from(row),
                    result.lessons().stream().map(l -> new LessonGuidance(l.lessonId(),
                            l.unmasteredPrerequisiteSkillIds())).toList());
        }
    }

    public record CurrentRecommendation(String type, UUID targetLessonId, String reason, Instant recommendedAt,
            boolean targetCompleted) {
        public static CurrentRecommendation from(MasteryQueryService.CurrentRecommendation row) {
            return new CurrentRecommendation(row.type(), row.targetLessonId(), row.reason(),
                    row.recommendedAt(), row.targetCompleted());
        }
    }

    public record LessonGuidance(UUID lessonId, List<UUID> unmasteredPrerequisiteSkillIds) {
        public LessonGuidance { unmasteredPrerequisiteSkillIds = List.copyOf(unmasteredPrerequisiteSkillIds); }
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
}
