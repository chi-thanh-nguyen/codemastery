package com.codemastery.modules.adaptive.evaluation;

import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.DecisionContext;
import com.codemastery.modules.adaptive.application.mastery.MasteryCalculator;
import com.codemastery.modules.adaptive.application.mastery.MasteryCalculator.MasteryEvidenceRate;
import com.codemastery.modules.adaptive.application.mastery.MasteryCalculator.SkillEvidence;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.ClassificationThresholds;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision.Recommendation;
import com.codemastery.modules.adaptive.domain.model.MasteryState;
import com.codemastery.modules.adaptive.domain.model.MasteryThresholds;
import com.codemastery.modules.adaptive.domain.model.RecommendationType;
import com.codemastery.modules.adaptive.domain.model.SkillGraph;
import com.codemastery.support.ScenarioLoader;
import com.codemastery.support.ScenarioLoader.AdaptiveScenario;
import com.codemastery.support.ScenarioLoader.DiscriminatingVariantSpec;
import com.codemastery.support.ScenarioLoader.PathDivergence;
import com.codemastery.support.ScenarioLoader.PrerequisiteSpec;
import com.codemastery.support.ScenarioLoader.SkillSpec;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * QA05 deterministic adaptive scenario verification and CT36 rule-level evaluation across the
 * approved SD03 {@code final-v1} learner profiles (ADR013 §§5–6, §16.1; ADR005 §13.4 B1-O16).
 */
class AdaptiveProfileScenarioTest {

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

        AdaptiveDecision reference = independentOracle(scenario, mastery, Set.of());
        assertEquals(scenario.expected().toRecommendations(), reference.recommendations());
        assertEquals(scenario.expected().testOutLessonIds(), reference.testOutLessonIds());
        DecisionContext context = scenario.toDecisionContext(mastery, Set.of());
        AdaptiveDecision decision = decisionEngine.decide(context);
        PathDivergence divergence = scenario.computeDivergence(decision, Set.of());

        assertAll(
                () -> assertEquals(scenario.expected().testOutLessonIds(), decision.testOutLessonIds()),
                () -> assertEquals(scenario.expected().toRecommendations(), decision.recommendations()),
                () -> assertEquals(scenario.expected().divergence(), divergence));
    }

    @Test
    void contrastingProfilesProduceDifferentPathsMasteryMapsAndWarningLists() {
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

        // Warning-list verification only; actual Lesson access is exercised in the integrated P2 case.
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

        Map<UUID, MasteryState> mastery = p2.toMasteryMap(calculator, classifier, p2.toClassificationThresholds());
        assertEquals(p2.expected().masteryBySkill(), mastery);
        assertEquals(mastery, p2r.expected().masteryBySkill());
        assertEquals(p2r.expected().toRecommendations(), independentOracle(p2, mastery, p2r.completedLessonIds()).recommendations());
        AdaptiveDecision decision = decisionEngine.decide(
                p2.toDecisionContext(mastery, p2r.completedLessonIds()));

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

    static Stream<Arguments> gapCases() {
        return java.util.stream.IntStream.range(0, 24).boxed().flatMap(index -> Stream.of(
                Arguments.of(String.format(java.util.Locale.ROOT, "G%02d", index + 1), index, false),
                Arguments.of(String.format(java.util.Locale.ROOT, "G′%02d", index + 1), index, true)));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("gapCases")
    void ruleLevelRoutingCorrectness(String name, int index, boolean review) {
        AdaptiveScenario topology = ScenarioLoader.loadDefaultProfiles().getFirst();
        // Loader separately pins exact edge identities and table order, rather than merely counting edges.
        PrerequisiteSpec edge = topology.prerequisites().get(index);
        Map<UUID, MasteryState> states = new LinkedHashMap<>();
        for (SkillSpec skill : topology.skills()) states.put(skill.id(), MasteryState.MASTERED);
        states.put(edge.skillId(), MasteryState.WEAK);
        states.put(edge.prerequisiteSkillId(), MasteryState.WEAK);
        UUID target = topology.lessonIdOfSkill(edge.prerequisiteSkillId());
        UUID weakLesson = topology.lessonIdOfSkill(edge.skillId());
        Set<UUID> completed = review ? Set.of(target) : Set.of();
        List<UUID> skips = topology.lessons().stream().map(ScenarioLoader.LessonSpec::id)
                .filter(l -> !l.equals(target) && !l.equals(weakLesson)).toList();
        Recommendation expected = new Recommendation(RecommendationType.REMEDIAL, target,
                remedialReason(topology.skillName(edge.skillId()), topology.skillName(edge.prerequisiteSkillId())));
        // Check the independently reimplemented contract oracle before running the production engine.
        var reference = independentOracle(topology, states, completed);
        assertEquals(expected, reference.recommendations().getLast());
        assertEquals(skips, reference.testOutLessonIds());
        AdaptiveDecision actual = decisionEngine.decide(topology.toDecisionContext(states, completed));
        assertEquals(reference, actual, name);
        assertEquals(review ? 1 : 0, topology.computeDivergence(actual, completed).inserted());
        if (review) {
            assertEquals(weakLesson, topology.firstIncompleteLinearLessonId(actual, completed).orElseThrow());
            assertNotEquals(weakLesson, actual.recommendations().getLast().targetLessonId());
        }
        System.out.println("CT36 rule " + name + " PASS target=" + target + " review=" + review);
    }

    /**
     * Independent ADR011 §7 reference for the approved one-Lesson/one-Skill dataset.
     * It walks canonical Lesson indices, with no production routing/resolver/reason helpers.
     * This author-side reference still requires the distinct CT36 oracle reviewer.
     */
    private static AdaptiveDecision independentOracle(AdaptiveScenario s, Map<UUID,MasteryState> states, Set<UUID> completed) {
        List<UUID> skipped = new java.util.ArrayList<>();
        List<Recommendation> rows = new java.util.ArrayList<>();
        for (int i = 0; i < 20; i++) {
            UUID lesson = s.lessons().get(i).id();
            if (!completed.contains(lesson) && states.get(s.skills().get(i).id()) == MasteryState.MASTERED) {
                skipped.add(lesson);
                rows.add(new Recommendation(RecommendationType.SKIP, lesson,
                        "Tested out: you have mastered every skill in this lesson (\"" + s.skills().get(i).name() + "\")."));
            }
        }
        for (var weak : s.skills()) if (states.get(weak.id()) == MasteryState.WEAK) {
            Set<UUID> prerequisites = s.prerequisites().stream().filter(e -> e.skillId().equals(weak.id()))
                    .map(PrerequisiteSpec::prerequisiteSkillId).collect(java.util.stream.Collectors.toSet());
            for (int i = 0; i < 20; i++) {
                var prerequisite = s.skills().get(i);
                if (prerequisites.contains(prerequisite.id()) && states.get(prerequisite.id()) != MasteryState.MASTERED) {
                    rows.add(new Recommendation(RecommendationType.REMEDIAL, s.lessons().get(i).id(),
                            remedialReason(weak.name(), prerequisite.name())));
                    return new AdaptiveDecision(skipped, rows);
                }
            }
        }
        for (var lesson : s.lessons()) if (!completed.contains(lesson.id()) && !skipped.contains(lesson.id())) {
            rows.add(new Recommendation(RecommendationType.CONTINUE, lesson.id(), "Continue with the next lesson in the course order."));
            break;
        }
        return new AdaptiveDecision(skipped, rows);
    }

    static Stream<String> malformedFixtures() {
        return Stream.of("cycle", "multi-cycle", "long-cycle", "edge-order", "edge-id", "edge-duplicate", "foreign-edge", "lesson-id",
                "chapter-id", "lesson-order", "mapping", "mapping-duplicate", "skill-name", "skill-id",
                "dataset", "policy", "profile-identity", "placement-scope", "negative-count", "fractional-count",
                "variant-mastery", "variant-completion", "gain-quiz", "gain-count", "expected-target",
                "duplicate-field", "unknown-field", "trailing-json", "bad-uuid", "duplicate-completion");
    }

    @ParameterizedTest(name = "loader rejects {0}")
    @MethodSource("malformedFixtures")
    @SuppressWarnings("unchecked")
    void rejectsMalformedAndDriftingFixtures(String kind) throws Exception {
        var mapper = tools.jackson.databind.json.JsonMapper.builder().build();
        byte[] bytes;
        try (var in = getClass().getClassLoader().getResourceAsStream("adaptive-scenarios/p2-loops-gap.json")) {
            bytes = in.readAllBytes();
        }
        Map<String, Object> root = mapper.readValue(bytes, Map.class);
        var edges = (List<Map<String, Object>>) root.get("prerequisites");
        var lessons = (List<Map<String, Object>>) root.get("lessons");
        var skills = (List<Map<String, Object>>) root.get("skills");
        var mappings = (List<Map<String, Object>>) root.get("mappings");
        var evidence = (List<Map<String, Object>>) root.get("placementEvidence");
        var variant = (Map<String, Object>) root.get("discriminatingVariant");
        var gain = (Map<String, Object>) root.get("learningGainSimulation");
        var expected = (Map<String, Object>) root.get("expected");
        switch (kind) {
            case "cycle" -> edges.getFirst().put("prerequisiteSkillId", edges.getFirst().get("skillId"));
            case "multi-cycle" -> edges.getFirst().put("prerequisiteSkillId", skills.get(2).get("id"));
            case "long-cycle" -> edges.getFirst().put("prerequisiteSkillId", skills.get(19).get("id"));
            case "edge-order" -> java.util.Collections.swap(edges, 9, 10);
            case "edge-id" -> edges.getFirst().put("id", UUID.randomUUID().toString());
            case "edge-duplicate" -> edges.add(new LinkedHashMap<>(edges.getFirst()));
            case "foreign-edge" -> edges.getFirst().put("skillId", UUID.randomUUID().toString());
            case "lesson-id" -> lessons.getFirst().put("id", UUID.randomUUID().toString());
            case "chapter-id" -> lessons.getFirst().put("chapterId", UUID.randomUUID().toString());
            case "lesson-order" -> java.util.Collections.swap(lessons, 0, 1);
            case "mapping" -> mappings.getFirst().put("lessonId", lessons.get(1).get("id"));
            case "mapping-duplicate" -> mappings.set(1, new LinkedHashMap<>(mappings.getFirst()));
            case "skill-name" -> skills.getFirst().put("name", "Wrong name");
            case "skill-id" -> skills.getFirst().put("id", skills.get(1).get("id"));
            case "dataset" -> root.put("dataset", "invented-v1");
            case "policy" -> ((Map<String, Object>) root.get("policy")).put("minimumQuestionsPerSkill", 7);
            case "profile-identity" -> root.put("learnerId", UUID.randomUUID().toString());
            case "placement-scope" -> evidence.getFirst().put("skillId", skills.get(10).get("id"));
            case "negative-count" -> evidence.getFirst().put("correctCount", -1);
            case "fractional-count" -> evidence.getFirst().put("answeredCount", 2.5);
            case "variant-mastery" -> ((Map<String,Object>) ((Map<String,Object>) variant.get("expected"))
                    .get("masteryBySkill")).put((String) skills.get(7).get("id"), "learning");
            case "variant-completion" -> variant.put("completedLessonIds", List.of(lessons.get(8).get("id")));
            case "gain-quiz" -> gain.put("quizId", root.get("placementQuizId"));
            case "gain-count" -> gain.put("postCorrect", 5);
            case "expected-target" -> ((List<Map<String,Object>>) expected.get("recommendations"))
                    .getLast().put("targetLessonId", UUID.randomUUID().toString());
            case "unknown-field" -> root.put("unknown", true);
            case "bad-uuid" -> {
                String canonical = (String) root.get("courseId");
                String uppercase = canonical.toUpperCase(java.util.Locale.ROOT);
                assertNotEquals(canonical, uppercase);
                assertEquals(UUID.fromString(canonical), UUID.fromString(uppercase));
                root.put("courseId", uppercase);
            }
            case "duplicate-completion" -> variant.put("completedLessonIds", List.of(lessons.get(7).get("id"), lessons.get(7).get("id")));
            default -> { }
        }
        String text = mapper.writeValueAsString(root);
        if (kind.equals("duplicate-field")) text = text.replaceFirst("\\{", "{\"dataset\":\"final-v1\",");
        if (kind.equals("trailing-json")) text += " {}";
        byte[] invalid = text.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        var failure = org.junit.jupiter.api.Assertions.assertThrows(IllegalArgumentException.class, () -> ScenarioLoader.parse(invalid), kind);
        if (kind.endsWith("cycle")) assertEquals("Prerequisite cycle", failure.getMessage());
        if (kind.equals("bad-uuid")) {
            assertTrue(failure.getMessage().startsWith("Invalid UUID in courseId:"));
            assertTrue(failure.getCause().getMessage().startsWith("courseId must be canonical lowercase UUID:"));
        }
    }

    @Nested
    class ClassificationAndSmallSampleControls {

        static Stream<Arguments> classificationBoundaryControls() {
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
        @MethodSource("classificationBoundaryControls")
        void classifiesBoundaryControlsWithoutClaimingIntegratedEvidence(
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
        void policyWithoutAnIntegerLearningBucketHasNoApplicableM09Score() {
            var policy = thresholds(2, 5, 1, 2);
            for (int k = 0; k <= 6; k++) {
                assertNotEquals(MasteryState.LEARNING, classifier.classify(calculator.calculate(
                        new SkillEvidence(UUID.randomUUID(), UUID.randomUUID(), k, 6)), policy));
            }
        }
    }

    /** CT36/CT07 reason oracle, deliberately independent of RecommendationReasonBuilder. */
    private static String remedialReason(String skill, String prerequisite) {
        return "Review this lesson first: your skill \"" + skill
                + "\" is Weak and its prerequisite \"" + prerequisite + "\" is not yet Mastered.";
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

}
