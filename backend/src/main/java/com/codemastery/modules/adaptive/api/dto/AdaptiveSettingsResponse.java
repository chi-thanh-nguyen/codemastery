package com.codemastery.modules.adaptive.api.dto;

import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.Configuration;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.Policy;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold;

import java.util.UUID;

/**
 * Canonical wire JSON DTO for {@code AdaptiveSettings} (OpenAPI; ADR005 §§13.1, 15).
 * Field order is fixed; {@code ETag} is never serialized as a JSON property.
 */
public record AdaptiveSettingsResponse(
        UUID courseId,
        boolean adaptiveEnabled,
        PolicyResponse policy) {

    public static AdaptiveSettingsResponse from(Configuration configuration) {
        return new AdaptiveSettingsResponse(
                configuration.courseId(),
                configuration.adaptiveEnabled(),
                configuration.policy() == null ? null : PolicyResponse.from(configuration.policy()));
    }

    public record PolicyResponse(
            RationalResponse weak,
            RationalResponse mastered,
            int minimumQuestionsPerSkill) {

        static PolicyResponse from(Policy policy) {
            return new PolicyResponse(
                    RationalResponse.from(policy.weak()),
                    RationalResponse.from(policy.mastered()),
                    policy.minimumQuestionsPerSkill());
        }
    }

    public record RationalResponse(int numerator, int denominator) {
        static RationalResponse from(RationalThreshold threshold) {
            return new RationalResponse(threshold.numerator(), threshold.denominator());
        }
    }
}