package com.codemastery.modules.assessment.application.service;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.assessment.domain.repository.LearnerActivityRepository;
import com.codemastery.modules.assessment.domain.repository.LearnerActivityRepository.Row;
import com.codemastery.modules.auth.application.service.UserAccountService;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** CT16-UP-NEXT-RESOURCES: count and page share one read-only REPEATABLE READ snapshot. */
@Service
public class LearnerActivityService {
    private final LearnerActivityRepository rows;
    private final UserAccountService accounts;

    public LearnerActivityService(LearnerActivityRepository rows, UserAccountService accounts) {
        this.rows = rows;
        this.accounts = accounts;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<Row> deadlines(UUID courseId, int page, int size) {
        return read(page, size, (learner, request) -> rows.deadlines(learner, courseId, request));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<Row> results(UUID courseId, int page, int size) {
        return read(page, size, (learner, request) -> rows.results(learner, courseId, request));
    }

    private PageResponse<Row> read(int page, int size, Source source) {
        PageResponse.validateRequest(page, size);
        var actor = accounts.requireCurrentIdentity();
        if (actor.role() != UserAccountService.IdentityRole.LEARNER) {
            throw new BusinessRuleException(HttpStatus.FORBIDDEN, "Learner role required");
        }
        return PageResponse.from(source.read(actor.userId(), PageRequest.of(page, size)));
    }

    @FunctionalInterface
    private interface Source {
        Page<Row> read(UUID learnerId, Pageable page);
    }
}
