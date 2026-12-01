package com.codemastery.modules.admin.api.dto;

import com.codemastery.common.exception.BusinessRuleException;
import org.springframework.http.HttpStatus;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.util.MultiValueMap;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

public final class AdminRequests {

    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();

    /** Canonical UUID grammar; UUID.fromString alone accepts shortened groups. */
    public static UUID courseId(String value) {
        if (value == null || !value.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")) {
            throw new BusinessRuleException("Invalid course ID");
        }
        return UUID.fromString(value);
    }

    /** Also enforces media type on an empty request, for which MVC skips consumes matching. */
    public static void requireCourseJson(String contentType) throws HttpMediaTypeNotSupportedException {
        MediaType type;
        try {
            type = contentType == null ? null : MediaType.parseMediaType(contentType);
        } catch (InvalidMediaTypeException invalid) {
            throw new HttpMediaTypeNotSupportedException("Invalid Content-Type");
        }
        if (type == null || !MediaType.APPLICATION_JSON.includes(type)) {
            throw new HttpMediaTypeNotSupportedException(type, List.of(MediaType.APPLICATION_JSON));
        }
    }

    /** Canonical UUID grammar for a user ID path value; UUID.fromString alone accepts shortened groups. */
    public static UUID userId(String value) {
        if (value == null || !value.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")) {
            throw new BusinessRuleException("Invalid user ID");
        }
        return UUID.fromString(value);
    }

    /** Media type check of the user write operations, also on an empty request. */
    public static void requireUserJson(String contentType) throws HttpMediaTypeNotSupportedException {
        requireCourseJson(contentType);
        try {
            var charset = MediaType.parseMediaType(contentType).getCharset();
            if (charset != null && !charset.equals(java.nio.charset.StandardCharsets.UTF_8)) {
                throw new HttpMediaTypeNotSupportedException("JSON requires UTF-8");
            }
        } catch (IllegalArgumentException invalid) {
            throw new HttpMediaTypeNotSupportedException("Invalid JSON charset");
        }
    }

    /** Consume the UTF-8 stream only after stage-3 Auth admission. */
    public static String readUserProperty(jakarta.servlet.http.HttpServletRequest request, String name) {
        try (var reader = new java.io.InputStreamReader(request.getInputStream(),
                java.nio.charset.StandardCharsets.UTF_8.newDecoder()
                        .onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
                        .onUnmappableCharacter(java.nio.charset.CodingErrorAction.REPORT))) {
            var body = JSON.readTree(reader);
            if (body != null && body.isObject() && body.size() == 1 && body.has(name) && body.get(name).isString()) {
                return body.get(name).asString();
            }
        } catch (java.io.IOException | tools.jackson.core.JacksonException malformed) {
            throw new BusinessRuleException("Invalid request body");
        }
        throw new BusinessRuleException("Invalid request body");
    }

    /** A body that is exactly one JSON object with one string property; anything else is 400. */
    private static String singleStringProperty(String json, String name) {
        if (json != null) {
            try {
                var body = JSON.readTree(json);
                if (body != null && body.isObject() && body.size() == 1 && body.has(name) && body.get(name).isString()) {
                    return body.get(name).asString();
                }
            } catch (RuntimeException malformed) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid request body");
            }
        }
        throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid request body");
    }

    /**
     * CT12.rest user list query parameters. Syntax only (known single-valued parameters, digits); the role and
     * status values, paging bounds and the role decision are made by the service.
     */
    public record AdminUserSearch(String query, String role, String accountStatus, Integer page, Integer size) {

        private static final Set<String> PARAMETERS = Set.of("query", "role", "accountStatus", "page", "size");

        public static AdminUserSearch parse(MultiValueMap<String, String> params) {
            if (!PARAMETERS.containsAll(params.keySet())
                    || params.values().stream().anyMatch(values -> values.size() != 1)) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
            String role = params.getFirst("role");
            String status = params.getFirst("accountStatus");
            if ((role != null && role.isBlank()) || (status != null && status.isBlank())) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
            return new AdminUserSearch(params.getFirst("query"), role, status,
                    number(params.getFirst("page")), number(params.getFirst("size")));
        }

        private static Integer number(String value) {
            if (value == null) {
                return null;
            }
            if (!value.matches("[0-9]+")) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
            try {
                return Integer.parseInt(value);
            } catch (NumberFormatException exception) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
        }
    }

    /** CT12.rest body of {@code PUT /api/admin/users/{userId}/role}: exactly one string property, {@code role}. */
    public record AdminRoleWrite(String role) {

        public static AdminRoleWrite parse(String json) {
            return new AdminRoleWrite(singleStringProperty(json, "role"));
        }
    }

    /** CT12.rest body of {@code PUT /api/admin/users/{userId}/account-status}: one string property. */
    public record AdminAccountStatusWrite(String accountStatus) {

        public static AdminAccountStatusWrite parse(String json) {
            return new AdminAccountStatusWrite(singleStringProperty(json, "accountStatus"));
        }
    }
    private AdminRequests() {
    }

    /**
     * CT31.read query parameters. This only checks syntax (known single-valued parameters, UUID text,
     * RFC 3339 instants, digits); catalogue membership, precision, ordering and paging bounds are
     * decided by the audit service.
     */
    public record AuditLogSearch(UUID actorId, String action, String targetType, UUID targetReference,
                                 Instant occurredFrom, Instant occurredTo, Integer page, Integer size) {

        private static final Set<String> PARAMETERS = Set.of(
                "actorId", "action", "targetType", "targetReference", "occurredFrom", "occurredTo", "page", "size");
        private static final Pattern UUID_TEXT = Pattern.compile(
                "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");
        /** RFC 3339 section 5.6 date-time; "T" and "Z" may be lower case (section 5.6, note). */
        private static final Pattern RFC_3339_DATE_TIME = Pattern.compile(
                "[0-9]{4}-[0-9]{2}-[0-9]{2}[Tt][0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]+)?([Zz]|[+-][0-9]{2}:[0-9]{2})");

        public static AuditLogSearch parse(MultiValueMap<String, String> params) {
            if (!PARAMETERS.containsAll(params.keySet())
                    || params.values().stream().anyMatch(values -> values.size() != 1)) {
                throw invalid();
            }
            return new AuditLogSearch(
                    uuid(params.getFirst("actorId")),
                    text(params.getFirst("action")),
                    text(params.getFirst("targetType")),
                    uuid(params.getFirst("targetReference")),
                    instant(params.getFirst("occurredFrom")),
                    instant(params.getFirst("occurredTo")),
                    number(params.getFirst("page")),
                    number(params.getFirst("size")));
        }

        private static String text(String value) {
            if (value == null) {
                return null;
            }
            if (value.isBlank()) {
                throw invalid();
            }
            return value;
        }

        private static UUID uuid(String value) {
            if (value == null) {
                return null;
            }
            if (!UUID_TEXT.matcher(value).matches()) {
                throw invalid();
            }
            return UUID.fromString(value);
        }

        private static Instant instant(String value) {
            if (value == null) {
                return null;
            }
            // ISO-8601 parsing alone also accepts forms RFC 3339 excludes (no seconds, "+07" or
            // second-precision offsets, signed years beyond four digits), so the grammar is checked first.
            if (!RFC_3339_DATE_TIME.matcher(value).matches()) {
                throw invalid();
            }
            try {
                return OffsetDateTime.parse(value.toUpperCase(Locale.ROOT)).toInstant();
            } catch (DateTimeParseException exception) {
                throw invalid();
            }
        }

        private static Integer number(String value) {
            if (value == null) {
                return null;
            }
            if (!value.matches("[0-9]+")) {
                throw invalid();
            }
            try {
                return Integer.parseInt(value);
            } catch (NumberFormatException exception) {
                throw invalid();
            }
        }

        private static BusinessRuleException invalid() {
            return new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
        }
    }

    /**
     * CT12.rest course list query parameters. Syntax only (known single-valued parameters, digits); the
     * status value, paging bounds and the role are decided by the service.
     */
    public record AdminCourseSearch(String query, String publicationStatus, Integer page, Integer size) {

        private static final Set<String> PARAMETERS = Set.of("query", "publicationStatus", "page", "size");

        public static AdminCourseSearch parse(MultiValueMap<String, String> params) {
            if (!PARAMETERS.containsAll(params.keySet())
                    || params.values().stream().anyMatch(values -> values.size() != 1)) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
            String status = params.getFirst("publicationStatus");
            if (status != null && status.isBlank()) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
            return new AdminCourseSearch(params.getFirst("query"), status,
                    number(params.getFirst("page")), number(params.getFirst("size")));
        }

        private static Integer number(String value) {
            if (value == null) {
                return null;
            }
            if (!value.matches("[0-9]+")) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
            try {
                return Integer.parseInt(value);
            } catch (NumberFormatException exception) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
        }
    }

    /**
     * CT12.rest body of {@code PUT /api/admin/courses/{courseId}/publication}: exactly one string property,
     * {@code publicationStatus}. Any other shape (missing, extra or repeated properties, a non-string value,
     * malformed JSON or trailing data) is 400. Valid JSON escapes are decoded normally.
     * The body is read as text so the role and resource decisions (stage 3)
     * can precede the body rules (stage 4), as the existing password-reset requests also do.
     */
    public record CoursePublicationWrite(String publicationStatus) {

        public static CoursePublicationWrite parse(String json) {
            if (json != null) {
                try {
                    var body = JSON.readTree(json);
                    if (body != null && body.isObject() && body.size() == 1 && body.has("publicationStatus")
                            && body.get("publicationStatus").isString()) {
                        return new CoursePublicationWrite(body.get("publicationStatus").asString());
                    }
                } catch (RuntimeException malformed) {
                    throw invalid();
                }
            }
            throw invalid();
        }

        /** Only {@code hidden} is accepted; {@code published} and any other value are 400 (ADR012 section 10.3). */
        public CoursePublicationWrite requireHidden() {
            if (!"hidden".equals(publicationStatus)) {
                throw invalid();
            }
            return this;
        }

        private static BusinessRuleException invalid() {
            return new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid request body");
        }
    }

    /**
     * CT32.rest queue query parameters. Syntax only (known single-valued parameters, digits); the status value,
     * paging bounds and the role are decided by the service.
     */
    public record ModerationReportSearch(String status, Integer page, Integer size) {

        private static final Set<String> PARAMETERS = Set.of("status", "page", "size");

        public static ModerationReportSearch parse(MultiValueMap<String, String> params) {
            if (!PARAMETERS.containsAll(params.keySet())
                    || params.values().stream().anyMatch(values -> values.size() != 1)) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
            String status = params.getFirst("status");
            if (status != null && status.isBlank()) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
            return new ModerationReportSearch(status, number(params.getFirst("page")), number(params.getFirst("size")));
        }

        private static Integer number(String value) {
            if (value == null) {
                return null;
            }
            if (!value.matches("[0-9]+")) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
            try {
                return Integer.parseInt(value);
            } catch (NumberFormatException exception) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
        }
    }

    /** Canonical report-ID grammar (stage 2), without Spring's permissive UUID conversion. */
    public static UUID reportId(String value) {
        if (value == null || !value.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"))
            throw new BusinessRuleException("Invalid report ID");
        return UUID.fromString(value);
    }

    /**
     * CT32.rest strict UTF-8 JSON. Read only after role/report admission; parser constraints apply
     * while streaming rather than after buffering the entire request. No payload-size policy is added.
     */
    public static ModerationDecisionWrite readModerationDecision(jakarta.servlet.http.HttpServletRequest request) {
        try (var reader = new java.io.InputStreamReader(request.getInputStream(),
                java.nio.charset.StandardCharsets.UTF_8.newDecoder()
                        .onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
                        .onUnmappableCharacter(java.nio.charset.CodingErrorAction.REPORT))) {
            return ModerationDecisionWrite.from(JSON.readTree(reader));
        } catch (java.io.IOException | tools.jackson.core.JacksonException malformed) {
            throw ModerationDecisionWrite.invalid();
        }
    }

    /** Exactly one decision string; JSON escapes are interpreted before semantic validation. */
    public record ModerationDecisionWrite(String decision) {
        public static ModerationDecisionWrite parse(String json) {
            if (json == null) throw invalid();
            try {
                return from(JSON.readTree(json));
            } catch (tools.jackson.core.JacksonException malformed) {
                throw invalid();
            }
        }

        private static ModerationDecisionWrite from(tools.jackson.databind.JsonNode body) {
            if (body == null || !body.isObject() || body.size() != 1
                    || !body.has("decision") || !body.get("decision").isString()) throw invalid();
            return new ModerationDecisionWrite(body.get("decision").asString());
        }

        public ModerationDecisionWrite requireKnown() {
            if (!"hide".equals(decision) && !"dismiss".equals(decision)) throw invalid();
            return this;
        }

        private static BusinessRuleException invalid() {
            return new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid request body");
        }
    }
}
