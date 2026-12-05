package com.codemastery.modules.adaptive.evaluation;

import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.DecisionContext;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionService;
import com.codemastery.modules.adaptive.application.mastery.MasteryCalculator;
import com.codemastery.modules.adaptive.application.mastery.MasteryCalculator.MasteryEvidenceRate;
import com.codemastery.modules.adaptive.application.mastery.MasteryCalculator.SkillEvidence;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.ClassificationThresholds;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold;
import com.codemastery.modules.adaptive.application.mastery.MasteryUpdateService;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationReasonBuilder;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationService;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationService.ExecutionHistory;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision.Recommendation;
import com.codemastery.modules.adaptive.domain.model.MasteryState;
import com.codemastery.modules.adaptive.domain.model.MasteryThresholds;
import com.codemastery.modules.adaptive.domain.model.RecommendationType;
import com.codemastery.modules.adaptive.domain.model.SkillGraph;
import com.codemastery.modules.adaptive.domain.repository.LearnerSkillMasteryRepository;
import com.codemastery.modules.adaptive.domain.repository.SkillRepository;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.AnswerEvidence;
import com.codemastery.modules.assessment.application.service.AttemptService;
import com.codemastery.modules.assessment.application.service.AttemptService.LatestSkillEvidence;
import com.codemastery.modules.assessment.application.service.QuestionBankService;
import com.codemastery.modules.assessment.application.service.QuestionBankService.CoverageSnapshot;
import com.codemastery.modules.course.application.service.LessonProgressService;
import com.codemastery.modules.course.application.service.LessonProgressService.LearnerCourseState;
import com.codemastery.support.ScenarioLoader;
import com.codemastery.support.ScenarioLoader.AdaptiveScenario;
import com.codemastery.support.ScenarioLoader.DiscriminatingVariantSpec;
import com.codemastery.support.ScenarioLoader.LearningGainSimulationSpec;
import com.codemastery.support.ScenarioLoader.PathDivergence;
import com.codemastery.support.ScenarioLoader.PrerequisiteSpec;
import com.codemastery.support.ScenarioLoader.SkillEvidenceSpec;
import com.codemastery.support.ScenarioLoader.SkillSpec;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * QA05 deterministic adaptive scenario verification and CT36 rule-level evaluation across the
 * approved SD03 {@code final-v1} learner profiles (ADR013 §§5–6, §16.1; ADR005 §13.4 B1-O16).
 */
class AdaptiveProfileScenarioTest {

    private static final Instant T0 = Instant.parse("2026-12-01T08:00:00Z");

    private final MasteryCalculator calculator = new MasteryCalculator();
    private final MasteryStateClassifier classifier = new MasteryStateClassifier();
    private final AdaptiveDecisionEngine decisionEngine = new AdaptiveDecisionEngine();

    static Stream<String> defaultProfileResources() {
        return ScenarioLoader.DEFAULT_PROFILE_PATHS.stream();
    }

    @ParameterizedTest
    @MethodSource("defaultProfileResources")
    void deterministicScenarioProducesExpectedMasteryRouteAndDivergence(String resourcePath) {
        AdaptiveScenario scenario = ScenarioLoader.load(resourcePath);
        SkillGraph graph = scenario.toSkillGraph();

        assertAll(
                () -> assertEquals("final-v1", scenario.dataset()),
                () -> assertEquals(20, scenario.lessons().size()),
                () -> assertEquals(20, graph.skills().size()),
                () -> assertEquals(24, graph.prerequisites().size()),
                () -> assertEquals(20, graph.mappings().size()));

        Map<UUID, MasteryState> mastery = scenario.toMasteryMap(
                calculator, classifier, scenario.toClassificationThresholds());
        assertEquals(scenario.expected().masteryBySkill(), mastery);

        // CT36 §5 policy-independence: all-correct (rate 1) and all-incorrect (rate 0) hold for every valid policy.
        for (ClassificationThresholds alternatePolicy : List.of(
                thresholds(1, 3, 2, 3),
                thresholds(1, 2, 3, 4),
                thresholds(1, 10, 9, 10))) {
            assertEquals(mastery, scenario.toMasteryMap(calculator, classifier, alternatePolicy));
        }

        DecisionContext context = scenario.toDecisionContext(mastery, Set.of());
        AdaptiveDecision decision = decisionEngine.decide(context);
        PathDivergence divergence = scenario.computeDivergence(decision, Set.of());

        assertAll(
                () -> assertEquals(scenario.expected().testOutLessonIds(), decision.testOutLessonIds()),
                () -> assertEquals(scenario.expected().toRecommendations(), decision.recommendations()),
                () -> assertEquals(scenario.expected().divergence(), divergence));
    }

    @Test
    void contrastingProfilesProduceDifferentPathsMasteryMapsAndNonBlockingWarnings() {
        List<AdaptiveScenario> profiles = ScenarioLoader.loadDefaultProfiles();
        AdaptiveScenario p1 = profiles.get(0);
        AdaptiveScenario p2 = profiles.get(1);
        AdaptiveScenario p3 = profiles.get(2);

        Map<UUID, MasteryState> p1Mastery = p1.toMasteryMap(calculator, classifier, p1.toClassificationThresholds());
        Map<UUID, MasteryState> p2Mastery = p2.toMasteryMap(calculator, classifier, p2.toClassificationThresholds());
        Map<UUID, MasteryState> p3Mastery = p3.toMasteryMap(calculator, classifier, p3.toClassificationThresholds());

        assertAll(
                () -> assertNotEquals(p1Mastery, p2Mastery),
                () -> assertNotEquals(p2Mastery, p3Mastery),
                () -> assertNotEquals(p1Mastery, p3Mastery));

        AdaptiveDecision p1Decision = decisionEngine.decide(p1.toDecisionContext(p1Mastery, Set.of()));
        AdaptiveDecision p2Decision = decisionEngine.decide(p2.toDecisionContext(p2Mastery, Set.of()));
        AdaptiveDecision p3Decision = decisionEngine.decide(p3.toDecisionContext(p3Mastery, Set.of()));

        assertAll(
                () -> assertEquals(10, p1.computeDivergence(p1Decision, Set.of()).total()),
                () -> assertEquals(7, p2.computeDivergence(p2Decision, Set.of()).total()),
                () -> assertEquals(0, p3.computeDivergence(p3Decision, Set.of()).total()),
                () -> assertEquals(RecommendationType.CONTINUE, p1Decision.recommendations().getLast().type()),
                () -> assertEquals(RecommendationType.REMEDIAL, p2Decision.recommendations().getLast().type()),
                () -> assertEquals(RecommendationType.REMEDIAL, p3Decision.recommendations().getLast().type()),
                () -> assertNotEquals(
                        p1Decision.recommendations().getLast().targetLessonId(),
                        p2Decision.recommendations().getLast().targetLessonId()),
                () -> assertNotEquals(
                        p2Decision.recommendations().getLast().targetLessonId(),
                        p3Decision.recommendations().getLast().targetLessonId()));

        // US-06 no-hard-block: P2 viewing L10 (Loop Control) or L11 (Lists) surfaces prerequisite warnings without denial.
        DecisionContext p2Context = p2.toDecisionContext(p2Mastery, Set.of());
        UUID l10 = p2.lessons().get(9).id();
        UUID l11 = p2.lessons().get(10).id();
        UUID s08 = p2.skills().get(7).id();
        UUID s09 = p2.skills().get(8).id();
        assertEquals(List.of(s09, s08), decisionEngine.prerequisiteWarnings(p2Context, l10));
        assertEquals(List.of(s09), decisionEngine.prerequisiteWarnings(p2Context, l11));
    }

    @Test
    void p2DiscriminatingVariantRetainsRemedialOverLinearContinuation() {
        AdaptiveScenario p2 = ScenarioLoader.load("adaptive-scenarios/p2-loops-gap.json");
        DiscriminatingVariantSpec p2r = p2.discriminatingVariant().orElseThrow();
        assertEquals("P2-R", p2r.name());

        AdaptiveDecision decision = decisionEngine.decide(
                p2.toDecisionContext(p2r.expected().masteryBySkill(), p2r.completedLessonIds()));

        UUID linearNext = p2.firstIncompleteLinearLessonId(decision, p2r.completedLessonIds()).orElseThrow();
        assertEquals(p2r.firstIncompleteLinearLessonId(), linearNext);
        assertNotEquals(
                linearNext,
                decision.recommendations().getLast().targetLessonId(),
                "P2-R must discriminate remedial review of L08 from linear continuation to L09");

        assertAll(
                () -> assertEquals(p2r.expected().testOutLessonIds(), decision.testOutLessonIds()),
                () -> assertEquals(p2r.expected().toRecommendations(), decision.recommendations()),
                () -> assertEquals(p2r.expected().divergence(), p2.computeDivergence(decision, p2r.completedLessonIds())));
    }

    @Test
    void ruleLevelRoutingCorrectnessCoversAll24EdgesAndDiscriminatingVariants() {
        AdaptiveScenario topology = ScenarioLoader.load("adaptive-scenarios/p1-strong-foundation.json");
        List<PrerequisiteSpec> edges = topology.prerequisites();
        assertEquals(24, edges.size());

        int totalCases = 0;
        int passedCases = 0;

        for (int index = 0; index < edges.size(); index++) {
            PrerequisiteSpec edge = edges.get(index);
            Map<UUID, MasteryState> states = new LinkedHashMap<>();
            for (SkillSpec skill : topology.skills()) {
                states.put(skill.id(), MasteryState.MASTERED);
            }
            states.put(edge.skillId(), MasteryState.WEAK);
            states.put(edge.prerequisiteSkillId(), MasteryState.WEAK);

            UUID remedialTarget = topology.lessonIdOfSkill(edge.prerequisiteSkillId());
            UUID weakLesson = topology.lessonIdOfSkill(edge.skillId());
            String expectedReason = RecommendationReasonBuilder.remedial(
                    topology.skillName(edge.skillId()),
                    topology.skillName(edge.prerequisiteSkillId()));
            List<UUID> expectedSkips = topology.lessons().stream()
                    .map(ScenarioLoader.LessonSpec::id)
                    .filter(id -> !id.equals(remedialTarget) && !id.equals(weakLesson))
                    .toList();

            // G01..G24
            AdaptiveDecision gDecision = decisionEngine.decide(topology.toDecisionContext(states, Set.of()));
            assertEquals(expectedSkips, gDecision.testOutLessonIds(), "G" + (index + 1) + " skips");
            assertEquals(
                    new Recommendation(RecommendationType.REMEDIAL, remedialTarget, expectedReason),
                    gDecision.recommendations().getLast(),
                    "G" + (index + 1) + " remedial target");
            assertEquals(0, topology.computeDivergence(gDecision, Set.of()).inserted());
            totalCases++;
            passedCases++;

            // G'01..G'24: L(p) manually completed, forcing linear Lambda' next to L(s) while remedial stays L(p).
            Set<UUID> completed = Set.of(remedialTarget);
            AdaptiveDecision gPrimeDecision = decisionEngine.decide(topology.toDecisionContext(states, completed));
            UUID linearNext = topology.firstIncompleteLinearLessonId(gPrimeDecision, completed).orElseThrow();
            assertEquals(weakLesson, linearNext, "G'" + (index + 1) + " linear Lambda' target");
            assertNotEquals(linearNext, remedialTarget);
            assertEquals(expectedSkips, gPrimeDecision.testOutLessonIds(), "G'" + (index + 1) + " skips");
            assertEquals(
                    new Recommendation(RecommendationType.REMEDIAL, remedialTarget, expectedReason),
                    gPrimeDecision.recommendations().getLast(),
                    "G'" + (index + 1) + " remedial review target");
            assertEquals(1, topology.computeDivergence(gPrimeDecision, completed).inserted());
            totalCases++;
            passedCases++;
        }

        double accuracyPercent = (passedCases * 100.0) / totalCases;
        assertEquals(48, totalCases);
        assertEquals(48, passedCases);
        assertTrue(accuracyPercent >= 80.0, "Rule-level routing target >= 80%: " + accuracyPercent + "%");
    }

    @Test
    void simulatedLearningGainDemonstratesPipelineTransitionForP2() {
        AdaptiveScenario p2 = ScenarioLoader.load("adaptive-scenarios/p2-loops-gap.json");
        LearningGainSimulationSpec sim = p2.learningGainSimulation().orElseThrow();
        ClassificationThresholds thresholds = p2.toClassificationThresholds();

        MasteryEvidenceRate preRate = calculator.calculate(
                new SkillEvidence(p2.courseId(), sim.skillId(), sim.preCorrect(), sim.preTotal()));
        MasteryEvidenceRate postRate = calculator.calculate(
                new SkillEvidence(p2.courseId(), sim.skillId(), sim.postCorrect(), sim.postTotal()));

        MasteryState preState = classifier.classify(preRate, thresholds);
        MasteryState postState = classifier.classify(postRate, thresholds);
        double preScore = (double) preRate.correctCount() / preRate.answeredCount();
        double postScore = (double) postRate.correctCount() / postRate.answeredCount();
        double gain = postScore - preScore;

        assertAll(
                () -> assertEquals(sim.expectedPreState(), preState),
                () -> assertEquals(sim.expectedPostState(), postState),
                () -> assertEquals(0.0, preScore, 1e-9),
                () -> assertEquals(1.0, postScore, 1e-9),
                () -> assertEquals(1.0, gain, 1e-9),
                () -> assertFalse(sim.completedLessonIds().isEmpty()));
    }

    @Nested
    class MasteryUpdateAndSmallSampleSensitivity {

        @BeforeEach
        void setUpExecutionTransaction() {
            TransactionSynchronizationManager.setActualTransactionActive(true);
            TransactionSynchronizationManager.setCurrentTransactionReadOnly(false);
            TransactionSynchronizationManager.setCurrentTransactionIsolationLevel(
                    TransactionDefinition.ISOLATION_READ_COMMITTED);
        }

        @AfterEach
        void clearTransactionState() {
            TransactionSynchronizationManager.clear();
        }

        static Stream<Arguments> m01ToM06AndB1O16Cases() {
            return Stream.of(
                    // M01, M02 (6-question final-v1 policy 1/2, 4/5)
                    Arguments.of("M01 all-correct 6/6", 6, 6, 1, 2, 4, 5, MasteryState.MASTERED),
                    Arguments.of("M02 all-incorrect 0/6", 0, 6, 1, 2, 4, 5, MasteryState.WEAK),
                    // M03, M04 / B1-O16 single-question sensitivity across valid policies
                    Arguments.of("M03/B1-O16 single correct (1/2, 4/5)", 1, 1, 1, 2, 4, 5, MasteryState.MASTERED),
                    Arguments.of("M03/B1-O16 single correct (1/3, 2/3)", 1, 1, 1, 3, 2, 3, MasteryState.MASTERED),
                    Arguments.of("M03/B1-O16 single correct (9/10, 1/1)", 1, 1, 9, 10, 1, 1, MasteryState.MASTERED),
                    Arguments.of("M04/B1-O16 single incorrect (1/2, 4/5)", 0, 1, 1, 2, 4, 5, MasteryState.WEAK),
                    Arguments.of("M04/B1-O16 single incorrect (1/3, 2/3)", 0, 1, 1, 3, 2, 3, MasteryState.WEAK),
                    // M09 (6-question attempt under 1/2, 4/5 -> smallest Learning k = 3)
                    Arguments.of("M09 k=2 below weak", 2, 6, 1, 2, 4, 5, MasteryState.WEAK),
                    Arguments.of("M09 smallest Learning k=3", 3, 6, 1, 2, 4, 5, MasteryState.LEARNING),
                    Arguments.of("M09 k=4 still Learning", 4, 6, 1, 2, 4, 5, MasteryState.LEARNING),
                    Arguments.of("M09 k=5 reaches Mastered", 5, 6, 1, 2, 4, 5, MasteryState.MASTERED));
        }

        @ParameterizedTest(name = "{0}")
        @MethodSource("m01ToM06AndB1O16Cases")
        void classifiesMasteryOraclesM01ToM04M09AndB1O16(
                String label,
                int correct,
                int total,
                int weakNum,
                int weakDen,
                int masteredNum,
                int masteredDen,
                MasteryState expected) {
            UUID courseId = UUID.randomUUID();
            UUID skillId = UUID.randomUUID();
            MasteryThresholds thresholds = new MasteryThresholds(weakNum, weakDen, masteredNum, masteredDen, 6);
            MasteryEvidenceRate rate = calculator.calculate(new SkillEvidence(courseId, skillId, correct, total));
            assertEquals(expected, classifier.classify(rate, toClassificationThresholds(thresholds)), label);
        }

        @Test
        void m05M06M09NaAndM10SmallSampleAndBankSizeSensitivity() {
            UUID courseId = UUID.randomUUID();
            UUID skillId = UUID.randomUUID();
            ClassificationThresholds finalPolicy = thresholds(1, 2, 4, 5);

            // M05: repeated alternation follows latest attempt only (Mastered -> Weak -> Mastered).
            assertEquals(MasteryState.MASTERED,
                    classifier.classify(calculator.calculate(new SkillEvidence(courseId, skillId, 1, 1)), finalPolicy));
            assertEquals(MasteryState.WEAK,
                    classifier.classify(calculator.calculate(new SkillEvidence(courseId, skillId, 0, 1)), finalPolicy));
            assertEquals(MasteryState.MASTERED,
                    classifier.classify(calculator.calculate(new SkillEvidence(courseId, skillId, 1, 1)), finalPolicy));

            // M06: large older 100/100 sample replaced by newer 0/1 sample -> Weak.
            assertEquals(MasteryState.MASTERED,
                    classifier.classify(calculator.calculate(new SkillEvidence(courseId, skillId, 100, 100)), finalPolicy));
            assertEquals(MasteryState.WEAK,
                    classifier.classify(calculator.calculate(new SkillEvidence(courseId, skillId, 0, 1)), finalPolicy));

            // M09 N/A case: for weak = 2/5, mastered = 1/2 on 6 questions, no integer k satisfies 2/5 <= k/6 < 1/2.
            ClassificationThresholds noLearningBucket = thresholds(2, 5, 1, 2);
            for (int k = 0; k <= 6; k++) {
                MasteryState state = classifier.classify(
                        calculator.calculate(new SkillEvidence(courseId, skillId, k, 6)), noLearningBucket);
                assertNotEquals(MasteryState.LEARNING, state, "No k in 0..6 yields Learning for 2/5..1/2");
            }

            // M10: changing minimumQuestionsPerSkill (n = 6 -> n = 100) without a new attempt changes no classification.
            MasteryThresholds n6 = new MasteryThresholds(1, 2, 4, 5, 6);
            MasteryThresholds n100 = new MasteryThresholds(1, 2, 4, 5, 100);
            MasteryEvidenceRate sample = calculator.calculate(new SkillEvidence(courseId, skillId, 1, 1));
            assertEquals(
                    classifier.classify(sample, toClassificationThresholds(n6)),
                    classifier.classify(sample, toClassificationThresholds(n100)));
        }

        @Test
        void m07AndM08PreserveUnassessedSkillsThroughMasteryUpdateService() {
            AdaptiveScenario p2 = ScenarioLoader.load("adaptive-scenarios/p2-loops-gap.json");

            LessonProgressService lessonProgress = mock(LessonProgressService.class);
            SkillRepository skills = mock(SkillRepository.class);
            AttemptService attempts = mock(AttemptService.class);
            LearnerSkillMasteryRepository masteries = mock(LearnerSkillMasteryRepository.class);
            QuestionBankService questionBank = mock(QuestionBankService.class);
            RecommendationService recommendations = mock(RecommendationService.class);
            AdaptiveDecisionService decisionService = mock(AdaptiveDecisionService.class);

            MasteryUpdateService service = new MasteryUpdateService(
                    lessonProgress, skills, attempts, masteries, questionBank, recommendations, decisionService);

            Map<UUID, Long> fullCoverage = p2.skills().stream()
                    .collect(Collectors.toMap(SkillSpec::id, ignored -> 6L));
            Set<UUID> allSkills = p2.skills().stream().map(SkillSpec::id).collect(Collectors.toSet());

            when(skills.findSkills(p2.courseId())).thenReturn(p2.toSkillModels());
            when(skills.findPrerequisites(p2.courseId())).thenReturn(p2.toPrerequisiteModels());
            when(skills.findMappingsForSkills(allSkills)).thenReturn(p2.toMappingModels());
            when(questionBank.readCoverageForExecution(p2.courseId(), allSkills))
                    .thenReturn(new CoverageSnapshot(p2.courseId(), fullCoverage));
            when(recommendations.readExecutionHistory(p2.courseId(), p2.learnerId()))
                    .thenReturn(new ExecutionHistory(Optional.empty(), Optional.empty()));

            // M08: placement quiz assesses S01..S10 only; S11..S20 remain untouched (Unknown).
            when(lessonProgress.readExecutionState(p2.courseId(), p2.learnerId())).thenReturn(new LearnerCourseState(
                    p2.courseId(), p2.learnerId(), p2.enrollmentId(), "active", true,
                    p2.toCoursePolicyMap(), p2.toLessonStates(Set.of(), Set.of())));

            Map<UUID, AttemptService.SkillEvidence> placementLatest = new LinkedHashMap<>();
            List<AnswerEvidence> placementAnswers = new java.util.ArrayList<>();
            int pos = 1;
            for (SkillEvidenceSpec spec : p2.placementEvidence()) {
                placementLatest.put(spec.skillId(), skillEvidence(
                        spec.skillId(), p2.placementQuizId(), spec.correctCount(), spec.answeredCount()));
                for (int i = 0; i < spec.answeredCount(); i++) {
                    placementAnswers.add(new AnswerEvidence(
                            UUID.randomUUID(), pos++, spec.skillId(), i < spec.correctCount()));
                }
            }
            Set<UUID> assessedPlacement = placementLatest.keySet();
            when(attempts.readLatestSkillEvidence(p2.courseId(), p2.learnerId(), assessedPlacement))
                    .thenReturn(new LatestSkillEvidence(p2.courseId(), p2.learnerId(), placementLatest));
            when(masteries.findStates(p2.learnerId(), allSkills))
                    .thenReturn(onlyStoredStates(p2.expected().masteryBySkill()));

            service.applySubmittedEvidence(new QuizSubmittedEvent(
                    UUID.randomUUID(), p2.learnerId(), p2.courseId(), p2.placementQuizId(), "diagnostic",
                    1, T0, T0.plusSeconds(1800), T0.plusSeconds(300), placementAnswers));

            for (int i = 0; i < 7; i++) {
                verify(masteries).storeState(p2.learnerId(), p2.skills().get(i).id(), MasteryState.MASTERED);
            }
            for (int i = 7; i < 10; i++) {
                verify(masteries).storeState(p2.learnerId(), p2.skills().get(i).id(), MasteryState.WEAK);
            }
            for (int i = 10; i < 20; i++) {
                verify(masteries, never()).storeState(eq(p2.learnerId()), eq(p2.skills().get(i).id()), any());
            }

            ArgumentCaptor<AdaptiveDecision> decisionCaptor = ArgumentCaptor.forClass(AdaptiveDecision.class);
            verify(decisionService).recordAndPublish(
                    any(), eq(p2.enrollmentId()), decisionCaptor.capture(), any(), any());
            assertEquals(p2.expected().toRecommendations(), decisionCaptor.getValue().recommendations());

            // M07: practice quiz assesses S10 only -> only S10 is updated; S08, S09 and S11..S20 retain prior state.
            UUID s10 = p2.skills().get(9).id();
            UUID practiceS10 = p2.learningGainSimulation().orElseThrow().quizId();
            when(attempts.readLatestSkillEvidence(p2.courseId(), p2.learnerId(), Set.of(s10)))
                    .thenReturn(new LatestSkillEvidence(p2.courseId(), p2.learnerId(),
                            Map.of(s10, skillEvidence(s10, practiceS10, 6, 6))));
            Map<UUID, MasteryState> afterS10 = new LinkedHashMap<>(onlyStoredStates(p2.expected().masteryBySkill()));
            afterS10.put(s10, MasteryState.MASTERED);
            when(masteries.findStates(p2.learnerId(), allSkills)).thenReturn(afterS10);

            List<AnswerEvidence> s10Answers = List.of(
                    new AnswerEvidence(UUID.randomUUID(), 1, s10, true),
                    new AnswerEvidence(UUID.randomUUID(), 2, s10, true),
                    new AnswerEvidence(UUID.randomUUID(), 3, s10, true),
                    new AnswerEvidence(UUID.randomUUID(), 4, s10, true),
                    new AnswerEvidence(UUID.randomUUID(), 5, s10, true),
                    new AnswerEvidence(UUID.randomUUID(), 6, s10, true));

            service.applySubmittedEvidence(new QuizSubmittedEvent(
                    UUID.randomUUID(), p2.learnerId(), p2.courseId(), practiceS10, "practice",
                    1, T0.plusSeconds(3600), T0.plusSeconds(4200), T0.plusSeconds(3900), s10Answers));

            verify(masteries).storeState(p2.learnerId(), s10, MasteryState.MASTERED);
            UUID s08 = p2.skills().get(7).id();
            verify(masteries, never()).storeState(p2.learnerId(), s08, MasteryState.MASTERED);
        }

        @Test
        void m11OrdersEqualSubmittedAtDeterministicallyByStartedAtQuizIdAndAttemptNumber() {
            // ADR005 §6.1 lexicographic tuple: (submitted_at, started_at, lowercase quiz_id, attempt_number) ascending.
            Comparator<AttemptTuple> tupleOrder = Comparator
                    .comparing(AttemptTuple::submittedAt)
                    .thenComparing(AttemptTuple::startedAt)
                    .thenComparing(tuple -> tuple.quizId().toString().toLowerCase(Locale.ROOT))
                    .thenComparingInt(AttemptTuple::attemptNumber);

            UUID quizLower = UUID.fromString("00000000-0000-4000-8000-00000000000a");
            UUID quizUpper = UUID.fromString("00000000-0000-4000-8000-00000000000b");
            Instant submitted = T0.plusSeconds(600);

            AttemptTuple earlierStart = new AttemptTuple(submitted, T0, quizUpper, 9, 6, 6);
            AttemptTuple sameStartSmallerQuiz = new AttemptTuple(submitted, T0.plusSeconds(60), quizLower, 5, 6, 6);
            AttemptTuple sameStartLargerQuizLowerNum = new AttemptTuple(submitted, T0.plusSeconds(60), quizUpper, 1, 6, 6);
            AttemptTuple sameStartLargerQuizHigherNum = new AttemptTuple(submitted, T0.plusSeconds(60), quizUpper, 2, 0, 1);

            AttemptTuple selected = Stream.of(
                            earlierStart,
                            sameStartSmallerQuiz,
                            sameStartLargerQuizLowerNum,
                            sameStartLargerQuizHigherNum)
                    .max(tupleOrder)
                    .orElseThrow();

            assertEquals(sameStartLargerQuizHigherNum, selected);
            ClassificationThresholds thresholds = thresholds(1, 2, 4, 5);
            MasteryState state = classifier.classify(
                    calculator.calculate(new SkillEvidence(
                            UUID.randomUUID(), UUID.randomUUID(), selected.correct(), selected.total())),
                    thresholds);
            assertEquals(MasteryState.WEAK, state);
        }

        private record AttemptTuple(
                Instant submittedAt,
                Instant startedAt,
                UUID quizId,
                int attemptNumber,
                int correct,
                int total) {
        }
    }

    private static ClassificationThresholds thresholds(
            int weakNum, int weakDen, int masteredNum, int masteredDen) {
        return new ClassificationThresholds(
                new RationalThreshold(weakNum, weakDen),
                new RationalThreshold(masteredNum, masteredDen));
    }

    private static ClassificationThresholds toClassificationThresholds(MasteryThresholds thresholds) {
        return thresholds(
                thresholds.weakNumerator(),
                thresholds.weakDenominator(),
                thresholds.masteredNumerator(),
                thresholds.masteredDenominator());
    }

    private static Map<UUID, MasteryState> onlyStoredStates(Map<UUID, MasteryState> full) {
        Map<UUID, MasteryState> stored = new LinkedHashMap<>();
        full.forEach((skillId, state) -> {
            if (state != MasteryState.UNKNOWN) {
                stored.put(skillId, state);
            }
        });
        return Map.copyOf(stored);
    }

    private static AttemptService.SkillEvidence skillEvidence(
            UUID skillId, UUID quizId, int correct, int total) {
        BigDecimal percentage = BigDecimal.valueOf(correct)
                .multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(total), 2, RoundingMode.HALF_UP);
        return new AttemptService.SkillEvidence(
                skillId, UUID.randomUUID(), quizId, 1, T0, T0.plusSeconds(300), correct, total, percentage);
    }
}
