package com.codemastery.modules.admin.application.reporting;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.common.exception.ResourceNotFoundException;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService;
import com.codemastery.modules.adaptive.application.mastery.MasteryQueryService.SkillMasteryCount;
import com.codemastery.modules.admin.application.reporting.PlatformMetricsService.CourseMetricsDetailView;
import com.codemastery.modules.admin.application.reporting.PlatformMetricsService.CourseMetricsView;
import com.codemastery.modules.assessment.application.service.AttemptService;
import com.codemastery.modules.assessment.application.service.AttemptService.QuizOutcome;
import com.codemastery.modules.auth.application.service.UserAccountService;
import com.codemastery.modules.auth.application.service.UserAccountService.CurrentIdentity;
import com.codemastery.modules.auth.application.service.UserAccountService.IdentityRole;
import com.codemastery.modules.course.application.service.EnrollmentService;
import com.codemastery.modules.course.application.service.EnrollmentService.CourseEnrollmentMetrics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * IN12 unit tests of {@link PlatformMetricsService} (CT13.metrics, CT13.reads, CT13.rest). The owning-module reads
 * are doubles, so these tests do not establish real PostgreSQL, snapshot or cross-module behavior.
 */
@ExtendWith(MockitoExtension.class)
class PlatformMetricsServiceTest {

    private static final UUID ADMIN = UUID.fromString("00000000-0000-0000-0000-0000000000ad");
    private static final UUID COURSE = UUID.fromString("00000000-0000-0000-0000-0000000000c1");
    private static final UUID HIDDEN_COURSE = UUID.fromString("00000000-0000-0000-0000-0000000000c2");
    private static final UUID L1 = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID L2 = UUID.fromString("00000000-0000-0000-0000-000000000002");
    private static final UUID L3 = UUID.fromString("00000000-0000-0000-0000-000000000003");
    private static final UUID SKILL_A = UUID.fromString("00000000-0000-0000-0000-00000000005a");
    private static final UUID SKILL_B = UUID.fromString("00000000-0000-0000-0000-00000000005b");

    @Mock
    private EnrollmentService enrollments;
    @Mock
    private AttemptService attempts;
    @Mock
    private MasteryQueryService mastery;
    @Mock
    private UserAccountService identities;
    @Mock
    private org.springframework.transaction.PlatformTransactionManager transactions;

    private PlatformMetricsService service;

    @BeforeEach
    void setUp() {
        service = new PlatformMetricsService(enrollments, attempts, mastery, identities, transactions);
    }

    private void signedInAs(IdentityRole role) {
        when(identities.requireCurrentIdentity()).thenReturn(new CurrentIdentity(ADMIN, role));
    }

    private static CourseEnrollmentMetrics course(UUID id, String title, String status, long active, long completed,
                                                  long left, long completedLearners, UUID... joined) {
        return new CourseEnrollmentMetrics(id, title, status, active, completed, left, completedLearners,
                Set.of(joined));
    }

    // --------------------------------------------------------------------------------------- access and order

    @Test
    void nonAdministratorsAreRefusedBeforeAnyOwningModuleRead() {
        signedInAs(IdentityRole.INSTRUCTOR);

        assertThrows(AccessDeniedException.class, () -> service.listCourseMetrics(0, 20));
        assertThrows(AccessDeniedException.class, () -> service.readCourseMetrics(COURSE));
        verifyNoInteractions(transactions, enrollments, attempts, mastery);
    }

    @Test
    void malformedPagingIsRejectedBeforeTheRoleDecisionAndAnyRead() {
        // ADR012 section 12: 400 for invalid query values (stage 2) precedes the role 403 (stage 3).
        assertThrows(BusinessRuleException.class, () -> service.listCourseMetrics(-1, 20));
        assertThrows(BusinessRuleException.class, () -> service.listCourseMetrics(0, 0));
        assertThrows(BusinessRuleException.class, () -> service.listCourseMetrics(0, 101));
        verifyNoInteractions(transactions, identities, enrollments, attempts, mastery);
    }

    // --------------------------------------------------------------------------------------- list

    @Test
    void listUsesTheApprovedPagingDefaultsAndPassesTheOwnersPageThrough() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(enrollments.readEnrollmentMetrics(0, 20)).thenReturn(new PageResponse<>(List.of(), 0, 20, 0, 0));

        PageResponse<CourseMetricsView> page = service.listCourseMetrics(null, null);

        assertEquals(0, page.content().size());
        assertEquals(20, page.size());
        verifyNoInteractions(attempts, mastery);
    }

    @Test
    void listComputesTheCompletionRateAsAFlooredPercentOverJoinedLearners() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        // 3 joined (2 active + 1 completed Enrollment), 1 left; 1 of 3 completed -> floor(33.33) = 33.
        CourseEnrollmentMetrics published = course(COURSE, "Python", "published", 2, 1, 1, 1, L1, L2, L3);
        // 3 joined, 2 completed -> floor(66.66) = 66, including a hidden Course.
        CourseEnrollmentMetrics hidden = course(HIDDEN_COURSE, "Legacy", "hidden", 3, 0, 0, 2, L1, L2, L3);
        when(enrollments.readEnrollmentMetrics(1, 2)).thenReturn(new PageResponse<>(List.of(published, hidden), 1, 2, 5, 3));
        when(attempts.readQuizOutcome(COURSE, Set.of(L1, L2, L3))).thenReturn(new QuizOutcome(COURSE, 4, new BigDecimal("66.67")));
        when(attempts.readQuizOutcome(HIDDEN_COURSE, Set.of(L1, L2, L3))).thenReturn(new QuizOutcome(HIDDEN_COURSE, 0, null));

        PageResponse<CourseMetricsView> page = service.listCourseMetrics(1, 2);

        assertEquals(1, page.page());
        assertEquals(2, page.size());
        assertEquals(5L, page.totalElements());
        assertEquals(3, page.totalPages());
        CourseMetricsView first = page.content().get(0);
        assertEquals(COURSE, first.courseId());
        assertEquals("Python", first.title());
        assertEquals("published", first.publicationStatus());
        assertEquals(2L, first.activeEnrollments());
        assertEquals(1L, first.completedEnrollments());
        assertEquals(1L, first.leftEnrollments());
        assertEquals(3L, first.joinedLearners());
        assertEquals(1L, first.completedLearners());
        assertEquals(33, first.completionRatePercent());
        assertEquals(4L, first.scoredLearnerQuizPairs());
        assertEquals(new BigDecimal("66.67"), first.averageQuizScore());
        CourseMetricsView second = page.content().get(1);
        assertEquals("hidden", second.publicationStatus());
        assertEquals(66, second.completionRatePercent());
        assertEquals(0L, second.scoredLearnerQuizPairs());
        assertNull(second.averageQuizScore(), "no scored pair gives a null average");
        verifyNoInteractions(mastery);
    }

    @Test
    void aCourseWithoutJoinedLearnersHasNoCompletionRateAndLeftLearnersAreExcluded() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        CourseEnrollmentMetrics empty = course(COURSE, "Python", "published", 0, 0, 4, 0);
        when(enrollments.readEnrollmentMetrics(0, 20)).thenReturn(new PageResponse<>(List.of(empty), 0, 20, 1, 1));
        when(attempts.readQuizOutcome(COURSE, Set.of())).thenReturn(new QuizOutcome(COURSE, 0, null));

        CourseMetricsView row = service.listCourseMetrics(null, null).content().get(0);

        assertEquals(0L, row.joinedLearners());
        assertEquals(4L, row.leftEnrollments());
        assertNull(row.completionRatePercent());
        assertNull(row.averageQuizScore());
    }

    @Test
    void aFullyCompletedCourseIsOneHundredPercent() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        CourseEnrollmentMetrics done = course(COURSE, "Python", "published", 0, 2, 0, 2, L1, L2);
        when(enrollments.readEnrollmentMetrics(0, 20)).thenReturn(new PageResponse<>(List.of(done), 0, 20, 1, 1));
        when(attempts.readQuizOutcome(COURSE, Set.of(L1, L2))).thenReturn(new QuizOutcome(COURSE, 2, new BigDecimal("100.00")));

        assertEquals(100, service.listCourseMetrics(null, null).content().get(0).completionRatePercent());
    }

    // --------------------------------------------------------------------------------------- detail

    @Test
    void detailAddsTheMasteryDistributionInTheOwnersOrderForHiddenCoursesToo() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(enrollments.readEnrollmentMetrics(HIDDEN_COURSE))
                .thenReturn(Optional.of(course(HIDDEN_COURSE, "Legacy", "hidden", 1, 1, 0, 1, L1, L2)));
        when(attempts.readQuizOutcome(HIDDEN_COURSE, Set.of(L1, L2)))
                .thenReturn(new QuizOutcome(HIDDEN_COURSE, 2, new BigDecimal("50.00")));
        when(mastery.readMasteryDistribution(HIDDEN_COURSE, Set.of(L1, L2))).thenReturn(List.of(
                new SkillMasteryCount(SKILL_A, "Arrays", 1, 0, 1, 0),
                new SkillMasteryCount(SKILL_B, "Loops", 0, 1, 0, 1)));

        CourseMetricsDetailView detail = service.readCourseMetrics(HIDDEN_COURSE);

        assertEquals("hidden", detail.course().publicationStatus());
        assertEquals(50, detail.course().completionRatePercent());
        assertEquals(new BigDecimal("50.00"), detail.course().averageQuizScore());
        assertEquals(List.of("Arrays", "Loops"),
                detail.masteryDistribution().stream().map(PlatformMetricsService.SkillMasteryView::skillName).toList());
        assertEquals(1L, detail.masteryDistribution().get(0).mastered());
        assertEquals(1L, detail.masteryDistribution().get(1).weak());
        verify(mastery).readMasteryDistribution(HIDDEN_COURSE, Set.of(L1, L2));
    }

    @Test
    void aCourseWithoutSkillsHasAnEmptyDistribution() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(enrollments.readEnrollmentMetrics(COURSE)).thenReturn(Optional.of(course(COURSE, "Python", "published", 0, 0, 0, 0)));
        when(attempts.readQuizOutcome(COURSE, Set.of())).thenReturn(new QuizOutcome(COURSE, 0, null));
        when(mastery.readMasteryDistribution(COURSE, Set.of())).thenReturn(List.of());

        assertEquals(List.of(), service.readCourseMetrics(COURSE).masteryDistribution());
    }

    @Test
    void aMissingCourseIsNotFoundAndNothingElseIsRead() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(enrollments.readEnrollmentMetrics(COURSE)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> service.readCourseMetrics(COURSE));
        verifyNoInteractions(attempts, mastery);
    }

    @Test
    void aFailureOfAnOwningModuleReadPropagatesSoTheSnapshotEndsWithoutAPartialResult() {
        signedInAs(IdentityRole.ADMINISTRATOR);
        when(enrollments.readEnrollmentMetrics(COURSE)).thenReturn(Optional.of(course(COURSE, "Python", "published", 1, 0, 0, 0, L1)));
        when(attempts.readQuizOutcome(COURSE, Set.of(L1))).thenThrow(new IllegalStateException("inconsistent"));

        assertThrows(IllegalStateException.class, () -> service.readCourseMetrics(COURSE));
        verifyNoInteractions(mastery);
    }
}
