package com.codemastery.modules.admin.api.controller;

import com.codemastery.common.api.PageResponse;
import com.codemastery.modules.admin.api.dto.AdminRequests;
import com.codemastery.modules.admin.api.dto.AdminRequests.AuditLogSearch;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.admin.api.dto.ReportingResponses.AuditLogEntry;
import com.codemastery.modules.admin.api.dto.ReportingResponses.CourseMetricsDetail;
import com.codemastery.modules.admin.api.dto.ReportingResponses.CourseMetricsEntry;
import com.codemastery.modules.admin.application.reporting.PlatformMetricsService;
import com.codemastery.modules.admin.application.reporting.PlatformMetricsService.CourseMetricsView;
import com.codemastery.modules.admin.application.service.AuditLogService;
import com.codemastery.modules.admin.application.service.AuditLogService.AuditLogView;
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
import java.util.Set;
import java.util.UUID;

@RestController
public class AdminReportingController {

    private static final String AUDIT_LOGS_PATH = "/api/admin/audit-logs";
    private static final String METRICS_PATH = "/api/admin/metrics/courses";
    private static final Set<String> METRICS_PARAMETERS = Set.of("page", "size");

    private final AuditLogService auditLogs;
    private final PlatformMetricsService metrics;

    public AdminReportingController(AuditLogService auditLogs, PlatformMetricsService metrics) {
        this.auditLogs = auditLogs;
        this.metrics = metrics;
    }

    /**
     * CT31.read, ADR012 section 12 stage order: SecurityConfig requires authentication (401), the query
     * is parsed here and validated by AuditLogService (400), which then requires an Administrator (403)
     * before any lookup.
     */
    @GetMapping(AUDIT_LOGS_PATH)
    public ResponseEntity<PageResponse<AuditLogEntry>> listAuditLogs(
            @RequestParam MultiValueMap<String, String> params) {
        AuditLogSearch search = AuditLogSearch.parse(params);
        PageResponse<AuditLogView> page = auditLogs.search(
                search.actorId(), search.action(), search.targetType(), search.targetReference(),
                search.occurredFrom(), search.occurredTo(), search.page(), search.size());
        List<AuditLogEntry> entries = page.content().stream()
                .map(view -> new AuditLogEntry(view.id(), view.actorId(), view.actorDisplayName(), view.action(),
                        view.targetType(), view.targetReference(), view.occurredAt()))
                .toList();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new PageResponse<>(entries, page.page(), page.size(), page.totalElements(), page.totalPages()));
    }

    /**
     * CT13.rest per-Course metrics. ADR012 section 12 stage order: SecurityConfig requires authentication (401),
     * the query is parsed here (400), PlatformMetricsService validates the paging (400) and then requires an
     * Administrator (403) before any read.
     */
    @GetMapping(METRICS_PATH)
    public ResponseEntity<PageResponse<CourseMetricsEntry>> listCourseMetrics(
            @RequestParam MultiValueMap<String, String> params) {
        if (!METRICS_PARAMETERS.containsAll(params.keySet())
                || params.values().stream().anyMatch(values -> values.size() != 1)) {
            throw invalidQuery();
        }
        PageResponse<CourseMetricsView> page = metrics.listCourseMetrics(
                integer(params.getFirst("page")), integer(params.getFirst("size")));
        List<CourseMetricsEntry> entries = page.content().stream().map(CourseMetricsEntry::from).toList();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new PageResponse<>(entries, page.page(), page.size(), page.totalElements(), page.totalPages()));
    }

    /** CT13.rest one Course (hidden or published): 404 when it does not exist, after the role decision (403). */
    @GetMapping(METRICS_PATH + "/{courseId}")
    public ResponseEntity<CourseMetricsDetail> readCourseMetrics(@PathVariable("courseId") String courseId,
            @RequestParam MultiValueMap<String, String> params) {
        if (!params.isEmpty()) {
            throw invalidQuery();
        }
        UUID id = AdminRequests.courseId(courseId);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(CourseMetricsDetail.from(metrics.readCourseMetrics(id)));
    }

    private static Integer integer(String value) {
        if (value == null) {
            return null;
        }
        if (!value.matches("[0-9]+")) {
            throw invalidQuery();
        }
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException exception) {
            throw invalidQuery();
        }
    }

    private static BusinessRuleException invalidQuery() {
        return new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid query");
    }

    /** Admin owns the cache policy for these private responses (audit log, metrics), including MVC error advice. */
    @ControllerAdvice
    public static class AuditLogCacheAdvice implements ResponseBodyAdvice<Object> {
        @Override
        public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType) {
            return true;
        }

        @Override
        public Object beforeBodyWrite(Object body, MethodParameter returnType, MediaType contentType,
                Class<? extends HttpMessageConverter<?>> converterType, ServerHttpRequest request,
                ServerHttpResponse response) {
            String path = request.getURI().getPath();
            if (AUDIT_LOGS_PATH.equals(path) || METRICS_PATH.equals(path) || path.startsWith(METRICS_PATH + "/")) {
                response.getHeaders().setCacheControl("no-store");
            }
            return body;
        }
    }
}
