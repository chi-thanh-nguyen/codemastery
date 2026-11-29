/*
 * Presentation view models for the content-report queue (S24). NOT API contracts:
 * CT32 wire shapes are defined separately below. Stored statuses are
 * open, resolved (content hidden) and dismissed (data-model §11).
 */
export interface ReportRow {
    id: string;
    targetType: 'Post' | 'Lesson';
    targetLabel: string;
    /** Full content for the side sheet; never HTML or Markdown. */
    excerpt: string;
    courseTitle: string;
    reporter: string;
    reportedAtLabel: string;
    status: ModerationReportStatus;
    resolvedAtLabel?: string;
    reason?: string;
    postHidden?: boolean;
    postAuthor?: string;
    lessonTitle?: string;
}

/** CT32 queue/decision wire contracts; timestamps are RFC 3339 strings. Consumed by FE22 through runtime decoding. */
export type ModerationReportStatus = 'open' | 'resolved' | 'dismissed';
export interface ModerationReport {
    reportId: string;
    status: ModerationReportStatus;
    reason: string;
    createdAt: string;
    resolvedAt: string | null;
    reporterId: string;
    reporterDisplayName: string | null;
    targetType: 'discussion_post' | 'lesson';
    postId: string | null;
    postContent: string | null;
    postAuthorId: string | null;
    postAuthorDisplayName: string | null;
    postHidden: boolean | null;
    lessonId: string;
    lessonTitle: string | null;
    lessonPublicationStatus: 'hidden' | 'published' | null;
    courseId: string | null;
    courseTitle: string | null;
}
export type ModerationReportPage = import('../../../../shared/types/apiTypes').PageResponse<ModerationReport>;
export interface ModerationDecisionWrite { decision: 'hide' | 'dismiss' }
export interface ModerationDecision {
    decision: 'hide' | 'dismiss';
    resolvedReportIds: string[];
    status: 'resolved' | 'dismissed';
    resolvedAt: string;
}

/** Presentation only: retain full plain-text content separately from the table excerpt. */
export function reportRow(report: ModerationReport): ReportRow {
    const date = (value: string) => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
    const post = report.targetType === 'discussion_post';
    const label = post ? Array.from(report.postContent!) : [];

    return {
        id: report.reportId, status: report.status, targetType: post ? 'Post' : 'Lesson',
        targetLabel: post ? (label.length > 100 ? `${label.slice(0, 100).join('')}…` : report.postContent!) : report.lessonTitle ?? 'Title unavailable',
        excerpt: post ? report.postContent! : report.lessonTitle ?? 'Title unavailable',
        courseTitle: report.courseTitle ?? 'Title unavailable', reporter: report.reporterDisplayName ?? 'Name unavailable',
        reportedAtLabel: date(report.createdAt), resolvedAtLabel: report.resolvedAt ? date(report.resolvedAt) : undefined,
        reason: report.reason, postHidden: report.postHidden ?? undefined,
        postAuthor: post ? report.postAuthorDisplayName ?? 'Name unavailable' : undefined,
        lessonTitle: report.lessonTitle ?? 'Title unavailable',
    };
}
