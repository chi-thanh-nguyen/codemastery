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
