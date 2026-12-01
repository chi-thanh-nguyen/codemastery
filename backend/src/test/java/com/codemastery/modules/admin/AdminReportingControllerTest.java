package com.codemastery.modules.admin;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.modules.admin.api.controller.AdminReportingController;
import com.codemastery.modules.admin.api.dto.ReportingResponses.CourseMetricsDetail;
import com.codemastery.modules.admin.api.dto.ReportingResponses.CourseMetricsEntry;
import com.codemastery.modules.admin.application.reporting.PlatformMetricsService;
import com.codemastery.modules.admin.application.reporting.PlatformMetricsService.CourseMetricsDetailView;
import com.codemastery.modules.admin.application.reporting.PlatformMetricsService.CourseMetricsView;
import com.codemastery.modules.admin.application.reporting.PlatformMetricsService.SkillMasteryView;
import com.codemastery.modules.admin.application.service.AuditLogService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** IN12 unit tests of the metrics operations of {@link AdminReportingController}: query syntax and DTO mapping. */
@ExtendWith(MockitoExtension.class)
class AdminReportingControllerTest {

    private static final UUID COURSE = UUID.fromString("00000000-0000-0000-0000-0000000000c1");
    private static final UUID SKILL = UUID.fromString("00000000-0000-0000-0000-00000000005a");

    @Mock
    private AuditLogService auditLogs;
    @Mock
    private PlatformMetricsService metrics;

    private AdminReportingController controller;

    @BeforeEach
    void setUp() {
        controller = new AdminReportingController(auditLogs, metrics);
    }

    private static MultiValueMap<String, String> query(String... keyValues) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        for (int i = 0; i < keyValues.length; i += 2) {
            params.add(keyValues[i], keyValues[i + 1]);
        }
        return params;
    }

    private static CourseMetricsView view(Integer rate, BigDecimal average) {
        return new CourseMetricsView(COURSE, "Python", "published", 2, 1, 1, 3, 1, rate, 4, average);
    }

    @Test
    void anEmptyQueryLeavesPagingToTheServiceDefaults() {
        when(metrics.listCourseMetrics(null, null)).thenReturn(new PageResponse<>(List.of(), 0, 20, 0, 0));

        ResponseEntity<PageResponse<CourseMetricsEntry>> response = controller.listCourseMetrics(query());

        assertEquals(0, response.getBody().content().size());
        verify(metrics).listCourseMetrics(null, null);
    }

    @Test
    void pagingParametersAreParsedAndTheRowsAreMappedWithTheOwnersPageMetadata() {
        when(metrics.listCourseMetrics(2, 50)).thenReturn(
                new PageResponse<>(List.of(view(33, new BigDecimal("66.67"))), 2, 50, 101, 3));

        ResponseEntity<PageResponse<CourseMetricsEntry>> response = controller.listCourseMetrics(query("page", "2", "size", "50"));

        PageResponse<CourseMetricsEntry> body = response.getBody();
        assertEquals(2, body.page());
        assertEquals(50, body.size());
        assertEquals(101L, body.totalElements());
        assertEquals(3, body.totalPages());
        CourseMetricsEntry row = body.content().get(0);
        assertEquals(COURSE, row.courseId());
        assertEquals(3L, row.joinedLearners());
        assertEquals(33, row.completionRatePercent());
        assertEquals(new BigDecimal("66.67"), row.averageQuizScore());
        assertEquals("no-store", response.getHeaders().getCacheControl());
    }

    @Test
    void unknownRepeatedAndNonDigitQueryValuesAreBadRequestsBeforeTheService() {
        assertThrows(BusinessRuleException.class, () -> controller.listCourseMetrics(query("sort", "title")));
        assertThrows(BusinessRuleException.class, () -> {
            MultiValueMap<String, String> repeated = query("page", "0");
            repeated.add("page", "1");
            controller.listCourseMetrics(repeated);
        });
        assertThrows(BusinessRuleException.class, () -> controller.listCourseMetrics(query("page", "-1")));
        assertThrows(BusinessRuleException.class, () -> controller.listCourseMetrics(query("size", "1.5")));
        assertThrows(BusinessRuleException.class, () -> controller.listCourseMetrics(query("size", "")));
        assertThrows(BusinessRuleException.class, () -> controller.listCourseMetrics(query("page", "99999999999")));
        verifyNoInteractions(metrics);
    }

    @Test
    void theDetailKeepsNullFiguresNullAndMapsTheDistribution() {
        when(metrics.readCourseMetrics(COURSE)).thenReturn(new CourseMetricsDetailView(
                view(null, null), List.of(new SkillMasteryView(SKILL, "Loops", 1, 2, 3, 4))));

        ResponseEntity<CourseMetricsDetail> response = controller.readCourseMetrics(COURSE.toString(), query());

        CourseMetricsDetail body = response.getBody();
        assertEquals(COURSE, body.courseId());
        assertNull(body.completionRatePercent());
        assertNull(body.averageQuizScore());
        assertEquals(1, body.masteryDistribution().size());
        assertEquals("Loops", body.masteryDistribution().get(0).skillName());
        assertEquals(4L, body.masteryDistribution().get(0).weak());
        assertEquals("no-store", response.getHeaders().getCacheControl());
    }
    @Test
    void detailRejectsShortUuidsAndUndeclaredQueryBeforeTheService() {
        assertThrows(BusinessRuleException.class, () -> controller.readCourseMetrics("0-0-0-0-1", query()));
        assertThrows(BusinessRuleException.class, () -> controller.readCourseMetrics(COURSE.toString(), query("page", "0")));
        verifyNoInteractions(metrics);
    }

}
