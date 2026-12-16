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
import com.codemastery.modules.interaction.application.service.ContentReportService.ModerationTarget;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Administrator content moderation (IN21; CT32.queue, CT32.hide, CT32.rest and CT31 in ADR012 sections 11, 7).
 *
 * <p>Admin owns only orchestration. Report state and post hiding stay behind Interaction's public
 * {@link ContentReportService} moderation methods, Lesson hiding behind Course's public
 * {@link CourseManagementService#hideLessonAsAdministrator}, names behind Auth's {@code userSummaries} and titles
 * behind Course's CT40 context reads. Admin never writes Interaction or Course persistence directly, and every
 * resolved report is audited through {@link AuditLogService} in the same transaction (CT31.consistency).
 */
@Service
public class ContentModerationService {

    private static final String OPEN = "open";
    private static final Set<String> STATUSES = Set.of(OPEN, "resolved", "dismissed");
    /** userSummaries accepts at most 100 IDs per call (ADR012 section 3.4). */
    private static final int NAME_CHUNK = 100;

    private final ContentReportService reports;
    private final CourseManagementService courses;
    private final CourseCatalogueService catalogue;
    private final UserAccountService identities;
    private final AuditLogService audit;
    private final TransactionTemplate snapshot;
    private final TransactionTemplate writes;

    public ContentModerationService(ContentReportService reports, CourseManagementService courses,
                                    CourseCatalogueService catalogue, UserAccountService identities,
                                    AuditLogService audit, PlatformTransactionManager transactions) {
        this.reports = Objects.requireNonNull(reports);
        this.courses = Objects.requireNonNull(courses);
        this.catalogue = Objects.requireNonNull(catalogue);
        this.identities = Objects.requireNonNull(identities);
        this.audit = Objects.requireNonNull(audit);
        this.snapshot = new TransactionTemplate(Objects.requireNonNull(transactions));
        this.snapshot.setReadOnly(true);
        this.snapshot.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        this.writes = new TransactionTemplate(transactions);
        this.writes.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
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
    public PageResponse<ModerationReportItem> list(String status, Integer page, Integer size) {
        int pageNumber = page == null ? PageResponse.DEFAULT_PAGE : page;
        int pageSize = size == null ? PageResponse.DEFAULT_SIZE : size;
        PageResponse.validateRequest(pageNumber, pageSize);
        if (status != null && !STATUSES.contains(status)) {
            throw new BusinessRuleException("Invalid report status");
        }
        requireAdministrator();

        return readSnapshot(() -> {
            PageResponse<ModerationReport> result =
                    reports.listReportsForModeration(status == null ? OPEN : status, pageNumber, pageSize);
            return new PageResponse<>(enrich(result.content()), result.page(), result.size(), result.totalElements());
        });
    }

    /**
     * Decides one report in a single READ COMMITTED read-write transaction (CT31.consistency). The first failing
     * stage decides (ADR012 section 12): the role (403), a missing report (404), the body ({@code decisionSource},
     * read only after the lookup, 400) and a report that is not open (409). Hiding a post, hiding a Lesson
     * (Course root first) and dismissing run through the owning modules' public methods, which join this
     * transaction; one audit row per resolved report is inserted last. Any failure rolls back everything.
     *
     * <p>The exact Interaction-owned lookup takes no locks. Mutations revalidate lifecycle under
     * content/root-first locks. Already-hidden content can still have open reports to resolve and audit.
     */
    public ModerationOutcome decide(UUID reportId, Supplier<String> decisionSource) {
        Objects.requireNonNull(reportId, "reportId");
        Objects.requireNonNull(decisionSource, "decisionSource");
        requireAdministrator();

        ModerationTarget report = reports.findReportForModeration(reportId)
                .orElseThrow(ContentModerationService::unavailable);
        validateTarget(reportId, report);
        String decision = decisionSource.get();
        if (!"hide".equals(decision) && !"dismiss".equals(decision)) {
            throw new BusinessRuleException(HttpStatus.BAD_REQUEST, "Invalid request body");
        }

        // The exact non-locking admission lookup and deferred body decision precede
        // mutation acquisition; every lifecycle decision is still repeated under owner locks.
        return writes.execute(tx -> decideAdmitted(reportId, report, decision));
    }

    private <T> T readSnapshot(java.util.function.Supplier<T> read) {
        if (TransactionSynchronizationManager.isActualTransactionActive()
                && (!TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                    || !Integer.valueOf(TransactionDefinition.ISOLATION_REPEATABLE_READ).equals(
                            TransactionSynchronizationManager.getCurrentTransactionIsolationLevel()))) {
            throw new IllegalStateException("Administration reads require a read-only REPEATABLE READ snapshot");
        }
        return snapshot.execute(tx -> read.get());
    }

    private ModerationOutcome decideAdmitted(UUID reportId, ModerationTarget report, String decision) {
        ModerationDecision result;
        AuditAction action;
        if ("dismiss".equals(decision)) {
            result = reports.dismissReport(reportId);
            action = AuditAction.REPORT_DISMISSED;
        } else if ("discussion_post".equals(report.targetType())) {
            result = reports.hidePostForReport(reportId);
            action = AuditAction.REPORT_POST_HIDDEN;
        } else {
            LessonContext context = catalogue.readLessonContext(report.lessonId())
                    .orElseThrow(() -> new IllegalStateException("Report Lesson context unavailable"));
            validateContext(report.lessonId(), context);
            var hidden = courses.hideLessonAsAdministrator(report.lessonId());
            if (hidden == null || !context.courseId().equals(hidden.courseId())
                    || !report.lessonId().equals(hidden.lessonId()) || !"hidden".equals(hidden.publicationStatus()))
                throw new IllegalStateException("Inconsistent Lesson hide result");
            result = reports.resolveLessonReports(reportId, report.lessonId());
            action = AuditAction.REPORT_LESSON_HIDDEN;
        }
        validateDecision(reportId, decision, result);
        for (UUID resolved : result.resolvedReportIds()) {
            audit.record(action, resolved);
        }
        return new ModerationOutcome(result.decision(), List.copyOf(result.resolvedReportIds()), result.status(),
                result.resolvedAt());
    }

    private static void validateTarget(UUID requested, ModerationTarget target) {
        if (requested == null || !requested.equals(target.reportId()) || target.status() == null
                || !STATUSES.contains(target.status()) || target.lessonId() == null
                || !("discussion_post".equals(target.targetType()) && target.postId() != null
                    || "lesson".equals(target.targetType()) && target.postId() == null))
            throw new IllegalStateException("Inconsistent moderation target");
    }

    private static void validateContext(UUID lessonId, LessonContext context) {
        if (context == null || !lessonId.equals(context.lessonId()) || context.courseId() == null
                || blankTitle(context.courseTitle()) || blankTitle(context.lessonTitle())
                || !("hidden".equals(context.lessonPublicationStatus()) || "published".equals(context.lessonPublicationStatus()))
                || !("hidden".equals(context.coursePublicationStatus()) || "published".equals(context.coursePublicationStatus())))
            throw new IllegalStateException("Inconsistent Lesson context");
    }

    // CT21 titles must contain text. PostgreSQL's whitespace class can be narrower.
    private static boolean blankTitle(String title) {
        return title == null || title.codePoints().allMatch(c ->
                Character.isWhitespace(c) || Character.isSpaceChar(c) || c == 0x0085 || c == 0xFEFF);
    }

    private static void validateDecision(UUID reportId, String decision, ModerationDecision result) {
        if (result == null || !decision.equals(result.decision())
                || !("dismiss".equals(decision) ? "dismissed" : "resolved").equals(result.status())
                || result.resolvedAt() == null || result.resolvedAt().getNano() % 1000 != 0
                || result.resolvedReportIds() == null || !result.resolvedReportIds().contains(reportId)
                || result.resolvedReportIds().stream().anyMatch(Objects::isNull)
                || new HashSet<>(result.resolvedReportIds()).size() != result.resolvedReportIds().size()
                || "dismiss".equals(decision) && result.resolvedReportIds().size() != 1)
            throw new IllegalStateException("Inconsistent moderation decision");
    }

    private List<ModerationReportItem> enrich(List<ModerationReport> rows) {
        Set<UUID> userIds = new HashSet<>();
        Set<UUID> lessonIds = new LinkedHashSet<>();
        for (ModerationReport row : rows) {
            validateTarget(row.reportId(), new ModerationTarget(row.reportId(), row.status(), row.targetType(), row.postId(), row.lessonId()));
            if (row.reporterId() == null || "discussion_post".equals(row.targetType())
                    && (row.postAuthorId() == null || row.postContent() == null)
                    || "lesson".equals(row.targetType()) && (row.postContent() != null || row.postAuthorId() != null))
                throw new IllegalStateException("Inconsistent moderation report");
            userIds.add(row.reporterId());
            if (row.postAuthorId() != null) {
                userIds.add(row.postAuthorId());
            }
            lessonIds.add(row.lessonId());
        }
        Map<UUID, UserSummary> names = userNames(userIds);
        // Each report contributes one Lesson, so a CT32 page fits a single CT40 batch.
        Map<UUID, LessonContext> contexts = lessonIds.isEmpty() ? Map.of() : catalogue.readLessonContexts(lessonIds);
        if (contexts == null || !lessonIds.containsAll(contexts.keySet()))
            throw new IllegalStateException("Inconsistent Lesson contexts");
        Map<UUID, LessonContext> byCourse = new HashMap<>();
        contexts.forEach((id, context) -> {
            validateContext(id, context);
            LessonContext first = byCourse.putIfAbsent(context.courseId(), context);
            if (first != null && (!first.courseTitle().equals(context.courseTitle())
                    || !first.coursePublicationStatus().equals(context.coursePublicationStatus()))) {
                throw new IllegalStateException("Conflicting Course contexts in one snapshot");
            }
        });
        return rows.stream().map(row -> item(row, names, contexts.get(row.lessonId()))).toList();
    }

    private Map<UUID, UserSummary> userNames(Set<UUID> userIds) {
        Map<UUID, UserSummary> names = new HashMap<>();
        List<UUID> ids = new ArrayList<>(userIds);
        for (int from = 0; from < ids.size(); from += NAME_CHUNK) {
            Set<UUID> chunk = new LinkedHashSet<>(ids.subList(from, Math.min(from + NAME_CHUNK, ids.size())));
            Map<UUID, UserSummary> summaries = identities.userSummaries(chunk);
            if (summaries == null || !chunk.containsAll(summaries.keySet())
                    || summaries.entrySet().stream().anyMatch(entry -> entry.getValue() == null
                        || !entry.getKey().equals(entry.getValue().userId())))
                throw new IllegalStateException("Inconsistent user summaries");
            names.putAll(summaries);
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
