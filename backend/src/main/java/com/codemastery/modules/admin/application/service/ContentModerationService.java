package com.codemastery.modules.admin.application.service;

import com.codemastery.common.api.PageResponse;
import com.codemastery.common.exception.BusinessRuleException;
import com.codemastery.common.exception.ResourceNotFoundException;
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
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Administrator content moderation (IN21; CT32.queue, CT32.hide, CT32.rest and CT31 in ADR012 sections 11, 7).
 *
 * <p>Admin owns only orchestration. Report state and post hiding stay behind Interaction's public
 * {@link ContentReportService} moderation methods, Lesson hiding behind Course's public
 * {@link CourseManagementService#hideLessonAsAdministrator}, names behind Auth's {@code userSummaries} and titles
 * behind Course's {@code readLessonContext}. Admin never writes Interaction or Course persistence directly, and every
 * resolved report is audited through {@link AuditLogService} in the same transaction (CT31.consistency).
 */
@Service
public class ContentModerationService {

    private static final String OPEN = "open";
    private static final Set<String> STATUSES = Set.of(OPEN, "resolved", "dismissed");
    /** The decision lookup visits the open reports first, where a decidable report is. */
    private static final List<String> LOOKUP_ORDER = List.of(OPEN, "resolved", "dismissed");
    private static final int LOOKUP_PAGE_SIZE = 100;
    /** userSummaries accepts at most 100 IDs per call (ADR012 section 3.4). */
    private static final int NAME_CHUNK = 100;

    private final ContentReportService reports;
    private final CourseManagementService courses;
    private final CourseCatalogueService catalogue;
    private final UserAccountService identities;
    private final AuditLogService audit;

    public ContentModerationService(ContentReportService reports, CourseManagementService courses,
                                    CourseCatalogueService catalogue, UserAccountService identities,
                                    AuditLogService audit) {
        this.reports = Objects.requireNonNull(reports);
        this.courses = Objects.requireNonNull(courses);
        this.catalogue = Objects.requireNonNull(catalogue);
        this.identities = Objects.requireNonNull(identities);
        this.audit = Objects.requireNonNull(audit);
    }

    /**
     * One row of the moderation queue ({@code B7ModerationReport}). Names and titles are null when the account or the
     * Lesson no longer exists; the post properties are null for a Lesson target.
     */
    public record ModerationReportItem(
            UUID reportId, String status, String reason, Instant createdAt, Instant resolvedAt,
            UUID reporterId, String reporterDisplayName, String targetType,
            UUID postId, String postContent, UUID postAuthorId, String postAuthorDisplayName, Boolean postHidden,
            UUID lessonId, String lessonTitle, String lessonPublicationStatus, UUID courseId, String courseTitle) {}

    /** Result of a decision ({@code B7ModerationDecision}); {@code resolvedReportIds} always holds the selected report. */
    public record ModerationOutcome(String decision, List<UUID> resolvedReportIds, String status, Instant resolvedAt) {}

    /** Stage 3 role decision (ADR012 section 12): only an Administrator passes; there is no inheritance. */
    public void requireAdministrator() {
        CurrentIdentity actor = identities.requireCurrentIdentity();
        if (actor.role() != IdentityRole.ADMINISTRATOR) {
            throw new AccessDeniedException("Access denied");
        }
    }

    /**
     * The moderation queue: one status (default {@code open}), oldest first. Malformed values are 400 (stage 2)
     * before the role 403 (stage 3). One read-only REPEATABLE READ snapshot covers Interaction's page, Auth's names
     * and Course's titles.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<ModerationReportItem> list(String status, Integer page, Integer size) {
        int pageNumber = page == null ? PageResponse.DEFAULT_PAGE : page;
        int pageSize = size == null ? PageResponse.DEFAULT_SIZE : size;
        PageResponse.validateRequest(pageNumber, pageSize);
        if (status != null && !STATUSES.contains(status)) {
            throw new BusinessRuleException("Invalid report status");
        }
        requireAdministrator();

        PageResponse<ModerationReport> result =
                reports.listReportsForModeration(status == null ? OPEN : status, pageNumber, pageSize);
        return new PageResponse<>(enrich(result.content()), result.page(), result.size(), result.totalElements());
    }

    /**
     * Decides one report in a single READ COMMITTED read-write transaction (CT31.consistency). The first failing
     * stage decides (ADR012 section 12): the role (403), a missing report (404), the body ({@code decisionSource},
     * read only after the lookup, 400) and a report that is not open (409). Hiding a post, hiding a Lesson
     * (Course root first) and dismissing run through the owning modules' public methods, which join this
     * transaction; one audit row per resolved report is inserted last. Any failure rolls back everything.
     *
     * <p>A report is found through the approved queue read, because the approved Interaction methods expose no read
     * by report ID. A Lesson that is already hidden is not a Course change, but the reports are still resolved and
     * audited.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ModerationOutcome decide(UUID reportId, Supplier<String> decisionSource) {
        Objects.requireNonNull(reportId, "reportId");
        Objects.requireNonNull(decisionSource, "decisionSource");
        requireAdministrator();

        ModerationReport report = locate(reportId).orElseThrow(ContentModerationService::unavailable);
        String decision = decisionSource.get();
        if (!"hide".equals(decision) && !"dismiss".equals(decision)) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid request body");
        }
        if (!OPEN.equals(report.status())) {
            throw new BusinessRuleException(HttpStatus.CONFLICT, "Report is terminal");
        }

        ModerationDecision result;
        AuditAction action;
        if ("dismiss".equals(decision)) {
            result = reports.dismissReport(reportId);
            action = AuditAction.REPORT_DISMISSED;
        } else if ("discussion_post".equals(report.targetType())) {
            result = reports.hidePostForReport(reportId);
            action = AuditAction.REPORT_POST_HIDDEN;
        } else {
            courses.hideLessonAsAdministrator(report.lessonId());
            result = reports.resolveLessonReports(reportId, report.lessonId());
            action = AuditAction.REPORT_LESSON_HIDDEN;
        }
        for (UUID resolved : result.resolvedReportIds()) {
            audit.record(action, resolved);
        }
        return new ModerationOutcome(result.decision(), List.copyOf(result.resolvedReportIds()), result.status(),
                result.resolvedAt());
    }

    /** Pages through the queue, open reports first, until the report is found. */
    private Optional<ModerationReport> locate(UUID reportId) {
        for (String status : LOOKUP_ORDER) {
            int page = 0;
            while (true) {
                PageResponse<ModerationReport> rows = reports.listReportsForModeration(status, page, LOOKUP_PAGE_SIZE);
                for (ModerationReport row : rows.content()) {
                    if (reportId.equals(row.reportId())) {
                        return Optional.of(row);
                    }
                }
                if ((long) (page + 1) * LOOKUP_PAGE_SIZE >= rows.totalElements()) {
                    break;
                }
                page++;
            }
        }
        return Optional.empty();
    }

    private List<ModerationReportItem> enrich(List<ModerationReport> rows) {
        Set<UUID> userIds = new HashSet<>();
        Set<UUID> lessonIds = new LinkedHashSet<>();
        for (ModerationReport row : rows) {
            userIds.add(row.reporterId());
            if (row.postAuthorId() != null) {
                userIds.add(row.postAuthorId());
            }
            lessonIds.add(row.lessonId());
        }
        Map<UUID, UserSummary> names = userNames(userIds);
        Map<UUID, LessonContext> contexts = new HashMap<>();
        for (UUID lessonId : lessonIds) {
            catalogue.readLessonContext(lessonId).ifPresent(context -> contexts.put(lessonId, context));
        }
        return rows.stream().map(row -> item(row, names, contexts.get(row.lessonId()))).toList();
    }

    private Map<UUID, UserSummary> userNames(Set<UUID> userIds) {
        Map<UUID, UserSummary> names = new HashMap<>();
        List<UUID> ids = new ArrayList<>(userIds);
        for (int from = 0; from < ids.size(); from += NAME_CHUNK) {
            Set<UUID> chunk = new LinkedHashSet<>(ids.subList(from, Math.min(from + NAME_CHUNK, ids.size())));
            names.putAll(identities.userSummaries(chunk));
        }
        return names;
    }

    private static ModerationReportItem item(ModerationReport row, Map<UUID, UserSummary> names, LessonContext lesson) {
        UserSummary reporter = names.get(row.reporterId());
        UserSummary author = row.postAuthorId() == null ? null : names.get(row.postAuthorId());
        boolean postTarget = row.postId() != null;
        return new ModerationReportItem(
                row.reportId(), row.status(), row.reason(), row.createdAt(), row.resolvedAt(),
                row.reporterId(), reporter == null ? null : reporter.displayName(), row.targetType(),
                row.postId(), row.postContent(), row.postAuthorId(), author == null ? null : author.displayName(),
                postTarget ? Boolean.valueOf(row.postHidden()) : null,
                row.lessonId(), lesson == null ? null : lesson.lessonTitle(),
                lesson == null ? null : lesson.lessonPublicationStatus(),
                lesson == null ? null : lesson.courseId(), lesson == null ? null : lesson.courseTitle());
    }

    private static ResourceNotFoundException unavailable() {
        return new ResourceNotFoundException("Resource not available");
    }
}
