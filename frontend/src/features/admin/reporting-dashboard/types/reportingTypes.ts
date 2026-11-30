/*
 * Presentation view models for Administrator reporting and audit (S23–S24). NOT API
 * contracts: reporting definitions and read operations, audit actions (CT12/CT31)
 * are DEFERRED. Metric definitions must come from the reporting contract.
 */
import type { MasteryState } from '../../../../shared/components/StatusPill';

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