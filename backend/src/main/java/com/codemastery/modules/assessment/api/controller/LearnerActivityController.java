package com.codemastery.modules.assessment.api.controller;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.api.QueryParameters;
import com.codemastery.modules.assessment.application.service.LearnerActivityService;
import com.codemastery.modules.assessment.domain.repository.LearnerActivityRepository.Row;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me/up-next")
public class LearnerActivityController {
    static final int DEFAULT_SIZE = 3;

    private final LearnerActivityService service;

    public LearnerActivityController(LearnerActivityService service) {
        this.service = service;
    }

    @GetMapping("/deadlines")
    public ResponseEntity<PageResponse<Row>> deadlines(@RequestParam MultiValueMap<String, String> params) {
        QueryParameters.allowOnly(params, "page", "size", "courseId");
        var page = QueryParameters.page(params, DEFAULT_SIZE);
        return noStore(service.deadlines(QueryParameters.optionalUuid(params, "courseId"), page.page(), page.size()));
    }

    @GetMapping("/results")
    public ResponseEntity<PageResponse<Row>> results(@RequestParam MultiValueMap<String, String> params) {
        QueryParameters.allowOnly(params, "page", "size", "courseId");
        var page = QueryParameters.page(params, DEFAULT_SIZE);
        return noStore(service.results(QueryParameters.optionalUuid(params, "courseId"), page.page(), page.size()));
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
