package com.codemastery.modules.adaptive.api.dto;

import com.codemastery.common.exception.BusinessRuleException;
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
        public AdaptiveSettingsRequest getNullValue(DeserializationContext context) {
            // Jackson handles a literal JSON null separately from a missing or malformed body.
            throw BusinessRuleException.invalidField("request");
        }

        @Override
        public AdaptiveSettingsRequest deserialize(JsonParser parser, DeserializationContext context) {
            if (!parser.isExpectedStartObjectToken()) {
                throw BusinessRuleException.invalidField("request");
            }
            Set<String> seen = new HashSet<>();
            Boolean adaptiveEnabled = null;
            PolicyRequest policy = null;

            for (String field = parser.nextName(); field != null; field = parser.nextName()) {
                // Only allowlisted names may be echoed in CT18 validation errors.
                if (!ROOT_FIELDS.contains(field)) throw BusinessRuleException.invalidField("request");
                if (!seen.add(field)) throw BusinessRuleException.invalidField(field);
                JsonToken token = parser.nextToken();
                if ("adaptiveEnabled".equals(field)) {
                    if (token == JsonToken.VALUE_TRUE) {
                        adaptiveEnabled = Boolean.TRUE;
                    } else if (token == JsonToken.VALUE_FALSE) {
                        adaptiveEnabled = Boolean.FALSE;
                    } else {
                        throw BusinessRuleException.invalidField("adaptiveEnabled");
                    }
                } else {
                    policy = readPolicy(parser, token);
                }
            }
            if (parser.currentToken() != JsonToken.END_OBJECT) return invalid(context);
            if (adaptiveEnabled == null) throw BusinessRuleException.invalidField("adaptiveEnabled");
            if (policy == null) throw BusinessRuleException.invalidField("policy");
            return new AdaptiveSettingsRequest(adaptiveEnabled, policy);
        }

        private static PolicyRequest readPolicy(JsonParser parser, JsonToken startToken) {
            if (startToken != JsonToken.START_OBJECT) {
                throw BusinessRuleException.invalidField("policy");
            }
            Set<String> seen = new HashSet<>();
            RationalRequest weak = null;
            RationalRequest mastered = null;
            Integer minimumQuestionsPerSkill = null;

            for (String field = parser.nextName(); field != null; field = parser.nextName()) {
                if (!POLICY_FIELDS.contains(field) || !seen.add(field)) {
                    throw BusinessRuleException.invalidField("policy");
                }
                JsonToken token = parser.nextToken();
                switch (field) {
                    case "weak" -> weak = readRational(parser, token, field);
                    case "mastered" -> mastered = readRational(parser, token, field);
                    case "minimumQuestionsPerSkill" -> minimumQuestionsPerSkill = readBoundedPositiveInt(parser, token, "minimumQuestionsPerSkill");
                    default -> throw new AssertionError();
                }
            }
            if (parser.currentToken() != JsonToken.END_OBJECT || !seen.equals(POLICY_FIELDS)) {
                throw BusinessRuleException.invalidField("policy");
            }
            return new PolicyRequest(weak, mastered, minimumQuestionsPerSkill);
        }

        private static RationalRequest readRational(JsonParser parser, JsonToken startToken, String threshold) {
            if (startToken != JsonToken.START_OBJECT) {
                throw BusinessRuleException.invalidField(threshold);
            }
            Set<String> seen = new HashSet<>();
            Integer numerator = null;
            Integer denominator = null;

            for (String field = parser.nextName(); field != null; field = parser.nextName()) {
                if (!RATIONAL_FIELDS.contains(field) || !seen.add(field)) {
                    throw BusinessRuleException.invalidField(threshold);
                }
                JsonToken token = parser.nextToken();
                int value = readBoundedPositiveInt(parser, token, threshold);
                if ("numerator".equals(field)) {
                    numerator = value;
                } else {
                    denominator = value;
                }
            }
            if (parser.currentToken() != JsonToken.END_OBJECT || !seen.equals(RATIONAL_FIELDS)) {
                throw BusinessRuleException.invalidField(threshold);
            }
            return new RationalRequest(numerator, denominator);
        }

        private static int readBoundedPositiveInt(JsonParser parser, JsonToken token, String field) {
            if (token != JsonToken.VALUE_NUMBER_INT) {
                throw BusinessRuleException.invalidField(field);
            }
            BigInteger value = parser.getBigIntegerValue();
            if (value == null || value.signum() <= 0 || value.bitLength() > 31) {
                throw BusinessRuleException.invalidField(field);
            }
            return value.intValueExact();
        }

        private static AdaptiveSettingsRequest invalid(DeserializationContext context) {
            return context.reportInputMismatch(AdaptiveSettingsRequest.class, "Invalid adaptive settings body");
        }
    }
}
