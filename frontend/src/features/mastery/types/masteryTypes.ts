/** Presentation view models; CT33 wire contracts are declared separately below. */
import type { MasteryState, RecommendationType } from '../../../shared/components/StatusPill';

export type LessonProgressLabel = 'Not started' | 'Completed' | 'Mastered';

export interface SkillLessonView {
  id: string;
  title: string;
  progress: LessonProgressLabel;
  recommended?: boolean;
}

export interface SkillView {
  id: string;
  name: string;
  description?: string;
  state: MasteryState;
  prerequisiteIds: string[];
  latestScore?: number | null;
  latestAssessedAtLabel?: string;
  updated?: boolean;
  relatedLessons: SkillLessonView[];
}

export interface RecommendationView {
  id: string;
  type: RecommendationType;
  targetLessonId: string;
  targetLessonTitle: string;
  reason: string;
  createdAtLabel: string;
  targetCompleted?: boolean;
  skillId?: string;
}

/** CT33 wire contracts from main (ADR011 §§13–15); presentation models above remain separate. */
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

// --- FE12 Mastery Map CT33 Contracts ---

export interface B6MasterySkill {
  id: string;
  name: string;
  description: string | null;
  state: MasteryState;
  prerequisiteSkillIds: string[];
  relatedLessonIds: string[];
  latestScore: number | null;
  latestAssessedAt: string | null;
}

export interface B6MasteryMap {
  courseId: string;
  learnerId: string;
  adaptiveEnabled: boolean;
  skills: B6MasterySkill[];
}

export interface B6CurrentRecommendation {
  type: 'continue' | 'remedial';
  targetLessonId: string;
  reason: string;
  recommendedAt: string;
  targetCompleted: boolean;
}

export interface B6LessonGuidance {
  lessonId: string;
  unmasteredPrerequisiteSkillIds: string[];
}

export interface B6AdaptiveGuidance {
  courseId: string;
  adaptiveEnabled: boolean;
  placementOffered: boolean;
  placementQuizId: string | null;
  currentRecommendation: B6CurrentRecommendation | null;
  lessons: B6LessonGuidance[];
}

export interface MasteryLessonTitleEntry {
  id: string;
  title: string;
}

export interface MasteryLessonProgressStatus {
  lessonId: string;
  completed: boolean;
  masterySkipped: boolean;
}