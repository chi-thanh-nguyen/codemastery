/*
 * Presentation view models for the content-report queue (S24). NOT API contracts:
 * CT32 wire shapes are defined separately below; production UI activation is FE22. Stored statuses are
 * open, resolved (content hidden) and dismissed (data-model §11).
 */
export interface ReportRow { id: string; targetType: 'Post' | 'Lesson'; targetLabel: string; excerpt: string; courseTitle: string; reporter: string; reportedAtLabel: string; status: 'open' | 'resolved' | 'dismissed'; resolvedAtLabel?: string }

/** CT32 queue/decision wire contracts; timestamps are RFC 3339 strings. No UI activation. */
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
