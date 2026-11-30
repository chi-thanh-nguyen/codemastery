/** CT22 membership, progress/resume and CT21 learner content contracts. */
export type MembershipStatus = 'active' | 'completed' | 'left';
export type MembershipFilter = MembershipStatus | 'joined' | 'all';
export interface CourseMembership { courseId: string; status: MembershipStatus | 'none' }
export interface MembershipCourse {
    id: string;
    title: string;
    description: string;
    instructorId: string;
    instructorDisplayName: string | null;
    status: MembershipStatus;
}
export interface MembershipPage { content: MembershipCourse[]; page: number; size: number; totalElements: number; totalPages: number }

/** Presentation models remain separate from the runtime-decoded wire contracts below. */
/** Mirrors LessonProgress: completion flag plus mastery-skip flag (skip implies completion). */
export type LessonProgressState = 'not-started' | 'completed' | 'mastered-skip';
/** Adaptive guidance shown on a lesson; never reorders or locks the canonical path. */
export type LessonAdaptiveMarker = 'recommended' | 'skippable' | 'remedial' | 'prerequisite-gap';
export interface SkillTagView { id: string; name: string; state: 'unknown' | 'learning' | 'mastered' | 'weak' }
export interface OutlineLessonView {
    id: string;
    title: string;
    position: number;
    summary?: string;
    progress: LessonProgressState;
    isResume?: boolean;
    markers?: LessonAdaptiveMarker[];
    skills?: SkillTagView[];
}
export interface OutlineChapterView { id: string; title: string; position: number; lessons: OutlineLessonView[] }
export interface CourseProgressView { completed: number; total: number; percent: number }

export type LessonBlock =
    | { kind: 'paragraph'; text: string }
    | { kind: 'heading'; text: string }
    | { kind: 'list'; items: string[] }
    | { kind: 'code'; code: string; caption?: string }
    | { kind: 'note'; text: string };
export type LessonMaterialView =
    | { id: string; kind: 'file'; name: string; description: string }
    | { id: string; kind: 'external_video'; title: string; url: string };

export interface LessonProgressEntry {
    lessonId: string;
    completed: boolean;
    masterySkipped: boolean;
}

export interface CourseProgressSummary {
    courseId: string;
    title: string;
    membershipStatus: 'active' | 'completed';
    completedLessons: number;
    totalLessons: number;
    progressPercentage: number;
    isComplete: boolean;
    nextLessonId: string | null;
}

export interface CourseProgress extends CourseProgressSummary {
    lessons: LessonProgressEntry[];
}

export interface CourseProgressPage {
    content: CourseProgressSummary[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
}

export interface CourseResume {
    courseId: string;
    resumeLessonId: string | null;
    nextLessonId: string | null;
}

export interface LearnerResumePosition {
    courseId: string;
    lessonId: string;
    lastVisitedAt: string;
}

export interface LearnerResume {
    position: LearnerResumePosition | null;
}

export interface TextMaterial {
    id: string;
    title: string;
    publicationStatus: 'hidden' | 'published';
    materialType: 'text';
    textContent: string;
}

export interface VideoMaterial {
    id: string;
    title: string;
    publicationStatus: 'hidden' | 'published';
    materialType: 'external_video';
    externalVideoUrl: string;
}

export interface FileMaterialMetadata {
    id: string;
    title: string;
    publicationStatus: 'hidden' | 'published';
    materialType: 'file';
}

export type RelationalMaterial = TextMaterial | VideoMaterial | FileMaterialMetadata;

export interface LearnerLesson {
    id: string;
    courseId: string;
    chapterId: string;
    title: string;
    contentMarkdown: string | null;
    materials: RelationalMaterial[];
}

export interface LearningSyllabusLesson {
    id: string;
    title: string;
    position: number;
}

export interface LearningSyllabusChapter {
    id: string;
    title: string;
    position: number;
    lessons: LearningSyllabusLesson[];
}

export interface LearningCourseStructure {
    id: string;
    title: string;
    description: string;
    instructorId: string;
    instructorDisplayName: string | null;
    prerequisiteDescription: string | null;
    syllabus: LearningSyllabusChapter[];
}
/** Route-composed, decoded read projection; no adaptive decision is calculated here. */
export interface LearningProjection {
    adaptiveEnabled: boolean;
    skills: (SkillTagView & { relatedLessonIds: string[] })[];
    lessons: { lessonId: string; unmasteredPrerequisiteSkillIds: string[] }[];
}

// --- Approved CT25 / CT07 / CT33 Guidance & Practice Contracts (FE09) ---

export interface CurrentRecommendation {
    type: 'continue' | 'remedial';
    targetLessonId: string;
    reason: string;
    recommendedAt: string;
    targetCompleted: boolean;
}

export interface AdaptiveGuidance {
    courseId: string;
    adaptiveEnabled: boolean;
    placementOffered: boolean;
    placementQuizId: string | null;
    currentRecommendation: CurrentRecommendation | null;
    lessons: { lessonId: string; unmasteredPrerequisiteSkillIds: string[] }[];
}

export interface RecommendedPractice {
    quizId: string;
    quizTitle: string;
    difficulty: 'easy' | 'medium' | 'hard';
    targetDifficulty: 'easy' | 'medium' | 'hard';
    fallback: boolean;
    skillId: string;
    skillName: string;
    skillState: 'unknown' | 'learning' | 'mastered' | 'weak';
    reason: string;
}

export interface PracticeRecommendationResponse {
    courseId: string;
    lessonId: string;
    adaptiveEnabled: boolean;
    recommendation: RecommendedPractice | null;
}