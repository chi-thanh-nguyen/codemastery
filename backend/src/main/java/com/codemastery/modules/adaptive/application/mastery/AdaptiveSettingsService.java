package com.codemastery.modules.adaptive.application.mastery;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService.GraphSnapshot;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService.MappingReference;
import com.codemastery.modules.adaptive.application.skillgraph.SkillGraphService.SkillReference;
import com.codemastery.modules.adaptive.domain.model.MasteryThresholds;
import com.codemastery.modules.adaptive.domain.repository.LearnerSkillMasteryRepository;
import com.codemastery.modules.assessment.application.service.AttemptService;
import com.codemastery.modules.assessment.application.service.QuestionBankService;
import com.codemastery.modules.assessment.application.service.QuestionBankService.CoverageSnapshot;
import com.codemastery.modules.course.application.service.CourseManagementService;
import com.codemastery.modules.course.application.service.CourseManagementService.AdaptiveConfiguration;
import com.codemastery.modules.course.application.service.CourseStructureService;
import com.codemastery.modules.course.application.service.CourseStructureService.LessonReference;
import com.codemastery.modules.course.application.service.CourseStructureService.StructureSnapshot;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * AD08 / CT06.enablement adaptive settings and enablement use cases
 * (ADR005 §§7.1–7.2, 13.1–13.3, 15, 16.1).
 */
@Service
public class AdaptiveSettingsService {
    private static final int MAX_READINESS_PAGE_SIZE = 5;
    private static final Set<String> POLICY_KEYS = Set.of("weak", "mastered", "minimumQuestionsPerSkill");
    private static final Set<String> RATIONAL_KEYS = Set.of("numerator", "denominator");

    private final CourseManagementService courseConfiguration;
    private final CourseStructureService courseStructure;
    private final SkillGraphService skillGraph;
    private final QuestionBankService questionBank;
    private final AttemptService attempts;
    private final LearnerSkillMasteryRepository masteries;

    public AdaptiveSettingsService(
            CourseManagementService courseConfiguration,
            CourseStructureService courseStructure,
            SkillGraphService skillGraph,
            QuestionBankService questionBank,
            AttemptService attempts,
            LearnerSkillMasteryRepository masteries) {
        this.courseConfiguration = Objects.requireNonNull(courseConfiguration);
        this.courseStructure = Objects.requireNonNull(courseStructure);
        this.skillGraph = Objects.requireNonNull(skillGraph);
        this.questionBank = Objects.requireNonNull(questionBank);
        this.attempts = Objects.requireNonNull(attempts);
        this.masteries = Objects.requireNonNull(masteries);
    }

    /** ADR005 §§7.1, 13.1: owner-only read of stored intent/policy and its strong SHA-256 ETag. */
    public Configuration read(UUID courseId) {
        requireId(courseId);
        AdaptiveConfiguration stored = courseConfiguration.readAdaptiveConfiguration(courseId);
        StoredState state = validateStoredConfiguration(courseId, stored);
        String etag = computeEtag(courseId, state.adaptiveEnabled(), state.policy());
        return new Configuration(courseId, state.adaptiveEnabled(), state.policy(), etag);
    }

    /**
     * ADR005 §§13.1–13.2, 15, 16.1: fail-fast guarded full replacement with combined
     * If-Match / If-None-Match evaluation, pre-history threshold freeze and enablement readiness.
     */
    public Configuration update(
            UUID courseId,
            WritePreconditions preconditions,
            boolean adaptiveEnabled,
            Policy policy) {
        requireId(courseId);
        if (preconditions == null) {
            throw new IllegalArgumentException("Write preconditions must not be null");
        }
        if (policy == null) {
            throw new IllegalArgumentException("Policy must not be null");
        }
        Policy normalized = Policy.normalize(policy);

        return courseConfiguration.tryWithCourseConfigurationWrite(courseId, () -> {
            AdaptiveConfiguration currentRaw = courseConfiguration.readAdaptiveConfiguration(courseId);
            StoredState current = validateStoredConfiguration(courseId, currentRaw);
            String currentTag = computeEtag(courseId, current.adaptiveEnabled(), current.policy());

            evaluatePreconditions(preconditions, currentTag);

            if (thresholdsChanged(current.policy(), normalized)) {
                requireNoHistoryBeforeThresholdChange(courseId);
            }

            if (adaptiveEnabled) {
                requireEnablementReadiness(courseId, normalized.minimumQuestionsPerSkill());
            }

            Map<String, Object> serializedSettings = toStorageMap(normalized);
            courseConfiguration.writeAdaptiveConfiguration(courseId, currentRaw, adaptiveEnabled, serializedSettings);
            String updatedTag = computeEtag(courseId, adaptiveEnabled, normalized);
            return new Configuration(courseId, adaptiveEnabled, normalized, updatedTag);
        });
    }

    private static void evaluatePreconditions(WritePreconditions preconditions, String currentTag) {
        if (!preconditions.ifMatchStrongEtags().contains(currentTag)) {
            throw new ConfigurationPreconditionFailed();
        }
        if (preconditions.ifNoneMatch().isPresent()) {
            IfNoneMatch ifNoneMatch = preconditions.ifNoneMatch().get();
            if (ifNoneMatch.any() || ifNoneMatch.tags().contains(currentTag)) {
                throw new ConfigurationPreconditionFailed();
            }
        }
    }

    private static boolean thresholdsChanged(Policy current, Policy requested) {
        if (current == null) {
            return true;
        }
        return !current.toThresholds().hasSameThresholds(requested.toThresholds());
    }

    private void requireNoHistoryBeforeThresholdChange(UUID courseId) {
        if (attempts.hasSubmittedAttempts(courseId)) {
            throw BusinessRuleException.withPublicDetail(HttpStatus.CONFLICT, "Submitted history freezes thresholds",
                    "Adaptive thresholds cannot be changed after attempts have been submitted.");
        }
        List<UUID> skillIds = skillGraph.readSkillIds(courseId);
        if (skillIds == null || skillIds.stream().anyMatch(Objects::isNull)) {
            throw new IllegalStateException("Invalid Course skill list");
        }
        // Checks mastery existence under CT17-P6 r8 SELECT privilege (user_id, skill_id, state).
        if (!skillIds.isEmpty() && masteries.existsAnyForSkills(Set.copyOf(skillIds))) {
            throw BusinessRuleException.withPublicDetail(HttpStatus.CONFLICT, "Stored mastery freezes thresholds",
                    "Adaptive thresholds cannot be changed when mastery records already exist.");
        }
    }

    private void requireEnablementReadiness(UUID courseId, int minimumQuestionsPerSkill) {
        var unmet = readinessProblems(courseId, minimumQuestionsPerSkill);
        if (!unmet.isEmpty()) throw BusinessRuleException.withPublicDetail(HttpStatus.CONFLICT, "Adaptive readiness is insufficient",
                "Adaptive mode cannot be enabled: " + String.join("; ", unmet) + ".");
    }

    private List<String> readinessProblems(UUID courseId, int minimumQuestionsPerSkill) {
        StructureSnapshot structure = courseStructure.readStructure(courseId);
        if (structure == null || !courseId.equals(structure.courseId()) || structure.lessons() == null) {
            throw new IllegalStateException("Invalid Course structure snapshot");
        }
        Set<UUID> allLessons = new HashSet<>();
        Set<UUID> publishedLessons = new HashSet<>();
        for (LessonReference lesson : structure.lessons()) {
            if (lesson == null || lesson.lessonId() == null || !allLessons.add(lesson.lessonId())) {
                throw new IllegalStateException("Inconsistent Course structure projection");
            }
            if (lesson.published()) {
                publishedLessons.add(lesson.lessonId());
            }
        }

        GraphSnapshot graph = skillGraph.readGraph(courseId);
        if (graph == null || !courseId.equals(graph.courseId())) {
            throw new IllegalStateException("Invalid Course skill graph snapshot");
        }

        Set<UUID> skillIds = new HashSet<>(graph.skills().size());
        for (SkillReference skill : graph.skills()) {
            if (skill == null || skill.id() == null || !skillIds.add(skill.id())) {
                throw new IllegalStateException("Inconsistent Course skill projection");
            }
        }

        Set<UUID> mappedLessons = new HashSet<>();
        for (MappingReference mapping : graph.mappings()) {
            if (mapping == null || mapping.lessonId() == null || mapping.skillId() == null
                    || !skillIds.contains(mapping.skillId()) || !allLessons.contains(mapping.lessonId())) {
                throw new IllegalStateException("Inconsistent lesson-to-skill mapping projection");
            }
            mappedLessons.add(mapping.lessonId());
        }

        List<String> unmet = new ArrayList<>();
        if (skillIds.isEmpty()) {
            unmet.add("Course has no skills");
        }
        if (publishedLessons.isEmpty()) {
            unmet.add("Course has no published lessons");
        }

        long unmappedPublishedCount = publishedLessons.stream()
                .filter(lessonId -> !mappedLessons.contains(lessonId))
                .count();
        if (unmappedPublishedCount > 0) {
            unmet.add(unmappedPublishedCount + " published lesson(s) have no skill mapping");
        }

        if (!skillIds.isEmpty()) {
            CoverageSnapshot coverage = questionBank.readCoverage(courseId, skillIds);
            if (coverage == null || !courseId.equals(coverage.courseId())
                    || coverage.questionCounts() == null
                    || !coverage.questionCounts().keySet().equals(skillIds)) {
                throw new IllegalStateException("Question coverage provider returned an incomplete or foreign result");
            }
            long insufficientSkills = 0;
            for (UUID skillId : skillIds) {
                Long count = coverage.questionCounts().get(skillId);
                if (count == null || count < 0) {
                    throw new IllegalStateException("Question coverage provider returned an invalid count");
                }
                if (count < minimumQuestionsPerSkill) {
                    insufficientSkills++;
                }
            }
            if (insufficientSkills > 0) {
                unmet.add(insufficientSkills + " skill(s) have fewer than " + minimumQuestionsPerSkill + " question(s)");
            }
        }

        return List.copyOf(unmet);
    }

    private static StoredState validateStoredConfiguration(UUID courseId, AdaptiveConfiguration stored) {
        if (stored == null || !courseId.equals(stored.courseId())) {
            throw new IllegalStateException("Course configuration provider returned an invalid Course snapshot");
        }
        if (stored.adaptiveSettings() == null) {
            if (stored.adaptiveEnabled()) {
                throw new IllegalStateException("Enabled adaptive mode requires stored settings");
            }
            return new StoredState(false, null);
        }
        return new StoredState(stored.adaptiveEnabled(), parseStoredPolicy(stored.adaptiveSettings()));
    }

    private static Policy parseStoredPolicy(Map<String, Object> raw) {
        if (!raw.keySet().equals(POLICY_KEYS)) {
            throw new IllegalStateException("Stored adaptive settings violate the closed policy schema");
        }
        RationalThreshold weak = parseStoredRational(raw.get("weak"));
        RationalThreshold mastered = parseStoredRational(raw.get("mastered"));
        int minimumQuestionsPerSkill = parsePositiveBoundedInt(raw.get("minimumQuestionsPerSkill"));
        try {
            return Policy.normalize(new Policy(weak, mastered, minimumQuestionsPerSkill));
        } catch (IllegalArgumentException invalid) {
            throw new IllegalStateException("Stored adaptive settings contain an invalid policy", invalid);
        }
    }

    private static RationalThreshold parseStoredRational(Object raw) {
        if (!(raw instanceof Map<?, ?> map) || !map.keySet().equals(RATIONAL_KEYS)) {
            throw new IllegalStateException("Stored threshold violates the closed rational schema");
        }
        int numerator = parsePositiveBoundedInt(map.get("numerator"));
        int denominator = parsePositiveBoundedInt(map.get("denominator"));
        try {
            return new RationalThreshold(numerator, denominator);
        } catch (IllegalArgumentException invalid) {
            throw new IllegalStateException("Stored threshold violates rational bounds", invalid);
        }
    }

    private static int parsePositiveBoundedInt(Object raw) {
        long value;
        if (raw instanceof Integer i) {
            value = i;
        } else if (raw instanceof Long l) {
            value = l;
        } else if (raw instanceof Short s) {
            value = s;
        } else if (raw instanceof Byte b) {
            value = b;
        } else if (raw instanceof BigInteger bi) {
            if (bi.signum() <= 0 || bi.bitLength() > 31) {
                throw new IllegalStateException("Stored policy integer is out of range");
            }
            return bi.intValueExact();
        } else {
            throw new IllegalStateException("Stored policy field must be an integer");
        }
        if (value < 1 || value > Integer.MAX_VALUE) {
            throw new IllegalStateException("Stored policy integer is out of range");
        }
        return (int) value;
    }

    private static Map<String, Object> toStorageMap(Policy policy) {
        Map<String, Object> weak = new LinkedHashMap<>();
        weak.put("numerator", policy.weak().numerator());
        weak.put("denominator", policy.weak().denominator());

        Map<String, Object> mastered = new LinkedHashMap<>();
        mastered.put("numerator", policy.mastered().numerator());
        mastered.put("denominator", policy.mastered().denominator());

        Map<String, Object> root = new LinkedHashMap<>();
        root.put("weak", weak);
        root.put("mastered", mastered);
        root.put("minimumQuestionsPerSkill", policy.minimumQuestionsPerSkill());
        return root;
    }

    /**
     * ADR005 §13.1 exact compact UTF-8 JSON bytes and strong SHA-256 ETag:
     * keys in exact order {@code courseId}, {@code adaptiveEnabled}, {@code policy};
     * policy keys {@code weak}, {@code mastered}, {@code minimumQuestionsPerSkill};
     * rational keys {@code numerator}, {@code denominator}. No whitespace or trailing newline.
     */
    static String computeEtag(UUID courseId, boolean adaptiveEnabled, Policy policy) {
        StringBuilder json = new StringBuilder(192);
        json.append("{\"courseId\":\"")
                .append(courseId.toString().toLowerCase(Locale.ROOT))
                .append("\",\"adaptiveEnabled\":")
                .append(adaptiveEnabled)
                .append(",\"policy\":");
        if (policy == null) {
            json.append("null");
        } else {
            json.append("{\"weak\":{\"numerator\":")
                    .append(policy.weak().numerator())
                    .append(",\"denominator\":")
                    .append(policy.weak().denominator())
                    .append("},\"mastered\":{\"numerator\":")
                    .append(policy.mastered().numerator())
                    .append(",\"denominator\":")
                    .append(policy.mastered().denominator())
                    .append("},\"minimumQuestionsPerSkill\":")
                    .append(policy.minimumQuestionsPerSkill())
                    .append('}');
        }
        json.append('}');

        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(json.toString().getBytes(StandardCharsets.UTF_8));
            return "\"sha256-" + HexFormat.of().formatHex(digest) + "\"";
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException("SHA-256 is unavailable", impossible);
        }
    }

    private static void requireId(UUID id) {
        if (id == null) {
            throw new IllegalArgumentException("Identifier must not be null");
        }
    }

    private record StoredState(boolean adaptiveEnabled, Policy policy) {}

    public record Policy(RationalThreshold weak, RationalThreshold mastered, int minimumQuestionsPerSkill) {
        public Policy {
            if (weak == null) {
                throw new IllegalArgumentException("weak threshold must not be null");
            }
            if (mastered == null) {
                throw new IllegalArgumentException("mastered threshold must not be null");
            }
            MasteryThresholds validated = new MasteryThresholds(
                    weak.numerator(),
                    weak.denominator(),
                    mastered.numerator(),
                    mastered.denominator(),
                    minimumQuestionsPerSkill);
            weak = new RationalThreshold(validated.weakNumerator(), validated.weakDenominator());
            mastered = new RationalThreshold(validated.masteredNumerator(), validated.masteredDenominator());
        }

        private static Policy normalize(Policy policy) {
            return new Policy(policy.weak(), policy.mastered(), policy.minimumQuestionsPerSkill());
        }

        private MasteryThresholds toThresholds() {
            return new MasteryThresholds(
                    weak.numerator(),
                    weak.denominator(),
                    mastered.numerator(),
                    mastered.denominator(),
                    minimumQuestionsPerSkill);
        }
    }

    /** One owned Course's enablement problems; empty when adaptive mode could be enabled. */
    public record Readiness(UUID courseId, String courseTitle, List<String> problems) {}

    /** CT16-TEACHING-ATTENTION: readiness problems for at most five owned Courses per page; never enables. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<Readiness> teachingReadiness(int page, int size) {
        if (size > MAX_READINESS_PAGE_SIZE) throw new BusinessRuleException("At most five Courses per readiness page");
        var courses = courseConfiguration.listOwnedCourses(page, size);
        var rows = courses.content().stream().map(course -> {
            var config = read(course.id());
            var problems = config.policy() == null ? List.of("Configure an adaptive policy first.")
                    : readinessProblems(course.id(), config.policy().minimumQuestionsPerSkill());
            return new Readiness(course.id(), course.title(), problems);
        }).toList();
        return new PageResponse<>(rows, page, size, courses.totalElements());
    }

    public record Configuration(UUID courseId, boolean adaptiveEnabled, Policy policy, String etag) {
        public Configuration {
            if (courseId == null) {
                throw new IllegalArgumentException("courseId must not be null");
            }
            if (adaptiveEnabled && policy == null) {
                throw new IllegalArgumentException("Enabled adaptive mode requires a policy");
            }
            if (etag == null || etag.isBlank()) {
                throw new IllegalArgumentException("etag must not be blank");
            }
        }
    }

    public record WritePreconditions(Set<String> ifMatchStrongEtags, Optional<IfNoneMatch> ifNoneMatch) {
        public WritePreconditions {
            if (ifMatchStrongEtags == null) {
                throw new IllegalArgumentException("ifMatchStrongEtags must not be null");
            }
            for (String tag : ifMatchStrongEtags) {
                if (tag == null || tag.isBlank()) {
                    throw new IllegalArgumentException("Entity tag must not be null or blank");
                }
            }
            ifMatchStrongEtags = Set.copyOf(ifMatchStrongEtags);
            if (ifNoneMatch == null) {
                throw new IllegalArgumentException("ifNoneMatch must not be null");
            }
        }
    }

    public record IfNoneMatch(boolean any, Set<String> tags) {
        public IfNoneMatch {
            if (tags == null) {
                throw new IllegalArgumentException("tags must not be null");
            }
            for (String tag : tags) {
                if (tag == null || tag.isBlank()) {
                    throw new IllegalArgumentException("Entity tag must not be null or blank");
                }
            }
            tags = Set.copyOf(tags);
            if (any && !tags.isEmpty()) {
                throw new IllegalArgumentException("Wildcard If-None-Match must not carry tags");
            }
        }
    }

    /** ADR005 §§13.1, 16.1: failed If-Match or If-None-Match evaluation mapped to safe 412 at the HTTP boundary. */
    public static final class ConfigurationPreconditionFailed extends RuntimeException {
        public ConfigurationPreconditionFailed() {
            super("The request preconditions are not satisfied", null, false, false);
        }
    }
}