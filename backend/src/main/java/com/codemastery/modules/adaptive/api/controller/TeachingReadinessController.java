package com.codemastery.modules.adaptive.api.controller;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.api.QueryParameters;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService;
import com.codemastery.modules.adaptive.application.mastery.AdaptiveSettingsService.Readiness;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me/teaching/readiness")
public class TeachingReadinessController {
    private final AdaptiveSettingsService service;

    public TeachingReadinessController(AdaptiveSettingsService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<PageResponse<Readiness>> read(@RequestParam MultiValueMap<String, String> params) {
        QueryParameters.allowOnly(params, "page", "size");
        var page = QueryParameters.page(params, 5);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.teachingReadiness(page.page(), page.size()));
    }
}
