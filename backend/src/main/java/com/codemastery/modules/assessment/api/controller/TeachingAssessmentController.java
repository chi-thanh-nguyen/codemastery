package com.codemastery.modules.assessment.api.controller;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.api.QueryParameters;
import com.codemastery.modules.assessment.application.service.AssignmentService;
import com.codemastery.modules.assessment.domain.repository.AssignmentRepository.AttentionCount;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me/teaching/grading")
public class TeachingAssessmentController {
    private final AssignmentService service;

    public TeachingAssessmentController(AssignmentService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<PageResponse<AttentionCount>> read(@RequestParam MultiValueMap<String, String> params) {
        QueryParameters.allowOnly(params, "page", "size");
        var page = QueryParameters.page(params, 5);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.teachingAttention(page.page(), page.size()));
    }
}
