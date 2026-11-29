import { request } from '../../../../shared/api/httpClient';
import { ApiError, isRecord, protocolError } from '../../../../shared/types/apiTypes';
import type { MasteryState } from '../../../../shared/components/StatusPill';
import type {
    CourseLearnerResponse,
    InsightMasterySkill,
    InsightsPageResponse,
    LearnerAttemptResponse,
    LearnerMasteryMapResponse,
    OwnedAttemptResult,
    OwnedAttemptResultAnswer,
    OwnedCourseLessonTitle,
    OwnedCourseOption,
    RecommendationEntryResponse,
} from '../types/learnerInsightsTypes';

export interface InsightsRequestOptions {
    signal?: AbortSignal;
    isCurrent?: () => boolean;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const masteryStates = new Set<MasteryState>(['unknown', 'learning', 'mastered', 'weak']);
const questionKinds = new Set(['single_choice', 'multiple_choice', 'true_false']);

const integer = (value: unknown, minimum: number): value is number =>
    Number.isSafeInteger(value) && (value as number) >= minimum;
const isUuid = (v: unknown): v is string => typeof v === 'string' && uuid.test(v);
const hasStrings = (row: Record<string, unknown>, keys: string[]) =>
    keys.every((k) => typeof row[k] === 'string');

function object(value: unknown, keys: string[]): Record<string, unknown> {
    if (!isRecord(value) || Object.keys(value).length !== keys.length || !keys.every((key) => Object.hasOwn(value, key))) {
        throw protocolError();
    }
    return value;
}

function decodePage<T>(value: unknown, decodeItem: (item: unknown) => T): InsightsPageResponse<T> {
    const row = object(value, ['content', 'page', 'size', 'totalElements', 'totalPages']);
    if (!Array.isArray(row.content) || !integer(row.page, 0) || !integer(row.size, 1) || row.size > 100 || !integer(row.totalElements, 0) || !integer(row.totalPages, 0)) {
        throw protocolError();
    }
    return { content: row.content.map(decodeItem), page: row.page, size: row.size, totalElements: row.totalElements, totalPages: row.totalPages };
}

function decodeOwnedCourseSummary(value: unknown): OwnedCourseOption {
    const row = object(value, ['id', 'title', 'description', 'publicationStatus']);
    if (!isUuid(row.id) || !hasStrings(row, ['title', 'description']) || (row.publicationStatus !== 'hidden' && row.publicationStatus !== 'published')) {
        throw protocolError();
    }
    return { id: row.id, title: row.title as string, description: row.description as string, publicationStatus: row.publicationStatus };
}

function decodeOwnedCourseLessons(value: unknown): { courseTitle: string; lessons: OwnedCourseLessonTitle[] } {
    const row = object(value, ['id', 'title', 'description', 'publicationStatus', 'prerequisiteDescription', 'chapters']);
    if (typeof row.title !== 'string' || !Array.isArray(row.chapters)) throw protocolError();
    const lessons: OwnedCourseLessonTitle[] = [];
    for (const ch of row.chapters) {
        if (!isRecord(ch) || !Array.isArray(ch.lessons)) throw protocolError();
        for (const l of ch.lessons) {
            if (!isRecord(l) || typeof l.id !== 'string' || typeof l.title !== 'string') throw protocolError();
            lessons.push({ id: l.id, title: l.title });
        }
    }
    return { courseTitle: row.title, lessons };
}

function decodeCourseLearner(value: unknown): CourseLearnerResponse {
    const row = object(value, ['learnerId', 'displayName', 'membershipStatus', 'completedLessons', 'totalLessons', 'progressPercentage', 'masteryCounts', 'currentRecommendation']);
    if (
        !isUuid(row.learnerId) ||
        (row.displayName !== null && typeof row.displayName !== 'string') ||
        (row.membershipStatus !== 'active' && row.membershipStatus !== 'completed') ||
        !integer(row.completedLessons, 0) ||
        !integer(row.totalLessons, 0) ||
        !integer(row.progressPercentage, 0) ||
        row.progressPercentage > 100
    ) {
        throw protocolError();
    }
    const counts = object(row.masteryCounts, ['unknown', 'learning', 'mastered', 'weak']);
    if (!integer(counts.unknown, 0) || !integer(counts.learning, 0) || !integer(counts.mastered, 0) || !integer(counts.weak, 0)) {
        throw protocolError();
    }
    let currentRecommendation: CourseLearnerResponse['currentRecommendation'] = null;
    if (row.currentRecommendation !== null) {
        const rec = object(row.currentRecommendation, ['type', 'recommendedAt']);
        if ((rec.type !== 'continue' && rec.type !== 'remedial') || typeof rec.recommendedAt !== 'string') throw protocolError();
        currentRecommendation = { type: rec.type, recommendedAt: rec.recommendedAt };
    }
    return {
        learnerId: row.learnerId,
        displayName: row.displayName as string | null,
        membershipStatus: row.membershipStatus,
        completedLessons: row.completedLessons,
        totalLessons: row.totalLessons,
        progressPercentage: row.progressPercentage,
        masteryCounts: { unknown: counts.unknown, learning: counts.learning, mastered: counts.mastered, weak: counts.weak },
        currentRecommendation,
    };
}

function decodeRecommendationEntry(value: unknown): RecommendationEntryResponse {
    const row = object(value, ['id', 'type', 'targetLessonId', 'reason', 'recommendedAt']);
    if (!isUuid(row.id) || (row.type !== 'continue' && row.type !== 'skip' && row.type !== 'remedial') || !isUuid(row.targetLessonId) || !hasStrings(row, ['reason', 'recommendedAt'])) {
        throw protocolError();
    }
    return { id: row.id, type: row.type, targetLessonId: row.targetLessonId, reason: row.reason as string, recommendedAt: row.recommendedAt as string };
}

function decodeLearnerAttempt(value: unknown): LearnerAttemptResponse {
    const row = object(value, ['attemptId', 'quizId', 'quizTitle', 'quizKind', 'attemptNumber', 'submittedAt', 'scorePercentage']);
    if (
        !isUuid(row.attemptId) ||
        !isUuid(row.quizId) ||
        !hasStrings(row, ['quizTitle', 'submittedAt']) ||
        (row.quizKind !== 'diagnostic' && row.quizKind !== 'practice' && row.quizKind !== 'test') ||
        !integer(row.attemptNumber, 1) ||
        typeof row.scorePercentage !== 'number' ||
        row.scorePercentage < 0 ||
        row.scorePercentage > 100
    ) {
        throw protocolError();
    }
    return {
        attemptId: row.attemptId,
        quizId: row.quizId,
        quizTitle: row.quizTitle as string,
        quizKind: row.quizKind,
        attemptNumber: row.attemptNumber,
        submittedAt: row.submittedAt as string,
        scorePercentage: row.scorePercentage,
    };
}

function decodeMasterySkill(value: unknown): InsightMasterySkill {
    const row = object(value, ['id', 'name', 'description', 'state', 'prerequisiteSkillIds', 'relatedLessonIds', 'latestScore', 'latestAssessedAt']);
    if (
        !isUuid(row.id) ||
        typeof row.name !== 'string' ||
        (row.description !== null && typeof row.description !== 'string') ||
        !masteryStates.has(row.state as MasteryState) ||
        !Array.isArray(row.prerequisiteSkillIds) ||
        !Array.isArray(row.relatedLessonIds) ||
        (row.latestScore !== null && typeof row.latestScore !== 'number') ||
        (row.latestAssessedAt !== null && typeof row.latestAssessedAt !== 'string')
    ) {
        throw protocolError();
    }
    return {
        id: row.id,
        name: row.name,
        description: row.description as string | null,
        state: row.state as MasteryState,
        prerequisiteSkillIds: row.prerequisiteSkillIds as string[],
        relatedLessonIds: row.relatedLessonIds as string[],
        latestScore: row.latestScore as number | null,
        latestAssessedAt: row.latestAssessedAt as string | null,
    };
}

function decodeLearnerMasteryMap(value: unknown): LearnerMasteryMapResponse {
    const row = object(value, ['courseId', 'learnerId', 'adaptiveEnabled', 'skills']);
    if (!isUuid(row.courseId) || !isUuid(row.learnerId) || typeof row.adaptiveEnabled !== 'boolean' || !Array.isArray(row.skills)) {
        throw protocolError();
    }
    return { courseId: row.courseId, learnerId: row.learnerId, adaptiveEnabled: row.adaptiveEnabled, skills: row.skills.map(decodeMasterySkill) };
}

function decodeOwnedAttemptResult(value: unknown): OwnedAttemptResult {
    const row = object(value, ['attemptId', 'quizId', 'courseId', 'attemptNumber', 'startedAt', 'expiresAt', 'status', 'submittedAt', 'scorePercentage', 'answers']);
    if (
        !isUuid(row.attemptId) ||
        !isUuid(row.quizId) ||
        !isUuid(row.courseId) ||
        !integer(row.attemptNumber, 1) ||
        !hasStrings(row, ['startedAt', 'expiresAt', 'submittedAt']) ||
        row.status !== 'submitted' ||
        typeof row.scorePercentage !== 'number' ||
        !Array.isArray(row.answers)
    ) {
        throw protocolError();
    }
    const answers: OwnedAttemptResultAnswer[] = row.answers.map((a) => {
        const r = object(a, ['questionId', 'position', 'prompt', 'kind', 'options', 'selectedOptions', 'correct']);
        if (
            typeof r.questionId !== 'string' ||
            !integer(r.position, 1) ||
            typeof r.prompt !== 'string' ||
            typeof r.kind !== 'string' ||
            !questionKinds.has(r.kind) ||
            !Array.isArray(r.options) ||
            !Array.isArray(r.selectedOptions) ||
            typeof r.correct !== 'boolean'
        ) {
            throw protocolError();
        }
        return {
            questionId: r.questionId,
            position: r.position,
            prompt: r.prompt,
            kind: r.kind as OwnedAttemptResultAnswer['kind'],
            options: r.options as string[],
            selectedOptions: r.selectedOptions as boolean[],
            correct: r.correct,
        };
    });
    return {
        attemptId: row.attemptId,
        quizId: row.quizId,
        courseId: row.courseId,
        attemptNumber: row.attemptNumber,
        startedAt: row.startedAt as string,
        expiresAt: row.expiresAt as string,
        status: 'submitted',
        submittedAt: row.submittedAt as string,
        scorePercentage: row.scorePercentage,
        answers,
    };
}

export function listOwnedCoursesForInsights(page = 0, size = 100, options: InsightsRequestOptions = {}): Promise<InsightsPageResponse<OwnedCourseOption>> {
    return request('/instructor/courses', {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: (val) => decodePage(val, decodeOwnedCourseSummary),
        query: new URLSearchParams({ page: String(page), size: String(size) }),
    });
}

export function readOwnedCourseLessonsForInsights(courseId: string, options: InsightsRequestOptions = {}): Promise<{ courseTitle: string; lessons: OwnedCourseLessonTitle[] }> {
    return request(`/instructor/courses/${encodeURIComponent(courseId)}`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: decodeOwnedCourseLessons,
    });
}

export function listCourseLearners(courseId: string, page = 0, size = 20, options: InsightsRequestOptions = {}): Promise<InsightsPageResponse<CourseLearnerResponse>> {
    if (!integer(page, 0) || !integer(size, 1) || size > 100) {
        return Promise.reject(new ApiError('validation', 'Please check the requested page.'));
    }
    return request(`/instructor/courses/${encodeURIComponent(courseId)}/learners`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: (val) => decodePage(val, decodeCourseLearner),
        query: new URLSearchParams({ page: String(page), size: String(size) }),
    });
}

export function readCourseLearner(courseId: string, learnerId: string, options: InsightsRequestOptions = {}): Promise<CourseLearnerResponse> {
    return request(`/instructor/courses/${encodeURIComponent(courseId)}/learners/${encodeURIComponent(learnerId)}`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: decodeCourseLearner,
    });
}

export function readLearnerMasteryMap(courseId: string, learnerId: string, options: InsightsRequestOptions = {}): Promise<LearnerMasteryMapResponse> {
    return request(`/instructor/courses/${encodeURIComponent(courseId)}/learners/${encodeURIComponent(learnerId)}/mastery-map`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: decodeLearnerMasteryMap,
    });
}

export function listLearnerRecommendations(courseId: string, learnerId: string, page = 0, size = 20, options: InsightsRequestOptions = {}): Promise<InsightsPageResponse<RecommendationEntryResponse>> {
    return request(`/instructor/courses/${encodeURIComponent(courseId)}/learners/${encodeURIComponent(learnerId)}/recommendations`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: (val) => decodePage(val, decodeRecommendationEntry),
        query: new URLSearchParams({ page: String(page), size: String(size) }),
    });
}

export function listLearnerAttempts(courseId: string, learnerId: string, page = 0, size = 20, options: InsightsRequestOptions = {}): Promise<InsightsPageResponse<LearnerAttemptResponse>> {
    return request(`/instructor/courses/${encodeURIComponent(courseId)}/learners/${encodeURIComponent(learnerId)}/attempts`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: (val) => decodePage(val, decodeLearnerAttempt),
        query: new URLSearchParams({ page: String(page), size: String(size) }),
    });
}

export function readOwnedAttemptResult(courseId: string, quizId: string, attemptId: string, options: InsightsRequestOptions = {}): Promise<OwnedAttemptResult> {
    return request(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/owned-attempts/${encodeURIComponent(attemptId)}/result`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: decodeOwnedAttemptResult,
    });
}