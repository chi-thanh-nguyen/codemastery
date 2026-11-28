package com.codemastery.modules.adaptive.application.mastery;

import com.codemastery.common.api.PageResponse;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.DecisionContext;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.LessonInput;
import com.codemastery.modules.adaptive.application.decision.AdaptiveDecisionEngine.PrerequisiteInput;
import com.codemastery.modules.adaptive.application.recommendation.RecommendationReasonBuilder;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision;
import com.codemastery.modules.adaptive.domain.model.AdaptiveDecision.Recommendation;
import com.codemastery.modules.adaptive.domain.model.LessonSkill;
import com.codemastery.modules.adaptive.domain.model.MasteryState;
import com.codemastery.modules.adaptive.domain.model.PathRecommendation;
import com.codemastery.modules.adaptive.domain.model.RecommendationType;
import com.codemastery.modules.adaptive.domain.model.Skill;
import com.codemastery.modules.adaptive.domain.model.SkillPrerequisite;
import com.codemastery.modules.adaptive.domain.repository.LearnerSkillMasteryRepository;
import com.codemastery.modules.adaptive.domain.repository.PathRecommendationRepository;
import com.codemastery.modules.adaptive.domain.repository.SkillRepository;
import com.codemastery.modules.assessment.application.service.AttemptService;
import com.codemastery.modules.assessment.application.service.AttemptService.LatestSkillEvidence;
import com.codemastery.modules.assessment.application.service.AttemptService.SkillEvidence;
import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.course.application.service.CourseStructureService;
import com.codemastery.modules.course.application.service.LessonProgressService;
import com.codemastery.modules.course.application.service.LessonProgressService.LearnerCourseRef;
import com.codemastery.modules.course.application.service.LessonProgressService.LearnerCourseState;
import com.codemastery.modules.course.application.service.LessonProgressService.LessonState;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

/**
 * AD16 learner mastery reads (ADR011 §§13, 15; ADR012 §13.2; ADR013 §19.4).
 *
 * <p>This service provides the learner's current state per skill, with an absent row read as
 * {@code Unknown} (ADR005 §6.1), plus course adaptive guidance, Mastery Map, Learner Home
 * recommendations and conditional CT13 mastery distribution reads.
 */
@Service
public class MasteryQueryService {

    private final LearnerSkillMasteryRepository masteries;
    private final LessonProgressService learnerStates;
    private final PlacementDiagnosticService placement;
    private final SkillRepository skills;
    private final PathRecommendationRepository history;
    private final CourseStructureService structure;
    private final AttemptService attempts;
    private final UserAccountService identities;
    private final AdaptiveDecisionEngine engine = new AdaptiveDecisionEngine();

    public MasteryQueryService(LearnerSkillMasteryRepository masteries, LessonProgressService learnerStates,
            PlacementDiagnosticService placement, SkillRepository skills, PathRecommendationRepository history,
            CourseStructureService structure, AttemptService attempts, UserAccountService identities) {
        this.masteries = Objects.requireNonNull(masteries);
        this.learnerStates = Objects.requireNonNull(learnerStates);
        this.placement = Objects.requireNonNull(placement);
        this.skills = Objects.requireNonNull(skills);
        this.history = Objects.requireNonNull(history);
        this.structure = Objects.requireNonNull(structure);
        this.attempts = Objects.requireNonNull(attempts);
        this.identities = Objects.requireNonNull(identities);
    }

    /** CT33.rest: complete guidance, with no readiness evaluation or write, in one admitted snapshot. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AdaptiveGuidance readAdaptiveGuidance(UUID courseId) {
        if (courseId == null) throw new IllegalArgumentException("Course identifier is required");
        requireReportingSnapshot();
        var state = learnerStates.readLearnerState(courseId);
        if (state == null || !courseId.equals(state.courseId()) || state.learnerId() == null
                || state.enrollmentId() == null
                || !("active".equals(state.membershipStatus()) || "completed".equals(state.membershipStatus()))) {
            throw new IllegalStateException("Invalid admitted Course state");
        }
        var offer = placement.readPlacementOffer(state);
        if (!state.adaptiveEnabled()) {
            return new AdaptiveGuidance(courseId, false, offer.placementOffered(), offer.placementQuizId(), null,
                    state.lessons().stream().map(l -> new LessonGuidance(l.lessonId(), List.of())).toList());
        }
        Map<UUID, String> names = new HashMap<>();
        for (var skill : Objects.requireNonNull(skills.findSkills(courseId), "Course skills")) {
            if (skill == null || skill.id() == null || !courseId.equals(skill.courseId())
                    || skill.name() == null || skill.name().isBlank()
                    || names.putIfAbsent(skill.id(), skill.name()) != null) {
                throw new IllegalStateException("Invalid stored skill graph");
            }
        }
        Map<UUID, Set<UUID>> mappings = new HashMap<>();
        for (var lesson : state.lessons()) {
            if (mappings.putIfAbsent(lesson.lessonId(), new HashSet<>()) != null) {
                throw new IllegalStateException("Duplicate published Lesson");
            }
        }
        Set<String> pairs = new HashSet<>();
        var storedMappings = Objects.requireNonNull(skills.findMappingsForSkills(names.keySet()), "Lesson mappings");
        Set<UUID> mappedLessons = new HashSet<>();
        for (var mapping : storedMappings) {
            if (mapping == null || mapping.lessonId() == null || !names.containsKey(mapping.skillId())
                    || !pairs.add(mapping.lessonId() + "/" + mapping.skillId())) {
                throw new IllegalStateException("Invalid stored Lesson mapping");
            }
            mappedLessons.add(mapping.lessonId());
        }
        // Prove all persisted targets first: valid hidden mappings must not conceal foreign ones.
        structure.requireLearnerMappedLessonsInCourse(courseId, mappedLessons);
        for (var mapping : storedMappings) {
            if (mappings.containsKey(mapping.lessonId())) mappings.get(mapping.lessonId()).add(mapping.skillId());
        }
        var edges = Objects.requireNonNull(skills.findPrerequisites(courseId), "Prerequisites").stream().map(edge -> {
            if (edge == null || !courseId.equals(edge.courseId())) {
                throw new IllegalStateException("Invalid stored prerequisite");
            }
            return new PrerequisiteInput(edge.skillId(), edge.prerequisiteSkillId());
        }).toList();
        DecisionContext input;
        try {
            input = new DecisionContext(courseId, state.learnerId(), state.lessons().stream()
                    .map(l -> new LessonInput(l.lessonId(), l.completed(), mappings.get(l.lessonId()))).toList(),
                    readStates(state.learnerId(), names.keySet()), edges, names);
        } catch (IllegalArgumentException failure) {
            throw new IllegalStateException("Invalid stored adaptive inputs", failure);
        }
        // Select the newest history row BEFORE applying visibility. Never fall back to older rows.
        var current = history.findCurrentGuidance(state.enrollmentId());
        current.ifPresent(row -> {
            if (!state.enrollmentId().equals(row.enrollmentId())) {
                throw new IllegalStateException("Recommendation belongs to another Enrollment");
            }
        });
        CurrentRecommendation visible = resolveVisibleRecommendation(true, state.lessons(), input, current.orElse(null));
        return new AdaptiveGuidance(courseId, true, offer.placementOffered(), offer.placementQuizId(), visible,
                input.lessons().stream().map(l -> new LessonGuidance(l.lessonId(),
                        engine.prerequisiteWarnings(input, l.lessonId()))).toList());
    }

    private static CurrentRecommendation currentRecommendation(PathRecommendation row, DecisionContext input) {
        boolean completed = input.lessons().stream().filter(l -> l.lessonId().equals(row.lessonId()))
                .findFirst().orElseThrow(() -> new IllegalStateException("Missing recommendation target")).completed();
        return new CurrentRecommendation(row.recommendationType().getCode(), row.lessonId(), row.reason(),
                row.recommendedAt(), completed);
    }

    public record AdaptiveGuidance(UUID courseId, boolean adaptiveEnabled, boolean placementOffered,
            UUID placementQuizId, CurrentRecommendation currentRecommendation, List<LessonGuidance> lessons) {
        public AdaptiveGuidance { lessons = List.copyOf(lessons); }
    }
    public record CurrentRecommendation(String type, UUID targetLessonId, String reason, Instant recommendedAt,
            boolean targetCompleted) { }
    public record LessonGuidance(UUID lessonId, List<UUID> unmasteredPrerequisiteSkillIds) {
        public LessonGuidance { unmasteredPrerequisiteSkillIds = List.copyOf(unmasteredPrerequisiteSkillIds); }
    }

    private static void requireReportingSnapshot() {
        if (!TransactionSynchronizationManager.isActualTransactionActive()
                || !TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                || !Objects.equals(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel(),
                        Isolation.REPEATABLE_READ.value())) {
            throw new IllegalStateException("Mastery reads require a read-only REPEATABLE READ transaction");
        }
    }

    /**
     * Returns the stored state of {@code learnerId} for every requested skill, {@code Unknown} where
     * no row exists. The caller passes the learner it has admitted in this transaction; no other
     * learner's rows are read.
     *
     * <p>Joins the caller's read-only REPEATABLE READ transaction and never starts one, so the
     * states belong to the caller's snapshot.
     *
     * <p><b>Callers.</b> Only Adaptive read compositions that admitted {@code learnerId} in the same
     * snapshot: today {@code RecommendationService.readPracticeRecommendation} and this service's
     * guidance composition, enforced by an
     * allowlist test. The method itself cannot tell whose rows it reads.
     *
     * @return an immutable map with exactly the requested skills as keys
     * @throws IllegalStateException    without a read-only REPEATABLE READ caller transaction
     * @throws NullPointerException     if an argument is {@code null}
     * @throws IllegalArgumentException if {@code skillIds} contains {@code null}
     * @throws org.springframework.dao.DataAccessException on an invalid stored row or any repository
     *                                  failure (the {@code @Repository} adapter's translation)
     */
    @Transactional(propagation = Propagation.MANDATORY, readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Map<UUID, MasteryState> readStates(UUID learnerId, Collection<UUID> skillIds) {
        Objects.requireNonNull(learnerId, "learnerId");
        Objects.requireNonNull(skillIds, "skillIds");
        if (skillIds.stream().anyMatch(Objects::isNull)) {
            throw new IllegalArgumentException("skillIds must not contain null");
        }
        // Joining an existing transaction does not apply an annotation's isolation/readOnly settings.
        if (!TransactionSynchronizationManager.isActualTransactionActive()
                || !TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                || !Objects.equals(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel(),
                        Isolation.REPEATABLE_READ.value())) {
            throw new IllegalStateException("Mastery reads require a read-only REPEATABLE READ transaction");
        }
        Set<UUID> requested = Set.copyOf(skillIds);
        if (requested.isEmpty()) {
            return Map.of();
        }

        Map<UUID, MasteryState> stored = masteries.findStates(learnerId, requested);
        if (stored == null || !requested.containsAll(stored.keySet())
                || stored.values().stream().anyMatch(Objects::isNull)) {
            throw new IllegalStateException("Invalid mastery repository result");
        }
        Map<UUID, MasteryState> states = new HashMap<>();
        for (UUID skillId : requested) {
            states.put(skillId, stored.getOrDefault(skillId, MasteryState.UNKNOWN));
        }
        return Map.copyOf(states);
    }

    /**
     * ADR011 §13 (CT33.map): self Learner Mastery Map in one read-only REPEATABLE READ snapshot.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public MasteryMapView readMasteryMap(UUID courseId) {
        requireReportingSnapshot();
        requireId(courseId);
        LearnerCourseState state = learnerStates.readLearnerState(courseId);
        if (state == null || !courseId.equals(state.courseId()) || state.learnerId() == null) {
            throw new IllegalStateException("Invalid CT33 learner state");
        }
        return composeMasteryMap(state, skillIds -> attempts.readMyLatestSkillEvidence(courseId, skillIds));
    }

    /**
     * ADR011 §13 (CT33.map): owning Instructor Mastery Map of one joined learner in one read-only
     * REPEATABLE READ snapshot.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public MasteryMapView readOwnedMasteryMap(UUID courseId, UUID learnerId) {
        requireReportingSnapshot();
        requireId(courseId);
        requireId(learnerId);
        LearnerCourseState state = learnerStates.readOwnedLearnerState(courseId, learnerId);
        if (state == null || !courseId.equals(state.courseId()) || !learnerId.equals(state.learnerId())) {
            throw new IllegalStateException("Invalid CT33 owned learner state");
        }
        return composeMasteryMap(state, skillIds -> attempts.readOwnedLatestSkillEvidence(courseId, learnerId, skillIds));
    }

    /**
     * ADR011 §15 (CT33.rest): Learner Home recommendations across ACTIVE memberships of published
     * Courses, using the identical visibility predicate as {@link #readAdaptiveGuidance}.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<MyRecommendationView> listMyRecommendations(int page, int size) {
        requireReportingSnapshot();
        PageResponse.validateRequest(page, size);
        PageResponse<LearnerCourseRef> enrollmentsPage = learnerStates.listMyAdaptiveEnrollments(page, size);
        if (enrollmentsPage == null) {
            throw new IllegalStateException("Invalid CT33 adaptive enrollments page");
        }
        if (enrollmentsPage.content().isEmpty()) {
            return new PageResponse<>(
                    List.of(), enrollmentsPage.page(), enrollmentsPage.size(),
                    enrollmentsPage.totalElements(), enrollmentsPage.totalPages());
        }

        UUID learnerId = identities.requireCurrentIdentity().userId();

        List<LearnerCourseRef> adaptiveCourses = enrollmentsPage.content().stream()
                .filter(LearnerCourseRef::adaptiveEnabled)
                .toList();
        Set<UUID> adaptiveEnrollmentIds = new HashSet<>(adaptiveCourses.size());
        for (LearnerCourseRef ref : adaptiveCourses) {
            adaptiveEnrollmentIds.add(ref.enrollmentId());
        }

        Map<UUID, PathRecommendation> latestByEnrollment = adaptiveEnrollmentIds.isEmpty()
                ? Map.of()
                : history.findLatestGuidanceForEnrollments(adaptiveEnrollmentIds);

        Map<UUID, CourseGraphData> graphsByCourse = new HashMap<>();
        Set<UUID> allSkillIds = new HashSet<>();
        Set<UUID> courseIds = adaptiveCourses.stream().map(LearnerCourseRef::courseId)
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
        Map<UUID, List<Skill>> skillsByCourse = new HashMap<>();
        Map<UUID, List<SkillPrerequisite>> prereqsByCourse = new HashMap<>();
        for (UUID courseId : courseIds) {
            skillsByCourse.put(courseId, new ArrayList<>());
            prereqsByCourse.put(courseId, new ArrayList<>());
        }
        if (!courseIds.isEmpty()) {
            for (Skill skill : skills.findSkillsForCourses(courseIds)) {
                if (skill == null || !courseIds.contains(skill.courseId()) || !allSkillIds.add(skill.id())) {
                    throw new IllegalStateException("Invalid bulk Course skill graph");
                }
                skillsByCourse.get(skill.courseId()).add(skill);
            }
            for (SkillPrerequisite edge : skills.findPrerequisitesForCourses(courseIds)) {
                if (edge == null || !courseIds.contains(edge.courseId())) {
                    throw new IllegalStateException("Invalid bulk Course prerequisite");
                }
                prereqsByCourse.get(edge.courseId()).add(edge);
            }
            for (UUID courseId : courseIds) {
                requireValidSkills(courseId, skillsByCourse.get(courseId));
                requireValidPrerequisites(courseId, skillsByCourse.get(courseId), prereqsByCourse.get(courseId));
            }
        }

        Map<UUID, List<LessonSkill>> mappingsBySkill = new HashMap<>();
        if (!allSkillIds.isEmpty()) {
            for (LessonSkill mapping : skills.findMappingsForSkills(allSkillIds)) {
                if (mapping == null || mapping.lessonId() == null || !allSkillIds.contains(mapping.skillId())) {
                    throw new IllegalStateException("Invalid stored Lesson mapping");
                }
                mappingsBySkill.computeIfAbsent(mapping.skillId(), ignored -> new ArrayList<>()).add(mapping);
            }
        }

        Map<UUID, MasteryState> bulkMastery = allSkillIds.isEmpty()
                ? Map.of()
                : loadStatesWithDefault(learnerId, allSkillIds);

        for (Map.Entry<UUID, List<Skill>> entry : skillsByCourse.entrySet()) {
            UUID courseId = entry.getKey();
            List<Skill> courseSkills = entry.getValue();
            List<LessonSkill> courseMappings = new ArrayList<>();
            for (Skill skill : courseSkills) {
                courseMappings.addAll(mappingsBySkill.getOrDefault(skill.id(), List.of()));
            }
            graphsByCourse.put(courseId, toGraphData(courseSkills, prereqsByCourse.get(courseId), courseMappings));
        }

        Map<UUID, Set<UUID>> mappedTargets = new HashMap<>();
        graphsByCourse.forEach((course, graph) -> mappedTargets.put(course, graph.mappings().stream()
                .map(LessonSkill::lessonId).collect(java.util.stream.Collectors.toUnmodifiableSet())));
        structure.requireAdmittedMappedLessonsInCourses(mappedTargets);

        List<MyRecommendationView> content = new ArrayList<>(enrollmentsPage.content().size());
        for (LearnerCourseRef ref : enrollmentsPage.content()) {
            PathRecommendation stored = ref.adaptiveEnabled()
                    ? latestByEnrollment.get(ref.enrollmentId())
                    : null;
            if (!ref.adaptiveEnabled()) {
                content.add(new MyRecommendationView(ref.courseId(), ref.courseTitle(), null, null));
                continue;
            }
            if (stored != null && !ref.enrollmentId().equals(stored.enrollmentId())) {
                throw new IllegalStateException("Recommendation belongs to another Enrollment");
            }
            CourseGraphData graph = graphsByCourse.get(ref.courseId());
            Map<UUID, MasteryState> courseStates = new HashMap<>(graph.skillsById().size());
            for (UUID skillId : graph.skillsById().keySet()) {
                courseStates.put(skillId, bulkMastery.getOrDefault(skillId, MasteryState.UNKNOWN));
            }
            DecisionContext context = buildDecisionContext(ref.courseId(), learnerId, ref.lessons(), graph, courseStates);
            CurrentRecommendation visible = resolveVisibleRecommendation(true, ref.lessons(), context, stored);
            if (visible == null) {
                content.add(new MyRecommendationView(ref.courseId(), ref.courseTitle(), null, null));
            } else {
                String targetTitle = ref.lessonTitles().get(visible.targetLessonId());
                if (targetTitle == null) {
                    throw new IllegalStateException("Published target Lesson title is missing");
                }
                content.add(new MyRecommendationView(ref.courseId(), ref.courseTitle(), visible, targetTitle));
            }
        }

        return new PageResponse<>(
                content, enrollmentsPage.page(), enrollmentsPage.size(),
                enrollmentsPage.totalElements(), enrollmentsPage.totalPages());
    }

    /**
     * ADR012 §13.2 (CT13.reads): per-Course mastery-state distribution over {@code learnerIds},
     * ordered by CT07.reasons name order. Actorless: caller ({@code PlatformMetricsService})
     * admits an active Administrator and owns the read-only REPEATABLE READ snapshot.
     */
    @Transactional(propagation = Propagation.MANDATORY, readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<SkillMasteryCount> readMasteryDistribution(UUID courseId, Set<UUID> learnerIds) {
        requireId(courseId);
        Objects.requireNonNull(learnerIds, "learnerIds");
        if (learnerIds.stream().anyMatch(Objects::isNull)) {
            throw new IllegalArgumentException("learnerIds must not contain null");
        }
        requireReportingSnapshot();

        List<Skill> courseSkills = requireValidSkills(courseId, skills.findSkills(courseId));
        if (courseSkills.isEmpty()) {
            return List.of();
        }

        Map<UUID, String> skillNames = new HashMap<>(courseSkills.size());
        Map<UUID, Skill> byId = new HashMap<>(courseSkills.size());
        for (Skill skill : courseSkills) {
            skillNames.put(skill.id(), skill.name());
            byId.put(skill.id(), skill);
        }
        List<UUID> orderedIds = courseSkills.stream()
                .map(Skill::id)
                .sorted(RecommendationReasonBuilder.nameOrder(skillNames))
                .toList();

        Set<UUID> learners = Set.copyOf(learnerIds);
        Map<UUID, Map<UUID, MasteryState>> stored = learners.isEmpty()
                ? Map.of()
                : masteries.findStatesForLearners(learners, byId.keySet());

        List<SkillMasteryCount> result = new ArrayList<>(orderedIds.size());
        for (UUID skillId : orderedIds) {
            long learning = 0;
            long mastered = 0;
            long weak = 0;
            for (UUID learnerId : learners) {
                MasteryState state = stored.getOrDefault(learnerId, Map.of())
                        .getOrDefault(skillId, MasteryState.UNKNOWN);
                switch (state) {
                    case LEARNING -> learning++;
                    case MASTERED -> mastered++;
                    case WEAK -> weak++;
                    case UNKNOWN -> { }
                }
            }
            long unknown = learners.size() - learning - mastered - weak;
            result.add(new SkillMasteryCount(skillId, byId.get(skillId).name(), unknown, learning, mastered, weak));
        }
        return List.copyOf(result);
    }

    private MasteryMapView composeMasteryMap(
            LearnerCourseState state,
            Function<Set<UUID>, LatestSkillEvidence> evidenceReader) {
        UUID courseId = state.courseId();
        UUID learnerId = state.learnerId();
        CourseGraphData graph = loadCourseGraph(courseId);
        if (graph.skillsById().isEmpty()) {
            return new MasteryMapView(courseId, learnerId, state.adaptiveEnabled(), List.of());
        }

        Set<UUID> skillIds = graph.skillsById().keySet();
        Map<UUID, MasteryState> states = loadStatesWithDefault(learnerId, skillIds);
        buildDecisionContext(courseId, learnerId, state.lessons(), graph, states);
        structure.requireAdmittedMappedLessonsInCourses(Map.of(courseId, graph.mappings().stream()
                .map(LessonSkill::lessonId).collect(java.util.stream.Collectors.toUnmodifiableSet())));
        LatestSkillEvidence evidence = evidenceReader.apply(skillIds);
        if (evidence == null || !courseId.equals(evidence.courseId())
                || !learnerId.equals(evidence.learnerId()) || evidence.bySkill() == null
                || !skillIds.containsAll(evidence.bySkill().keySet())) {
            throw new IllegalStateException("Invalid CT33 latest skill evidence result");
        }

        Map<UUID, Set<UUID>> mappedLessonsBySkill = new HashMap<>();
        for (LessonSkill mapping : graph.mappings()) {
            mappedLessonsBySkill.computeIfAbsent(mapping.skillId(), ignored -> new HashSet<>())
                    .add(mapping.lessonId());
        }

        Map<UUID, List<UUID>> prereqsBySkill = new HashMap<>();
        for (SkillPrerequisite edge : graph.prerequisites()) {
            prereqsBySkill.computeIfAbsent(edge.skillId(), ignored -> new ArrayList<>())
                    .add(edge.prerequisiteSkillId());
        }

        List<Skill> orderedSkills = graph.skillsById().values().stream()
                .sorted(Comparator.comparing(skill -> skill.id().toString()))
                .toList();

        List<MasterySkillView> skillViews = new ArrayList<>(orderedSkills.size());
        for (Skill skill : orderedSkills) {
            List<UUID> directPrereqs = prereqsBySkill.getOrDefault(skill.id(), List.of()).stream()
                    .distinct()
                    .sorted(Comparator.comparing(UUID::toString))
                    .toList();

            Set<UUID> mappedLessons = mappedLessonsBySkill.getOrDefault(skill.id(), Set.of());
            List<UUID> relatedPublishedLessons = state.lessons().stream()
                    .map(LessonState::lessonId)
                    .filter(mappedLessons::contains)
                    .toList();

            SkillEvidence ev = evidence.bySkill().get(skill.id());
            if (ev != null && (!skill.id().equals(ev.skillId()) || ev.submittedAt() == null
                    || ev.scorePercentage() == null || ev.scorePercentage().signum() < 0
                    || ev.scorePercentage().compareTo(BigDecimal.valueOf(100)) > 0)) {
                throw new IllegalStateException("Invalid CT33 skill evidence");
            }
            skillViews.add(new MasterySkillView(
                    skill.id(),
                    skill.name(),
                    skill.description(),
                    states.getOrDefault(skill.id(), MasteryState.UNKNOWN),
                    directPrereqs,
                    relatedPublishedLessons,
                    ev == null ? null : ev.scorePercentage(),
                    ev == null ? null : ev.submittedAt()));
        }

        return new MasteryMapView(courseId, learnerId, state.adaptiveEnabled(), skillViews);
    }

    private CurrentRecommendation resolveVisibleRecommendation(
            boolean adaptiveEnabled,
            List<LessonState> publishedLessons,
            DecisionContext context,
            PathRecommendation stored) {
        if (!adaptiveEnabled || stored == null) {
            return null;
        }
        LessonState targetLesson = publishedLessons.stream()
                .filter(lesson -> lesson.lessonId().equals(stored.lessonId()))
                .findFirst()
                .orElse(null);
        if (targetLesson == null) {
            return null;
        }

        AdaptiveDecision decision = engine.decide(context);
        Recommendation currentDraft = decision.recommendations().stream()
                .filter(rec -> rec.type() == RecommendationType.CONTINUE || rec.type() == RecommendationType.REMEDIAL)
                .findFirst()
                .orElse(null);
        if (currentDraft == null) {
            return null;
        }
        if (currentDraft.type() != stored.recommendationType()
                || !currentDraft.targetLessonId().equals(stored.lessonId())
                || !currentDraft.reason().equals(stored.reason())) {
            return null;
        }

        return new CurrentRecommendation(
                stored.recommendationType().getCode(),
                stored.lessonId(),
                stored.reason(),
                stored.recommendedAt(),
                targetLesson.completed());
    }

    private DecisionContext buildDecisionContext(
            UUID courseId,
            UUID learnerId,
            List<LessonState> publishedLessons,
            CourseGraphData graph,
            Map<UUID, MasteryState> states) {
        Map<UUID, Set<UUID>> skillsByLesson = new HashMap<>();
        for (LessonSkill mapping : graph.mappings()) {
            skillsByLesson.computeIfAbsent(mapping.lessonId(), ignored -> new HashSet<>())
                    .add(mapping.skillId());
        }
        List<LessonInput> lessonInputs = publishedLessons.stream()
                .map(lesson -> new LessonInput(
                        lesson.lessonId(),
                        lesson.completed(),
                        skillsByLesson.getOrDefault(lesson.lessonId(), Set.of())))
                .toList();
        List<PrerequisiteInput> prereqInputs = graph.prerequisites().stream()
                .map(edge -> new PrerequisiteInput(edge.skillId(), edge.prerequisiteSkillId()))
                .toList();
        Map<UUID, String> skillNames = new HashMap<>(graph.skillsById().size());
        graph.skillsById().forEach((id, skill) -> skillNames.put(id, skill.name()));
        try {
            return new DecisionContext(courseId, learnerId, lessonInputs, states, prereqInputs, skillNames);
        } catch (IllegalArgumentException corrupt) {
            throw new IllegalStateException("Persisted skill graph or mastery snapshot is invalid", corrupt);
        }
    }

    private Map<UUID, MasteryState> loadStatesWithDefault(UUID learnerId, Set<UUID> skillIds) {
        Map<UUID, MasteryState> stored = masteries.findStates(learnerId, skillIds);
        if (stored == null || !skillIds.containsAll(stored.keySet())
                || stored.values().stream().anyMatch(Objects::isNull)) {
            throw new IllegalStateException("Invalid mastery repository result");
        }
        Map<UUID, MasteryState> states = new HashMap<>(skillIds.size());
        for (UUID skillId : skillIds) {
            states.put(skillId, stored.getOrDefault(skillId, MasteryState.UNKNOWN));
        }
        return Map.copyOf(states);
    }

    private CourseGraphData loadCourseGraph(UUID courseId) {
        List<Skill> courseSkills = requireValidSkills(courseId, skills.findSkills(courseId));
        List<SkillPrerequisite> prereqs = requireValidPrerequisites(
                courseId, courseSkills, skills.findPrerequisites(courseId));
        List<UUID> skillIds = courseSkills.stream().map(Skill::id).toList();
        List<LessonSkill> mappings = skillIds.isEmpty() ? List.of() : skills.findMappingsForSkills(skillIds);
        return toGraphData(courseSkills, prereqs, mappings);
    }

    private static List<Skill> requireValidSkills(UUID courseId, List<Skill> raw) {
        if (raw == null) {
            throw new IllegalStateException("Invalid stored skill graph");
        }
        Set<UUID> seen = new HashSet<>(raw.size());
        for (Skill skill : raw) {
            if (skill == null || skill.id() == null || !courseId.equals(skill.courseId())
                    || skill.name() == null || skill.name().isBlank() || !seen.add(skill.id())) {
                throw new IllegalStateException("Invalid stored skill graph");
            }
        }
        return raw;
    }

    private static List<SkillPrerequisite> requireValidPrerequisites(
            UUID courseId, List<Skill> courseSkills, List<SkillPrerequisite> raw) {
        if (raw == null) {
            throw new IllegalStateException("Invalid stored skill prerequisites");
        }
        Set<UUID> known = new HashSet<>(courseSkills.size());
        for (Skill skill : courseSkills) {
            known.add(skill.id());
        }
        for (SkillPrerequisite edge : raw) {
            if (edge == null || !courseId.equals(edge.courseId())
                    || !known.contains(edge.skillId())
                    || !known.contains(edge.prerequisiteSkillId())) {
                throw new IllegalStateException("Invalid stored skill prerequisite");
            }
        }
        return raw;
    }

    private static CourseGraphData toGraphData(
            List<Skill> courseSkills, List<SkillPrerequisite> prereqs, List<LessonSkill> mappings) {
        Map<UUID, Skill> byId = new LinkedHashMap<>(courseSkills.size());
        for (Skill skill : courseSkills) {
            byId.put(skill.id(), skill);
        }
        if (mappings == null) {
            throw new IllegalStateException("Invalid stored Lesson mappings");
        }
        Set<String> pairs = new HashSet<>();
        for (LessonSkill mapping : mappings) {
            if (mapping == null || mapping.lessonId() == null || !byId.containsKey(mapping.skillId())
                    || !pairs.add(mapping.lessonId() + "/" + mapping.skillId())) {
                throw new IllegalStateException("Invalid stored Lesson mapping");
            }
        }
        return new CourseGraphData(Map.copyOf(byId), List.copyOf(prereqs), List.copyOf(mappings));
    }

    private static void requireId(UUID id) {
        if (id == null) {
            throw new IllegalArgumentException("Identifier must not be null");
        }
    }

    private record CourseGraphData(
            Map<UUID, Skill> skillsById,
            List<SkillPrerequisite> prerequisites,
            List<LessonSkill> mappings) {}

    public record MasterySkillView(
            UUID id,
            String name,
            String description,
            MasteryState state,
            List<UUID> prerequisiteSkillIds,
            List<UUID> relatedLessonIds,
            BigDecimal latestScore,
            Instant latestAssessedAt) {
        public MasterySkillView {
            Objects.requireNonNull(id, "id");
            Objects.requireNonNull(name, "name");
            Objects.requireNonNull(state, "state");
            prerequisiteSkillIds = List.copyOf(Objects.requireNonNull(prerequisiteSkillIds, "prerequisiteSkillIds"));
            relatedLessonIds = List.copyOf(Objects.requireNonNull(relatedLessonIds, "relatedLessonIds"));
        }
    }

    public record MasteryMapView(
            UUID courseId,
            UUID learnerId,
            boolean adaptiveEnabled,
            List<MasterySkillView> skills) {
        public MasteryMapView {
            Objects.requireNonNull(courseId, "courseId");
            Objects.requireNonNull(learnerId, "learnerId");
            skills = List.copyOf(Objects.requireNonNull(skills, "skills"));
        }
    }

    public record MyRecommendationView(
            UUID courseId,
            String courseTitle,
            CurrentRecommendation recommendation,
            String targetLessonTitle) {
        public MyRecommendationView {
            Objects.requireNonNull(courseId, "courseId");
            Objects.requireNonNull(courseTitle, "courseTitle");
        }
    }

    /** ADR012 §13.2 (CT13.reads): per-skill mastery counts over joined learners. */
    public record SkillMasteryCount(
            UUID skillId,
            String skillName,
            long unknown,
            long learning,
            long mastered,
            long weak) {
        public SkillMasteryCount {
            Objects.requireNonNull(skillId, "skillId");
            Objects.requireNonNull(skillName, "skillName");
        }
    }
}
