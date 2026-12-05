package com.codemastery.support;

import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.DecisionContext;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.LessonInput;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.PrerequisiteInput;
import com.codemastery.modules.adaptive.application.mastery.MasteryCalculator;
import com.codemastery.modules.adaptive.application.mastery.MasteryCalculator.MasteryEvidenceRate;
import com.codemastery.modules.adaptive.application.mastery.MasteryCalculator.SkillEvidence;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.ClassificationThresholds;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision.Recommendation;
import com.codemastery.modules.adaptive.domain.model.LessonSkill;
import com.codemastery.modules.adaptive.domain.model.MasteryState;
import com.codemastery.modules.adaptive.domain.model.MasteryThresholds;
import com.codemastery.modules.adaptive.domain.model.RecommendationType;
import com.codemastery.modules.adaptive.domain.model.Skill;
import com.codemastery.modules.adaptive.domain.model.SkillGraph;
import com.codemastery.modules.adaptive.domain.model.SkillPrerequisite;
import com.codemastery.modules.course.application.service.LessonProgressService.LessonState;
import com.codemastery.support.fixtures.SkillGraphFixtures;
import tools.jackson.core.JacksonException;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Loads deterministic CT36 adaptive scenario fixtures from classpath JSON resources with strict
 * field and invariant validation.
 */
public final class ScenarioLoader {

    public static final List<String> DEFAULT_PROFILE_PATHS = List.of(
            "adaptive-scenarios/p1-strong-foundation.json",
            "adaptive-scenarios/p2-loops-gap.json",
            "adaptive-scenarios/p3-complete-beginner.json");

    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();

    private static final Set<String> ROOT_FIELDS = Set.of(
            "profileId", "displayName", "dataset", "courseId", "learnerId", "enrollmentId",
            "placementQuizId", "policy", "lessons", "skills", "prerequisites", "mappings",
            "placementEvidence", "expected", "discriminatingVariant", "learningGainSimulation");
    private static final Set<String> POLICY_FIELDS = Set.of("weak", "mastered", "minimumQuestionsPerSkill");
    private static final Set<String> RATIONAL_FIELDS = Set.of("numerator", "denominator");
    private static final Set<String> LESSON_FIELDS = Set.of(
            "id", "chapterId", "chapterPosition", "lessonPosition", "title");
    private static final Set<String> SKILL_FIELDS = Set.of("id", "name", "description");
    private static final Set<String> PREREQUISITE_FIELDS = Set.of("id", "skillId", "prerequisiteSkillId");
    private static final Set<String> MAPPING_FIELDS = Set.of("id", "lessonId", "skillId");
    private static final Set<String> EVIDENCE_FIELDS = Set.of("skillId", "correctCount", "answeredCount");
    private static final Set<String> EXPECTED_FIELDS = Set.of(
            "masteryBySkill", "testOutLessonIds", "recommendations", "divergence");
    private static final Set<String> RECOMMENDATION_FIELDS = Set.of("type", "targetLessonId", "reason");
    private static final Set<String> DIVERGENCE_FIELDS = Set.of("skipped", "inserted", "total");
    private static final Set<String> VARIANT_FIELDS = Set.of(
            "name", "completedLessonIds", "firstIncompleteLinearLessonId", "expected");
    private static final Set<String> LEARNING_GAIN_FIELDS = Set.of(
            "quizId", "skillId", "completedLessonIds", "preCorrect", "preTotal",
            "postCorrect", "postTotal", "expectedPreState", "expectedPostState");

    private ScenarioLoader() {
    }

    public static List<AdaptiveScenario> loadDefaultProfiles() {
        return DEFAULT_PROFILE_PATHS.stream().map(ScenarioLoader::load).toList();
    }

    public static AdaptiveScenario load(String resourcePath) {
        if (resourcePath == null || resourcePath.isBlank()) {
            throw new IllegalArgumentException("resourcePath must not be blank");
        }
        byte[] bytes = readResourceBytes(resourcePath);
        JsonNode root;
        try {
            root = JSON.readTree(bytes);
        } catch (JacksonException invalid) {
            throw new IllegalArgumentException("Malformed scenario JSON: " + resourcePath, invalid);
        }
        requireObjectWithExactFields(root, ROOT_FIELDS, "scenario root");

        String profileId = requireNonBlankString(root.get("profileId"), "profileId");
        String displayName = requireNonBlankString(root.get("displayName"), "displayName");
        String dataset = requireNonBlankString(root.get("dataset"), "dataset");
        UUID courseId = requireUuid(root.get("courseId"), "courseId");
        UUID learnerId = requireUuid(root.get("learnerId"), "learnerId");
        UUID enrollmentId = requireUuid(root.get("enrollmentId"), "enrollmentId");
        UUID placementQuizId = requireUuid(root.get("placementQuizId"), "placementQuizId");
        MasteryThresholds policy = parsePolicy(root.get("policy"));
        List<LessonSpec> lessons = parseLessons(root.get("lessons"));
        List<SkillSpec> skills = parseSkills(root.get("skills"));
        List<PrerequisiteSpec> prerequisites = parsePrerequisites(root.get("prerequisites"));
        List<LessonMappingSpec> mappings = parseMappings(root.get("mappings"));
        List<SkillEvidenceSpec> placementEvidence = parsePlacementEvidence(root.get("placementEvidence"));
        ExpectedOutcome expected = parseExpectedOutcome(root.get("expected"), skills);
        Optional<DiscriminatingVariantSpec> discriminatingVariant = parseVariant(root.get("discriminatingVariant"), skills);
        Optional<LearningGainSimulationSpec> learningGainSimulation = parseLearningGain(root.get("learningGainSimulation"));

        return new AdaptiveScenario(
                profileId, displayName, dataset, courseId, learnerId, enrollmentId, placementQuizId,
                policy, lessons, skills, prerequisites, mappings, placementEvidence,
                expected, discriminatingVariant, learningGainSimulation);
    }

    private static byte[] readResourceBytes(String resourcePath) {
        try (InputStream stream = ScenarioLoader.class.getClassLoader().getResourceAsStream(resourcePath)) {
            if (stream == null) {
                throw new IllegalArgumentException("Scenario resource not found: " + resourcePath);
            }
            return stream.readAllBytes();
        } catch (IOException unreadable) {
            throw new IllegalArgumentException("Unable to read scenario resource: " + resourcePath, unreadable);
        }
    }

    private static MasteryThresholds parsePolicy(JsonNode node) {
        requireObjectWithExactFields(node, POLICY_FIELDS, "policy");
        int[] weak = parseRational(node.get("weak"), "policy.weak");
        int[] mastered = parseRational(node.get("mastered"), "policy.mastered");
        int minQuestions = requirePositiveInt(node.get("minimumQuestionsPerSkill"), "minimumQuestionsPerSkill");
        return new MasteryThresholds(weak[0], weak[1], mastered[0], mastered[1], minQuestions);
    }

    private static int[] parseRational(JsonNode node, String context) {
        requireObjectWithExactFields(node, RATIONAL_FIELDS, context);
        int numerator = requirePositiveInt(node.get("numerator"), context + ".numerator");
        int denominator = requirePositiveInt(node.get("denominator"), context + ".denominator");
        return new int[] { numerator, denominator };
    }

    private static List<LessonSpec> parseLessons(JsonNode node) {
        JsonNode array = requireNonEmptyArray(node, "lessons");
        List<LessonSpec> result = new ArrayList<>(array.size());
        Set<UUID> seenIds = new HashSet<>();
        int prevChapter = 0;
        int prevLesson = 0;
        for (JsonNode item : array) {
            requireObjectWithExactFields(item, LESSON_FIELDS, "lessons[]");
            UUID id = requireUuid(item.get("id"), "lessons[].id");
            if (!seenIds.add(id)) {
                throw new IllegalArgumentException("Duplicate lesson ID in scenario: " + id);
            }
            UUID chapterId = requireUuid(item.get("chapterId"), "lessons[].chapterId");
            int chapterPos = requirePositiveInt(item.get("chapterPosition"), "lessons[].chapterPosition");
            int lessonPos = requirePositiveInt(item.get("lessonPosition"), "lessons[].lessonPosition");
            if (chapterPos < prevChapter || (chapterPos == prevChapter && lessonPos <= prevLesson)) {
                throw new IllegalArgumentException("Lessons must be in strictly ascending canonical order");
            }
            prevChapter = chapterPos;
            prevLesson = lessonPos;
            String title = requireNonBlankString(item.get("title"), "lessons[].title");
            result.add(new LessonSpec(id, chapterId, chapterPos, lessonPos, title));
        }
        return List.copyOf(result);
    }

    private static List<SkillSpec> parseSkills(JsonNode node) {
        JsonNode array = requireNonEmptyArray(node, "skills");
        List<SkillSpec> result = new ArrayList<>(array.size());
        Set<UUID> seenIds = new HashSet<>();
        for (JsonNode item : array) {
            requireObjectWithExactFields(item, SKILL_FIELDS, "skills[]");
            UUID id = requireUuid(item.get("id"), "skills[].id");
            if (!seenIds.add(id)) {
                throw new IllegalArgumentException("Duplicate skill ID in scenario: " + id);
            }
            String name = requireNonBlankString(item.get("name"), "skills[].name");
            String description = requireNullableNonBlankString(item.get("description"), "skills[].description");
            result.add(new SkillSpec(id, name, description));
        }
        return List.copyOf(result);
    }

    private static List<PrerequisiteSpec> parsePrerequisites(JsonNode node) {
        JsonNode array = requireArray(node, "prerequisites");
        List<PrerequisiteSpec> result = new ArrayList<>(array.size());
        for (JsonNode item : array) {
            requireObjectWithExactFields(item, PREREQUISITE_FIELDS, "prerequisites[]");
            result.add(new PrerequisiteSpec(
                    requireUuid(item.get("id"), "prerequisites[].id"),
                    requireUuid(item.get("skillId"), "prerequisites[].skillId"),
                    requireUuid(item.get("prerequisiteSkillId"), "prerequisites[].prerequisiteSkillId")));
        }
        return List.copyOf(result);
    }

    private static List<LessonMappingSpec> parseMappings(JsonNode node) {
        JsonNode array = requireNonEmptyArray(node, "mappings");
        List<LessonMappingSpec> result = new ArrayList<>(array.size());
        for (JsonNode item : array) {
            requireObjectWithExactFields(item, MAPPING_FIELDS, "mappings[]");
            result.add(new LessonMappingSpec(
                    requireUuid(item.get("id"), "mappings[].id"),
                    requireUuid(item.get("lessonId"), "mappings[].lessonId"),
                    requireUuid(item.get("skillId"), "mappings[].skillId")));
        }
        return List.copyOf(result);
    }

    private static List<SkillEvidenceSpec> parsePlacementEvidence(JsonNode node) {
        JsonNode array = requireArray(node, "placementEvidence");
        List<SkillEvidenceSpec> result = new ArrayList<>(array.size());
        Set<UUID> seenSkills = new HashSet<>();
        for (JsonNode item : array) {
            requireObjectWithExactFields(item, EVIDENCE_FIELDS, "placementEvidence[]");
            UUID skillId = requireUuid(item.get("skillId"), "placementEvidence[].skillId");
            if (!seenSkills.add(skillId)) {
                throw new IllegalArgumentException("Duplicate skill in placementEvidence: " + skillId);
            }
            int correctCount = requireNonNegativeInt(item.get("correctCount"), "placementEvidence[].correctCount");
            int answeredCount = requirePositiveInt(item.get("answeredCount"), "placementEvidence[].answeredCount");
            if (correctCount > answeredCount) {
                throw new IllegalArgumentException("correctCount exceeds answeredCount for skill " + skillId);
            }
            result.add(new SkillEvidenceSpec(skillId, correctCount, answeredCount));
        }
        return List.copyOf(result);
    }

    private static ExpectedOutcome parseExpectedOutcome(JsonNode node, List<SkillSpec> skills) {
        requireObjectWithExactFields(node, EXPECTED_FIELDS, "expected");
        Map<UUID, MasteryState> mastery = parseMasteryMap(node.get("masteryBySkill"), skills);
        List<UUID> testOutLessonIds = parseUuidList(node.get("testOutLessonIds"), "expected.testOutLessonIds");
        List<ExpectedRecommendationSpec> recommendations = parseRecommendations(node.get("recommendations"));
        PathDivergence divergence = parseDivergence(node.get("divergence"));
        return new ExpectedOutcome(mastery, testOutLessonIds, recommendations, divergence);
    }

    private static Map<UUID, MasteryState> parseMasteryMap(JsonNode node, List<SkillSpec> skills) {
        if (node == null || !node.isObject()) {
            throw new IllegalArgumentException("expected.masteryBySkill must be a JSON object");
        }
        Map<UUID, MasteryState> mastery = new LinkedHashMap<>();
        for (String key : node.propertyNames()) {
            UUID skillId = parseCanonicalUuid(key, "masteryBySkill key");
            MasteryState state = parseMasteryState(requireNonBlankString(node.get(key), "masteryBySkill." + key));
            mastery.put(skillId, state);
        }
        Set<UUID> expectedSkillIds = skills.stream().map(SkillSpec::id).collect(java.util.stream.Collectors.toSet());
        if (!mastery.keySet().equals(expectedSkillIds)) {
            throw new IllegalArgumentException("masteryBySkill must define a state for every scenario skill");
        }
        return Map.copyOf(mastery);
    }

    private static List<ExpectedRecommendationSpec> parseRecommendations(JsonNode node) {
        JsonNode array = requireArray(node, "expected.recommendations");
        List<ExpectedRecommendationSpec> result = new ArrayList<>(array.size());
        for (JsonNode item : array) {
            requireObjectWithExactFields(item, RECOMMENDATION_FIELDS, "expected.recommendations[]");
            RecommendationType type = parseRecommendationType(
                    requireNonBlankString(item.get("type"), "recommendations[].type"));
            UUID targetLessonId = requireUuid(item.get("targetLessonId"), "recommendations[].targetLessonId");
            String reason = requireNonBlankString(item.get("reason"), "recommendations[].reason");
            result.add(new ExpectedRecommendationSpec(type, targetLessonId, reason));
        }
        return List.copyOf(result);
    }

    private static PathDivergence parseDivergence(JsonNode node) {
        requireObjectWithExactFields(node, DIVERGENCE_FIELDS, "expected.divergence");
        int skipped = requireNonNegativeInt(node.get("skipped"), "divergence.skipped");
        int inserted = requireNonNegativeInt(node.get("inserted"), "divergence.inserted");
        int total = requireNonNegativeInt(node.get("total"), "divergence.total");
        if (skipped + inserted != total) {
            throw new IllegalArgumentException("divergence.total must equal skipped + inserted");
        }
        return new PathDivergence(skipped, inserted, total);
    }

    private static Optional<DiscriminatingVariantSpec> parseVariant(JsonNode node, List<SkillSpec> skills) {
        if (node == null || node.isNull()) {
            return Optional.empty();
        }
        requireObjectWithExactFields(node, VARIANT_FIELDS, "discriminatingVariant");
        String name = requireNonBlankString(node.get("name"), "discriminatingVariant.name");
        List<UUID> completedLessonIds = parseUuidList(
                node.get("completedLessonIds"), "discriminatingVariant.completedLessonIds");
        UUID firstIncompleteLinearLessonId = requireUuid(
                node.get("firstIncompleteLinearLessonId"), "discriminatingVariant.firstIncompleteLinearLessonId");
        ExpectedOutcome expected = parseExpectedOutcome(node.get("expected"), skills);
        return Optional.of(new DiscriminatingVariantSpec(
                name, Set.copyOf(completedLessonIds), firstIncompleteLinearLessonId, expected));
    }

    private static Optional<LearningGainSimulationSpec> parseLearningGain(JsonNode node) {
        if (node == null || node.isNull()) {
            return Optional.empty();
        }
        requireObjectWithExactFields(node, LEARNING_GAIN_FIELDS, "learningGainSimulation");
        UUID quizId = requireUuid(node.get("quizId"), "learningGainSimulation.quizId");
        UUID skillId = requireUuid(node.get("skillId"), "learningGainSimulation.skillId");
        Set<UUID> completedLessonIds = Set.copyOf(parseUuidList(
                node.get("completedLessonIds"), "learningGainSimulation.completedLessonIds"));
        int preCorrect = requireNonNegativeInt(node.get("preCorrect"), "learningGainSimulation.preCorrect");
        int preTotal = requirePositiveInt(node.get("preTotal"), "learningGainSimulation.preTotal");
        int postCorrect = requireNonNegativeInt(node.get("postCorrect"), "learningGainSimulation.postCorrect");
        int postTotal = requirePositiveInt(node.get("postTotal"), "learningGainSimulation.postTotal");
        if (preCorrect > preTotal || postCorrect > postTotal) {
            throw new IllegalArgumentException("learningGainSimulation correct counts cannot exceed totals");
        }
        MasteryState expectedPreState = parseMasteryState(
                requireNonBlankString(node.get("expectedPreState"), "learningGainSimulation.expectedPreState"));
        MasteryState expectedPostState = parseMasteryState(
                requireNonBlankString(node.get("expectedPostState"), "learningGainSimulation.expectedPostState"));
        return Optional.of(new LearningGainSimulationSpec(
                quizId, skillId, completedLessonIds, preCorrect, preTotal,
                postCorrect, postTotal, expectedPreState, expectedPostState));
    }

    private static List<UUID> parseUuidList(JsonNode node, String context) {
        JsonNode array = requireArray(node, context);
        List<UUID> ids = new ArrayList<>(array.size());
        for (JsonNode item : array) {
            ids.add(requireUuid(item, context + "[]"));
        }
        return List.copyOf(ids);
    }

    private static MasteryState parseMasteryState(String code) {
        for (MasteryState candidate : MasteryState.values()) {
            if (candidate.getCode().equals(code)) {
                return candidate;
            }
        }
        throw new IllegalArgumentException("Unknown mastery state code: " + code);
    }

    private static RecommendationType parseRecommendationType(String code) {
        for (RecommendationType candidate : RecommendationType.values()) {
            if (candidate.getCode().equals(code)) {
                return candidate;
            }
        }
        throw new IllegalArgumentException("Unknown recommendation type code: " + code);
    }

    private static void requireObjectWithExactFields(JsonNode node, Set<String> expected, String context) {
        if (node == null || !node.isObject() || !expected.equals(Set.copyOf(node.propertyNames()))) {
            throw new IllegalArgumentException("Invalid object fields in " + context);
        }
    }

    private static JsonNode requireArray(JsonNode node, String context) {
        if (node == null || !node.isArray()) {
            throw new IllegalArgumentException(context + " must be an array");
        }
        return node;
    }

    private static JsonNode requireNonEmptyArray(JsonNode node, String context) {
        JsonNode array = requireArray(node, context);
        if (array.isEmpty()) {
            throw new IllegalArgumentException(context + " must not be empty");
        }
        return array;
    }

    private static String requireNonBlankString(JsonNode node, String context) {
        if (node == null || !node.isString() || node.asString().isBlank()) {
            throw new IllegalArgumentException(context + " must be a non-blank string");
        }
        return node.asString();
    }

    private static String requireNullableNonBlankString(JsonNode node, String context) {
        if (node == null || node.isNull()) {
            return null;
        }
        return requireNonBlankString(node, context);
    }

    private static UUID requireUuid(JsonNode node, String context) {
        return parseCanonicalUuid(requireNonBlankString(node, context), context);
    }

    private static UUID parseCanonicalUuid(String raw, String context) {
        try {
            UUID parsed = UUID.fromString(raw);
            if (!parsed.toString().equals(raw)) {
                throw new IllegalArgumentException(context + " must be canonical lowercase UUID: " + raw);
            }
            return parsed;
        } catch (IllegalArgumentException invalid) {
            throw new IllegalArgumentException("Invalid UUID in " + context + ": " + raw, invalid);
        }
    }

    private static int requirePositiveInt(JsonNode node, String context) {
        if (node == null || !node.isIntegralNumber() || !node.canConvertToInt() || node.asInt() <= 0) {
            throw new IllegalArgumentException(context + " must be a positive 32-bit integer");
        }
        return node.asInt();
    }

    private static int requireNonNegativeInt(JsonNode node, String context) {
        if (node == null || !node.isIntegralNumber() || !node.canConvertToInt() || node.asInt() < 0) {
            throw new IllegalArgumentException(context + " must be a non-negative 32-bit integer");
        }
        return node.asInt();
    }

    public record AdaptiveScenario(
            String profileId,
            String displayName,
            String dataset,
            UUID courseId,
            UUID learnerId,
            UUID enrollmentId,
            UUID placementQuizId,
            MasteryThresholds policy,
            List<LessonSpec> lessons,
            List<SkillSpec> skills,
            List<PrerequisiteSpec> prerequisites,
            List<LessonMappingSpec> mappings,
            List<SkillEvidenceSpec> placementEvidence,
            ExpectedOutcome expected,
            Optional<DiscriminatingVariantSpec> discriminatingVariant,
            Optional<LearningGainSimulationSpec> learningGainSimulation) {

        public AdaptiveScenario {
            lessons = List.copyOf(lessons);
            skills = List.copyOf(skills);
            prerequisites = List.copyOf(prerequisites);
            mappings = List.copyOf(mappings);
            placementEvidence = List.copyOf(placementEvidence);
            Objects.requireNonNull(discriminatingVariant, "discriminatingVariant");
            Objects.requireNonNull(learningGainSimulation, "learningGainSimulation");
        }

        public List<Skill> toSkillModels() {
            return skills.stream()
                    .map(skill -> SkillGraphFixtures.skill(skill.id(), courseId, skill.name(), skill.description()))
                    .toList();
        }

        public List<SkillPrerequisite> toPrerequisiteModels() {
            return prerequisites.stream()
                    .map(edge -> SkillGraphFixtures.skillPrerequisite(
                            edge.id(), courseId, edge.skillId(), edge.prerequisiteSkillId()))
                    .toList();
        }

        public List<LessonSkill> toMappingModels() {
            return mappings.stream()
                    .map(mapping -> SkillGraphFixtures.lessonSkill(
                            mapping.id(), mapping.lessonId(), mapping.skillId()))
                    .toList();
        }

        public SkillGraph toSkillGraph() {
            return SkillGraphFixtures.skillGraph(
                    courseId, toSkillModels(), toPrerequisiteModels(), toMappingModels());
        }

        public ClassificationThresholds toClassificationThresholds() {
            return new ClassificationThresholds(
                    new RationalThreshold(policy.weakNumerator(), policy.weakDenominator()),
                    new RationalThreshold(policy.masteredNumerator(), policy.masteredDenominator()));
        }

        public Map<String, Object> toCoursePolicyMap() {
            return Map.of(
                    "weak", Map.of("numerator", policy.weakNumerator(), "denominator", policy.weakDenominator()),
                    "mastered", Map.of("numerator", policy.masteredNumerator(), "denominator", policy.masteredDenominator()),
                    "minimumQuestionsPerSkill", policy.minimumQuestionsPerSkill());
        }

        public List<LessonState> toLessonStates(Set<UUID> completedLessonIds, Set<UUID> masterySkippedLessonIds) {
            return lessons.stream()
                    .map(lesson -> new LessonState(
                            lesson.id(),
                            lesson.chapterId(),
                            lesson.chapterPosition(),
                            lesson.lessonPosition(),
                            completedLessonIds.contains(lesson.id()),
                            masterySkippedLessonIds.contains(lesson.id())))
                    .toList();
        }

        public Map<UUID, MasteryState> toMasteryMap(
                MasteryCalculator calculator,
                MasteryStateClassifier classifier,
                ClassificationThresholds thresholds) {
            Map<UUID, MasteryState> states = new LinkedHashMap<>(skills.size());
            for (SkillSpec skill : skills) {
                states.put(skill.id(), MasteryState.UNKNOWN);
            }
            for (SkillEvidenceSpec evidence : placementEvidence) {
                MasteryEvidenceRate rate = calculator.calculate(new SkillEvidence(
                        courseId, evidence.skillId(), evidence.correctCount(), evidence.answeredCount()));
                states.put(evidence.skillId(), classifier.classify(rate, thresholds));
            }
            return Map.copyOf(states);
        }

        public DecisionContext toDecisionContext(
                Map<UUID, MasteryState> masteryBySkill,
                Set<UUID> completedLessonIds) {
            Map<UUID, Set<UUID>> skillsByLesson = new LinkedHashMap<>();
            for (LessonSpec lesson : lessons) {
                skillsByLesson.put(lesson.id(), new LinkedHashSet<>());
            }
            for (LessonMappingSpec mapping : mappings) {
                Set<UUID> lessonSkills = skillsByLesson.get(mapping.lessonId());
                if (lessonSkills == null) {
                    throw new IllegalArgumentException("Mapping references unknown lesson: " + mapping.lessonId());
                }
                lessonSkills.add(mapping.skillId());
            }
            List<LessonInput> lessonInputs = lessons.stream()
                    .map(lesson -> new LessonInput(
                            lesson.id(),
                            completedLessonIds.contains(lesson.id()),
                            Set.copyOf(skillsByLesson.get(lesson.id()))))
                    .toList();
            List<PrerequisiteInput> prerequisiteInputs = prerequisites.stream()
                    .map(edge -> new PrerequisiteInput(edge.skillId(), edge.prerequisiteSkillId()))
                    .toList();
            Map<UUID, String> skillNames = new LinkedHashMap<>(skills.size());
            for (SkillSpec skill : skills) {
                skillNames.put(skill.id(), skill.name());
            }
            return new DecisionContext(
                    courseId, learnerId, lessonInputs, masteryBySkill, prerequisiteInputs, skillNames);
        }

        public Optional<UUID> firstIncompleteLinearLessonId(
                AdaptiveDecision decision,
                Set<UUID> completedLessonIds) {
            Set<UUID> skipped = Set.copyOf(decision.testOutLessonIds());
            for (LessonSpec lesson : lessons) {
                if (!completedLessonIds.contains(lesson.id()) && !skipped.contains(lesson.id())) {
                    return Optional.of(lesson.id());
                }
            }
            return Optional.empty();
        }

        public PathDivergence computeDivergence(AdaptiveDecision decision, Set<UUID> completedLessonIds) {
            int skipped = (int) decision.recommendations().stream()
                    .filter(rec -> rec.type() == RecommendationType.SKIP)
                    .count();
            int inserted = 0;
            if (!decision.recommendations().isEmpty()) {
                Recommendation last = decision.recommendations().getLast();
                if (last.type() == RecommendationType.REMEDIAL) {
                    UUID linearNext = firstIncompleteLinearLessonId(decision, completedLessonIds).orElse(null);
                    if (!last.targetLessonId().equals(linearNext)) {
                        inserted = 1;
                    }
                }
            }
            return new PathDivergence(skipped, inserted, skipped + inserted);
        }

        public String skillName(UUID skillId) {
            return skills.stream()
                    .filter(skill -> skill.id().equals(skillId))
                    .map(SkillSpec::name)
                    .findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("Unknown skill ID: " + skillId));
        }

        public UUID lessonIdOfSkill(UUID skillId) {
            return mappings.stream()
                    .filter(mapping -> mapping.skillId().equals(skillId))
                    .map(LessonMappingSpec::lessonId)
                    .findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("Unmapped skill ID: " + skillId));
        }
    }

    public record LessonSpec(UUID id, UUID chapterId, int chapterPosition, int lessonPosition, String title) {
    }

    public record SkillSpec(UUID id, String name, String description) {
    }

    public record PrerequisiteSpec(UUID id, UUID skillId, UUID prerequisiteSkillId) {
    }

    public record LessonMappingSpec(UUID id, UUID lessonId, UUID skillId) {
    }

    public record SkillEvidenceSpec(UUID skillId, int correctCount, int answeredCount) {
    }

    public record ExpectedRecommendationSpec(RecommendationType type, UUID targetLessonId, String reason) {
        public Recommendation toRecommendation() {
            return new Recommendation(type, targetLessonId, reason);
        }
    }

    public record PathDivergence(int skipped, int inserted, int total) {
    }

    public record ExpectedOutcome(
            Map<UUID, MasteryState> masteryBySkill,
            List<UUID> testOutLessonIds,
            List<ExpectedRecommendationSpec> recommendations,
            PathDivergence divergence) {

        public ExpectedOutcome {
            masteryBySkill = Map.copyOf(masteryBySkill);
            testOutLessonIds = List.copyOf(testOutLessonIds);
            recommendations = List.copyOf(recommendations);
        }

        public List<Recommendation> toRecommendations() {
            return recommendations.stream().map(ExpectedRecommendationSpec::toRecommendation).toList();
        }
    }

    public record DiscriminatingVariantSpec(
            String name,
            Set<UUID> completedLessonIds,
            UUID firstIncompleteLinearLessonId,
            ExpectedOutcome expected) {

        public DiscriminatingVariantSpec {
            completedLessonIds = Set.copyOf(completedLessonIds);
        }
    }

    public record LearningGainSimulationSpec(
            UUID quizId,
            UUID skillId,
            Set<UUID> completedLessonIds,
            int preCorrect,
            int preTotal,
            int postCorrect,
            int postTotal,
            MasteryState expectedPreState,
            MasteryState expectedPostState) {

        public LearningGainSimulationSpec {
            completedLessonIds = Set.copyOf(completedLessonIds);
        }
    }
}
