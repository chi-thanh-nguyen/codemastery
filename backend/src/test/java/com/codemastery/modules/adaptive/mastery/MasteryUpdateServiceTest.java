package com.codemastery.modules.adaptive.mastery;

import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.DecisionContext;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionService;
import com.codemastery.modules.adaptive.application.mastery.MasteryUpdateService;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationService;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationService.ExecutionHistory;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision.Recommendation;
import com.codemastery.modules.adaptive.domain.model.LessonSkill;
import com.codemastery.modules.adaptive.domain.model.MasteryState;
import com.codemastery.modules.adaptive.domain.model.RecommendationType;
import com.codemastery.modules.adaptive.domain.model.Skill;
import com.codemastery.modules.adaptive.domain.model.SkillPrerequisite;
import com.codemastery.modules.adaptive.domain.repository.LearnerSkillMasteryRepository;
import com.codemastery.modules.adaptive.domain.repository.SkillRepository;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.AnswerEvidence;
import com.codemastery.modules.assessment.application.service.AttemptService;
import com.codemastery.modules.assessment.application.service.AttemptService.LatestSkillEvidence;
import com.codemastery.modules.assessment.application.service.AttemptService.SkillEvidence;
import com.codemastery.modules.assessment.application.service.QuestionBankService;
import com.codemastery.modules.assessment.application.service.QuestionBankService.CoverageSnapshot;
import com.codemastery.modules.course.application.service.LessonProgressService;
import com.codemastery.modules.course.application.service.LessonProgressService.LearnerCourseState;
import com.codemastery.modules.course.application.service.LessonProgressService.LessonState;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.codemastery.modules.adaptive.domain.model.PathRecommendation;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.when;

class MasteryUpdateServiceTest {

    private static final UUID COURSE_ID = UUID.fromString("00000000-0000-4000-8000-000000000001");
    private static final UUID LEARNER_ID = UUID.fromString("00000000-0000-4000-8000-000000000002");
    private static final UUID ENROLLMENT_ID = UUID.fromString("00000000-0000-4000-8000-000000000003");
    private static final UUID CHAPTER_ID = UUID.fromString("00000000-0000-4000-8000-000000000004");
    private static final UUID QUIZ_ID = UUID.fromString("00000000-0000-4000-8000-000000000005");
    private static final UUID ATTEMPT_ID = UUID.fromString("00000000-0000-4000-8000-000000000006");

    private static final UUID S1 = UUID.fromString("00000000-0000-4000-8000-000000000011");
    private static final UUID S2 = UUID.fromString("00000000-0000-4000-8000-000000000012");
    private static final UUID S3 = UUID.fromString("00000000-0000-4000-8000-000000000013");
    private static final UUID L1 = UUID.fromString("00000000-0000-4000-8000-000000000021");
    private static final UUID L2 = UUID.fromString("00000000-0000-4000-8000-000000000022");
    private static final UUID L3 = UUID.fromString("00000000-0000-4000-8000-000000000023");

    private static final Instant T0 = Instant.parse("2026-11-29T10:00:00Z");

    private final LessonProgressService lessonProgress = mock(LessonProgressService.class);
    private final SkillRepository skills = mock(SkillRepository.class);
    private final AttemptService attempts = mock(AttemptService.class);
    private final LearnerSkillMasteryRepository masteries = mock(LearnerSkillMasteryRepository.class);
    private final QuestionBankService questionBank = mock(QuestionBankService.class);
    private final RecommendationService recommendations = mock(RecommendationService.class);
    private final AdaptiveDecisionService decisionService = mock(AdaptiveDecisionService.class);

    private final MasteryUpdateService service = new MasteryUpdateService(
            lessonProgress,
            skills,
            attempts,
            masteries,
            questionBank,
            recommendations,
            decisionService);

    @BeforeEach
    void setUpExecutionTx() {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        TransactionSynchronizationManager.setCurrentTransactionReadOnly(false);
        TransactionSynchronizationManager.setCurrentTransactionIsolationLevel(
                TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    @AfterEach
    void clearTxAndMdc() {
        TransactionSynchronizationManager.clear();
        MDC.clear();
    }

    @Test
    void refusesNullEventAndIncompatibleTransactionsBeforeAnyRead() {
        assertThrows(IllegalArgumentException.class, () -> service.applySubmittedEvidence(null));

        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        TransactionSynchronizationManager.clear();
        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event));

        TransactionSynchronizationManager.setActualTransactionActive(true);
        TransactionSynchronizationManager.setCurrentTransactionReadOnly(true);
        TransactionSynchronizationManager.setCurrentTransactionIsolationLevel(
                TransactionDefinition.ISOLATION_READ_COMMITTED);
        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event));

        TransactionSynchronizationManager.setCurrentTransactionReadOnly(false);
        TransactionSynchronizationManager.setCurrentTransactionIsolationLevel(
                TransactionDefinition.ISOLATION_REPEATABLE_READ);
        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event));

        verifyNoInteractions(lessonProgress, skills, attempts, masteries, questionBank, recommendations, decisionService);
    }

    @Test
    void unconfiguredCourseWithNullSettingsHasNoAdaptiveEffect() {
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID))
                .thenReturn(new LearnerCourseState(COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", false, null, lessons()));

        service.applySubmittedEvidence(event);

        verify(lessonProgress).readExecutionState(COURSE_ID, LEARNER_ID);
        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
        verifyNoInteractions(skills, attempts, masteries, questionBank, recommendations, decisionService);
    }

    @Test
    void rejectsMalformedStoredPolicyBeforeReadingSkillsOrEvidence() {
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        Map<String, Object> badPolicy = Map.of(
                "weak", Map.of("numerator", 4, "denominator", 5),
                "mastered", Map.of("numerator", 1, "denominator", 2),
                "minimumQuestionsPerSkill", 2);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID))
                .thenReturn(new LearnerCourseState(COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", true, badPolicy, lessons()));

        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event));

        verifyNoInteractions(skills, attempts, masteries, questionBank, recommendations, decisionService);
    }

    @Test
    void rejectsForeignEventSkillBeforeReadingEvidenceOrWritingMastery() {
        UUID foreignSkill = UUID.randomUUID();
        QuizSubmittedEvent event = eventFor(List.of(S1, foreignSkill), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID))
                .thenReturn(new LearnerCourseState(COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", true, validPolicy(), lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());

        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event));

        verifyNoInteractions(attempts, masteries, questionBank, recommendations, decisionService);
    }

    @ParameterizedTest
    @ValueSource(strings = {"disabled", "left", "none"})
    void disabledOrNonJoinedMembershipUpdatesAssessedMasteryOnlyWithoutReadinessOrRouting(String mode) {
        QuizSubmittedEvent event = eventFor(List.of(S1, S2), false);
        String membership = mode.equals("disabled") ? "active" : mode;
        UUID enrollmentId = mode.equals("none") ? null : ENROLLMENT_ID;
        boolean adaptiveEnabled = !mode.equals("disabled");

        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID))
                .thenReturn(new LearnerCourseState(COURSE_ID, LEARNER_ID, enrollmentId, membership, adaptiveEnabled, validPolicy(), lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1, S2)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(
                        S1, evidence(S1, 5, 5),
                        S2, evidence(S2, 1, 5))));

        service.applySubmittedEvidence(event);

        verify(masteries).storeState(LEARNER_ID, S1, MasteryState.MASTERED);
        verify(masteries).storeState(LEARNER_ID, S2, MasteryState.WEAK);
        verify(masteries, never()).storeState(eq(LEARNER_ID), eq(S3), any());
        verify(skills, never()).findPrerequisites(any());
        verify(skills, never()).findMappingsForSkills(any());
        verify(lessonProgress, never()).requireExecutionMappedLessonsInCourse(any(), any());
        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
        verifyNoInteractions(questionBank, recommendations, decisionService);
    }

    @Test
    void insufficientCoverageUpdatesAssessedMasteryOnlyWithoutProgressOrRecommendations() {
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID))
                .thenReturn(new LearnerCourseState(COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", true, validPolicy(), lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, evidence(S1, 3, 5))));
        when(skills.findPrerequisites(COURSE_ID)).thenReturn(threePrerequisites());
        when(skills.findMappingsForSkills(Set.of(S1, S2, S3))).thenReturn(threeMappings());
        when(questionBank.readCoverageForExecution(COURSE_ID, Set.of(S1, S2, S3)))
                .thenReturn(new CoverageSnapshot(COURSE_ID, Map.of(S1, 2L, S2, 1L, S3, 2L)));

        service.applySubmittedEvidence(event);

        verify(masteries).storeState(LEARNER_ID, S1, MasteryState.LEARNING);
        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
        verifyNoInteractions(recommendations, decisionService);
    }

    @Test
    void readyCourseAppliesTestOutSkipsAndRecordsRecommendationsInExactLockOrder() {
        // B6-R01: S1 & S2 Mastered, S3 Unknown -> test-out L1 & L2, continue L3.
        QuizSubmittedEvent event = eventFor(List.of(S1, S2), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID))
                .thenReturn(new LearnerCourseState(COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", true, validPolicy(), lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1, S2)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(
                        S1, evidence(S1, 4, 5),
                        S2, evidence(S2, 5, 5))));
        when(skills.findPrerequisites(COURSE_ID)).thenReturn(threePrerequisites());
        when(skills.findMappingsForSkills(Set.of(S1, S2, S3))).thenReturn(threeMappings());
        when(questionBank.readCoverageForExecution(COURSE_ID, Set.of(S1, S2, S3)))
                .thenReturn(new CoverageSnapshot(COURSE_ID, Map.of(S1, 2L, S2, 2L, S3, 2L)));
        when(masteries.findStates(LEARNER_ID, Set.of(S1, S2, S3)))
                .thenReturn(Map.of(S1, MasteryState.MASTERED, S2, MasteryState.MASTERED));
        ExecutionHistory history = new ExecutionHistory(Optional.empty(), Optional.empty());
        when(recommendations.readExecutionHistory(COURSE_ID, LEARNER_ID)).thenReturn(history);

        service.applySubmittedEvidence(event);

        ArgumentCaptor<AdaptiveDecision> decisionCaptor = ArgumentCaptor.forClass(AdaptiveDecision.class);
        ArgumentCaptor<DecisionContext> contextCaptor = ArgumentCaptor.forClass(DecisionContext.class);

        InOrder order = inOrder(lessonProgress, attempts, masteries, questionBank, recommendations, decisionService);
        order.verify(lessonProgress).readExecutionState(COURSE_ID, LEARNER_ID);
        order.verify(attempts).readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1, S2));
        order.verify(masteries).storeState(LEARNER_ID, S1, MasteryState.MASTERED);
        order.verify(masteries).storeState(LEARNER_ID, S2, MasteryState.MASTERED);
        order.verify(lessonProgress).requireExecutionMappedLessonsInCourse(COURSE_ID, Set.of(L1, L2, L3));
        order.verify(questionBank).readCoverageForExecution(COURSE_ID, Set.of(S1, S2, S3));
        order.verify(masteries).findStates(LEARNER_ID, Set.of(S1, S2, S3));
        order.verify(lessonProgress).applyMasterySkips(COURSE_ID, LEARNER_ID, Set.of(L1, L2));
        order.verify(recommendations).readExecutionHistory(COURSE_ID, LEARNER_ID);
        order.verify(decisionService).recordAndPublish(
                contextCaptor.capture(),
                eq(ENROLLMENT_ID),
                decisionCaptor.capture(),
                eq(Optional.empty()),
                eq(Optional.empty()));

        AdaptiveDecision decision = decisionCaptor.getValue();
        assertEquals(List.of(L1, L2), decision.testOutLessonIds());
        assertEquals(List.of(
                new Recommendation(RecommendationType.SKIP, L1,
                        "Tested out: you have mastered every skill in this lesson (\"Skill One\")."),
                new Recommendation(RecommendationType.SKIP, L2,
                        "Tested out: you have mastered every skill in this lesson (\"Skill Two\")."),
                new Recommendation(RecommendationType.CONTINUE, L3,
                        "Continue with the next lesson in the course order.")),
                decision.recommendations());
        assertEquals(MasteryState.UNKNOWN, contextCaptor.getValue().masteryBySkill().get(S3));
    }

    @Test
    void remedialRecommendationOnSchedulerExpiryAndPropagatesParticipantFailure() {
        // B6-R02: S1 Unknown, S2 Weak -> no test-out skips, remedial L1.
        QuizSubmittedEvent expiryEvent = eventFor(List.of(S2), true);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID))
                .thenReturn(new LearnerCourseState(COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", true, validPolicy(), lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S2)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S2, evidence(S2, 0, 4))));
        when(skills.findPrerequisites(COURSE_ID)).thenReturn(threePrerequisites());
        when(skills.findMappingsForSkills(Set.of(S1, S2, S3))).thenReturn(threeMappings());
        when(questionBank.readCoverageForExecution(COURSE_ID, Set.of(S1, S2, S3)))
                .thenReturn(new CoverageSnapshot(COURSE_ID, Map.of(S1, 2L, S2, 2L, S3, 2L)));
        when(masteries.findStates(LEARNER_ID, Set.of(S1, S2, S3))).thenReturn(Map.of(S2, MasteryState.WEAK));
        when(recommendations.readExecutionHistory(COURSE_ID, LEARNER_ID))
                .thenReturn(new ExecutionHistory(Optional.empty(), Optional.empty()));

        service.applySubmittedEvidence(expiryEvent);

        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
        ArgumentCaptor<AdaptiveDecision> decisionCaptor = ArgumentCaptor.forClass(AdaptiveDecision.class);
        verify(decisionService).recordAndPublish(
                any(), eq(ENROLLMENT_ID), decisionCaptor.capture(), eq(Optional.empty()), eq(Optional.empty()));
        assertEquals(List.of(new Recommendation(
                RecommendationType.REMEDIAL,
                L1,
                "Review this lesson first: your skill \"Skill Two\" is Weak and its prerequisite \"Skill One\" is not yet Mastered.")),
                decisionCaptor.getValue().recommendations());

        // Failure in Step 7 propagates cleanly so the entire unit rolls back.
        doThrow(new IllegalStateException("Clock did not advance"))
                .when(decisionService)
                .recordAndPublish(any(), any(), any(), any(), any());
        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(expiryEvent));
    }

    @Test
    void corruptSkillGraphFailsClosedBeforeCoverageOrSideEffects() {
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID))
                .thenReturn(new LearnerCourseState(COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", true, validPolicy(), lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, evidence(S1, 4, 5))));
        when(skills.findPrerequisites(COURSE_ID)).thenReturn(List.of(
                new SkillPrerequisite(UUID.randomUUID(), COURSE_ID, S1, S2),
                new SkillPrerequisite(UUID.randomUUID(), COURSE_ID, S2, S1)));
        when(skills.findMappingsForSkills(Set.of(S1, S2, S3))).thenReturn(threeMappings());

        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event));

        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
        verifyNoInteractions(questionBank, recommendations, decisionService);
    }

    // ---- AD13-IR-01 (ADR005 §7.2(2), ADR011 §24): persisted mapping ancestry before publication filtering.

    @Test
    void foreignOrMissingMappingTargetFailsBeforePublicationFilteringCoverageAndEffects() {
        UUID foreignLesson = UUID.fromString("00000000-0000-4000-8000-0000000000f1");
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(readyState(lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, evidence(S1, 2, 2))));
        List<LessonSkill> mappings = new java.util.ArrayList<>(threeMappings());
        mappings.add(new LessonSkill(UUID.randomUUID(), foreignLesson, S1));
        when(skills.findPrerequisites(COURSE_ID)).thenReturn(threePrerequisites());
        when(skills.findMappingsForSkills(Set.of(S1, S2, S3))).thenReturn(mappings);
        // The real Course participant proves ancestry under the held root; here it reports corruption.
        doThrow(new IllegalStateException("Persisted Lesson mapping is outside the Course"))
                .when(lessonProgress).requireExecutionMappedLessonsInCourse(COURSE_ID, Set.of(L1, L2, L3, foreignLesson));

        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event));

        verify(lessonProgress).requireExecutionMappedLessonsInCourse(COURSE_ID, Set.of(L1, L2, L3, foreignLesson));
        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
        verifyNoInteractions(questionBank, recommendations, decisionService);
    }

    @Test
    void validHiddenSameCourseMappingIsProvedThenExcludedFromRoutingAndTestOut() {
        UUID hiddenLesson = UUID.fromString("00000000-0000-4000-8000-0000000000a1");
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(readyState(lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, evidence(S1, 2, 2))));
        List<LessonSkill> mappings = new java.util.ArrayList<>(threeMappings());
        mappings.add(new LessonSkill(UUID.randomUUID(), hiddenLesson, S1));
        ready(mappings, Map.of(S1, MasteryState.MASTERED));

        service.applySubmittedEvidence(event);

        verify(lessonProgress).requireExecutionMappedLessonsInCourse(COURSE_ID, Set.of(L1, L2, L3, hiddenLesson));
        verify(lessonProgress).applyMasterySkips(COURSE_ID, LEARNER_ID, Set.of(L1));
        ArgumentCaptor<DecisionContext> context = ArgumentCaptor.forClass(DecisionContext.class);
        verify(decisionService).recordAndPublish(context.capture(), eq(ENROLLMENT_ID), any(), any(), any());
        assertEquals(List.of(L1, L2, L3), context.getValue().lessons().stream()
                .map(com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.LessonInput::lessonId).toList());
        AdaptiveDecision decision = recordedDecision();
        assertFalse(decision.recommendations().stream().anyMatch(r -> r.targetLessonId().equals(hiddenLesson)));
    }

    // ---- Readiness predicates (ADR005 §7.2): an unmet predicate means mastery only, never an error.

    @Test
    void publishedLessonWithoutMappingOrCourseWithoutPublishedLessonsIsNotReady() {
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, evidence(S1, 2, 2))));
        when(skills.findPrerequisites(COURSE_ID)).thenReturn(threePrerequisites());
        when(skills.findMappingsForSkills(Set.of(S1, S2, S3))).thenReturn(List.of(
                new LessonSkill(UUID.randomUUID(), L1, S1), new LessonSkill(UUID.randomUUID(), L2, S2)));

        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(readyState(lessons()));
        service.applySubmittedEvidence(event); // L3 is published and unmapped
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(readyState(List.of()));
        service.applySubmittedEvidence(event); // no published Lesson

        verify(masteries, times(2)).storeState(LEARNER_ID, S1, MasteryState.MASTERED);
        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
        verifyNoInteractions(questionBank, recommendations, decisionService);
    }

    @Test
    void completedMembershipStillRoutesAndMaySelectACompletedRemedialReview() {
        // B6-R14: every Lesson completed, S2 Weak with unmastered S1 -> remedial review of completed L1.
        List<LessonState> completed = List.of(
                new LessonState(L1, CHAPTER_ID, 1, 1, true, false),
                new LessonState(L2, CHAPTER_ID, 1, 2, true, false),
                new LessonState(L3, CHAPTER_ID, 1, 3, true, false));
        QuizSubmittedEvent event = eventFor(List.of(S2), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(new LearnerCourseState(
                COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "completed", true, validPolicy(), completed));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S2)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S2, evidence(S2, 0, 2))));
        ready(threeMappings(), Map.of(S2, MasteryState.WEAK));

        service.applySubmittedEvidence(event);

        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
        assertEquals(List.of(new Recommendation(RecommendationType.REMEDIAL, L1,
                "Review this lesson first: your skill \"Skill Two\" is Weak and its prerequisite \"Skill One\" is not yet Mastered.")),
                recordedDecision().recommendations());
    }

    // ---- Latest evidence (ADR005 §6.1, ADR011 §§5, 12): exact counts from the authoritative tuple winner.

    @Test
    void lateFinalizationOfAnOlderAttemptClassifiesFromTheNewerAuthoritativeEvidenceNotTheEvent() {
        // The overdue Attempt's own answers are all wrong; Assessment's tuple selects a newer Attempt.
        QuizSubmittedEvent lateExpiry = eventFor("practice", List.of(S1), true, false);
        UUID newerAttempt = UUID.fromString("00000000-0000-4000-8000-0000000000b2");
        SkillEvidence newer = new SkillEvidence(S1, newerAttempt, QUIZ_ID, 2, T0.plusSeconds(900),
                T0.plusSeconds(960), 2, 2, percentage(2, 2));
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(new LearnerCourseState(
                COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", false, validPolicy(), lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, newer)));

        service.applySubmittedEvidence(lateExpiry);

        verify(masteries).storeState(LEARNER_ID, S1, MasteryState.MASTERED);
        verify(masteries, never()).storeState(LEARNER_ID, S1, MasteryState.WEAK);
    }

    @Test
    void classificationUsesExactCountsNeverTheRoundedPercentage() {
        // mastered = 6667/10000; 2/3 < 0.6667 is Learning although the rounded 66.67% equals the threshold.
        Map<String, Object> policy = new HashMap<>();
        policy.put("weak", Map.of("numerator", 1, "denominator", 2));
        policy.put("mastered", Map.of("numerator", 6667, "denominator", 10000));
        policy.put("minimumQuestionsPerSkill", 1);
        QuizSubmittedEvent event = eventFor(List.of(S1, S2), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(new LearnerCourseState(
                COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", false, policy, lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        assertEquals(new BigDecimal("66.67"), percentage(2, 3));
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1, S2)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(
                        S1, evidence(S1, 2, 3),
                        // Exactly at the weak boundary (1/2) is Learning, not Weak.
                        S2, evidence(S2, 1, 2))));

        service.applySubmittedEvidence(event);

        verify(masteries).storeState(LEARNER_ID, S1, MasteryState.LEARNING);
        verify(masteries).storeState(LEARNER_ID, S2, MasteryState.LEARNING);
    }

    static List<Object[]> corruptEvidence() {
        UUID other = UUID.randomUUID();
        SkillEvidence good = new SkillEvidence(S1, ATTEMPT_ID, QUIZ_ID, 1, T0, T0.plusSeconds(1), 1, 2, new BigDecimal("50.00"));
        return List.of(
                new Object[]{"foreign Course", new LatestSkillEvidence(other, LEARNER_ID, Map.of(S1, good))},
                new Object[]{"another learner", new LatestSkillEvidence(COURSE_ID, other, Map.of(S1, good))},
                new Object[]{"missing skill", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of())},
                new Object[]{"extra skill", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, good, S2,
                        new SkillEvidence(S2, ATTEMPT_ID, QUIZ_ID, 1, T0, T0.plusSeconds(1), 1, 1, new BigDecimal("100.00"))))},
                new Object[]{"mismatched skill identity", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1,
                        new SkillEvidence(S2, ATTEMPT_ID, QUIZ_ID, 1, T0, T0.plusSeconds(1), 1, 2, new BigDecimal("50.00"))))},
                new Object[]{"null attempt", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1,
                        new SkillEvidence(S1, null, QUIZ_ID, 1, T0, T0.plusSeconds(1), 1, 2, new BigDecimal("50.00"))))},
                new Object[]{"null quiz", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1,
                        new SkillEvidence(S1, ATTEMPT_ID, null, 1, T0, T0.plusSeconds(1), 1, 2, new BigDecimal("50.00"))))},
                new Object[]{"attempt number zero", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1,
                        new SkillEvidence(S1, ATTEMPT_ID, QUIZ_ID, 0, T0, T0.plusSeconds(1), 1, 2, new BigDecimal("50.00"))))},
                new Object[]{"unsubmitted", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1,
                        new SkillEvidence(S1, ATTEMPT_ID, QUIZ_ID, 1, T0, null, 1, 2, new BigDecimal("50.00"))))},
                new Object[]{"submitted before start", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1,
                        new SkillEvidence(S1, ATTEMPT_ID, QUIZ_ID, 1, T0, T0.minusSeconds(1), 1, 2, new BigDecimal("50.00"))))},
                new Object[]{"zero total", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1,
                        new SkillEvidence(S1, ATTEMPT_ID, QUIZ_ID, 1, T0, T0.plusSeconds(1), 0, 0, new BigDecimal("0.00"))))},
                new Object[]{"correct above total", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1,
                        new SkillEvidence(S1, ATTEMPT_ID, QUIZ_ID, 1, T0, T0.plusSeconds(1), 3, 2, new BigDecimal("100.00"))))},
                new Object[]{"negative correct", new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1,
                        new SkillEvidence(S1, ATTEMPT_ID, QUIZ_ID, 1, T0, T0.plusSeconds(1), -1, 2, new BigDecimal("0.00"))))},
                new Object[]{"null result", null});
    }

    @ParameterizedTest(name = "{0}")
    @org.junit.jupiter.params.provider.MethodSource("corruptEvidence")
    void incompleteForeignOrInconsistentEvidenceFailsBeforeAnyMasteryWrite(String label, LatestSkillEvidence corrupt) {
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(readyState(lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1))).thenReturn(corrupt);

        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event), label);

        verifyNoInteractions(masteries, questionBank, recommendations, decisionService);
        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
    }

    // ---- Stored policy (ADR005 §6.2): strict closed schema, no default.

    static List<Object[]> malformedPolicies() {
        Map<String, Object> rational = Map.of("numerator", 1, "denominator", 2);
        Map<String, Object> mastered = Map.of("numerator", 4, "denominator", 5);
        return List.of(
                new Object[]{"unknown key", Map.of("weak", rational, "mastered", mastered, "minimumQuestionsPerSkill", 1, "extra", 1)},
                new Object[]{"missing key", Map.of("weak", rational, "mastered", mastered)},
                new Object[]{"numeric string", Map.of("weak", rational, "mastered", mastered, "minimumQuestionsPerSkill", "1")},
                new Object[]{"fraction", Map.of("weak", rational, "mastered", mastered, "minimumQuestionsPerSkill", 1.0)},
                new Object[]{"boolean", Map.of("weak", rational, "mastered", mastered, "minimumQuestionsPerSkill", true)},
                new Object[]{"zero", Map.of("weak", rational, "mastered", mastered, "minimumQuestionsPerSkill", 0)},
                new Object[]{"above int range", Map.of("weak", rational, "mastered", mastered, "minimumQuestionsPerSkill", 2147483648L)},
                new Object[]{"huge integer", Map.of("weak", rational, "mastered", mastered,
                        "minimumQuestionsPerSkill", BigInteger.TWO.pow(40))},
                new Object[]{"rational extra key", Map.of("weak", Map.of("numerator", 1, "denominator", 2, "x", 1),
                        "mastered", mastered, "minimumQuestionsPerSkill", 1)},
                new Object[]{"numerator above denominator", Map.of("weak", rational,
                        "mastered", Map.of("numerator", 6, "denominator", 5), "minimumQuestionsPerSkill", 1)},
                new Object[]{"weak equals mastered", Map.of("weak", Map.of("numerator", 2, "denominator", 4),
                        "mastered", rational, "minimumQuestionsPerSkill", 1)},
                new Object[]{"rational not an object", Map.of("weak", 1, "mastered", mastered, "minimumQuestionsPerSkill", 1)});
    }

    @ParameterizedTest(name = "{0}")
    @org.junit.jupiter.params.provider.MethodSource("malformedPolicies")
    void malformedStoredPolicyIsAnIntegrityFailureBeforeAnyRead(String label, Map<String, Object> policy) {
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(new LearnerCourseState(
                COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", false, policy, lessons()));

        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event), label);

        verifyNoInteractions(skills, attempts, masteries, questionBank, recommendations, decisionService);
    }

    @Test
    void storedLongAndBigIntegerPolicyValuesWithinRangeAreAccepted() {
        Map<String, Object> policy = new HashMap<>();
        policy.put("weak", Map.of("numerator", 1L, "denominator", BigInteger.TWO));
        policy.put("mastered", Map.of("numerator", 4, "denominator", 5L));
        policy.put("minimumQuestionsPerSkill", BigInteger.ONE);
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(new LearnerCourseState(
                COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", false, policy, lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, evidence(S1, 0, 2))));

        service.applySubmittedEvidence(event);

        verify(masteries).storeState(LEARNER_ID, S1, MasteryState.WEAK);
    }

    // ---- Provider and state integrity (ADR011 §§3, 5).

    @Test
    void courseStateOfAnotherCourseLearnerOrInvalidMembershipIsAnIntegrityFailure() {
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        for (LearnerCourseState invalid : List.of(
                new LearnerCourseState(UUID.randomUUID(), LEARNER_ID, ENROLLMENT_ID, "active", true, validPolicy(), lessons()),
                new LearnerCourseState(COURSE_ID, UUID.randomUUID(), ENROLLMENT_ID, "active", true, validPolicy(), lessons()),
                new LearnerCourseState(COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "suspended", true, validPolicy(), lessons()),
                new LearnerCourseState(COURSE_ID, LEARNER_ID, null, "active", true, validPolicy(), lessons()),
                new LearnerCourseState(COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", true, null, lessons()))) {
            when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(invalid);
            assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event));
        }
        verifyNoInteractions(skills, attempts, masteries, questionBank, recommendations, decisionService);
    }

    @Test
    void incompleteOrForeignCoverageAndForeignExecutionGuidanceFailClosed() {
        QuizSubmittedEvent event = eventFor(List.of(S1), false);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(readyState(lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, evidence(S1, 1, 2))));
        when(skills.findPrerequisites(COURSE_ID)).thenReturn(threePrerequisites());
        when(skills.findMappingsForSkills(Set.of(S1, S2, S3))).thenReturn(threeMappings());
        when(questionBank.readCoverageForExecution(COURSE_ID, Set.of(S1, S2, S3))).thenReturn(
                new CoverageSnapshot(UUID.randomUUID(), Map.of(S1, 2L, S2, 2L, S3, 2L)),
                new CoverageSnapshot(COURSE_ID, Map.of(S1, 2L, S2, 2L)),
                new CoverageSnapshot(COURSE_ID, Map.of(S1, 2L, S2, 2L, S3, 2L)));
        for (int i = 0; i < 2; i++) {
            assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event));
        }
        verifyNoInteractions(recommendations, decisionService);

        when(masteries.findStates(LEARNER_ID, Set.of(S1, S2, S3))).thenReturn(Map.of(S1, MasteryState.LEARNING));
        PathRecommendation foreign = new PathRecommendation(UUID.randomUUID(), UUID.randomUUID(), L1,
                RecommendationType.CONTINUE, "Continue with the next lesson in the course order.", T0);
        when(recommendations.readExecutionHistory(COURSE_ID, LEARNER_ID))
                .thenReturn(new ExecutionHistory(Optional.of(foreign), Optional.of(T0)));
        assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(event));
        verifyNoInteractions(decisionService);
    }

    // ---- AD10 / CT25.init (ADR011 §11): diagnostic evidence through the same execution path.

    @Test
    void diagnosticSubmissionInitializesExactlyTheCapturedScopeAndRoutesFromTheCompleteState() {
        // Scope = {S1, S2}. S3 is out of scope with an earlier stored Weak state that must survive.
        QuizSubmittedEvent diagnostic = eventFor("diagnostic", List.of(S1, S2, S1, S2), false, true);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(readyState(lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1, S2)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(
                        S1, evidence(S1, 1, 2), S2, evidence(S2, 2, 2))));
        ready(threeMappings(), Map.of(S1, MasteryState.LEARNING, S2, MasteryState.MASTERED, S3, MasteryState.WEAK));

        service.applySubmittedEvidence(diagnostic);

        verify(attempts).readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1, S2));
        verify(masteries).storeState(LEARNER_ID, S1, MasteryState.LEARNING);
        verify(masteries).storeState(LEARNER_ID, S2, MasteryState.MASTERED);
        verify(masteries, times(2)).storeState(eq(LEARNER_ID), any(), any());
        verify(masteries, never()).storeState(any(), eq(S3), any());
        verify(lessonProgress).applyMasterySkips(COURSE_ID, LEARNER_ID, Set.of(L2));
        ArgumentCaptor<DecisionContext> context = ArgumentCaptor.forClass(DecisionContext.class);
        verify(decisionService).recordAndPublish(context.capture(), eq(ENROLLMENT_ID), any(), any(), any());
        assertEquals(MasteryState.WEAK, context.getValue().masteryBySkill().get(S3));
        // S3 is Weak but its only prerequisite S2 is Mastered: no remedial candidate, continue at L1.
        assertEquals(List.of(
                new Recommendation(RecommendationType.SKIP, L2,
                        "Tested out: you have mastered every skill in this lesson (\"Skill Two\")."),
                new Recommendation(RecommendationType.CONTINUE, L1,
                        "Continue with the next lesson in the course order.")),
                recordedDecision().recommendations());
    }

    @Test
    void diagnosticInAnUnconfiguredCourseInitializesNothing() {
        QuizSubmittedEvent diagnostic = eventFor("diagnostic", List.of(S1, S2), false, true);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(new LearnerCourseState(
                COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", false, null, lessons()));

        service.applySubmittedEvidence(diagnostic);

        verifyNoInteractions(skills, attempts, masteries, questionBank, recommendations, decisionService);
    }

    @ParameterizedTest
    @ValueSource(strings = {"disabled", "notReady"})
    void diagnosticInADisabledOrNotReadyCourseInitializesMasteryOnly(String mode) {
        QuizSubmittedEvent diagnostic = eventFor("diagnostic", List.of(S1), false, true);
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(new LearnerCourseState(
                COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", mode.equals("notReady"), validPolicy(), lessons()));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, evidence(S1, 2, 2))));
        if (mode.equals("notReady")) {
            when(skills.findPrerequisites(COURSE_ID)).thenReturn(threePrerequisites());
            when(skills.findMappingsForSkills(Set.of(S1, S2, S3))).thenReturn(threeMappings());
            when(questionBank.readCoverageForExecution(COURSE_ID, Set.of(S1, S2, S3)))
                    .thenReturn(new CoverageSnapshot(COURSE_ID, Map.of(S1, 2L, S2, 2L, S3, 1L)));
        }

        service.applySubmittedEvidence(diagnostic);

        verify(masteries).storeState(LEARNER_ID, S1, MasteryState.MASTERED);
        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
        verifyNoInteractions(recommendations, decisionService);
    }

    @Test
    void repeatedDeliveryOfTheSameDiagnosticOutcomeAddsNoSecondEffect() {
        // Real AD14 de-duplication: the replay sees its first run's committed progress and guidance.
        ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
        MasteryUpdateService withRealDecisions = new MasteryUpdateService(lessonProgress, skills, attempts, masteries,
                questionBank, recommendations, new AdaptiveDecisionService(recommendations, events));
        QuizSubmittedEvent diagnostic = eventFor("diagnostic", List.of(S1, S2), false, true);
        List<LessonState> afterFirstRun = List.of(
                new LessonState(L1, CHAPTER_ID, 1, 1, false, false),
                new LessonState(L2, CHAPTER_ID, 1, 2, true, true),
                new LessonState(L3, CHAPTER_ID, 1, 3, false, false));
        when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(readyState(afterFirstRun));
        when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
        when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1, S2)))
                .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(
                        S1, evidence(S1, 1, 2), S2, evidence(S2, 2, 2))));
        ready(threeMappings(), Map.of(S1, MasteryState.LEARNING, S2, MasteryState.MASTERED));
        PathRecommendation current = new PathRecommendation(UUID.randomUUID(), ENROLLMENT_ID, L1,
                RecommendationType.CONTINUE, "Continue with the next lesson in the course order.", T0);
        when(recommendations.readExecutionHistory(COURSE_ID, LEARNER_ID))
                .thenReturn(new ExecutionHistory(Optional.of(current), Optional.of(T0)));

        withRealDecisions.applySubmittedEvidence(diagnostic);

        // Same categorical upserts, no new test-out, no new history row and no event.
        verify(masteries).storeState(LEARNER_ID, S1, MasteryState.LEARNING);
        verify(masteries).storeState(LEARNER_ID, S2, MasteryState.MASTERED);
        verify(lessonProgress, never()).applyMasterySkips(any(), any(), any());
        verify(recommendations, never()).appendSelected(any(), any(), any());
        verifyNoInteractions(events);
    }

    // ---- CT08.failure identification (ADR011 §5): one safe record, no answers, reasons or names.

    @Test
    void failureLogNamesStepTriggerAndClassButNeverTheExceptionTextOrContent() {
        Logger logger = (Logger) LoggerFactory.getLogger(MasteryUpdateService.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            MDC.put(com.codemastery.common.logging.CorrelationIdFilter.MDC_KEY, "corr-1");
            QuizSubmittedEvent expiry = eventFor(List.of(S1), true);
            when(lessonProgress.readExecutionState(COURSE_ID, LEARNER_ID)).thenReturn(readyState(lessons()));
            when(skills.findSkills(COURSE_ID)).thenReturn(threeSkills());
            when(attempts.readLatestSkillEvidence(COURSE_ID, LEARNER_ID, Set.of(S1)))
                    .thenReturn(new LatestSkillEvidence(COURSE_ID, LEARNER_ID, Map.of(S1, evidence(S1, 2, 2))));
            doThrow(new IllegalStateException("Skill One secret reason")).when(masteries)
                    .storeState(LEARNER_ID, S1, MasteryState.MASTERED);

            assertThrows(IllegalStateException.class, () -> service.applySubmittedEvidence(expiry));

            assertEquals(1, appender.list.size());
            String line = appender.list.getFirst().getFormattedMessage();
            assertTrue(line.contains("correlationId=corr-1") && line.contains("attemptId=" + ATTEMPT_ID)
                    && line.contains("courseId=" + COURSE_ID) && line.contains("trigger=scheduler")
                    && line.contains("step=5") && line.contains("exceptionClass=java.lang.IllegalStateException"), line);
            assertFalse(line.contains("secret") || line.contains("Skill One") || line.contains(LEARNER_ID.toString()), line);
            assertEquals(null, appender.list.getFirst().getThrowableProxy());
        } finally {
            logger.detachAppender(appender);
        }
    }

    private static Map<String, Object> validPolicy() {
        Map<String, Object> policy = new HashMap<>();
        policy.put("weak", Map.of("numerator", 1, "denominator", 2));
        policy.put("mastered", Map.of("numerator", 4, "denominator", 5));
        policy.put("minimumQuestionsPerSkill", 2);
        return policy;
    }

    private static List<LessonState> lessons() {
        return List.of(
                new LessonState(L1, CHAPTER_ID, 1, 1, false, false),
                new LessonState(L2, CHAPTER_ID, 1, 2, false, false),
                new LessonState(L3, CHAPTER_ID, 1, 3, false, false));
    }

    private static List<Skill> threeSkills() {
        return List.of(
                new Skill(S1, COURSE_ID, "Skill One", null),
                new Skill(S2, COURSE_ID, "Skill Two", null),
                new Skill(S3, COURSE_ID, "Skill Three", null));
    }

    private static List<SkillPrerequisite> threePrerequisites() {
        return List.of(
                new SkillPrerequisite(UUID.randomUUID(), COURSE_ID, S2, S1),
                new SkillPrerequisite(UUID.randomUUID(), COURSE_ID, S3, S2));
    }

    private static List<LessonSkill> threeMappings() {
        return List.of(
                new LessonSkill(UUID.randomUUID(), L1, S1),
                new LessonSkill(UUID.randomUUID(), L2, S2),
                new LessonSkill(UUID.randomUUID(), L3, S3));
    }

    private static QuizSubmittedEvent eventFor(List<UUID> skillIds, boolean schedulerExpiry) {
        return eventFor("practice", skillIds, schedulerExpiry, true);
    }

    private static QuizSubmittedEvent eventFor(String kind, List<UUID> skillIds, boolean schedulerExpiry, boolean correct) {
        List<AnswerEvidence> answers = new java.util.ArrayList<>();
        for (int i = 0; i < skillIds.size(); i++) {
            answers.add(new AnswerEvidence(UUID.randomUUID(), i + 1, skillIds.get(i), correct));
        }
        Instant expiresAt = T0.plusSeconds(600);
        Instant submittedAt = schedulerExpiry ? expiresAt : T0.plusSeconds(120);
        return new QuizSubmittedEvent(
                ATTEMPT_ID, LEARNER_ID, COURSE_ID, QUIZ_ID, kind, 1, T0, expiresAt, submittedAt, answers);
    }

    private static LearnerCourseState readyState(List<LessonState> lessons) {
        return new LearnerCourseState(COURSE_ID, LEARNER_ID, ENROLLMENT_ID, "active", true, validPolicy(), lessons);
    }

    /** Stubs every step-6 read of a ready Course with the given stored states. */
    private void ready(List<LessonSkill> mappings, Map<UUID, MasteryState> storedAfterWrites) {
        when(skills.findPrerequisites(COURSE_ID)).thenReturn(threePrerequisites());
        when(skills.findMappingsForSkills(Set.of(S1, S2, S3))).thenReturn(mappings);
        when(questionBank.readCoverageForExecution(COURSE_ID, Set.of(S1, S2, S3)))
                .thenReturn(new CoverageSnapshot(COURSE_ID, Map.of(S1, 2L, S2, 2L, S3, 2L)));
        when(masteries.findStates(LEARNER_ID, Set.of(S1, S2, S3))).thenReturn(storedAfterWrites);
        when(recommendations.readExecutionHistory(COURSE_ID, LEARNER_ID))
                .thenReturn(new ExecutionHistory(Optional.empty(), Optional.empty()));
    }

    private AdaptiveDecision recordedDecision() {
        ArgumentCaptor<AdaptiveDecision> captor = ArgumentCaptor.forClass(AdaptiveDecision.class);
        verify(decisionService).recordAndPublish(any(), eq(ENROLLMENT_ID), captor.capture(), any(), any());
        return captor.getValue();
    }

    /** ADR011 §12: the percentage is correct/total × 100, HALF_UP, two decimals; mastery never reads it. */
    private static SkillEvidence evidence(UUID skillId, int correct, int total) {
        return new SkillEvidence(skillId, ATTEMPT_ID, QUIZ_ID, 1, T0, T0.plusSeconds(120),
                correct, total, percentage(correct, total));
    }

    private static BigDecimal percentage(int correct, int total) {
        return BigDecimal.valueOf(correct).multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(total), 2, RoundingMode.HALF_UP);
    }
}