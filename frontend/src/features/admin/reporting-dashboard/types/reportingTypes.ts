/*
 * CT13 metrics wire contracts are separate from the S23-S24 preview view models below.
 * FE23 production fetching, decoding and dashboard integration remain a separate handoff.
 */
import type { MasteryState } from '../../../../shared/components/StatusPill';

/** CT13 REST wire contracts; required nullable fields stay present (ADR012 section 13). */
export interface CourseMetrics {
    courseId: string;
    title: string;
    publicationStatus: 'hidden' | 'published';
    activeEnrollments: number;
    completedEnrollments: number;
    leftEnrollments: number;
    joinedLearners: number;
    completedLearners: number;
    completionRatePercent: number | null;
    scoredLearnerQuizPairs: number;
    averageQuizScore: number | null;
}
export interface SkillMasteryCount {
    skillId: string;
    skillName: string;
    unknown: number;
    learning: number;
    mastered: number;
    weak: number;
}
export interface CourseMetricsDetail extends CourseMetrics {
    masteryDistribution: SkillMasteryCount[];
}
export type CourseMetricsPage = import('../../../../shared/types/apiTypes').PageResponse<CourseMetrics>;

export interface CourseMetricRow { courseId: string; courseTitle: string; enrolments: number; completionRate: number; averageQuizScore: number | null }
export interface SkillDistributionRow { skillId: string; skillName: string; counts: Record<MasteryState, number> }
export interface AuditEntry { id: string; atLabel: string; atSort: string; actor: string; action: string; target: string }

// --- Approved CT13 & CT31 REST Contracts (Batch 7 / ADR012 / OpenAPI) ---

export interface B7CourseMetrics {
    courseId: string;
    title: string;
    publicationStatus: 'hidden' | 'published';
    activeEnrollments: number;
    completedEnrollments: number;
    leftEnrollments: number;
    joinedLearners: number;
    completedLearners: number;
    completionRatePercent: number | null;
    averageQuizScore: number | null;
    scoredLearnerQuizPairs: number;
}

export interface B7CourseMetricsPage {
    content: B7CourseMetrics[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
}

export interface B7SkillMasteryCount {
    skillId: string;
    skillName: string;
    unknown: number;
    learning: number;
    mastered: number;
    weak: number;
}

export interface B7CourseMetricsDetail extends B7CourseMetrics {
    masteryDistribution: B7SkillMasteryCount[];
}

export type AuditActionCode =
    | 'user_role_set_learner'
    | 'user_role_set_instructor'
    | 'user_role_set_admin'
    | 'user_locked'
    | 'user_unlocked'
    | 'course_hidden'
    | 'report_post_hidden'
    | 'report_lesson_hidden'
    | 'report_dismissed';

export type AuditTargetType = 'user' | 'course' | 'content_report';

export interface B7AuditLogEntry {
    id: string;
    actorId: string;
    actorDisplayName: string | null;
    action: AuditActionCode;
    targetType: AuditTargetType;
    targetReference: string;
    occurredAt: string;
}

export interface B7AuditLogPage {
    content: B7AuditLogEntry[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
}

export interface AuditLogSearchParams {
    actorId?: string;
    action?: AuditActionCode;
    targetType?: AuditTargetType;
    targetReference?: string;
    occurredFrom?: string;
    occurredTo?: string;
    page?: number;
    size?: number;
}