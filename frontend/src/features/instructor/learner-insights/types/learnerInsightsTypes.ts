/** Presentation view models; CT33 wire contracts are declared separately below. */
import type { MasteryState, RecommendationType } from '../../../../shared/components/StatusPill';

export interface LearnerRow { id: string; name: string; courseTitle: string; progress: { completed: number; total: number; percent: number }; latestScore: number | null; mastery: Record<MasteryState, number>; lastRecommendation?: { type: RecommendationType; atLabel: string } }
export interface RecommendationLogRow { id: string; atLabel: string; type: RecommendationType; targetLesson: string; reason: string }
export interface ResultRow { id: string; title: string; kindLabel: string; attempt: number; submittedAtLabel: string; score: number }

/** CT33 wire contracts (ADR011 §§12–15); no production screen activation implied. */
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
