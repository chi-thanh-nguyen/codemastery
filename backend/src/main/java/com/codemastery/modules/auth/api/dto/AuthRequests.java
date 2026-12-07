package com.codemastery.modules.auth.api.dto;

import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.common.validation.StrongPassword;
import com.fasterxml.jackson.annotation.JsonCreator;
import tools.jackson.core.StreamReadFeature;
import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.util.Locale;
import java.util.Set;

public final class AuthRequests {

    private static final JsonMapper STRICT_RESET_JSON = JsonMapper.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .build();

    private AuthRequests() {}

    public record RegisterRequest(
            @NotNull @Email @Pattern(regexp = "[!-~]+") String email,
            @NotNull @StrongPassword String password,
            @NotNull @DisplayName String displayName,
            @NotNull @Pattern(regexp = "[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]") String challenge,
            @NotNull @Pattern(regexp = "[0-9]{6}") String code) {

        public RegisterRequest {
            email = canonicalEmail(email);
            displayName = displayName == null ? null : displayName.strip();
        }

        @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
        public static RegisterRequest fromJson(JsonNode input) {
            rejectUnknownProperties(input, Set.of("email", "password", "displayName", "challenge", "code"));
            return new RegisterRequest(string(input, "email"), string(input, "password"),
                    string(input, "displayName"), string(input, "challenge"), string(input, "code"));
        }

        @Override
        public String toString() {
            return "RegisterRequest[redacted]";
        }
    }

    public record RegistrationEmailRequest(@NotNull @Email @Pattern(regexp = "[!-~]+") String email,
                                            String challenge) {
        public RegistrationEmailRequest { email = canonicalEmail(email); }
        @Override public String toString() { return "RegistrationEmailRequest[redacted]"; }
    }

    public static RegistrationEmailRequest parseRegistrationEmailRequest(String json, boolean resend) {
        try {
            JsonNode input = parseStrictObject(json);
            rejectUnknownProperties(input, resend ? Set.of("email", "challenge") : Set.of("email"));
            return new RegistrationEmailRequest(required(string(input, "email")),
                    resend ? required(string(input, "challenge")) : null);
        } catch (IllegalArgumentException malformed) {
            throw new BusinessRuleException("Invalid registration email request.");
        }
    }

    /** Approved login representation; registration complexity is not imposed on login. */
    public record LoginRequest(@NotNull @Email @Pattern(regexp = "[!-~]+") String email,
                               @NotNull String password) {
        public LoginRequest {
            email = canonicalEmail(email);
        }

        @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
        public static LoginRequest fromJson(JsonNode input) {
            rejectUnknownProperties(input, Set.of("email", "password"));
            return new LoginRequest(string(input, "email"), string(input, "password"));
        }

        @Override
        public String toString() {
            return "LoginRequest[redacted]";
        }
    }

    public record PasswordResetRequest(@NotNull @Email @Pattern(regexp = "[!-~]+") String email) {
        public PasswordResetRequest {
            email = canonicalEmail(email);
        }

        @Override
        public String toString() {
            return "PasswordResetRequest[email=<redacted>]";
        }
    }

    public record PasswordResetConfirmRequest(String token, @NotNull @StrongPassword String password) {
        @Override
        public String toString() {
            return "PasswordResetConfirmRequest[token=<redacted>, password=<redacted>]";
        }
    }

    public static PasswordResetRequest parsePasswordResetRequest(String json) {
        JsonNode input = parseStrictObject(json);
        if (!Set.of("email").containsAll(input.propertyNames())) {
            throw new BusinessRuleException("Invalid reset request.");
        }
        try {
            return new PasswordResetRequest(required(string(input, "email")));
        } catch (IllegalArgumentException malformed) {
            throw new BusinessRuleException("Invalid reset request.");
        }
    }

    /** Decode network JSON without silently replacing malformed password or email bytes. */
    public static String requireUtf8(byte[] json) {
        try {
            return java.nio.charset.StandardCharsets.UTF_8.newDecoder()
                    .decode(java.nio.ByteBuffer.wrap(json)).toString();
        } catch (java.nio.charset.CharacterCodingException | NullPointerException malformed) {
            throw new BusinessRuleException("Invalid reset request.");
        }
    }

    public static PasswordResetConfirmRequest parsePasswordResetConfirmRequest(String json) {
        JsonNode input = parseStrictObject(json);
        if (!Set.of("token", "password").containsAll(input.propertyNames())) {
            throw new BusinessRuleException("Invalid reset request.");
        }
        try {
            // A missing/null token is a malformed capability (generic CT02 400 after the
            // password predicate); a non-string token or password is closed-syntax 400.
            return new PasswordResetConfirmRequest(string(input, "token"), required(string(input, "password")));
        } catch (IllegalArgumentException malformed) {
            throw new BusinessRuleException("Invalid reset request.");
        }
    }

    private static String required(String value) {
        if (value == null) {
            throw new IllegalArgumentException("Missing reset request field.");
        }
        return value;
    }

    private static JsonNode parseStrictObject(String json) {
        try {
            JsonNode input = STRICT_RESET_JSON.readTree(json);
            if (input == null || !input.isObject()) {
                throw new BusinessRuleException("Invalid reset request.");
            }
            return input;
        } catch (BusinessRuleException exception) {
            throw exception;
        } catch (Exception malformed) {
            throw new BusinessRuleException("Invalid reset request.");
        }
    }

    private static void rejectUnknownProperties(JsonNode input, Set<String> allowed) {
        if (!input.isObject() || !allowed.containsAll(input.propertyNames())) {
            throw new IllegalArgumentException("Invalid account request.");
        }
    }

    private static String string(JsonNode input, String field) {
        JsonNode value = input.get(field);
        if (value == null || value.isNull()) {
            return null;
        }
        if (!value.isString()) {
            throw new IllegalArgumentException("Invalid account request.");
        }
        return value.asString();
    }

    private static String canonicalEmail(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.strip();
        return trimmed.chars().allMatch(c -> c < 128) ? trimmed.toLowerCase(Locale.ROOT) : trimmed;
    }

    @Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.TYPE_USE})
    @Retention(RetentionPolicy.RUNTIME)
    @Constraint(validatedBy = DisplayNameValidator.class)
    public @interface DisplayName {
        String message() default "Display name must be nonblank, at most 100 Unicode code points and contain no control characters";
        Class<?>[] groups() default {};
        Class<? extends Payload>[] payload() default {};
    }

    public static class DisplayNameValidator implements ConstraintValidator<DisplayName, String> {
        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            return value == null || (!value.isBlank()
                    && value.codePointCount(0, value.length()) <= 100
                    && value.codePoints().noneMatch(cp -> Character.isISOControl(cp)
                            || cp >= Character.MIN_SURROGATE && cp <= Character.MAX_SURROGATE));
        }
    }
}
