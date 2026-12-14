package com.codemastery.modules.interaction.application.scheduler;

import com.codemastery.modules.assessment.application.service.AssignmentService;
import com.codemastery.modules.assessment.application.service.AssignmentService.ReminderCandidate;
import com.codemastery.modules.assessment.application.service.AssignmentService.ReminderCursor;
import com.codemastery.modules.course.application.service.CourseCatalogueService;
import com.codemastery.modules.course.application.service.CourseCatalogueService.CourseContext;
import com.codemastery.modules.course.application.service.CourseCatalogueService.LessonContext;
import com.codemastery.modules.course.application.service.EnrollmentService;
import com.codemastery.modules.interaction.application.service.NotificationService;
import com.codemastery.modules.interaction.application.service.NotificationService.NewNotification;
import com.codemastery.modules.interaction.domain.model.NotificationDestination;
import com.codemastery.modules.interaction.domain.model.NotificationType;
import com.codemastery.common.config.AppConfig.DeadlineReminderSettings;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Deadline reminder scheduling (IN08; CT11.reminders, ADR012 section 5, with CT38.feature.deadline-reminders,
 * section 3.5). In-app reminders only.
 *
 * <p>The bean exists only when {@code app.deadline-reminder.enabled} is {@code true}; disabled suppresses reminders
 * only. The lead time, delay and batch size come from {@code app.deadline-reminder.lead-minutes},
 * {@code .delay-ms} and {@code .batch-size}; no value or default is chosen here. Fixed-delay runs do not overlap in
 * one process, and several instances are safe because the derived notification IDs make creation idempotent.
 *
 * <p>Each run samples {@code now} once, discovers candidates by keyset pages (an unlocked snapshot used only to
 * choose Assignment IDs and to advance the cursor), and handles every candidate in its own READ COMMITTED
 * read-write transaction whose first row lock is Assessment's {@code lockNotificationState}. Everything after the
 * lock (title, deadline, bound Lesson, submitters) comes from the locked state, never from the discovery row.
 * A failing candidate is logged with IDs only and the run continues; the next run retries it.
 */
@Component
@ConditionalOnProperty(name = "app.deadline-reminder.enabled", havingValue = "true")
public class DeadlineReminderScheduler {

    private static final Logger LOG = LoggerFactory.getLogger(DeadlineReminderScheduler.class);
    private static final String PUBLISHED = "published";

    private final AssignmentService assignments;
    private final EnrollmentService enrollments;
    private final CourseCatalogueService catalogue;
    private final NotificationService notifications;
    private final TransactionOperations transaction;
    private final int leadMinutes;
    private final int batchSize;
    private final Clock clock;

    @Autowired
    public DeadlineReminderScheduler(AssignmentService assignments, EnrollmentService enrollments,
                                     CourseCatalogueService catalogue, NotificationService notifications,
                                     PlatformTransactionManager transactionManager,
                                     DeadlineReminderSettings settings) {
        this(assignments, enrollments, catalogue, notifications, transactionManager,
                settings.leadMinutes(), settings.batchSize(), Clock.systemUTC());
    }

    /** Real transaction policy with a local clock seam; also used by PostgreSQL verification. */
    public DeadlineReminderScheduler(AssignmentService assignments, EnrollmentService enrollments,
                                     CourseCatalogueService catalogue, NotificationService notifications,
                                     PlatformTransactionManager transactionManager, int leadMinutes, int batchSize,
                                     Clock clock) {
        this(assignments, enrollments, catalogue, notifications, perCandidateTransaction(transactionManager),
                leadMinutes, batchSize, clock);
    }

    /** Explicit seams for deterministic tests: a controllable UTC clock and the per-candidate transaction. */
    public DeadlineReminderScheduler(AssignmentService assignments, EnrollmentService enrollments,
                                     CourseCatalogueService catalogue, NotificationService notifications,
                                     TransactionOperations transaction, int leadMinutes, int batchSize,
                                     Clock clock) {
        this.assignments = Objects.requireNonNull(assignments, "assignments");
        this.enrollments = Objects.requireNonNull(enrollments, "enrollments");
        this.catalogue = Objects.requireNonNull(catalogue, "catalogue");
        this.notifications = Objects.requireNonNull(notifications, "notifications");
        this.transaction = Objects.requireNonNull(transaction, "transaction");
        if (leadMinutes < 1) {
            throw new IllegalArgumentException("app.deadline-reminder.lead-minutes must be >= 1");
        }
        if (batchSize < 1) {
            throw new IllegalArgumentException("app.deadline-reminder.batch-size must be >= 1");
        }
        this.leadMinutes = leadMinutes;
        this.batchSize = batchSize;
        this.clock = Objects.requireNonNull(clock, "clock");
    }

    private static TransactionOperations perCandidateTransaction(PlatformTransactionManager manager) {
        TransactionTemplate template = new TransactionTemplate(Objects.requireNonNull(manager, "transactionManager"));
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        template.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        template.setReadOnly(false);
        return template;
    }

    @Scheduled(fixedDelayString = "${app.deadline-reminder.delay-ms}", scheduler = "deadlineReminderTaskScheduler")
    public void scheduledRun() {
        runPass();
    }

    /** One full pass over the current window; returns the number of reminders newly created. */
    public int runPass() {
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        Instant windowEnd = now.plus(leadMinutes, ChronoUnit.MINUTES);
        ReminderCursor cursor = null;
        int created = 0;
        while (true) {
            List<ReminderCandidate> page = assignments.findReminderCandidates(now, windowEnd, cursor, batchSize);
            for (ReminderCandidate candidate : page) {
                cursor = new ReminderCursor(candidate.deadlineAt(), candidate.assignmentId());
                UUID assignmentId = candidate.assignmentId();
                try {
                    Integer inserted = transaction.execute(status -> remind(assignmentId, windowEnd));
                    created += inserted == null ? 0 : inserted;
                } catch (RuntimeException failure) {
                    LOG.warn("Deadline reminder failed: assignment={} cause={}", assignmentId,
                            failure.getClass().getName());
                }
            }
            if (page.size() < batchSize) {
                return created;
            }
        }
    }

    /** One candidate, inside its own transaction (ADR012 section 5, step 3). Returns the new rows created. */
    private int remind(UUID assignmentId, Instant windowEnd) {
        // 1. Admission: the first row lock of this transaction; empty when no longer published.
        Optional<ReminderCandidate> locked = assignments.lockNotificationState(assignmentId);
        if (locked.isEmpty()) {
            LOG.debug("Reminder skipped: Assignment {} is missing or not published", assignmentId);
            return 0;
        }
        ReminderCandidate state = locked.get();

        // 2. Time is sampled after the lock: skip unless checkedAt < deadlineAt <= windowEnd.
        Instant checkedAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
        Instant deadline = state.deadlineAt().truncatedTo(ChronoUnit.MICROS);
        if (!checkedAt.isBefore(deadline) || deadline.isAfter(windowEnd)) {
            LOG.debug("Reminder skipped: deadline of Assignment {} is outside the window", assignmentId);
            return 0;
        }

        // 3. Visibility: the Course, and a bound Lesson, must be published.
        String courseTitle = publishedCourseTitle(state);
        if (courseTitle == null) {
            return 0;
        }

        // 4. Recipients: joined learners minus the locked submitters; derived IDs make this idempotent.
        Set<UUID> recipients = new LinkedHashSet<>(enrollments.joinedLearnerIds(state.courseId()));
        recipients.removeAll(state.submittedLearnerIds());
        if (recipients.isEmpty()) {
            return 0;
        }
        String message = "Reminder: the assignment \"" + state.assignmentTitle() + "\" in \"" + courseTitle
                + "\" is due soon. Open the assignment to see its deadline.";
        List<NewNotification> rows = recipients.stream()
                .map(learner -> new NewNotification(
                        NotificationService.derivedId("deadline-reminder", state.assignmentId().toString(),
                                learner.toString(), deadline.toString()),
                        learner, message, new NotificationDestination(
                                NotificationDestination.Kind.ASSIGNMENT, state.courseId(), state.assignmentId()),
                        NotificationType.DEADLINE))
                .toList();
        return notifications.create(rows);
    }

    /** The Course title when the Course (and the bound Lesson, if any) is published; otherwise null. */
    private String publishedCourseTitle(ReminderCandidate state) {
        if (state.lessonId() != null) {
            Optional<LessonContext> lesson = catalogue.readLessonContext(state.lessonId());
            if (lesson.isEmpty() || !state.courseId().equals(lesson.get().courseId())
                    || !state.lessonId().equals(lesson.get().lessonId())
                    || !PUBLISHED.equals(lesson.get().coursePublicationStatus())
                    || !PUBLISHED.equals(lesson.get().lessonPublicationStatus())) {
                LOG.debug("Reminder skipped: Course or Lesson of Assignment {} is missing or not published",
                        state.assignmentId());
                return null;
            }
            return lesson.get().courseTitle();
        }
        Optional<CourseContext> course = catalogue.readCourseContext(state.courseId(), Set.of());
        if (course.isEmpty() || !state.courseId().equals(course.get().courseId())
                || !PUBLISHED.equals(course.get().coursePublicationStatus())) {
            LOG.debug("Reminder skipped: Course of Assignment {} is missing or not published", state.assignmentId());
            return null;
        }
        return course.get().courseTitle();
    }
}
