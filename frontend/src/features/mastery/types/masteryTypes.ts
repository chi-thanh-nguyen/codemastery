/** Presentation view models; CT33 wire contracts are declared separately below. */
import type { MasteryState, RecommendationType } from '../../../shared/components/StatusPill';

export type LessonProgressLabel = 'Not started' | 'Completed' | 'Mastered';

export interface SkillLessonView { id: string; title: string; progress: LessonProgressLabel }

export interface SkillView {
    id: string;
    name: string;
    description?: string;
    /** One of the four approved states; missing learner data is shown as Unknown. */
    state: MasteryState;
    prerequisiteIds: string[];
    /** Latest quiz score for this skill (0–100), when the owning contract provides one. */
    latestScore?: number | null;
    relatedLessons: SkillLessonView[];
}

export interface RecommendationView {
    id: string;
    type: RecommendationType;
    targetLessonId: string;
    targetLessonTitle: string;
    /** Human-readable reason supplied by the backend, displayed verbatim. */
    reason: string;
    /** Display label of the recommendation time (caller-formatted). */
    createdAtLabel: string;
    skillId?: string;
}

/** CT33 wire contracts (ADR011 §§13–15); presentation models above remain separate. */
export type MasteryStateCode = 'unknown' | 'learning' | 'mastered' | 'weak';
export interface MasterySkillResponse {
    id: string;
    name: string;
    description: string | null;
    state: MasteryStateCode;
    prerequisiteSkillIds: string[];
    relatedLessonIds: string[];
    latestScore: number | null;
    latestAssessedAt: string | null;
}
export interface MasteryMapResponse {
    courseId: string;
    learnerId: string;
    adaptiveEnabled: boolean;
    skills: MasterySkillResponse[];
}
export interface CurrentRecommendationResponse {
    type: 'continue' | 'remedial';
    targetLessonId: string;
    reason: string;
    recommendedAt: string;
    targetCompleted: boolean;
}
export interface AdaptiveGuidanceResponse {
    courseId: string;
    adaptiveEnabled: boolean;
    placementOffered: boolean;
    placementQuizId: string | null;
    currentRecommendation: CurrentRecommendationResponse | null;
    lessons: { lessonId: string; unmasteredPrerequisiteSkillIds: string[] }[];
}
export interface MyRecommendationResponse {
    courseId: string;
    courseTitle: string;
    recommendation: CurrentRecommendationResponse | null;
    targetLessonTitle: string | null;
}
export interface Ct33Page<T> {
    content: T[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
}
