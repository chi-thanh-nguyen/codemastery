/** Presentation view models; CT33 wire contracts are declared separately below. */
import type { OwnedCourseSummary } from '../../course-management/api/instructorCourseApi';
import type { MasteryState, RecommendationType } from '../../../../shared/components/StatusPill';

export interface LearnerRow {
    id: string;
    name: string;
    courseTitle: string;
    membershipStatus?: 'active' | 'completed';
    progress: { completed: number; total: number; percent: number };
    /** Historical preview fixture field; never rendered as a list column. */
    latestScore?: number | null;
    mastery: Record<MasteryState, number>;
    lastRecommendation?: { type: RecommendationType; atLabel: string };
}

export interface RecommendationLogRow { id: string; atLabel: string; type: RecommendationType; targetLesson: string; reason: string }
export interface ResultRow { id: string; quizId?: string; title: string; kindLabel: string; attempt: number; submittedAtLabel: string; score: number }

/** CT33 wire contracts (ADR011 §§12–15); runtime-decoded by the FE19 client. */
export interface CourseLearnerResponse {
    learnerId: string;
    displayName: string | null;
    membershipStatus: 'active' | 'completed';
    completedLessons: number;
    totalLessons: number;
    progressPercentage: number;
    masteryCounts: { unknown: number; learning: number; mastered: number; weak: number };
    currentRecommendation: { type: 'continue' | 'remedial'; recommendedAt: string } | null;
}

export interface RecommendationEntryResponse {
    id: string;
    type: 'continue' | 'skip' | 'remedial';
    targetLessonId: string;
    reason: string;
    recommendedAt: string;
}

export interface LearnerAttemptResponse {
    attemptId: string;
    quizId: string;
    quizTitle: string;
    quizKind: 'diagnostic' | 'practice' | 'test';
    attemptNumber: number;
    submittedAt: string;
    scorePercentage: number;
}

export interface InsightsPageResponse<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number }
export type OwnedCourseOption = OwnedCourseSummary;

export interface InsightMasterySkill {
    id: string; name: string; description: string | null; state: MasteryState;
    prerequisiteSkillIds: string[]; relatedLessonIds: string[];
    latestScore: number | null; latestAssessedAt: string | null;
}
export interface LearnerMasteryMapResponse { courseId: string; learnerId: string; adaptiveEnabled: boolean; skills: InsightMasterySkill[] }

export interface OwnedAttemptResultAnswer {
    questionId: string; position: number; prompt: string;
    kind: 'single_choice' | 'multiple_choice' | 'true_false';
    options: string[]; selectedOptions: boolean[]; correct: boolean;
}
export interface OwnedAttemptResult {
    attemptId: string; quizId: string; courseId: string; attemptNumber: number;
    startedAt: string; expiresAt: string; status: 'submitted'; submittedAt: string;
    scorePercentage: number; answers: OwnedAttemptResultAnswer[];
}
