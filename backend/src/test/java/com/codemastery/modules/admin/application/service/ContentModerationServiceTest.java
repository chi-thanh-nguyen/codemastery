package com.codemastery.modules.admin.application.service;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.admin.application.service.ContentModerationService.ModerationOutcome;
import com.codemastery.modules.admin.application.service.ContentModerationService.ModerationReportItem;
import com.codemastery.modules.admin.domain.model.AuditAction;
import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.auth.application.service.UserAccountService.CurrentIdentity;
import com.codemastery.modules.auth.application.service.UserAccountService.IdentityRole;
import com.codemastery.modules.auth.application.service.UserAccountService.UserSummary;
import com.codemastery.modules.course.application.service.CourseCatalogueService;
import com.codemastery.modules.course.application.service.CourseCatalogueService.LessonContext;
import com.codemastery.modules.course.application.service.CourseManagementService;
import com.codemastery.modules.interaction.application.service.ContentReportService;
import com.codemastery.modules.interaction.application.service.ContentReportService.ModerationDecision;
import com.codemastery.modules.interaction.application.service.ContentReportService.ModerationReport;
import com.codemastery.modules.interaction.application.service.ContentReportService.ModerationTarget;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

/**
 * IN21 unit tests of {@link ContentModerationService} (CT32.queue, CT32.hide, CT31); Interaction, Course and Auth are
 * doubles, so these tests do not establish real cross-module or PostgreSQL behavior.
 */
@ExtendWith(MockitoExtension.class)
class ContentModerationServiceTest {

    private static final UUID ADMIN = UUID.fromString("00000000-0000-0000-0000-0000000000ad");
    private static final UUID REPORT = UUID.fromString("00000000-0000-0000-0000-000000000b01");
    private static final UUID OTHER_REPORT = UUID.fromString("00000000-0000-0000-0000-000000000b02");
    private static final UUID POST = UUID.fromString("00000000-0000-0000-0000-000000000f01");
    private static final UUID AUTHOR = UUID.fromString("00000000-0000-0000-0000-0000000000a1");
    private static final UUID REPORTER = UUID.fromString("00000000-0000-0000-0000-0000000000a2");
    private static final UUID LESSON = UUID.fromString("00000000-0000-0000-0000-00000000001e");
    private static final UUID COURSE = UUID.fromString("00000000-0000-0000-0000-0000000000c1");
    private static final Instant CREATED = Instant.parse("2026-11-20T10:00:00Z");
    private static final Instant DECIDED = Instant.parse("2026-11-28T10:00:00Z");

    @Mock
    private ContentReportService reports;
    @Mock
    private CourseManagementService courses;
    @Mock
    private CourseCatalogueService catalogue;
    @Mock
    private UserAccountService identities;
    @Mock
    private AuditLogService audit;

    @Mock
    private org.springframework.transaction.PlatformTransactionManager transactions;

    private ContentModerationService service;

    @BeforeEach
    void setUp() {
        service = new ContentModerationService(reports, courses, catalogue, identities, audit, transactions);
    }

    private void signedInAs(IdentityRole role) {
        when(identities.requireCurrentIdentity()).thenReturn(new CurrentIdentity(ADMIN, role));
    }

    private static ModerationReport postReport(UUID id, String status) {
        return new ModerationReport(id, status, "spam", CREATED, "open".equals(status) ? null : DECIDED, REPORTER,
                "discussion_post", POST, "Buy now", AUTHOR, false, LESSON);
    }

    private static ModerationReport lessonReport(UUID id, String status) {
        return new ModerationReport(id, status, "wrong", CREATED, "open".equals(status) ? null : DECIDED, REPORTER,
                "lesson", null, null, null, false, LESSON);
    }

    private void target(ModerationReport row) {
        when(reports.findReportForModeration(row.reportId())).thenReturn(Optional.of(
                new ModerationTarget(row.reportId(), row.status(), row.targetType(), row.postId(), row.lessonId())));
    }

    private void lessonContext() {
        when(catalogue.readLessonContext(LESSON)).thenReturn(Optional.of(
                new LessonContext(COURSE, "Python", "published", LESSON, "Loops", "published")));
    }

    // ------------------------------------------------------------------------------- decide: access and order

    @Test
    void nonAdministratorsAreRefusedBeforeAnyLookupOrAuditCall() {
        signedInAs(IdentityRole.INSTRUCTOR);

        assertThrows(AccessDeniedException.class, () -> service.decide(REPORT, () -> "hide"));
        verifyNoInteractions(reports, courses, audit);
    }

    @Test
    void aMissingReportIsNotFoundBeforeTheBodyIsRead() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        AtomicBoolean bodyRead = new AtomicBoolean(false);

        assertThrows(ResourceNotFoundException.class, () -> service.decide(REPORT, () -> {
            bodyRead.set(true);
            return "hide";
        }));
        assertFalse(bodyRead.get(), "the body rules (stage 4) follow the lookup (stage 3)");
        verifyNoInteractions(courses, audit);
    }

    @Test
    void anUnknownDecisionIsRejectedAfterTheLookupAndBeforeAnyChange() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        target(postReport(REPORT, "open"));

        assertThrows(BusinessRuleException.class, () -> service.decide(REPORT, () -> "purge"));
        verify(reports, never()).hidePostForReport(any());
        verify(reports, never()).dismissReport(any());
        verifyNoInteractions(courses, audit);
    }

    @Test
    void aTerminalReportIsAConflictAndNothingIsChangedOrAudited() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        target(postReport(REPORT, "resolved"));
        when(reports.hidePostForReport(REPORT)).thenThrow(new BusinessRuleException(org.springframework.http.HttpStatus.CONFLICT, "Report is terminal"));

        assertThrows(BusinessRuleException.class, () -> service.decide(REPORT, () -> "hide"));
        verify(reports).hidePostForReport(REPORT);
        verifyNoInteractions(courses, audit);
    }

    @Test
    void decisionUsesOneExactLookupAndNeverPagesTheQueue() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        target(postReport(REPORT, "open"));
        when(reports.dismissReport(REPORT)).thenReturn(new ModerationDecision("dismiss", List.of(REPORT), "dismissed", DECIDED));
        service.decide(REPORT, () -> "dismiss");
        verify(reports).findReportForModeration(REPORT);
        verify(reports, never()).listReportsForModeration(any(), org.mockito.ArgumentMatchers.anyInt(), org.mockito.ArgumentMatchers.anyInt());
        verify(audit).record(AuditAction.REPORT_DISMISSED, REPORT);
    }

    // ------------------------------------------------------------------------------- decide: outcomes

    @Test
    void hidingAPostResolvesThroughInteractionThenAuditsEveryResolvedReport() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        target(postReport(REPORT, "open"));
        when(reports.hidePostForReport(REPORT))
                .thenReturn(new ModerationDecision("hide", List.of(REPORT, OTHER_REPORT), "resolved", DECIDED));

        ModerationOutcome outcome = service.decide(REPORT, () -> "hide");

        assertEquals("hide", outcome.decision());
        assertEquals(List.of(REPORT, OTHER_REPORT), outcome.resolvedReportIds());
        assertEquals("resolved", outcome.status());
        assertEquals(DECIDED, outcome.resolvedAt());
        InOrder order = inOrder(reports, audit);
        order.verify(reports).findReportForModeration(REPORT);
        order.verify(reports).hidePostForReport(REPORT);
        order.verify(audit).record(AuditAction.REPORT_POST_HIDDEN, REPORT);
        order.verify(audit).record(AuditAction.REPORT_POST_HIDDEN, OTHER_REPORT);
        order.verifyNoMoreInteractions();
        verifyNoInteractions(courses);
    }

    @Test
    void hidingALessonHidesItUnderTheCourseRootFirstThenResolvesThenAudits() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        target(lessonReport(REPORT, "open"));
        lessonContext();
        when(courses.hideLessonAsAdministrator(LESSON)).thenReturn(new CourseManagementService.LessonChange(COURSE, LESSON, "hidden", true));
        when(reports.resolveLessonReports(REPORT, LESSON))
                .thenReturn(new ModerationDecision("hide", List.of(REPORT, OTHER_REPORT), "resolved", DECIDED));

        service.decide(REPORT, () -> "hide");

        InOrder order = inOrder(courses, reports, audit);
        order.verify(courses).hideLessonAsAdministrator(LESSON);
        order.verify(reports).resolveLessonReports(REPORT, LESSON);
        order.verify(audit).record(AuditAction.REPORT_LESSON_HIDDEN, REPORT);
        order.verify(audit).record(AuditAction.REPORT_LESSON_HIDDEN, OTHER_REPORT);
        verify(reports, never()).hidePostForReport(any());
    }

    @Test
    void dismissingClosesOnlyTheSelectedReportAndTouchesNoContent() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        target(lessonReport(REPORT, "open"));
        when(reports.dismissReport(REPORT)).thenReturn(new ModerationDecision("dismiss", List.of(REPORT), "dismissed", DECIDED));

        ModerationOutcome outcome = service.decide(REPORT, () -> "dismiss");

        assertEquals("dismissed", outcome.status());
        assertEquals(List.of(REPORT), outcome.resolvedReportIds());
        verify(audit).record(AuditAction.REPORT_DISMISSED, REPORT);
        verifyNoMoreInteractions(audit);
        verifyNoInteractions(courses);
        verify(reports, never()).hidePostForReport(any());
        verify(reports, never()).resolveLessonReports(any(), any());
    }

    @Test
    void anAuditFailurePropagatesSoTheCallersTransactionRollsBack() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        target(postReport(REPORT, "open"));
        when(reports.hidePostForReport(REPORT)).thenReturn(new ModerationDecision("hide", List.of(REPORT), "resolved", DECIDED));
        doThrow(new IllegalStateException("audit insert failed")).when(audit).record(AuditAction.REPORT_POST_HIDDEN, REPORT);

        assertThrows(IllegalStateException.class, () -> service.decide(REPORT, () -> "hide"));
    }

    @Test
    void aFailureOfTheCourseHideStopsBeforeInteractionResolvesOrAnyAuditRow() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        target(lessonReport(REPORT, "open"));
        lessonContext();
        doThrow(new ResourceNotFoundException("missing")).when(courses).hideLessonAsAdministrator(LESSON);

        assertThrows(ResourceNotFoundException.class, () -> service.decide(REPORT, () -> "hide"));
        verify(reports, never()).resolveLessonReports(any(), any());
        verifyNoInteractions(audit);
    }

    // ------------------------------------------------------------------------------- list

    @Test
    void malformedQueryValuesAreRejectedBeforeTheRoleDecision() {
        // ADR012 section 12: 400 for invalid query values (stage 2) precedes the role 403 (stage 3).
        assertThrows(BusinessRuleException.class, () -> service.list(null, -1, 20));
        assertThrows(BusinessRuleException.class, () -> service.list(null, 0, 0));
        assertThrows(BusinessRuleException.class, () -> service.list(null, 0, 101));
        assertThrows(BusinessRuleException.class, () -> service.list("pending", 0, 20));
        verifyNoInteractions(identities, reports, catalogue);
    }

    @Test
    void nonAdministratorsCannotList() {
        signedInAs(IdentityRole.LEARNER);

        assertThrows(AccessDeniedException.class, () -> service.list(null, 0, 20));
        verifyNoInteractions(reports, catalogue);
    }

    @Test
    void listDefaultsToOpenReportsAndTheApprovedPaging() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(reports.listReportsForModeration("open", 0, 20)).thenReturn(new PageResponse<>(List.of(), 0, 20, 0));

        assertEquals(0, service.list(null, null, null).content().size());
        verify(identities, never()).userSummaries(any());
        verifyNoInteractions(catalogue);
    }

    @Test
    void listAddsNamesAndCourseContextAndHidesPostFieldsOfALessonTarget() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(reports.listReportsForModeration("open", 0, 20)).thenReturn(new PageResponse<>(
                List.of(postReport(REPORT, "open"), lessonReport(OTHER_REPORT, "open")), 0, 20, 2));
        when(identities.userSummaries(Set.of(REPORTER, AUTHOR))).thenReturn(Map.of(
                REPORTER, new UserSummary(REPORTER, "Grace Hopper", "learner"),
                AUTHOR, new UserSummary(AUTHOR, "Ada Lovelace", "learner")));
        when(catalogue.readLessonContexts(Set.of(LESSON))).thenReturn(Map.of(LESSON,
                new LessonContext(COURSE, "Python", "published", LESSON, "Loops", "published")));

        PageResponse<ModerationReportItem> result = service.list("open", 0, 20);

        assertEquals(2L, result.totalElements());
        ModerationReportItem post = result.content().get(0);
        assertEquals("Grace Hopper", post.reporterDisplayName());
        assertEquals("Ada Lovelace", post.postAuthorDisplayName());
        assertEquals(Boolean.FALSE, post.postHidden());
        assertEquals("Buy now", post.postContent());
        assertEquals("Loops", post.lessonTitle());
        assertEquals("published", post.lessonPublicationStatus());
        assertEquals(COURSE, post.courseId());
        assertEquals("Python", post.courseTitle());
        ModerationReportItem lesson = result.content().get(1);
        assertEquals("lesson", lesson.targetType());
        assertNull(lesson.postId());
        assertNull(lesson.postHidden(), "post properties are null for a Lesson target");
        assertNull(lesson.postAuthorDisplayName());
        assertEquals(post.lessonTitle(), lesson.lessonTitle());
        verify(catalogue).readLessonContexts(Set.of(LESSON));
        verifyNoMoreInteractions(catalogue);
    }

    @Test
    void aMissingAccountOrLessonGivesNullNamesAndTitles() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(reports.listReportsForModeration("dismissed", 0, 20)).thenReturn(new PageResponse<>(
                List.of(lessonReport(REPORT, "dismissed")), 0, 20, 1));
        when(identities.userSummaries(Set.of(REPORTER))).thenReturn(Map.of());
        when(catalogue.readLessonContexts(Set.of(LESSON))).thenReturn(Map.of());

        ModerationReportItem row = service.list("dismissed", 0, 20).content().get(0);

        assertNull(row.reporterDisplayName());
        assertNull(row.lessonTitle());
        assertNull(row.lessonPublicationStatus());
        assertNull(row.courseId());
        assertNull(row.courseTitle());
        assertEquals(LESSON, row.lessonId());
    }

    @Test
    void oneBatchPreservesTheFullPageOrderAndTotalsEvenWithMissingContexts() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        var rows = new java.util.ArrayList<ModerationReport>();
        var contexts = new java.util.LinkedHashMap<UUID, LessonContext>();
        for (int i = 0; i < 100; i++) {
            UUID lessonId = new UUID(1, i);
            rows.add(new ModerationReport(new UUID(2, i), "resolved", "reason " + i, CREATED, DECIDED, REPORTER,
                    "lesson", null, null, null, false, lessonId));
            if (i != 50) contexts.put(lessonId, new LessonContext(new UUID(3, i), "Course " + i,
                    "published", lessonId, "Lesson " + i, "hidden"));
        }
        var ids = rows.stream().map(ModerationReport::lessonId).collect(java.util.stream.Collectors.toSet());
        when(reports.listReportsForModeration("resolved", 1, 100)).thenReturn(new PageResponse<>(rows, 1, 100, 201));
        when(catalogue.readLessonContexts(ids)).thenReturn(contexts.reversed());

        var result = service.list("resolved", 1, 100);

        assertEquals(1, result.page());
        assertEquals(100, result.size());
        assertEquals(201, result.totalElements());
        assertEquals(3, result.totalPages());
        assertEquals(rows.stream().map(ModerationReport::reportId).toList(),
                result.content().stream().map(ModerationReportItem::reportId).toList());
        for (int i = 0; i < rows.size(); i++) {
            var row = result.content().get(i);
            assertEquals(rows.get(i).lessonId(), row.lessonId());
            assertEquals("resolved", row.status());
            assertEquals(DECIDED, row.resolvedAt());
            assertEquals("reason " + i, row.reason());
            assertEquals(i == 50 ? null : "Lesson " + i, row.lessonTitle());
            assertEquals(i == 50 ? null : "hidden", row.lessonPublicationStatus());
            assertEquals(i == 50 ? null : new UUID(3, i), row.courseId());
            assertEquals(i == 50 ? null : "Course " + i, row.courseTitle());
        }
        verify(catalogue).readLessonContexts(ids);
        verifyNoMoreInteractions(catalogue);
        verifyNoInteractions(courses, audit);
    }

    @Test
    void lessonsInTheSameCourseMustAgreeOnItsSnapshot() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        UUID other = UUID.randomUUID();
        var second = new ModerationReport(OTHER_REPORT, "open", "reason", CREATED, null, REPORTER,
                "lesson", null, null, null, false, other);
        when(reports.listReportsForModeration("open", 0, 20)).thenReturn(new PageResponse<>(
                List.of(postReport(REPORT, "open"), second), 0, 20, 2));
        var first = new LessonContext(COURSE, "Python", "published", LESSON, "Loops", "published");
        for (var conflict : List.of(
                new LessonContext(COURSE, "Changed", "published", other, "Lists", "hidden"),
                new LessonContext(COURSE, "Python", "hidden", other, "Lists", "hidden"))) {
            when(catalogue.readLessonContexts(Set.of(LESSON, other))).thenReturn(Map.of(LESSON, first, other, conflict));
            assertThrows(IllegalStateException.class, () -> service.list(null, 0, 20));
        }
        when(catalogue.readLessonContexts(Set.of(LESSON, other))).thenReturn(Map.of(LESSON, first,
                other, new LessonContext(COURSE, "Python", "published", other, "Lists", "hidden")));
        assertEquals(List.of("published", "hidden"), service.list(null, 0, 20).content().stream()
                .map(ModerationReportItem::lessonPublicationStatus).toList());
    }

    @Test
    void queueRejectsUnexpectedMismatchedOrMalformedContextsAndPropagatesFailure() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(reports.listReportsForModeration("open", 0, 20)).thenReturn(new PageResponse<>(
                List.of(postReport(REPORT, "open")), 0, 20, 1));
        UUID other = UUID.randomUUID();
        var foreign = new LessonContext(COURSE, "Course", "hidden", other, "Foreign", "published");
        var invalid = new LessonContext(COURSE, "Course", "invalid", LESSON, "Lesson", "published");
        for (var result : java.util.Arrays.<Map<UUID, LessonContext>>asList(
                Map.of(other, foreign), Map.of(LESSON, foreign), Map.of(LESSON, invalid),
                Map.of(LESSON, new LessonContext(COURSE, "\uFEFF", "published", LESSON, "Lesson", "hidden")),
                Map.of(LESSON, new LessonContext(COURSE, "Course", "hidden", LESSON, " \u00A0", "published")),
                java.util.Collections.singletonMap(LESSON, null), null)) {
            when(catalogue.readLessonContexts(Set.of(LESSON))).thenReturn(result);
            assertThrows(IllegalStateException.class, () -> service.list(null, 0, 20));
        }
        when(catalogue.readLessonContexts(Set.of(LESSON)))
                .thenThrow(new org.springframework.dao.DataAccessResourceFailureException("unavailable"));
        assertThrows(org.springframework.dao.DataAccessResourceFailureException.class, () -> service.list(null, 0, 20));
        verify(catalogue, never()).readLessonContext(any());
        verifyNoInteractions(courses, audit);
    }

    @Test void queueChunksPageLocalUsersAtOneHundredAndKeepsVerbatimContent() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        var rows = new java.util.ArrayList<ModerationReport>();
        for (int i = 0; i < 100; i++) rows.add(new ModerationReport(UUID.randomUUID(), "open", " reason ", CREATED,
                null, UUID.randomUUID(), "discussion_post", UUID.randomUUID(), " <b>text</b>\n ", UUID.randomUUID(), true, LESSON));
        when(reports.listReportsForModeration("open", 0, 100)).thenReturn(new PageResponse<>(rows, 0, 100, 100));
        var requested = new java.util.HashSet<UUID>();
        when(identities.userSummaries(any())).thenAnswer(call -> {
            Set<UUID> ids = call.getArgument(0);
            org.junit.jupiter.api.Assertions.assertTrue(ids.size() <= 100);
            org.junit.jupiter.api.Assertions.assertTrue(java.util.Collections.disjoint(ids, requested));
            requested.addAll(ids); return Map.of();
        });
        var result = service.list(null, 0, 100);
        assertEquals(200, requested.size());
        assertEquals(" <b>text</b>\n ", result.content().getFirst().postContent());
        verify(identities, org.mockito.Mockito.times(2)).userSummaries(any());
    }

    @Test void inconsistentTargetsAndForeignProviderContextFailBeforeMutation() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(reports.findReportForModeration(REPORT)).thenReturn(Optional.of(
                new ModerationTarget(REPORT, "open", "arbitrary", null, LESSON)));
        assertThrows(IllegalStateException.class, () -> service.decide(REPORT, () -> "hide"));
        verifyNoInteractions(courses, audit, catalogue);
        target(lessonReport(REPORT, "open"));
        when(catalogue.readLessonContext(LESSON)).thenReturn(Optional.of(
                new LessonContext(COURSE, "Course", "published", UUID.randomUUID(), "Wrong", "published")));
        assertThrows(IllegalStateException.class, () -> service.decide(REPORT, () -> "hide"));
        verifyNoInteractions(courses, audit);
    }

    @Test void missingLessonContextFailsSafelyButDismissDoesNotNeedCourse() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        target(lessonReport(REPORT, "open"));
        assertThrows(IllegalStateException.class, () -> service.decide(REPORT, () -> "hide"));
        verifyNoInteractions(courses, audit);
    }

    @Test void inconsistentMutationResultCannotProduceIncorrectAudit() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        target(postReport(REPORT, "open"));
        when(reports.dismissReport(REPORT)).thenReturn(new ModerationDecision("dismiss", List.of(OTHER_REPORT), "dismissed", DECIDED));
        assertThrows(IllegalStateException.class, () -> service.decide(REPORT, () -> "dismiss"));
        verifyNoInteractions(audit);
    }
}
