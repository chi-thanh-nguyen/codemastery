package com.codemastery.modules.admin.application.reporting;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService.SkillMasteryCount;
import com.codemastery.modules.assessment.application.service.AttemptService;
import com.codemastery.modules.assessment.application.service.AttemptService.QuizOutcome;
import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.auth.application.service.UserAccountService.CurrentIdentity;
import com.codemastery.modules.auth.application.service.UserAccountService.IdentityRole;
import com.codemastery.modules.course.application.service.EnrollmentService;
import com.codemastery.modules.course.application.service.EnrollmentService.CourseEnrollmentMetrics;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Platform metrics (IN12; CT13.metrics, CT13.reads and CT13.rest in ADR012 section 13).
 *
 * <p>Admin owns only orchestration and the one figure that is not computed by an owning module. The service
 * requires an active Administrator, then composes the approved actorless reads of the owning modules in one
 * read-only REPEATABLE READ transaction: Course's {@code readEnrollmentMetrics}, Assessment's
 * {@code readQuizOutcome} and Adaptive's {@code readMasteryDistribution}. Admin reads no other module's tables and
 * the joined-learner IDs never leave the backend. Metrics are descriptive snapshots, so nothing is written.
 */
@Service
public class PlatformMetricsService {

    private final EnrollmentService enrollments;
    private final AttemptService attempts;
    private final MasteryQueryService mastery;
    private final UserAccountService identities;
    private final TransactionTemplate snapshot;

    public PlatformMetricsService(EnrollmentService enrollments, AttemptService attempts, MasteryQueryService mastery,
                                  UserAccountService identities, PlatformTransactionManager transactions) {
        this.enrollments = Objects.requireNonNull(enrollments);
        this.attempts = Objects.requireNonNull(attempts);
        this.mastery = Objects.requireNonNull(mastery);
        this.identities = Objects.requireNonNull(identities);
        this.snapshot = new TransactionTemplate(Objects.requireNonNull(transactions));
        this.snapshot.setReadOnly(true);
        this.snapshot.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
    }

    /** One Course row ({@code B7CourseMetrics}); the rate and the average are null when they are undefined. */
    public record CourseMetricsView(
            UUID courseId, String title, String publicationStatus,
            long activeEnrollments, long completedEnrollments, long leftEnrollments,
            long joinedLearners, long completedLearners, Integer completionRatePercent,
            long scoredLearnerQuizPairs, BigDecimal averageQuizScore) {}

    /** Mastery-state counts of joined learners for one Course skill ({@code B7SkillMasteryCount}). */
    public record SkillMasteryView(UUID skillId, String skillName, long unknown, long learning, long mastered,
                                   long weak) {}

    /** The Course row plus the per-skill distribution ({@code B7CourseMetricsDetail}). */
    public record CourseMetricsDetailView(CourseMetricsView course, List<SkillMasteryView> masteryDistribution) {}

    /**
     * Per-Course figures for every Course, hidden and published, ordered by the owning module. ADR012 section 12
     * stage order: malformed paging is 400 (stage 2) before the role 403 (stage 3), and both precede any read.
     * A null {@code page} or {@code size} uses the approved paging defaults.
     */
    public PageResponse<CourseMetricsView> listCourseMetrics(Integer page, Integer size) {
        int pageNumber = page == null ? PageResponse.DEFAULT_PAGE : page;
        int pageSize = size == null ? PageResponse.DEFAULT_SIZE : size;
        PageResponse.validateRequest(pageNumber, pageSize);
        requireAdministrator();

        // Transaction setup can fail too; it must follow syntax and service-level role admission.
        return readSnapshot(() -> {
            PageResponse<CourseEnrollmentMetrics> courses = enrollments.readEnrollmentMetrics(pageNumber, pageSize);
            List<CourseMetricsView> rows = courses.content().stream()
                    .map(course -> row(course, attempts.readQuizOutcome(course.courseId(), course.joinedLearnerIds())))
                    .toList();
            return new PageResponse<>(rows, courses.page(), courses.size(), courses.totalElements(),
                    courses.totalPages());
        });
    }

    /** One Course (hidden or published): the row figures plus the mastery distribution, in skill name order. */
    public CourseMetricsDetailView readCourseMetrics(UUID courseId) {
        Objects.requireNonNull(courseId, "courseId");
        requireAdministrator();

        return readSnapshot(() -> {
            CourseEnrollmentMetrics course = enrollments.readEnrollmentMetrics(courseId)
                    .orElseThrow(PlatformMetricsService::unavailable);
            QuizOutcome outcome = attempts.readQuizOutcome(courseId, course.joinedLearnerIds());
            List<SkillMasteryView> distribution = mastery.readMasteryDistribution(courseId, course.joinedLearnerIds())
                    .stream().map(PlatformMetricsService::skill).toList();
            return new CourseMetricsDetailView(row(course, outcome), distribution);
        });
    }

    private <T> T readSnapshot(Supplier<T> read) {
        // REQUIRED may join an existing transaction; never inherit a weaker or writable snapshot,
        // including an empty page that would not reach Assessment's or Adaptive's snapshot guard.
        if (TransactionSynchronizationManager.isActualTransactionActive()
                && (!TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                    || !Integer.valueOf(TransactionDefinition.ISOLATION_REPEATABLE_READ).equals(
                            TransactionSynchronizationManager.getCurrentTransactionIsolationLevel()))) {
            throw new IllegalStateException("Reporting requires a read-only REPEATABLE READ snapshot");
        }
        return snapshot.execute(status -> read.get());
    }

    private void requireAdministrator() {
        CurrentIdentity actor = identities.requireCurrentIdentity();
        if (actor.role() != IdentityRole.ADMINISTRATOR) {
            throw new AccessDeniedException("Access denied");
        }
    }

    /**
     * Joined learners are the active and completed Enrollments. The completion rate is
     * {@code floor(100 x completedLearners / joinedLearners)} and null when nobody has joined; left learners are
     * excluded from every rate. Everything else is passed through from the owning modules.
     */
    private static CourseMetricsView row(CourseEnrollmentMetrics course, QuizOutcome outcome) {
        long joined = course.activeEnrollments() + course.completedEnrollments();
        Integer rate = joined == 0 ? null : (int) Math.floorDiv(100L * course.completedLearners(), joined);
        return new CourseMetricsView(course.courseId(), course.title(), course.publicationStatus(),
                course.activeEnrollments(), course.completedEnrollments(), course.leftEnrollments(), joined,
                course.completedLearners(), rate, outcome.scoredLearnerQuizPairs(), outcome.averageQuizScore());
    }

    private static SkillMasteryView skill(SkillMasteryCount count) {
        return new SkillMasteryView(count.skillId(), count.skillName(), count.unknown(), count.learning(),
                count.mastered(), count.weak());
    }

    private static ResourceNotFoundException unavailable() {
        return new ResourceNotFoundException("Resource not available");
    }
}
