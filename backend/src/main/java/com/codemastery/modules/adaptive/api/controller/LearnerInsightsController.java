package com.codemastery.modules.adaptive.api.controller;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.adaptive.api.dto.LearnerInsightResponses.CourseLearner;
import com.codemastery.modules.adaptive.api.dto.LearnerInsightResponses.LearnerAttempt;
import com.codemastery.modules.adaptive.api.dto.LearnerInsightResponses.RecommendationEntry;
import com.codemastery.modules.adaptive.api.dto.MasteryResponses.MasteryMap;
import com.codemastery.modules.adaptive.application.mastery.LearnerInsightsService;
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

import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Owning-Instructor learner insights REST bindings (OpenAPI {@code b6ListCourseLearners},
 * {@code b6ReadCourseLearner}, {@code b6ReadLearnerMasteryMap},
 * {@code b6ListLearnerRecommendations}, {@code b6ListLearnerAttempts}; ADR011 §§13–15).
 */
@RestController
public class LearnerInsightsController {

    private static final Pattern UUID_TEXT = Pattern.compile(
            "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");

    private final LearnerInsightsService insights;
    private final MasteryQueryService masteryQuery;

    public LearnerInsightsController(LearnerInsightsService insights, MasteryQueryService masteryQuery) {
        this.insights = Objects.requireNonNull(insights, "insights");
        this.masteryQuery = Objects.requireNonNull(masteryQuery, "masteryQuery");
    }

    @GetMapping("/api/instructor/courses/{courseId}/learners")
    public ResponseEntity<PageResponse<CourseLearner>> listCourseLearners(
            @PathVariable String courseId,
            @RequestParam MultiValueMap<String, String> params) {
        UUID course = id(courseId);
        PageParams paging = parsePaging(params);
        var result = insights.listLearners(course, paging.page(), paging.size());
        List<CourseLearner> content = result.content().stream().map(CourseLearner::from).toList();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new PageResponse<>(content, result.page(), result.size(), result.totalElements(), result.totalPages()));
    }

    @GetMapping("/api/instructor/courses/{courseId}/learners/{learnerId}")
    public ResponseEntity<CourseLearner> readCourseLearner(
            @PathVariable String courseId,
            @PathVariable String learnerId,
            @RequestParam MultiValueMap<String, String> params) {
        requireNoQuery(params);
        UUID course = id(courseId);
        UUID learner = id(learnerId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(CourseLearner.from(insights.readLearner(course, learner)));
    }

    @GetMapping("/api/instructor/courses/{courseId}/learners/{learnerId}/mastery-map")
    public ResponseEntity<MasteryMap> readLearnerMasteryMap(
            @PathVariable String courseId,
            @PathVariable String learnerId,
            @RequestParam MultiValueMap<String, String> params) {
        requireNoQuery(params);
        UUID course = id(courseId);
        UUID learner = id(learnerId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(MasteryMap.from(masteryQuery.readOwnedMasteryMap(course, learner)));
    }

    @GetMapping("/api/instructor/courses/{courseId}/learners/{learnerId}/recommendations")
    public ResponseEntity<PageResponse<RecommendationEntry>> listLearnerRecommendations(
            @PathVariable String courseId,
            @PathVariable String learnerId,
            @RequestParam MultiValueMap<String, String> params) {
        UUID course = id(courseId);
        UUID learner = id(learnerId);
        PageParams paging = parsePaging(params);
        var result = insights.listLearnerRecommendations(course, learner, paging.page(), paging.size());
        List<RecommendationEntry> content = result.content().stream().map(RecommendationEntry::from).toList();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new PageResponse<>(content, result.page(), result.size(), result.totalElements(), result.totalPages()));
    }

    @GetMapping("/api/instructor/courses/{courseId}/learners/{learnerId}/attempts")
    public ResponseEntity<PageResponse<LearnerAttempt>> listLearnerAttempts(
            @PathVariable String courseId,
            @PathVariable String learnerId,
            @RequestParam MultiValueMap<String, String> params) {
        UUID course = id(courseId);
        UUID learner = id(learnerId);
        PageParams paging = parsePaging(params);
        var result = insights.listLearnerAttempts(course, learner, paging.page(), paging.size());
        List<LearnerAttempt> content = result.content().stream().map(LearnerAttempt::from).toList();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new PageResponse<>(content, result.page(), result.size(), result.totalElements(), result.totalPages()));
    }

    private static void requireNoQuery(MultiValueMap<String, String> params) {
        if (!params.isEmpty()) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
        }
    }

    private static PageParams parsePaging(MultiValueMap<String, String> params) {
        for (String key : params.keySet()) {
            if (!"page".equals(key) && !"size".equals(key)) {
                throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
            }
        }
        int page = parsePageParam(params, "page", PageResponse.DEFAULT_PAGE);
        int size = parsePageParam(params, "size", PageResponse.DEFAULT_SIZE);
        PageResponse.validateRequest(page, size);
        return new PageParams(page, size);
    }

    private static int parsePageParam(MultiValueMap<String, String> params, String name, int defaultValue) {
        List<String> values = params.get(name);
        if (values == null || values.isEmpty()) {
            return defaultValue;
        }
        if (values.size() != 1) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
        }
        String raw = values.getFirst();
        if (raw == null || !raw.matches("0|[1-9][0-9]*")) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
        }
        try {
            return Integer.parseInt(raw);
        } catch (NumberFormatException ex) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
        }
    }

    private static UUID id(String value) {
        if (value == null || !UUID_TEXT.matcher(value).matches()) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid path parameter");
        }
        return UUID.fromString(value);
    }

    private record PageParams(int page, int size) {}

    /** Ensures {@code Cache-Control: no-store} on MVC error responses for Instructor Insights endpoints. */
    @ControllerAdvice
    public static class LearnerInsightsCacheAdvice implements ResponseBodyAdvice<Object> {

        private static final Pattern PATH = Pattern.compile(
                "/api/instructor/courses/[^/]+/learners(?:/[^/]+(?:/(?:mastery-map|recommendations|attempts))?)?");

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