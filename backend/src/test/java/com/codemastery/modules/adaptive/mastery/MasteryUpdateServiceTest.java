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
import java.math.BigDecimal;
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
import org.slf4j.MDC;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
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
        List<AnswerEvidence> answers = new java.util.ArrayList<>();
        for (int i = 0; i < skillIds.size(); i++) {
            answers.add(new AnswerEvidence(UUID.randomUUID(), i + 1, skillIds.get(i), true));
        }
        Instant expiresAt = T0.plusSeconds(600);
        Instant submittedAt = schedulerExpiry ? expiresAt : T0.plusSeconds(120);
        return new QuizSubmittedEvent(
                ATTEMPT_ID, LEARNER_ID, COURSE_ID, QUIZ_ID, "practice", 1, T0, expiresAt, submittedAt, answers);
    }

    private static SkillEvidence evidence(UUID skillId, int correct, int total) {
        return new SkillEvidence(skillId, ATTEMPT_ID, QUIZ_ID, 1, T0, T0.plusSeconds(120),
                correct, total, BigDecimal.valueOf(100));
    }
}