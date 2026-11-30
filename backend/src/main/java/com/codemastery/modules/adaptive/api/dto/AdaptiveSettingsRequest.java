package com.codemastery.modules.adaptive.api.dto;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

import java.math.BigInteger;
import java.util.HashSet;
import java.util.Set;

/**
 * Closed JSON request DTO for {@code PUT /api/courses/{courseId}/adaptive-settings}
 * (OpenAPI {@code AdaptiveSettingsWrite}; ADR005 §§6.2, 8.1).
 */
@JsonDeserialize(using = AdaptiveSettingsRequest.ClosedAdaptiveSettingsDeserializer.class)
public record AdaptiveSettingsRequest(Boolean adaptiveEnabled, PolicyRequest policy) {

    public record PolicyRequest(
            RationalRequest weak,
            RationalRequest mastered,
            Integer minimumQuestionsPerSkill) {}

    public record RationalRequest(Integer numerator, Integer denominator) {}

    public static final class ClosedAdaptiveSettingsDeserializer extends ValueDeserializer<AdaptiveSettingsRequest> {

        private static final Set<String> ROOT_FIELDS = Set.of("adaptiveEnabled", "policy");
        private static final Set<String> POLICY_FIELDS = Set.of("weak", "mastered", "minimumQuestionsPerSkill");
        private static final Set<String> RATIONAL_FIELDS = Set.of("numerator", "denominator");

        @Override
        public AdaptiveSettingsRequest deserialize(JsonParser parser, DeserializationContext context) {
            if (!parser.isExpectedStartObjectToken()) {
                return invalid(context);
            }
            Set<String> seen = new HashSet<>();
            Boolean adaptiveEnabled = null;
            PolicyRequest policy = null;

            for (String field = parser.nextName(); field != null; field = parser.nextName()) {
                if (!ROOT_FIELDS.contains(field) || !seen.add(field)) {
                    return invalid(context);
                }
                JsonToken token = parser.nextToken();
                if ("adaptiveEnabled".equals(field)) {
                    if (token == JsonToken.VALUE_TRUE) {
                        adaptiveEnabled = Boolean.TRUE;
                    } else if (token == JsonToken.VALUE_FALSE) {
                        adaptiveEnabled = Boolean.FALSE;
                    } else {
                        return invalid(context);
                    }
                } else {
                    policy = readPolicy(parser, token, context);
                }
            }
            if (parser.currentToken() != JsonToken.END_OBJECT || !seen.equals(ROOT_FIELDS)) {
                return invalid(context);
            }
            return new AdaptiveSettingsRequest(adaptiveEnabled, policy);
        }

        private static PolicyRequest readPolicy(JsonParser parser, JsonToken startToken, DeserializationContext context) {
            if (startToken != JsonToken.START_OBJECT) {
                return context.reportInputMismatch(AdaptiveSettingsRequest.class, "Invalid adaptive policy");
            }
            Set<String> seen = new HashSet<>();
            RationalRequest weak = null;
            RationalRequest mastered = null;
            Integer minimumQuestionsPerSkill = null;

            for (String field = parser.nextName(); field != null; field = parser.nextName()) {
                if (!POLICY_FIELDS.contains(field) || !seen.add(field)) {
                    return context.reportInputMismatch(AdaptiveSettingsRequest.class, "Invalid adaptive policy");
                }
                JsonToken token = parser.nextToken();
                switch (field) {
                    case "weak" -> weak = readRational(parser, token, context);
                    case "mastered" -> mastered = readRational(parser, token, context);
                    case "minimumQuestionsPerSkill" -> minimumQuestionsPerSkill = readBoundedPositiveInt(parser, token, context);
                    default -> throw new AssertionError();
                }
            }
            if (parser.currentToken() != JsonToken.END_OBJECT || !seen.equals(POLICY_FIELDS)) {
                return context.reportInputMismatch(AdaptiveSettingsRequest.class, "Invalid adaptive policy");
            }
            return new PolicyRequest(weak, mastered, minimumQuestionsPerSkill);
        }

        private static RationalRequest readRational(JsonParser parser, JsonToken startToken, DeserializationContext context) {
            if (startToken != JsonToken.START_OBJECT) {
                return context.reportInputMismatch(AdaptiveSettingsRequest.class, "Invalid rational threshold");
            }
            Set<String> seen = new HashSet<>();
            Integer numerator = null;
            Integer denominator = null;

            for (String field = parser.nextName(); field != null; field = parser.nextName()) {
                if (!RATIONAL_FIELDS.contains(field) || !seen.add(field)) {
                    return context.reportInputMismatch(AdaptiveSettingsRequest.class, "Invalid rational threshold");
                }
                JsonToken token = parser.nextToken();
                int value = readBoundedPositiveInt(parser, token, context);
                if ("numerator".equals(field)) {
                    numerator = value;
                } else {
                    denominator = value;
                }
            }
            if (parser.currentToken() != JsonToken.END_OBJECT || !seen.equals(RATIONAL_FIELDS)) {
                return context.reportInputMismatch(AdaptiveSettingsRequest.class, "Invalid rational threshold");
            }
            return new RationalRequest(numerator, denominator);
        }

        private static int readBoundedPositiveInt(JsonParser parser, JsonToken token, DeserializationContext context) {
            if (token != JsonToken.VALUE_NUMBER_INT) {
                return context.reportInputMismatch(AdaptiveSettingsRequest.class, "Expected integer value");
            }
            BigInteger value = parser.getBigIntegerValue();
            if (value == null || value.signum() <= 0 || value.bitLength() > 31) {
                return context.reportInputMismatch(AdaptiveSettingsRequest.class, "Integer value out of allowed range");
            }
            return value.intValueExact();
        }

        private static AdaptiveSettingsRequest invalid(DeserializationContext context) {
            return context.reportInputMismatch(AdaptiveSettingsRequest.class, "Invalid adaptive settings body");
        }
    }
}