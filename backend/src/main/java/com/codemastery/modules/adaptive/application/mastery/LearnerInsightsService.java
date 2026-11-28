package com.codemastery.modules.adaptive.application.mastery;

import com.codemastery.common.api.PageResponse;
import com.codemastery.modules.adaptive.domain.model.MasteryState;
import com.codemastery.modules.adaptive.domain.model.PathRecommendation;
import com.codemastery.modules.adaptive.domain.model.RecommendationType;
import com.codemastery.modules.adaptive.domain.model.Skill;
import com.codemastery.modules.adaptive.domain.repository.LearnerSkillMasteryRepository;
import com.codemastery.modules.adaptive.domain.repository.PathRecommendationRepository;
import com.codemastery.modules.adaptive.domain.repository.SkillRepository;
import com.codemastery.modules.assessment.application.service.AttemptService;
import com.codemastery.modules.assessment.application.service.AttemptService.LearnerAttemptSummary;
import com.codemastery.modules.course.application.service.EnrollmentService;
import com.codemastery.modules.course.application.service.EnrollmentService.CourseLearner;
import com.codemastery.modules.course.application.service.LessonProgressService;
import com.codemastery.modules.course.application.service.LessonProgressService.LearnerCourseState;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * AD16 owning-Instructor learner insights (CT33.insights, ADR011 §§14, 15).
 *
 * <p>Every operation runs in one read-only {@code REPEATABLE READ} snapshot and enforces Course
 * ownership plus ACTIVE/COMPLETED learner membership through Course's CT33 reads before querying
 * mastery, recommendation history or submitted attempts. Instructor reads expose the unfiltered
 * recommendation audit marker and full append-only history.
 */
@Service
public class LearnerInsightsService {

    private final EnrollmentService enrollments;
    private final LessonProgressService learnerStates;
    private final SkillRepository skills;
    private final LearnerSkillMasteryRepository masteries;
    private final PathRecommendationRepository recommendations;
    private final AttemptService attempts;

    public LearnerInsightsService(
            EnrollmentService enrollments,
            LessonProgressService learnerStates,
            SkillRepository skills,
            LearnerSkillMasteryRepository masteries,
            PathRecommendationRepository recommendations,
            AttemptService attempts) {
        this.enrollments = Objects.requireNonNull(enrollments, "enrollments");
        this.learnerStates = Objects.requireNonNull(learnerStates, "learnerStates");
        this.skills = Objects.requireNonNull(skills, "skills");
        this.masteries = Objects.requireNonNull(masteries, "masteries");
        this.recommendations = Objects.requireNonNull(recommendations, "recommendations");
        this.attempts = Objects.requireNonNull(attempts, "attempts");
    }

    /**
     * ADR011 §14: paged list of ACTIVE/COMPLETED learners in an owning Instructor's Course, with
     * CT22 progress, mastery-state counts over all Course skills and the unfiltered current
     * recommendation audit marker.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<CourseLearnerInsight> listLearners(UUID courseId, int page, int size) {
        requireId(courseId);
        PageResponse.validateRequest(page, size);

        PageResponse<CourseLearner> learnersPage = enrollments.listJoinedLearners(courseId, page, size);
        if (learnersPage == null) {
            throw new IllegalStateException("Invalid CT33 joined learners page");
        }
        if (learnersPage.content().isEmpty()) {
            return new PageResponse<>(
                    List.of(), learnersPage.page(), learnersPage.size(),
                    learnersPage.totalElements(), learnersPage.totalPages());
        }

        Set<UUID> skillIds = readCourseSkillIds(courseId);
        Set<UUID> learnerIds = new HashSet<>(learnersPage.content().size());
        Set<UUID> enrollmentIds = new HashSet<>(learnersPage.content().size());
        for (CourseLearner learner : learnersPage.content()) {
            learnerIds.add(learner.learnerId());
            enrollmentIds.add(learner.enrollmentId());
        }

        Map<UUID, Map<UUID, MasteryState>> statesByLearner = skillIds.isEmpty()
                ? Map.of()
                : masteries.findStatesForLearners(learnerIds, skillIds);
        Map<UUID, PathRecommendation> latestByEnrollment =
                recommendations.findLatestGuidanceForEnrollments(enrollmentIds);

        List<CourseLearnerInsight> content = new ArrayList<>(learnersPage.content().size());
        for (CourseLearner learner : learnersPage.content()) {
            Map<UUID, MasteryState> learnerStatesMap = statesByLearner.getOrDefault(learner.learnerId(), Map.of());
            MasteryCounts counts = countMasteryStates(skillIds, learnerStatesMap);
            PathRecommendation latest = latestByEnrollment.get(learner.enrollmentId());
            RecommendationMarker marker = latest == null
                    ? null
                    : new RecommendationMarker(latest.recommendationType(), latest.recommendedAt());
            content.add(toInsight(learner, counts, marker));
        }

        return new PageResponse<>(
                content, learnersPage.page(), learnersPage.size(),
                learnersPage.totalElements(), learnersPage.totalPages());
    }

    /**
     * ADR011 §14: single joined learner insight row for an owning Instructor; LEFT, absent or
     * foreign learners are concealed as 404.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public CourseLearnerInsight readLearner(UUID courseId, UUID learnerId) {
        requireId(courseId);
        requireId(learnerId);

        CourseLearner learner = enrollments.readJoinedLearner(courseId, learnerId);
        if (learner == null) {
            throw new IllegalStateException("Invalid CT33 joined learner result");
        }
        Set<UUID> skillIds = readCourseSkillIds(courseId);
        Map<UUID, MasteryState> stored = skillIds.isEmpty()
                ? Map.of()
                : masteries.findStates(learnerId, skillIds);
        MasteryCounts counts = countMasteryStates(skillIds, stored);
        PathRecommendation latest = recommendations
                .findLatestGuidanceForEnrollments(List.of(learner.enrollmentId()))
                .get(learner.enrollmentId());
        RecommendationMarker marker = latest == null
                ? null
                : new RecommendationMarker(latest.recommendationType(), latest.recommendedAt());
        return toInsight(learner, counts, marker);
    }

    /**
     * ADR011 §§9, 14, 15: full append-only recommendation history (continue, skip, remedial) of
     * one joined learner in an owning Instructor's Course, paged in ADR011 §9 order.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<PathRecommendation> listLearnerRecommendations(
            UUID courseId, UUID learnerId, int page, int size) {
        requireId(courseId);
        requireId(learnerId);
        PageResponse.validateRequest(page, size);

        LearnerCourseState state = learnerStates.readOwnedLearnerState(courseId, learnerId);
        if (state == null || state.enrollmentId() == null) {
            throw new IllegalStateException("Invalid CT33 owned learner state");
        }

        long total = recommendations.countHistory(state.enrollmentId());
        if ((long) page * size >= total) {
            return new PageResponse<>(List.of(), page, size, total);
        }
        List<PathRecommendation> rows = recommendations.findHistoryPage(state.enrollmentId(), page, size);
        return new PageResponse<>(rows, page, size, total);
    }

    /**
     * ADR011 §§12, 14, 15: submitted quiz attempts of one joined learner in an owning Instructor's
     * Course (no answer keys). Verifies ACTIVE/COMPLETED membership in the same snapshot before
     * calling Assessment.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<LearnerAttemptSummary> listLearnerAttempts(
            UUID courseId, UUID learnerId, int page, int size) {
        requireId(courseId);
        requireId(learnerId);
        PageResponse.validateRequest(page, size);

        LearnerCourseState state = learnerStates.readOwnedLearnerState(courseId, learnerId);
        if (state == null || !courseId.equals(state.courseId()) || !learnerId.equals(state.learnerId())) {
            throw new IllegalStateException("Invalid CT33 owned learner state");
        }
        return attempts.listLearnerAttemptsForOwner(courseId, learnerId, page, size);
    }

    private Set<UUID> readCourseSkillIds(UUID courseId) {
        List<Skill> courseSkills = skills.findSkills(courseId);
        if (courseSkills == null) {
            throw new IllegalStateException("Invalid stored skill graph");
        }
        Set<UUID> ids = new HashSet<>(courseSkills.size());
        for (Skill skill : courseSkills) {
            if (skill == null || skill.id() == null || !courseId.equals(skill.courseId())
                    || !ids.add(skill.id())) {
                throw new IllegalStateException("Invalid stored skill graph");
            }
        }
        return Set.copyOf(ids);
    }

    private static MasteryCounts countMasteryStates(Set<UUID> skillIds, Map<UUID, MasteryState> stored) {
        int learning = 0;
        int mastered = 0;
        int weak = 0;
        for (UUID skillId : skillIds) {
            MasteryState state = stored.getOrDefault(skillId, MasteryState.UNKNOWN);
            switch (state) {
                case LEARNING -> learning++;
                case MASTERED -> mastered++;
                case WEAK -> weak++;
                case UNKNOWN -> { }
            }
        }
        int unknown = skillIds.size() - learning - mastered - weak;
        return new MasteryCounts(unknown, learning, mastered, weak);
    }

    private static CourseLearnerInsight toInsight(
            CourseLearner learner, MasteryCounts counts, RecommendationMarker marker) {
        return new CourseLearnerInsight(
                learner.learnerId(),
                learner.displayName(),
                learner.membershipStatus(),
                learner.completedLessons(),
                learner.totalLessons(),
                learner.progressPercentage(),
                counts,
                marker);
    }

    private static void requireId(UUID id) {
        if (id == null) {
            throw new IllegalArgumentException("Identifier must not be null");
        }
    }

    public record MasteryCounts(int unknown, int learning, int mastered, int weak) {}

    public record RecommendationMarker(RecommendationType type, Instant recommendedAt) {
        public RecommendationMarker {
            Objects.requireNonNull(type, "type");
            Objects.requireNonNull(recommendedAt, "recommendedAt");
        }
    }

    public record CourseLearnerInsight(
            UUID learnerId,
            String displayName,
            String membershipStatus,
            int completedLessons,
            int totalLessons,
            int progressPercentage,
            MasteryCounts masteryCounts,
            RecommendationMarker currentRecommendation) {
        public CourseLearnerInsight {
            Objects.requireNonNull(learnerId, "learnerId");
            Objects.requireNonNull(membershipStatus, "membershipStatus");
            Objects.requireNonNull(masteryCounts, "masteryCounts");
        }
    }
}