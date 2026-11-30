package com.codemastery.modules.adaptive.application.listener;

import com.codemastery.modules.adaptive.application.mastery.MasteryUpdateService;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent;
import java.util.Objects;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Synchronous in-transaction subscriber of {@link QuizSubmittedEvent} (CT08.execution, ADR011 §4).
 *
 * <p>Runs on the publisher's thread inside the guarded Assessment submission transaction; any
 * failure propagates out of {@code publishEvent} so the quiz result, mastery, progress and
 * recommendations commit or roll back as one atomic unit (ADR011 §5).
 */
@Component
public class QuizSubmittedEventListener {

    private final MasteryUpdateService masteryUpdateService;

    public QuizSubmittedEventListener(MasteryUpdateService masteryUpdateService) {
        this.masteryUpdateService = Objects.requireNonNull(masteryUpdateService, "masteryUpdateService");
    }

    @EventListener
    public void onQuizSubmitted(QuizSubmittedEvent event) {
        masteryUpdateService.applySubmittedEvidence(event);
    }
}