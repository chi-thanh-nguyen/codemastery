package com.codemastery.modules.adaptive.listener;

import com.codemastery.modules.adaptive.application.listener.QuizSubmittedEventListener;
import com.codemastery.modules.adaptive.application.mastery.MasteryUpdateService;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.AnswerEvidence;
import java.lang.reflect.Method;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.transaction.event.TransactionalEventListener;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

class QuizSubmittedEventListenerTest {

    @Test
    void usesSinglePlainSynchronousEventListenerOnQuizSubmittedEvent() throws NoSuchMethodException {
        List<Method> listenerMethods = Arrays.stream(QuizSubmittedEventListener.class.getDeclaredMethods())
                .filter(method -> method.isAnnotationPresent(EventListener.class)
                        || method.isAnnotationPresent(TransactionalEventListener.class))
                .toList();

        assertEquals(1, listenerMethods.size());
        Method handler = QuizSubmittedEventListener.class.getDeclaredMethod("onQuizSubmitted", QuizSubmittedEvent.class);
        assertNotNull(handler.getAnnotation(EventListener.class));
        assertFalse(handler.isAnnotationPresent(Async.class));
        assertFalse(handler.isAnnotationPresent(TransactionalEventListener.class));
        assertFalse(QuizSubmittedEventListener.class.isAnnotationPresent(Async.class));
    }

    @Test
    void delegatesQuizSubmittedEventToMasteryUpdateService() {
        MasteryUpdateService masteryUpdateService = mock(MasteryUpdateService.class);
        QuizSubmittedEventListener listener = new QuizSubmittedEventListener(masteryUpdateService);
        QuizSubmittedEvent event = sampleEvent();

        listener.onQuizSubmitted(event);

        verify(masteryUpdateService).applySubmittedEvidence(event);
        verifyNoMoreInteractions(masteryUpdateService);
    }

    @Test
    void propagatesOrchestrationFailureSoPublisherTransactionRollsBack() {
        MasteryUpdateService masteryUpdateService = mock(MasteryUpdateService.class);
        QuizSubmittedEventListener listener = new QuizSubmittedEventListener(masteryUpdateService);
        QuizSubmittedEvent event = sampleEvent();
        IllegalStateException failure = new IllegalStateException("Simulated step failure");
        doThrow(failure).when(masteryUpdateService).applySubmittedEvidence(event);

        IllegalStateException thrown = assertThrows(IllegalStateException.class, () -> listener.onQuizSubmitted(event));

        assertSame(failure, thrown);
        verify(masteryUpdateService).applySubmittedEvidence(event);
    }

    private static QuizSubmittedEvent sampleEvent() {
        Instant startedAt = Instant.parse("2026-11-29T10:00:00Z");
        return new QuizSubmittedEvent(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                "practice",
                1,
                startedAt,
                startedAt.plusSeconds(600),
                startedAt.plusSeconds(120),
                List.of(new AnswerEvidence(UUID.randomUUID(), 1, UUID.randomUUID(), true)));
    }
}