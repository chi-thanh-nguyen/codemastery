package com.codemastery.modules.adaptive.api.controller;

import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.adaptive.api.dto.AdaptiveSettingsRequest;
import com.codemastery.modules.adaptive.api.dto.AdaptiveSettingsRequest.PolicyRequest;
import com.codemastery.modules.adaptive.api.dto.AdaptiveSettingsRequest.RationalRequest;
import com.codemastery.modules.adaptive.api.dto.AdaptiveSettingsResponse;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.Configuration;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.ConfigurationPreconditionFailed;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.IfNoneMatch;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.Policy;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.WritePreconditions;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold;
import com.codemastery.modules.course.application.service.CourseManagementService.ConfigurationBusy;
import com.codemastery.modules.course.application.service.CourseAccessService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.MethodParameter;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.util.MultiValueMap;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * AD08 / CT06.enablement REST bindings for {@code /api/courses/{courseId}/adaptive-settings}
 * (ADR005 §§8.1, 13.1, 15, 16.1).
 */
@RestController
@RequestMapping("/api/courses/{courseId}/adaptive-settings")
public class AdaptiveSettingsController {

    private static final Pattern UUID_TEXT = Pattern.compile(
            "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");

    private final AdaptiveSettingsService settings;
    private final CourseAccessService access;

    public AdaptiveSettingsController(AdaptiveSettingsService settings, CourseAccessService access) {
        this.settings = settings;
        this.access = access;
    }

    @GetMapping
    public ResponseEntity<AdaptiveSettingsResponse> read(
            @PathVariable String courseId,
            @RequestParam MultiValueMap<String, String> params) {
        noQuery(params);
        Configuration configuration = settings.read(id(courseId));
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .eTag(configuration.etag())
                .body(AdaptiveSettingsResponse.from(configuration));
    }

    @PutMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AdaptiveSettingsResponse> replace(
            @PathVariable String courseId,
            @RequestParam MultiValueMap<String, String> params,
            @RequestBody AdaptiveSettingsRequest body,
            HttpServletRequest request) {
        noQuery(params);
        UUID course = id(courseId);
        // CT03 admission precedes conditional syntax without validating stored policy.
        access.requireCourseOwnership(course);
        Policy policy = validateAndConvertPolicy(body);

        List<String> rawIfMatch = Collections.list(request.getHeaders(HttpHeaders.IF_MATCH));
        List<String> rawIfNoneMatch = Collections.list(request.getHeaders(HttpHeaders.IF_NONE_MATCH));

        Optional<IfNoneMatch> ifNoneMatch = parseIfNoneMatch(rawIfNoneMatch);
        if (rawIfMatch.isEmpty()) {
            throw new ErrorResponseException(HttpStatus.PRECONDITION_REQUIRED);
        }
        Set<String> ifMatchStrongTags = parseIfMatchStrongTags(rawIfMatch);

        Configuration updated;
        try {
            updated = settings.update(
                    course,
                    new WritePreconditions(ifMatchStrongTags, ifNoneMatch),
                    body.adaptiveEnabled(),
                    policy);
        } catch (ConfigurationPreconditionFailed failed) {
            throw new ErrorResponseException(HttpStatus.PRECONDITION_FAILED);
        } catch (ConfigurationBusy busy) {
            throw BusinessRuleException.withPublicDetail(HttpStatus.CONFLICT, "Course configuration is busy",
                    "Course configuration is busy. Reload settings before trying again.");
        }

        // ADR005 §15 (N1): successful transforming PUT MUST NOT emit ETag or Last-Modified.
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(AdaptiveSettingsResponse.from(updated));
    }

    private static Policy validateAndConvertPolicy(AdaptiveSettingsRequest body) {
        if (body == null || body.adaptiveEnabled() == null || body.policy() == null) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid adaptive settings request");
        }
        PolicyRequest policy = body.policy();
        if (policy.weak() == null || policy.mastered() == null || policy.minimumQuestionsPerSkill() == null) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid adaptive policy");
        }
        RationalThreshold weak = toRational(policy.weak(), "weak");
        RationalThreshold mastered = toRational(policy.mastered(), "mastered");
        try {
            return new Policy(weak, mastered, policy.minimumQuestionsPerSkill());
        } catch (IllegalArgumentException invalid) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, invalid.getMessage());
        }
    }

    private static RationalThreshold toRational(RationalRequest rational, String field) {
        if (rational.numerator() == null || rational.denominator() == null) {
            throw BusinessRuleException.invalidField(field);
        }
        try {
            return new RationalThreshold(rational.numerator(), rational.denominator());
        } catch (IllegalArgumentException invalid) {
            throw BusinessRuleException.invalidField(field);
        }
    }

    /**
     * Parses RFC 9110 If-Match: must be a non-empty list of valid entity-tags;
     * standalone wildcard {@code *} and empty/malformed headers are 400.
     * Weak entity-tags are syntactically valid and omitted from the returned strong set.
     */
    private static Set<String> parseIfMatchStrongTags(List<String> headerLines) {
        ParsedHeaderList parsed = parseEntityTagList(headerLines, false);
        if (parsed.any() || parsed.tags().isEmpty()) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid If-Match header");
        }
        Set<String> strong = new LinkedHashSet<>();
        for (ParsedEntityTag tag : parsed.tags()) {
            if (!tag.weak()) {
                strong.add(tag.quotedOpaqueTag());
            }
        }
        return Set.copyOf(strong);
    }

    /**
     * Parses optional RFC 9110 If-None-Match: standalone {@code *}, or an RFC 9110 list
     * of entity-tags (including empty elements). Mixed wildcard/list or malformed syntax is 400.
     */
    private static Optional<IfNoneMatch> parseIfNoneMatch(List<String> headerLines) {
        if (headerLines.isEmpty()) {
            return Optional.empty();
        }
        ParsedHeaderList parsed = parseEntityTagList(headerLines, true);
        if (parsed.any()) {
            return Optional.of(new IfNoneMatch(true, Set.of()));
        }
        Set<String> normalized = new LinkedHashSet<>(parsed.tags().size());
        for (ParsedEntityTag tag : parsed.tags()) {
            normalized.add(tag.quotedOpaqueTag());
        }
        return Optional.of(new IfNoneMatch(false, normalized));
    }

    private static ParsedHeaderList parseEntityTagList(List<String> headerLines, boolean allowWildcard) {
        Set<ParsedEntityTag> tags = new LinkedHashSet<>();
        int wildcardCount = 0;
        boolean sawEmptyListElement = false;
        boolean sawNonEmptySegment = false;

        for (String line : headerLines) {
            if (line == null) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Malformed entity-tag header");
            }
            int i = 0;
            int len = line.length();
            boolean expectElement = true;

            while (i <= len) {
                while (i < len && isOws(line.charAt(i))) {
                    i++;
                }
                if (i == len) {
                    if (expectElement) {
                        sawEmptyListElement = true;
                    }
                    break;
                }
                if (line.charAt(i) == ',') {
                    sawEmptyListElement = true;
                    i++;
                    expectElement = true;
                    continue;
                }
                if (!expectElement) {
                    throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Malformed entity-tag list");
                }
                sawNonEmptySegment = true;

                if (line.charAt(i) == '*') {
                    wildcardCount++;
                    i++;
                } else {
                    boolean weak = false;
                    if (i + 1 < len && line.charAt(i) == 'W' && line.charAt(i + 1) == '/') {
                        weak = true;
                        i += 2;
                    }
                    if (i >= len || line.charAt(i) != '"') {
                        throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Malformed entity-tag");
                    }
                    int start = i;
                    i++;
                    while (i < len && line.charAt(i) != '"') {
                        if (!isEtagc(line.charAt(i))) {
                            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Malformed entity-tag character");
                        }
                        i++;
                    }
                    if (i >= len || line.charAt(i) != '"') {
                        throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Unterminated entity-tag");
                    }
                    i++;
                    String quotedOpaque = line.substring(start, i);
                    tags.add(new ParsedEntityTag(weak, quotedOpaque));
                }

                while (i < len && isOws(line.charAt(i))) {
                    i++;
                }
                if (i < len) {
                    if (line.charAt(i) == ',') {
                        i++;
                        expectElement = true;
                    } else {
                        throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Malformed entity-tag separator");
                    }
                } else {
                    expectElement = false;
                }
            }
        }

        if (wildcardCount > 0) {
            if (wildcardCount != 1 || !allowWildcard || !tags.isEmpty() || sawEmptyListElement) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid wildcard entity-tag header");
            }
            return new ParsedHeaderList(true, Set.of());
        }
        if (!sawNonEmptySegment && !allowWildcard) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Empty If-Match header");
        }
        return new ParsedHeaderList(false, tags);
    }

    private static boolean isOws(char c) {
        return c == ' ' || c == '\t';
    }

    private static boolean isEtagc(char c) {
        return c == 0x21 || (c >= 0x23 && c <= 0x7E) || (c >= 0x80 && c <= 0xFF);
    }

    private static UUID id(String value) {
        if (value == null || !UUID_TEXT.matcher(value).matches()) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid path parameter");
        }
        return UUID.fromString(value);
    }

    private static void noQuery(MultiValueMap<String, String> params) {
        if (!params.isEmpty()) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
        }
    }

    private record ParsedEntityTag(boolean weak, String quotedOpaqueTag) {}

    private record ParsedHeaderList(boolean any, Set<ParsedEntityTag> tags) {}

    /**
     * Enforces {@code Cache-Control: no-store} on all adaptive-settings responses (including MVC
     * error responses) and guarantees N1's validator absence on PUT responses.
     */
    @ControllerAdvice
    public static class AdaptiveSettingsResponseAdvice implements ResponseBodyAdvice<Object> {

        private static final Pattern PATH = Pattern.compile("/api/courses/[^/]+/adaptive-settings");

        @Override
        public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType) {
            return true;
        }

        @Override
        public Object beforeBodyWrite(
                Object body,
                MethodParameter returnType,
                MediaType contentType,
                Class<? extends HttpMessageConverter<?>> converterType,
                ServerHttpRequest request,
                ServerHttpResponse response) {
            if (PATH.matcher(request.getURI().getPath()).matches()) {
                response.getHeaders().setCacheControl("no-store");
                if (HttpMethod.PUT.equals(request.getMethod())) {
                    response.getHeaders().remove(HttpHeaders.ETAG);
                    response.getHeaders().remove(HttpHeaders.LAST_MODIFIED);
                }
            }
            return body;
        }
    }
}
