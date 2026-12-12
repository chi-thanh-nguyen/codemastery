package com.codemastery.modules.interaction;

import com.codemastery.modules.assessment.application.service.AssignmentService;
import com.codemastery.modules.assessment.application.service.AssignmentService.ReminderCandidate;
import com.codemastery.modules.assessment.application.service.AssignmentService.ReminderCursor;
import com.codemastery.modules.course.application.service.CourseCatalogueService;
import com.codemastery.modules.course.application.service.CourseCatalogueService.CourseContext;
import com.codemastery.modules.course.application.service.CourseCatalogueService.LessonContext;
import com.codemastery.modules.course.application.service.EnrollmentService;
import com.codemastery.modules.interaction.application.scheduler.DeadlineReminderScheduler;
import com.codemastery.modules.interaction.application.service.NotificationService;
import com.codemastery.modules.interaction.application.service.NotificationService.NewNotification;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.support.TransactionOperations;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * IN08 unit tests of {@link DeadlineReminderScheduler} (CT11.reminders, ADR012 section 5). Time is a controllable
 * UTC clock, so nothing sleeps. The collaborators are doubles: these tests do not establish real PostgreSQL,
 * locking or cross-module behavior. The lead time and batch size are test-case values, not approved production values.
 */
@ExtendWith(MockitoExtension.class)
class DeadlineReminderSchedulerTest {

    private static final int LEAD_MINUTES = 90;
    private static final int BATCH = 2;
    private static final Instant NOW = Instant.parse("2026-12-01T09:00:00.123456789Z");
    private static final Instant NOW_MICROS = Instant.parse("2026-12-01T09:00:00.123456Z");
    private static final Instant WINDOW_END = NOW_MICROS.plus(Duration.ofMinutes(LEAD_MINUTES));
    private static final Instant DEADLINE = NOW_MICROS.plus(Duration.ofMinutes(60));

    private static final UUID A1 = UUID.fromString("00000000-0000-0000-0000-0000000000a1");
    private static final UUID A2 = UUID.fromString("00000000-0000-0000-0000-0000000000a2");
    private static final UUID A3 = UUID.fromString("00000000-0000-0000-0000-0000000000a3");
    private static final UUID COURSE = UUID.fromString("00000000-0000-0000-0000-0000000000c1");
    private static final UUID LESSON = UUID.fromString("00000000-0000-0000-0000-00000000001e");
    private static final UUID LEARNER_A = UUID.fromString("00000000-0000-0000-0000-00000000001a");
    private static final UUID LEARNER_B = UUID.fromString("00000000-0000-0000-0000-00000000001b");
    private static final UUID SUBMITTER = UUID.fromString("00000000-0000-0000-0000-00000000005b");

    @Mock
    private AssignmentService assignments;
    @Mock
    private EnrollmentService enrollments;
    @Mock
    private CourseCatalogueService catalogue;
    @Mock
    private NotificationService notifications;
    @Captor
    private ArgumentCaptor<Collection<NewNotification>> created;

    private MutableClock clock;
    private DeadlineReminderScheduler scheduler;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(NOW);
        scheduler = new DeadlineReminderScheduler(assignments, enrollments, catalogue, notifications,
                TransactionOperations.withoutTransaction(), LEAD_MINUTES, BATCH, clock);
    }

    // ------------------------------------------------------------------------------------------ helpers

    private static ReminderCandidate state(UUID assignment, UUID lesson, String title, Instant deadline,
                                           UUID... submitted) {
        return new ReminderCandidate(assignment, COURSE, lesson, title, deadline, Set.of(submitted));
    }

    private void discovers(ReminderCursor after, ReminderCandidate... rows) {
        when(assignments.findReminderCandidates(NOW_MICROS, WINDOW_END, after, BATCH)).thenReturn(List.of(rows));
    }

    private void locks(UUID assignment, ReminderCandidate lockedState) {
        when(assignments.lockNotificationState(assignment)).thenReturn(Optional.of(lockedState));
    }

    private void publishedLesson() {
        when(catalogue.readLessonContext(LESSON)).thenReturn(Optional.of(
                new LessonContext(COURSE, "Python", "published", LESSON, "Loops", "published")));
    }

    private static String message(String assignmentTitle, String courseTitle) {
        return "Reminder: the assignment \"" + assignmentTitle + "\" in \"" + courseTitle
                + "\" is due soon. Open the assignment to see its deadline.";
    }

    // ------------------------------------------------------------------------------------------ window and recipients

    @Test
    void remindsEveryJoinedLearnerWhoHasNotSubmittedUsingTheApprovedMessage() {
        discovers(null, state(A1, LESSON, "Loops lab", DEADLINE));
        locks(A1, state(A1, LESSON, "Loops lab", DEADLINE, SUBMITTER));
        publishedLesson();
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER_A, LEARNER_B, SUBMITTER));
        when(notifications.create(anyCollection())).thenReturn(2);

        int result = scheduler.runPass();

        assertEquals(2, result);
        verify(notifications).create(created.capture());
        Collection<NewNotification> rows = created.getValue();
        assertEquals(Set.of(LEARNER_A, LEARNER_B), rows.stream().map(NewNotification::recipientId).collect(Collectors.toSet()));
        for (NewNotification row : rows) {
            assertEquals(message("Loops lab", "Python"), row.message());
            assertEquals(NotificationService.derivedId("deadline-reminder", A1.toString(),
                    row.recipientId().toString(), DEADLINE.toString()), row.id());
        }
    }

    @Test
    void theWindowStartsAtTheMicrosecondTruncatedClockInstantAndEndsAfterTheLeadTime() {
        discovers(null);

        assertEquals(0, scheduler.runPass());

        verify(assignments).findReminderCandidates(NOW_MICROS, WINDOW_END, null, BATCH);
        verifyNoInteractions(enrollments, catalogue, notifications);
    }

    @Test
    void theSameDeadlineGivesTheSameIdsOnEveryRunAndANewDeadlineGivesNewOnes() {
        discovers(null, state(A1, LESSON, "Loops lab", DEADLINE));
        locks(A1, state(A1, LESSON, "Loops lab", DEADLINE));
        publishedLesson();
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER_A));
        when(notifications.create(anyCollection())).thenReturn(1, 0, 1);

        scheduler.runPass();
        scheduler.runPass();

        Instant moved = DEADLINE.plus(Duration.ofMinutes(5));
        locks(A1, state(A1, LESSON, "Loops lab", moved));
        assertEquals(1, scheduler.runPass());

        verify(notifications, times(3)).create(created.capture());
        List<Collection<NewNotification>> calls = created.getAllValues();
        UUID first = calls.get(0).iterator().next().id();
        assertEquals(first, calls.get(1).iterator().next().id(), "a repeated run must not create a second reminder");
        UUID changed = calls.get(2).iterator().next().id();
        assertEquals(NotificationService.derivedId("deadline-reminder", A1.toString(),
                LEARNER_A.toString(), moved.toString()), changed);
        assertNotEquals(first, changed, "executing against the changed locked deadline produces a new ID");
    }

    @Test
    void aDeadlineExactlyAtTheEndOfTheWindowIsIncluded() {
        Instant edge = WINDOW_END;
        discovers(null, state(A1, LESSON, "Loops lab", edge));
        locks(A1, state(A1, LESSON, "Loops lab", edge));
        publishedLesson();
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER_A));
        when(notifications.create(anyCollection())).thenReturn(1);

        assertEquals(1, scheduler.runPass());
    }

    @Test
    void anAssignmentWithoutALessonReadsTheCourseContextOnly() {
        discovers(null, state(A1, null, "Project", DEADLINE));
        locks(A1, state(A1, null, "Project", DEADLINE));
        when(catalogue.readCourseContext(COURSE, Set.of())).thenReturn(Optional.of(
                new CourseContext(COURSE, "Python", "published", Map.of())));
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER_A));
        when(notifications.create(anyCollection())).thenReturn(1);

        assertEquals(1, scheduler.runPass());

        verify(catalogue, never()).readLessonContext(any());
    }

    @Test
    void nothingIsCreatedWhenEveryJoinedLearnerHasSubmitted() {
        discovers(null, state(A1, LESSON, "Loops lab", DEADLINE));
        locks(A1, state(A1, LESSON, "Loops lab", DEADLINE, SUBMITTER));
        publishedLesson();
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(SUBMITTER));

        assertEquals(0, scheduler.runPass());
        verify(notifications, never()).create(any());
    }

    // ------------------------------------------------------------------------------------------ admission after the lock

    @Test
    void anAssignmentThatIsNoLongerPublishedIsSkippedBeforeAnyOtherRead() {
        discovers(null, state(A1, LESSON, "Loops lab", DEADLINE));
        when(assignments.lockNotificationState(A1)).thenReturn(Optional.empty());

        assertEquals(0, scheduler.runPass());
        verifyNoInteractions(catalogue, enrollments, notifications);
    }

    @Test
    void theLockedStateNotTheDiscoveryRowDecidesTheTitleDeadlineAndSubmitters() {
        discovers(null, state(A1, LESSON, "Old title", DEADLINE));
        Instant lockedDeadline = DEADLINE.plus(Duration.ofMinutes(10));
        locks(A1, state(A1, LESSON, "New title", lockedDeadline, LEARNER_B));
        publishedLesson();
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER_A, LEARNER_B));
        when(notifications.create(anyCollection())).thenReturn(1);

        scheduler.runPass();

        verify(notifications).create(created.capture());
        NewNotification only = created.getValue().iterator().next();
        assertEquals(LEARNER_A, only.recipientId());
        assertEquals(message("New title", "Python"), only.message());
        assertEquals(NotificationService.derivedId("deadline-reminder", A1.toString(), LEARNER_A.toString(),
                lockedDeadline.toString()), only.id());
    }

    @Test
    void aDeadlineThatPassedWhileWaitingForTheLockIsSkipped() {
        discovers(null, state(A1, LESSON, "Loops lab", DEADLINE));
        when(assignments.lockNotificationState(A1)).thenAnswer(invocation -> {
            clock.set(DEADLINE.plusSeconds(1));
            return Optional.of(state(A1, LESSON, "Loops lab", DEADLINE));
        });

        assertEquals(0, scheduler.runPass());
        verifyNoInteractions(catalogue, enrollments, notifications);
    }

    @Test
    void aDeadlineEqualToTheCheckInstantIsAlreadyLateAndSkipped() {
        discovers(null, state(A1, LESSON, "Loops lab", DEADLINE));
        when(assignments.lockNotificationState(A1)).thenAnswer(invocation -> {
            clock.set(DEADLINE);
            return Optional.of(state(A1, LESSON, "Loops lab", DEADLINE));
        });

        assertEquals(0, scheduler.runPass());
        verifyNoInteractions(catalogue, enrollments, notifications);
    }

    @Test
    void aDeadlineEditedBeyondTheWindowIsSkippedAndLeftForALaterRun() {
        discovers(null, state(A1, LESSON, "Loops lab", DEADLINE));
        locks(A1, state(A1, LESSON, "Loops lab", WINDOW_END.plusSeconds(1)));

        assertEquals(0, scheduler.runPass());
        verifyNoInteractions(catalogue, enrollments, notifications);
    }

    @Test
    void aCourseOrLessonThatIsNotPublishedCreatesNothing() {
        discovers(null, state(A1, LESSON, "Loops lab", DEADLINE));
        locks(A1, state(A1, LESSON, "Loops lab", DEADLINE));
        when(catalogue.readLessonContext(LESSON))
                .thenReturn(Optional.of(new LessonContext(COURSE, "Python", "hidden", LESSON, "Loops", "published")))
                .thenReturn(Optional.of(new LessonContext(COURSE, "Python", "published", LESSON, "Loops", "hidden")))
                .thenReturn(Optional.empty());

        assertEquals(0, scheduler.runPass());
        assertEquals(0, scheduler.runPass());
        assertEquals(0, scheduler.runPass());

        verifyNoInteractions(enrollments, notifications);
    }

    @Test
    void aForeignCourseOrLessonProjectionCannotNameAnotherCourse() {
        discovers(null, state(A1, LESSON, "Lab", DEADLINE));
        locks(A1, state(A1, LESSON, "Lab", DEADLINE));
        when(catalogue.readLessonContext(LESSON))
                .thenReturn(Optional.of(new LessonContext(A2, "Foreign", "published", LESSON, "Loops", "published")))
                .thenReturn(Optional.of(new LessonContext(COURSE, "Python", "published", A2, "Other", "published")));
        assertEquals(0, scheduler.runPass());
        assertEquals(0, scheduler.runPass());
        verifyNoInteractions(enrollments, notifications);
    }

    @Test
    void lockedLessonBindingReplacesTheDiscoveryBinding() {
        discovers(null, state(A1, LESSON, "Old", DEADLINE));
        locks(A1, state(A1, A2, "Moved", DEADLINE));
        when(catalogue.readLessonContext(A2)).thenReturn(Optional.of(
                new LessonContext(COURSE, "Python", "published", A2, "Hidden", "hidden")));
        assertEquals(0, scheduler.runPass());
        verify(catalogue, never()).readLessonContext(LESSON);
        verifyNoInteractions(enrollments, notifications);
    }

    // ------------------------------------------------------------------------------------------ paging and failures

    @Test
    void pagesWithTheKeysetCursorUntilAPageIsShorterThanTheBatchSize() {
        ReminderCandidate c1 = state(A1, LESSON, "One", DEADLINE);
        ReminderCandidate c2 = state(A2, LESSON, "Two", DEADLINE.plusSeconds(1));
        ReminderCandidate c3 = state(A3, LESSON, "Three", DEADLINE.plusSeconds(2));
        discovers(null, c1, c2);
        discovers(new ReminderCursor(c2.deadlineAt(), A2), c3);
        when(assignments.lockNotificationState(any())).thenReturn(Optional.empty());

        scheduler.runPass();

        verify(assignments).lockNotificationState(A1);
        verify(assignments).lockNotificationState(A2);
        verify(assignments).lockNotificationState(A3);
        verify(assignments, times(2)).findReminderCandidates(any(), any(), any(), org.mockito.ArgumentMatchers.eq(BATCH));
    }

    @Test
    void aFailingCandidateDoesNotStopTheRunAndTheNextOneIsStillReminded() {
        ReminderCandidate c1 = state(A1, LESSON, "One", DEADLINE);
        ReminderCandidate c2 = state(A2, LESSON, "Two", DEADLINE.plusSeconds(1));
        discovers(null, c1, c2);
        discovers(new ReminderCursor(c2.deadlineAt(), A2));
        locks(A1, c1);
        locks(A2, c2);
        publishedLesson();
        when(enrollments.joinedLearnerIds(COURSE)).thenReturn(Set.of(LEARNER_A));
        when(notifications.create(anyCollection())).thenThrow(new IllegalStateException("insert failed")).thenReturn(1);

        assertEquals(1, scheduler.runPass());

        verify(notifications, times(2)).create(any());
    }

    @Test
    void theLeadTimeAndBatchSizeMustBePositive() {
        TransactionOperations tx = TransactionOperations.withoutTransaction();
        assertThrows(IllegalArgumentException.class, () -> new DeadlineReminderScheduler(
                assignments, enrollments, catalogue, notifications, tx, 0, BATCH, clock));
        assertThrows(IllegalArgumentException.class, () -> new DeadlineReminderScheduler(
                assignments, enrollments, catalogue, notifications, tx, LEAD_MINUTES, 0, clock));
    }

    /** A controllable UTC clock: tests move it explicitly and never sleep. */
    private static final class MutableClock extends Clock {
        private Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        void set(Instant instant) {
            this.now = instant;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
