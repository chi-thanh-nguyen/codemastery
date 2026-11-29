package com.codemastery.modules.adaptive.application.mastery;

import com.codemastery.common.logging.CorrelationIdFilter;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.DecisionContext;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.LessonInput;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.PrerequisiteInput;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionService;
import com.codemastery.modules.adaptive.application.mastery.MasteryCalculator.MasteryEvidenceRate;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.ClassificationThresholds;
import com.codemastery.modules.adaptive.application.mastery.MasteryStateClassifier.RationalThreshold;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationService;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationService.ExecutionHistory;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision;
import com.codemastery.modules.adaptive.domain.model.LessonSkill;
import com.codemastery.modules.adaptive.domain.model.MasteryState;
import com.codemastery.modules.adaptive.domain.model.MasteryThresholds;
import com.codemastery.modules.adaptive.domain.model.Skill;
import com.codemastery.modules.adaptive.domain.model.SkillGraph;
import com.codemastery.modules.adaptive.domain.model.SkillPrerequisite;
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
import com.codemastery.modules.course.application.service.LessonProgressService.LessonState;
import java.math.BigInteger;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * AD13 / CT08.execution orchestration: updates assessed skill masteries and conditionally applies
 * test-out skips and recommendation recording inside Assessment's guarded READ COMMITTED unit
 * (ADR011 §§4–5, 7, 9, 12; ADR016 §7).
 */
@Service
public class MasteryUpdateService {

    private static final Logger log = LoggerFactory.getLogger(MasteryUpdateService.class);
    private static final Set<String> POLICY_KEYS = Set.of("weak", "mastered", "minimumQuestionsPerSkill");
    private static final Set<String> RATIONAL_KEYS = Set.of("numerator", "denominator");
    private static final Set<String> VALID_MEMBERSHIPS = Set.of("active", "completed", "left", "none");

    private final LessonProgressService lessonProgress;
    private final SkillRepository skills;
    private final AttemptService attempts;
    private final LearnerSkillMasteryRepository masteries;
    private final QuestionBankService questionBank;
    private final RecommendationService recommendations;
    private final AdaptiveDecisionService decisionService;
    private final MasteryCalculator masteryCalculator = new MasteryCalculator();
    private final MasteryStateClassifier masteryClassifier = new MasteryStateClassifier();
    private final AdaptiveDecisionEngine decisionEngine = new AdaptiveDecisionEngine();

    public MasteryUpdateService(
            LessonProgressService lessonProgress,
            SkillRepository skills,
            AttemptService attempts,
            LearnerSkillMasteryRepository masteries,
            QuestionBankService questionBank,
            RecommendationService recommendations,
            AdaptiveDecisionService decisionService) {
        this.lessonProgress = Objects.requireNonNull(lessonProgress, "lessonProgress");
        this.skills = Objects.requireNonNull(skills, "skills");
        this.attempts = Objects.requireNonNull(attempts, "attempts");
        this.masteries = Objects.requireNonNull(masteries, "masteries");
        this.questionBank = Objects.requireNonNull(questionBank, "questionBank");
        this.recommendations = Objects.requireNonNull(recommendations, "recommendations");
        this.decisionService = Objects.requireNonNull(decisionService, "decisionService");
    }

    /**
     * Executes ADR011 §4 steps 1–7 inside the caller's active read-write READ COMMITTED
     * transaction while the Course root is held. Any failure logs safe metadata and propagates so
     * the entire transaction rolls back (ADR011 §5).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void applySubmittedEvidence(QuizSubmittedEvent event) {
        if (event == null) {
            throw new IllegalArgumentException("QuizSubmittedEvent must not be null");
        }
        UUID courseId = event.courseId();
        UUID learnerId = event.learnerId();
        int step = 1;

        try {
            // Step 1: verify active read-write READ COMMITTED transaction and read Course state under held root.
            requireExecutionTransaction();
            LearnerCourseState state = lessonProgress.readExecutionState(courseId, learnerId);
            validateCourseState(courseId, learnerId, state);

            // Step 2: null adaptiveSettings means unconfigured Course (no Adaptive effect); malformed is 500.
            step = 2;
            if (state.adaptiveSettings() == null) {
                return;
            }
            MasteryThresholds thresholds = parseStoredPolicy(state.adaptiveSettings());
            ClassificationThresholds classificationThresholds = toClassificationThresholds(thresholds);

            // Step 3: validate every assessed event skill belongs to the Course.
            step = 3;
            Map<UUID, Skill> courseSkills = loadCourseSkills(courseId);
            List<UUID> assessedSkillIds = extractSortedAssessedSkills(event.answers());
            if (!courseSkills.keySet().containsAll(assessedSkillIds)) {
                throw new IllegalStateException("QuizSubmittedEvent references a skill outside the Course");
            }

            // Step 4: read authoritative latest eligible evidence per assessed skill in the same transaction.
            step = 4;
            Set<UUID> assessedSet = Set.copyOf(assessedSkillIds);
            LatestSkillEvidence latestEvidence = attempts.readLatestSkillEvidence(courseId, learnerId, assessedSet);
            validateLatestEvidence(courseId, learnerId, assessedSet, latestEvidence);

            // Step 5: classify and upsert mastery rows for assessed skills only.
            step = 5;
            for (UUID skillId : assessedSkillIds) {
                AttemptService.SkillEvidence skillEvidence = latestEvidence.bySkill().get(skillId);
                MasteryEvidenceRate rate = masteryCalculator.calculate(new MasteryCalculator.SkillEvidence(
                        courseId, skillId, skillEvidence.correctCount(), skillEvidence.totalCount()));
                MasteryState newState = masteryClassifier.classify(rate, classificationThresholds);
                masteries.storeState(learnerId, skillId, newState);
            }

            // Step 6: adaptive effects require joined membership, adaptiveEnabled=true, and current readiness.
            step = 6;
            if (!isJoined(state.membershipStatus()) || !state.adaptiveEnabled()) {
                return;
            }
            SkillGraph graph = loadValidatedGraph(courseId, courseSkills);
            // ADR005 §7.2(2), ADR011 §24: SkillGraph cannot prove Lesson ancestry, and the published
            // projection cannot tell a valid hidden Lesson from a missing or foreign one. Course proves
            // every persisted mapping target under the held root before publication filtering.
            lessonProgress.requireExecutionMappedLessonsInCourse(courseId, mappedLessonIds(graph.mappings()));
            Map<UUID, Set<UUID>> publishedLessonSkills = indexPublishedLessonSkills(state.lessons(), graph.mappings());
            if (publishedLessonSkills.isEmpty()
                    || publishedLessonSkills.values().stream().anyMatch(Set::isEmpty)) {
                return;
            }
            if (!hasRequiredCoverage(courseId, courseSkills.keySet(), thresholds.minimumQuestionsPerSkill())) {
                return;
            }

            // Step 7: decide on complete snapshot, apply test-out skips, then record & publish recommendations.
            step = 7;
            Map<UUID, MasteryState> fullMastery = loadAllCourseMasteryStates(learnerId, courseSkills.keySet());
            DecisionContext context = buildDecisionContext(
                    courseId, learnerId, state.lessons(), publishedLessonSkills, fullMastery, graph, courseSkills);
            AdaptiveDecision decision = decisionEngine.decide(context);

            if (!decision.testOutLessonIds().isEmpty()) {
                lessonProgress.applyMasterySkips(courseId, learnerId, Set.copyOf(decision.testOutLessonIds()));
            }

            ExecutionHistory history = recommendations.readExecutionHistory(courseId, learnerId);
            validateExecutionHistory(state.enrollmentId(), history);
            decisionService.recordAndPublish(
                    context,
                    state.enrollmentId(),
                    decision,
                    history.currentGuidance(),
                    history.latestHistoryInstant());
        } catch (RuntimeException failure) {
            logFailure(event, step, failure);
            throw failure;
        }
    }

    private static void requireExecutionTransaction() {
        if (!TransactionSynchronizationManager.isActualTransactionActive()
                || TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                || !Integer.valueOf(TransactionDefinition.ISOLATION_READ_COMMITTED)
                        .equals(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel())) {
            throw new IllegalStateException("Mastery update requires an active read-write READ COMMITTED transaction");
        }
    }

    private static void validateCourseState(UUID courseId, UUID learnerId, LearnerCourseState state) {
        if (state == null
                || !courseId.equals(state.courseId())
                || !learnerId.equals(state.learnerId())
                || state.membershipStatus() == null
                || !VALID_MEMBERSHIPS.contains(state.membershipStatus())
                || state.lessons() == null) {
            throw new IllegalStateException("Course execution state violates contract invariants");
        }
        if (isJoined(state.membershipStatus()) && state.enrollmentId() == null) {
            throw new IllegalStateException("Joined Course execution state must include enrollmentId");
        }
        if (state.adaptiveEnabled() && state.adaptiveSettings() == null) {
            throw new IllegalStateException("Enabled adaptive mode requires stored adaptive settings");
        }
    }

    private static boolean isJoined(String membershipStatus) {
        return "active".equals(membershipStatus) || "completed".equals(membershipStatus);
    }

    private Map<UUID, Skill> loadCourseSkills(UUID courseId) {
        List<Skill> rows = skills.findSkills(courseId);
        if (rows == null) {
            throw new IllegalStateException("Skill repository returned null");
        }
        Map<UUID, Skill> byId = new LinkedHashMap<>();
        for (Skill skill : rows) {
            if (skill == null || skill.id() == null || !courseId.equals(skill.courseId())
                    || skill.name() == null || skill.name().isBlank()
                    || byId.putIfAbsent(skill.id(), skill) != null) {
                throw new IllegalStateException("Stored skill violates Course invariants");
            }
        }
        return byId;
    }

    private static List<UUID> extractSortedAssessedSkills(List<AnswerEvidence> answers) {
        Set<UUID> unique = new HashSet<>();
        for (AnswerEvidence answer : answers) {
            if (answer == null || answer.skillId() == null) {
                throw new IllegalStateException("QuizSubmittedEvent answer evidence is incomplete");
            }
            unique.add(answer.skillId());
        }
        return unique.stream()
                .sorted(Comparator.comparing(id -> id.toString().toLowerCase(Locale.ROOT)))
                .toList();
    }

    private static void validateLatestEvidence(
            UUID courseId, UUID learnerId, Set<UUID> assessedSkills, LatestSkillEvidence evidence) {
        if (evidence == null
                || !courseId.equals(evidence.courseId())
                || !learnerId.equals(evidence.learnerId())
                || evidence.bySkill() == null
                || !evidence.bySkill().keySet().equals(assessedSkills)) {
            throw new IllegalStateException("Latest skill evidence does not match assessed skills");
        }
        for (UUID skillId : assessedSkills) {
            AttemptService.SkillEvidence entry = evidence.bySkill().get(skillId);
            if (entry == null
                    || !skillId.equals(entry.skillId())
                    || entry.attemptId() == null
                    || entry.quizId() == null
                    || entry.attemptNumber() < 1
                    || entry.startedAt() == null
                    || entry.submittedAt() == null
                    || entry.submittedAt().isBefore(entry.startedAt())
                    || entry.totalCount() <= 0
                    || entry.correctCount() < 0
                    || entry.correctCount() > entry.totalCount()) {
                throw new IllegalStateException("Latest skill evidence counts are invalid");
            }
        }
    }

    private SkillGraph loadValidatedGraph(UUID courseId, Map<UUID, Skill> courseSkills) {
        List<SkillPrerequisite> edges = skills.findPrerequisites(courseId);
        List<LessonSkill> mappings = skills.findMappingsForSkills(courseSkills.keySet());
        if (edges == null || mappings == null) {
            throw new IllegalStateException("Skill graph repository returned null");
        }
        try {
            return new SkillGraph(courseId, List.copyOf(courseSkills.values()), edges, mappings);
        } catch (IllegalArgumentException corrupt) {
            throw new IllegalStateException("Persisted skill graph or mappings are invalid", corrupt);
        }
    }

    private static Set<UUID> mappedLessonIds(List<LessonSkill> mappings) {
        Set<UUID> lessonIds = new HashSet<>();
        for (LessonSkill mapping : mappings) {
            lessonIds.add(mapping.lessonId());
        }
        return Set.copyOf(lessonIds);
    }

    private static Map<UUID, Set<UUID>> indexPublishedLessonSkills(
            List<LessonState> lessons, List<LessonSkill> mappings) {
        Map<UUID, Set<UUID>> lessonSkills = new LinkedHashMap<>();
        for (LessonState lesson : lessons) {
            if (lesson == null || lesson.lessonId() == null
                    || lessonSkills.putIfAbsent(lesson.lessonId(), new HashSet<>()) != null) {
                throw new IllegalStateException("Course execution state contains invalid or duplicate Lesson");
            }
        }
        for (LessonSkill mapping : mappings) {
            Set<UUID> mapped = lessonSkills.get(mapping.lessonId());
            if (mapped != null) {
                mapped.add(mapping.skillId());
            }
        }
        return lessonSkills;
    }

    private boolean hasRequiredCoverage(UUID courseId, Set<UUID> courseSkillIds, int minimumQuestionsPerSkill) {
        CoverageSnapshot coverage = questionBank.readCoverageForExecution(courseId, courseSkillIds);
        if (coverage == null
                || !courseId.equals(coverage.courseId())
                || coverage.questionCounts() == null
                || !coverage.questionCounts().keySet().equals(courseSkillIds)) {
            throw new IllegalStateException("Question coverage provider returned an incomplete or foreign result");
        }
        for (UUID skillId : courseSkillIds) {
            Long count = coverage.questionCounts().get(skillId);
            if (count == null || count < 0) {
                throw new IllegalStateException("Question coverage provider returned an invalid count");
            }
            if (count < minimumQuestionsPerSkill) {
                return false;
            }
        }
        return true;
    }

    private Map<UUID, MasteryState> loadAllCourseMasteryStates(UUID learnerId, Set<UUID> courseSkillIds) {
        Map<UUID, MasteryState> stored = masteries.findStates(learnerId, courseSkillIds);
        if (stored == null || !courseSkillIds.containsAll(stored.keySet())) {
            throw new IllegalStateException("Mastery repository returned invalid skill entries");
        }
        Map<UUID, MasteryState> full = new HashMap<>(courseSkillIds.size());
        for (UUID skillId : courseSkillIds) {
            if (stored.containsKey(skillId)) {
                MasteryState state = stored.get(skillId);
                if (state == null) {
                    throw new IllegalStateException("Mastery repository returned a null state");
                }
                full.put(skillId, state);
            } else {
                full.put(skillId, MasteryState.UNKNOWN);
            }
        }
        return Map.copyOf(full);
    }

    private static DecisionContext buildDecisionContext(
            UUID courseId,
            UUID learnerId,
            List<LessonState> publishedLessons,
            Map<UUID, Set<UUID>> publishedLessonSkills,
            Map<UUID, MasteryState> fullMastery,
            SkillGraph graph,
            Map<UUID, Skill> courseSkills) {
        List<LessonInput> lessonInputs = new ArrayList<>(publishedLessons.size());
        for (LessonState lesson : publishedLessons) {
            lessonInputs.add(new LessonInput(
                    lesson.lessonId(),
                    lesson.completed(),
                    Set.copyOf(publishedLessonSkills.get(lesson.lessonId()))));
        }
        List<PrerequisiteInput> prerequisiteInputs = graph.prerequisites().stream()
                .map(edge -> new PrerequisiteInput(edge.skillId(), edge.prerequisiteSkillId()))
                .toList();
        Map<UUID, String> skillNames = new HashMap<>(courseSkills.size());
        courseSkills.forEach((id, skill) -> skillNames.put(id, skill.name()));
        return new DecisionContext(courseId, learnerId, lessonInputs, fullMastery, prerequisiteInputs, skillNames);
    }

    private static void validateExecutionHistory(UUID enrollmentId, ExecutionHistory history) {
        if (history == null || history.currentGuidance() == null || history.latestHistoryInstant() == null) {
            throw new IllegalStateException("Recommendation execution history returned null");
        }
        history.currentGuidance().ifPresent(current -> {
            if (!enrollmentId.equals(current.enrollmentId())) {
                throw new IllegalStateException("Execution guidance belongs to another Enrollment");
            }
        });
    }

    private static MasteryThresholds parseStoredPolicy(Map<String, Object> raw) {
        if (!raw.keySet().equals(POLICY_KEYS)) {
            throw new IllegalStateException("Stored adaptive settings violate the closed policy schema");
        }
        RationalThreshold weak = parseStoredRational(raw.get("weak"));
        RationalThreshold mastered = parseStoredRational(raw.get("mastered"));
        int minimumQuestionsPerSkill = parsePositiveBoundedInt(raw.get("minimumQuestionsPerSkill"));
        try {
            return new MasteryThresholds(
                    weak.numerator(),
                    weak.denominator(),
                    mastered.numerator(),
                    mastered.denominator(),
                    minimumQuestionsPerSkill);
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

    private static ClassificationThresholds toClassificationThresholds(MasteryThresholds thresholds) {
        return new ClassificationThresholds(
                new RationalThreshold(thresholds.weakNumerator(), thresholds.weakDenominator()),
                new RationalThreshold(thresholds.masteredNumerator(), thresholds.masteredDenominator()));
    }

    /** ADR011 §5: safe structured log with correlation, IDs, trigger, step and exception class only. */
    private static void logFailure(QuizSubmittedEvent event, int step, RuntimeException failure) {
        String correlationId = MDC.get(CorrelationIdFilter.MDC_KEY);
        String trigger = event.submittedAt().equals(event.expiresAt()) ? "scheduler" : "manual";
        log.error(
                "Adaptive execution failed: correlationId={}, attemptId={}, courseId={}, trigger={}, step={}, exceptionClass={}",
                correlationId == null || correlationId.isBlank() ? "none" : correlationId,
                event.attemptId(),
                event.courseId(),
                trigger,
                step,
                failure.getClass().getName());
    }
}