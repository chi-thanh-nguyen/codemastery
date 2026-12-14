package com.codemastery.modules.interaction;

import com.codemastery.modules.adaptive.application.event.RecommendationCreatedEvent;
import com.codemastery.modules.adaptive.application.event.RecommendationCreatedEvent.CreatedRecommendation;
import com.codemastery.modules.assessment.application.event.AssessmentActivityEvent;
import com.codemastery.modules.assessment.application.event.AssignmentGradedEvent;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent;
import com.codemastery.modules.assessment.application.event.QuizSubmittedEvent.AnswerEvidence;
import com.codemastery.modules.assessment.application.service.AssignmentService;
import com.codemastery.modules.assessment.application.service.AssignmentService.ReminderCandidate;
import com.codemastery.modules.assessment.application.service.QuizService;
import com.codemastery.modules.course.application.event.ContentPublishedEvent;
import com.codemastery.modules.course.application.service.CourseCatalogueService;
import com.codemastery.modules.course.application.service.CourseCatalogueService.CourseContext;
import com.codemastery.modules.course.application.service.CourseCatalogueService.LessonName;
import com.codemastery.modules.course.application.service.EnrollmentService;
import com.codemastery.modules.interaction.application.listener.NotificationEventListener;
import com.codemastery.modules.interaction.application.service.NotificationService;
import com.codemastery.modules.interaction.application.service.NotificationService.NewNotification;
import com.codemastery.modules.interaction.domain.model.NotificationDestination;
import com.codemastery.modules.interaction.domain.model.NotificationDestination.Kind;
import com.codemastery.modules.interaction.domain.model.NotificationType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.event.EventListener;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.lang.reflect.Method;
import java.time.Instant;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** IN15 unit tests of the CT26, CT27, CT28 and CT29 subscriptions (ADR012 sections 8 and 9); services are doubles. */
@ExtendWith(MockitoExtension.class)
class NotificationEventListenerTest {

    private static final UUID COURSE = UUID.fromString("00000000-0000-0000-0000-0000000000c1");
    private static final UUID LESSON = UUID.fromString("00000000-0000-0000-0000-0000000000e1");
    private static final UUID LESSON_2 = UUID.fromString("00000000-0000-0000-0000-0000000000e2");
    private static final UUID LEARNER = UUID.fromString("00000000-0000-0000-0000-0000000000a1");
    private static final UUID LEARNER_2 = UUID.fromString("00000000-0000-0000-0000-0000000000a2");
    private static final Instant AT = Instant.parse("2026-11-25T03:04:05.123456Z");

    @Mock
    private NotificationService notifications;
    @Mock
    private CourseCatalogueService catalogue;
    @Mock
    private AssignmentService assignments;
    @Mock
    private QuizService quizzes;
    @Mock
    private EnrollmentService enrollments;

    private NotificationEventListener listener;

    @BeforeEach
    void setUp() {
        listener = new NotificationEventListener(notifications, catalogue, assignments, quizzes, enrollments);
    }

    private static CourseContext course(String status, LessonName... lessons) {
        return new CourseContext(COURSE, "Python Basics", status,
                Arrays.stream(lessons).collect(java.util.stream.Collectors.toMap(LessonName::lessonId, l -> l)));
    }

    private static LessonName lesson(UUID id, String title, String status) {
        return new LessonName(id, title, status);
    }

    @SuppressWarnings("unchecked")
    private List<NewNotification> created() {
        ArgumentCaptor<Collection<NewNotification>> captor = ArgumentCaptor.forClass(Collection.class);
        verify(notifications).create(captor.capture());
        return List.copyOf(captor.getValue());
    }

    // ------------------------------------------------------------------------------- wiring

    @Test
    void everySubscriptionIsAfterCommitWithProgrammaticAdmissionAndNoPlainEventListenerExists() {
        List<Method> handlers = Arrays.stream(NotificationEventListener.class.getDeclaredMethods())
                .filter(m -> m.isAnnotationPresent(TransactionalEventListener.class)).toList();

        assertEquals(Set.of("onContentPublished", "onAssignmentGraded", "onQuizSubmitted", "onRecommendationCreated", "onAssessmentActivity"),
                handlers.stream().map(Method::getName).collect(java.util.stream.Collectors.toSet()));
        assertFalse(NotificationEventListener.class.isAnnotationPresent(org.springframework.scheduling.annotation.Async.class));
        for (Method handler : handlers) {
            assertFalse(handler.isAnnotationPresent(org.springframework.scheduling.annotation.Async.class));
            assertEquals(TransactionPhase.AFTER_COMMIT, handler.getAnnotation(TransactionalEventListener.class).phase());
            assertFalse(handler.getAnnotation(TransactionalEventListener.class).fallbackExecution());
            Transactional tx = handler.getAnnotation(Transactional.class);
            assertNull(tx, "admission must precede transaction acquisition: " + handler.getName());
        }
        assertTrue(Arrays.stream(NotificationEventListener.class.getDeclaredMethods())
                .noneMatch(m -> m.isAnnotationPresent(EventListener.class)),
                "a plain listener would join the producer's transaction (ADR012 section 8)");
    }

    // ------------------------------------------------------------------------------- CT26

    @Test
    void contentPublishedCreatesOneNotificationPerRecipientWithDerivedIds() {
        when(catalogue.readCourseContext(COURSE, Set.of(LESSON)))
                .thenReturn(Optional.of(course("published", lesson(LESSON, "Loops", "published"))));

        listener.onContentPublished(new ContentPublishedEvent(COURSE, LESSON, AT, List.of(LEARNER, LEARNER_2)));

        List<NewNotification> rows = created();
        assertEquals(2, rows.size());
        assertEquals(new NotificationDestination(
                Kind.LESSON, COURSE, LESSON), rows.getFirst().destination());
        assertEquals(List.of(LEARNER, LEARNER_2), rows.stream().map(NewNotification::recipientId).toList());
        assertEquals("New lesson in \"Python Basics\": \"Loops\".", rows.get(0).message());
        assertEquals(NotificationService.derivedId("content-published", LESSON.toString(), AT.toString(),
                LEARNER.toString()), rows.get(0).id());
        assertEquals(NotificationService.derivedId("content-published", LESSON.toString(), AT.toString(),
                LEARNER_2.toString()), rows.get(1).id());
    }

    @Test
    void contentPublishedCreatesNothingForAHiddenCourseOrLessonOrMissingContext() {
        when(catalogue.readCourseContext(COURSE, Set.of(LESSON)))
                .thenReturn(Optional.of(course("hidden", lesson(LESSON, "Loops", "published"))))
                .thenReturn(Optional.of(course("published", lesson(LESSON, "Loops", "hidden"))))
                .thenReturn(Optional.of(course("published")))
                .thenReturn(Optional.empty());
        ContentPublishedEvent event = new ContentPublishedEvent(COURSE, LESSON, AT, List.of(LEARNER));

        for (int i = 0; i < 4; i++) {
            listener.onContentPublished(event);
        }

        verify(notifications, never()).create(anyCollection());
    }

    @Test void timestampIdentitiesNormalizeProducerNanosecondsToMicroseconds() {
        Instant nanos = AT.plusNanos(789);
        when(catalogue.readCourseContext(COURSE, Set.of(LESSON)))
                .thenReturn(Optional.of(course("published", lesson(LESSON, "Loops", "published"))));
        listener.onContentPublished(new ContentPublishedEvent(COURSE, LESSON, nanos, List.of(LEARNER)));
        assertEquals(NotificationService.derivedId("content-published", LESSON.toString(), AT.toString(), LEARNER.toString()),
                created().getFirst().id());
    }

    // ------------------------------------------------------------------------------- CT27

    private static final UUID SUBMISSION = UUID.fromString("00000000-0000-0000-0000-0000000000b1");
    private static final UUID ASSIGNMENT = UUID.fromString("00000000-0000-0000-0000-0000000000d1");

    private static ReminderCandidate locked(UUID lessonId, String title, UUID... submitted) {
        return new ReminderCandidate(ASSIGNMENT, COURSE, lessonId, title, AT.plusSeconds(3600), Set.of(submitted));
    }

    /** The event's producer-time title and Lesson are deliberately different from the locked state. */
    private static AssignmentGradedEvent graded(boolean regrade) {
        return new AssignmentGradedEvent(SUBMISSION, ASSIGNMENT, COURSE, UUID.randomUUID(), LEARNER,
                "Stale title", false, regrade, AT);
    }

    @Test
    void gradedAssignmentNotifiesTheLearnerUsingTheLockedTitleAndTheDerivedIdentity() {
        when(assignments.lockNotificationState(ASSIGNMENT)).thenReturn(Optional.of(locked(LESSON, "Loops lab", LEARNER)));
        when(catalogue.readCourseContext(COURSE, Set.of(LESSON)))
                .thenReturn(Optional.of(course("published", lesson(LESSON, "Loops", "published"))));
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER, LEARNER_2));

        listener.onAssignmentGraded(graded(false));

        NewNotification row = created().get(0);
        assertEquals(LEARNER, row.recipientId());
        assertEquals("Your submission for \"Loops lab\" in \"Python Basics\" has been graded.", row.message());
        assertEquals(NotificationService.derivedId("assignment-graded", SUBMISSION.toString(), AT.toString()),
                row.id());
    }

    @Test
    void aRegradeUsesTheUpdatedWording() {
        when(assignments.lockNotificationState(ASSIGNMENT)).thenReturn(Optional.of(locked(null, "Loops lab", LEARNER)));
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("published")));
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER));

        listener.onAssignmentGraded(graded(true));

        assertEquals("The grade for your submission to \"Loops lab\" in \"Python Basics\" was updated.",
                created().get(0).message());
    }

    @Test
    void theAssignmentIsLockedFirstThenCourseThenMembershipThenTheInsert() {
        when(assignments.lockNotificationState(ASSIGNMENT)).thenReturn(Optional.of(locked(null, "Lab", LEARNER)));
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("published")));
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER));

        listener.onAssignmentGraded(graded(false));

        InOrder order = org.mockito.Mockito.inOrder(assignments, catalogue, enrollments, notifications);
        order.verify(assignments).lockNotificationState(ASSIGNMENT);
        order.verify(catalogue).readCourseContext(COURSE, Set.of());
        order.verify(enrollments).joinedLearnerIds(COURSE);
        order.verify(notifications).create(anyCollection());
    }

    @Test
    void anUnpublishedAssignmentOrAMissingSubmissionCreatesNothingAndReadsNothingElse() {
        when(assignments.lockNotificationState(ASSIGNMENT))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(locked(null, "Lab", LEARNER_2)));

        listener.onAssignmentGraded(graded(false));   // not published (empty)
        listener.onAssignmentGraded(graded(false));   // the graded learner has no Submission

        verify(notifications, never()).create(anyCollection());
        verifyNoInteractions(catalogue, enrollments);
    }

    @Test
    void aHiddenCourseOrABoundLessonThatIsNotPublishedCreatesNothing() {
        when(assignments.lockNotificationState(ASSIGNMENT))
                .thenReturn(Optional.of(locked(null, "Lab", LEARNER)))
                .thenReturn(Optional.of(locked(LESSON, "Lab", LEARNER)))
                .thenReturn(Optional.of(locked(LESSON, "Lab", LEARNER)));
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("hidden")));
        when(catalogue.readCourseContext(COURSE, Set.of(LESSON)))
                .thenReturn(Optional.of(course("published", lesson(LESSON, "Loops", "hidden"))))
                .thenReturn(Optional.of(course("published")));

        listener.onAssignmentGraded(graded(false));   // Course hidden
        listener.onAssignmentGraded(graded(false));   // bound Lesson hidden
        listener.onAssignmentGraded(graded(false));   // bound Lesson missing from the Course

        verify(notifications, never()).create(anyCollection());
        verifyNoInteractions(enrollments);
    }

    @Test
    void aLearnerWhoLeftTheCourseIsNotNotified() {
        when(assignments.lockNotificationState(ASSIGNMENT)).thenReturn(Optional.of(locked(null, "Lab", LEARNER)));
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("published")));
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER_2));

        listener.onAssignmentGraded(graded(false));

        verify(notifications, never()).create(anyCollection());
    }

    // ------------------------------------------------------------------------------- CT28

    @Test
    void quizResultNamesTheKindAndAttemptAndUsesTheAttemptAsTheIdentity() {
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("published")));
        UUID attempt = UUID.randomUUID();

        var event = quiz(attempt, "diagnostic", 1);
        listener.onQuizSubmitted(event);

        NewNotification row = created().get(0);
        assertEquals(LEARNER, row.recipientId());
        assertEquals("Your placement quiz result in \"Python Basics\" is ready (attempt 1).", row.message());
        assertEquals(NotificationService.derivedId("quiz-result", attempt.toString()), row.id());
        assertEquals(new NotificationDestination(
                Kind.QUIZ_RESULT, COURSE, attempt, event.quizId()), row.destination());
    }

    @Test
    void quizKindsMapToTheApprovedWords() {
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("published")));

        listener.onQuizSubmitted(quiz(UUID.randomUUID(), "practice", 2));
        listener.onQuizSubmitted(quiz(UUID.randomUUID(), "test", 3));

        ArgumentCaptor<Collection<NewNotification>> captor = ArgumentCaptor.captor();
        verify(notifications, org.mockito.Mockito.times(2)).create(captor.capture());
        assertEquals("Your practice quiz result in \"Python Basics\" is ready (attempt 2).",
                captor.getAllValues().get(0).iterator().next().message());
        assertEquals("Your test result in \"Python Basics\" is ready (attempt 3).",
                captor.getAllValues().get(1).iterator().next().message());
    }

    @Test
    void quizResultCreatesNothingForAHiddenCourse() {
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("hidden")));

        listener.onQuizSubmitted(quiz(UUID.randomUUID(), "test", 1));

        verify(notifications, never()).create(anyCollection());
    }

    // ------------------------------------------------------------------------------- CT29

    @Test
    void remedialRowCreatesAReviewNotificationWithTheReasonVerbatim() {
        UUID row = UUID.randomUUID();
        when(catalogue.readCourseContext(COURSE, Set.of(LESSON)))
                .thenReturn(Optional.of(course("published", lesson(LESSON, "Loops", "published"))));

        listener.onRecommendationCreated(recommendations(new CreatedRecommendation(row, "remedial", LESSON,
                "Loops is Weak.")));

        NewNotification created = created().get(0);
        assertEquals(LEARNER, created.recipientId());
        assertEquals("New review recommendation in \"Python Basics\": \"Loops\". Loops is Weak.", created.message());
        assertEquals(NotificationService.derivedId("recommendation", row.toString()), created.id());
    }

    @Test
    void oneSkipRowNamesTheLessonAndSeveralSkipRowsAreCountedUnderTheLowestId() {
        UUID low = UUID.fromString("10000000-0000-0000-0000-000000000001");
        UUID high = UUID.fromString("f0000000-0000-0000-0000-000000000001");
        when(catalogue.readCourseContext(COURSE, Set.of(LESSON)))
                .thenReturn(Optional.of(course("published", lesson(LESSON, "Variables", "published"))));
        when(catalogue.readCourseContext(COURSE, Set.of()))
                .thenReturn(Optional.of(course("published")));

        listener.onRecommendationCreated(recommendations(new CreatedRecommendation(high, "skip", LESSON, "r")));
        listener.onRecommendationCreated(recommendations(
                new CreatedRecommendation(high, "skip", LESSON, "r"),
                new CreatedRecommendation(low, "skip", LESSON_2, "r")));

        ArgumentCaptor<Collection<NewNotification>> captor = ArgumentCaptor.captor();
        verify(notifications, org.mockito.Mockito.times(2)).create(captor.capture());
        NewNotification single = captor.getAllValues().get(0).iterator().next();
        NewNotification several = captor.getAllValues().get(1).iterator().next();
        assertEquals("You tested out of the lesson \"Variables\" in \"Python Basics\".", single.message());
        assertEquals(NotificationService.derivedId("test-out", high.toString()), single.id());
        assertEquals("You tested out of 2 lessons in \"Python Basics\".", several.message());
        assertEquals(Kind.LESSON, single.destination().kind());
        assertEquals(LESSON, single.destination().resourceId());
        assertEquals(Kind.COURSE, several.destination().kind());
        assertEquals(COURSE, several.destination().courseId());
        assertNull(several.destination().resourceId());
        assertEquals(NotificationService.derivedId("test-out", low.toString()), several.id(),
                "the lowest UUID among the inserted skip rows is the identity");
    }

    @Test
    void aRemedialAndASkipRowGiveTwoNotificationsAndContinueRowsGiveNone() {
        when(catalogue.readCourseContext(COURSE, Set.of(LESSON, LESSON_2))).thenReturn(Optional.of(course("published",
                lesson(LESSON, "Loops", "published"), lesson(LESSON_2, "Variables", "published"))));

        listener.onRecommendationCreated(recommendations(
                new CreatedRecommendation(UUID.randomUUID(), "skip", LESSON_2, "r"),
                new CreatedRecommendation(UUID.randomUUID(), "remedial", LESSON, "Loops is Weak.")));

        assertEquals(2, created().size());
    }

    @Test
    void continueOnlyRunsNeverNotifyOrReadTheCatalogue() {
        listener.onRecommendationCreated(recommendations(
                new CreatedRecommendation(UUID.randomUUID(), "continue", LESSON, "next lesson")));

        verifyNoInteractions(catalogue, notifications);
    }

    @Test
    void aRemedialTargetThatIsNotPublishedCreatesNothing() {
        when(catalogue.readCourseContext(COURSE, Set.of(LESSON)))
                .thenReturn(Optional.of(course("published", lesson(LESSON, "Loops", "hidden"))));

        listener.onRecommendationCreated(recommendations(
                new CreatedRecommendation(UUID.randomUUID(), "remedial", LESSON, "Loops is Weak.")));

        verify(notifications, never()).create(anyCollection());
    }

    // ------------------------------------------------------------------------------- failure isolation

    @Test
    void aFailureNeverEscapesAnySubscription() {
        when(catalogue.readCourseContext(any(), any())).thenThrow(new IllegalStateException("db down"));

        assertDoesNotThrow(() -> listener.onContentPublished(
                new ContentPublishedEvent(COURSE, LESSON, AT, List.of(LEARNER))));
        assertDoesNotThrow(() -> listener.onQuizSubmitted(quiz(UUID.randomUUID(), "test", 1)));
        assertDoesNotThrow(() -> listener.onRecommendationCreated(recommendations(
                new CreatedRecommendation(UUID.randomUUID(), "remedial", LESSON, "r"))));
        when(assignments.lockNotificationState(any())).thenThrow(new IllegalStateException("db down"));
        assertDoesNotThrow(() -> listener.onAssignmentGraded(graded(false)));
        verify(notifications, never()).create(anyCollection());
    }

    @Test
    void aFailingInsertNeverEscapes() {
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("published")));
        when(notifications.create(anyCollection())).thenThrow(new IllegalStateException("foreign key"));

        assertDoesNotThrow(() -> listener.onQuizSubmitted(quiz(UUID.randomUUID(), "test", 1)));
    }

    @Test
    void acquisitionAndCommitFailuresReleaseAdmissionWithoutRetryingDelivery() {
        var manager = org.mockito.Mockito.mock(org.springframework.transaction.PlatformTransactionManager.class);
        when(manager.getTransaction(any())).thenThrow(new org.springframework.transaction.CannotCreateTransactionException("Synthetic acquisition"))
                .thenReturn(new org.springframework.transaction.support.SimpleTransactionStatus());
        org.mockito.Mockito.doThrow(new IllegalStateException("Synthetic commit")).doNothing().when(manager).commit(any());
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("published")));
        try (var pool = new com.zaxxer.hikari.HikariDataSource()) {
            pool.setMaximumPoolSize(2);
            var guarded = new NotificationEventListener(notifications, catalogue, assignments, quizzes, enrollments, manager, pool);
            for (int i = 0; i < 3; i++) assertDoesNotThrow(() -> guarded.onQuizSubmitted(quiz(UUID.randomUUID(), "test", 1)));
            var definition = ArgumentCaptor.forClass(org.springframework.transaction.TransactionDefinition.class);
            verify(manager, org.mockito.Mockito.times(3)).getTransaction(definition.capture());
            assertTrue(definition.getAllValues().stream().allMatch(d -> d.getPropagationBehavior()
                    == org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW));
            verify(notifications, org.mockito.Mockito.times(2)).create(anyCollection());
            verify(manager, org.mockito.Mockito.times(2)).commit(any());
        }
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({"1, 0", "2, 0", "5, 0", "5, 3200"})
    void simultaneousMixedSubscriptionsShareThePoolBudgetAndReleaseIt(int size, int controllerDelayMillis) throws Exception {
        int budget = size - 1, producers = 8;
        var entered = new java.util.concurrent.CountDownLatch(budget);
        var denied = new java.util.concurrent.CountDownLatch(producers - budget);
        var release = new java.util.concurrent.CountDownLatch(1);
        var manager = org.mockito.Mockito.mock(org.springframework.transaction.PlatformTransactionManager.class);
        when(manager.getTransaction(any())).thenAnswer(call -> {
            entered.countDown();
            release.await();
            throw new org.springframework.transaction.CannotCreateTransactionException("Synthetic acquisition failure");
        });
        try (var pool = new com.zaxxer.hikari.HikariDataSource()) {
            pool.setMaximumPoolSize(size);
            var guarded = new NotificationEventListener(notifications, catalogue, assignments, quizzes, enrollments, manager, pool);
            var workers = java.util.concurrent.Executors.newFixedThreadPool(producers);
            var futures = new java.util.ArrayList<java.util.concurrent.Future<?>>();
            try {
                for (int n = 0; n < producers; n++) {
                    int kind = n % 3;
                    futures.add(workers.submit(() -> {
                        if (kind == 0) guarded.onQuizSubmitted(quiz(UUID.randomUUID(), "test", 1));
                        else if (kind == 1) guarded.onContentPublished(new ContentPublishedEvent(COURSE, LESSON, AT, List.of(LEARNER)));
                        else guarded.onAssessmentActivity(AssessmentActivityEvent.of(AssessmentActivityEvent.Kind.QUIZ_PUBLISHED, COURSE, UUID.randomUUID()));
                        denied.countDown();
                    }));
                }
                assertTrue(entered.await(2, java.util.concurrent.TimeUnit.SECONDS));
                // Deliberately exceed the old worker-owned deadline; only the controller releases admission.
                if (controllerDelayMillis > 0) Thread.sleep(controllerDelayMillis);
                assertTrue(denied.await(2, java.util.concurrent.TimeUnit.SECONDS));
                verify(manager, org.mockito.Mockito.times(budget)).getTransaction(any());
                pool.setMaximumPoolSize(1);
                guarded.onQuizSubmitted(quiz(UUID.randomUUID(), "test", 1));
                verify(manager, org.mockito.Mockito.times(budget)).getTransaction(any());
                release.countDown();
                for (var future : futures) future.get(2, java.util.concurrent.TimeUnit.SECONDS);
                pool.setMaximumPoolSize(2);
                guarded.onQuizSubmitted(quiz(UUID.randomUUID(), "test", 1));
                verify(manager, org.mockito.Mockito.times(budget + 1)).getTransaction(any());
                var count = (java.util.concurrent.atomic.AtomicInteger) org.springframework.test.util.ReflectionTestUtils.getField(guarded, "deliveries");
                assertEquals(0, count.get());
                verifyNoInteractions(notifications, catalogue, assignments, quizzes, enrollments);
            } finally {
                release.countDown();
                futures.forEach(future -> future.cancel(true));
                workers.shutdownNow();
                assertTrue(workers.awaitTermination(3, java.util.concurrent.TimeUnit.SECONDS));
            }
        }
    }

    @Test
    void handlerRollbackReleasesAdmissionForSubsequentDelivery() {
        var manager = org.mockito.Mockito.mock(org.springframework.transaction.PlatformTransactionManager.class);
        when(manager.getTransaction(any())).thenAnswer(call -> new org.springframework.transaction.support.SimpleTransactionStatus());
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("published")));
        when(notifications.create(anyCollection())).thenThrow(new IllegalStateException("Synthetic write failure")).thenReturn(1);
        try (var pool = new com.zaxxer.hikari.HikariDataSource()) {
            pool.setMaximumPoolSize(2);
            var guarded = new NotificationEventListener(notifications, catalogue, assignments, quizzes, enrollments, manager, pool);
            guarded.onQuizSubmitted(quiz(UUID.randomUUID(), "test", 1));
            guarded.onQuizSubmitted(quiz(UUID.randomUUID(), "test", 1));
            verify(manager).rollback(any());
            verify(manager).commit(any());
            verify(notifications, org.mockito.Mockito.times(2)).create(anyCollection());
        }
    }

    // ------------------------------------------------------------------------------- fixtures

    private static QuizSubmittedEvent quiz(UUID attempt, String kind, int number) {
        return new QuizSubmittedEvent(attempt, LEARNER, COURSE, UUID.randomUUID(), kind, number,
                AT.minusSeconds(60), AT.plusSeconds(60), AT,
                List.of(new AnswerEvidence(UUID.randomUUID(), 1, UUID.randomUUID(), true)));
    }

    private static RecommendationCreatedEvent recommendations(CreatedRecommendation... rows) {
        return new RecommendationCreatedEvent(COURSE, LEARNER, UUID.randomUUID(), AT, List.of(rows));
    }
    @Test void quizPublicationUsesCurrentVisibilityAndNotifiesOnlyCurrentMembers() {
        var quizId = UUID.randomUUID();
        var event = AssessmentActivityEvent.of(AssessmentActivityEvent.Kind.QUIZ_PUBLISHED, COURSE, quizId);
        when(quizzes.readPublishedQuizTitle(COURSE, quizId)).thenReturn(Optional.of("New quiz"));
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("published")));
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER));
        listener.onAssessmentActivity(event);
        var row = created().getFirst();
        assertEquals(LEARNER, row.recipientId());
        assertEquals(NotificationType.CONTENT, row.type());
        assertEquals(Kind.QUIZ, row.destination().kind());
        assertEquals(quizId, row.destination().resourceId());
        verifyNoInteractions(assignments);
    }

    @Test void hiddenQuizCannotNotifyOrReadRecipients() {
        listener.onAssessmentActivity(AssessmentActivityEvent.of(AssessmentActivityEvent.Kind.QUIZ_PUBLISHED, COURSE, UUID.randomUUID()));
        verifyNoInteractions(notifications, catalogue, enrollments);
    }

    @Test void submissionTaskUsesCurrentInstructorAndNeverFansOutToLearners() {
        UUID assignment = UUID.randomUUID(), owner = UUID.randomUUID();
        when(assignments.lockNotificationState(assignment)).thenReturn(Optional.of(new ReminderCandidate(assignment, COURSE, null, "Assignment", AT, Set.of(LEARNER))));
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(course("published")));
        when(catalogue.readNotificationInstructor(COURSE)).thenReturn(Optional.of(owner));
        listener.onAssessmentActivity(AssessmentActivityEvent.of(AssessmentActivityEvent.Kind.SUBMISSION_RECEIVED, COURSE, assignment));
        var row = created().getFirst();
        assertEquals(owner, row.recipientId());
        assertEquals(NotificationType.GRADING, row.type());
        assertEquals(Kind.GRADING, row.destination().kind());
        verifyNoInteractions(enrollments);
    }

    @Test void foreignAssignmentStateCannotNotify() {
        UUID assignment = UUID.randomUUID();
        when(assignments.lockNotificationState(assignment)).thenReturn(Optional.of(new ReminderCandidate(assignment, UUID.randomUUID(), null, "Foreign", AT, Set.of())));
        listener.onAssessmentActivity(AssessmentActivityEvent.of(AssessmentActivityEvent.Kind.ASSIGNMENT_PUBLISHED, COURSE, assignment));
        verifyNoInteractions(notifications, catalogue, enrollments);
    }

}
