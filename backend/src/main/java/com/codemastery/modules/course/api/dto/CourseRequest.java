package com.codemastery.modules.course.api.dto;

import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.course.domain.model.PublishStatus;
import org.springframework.http.HttpStatus;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;

/**
 * CT21.authoring request bodies (OpenAPI OwnedCourseWrite, PublicationWrite). Parsing is strict:
 * exactly the declared fields with the declared JSON types; unknown, missing or duplicate fields
 * yield empty, so controllers can apply CT03 admission before the 400. Text rules are the service's.
 */
public final class CourseRequest {
    private static final JsonMapper STRICT_JSON = JsonMapper.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .build();

    private CourseRequest() {}

    public record OwnedCourseWrite(String title, String description, String prerequisiteDescription) {}

    /** Invalid UTF-8 follows the existing malformed-body path after Course admission. */
    public static String utf8Body(byte[] bytes) {
        if (bytes == null) return null;
        try {
            return StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();
        } catch (CharacterCodingException malformed) {
            return null;
        }
    }

    public static Optional<OwnedCourseWrite> courseWrite(String json) {
        return object(json, Set.of("title", "description", "prerequisiteDescription"))
                .filter(input -> input.get("title").isString() && input.get("description").isString()
                        && nullableString(input.get("prerequisiteDescription")))
                .map(input -> new OwnedCourseWrite(input.get("title").asString(), input.get("description").asString(),
                        text(input.get("prerequisiteDescription"))));
    }

    public static Optional<PublishStatus> publication(String json) {
        return object(json, Set.of("publicationStatus")).map(input -> input.get("publicationStatus"))
                .filter(JsonNode::isString).flatMap(value -> switch (value.asString()) {
                    case "hidden" -> Optional.of(PublishStatus.HIDDEN);
                    case "published" -> Optional.of(PublishStatus.PUBLISHED);
                    default -> Optional.empty();
                });
    }

    /**
     * OpenAPI JSON-only rule: a request whose Content-Type is absent, unparsable or not application/json
     * is 415 before path, query or CT03 checks. Spring applies its {@code consumes} match only when a
     * body is present (the body parameter is optional so that CT03 admission precedes body 400), so
     * this repeats the same check for empty requests with Spring's own exception and representation.
     */
    public static void requireJson(String contentType) throws HttpMediaTypeNotSupportedException {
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

    public static BusinessRuleException invalidBody() {
        return new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid authoring request body");
    }

    static Optional<JsonNode> object(String json, Set<String> fields) {
        return jsonValue(json).filter(JsonNode::isObject)
                .filter(input -> input.size() == fields.size() && fields.stream().allMatch(input::has));
    }

    /** Preserve valid non-object values so callers can distinguish shape errors from malformed JSON. */
    static Optional<JsonNode> jsonValue(String json) {
        if (json == null || json.isBlank()) return Optional.empty();
        try {
            return Optional.ofNullable(STRICT_JSON.readTree(json));
        } catch (RuntimeException malformed) {
            return Optional.empty();
        }
    }

    static boolean nullableString(JsonNode value) {
        return value.isNull() || value.isString();
    }

    static String text(JsonNode value) {
        return value.isNull() ? null : value.asString();
    }
}
