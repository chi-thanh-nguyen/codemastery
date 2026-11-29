package com.codemastery.modules.admin.api.controller;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.admin.api.dto.AdminRequests;
import com.codemastery.modules.admin.api.dto.AdminRequests.ModerationReportSearch;
import com.codemastery.modules.admin.api.dto.AdminResponses.ModerationDecision;
import com.codemastery.modules.admin.api.dto.AdminResponses.ModerationReport;
import com.codemastery.modules.admin.application.service.ContentModerationService;
import com.codemastery.modules.admin.application.service.ContentModerationService.ModerationReportItem;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Objects;
import java.util.UUID;

/**
 * CT32.rest Administrator moderation operations (ADR012 section 11.3). Administrator only: the role is decided by
 * {@link ContentModerationService} after malformed path, query and media-type errors (stage 2). The decision body is
 * consumed and parsed only after the report lookup (stage 4 after stage 3), as in ADR012 section 12. Responses
 * are {@code no-store}.
 */
@RestController
@RequestMapping("/api/admin/content-reports")
public class AdminContentReportController {

    private final ContentModerationService moderation;

    public AdminContentReportController(ContentModerationService moderation) {
        this.moderation = Objects.requireNonNull(moderation);
    }

    @GetMapping
    public ResponseEntity<PageResponse<ModerationReport>> list(@RequestParam MultiValueMap<String, String> params) {
        ModerationReportSearch search = ModerationReportSearch.parse(params);
        PageResponse<ModerationReportItem> result = moderation.list(search.status(), search.page(), search.size());
        return noStore(new PageResponse<>(result.content().stream().map(ModerationReport::from).toList(),
                result.page(), result.size(), result.totalElements()));
    }

    @PutMapping(path = "/{reportId}/decision", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ModerationDecision> decide(@PathVariable("reportId") String reportIdText,
            @RequestHeader(value = "Content-Type", required = false) String contentType,
            @RequestParam MultiValueMap<String, String> params, HttpServletRequest request)
            throws org.springframework.web.HttpMediaTypeNotSupportedException {
        AdminRequests.requireCourseJson(contentType);
        UUID reportId = AdminRequests.reportId(reportIdText);
        if (!params.isEmpty()) throw new BusinessRuleException("Invalid query");
        return noStore(ModerationDecision.from(moderation.decide(reportId,
                () -> AdminRequests.readModerationDecision(request).requireKnown().decision())));
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
