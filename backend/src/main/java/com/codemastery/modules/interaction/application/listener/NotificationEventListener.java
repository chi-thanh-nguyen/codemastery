package com.codemastery.modules.interaction.application.listener;

import com.codemastery.modules.adaptive.application.event.RecommendationCreatedEvent;
import com.codemastery.modules.adaptive.application.event.RecommendationCreatedEvent.CreatedRecommendation;
import com.codemastery.modules.assessment.application.event.AssessmentActivityEvent;
import com.codemastery.modules.assessment.application.event.AssignmentGradedEvent;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent;
import com.codemastery.modules.assessment.application.service.AssignmentService;
import com.codemastery.modules.assessment.application.service.AssignmentService.ReminderCandidate;
import com.codemastery.modules.assessment.application.service.QuizService;
import com.codemastery.modules.course.application.event.ContentPublishedEvent;
import com.codemastery.modules.course.application.service.CourseCatalogueService;
import com.codemastery.modules.course.application.service.CourseCatalogueService.CourseContext;
import com.codemastery.modules.course.application.service.CourseCatalogueService.LessonName;
import com.codemastery.modules.course.application.service.EnrollmentService;
import com.codemastery.modules.interaction.application.service.NotificationService;
import com.codemastery.modules.interaction.application.service.NotificationService.NewNotification;
import com.codemastery.modules.interaction.domain.model.NotificationDestination;
import com.codemastery.modules.interaction.domain.model.NotificationType;
import com.zaxxer.hikari.HikariDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.sql.SQLException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;

import static com.codemastery.modules.interaction.domain.model.NotificationDestination.Kind.ASSIGNMENT;
import static com.codemastery.modules.interaction.domain.model.NotificationDestination.Kind.COURSE;
import static com.codemastery.modules.interaction.domain.model.NotificationDestination.Kind.GRADING;
import static com.codemastery.modules.interaction.domain.model.NotificationDestination.Kind.LESSON;
import static com.codemastery.modules.interaction.domain.model.NotificationDestination.Kind.QUIZ;
import static com.codemastery.modules.interaction.domain.model.NotificationDestination.Kind.QUIZ_RESULT;

/**
 * Interaction's notification subscriptions (IN15; ADR012 sections 8 and 9).
 *
 * <p>Every subscription runs {@code AFTER_COMMIT} of the producer's transaction and writes in its own
 * {@code REQUIRES_NEW} transaction after bounded, non-waiting admission, so a rolled-back publication,
 * submission or recommendation never notifies and a notification failure never rolls back or fails the producer. Failures are logged with the
 * event type and IDs only and the listener's own transaction is rolled back. Delivery is at most once; the
 * derived notification IDs make an accidental second delivery harmless. Delivery beyond the pool budget
 * is skipped without waiting. This class must never use a plain
 * {@code @EventListener}: it would join the producer's transaction (ADR012 section 8).
 *
 * <p>Subscribed: CT26 {@link ContentPublishedEvent}, CT27 {@link AssignmentGradedEvent}, CT28
 * {@link QuizSubmittedEvent}, CT29 {@link RecommendationCreatedEvent} and CT11
 * {@link AssessmentActivityEvent}.
 */
@Component
public class NotificationEventListener {

    private static final Logger LOG = LoggerFactory.getLogger(NotificationEventListener.class);
    private static final String PUBLISHED = "published";

    private final NotificationService notifications;
    private final CourseCatalogueService catalogue;
    private final AssignmentService assignments;
    private final QuizService quizzes;
    private final EnrollmentService enrollments;
    private final TransactionTemplate deliveryTx;
    private final HikariDataSource pool;
    private final AtomicInteger deliveries = new AtomicInteger();

    public NotificationEventListener(NotificationService notifications, CourseCatalogueService catalogue,
                                     AssignmentService assignments, QuizService quizzes,
                                     EnrollmentService enrollments) {
        this(notifications, catalogue, assignments, quizzes, enrollments, null, null);
    }

    @Autowired
    public NotificationEventListener(NotificationService notifications, CourseCatalogueService catalogue,
                                     AssignmentService assignments, QuizService quizzes, EnrollmentService enrollments,
                                     PlatformTransactionManager transactions, DataSource dataSource) {
        this.notifications = Objects.requireNonNull(notifications);
        this.catalogue = Objects.requireNonNull(catalogue);
        this.assignments = Objects.requireNonNull(assignments);
        this.quizzes = Objects.requireNonNull(quizzes);
        this.enrollments = Objects.requireNonNull(enrollments);
        if ((transactions == null) != (dataSource == null)) throw new IllegalArgumentException("Incomplete delivery transaction configuration");
        // The five-argument constructor is an unproxied unit-test seam only.
        deliveryTx = transactions == null ? null : new TransactionTemplate(transactions);
        if (deliveryTx != null) deliveryTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        try {
            pool = dataSource == null ? null : Objects.requireNonNull(dataSource.unwrap(HikariDataSource.class), "application Hikari pool");
        } catch (SQLException unsupported) {
            throw new IllegalStateException("Notification admission requires the application Hikari pool", unsupported);
        }
    }

    /** CT11 destinations: publication notices for joined Learners and submission task notices for the owner. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onAssessmentActivity(AssessmentActivityEvent event) {
        deliver("AssessmentActivityEvent", "course=" + event.courseId() + " resource=" + event.resourceId(), () -> {
            boolean quiz = event.kind() == AssessmentActivityEvent.Kind.QUIZ_PUBLISHED;
            boolean grading = event.kind() == AssessmentActivityEvent.Kind.SUBMISSION_RECEIVED;
            UUID lessonId = null;
            String title;
            if (quiz) {
                Optional<String> published = quizzes.readPublishedQuizTitle(event.courseId(), event.resourceId());
                if (published.isEmpty()) return;
                title = published.get();
            } else {
                Optional<ReminderCandidate> state = assignments.lockNotificationState(event.resourceId());
                if (state.isEmpty() || !state.get().courseId().equals(event.courseId())) return;
                title = state.get().assignmentTitle();
                lessonId = state.get().lessonId();
            }
            Optional<CourseContext> context = publishedCourse(event.courseId(), lessonId == null ? Set.of() : Set.of(lessonId));
            if (context.isEmpty() || lessonId != null && publishedLesson(context.get(), lessonId) == null) return;
            String course = context.get().courseTitle();
            List<UUID> recipients = grading
                    ? catalogue.readNotificationInstructor(event.courseId()).stream().toList()
                    : List.copyOf(enrollments.joinedLearnerIds(event.courseId()));
            String message = grading
                    ? "A submission is ready to grade for \"" + title + "\" in \"" + course + "\"."
                    : "New " + (quiz ? "quiz" : "assignment") + " in \"" + course + "\": \"" + title + "\".";
            var destination = new NotificationDestination(grading ? GRADING : quiz ? QUIZ : ASSIGNMENT,
                    event.courseId(), event.resourceId());
            NotificationType type = grading ? NotificationType.GRADING : NotificationType.CONTENT;
            notifications.create(recipients.stream().map(recipient -> new NewNotification(
                    NotificationService.derivedId("assessment-activity", event.eventId().toString(), recipient.toString()),
                    recipient, message, destination, type)).toList());
        });
    }

    /** CT26: one notification per recipient when a Lesson of a published Course was published. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onContentPublished(ContentPublishedEvent event) {
        deliver("ContentPublishedEvent", "course=" + event.courseId() + " lesson=" + event.lessonId(), () -> {
            Optional<CourseContext> context = publishedCourse(event.courseId(), Set.of(event.lessonId()));
            if (context.isEmpty()) {
                return;
            }
            LessonName lesson = publishedLesson(context.get(), event.lessonId());
            if (lesson == null) {
                return;
            }
            String message = "New lesson in \"" + context.get().courseTitle() + "\": \"" + lesson.title() + "\".";
            String publishedAt = event.publishedAt().truncatedTo(ChronoUnit.MICROS).toString();
            List<NewNotification> rows = event.recipientLearnerIds().stream()
                    .map(recipient -> new NewNotification(
                            NotificationService.derivedId("content-published", event.lessonId().toString(),
                                    publishedAt, recipient.toString()),
                            recipient, message, new NotificationDestination(LESSON, event.courseId(), event.lessonId()), NotificationType.CONTENT))
                    .toList();
            notifications.create(rows);
        });
    }

    /**
     * CT27 (ADR012 section 9.2, r2): one notification for the graded learner. The event's
     * {@code assignmentPublished}, {@code lessonId} and {@code assignmentTitle} are producer-time facts that are
     * never used here: admission and the message come from the locked Assessment state, because the Assignment
     * can be hidden, renamed or rebound between the grade commit and this listener. Steps, in this order:
     * (1) lock the Assignment state as this transaction's first row lock, skip when not published; (2) skip unless
     * the learner still has a Submission; (3) read the Course and, when bound, the locked Lesson, and skip unless
     * both are published; (4) skip unless the learner is still joined to the Course; (5) create the notification.
     */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onAssignmentGraded(AssignmentGradedEvent event) {
        deliver("AssignmentGradedEvent", "assignment=" + event.assignmentId() + " submission="
                + event.submissionId(), () -> {
            Optional<ReminderCandidate> locked = assignments.lockNotificationState(event.assignmentId());
            if (locked.isEmpty() || !locked.get().submittedLearnerIds().contains(event.learnerId())) {
                LOG.debug("Notification skipped: Assignment {} is not published or has no Submission", event.assignmentId());
                return;
            }
            ReminderCandidate state = locked.get();
            UUID lessonId = state.lessonId();
            Optional<CourseContext> context = publishedCourse(state.courseId(),
                    lessonId == null ? Set.of() : Set.of(lessonId));
            if (context.isEmpty() || (lessonId != null && publishedLesson(context.get(), lessonId) == null)) {
                return;
            }
            if (!enrollments.joinedLearnerIds(state.courseId()).contains(event.learnerId())) {
                LOG.debug("Notification skipped: learner of Submission {} has left Course {}",
                        event.submissionId(), state.courseId());
                return;
            }
            String course = context.get().courseTitle();
            String message = event.regrade()
                    ? "The grade for your submission to \"" + state.assignmentTitle() + "\" in \"" + course
                            + "\" was updated."
                    : "Your submission for \"" + state.assignmentTitle() + "\" in \"" + course
                            + "\" has been graded.";
            notifications.create(List.of(new NewNotification(
                    NotificationService.derivedId("assignment-graded", event.submissionId().toString(),
                            event.gradedAt().truncatedTo(ChronoUnit.MICROS).toString()),
                    event.learnerId(), message, new NotificationDestination(ASSIGNMENT, state.courseId(), state.assignmentId()), NotificationType.RESULT)));
        });
    }

    /** CT28: one result notification for the learner of every submitted quiz of a published Course. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onQuizSubmitted(QuizSubmittedEvent event) {
        deliver("QuizSubmittedEvent", "course=" + event.courseId() + " attempt=" + event.attemptId(), () -> {
            Optional<CourseContext> context = publishedCourse(event.courseId(), Set.of());
            if (context.isEmpty()) {
                return;
            }
            String kind = switch (event.quizKind()) {
                case "diagnostic" -> "placement quiz";
                case "practice" -> "practice quiz";
                case "test" -> "test";
                default -> throw new IllegalStateException("Unknown quiz kind");
            };
            String message = "Your " + kind + " result in \"" + context.get().courseTitle()
                    + "\" is ready (attempt " + event.attemptNumber() + ").";
            notifications.create(List.of(new NewNotification(
                    NotificationService.derivedId("quiz-result", event.attemptId().toString()),
                    event.learnerId(), message, new NotificationDestination(QUIZ_RESULT, event.courseId(), event.attemptId(), event.quizId()), NotificationType.RESULT)));
        });
    }

    /**
     * CT29: at most two notifications per event, a review notification for the inserted {@code remedial} row
     * and one test-out notification for the inserted {@code skip} rows. {@code continue} rows never notify.
     */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onRecommendationCreated(RecommendationCreatedEvent event) {
        deliver("RecommendationCreatedEvent", "course=" + event.courseId() + " learner=" + event.learnerId(), () -> {
            List<CreatedRecommendation> remedial = event.recommendations().stream()
                    .filter(row -> "remedial".equals(row.type())).toList();
            List<CreatedRecommendation> skips = event.recommendations().stream()
                    .filter(row -> "skip".equals(row.type())).toList();
            if (remedial.isEmpty() && skips.isEmpty()) {
                return;
            }
            Set<UUID> lessonIds = new LinkedHashSet<>();
            remedial.forEach(row -> lessonIds.add(row.targetLessonId()));
            if (skips.size() == 1) {
                lessonIds.add(skips.get(0).targetLessonId());
            }
            Optional<CourseContext> context = publishedCourse(event.courseId(), lessonIds);
            if (context.isEmpty()) {
                return;
            }
            String course = context.get().courseTitle();
            List<NewNotification> rows = new ArrayList<>(2);
            for (CreatedRecommendation row : remedial) {
                LessonName lesson = publishedLesson(context.get(), row.targetLessonId());
                if (lesson != null) {
                    rows.add(new NewNotification(
                            NotificationService.derivedId("recommendation", row.recommendationId().toString()),
                            event.learnerId(),
                            "New review recommendation in \"" + course + "\": \"" + lesson.title() + "\". "
                                    + row.reason(), new NotificationDestination(LESSON, event.courseId(), row.targetLessonId()), NotificationType.RECOMMENDATION));
                }
            }
            if (!skips.isEmpty()) {
                // The lowest UUID by its lowercase text, which is the order PostgreSQL uses for uuid values.
                UUID lowest = skips.stream().map(CreatedRecommendation::recommendationId)
                        .min(Comparator.comparing(UUID::toString)).orElseThrow();
                String message = null;
                if (skips.size() == 1) {
                    LessonName lesson = publishedLesson(context.get(), skips.get(0).targetLessonId());
                    if (lesson != null) {
                        message = "You tested out of the lesson \"" + lesson.title() + "\" in \"" + course + "\".";
                    }
                } else {
                    message = "You tested out of " + skips.size() + " lessons in \"" + course + "\".";
                }
                if (message != null) {
                    rows.add(new NewNotification(NotificationService.derivedId("test-out", lowest.toString()),
                            event.learnerId(), message, skips.size() == 1
                                    ? new NotificationDestination(LESSON, event.courseId(), skips.getFirst().targetLessonId())
                                    : new NotificationDestination(COURSE, event.courseId(), null), NotificationType.RECOMMENDATION));
                }
            }
            if (!rows.isEmpty()) {
                notifications.create(rows);
            }
        });
    }

    /** ADR012 section 4.1 visibility precondition: the Course must exist and be published. */
    private Optional<CourseContext> publishedCourse(UUID courseId, Set<UUID> lessonIds) {
        Optional<CourseContext> context = catalogue.readCourseContext(courseId, lessonIds)
                .filter(found -> PUBLISHED.equals(found.coursePublicationStatus()));
        if (context.isEmpty()) {
            LOG.debug("Notification skipped: Course {} is missing or not published", courseId);
        }
        return context;
    }

    /** The named Lesson when it belongs to the Course and is published; otherwise null (nothing created). */
    private static LessonName publishedLesson(CourseContext context, UUID lessonId) {
        LessonName lesson = context.lessons().get(lessonId);
        if (lesson == null || !PUBLISHED.equals(lesson.publicationStatus())) {
            LOG.debug("Notification skipped: Lesson {} is missing or not published", lessonId);
            return null;
        }
        return lesson;
    }

    /**
     * Failure isolation (ADR012 section 8): nothing escapes to the transaction callback and only the event
     * type, IDs and the exception class are logged (no messages, which can carry SQL or content).
     */
    private void deliver(String eventType, String ids, Runnable work) {
        // At most pool-size - 1 producer callbacks may wait for an independent connection.
        // Another producer must be able to skip delivery and return its connection instead of
        // completing a pool-only wait cycle. A one-connection pool skips every notification.
        if (pool != null && !admitDelivery()) {
            LOG.warn("Notification subscription skipped: event={} {} cause=pool-admission", eventType, ids);
            return;
        }
        try {
            if (deliveryTx == null) work.run();
            else deliveryTx.executeWithoutResult(status -> work.run());
        } catch (RuntimeException failure) {
            // Includes transaction acquisition and commit, not just the handler body.
            LOG.warn("Notification subscription failed: event={} {} cause={}", eventType, ids,
                    failure.getClass().getName());
        } finally {
            if (pool != null) deliveries.decrementAndGet();
        }
    }

    private boolean admitDelivery() {
        int active = deliveries.get();
        while (active < pool.getMaximumPoolSize() - 1) {
            if (deliveries.compareAndSet(active, active + 1)) return true;
            active = deliveries.get();
        }
        return false;
    }
}
