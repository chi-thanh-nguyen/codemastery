package com.codemastery.modules.adaptive.api.controller;

import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.adaptive.api.dto.MasteryResponses.AdaptiveGuidance;
import com.codemastery.modules.adaptive.api.dto.MasteryResponses.MasteryMap;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService;
import org.springframework.core.MethodParameter;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Self-Learner Mastery Map and Adaptive Guidance REST bindings (OpenAPI {@code b6ReadMasteryMap},
 * {@code b6ReadAdaptiveGuidance}; ADR011 §§13, 15).
 */
@RestController
public class MasteryController {

    private static final Pattern UUID_TEXT = Pattern.compile(
            "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");

    private final MasteryQueryService masteryQuery;

    public MasteryController(MasteryQueryService masteryQuery) {
        this.masteryQuery = Objects.requireNonNull(masteryQuery, "masteryQuery");
    }

    @GetMapping("/api/courses/{courseId}/mastery-map")
    public ResponseEntity<MasteryMap> masteryMap(
            @PathVariable String courseId,
            @RequestParam MultiValueMap<String, String> params) {
        if (!params.isEmpty()) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
        }
        UUID course = id(courseId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(MasteryMap.from(masteryQuery.readMasteryMap(course)));
    }

    @GetMapping("/api/courses/{courseId}/adaptive-guidance")
    public ResponseEntity<AdaptiveGuidance> adaptiveGuidance(
            @PathVariable String courseId,
            @RequestParam MultiValueMap<String, String> params) {
        if (!params.isEmpty()) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
        }
        UUID course = id(courseId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(AdaptiveGuidance.from(masteryQuery.readAdaptiveGuidance(course)));
    }

    private static UUID id(String value) {
        if (value == null || !UUID_TEXT.matcher(value).matches()) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid path parameter");
        }
        return UUID.fromString(value);
    }

    /** Ensures {@code Cache-Control: no-store} on MVC error responses for Mastery endpoints. */
    @ControllerAdvice
    public static class MasteryCacheAdvice implements ResponseBodyAdvice<Object> {

        private static final Pattern PATH = Pattern.compile(
                "/api/courses/[^/]+/(mastery-map|adaptive-guidance)");

        @Override
        public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType) {
            return true;
        }

        @Override
        public Object beforeBodyWrite(Object body, MethodParameter returnType, MediaType contentType,
                Class<? extends HttpMessageConverter<?>> converterType, ServerHttpRequest request,
                ServerHttpResponse response) {
            if (PATH.matcher(request.getURI().getPath()).matches()) {
                response.getHeaders().setCacheControl("no-store");
            }
            return body;
        }
    }
}