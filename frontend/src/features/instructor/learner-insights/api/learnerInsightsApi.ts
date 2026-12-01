import { request } from '../../../../shared/api/httpClient';
import { ApiError, isRecord, protocolError } from '../../../../shared/types/apiTypes';
import { listOwnedCourses } from '../../course-management/api/instructorCourseApi';
import type {
    CourseLearnerResponse, InsightMasterySkill, InsightsPageResponse, LearnerAttemptResponse,
    LearnerMasteryMapResponse, OwnedAttemptResult, OwnedAttemptResultAnswer, RecommendationEntryResponse,
} from '../types/learnerInsightsTypes';

export interface InsightsRequestOptions { signal?: AbortSignal; isCurrent?: () => boolean }
export const isInsightId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const integer = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;
const text = (v: unknown): v is string => typeof v === 'string' && /\S/.test(v);
const percentage = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-8;
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.every(isInsightId) && new Set(v.map(x => x.toLowerCase())).size === v.length;
function object(value: unknown, keys: string[]): Record<string, unknown> {
    if (!isRecord(value) || Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) throw protocolError();
    return value;
}
/** PostgreSQL/Java instants may carry sub-millisecond precision. Never normalize the wire value. */
function timestamp(value: unknown): value is string {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) || !Number.isFinite(Date.parse(value))) return false;
    return new Date(`${value.slice(0, 10)}T00:00:00Z`).toISOString().slice(0, 10) === value.slice(0, 10);
}
function instant(value: string): bigint {
    const fraction = /\.(\d+)/.exec(value)?.[1] ?? '';
    return BigInt(Date.parse(value.replace(/\.\d+/, ''))) * 1_000_000n + BigInt(fraction.padEnd(9, '0'));
}
function validateIds(...values: string[]) { if (!values.every(isInsightId)) throw new ApiError('validation', 'This insight link is invalid.'); }
function decodePage<T>(value: unknown, page: number, size: number, decode: (v: unknown) => T, identity: (v: T) => string): InsightsPageResponse<T> {
    const r = object(value, ['content', 'page', 'size', 'totalElements', 'totalPages']);
    if (!Array.isArray(r.content) || r.page !== page || r.size !== size || !integer(r.totalElements) ||
        r.totalPages !== Math.ceil(r.totalElements / size) || r.content.length !== Math.min(size, Math.max(0, r.totalElements - page * size))) throw protocolError();
    const content = r.content.map(decode);
    if (!ids(content.map(identity))) throw protocolError();
    return { content, page, size, totalElements: r.totalElements, totalPages: r.totalPages as number };
}
function paged<T>(path: string, page: number, size: number, options: InsightsRequestOptions, decode: (v: unknown) => T, identity: (v: T) => string) {
    if (!integer(page, 0, 2147483647) || !integer(size, 1, 100)) throw new ApiError('validation', 'Please check the requested page.');
    return request(path, { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        query: new URLSearchParams({ page: String(page), size: String(size) }), decode: v => decodePage(v, page, size, decode, identity) });
}
function decodeCourseLearner(value: unknown): CourseLearnerResponse {
    const r = object(value, ['learnerId', 'displayName', 'membershipStatus', 'completedLessons', 'totalLessons', 'progressPercentage', 'masteryCounts', 'currentRecommendation']);
    if (!isInsightId(r.learnerId) || (r.displayName !== null && (typeof r.displayName !== 'string' || !r.displayName.length)) ||
        !['active', 'completed'].includes(r.membershipStatus as string) || !integer(r.completedLessons) || !integer(r.totalLessons) ||
        r.completedLessons > r.totalLessons || !integer(r.progressPercentage, 0, 100) ||
        r.progressPercentage !== (r.totalLessons === 0 ? 0 : Math.floor(100 * r.completedLessons / r.totalLessons))) throw protocolError();
    const c = object(r.masteryCounts, ['unknown', 'learning', 'mastered', 'weak']);
    if (!Object.values(c).every(v => integer(v))) throw protocolError();
    if (r.currentRecommendation !== null) {
        const marker = object(r.currentRecommendation, ['type', 'recommendedAt']);
        if (!['continue', 'remedial'].includes(marker.type as string) || !timestamp(marker.recommendedAt)) throw protocolError();
    }
    return r as unknown as CourseLearnerResponse;
}
function decodeRecommendation(value: unknown): RecommendationEntryResponse {
    const r = object(value, ['id', 'type', 'targetLessonId', 'reason', 'recommendedAt']);
    if (!isInsightId(r.id) || !['continue', 'skip', 'remedial'].includes(r.type as string) || !isInsightId(r.targetLessonId) || !text(r.reason) || !timestamp(r.recommendedAt)) throw protocolError();
    return r as unknown as RecommendationEntryResponse;
}
function decodeAttempt(value: unknown): LearnerAttemptResponse {
    const r = object(value, ['attemptId', 'quizId', 'quizTitle', 'quizKind', 'attemptNumber', 'submittedAt', 'scorePercentage']);
    if (!isInsightId(r.attemptId) || !isInsightId(r.quizId) || typeof r.quizTitle !== 'string' || !r.quizTitle.length || !['diagnostic', 'practice', 'test'].includes(r.quizKind as string) ||
        !integer(r.attemptNumber, 1, 2147483647) || !timestamp(r.submittedAt) || !percentage(r.scorePercentage)) throw protocolError();
    return r as unknown as LearnerAttemptResponse;
}
function decodeMap(value: unknown, courseId: string, learnerId: string): LearnerMasteryMapResponse {
    const r = object(value, ['courseId', 'learnerId', 'adaptiveEnabled', 'skills']);
    if (!isInsightId(r.courseId) || !same(r.courseId, courseId) || !isInsightId(r.learnerId) || !same(r.learnerId, learnerId) || typeof r.adaptiveEnabled !== 'boolean' || !Array.isArray(r.skills)) throw protocolError();
    const skills = r.skills.map((v): InsightMasterySkill => {
        const s = object(v, ['id', 'name', 'description', 'state', 'prerequisiteSkillIds', 'relatedLessonIds', 'latestScore', 'latestAssessedAt']);
        if (!isInsightId(s.id) || typeof s.name !== 'string' || !s.name.length || (s.description !== null && (typeof s.description !== 'string' || !s.description.length)) ||
            !['unknown', 'learning', 'mastered', 'weak'].includes(s.state as string) || !ids(s.prerequisiteSkillIds) || !ids(s.relatedLessonIds) ||
            (s.latestScore !== null && !percentage(s.latestScore)) || (s.latestAssessedAt !== null && !timestamp(s.latestAssessedAt)) ||
            (s.latestScore === null) !== (s.latestAssessedAt === null)) throw protocolError();
        return s as unknown as InsightMasterySkill;
    });
    if (!ids(skills.map(s => s.id))) throw protocolError();
    const byId = new Map(skills.map(s => [s.id.toLowerCase(), s]));
    // Iterative topological validation avoids recursion limits on large legitimate graphs.
    const pending = new Map(skills.map(s => [s.id.toLowerCase(), s.prerequisiteSkillIds.length]));
    const dependents = new Map<string, string[]>();
    for (const s of skills) for (const p of s.prerequisiteSkillIds) {
        const key = p.toLowerCase();
        if (!byId.has(key)) throw protocolError();
        const list = dependents.get(key) ?? [];
        if (!dependents.has(key)) dependents.set(key, list);
        list.push(s.id.toLowerCase());
    }
    const ready = [...pending].filter(([, count]) => count === 0).map(([key]) => key);
    for (let i = 0; i < ready.length; i++) for (const next of dependents.get(ready[i]) ?? []) {
        const count = pending.get(next)! - 1; pending.set(next, count); if (!count) ready.push(next);
    }
    if (ready.length !== skills.length) throw protocolError();
    return { courseId: r.courseId, learnerId: r.learnerId, adaptiveEnabled: r.adaptiveEnabled, skills };
}
function decodeResult(value: unknown, courseId: string, quizId: string, attemptId: string): OwnedAttemptResult {
    const r = object(value, ['attemptId', 'quizId', 'courseId', 'attemptNumber', 'startedAt', 'expiresAt', 'status', 'submittedAt', 'scorePercentage', 'answers']);
    if (!isInsightId(r.attemptId) || !same(r.attemptId, attemptId) || !isInsightId(r.quizId) || !same(r.quizId, quizId) || !isInsightId(r.courseId) || !same(r.courseId, courseId) ||
        !integer(r.attemptNumber, 1, 2147483647) || !timestamp(r.startedAt) || !timestamp(r.expiresAt) || !timestamp(r.submittedAt) ||
        instant(r.expiresAt) <= instant(r.startedAt) || instant(r.submittedAt) < instant(r.startedAt) || instant(r.submittedAt) > instant(r.expiresAt) ||
        r.status !== 'submitted' || !percentage(r.scorePercentage) || !Array.isArray(r.answers) || !r.answers.length) throw protocolError();
    const answers = r.answers.map((value): OwnedAttemptResultAnswer => {
        const a = object(value, ['questionId', 'position', 'prompt', 'kind', 'options', 'selectedOptions', 'correct']);
        if (!isInsightId(a.questionId) || !integer(a.position, 1, 2147483647) || !text(a.prompt) || !['single_choice', 'multiple_choice', 'true_false'].includes(a.kind as string) ||
            !Array.isArray(a.options) || a.options.length < 2 || !a.options.every(text) || !Array.isArray(a.selectedOptions) || a.selectedOptions.length !== a.options.length ||
            !a.selectedOptions.every(x => typeof x === 'boolean') || (a.kind !== 'multiple_choice' && a.selectedOptions.filter(Boolean).length > 1) ||
            (a.kind === 'true_false' && (a.options.length !== 2 || a.options[0] !== 'True' || a.options[1] !== 'False')) ||
            typeof a.correct !== 'boolean' || (a.correct && !a.selectedOptions.some(Boolean))) throw protocolError();
        return a as unknown as OwnedAttemptResultAnswer;
    });
    if (!ids(answers.map(a => a.questionId)) || answers.some((a, i) => i > 0 && a.position <= answers[i - 1].position) ||
        r.scorePercentage !== Math.round(answers.filter(a => a.correct).length * 10000 / answers.length) / 100) throw protocolError();
    return { ...r, answers } as unknown as OwnedAttemptResult;
}
const base = (course: string, learner?: string) => `/instructor/courses/${encodeURIComponent(course)}/learners${learner ? `/${encodeURIComponent(learner)}` : ''}`;

/** Reuse FE14's public Instructor client within the Instructor feature; the route owns Course composition. */
export const listOwnedCoursesForInsights = listOwnedCourses;
export function listCourseLearners(courseId: string, page = 0, size = 20, options: InsightsRequestOptions = {}) {
    validateIds(courseId);
    return paged(base(courseId), page, size, options, decodeCourseLearner, l => l.learnerId);
}
export function readCourseLearner(courseId: string, learnerId: string, options: InsightsRequestOptions = {}): Promise<CourseLearnerResponse> {
    validateIds(courseId, learnerId);
    return request(base(courseId, learnerId), { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: v => {
        const row = decodeCourseLearner(v); if (!same(row.learnerId, learnerId)) throw protocolError(); return row;
    } });
}
export function readLearnerMasteryMap(courseId: string, learnerId: string, options: InsightsRequestOptions = {}): Promise<LearnerMasteryMapResponse> {
    validateIds(courseId, learnerId);
    return request(`${base(courseId, learnerId)}/mastery-map`, { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: v => decodeMap(v, courseId, learnerId) });
}
export async function listLearnerRecommendations(courseId: string, learnerId: string, page = 0, size = 20, options: InsightsRequestOptions = {}) {
    validateIds(courseId, learnerId);
    const result = await paged(`${base(courseId, learnerId)}/recommendations`, page, size, options, decodeRecommendation, r => r.id);
    const compare = (a: RecommendationEntryResponse, b: RecommendationEntryResponse) => {
        const time = instant(a.recommendedAt) - instant(b.recommendedAt);
        if (time !== 0n) return time > 0n ? -1 : 1;
        return Number(a.type === 'skip') - Number(b.type === 'skip') || a.targetLessonId.toLowerCase().localeCompare(b.targetLessonId.toLowerCase()) || a.id.toLowerCase().localeCompare(b.id.toLowerCase());
    };
    if (result.content.some((r, i) => i > 0 && compare(result.content[i - 1], r) > 0)) throw protocolError();
    return result;
}
export async function listLearnerAttempts(courseId: string, learnerId: string, page = 0, size = 20, options: InsightsRequestOptions = {}) {
    validateIds(courseId, learnerId);
    const result = await paged(`${base(courseId, learnerId)}/attempts`, page, size, options, decodeAttempt, a => a.attemptId);
    if (result.content.some((a, i) => i > 0 && (instant(result.content[i - 1].submittedAt) < instant(a.submittedAt) ||
        instant(result.content[i - 1].submittedAt) === instant(a.submittedAt) && result.content[i - 1].attemptId.toLowerCase() > a.attemptId.toLowerCase()))) throw protocolError();
    return result;
}
export function readOwnedAttemptResult(courseId: string, quizId: string, attemptId: string, options: InsightsRequestOptions = {}): Promise<OwnedAttemptResult> {
    validateIds(courseId, quizId, attemptId);
    return request(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/owned-attempts/${encodeURIComponent(attemptId)}/result`, {
        ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: v => decodeResult(v, courseId, quizId, attemptId),
    });
}
