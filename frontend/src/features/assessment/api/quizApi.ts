import { request } from '../../../shared/api/httpClient';
import { ApiError, decodeResourceActivity, fixedPageQuery, isRecord, protocolError, UP_NEXT_PAGE_SIZE } from '../../../shared/types/apiTypes';
import type { PagedReadOptions } from '../../../shared/types/apiTypes';
import type {
    B3AnswersWrite,
    B3Attempt,
    B3AttemptHistory,
    B3AttemptQuestion,
    B3AttemptRead,
    B3AttemptResult,
    B3AttemptResultAnswer,
    B3AttemptSummary,
    B3QuizSummary,
    B3QuizSummaryPage,
    QuestionKind,
    QuizKind,
} from '../types/assessmentTypes';

export interface QuizRequestOptions {
    signal?: AbortSignal;
    isCurrent?: () => boolean;
}

export const validQuizId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const nonnegative = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const questionKinds = new Set<QuestionKind>(['single_choice', 'multiple_choice', 'true_false']);
const quizKinds = new Set<QuizKind>(['diagnostic', 'practice', 'test']);

const integer = (value: unknown, minimum: number): value is number =>
    Number.isSafeInteger(value) && (value as number) >= minimum && (value as number) <= 2147483647;

function object(value: unknown, keys: string[]): Record<string, unknown> {
    if (!isRecord(value) || Object.keys(value).length !== keys.length || !keys.every((key) => Object.hasOwn(value, key))) {
        throw protocolError();
    }
    return value;
}

function decodeAttemptQuestion(value: unknown): B3AttemptQuestion {
    const row = object(value, ['questionId', 'position', 'prompt', 'kind', 'options', 'selectedOptions']);
    if (
        typeof row.questionId !== 'string' || !uuid.test(row.questionId) ||
        !integer(row.position, 1) || typeof row.prompt !== 'string' || !row.prompt.trim() ||
        typeof row.kind !== 'string' || !questionKinds.has(row.kind as QuestionKind) ||
        !Array.isArray(row.options) || row.options.length < 2 || !row.options.every((o) => typeof o === 'string' && !!o.trim()) ||
        !Array.isArray(row.selectedOptions) || row.selectedOptions.length !== row.options.length || !row.selectedOptions.every((s) => typeof s === 'boolean') || !validMask(row.kind, row.options, row.selectedOptions)
    ) {
        throw protocolError();
    }
    return {
        questionId: row.questionId,
        position: row.position,
        prompt: row.prompt,
        kind: row.kind as QuestionKind,
        options: row.options as string[],
        selectedOptions: row.selectedOptions as boolean[],
    };
}

function decodeAttempt(value: unknown): B3Attempt {
    const row = object(value, ['attemptId', 'quizId', 'courseId', 'attemptNumber', 'startedAt', 'expiresAt', 'status', 'questions']);
    if (
        typeof row.attemptId !== 'string' || !uuid.test(row.attemptId) ||
        typeof row.quizId !== 'string' || !uuid.test(row.quizId) ||
        typeof row.courseId !== 'string' || !uuid.test(row.courseId) ||
        !integer(row.attemptNumber, 1) || !timestamp(row.startedAt) || !timestamp(row.expiresAt) || instant(row.expiresAt) <= instant(row.startedAt) ||
        (row.status !== 'active' && row.status !== 'overdue') || !Array.isArray(row.questions) || row.questions.length < 1
    ) {
        throw protocolError();
    }
    return {
        attemptId: row.attemptId,
        quizId: row.quizId,
        courseId: row.courseId,
        attemptNumber: row.attemptNumber,
        startedAt: row.startedAt,
        expiresAt: row.expiresAt,
        status: row.status,
        questions: ordered(row.questions.map(decodeAttemptQuestion)),
    };
}

function decodeResultAnswer(value: unknown): B3AttemptResultAnswer {
    const row = object(value, ['questionId', 'position', 'prompt', 'kind', 'options', 'selectedOptions', 'correct']);
    if (
        typeof row.questionId !== 'string' || !uuid.test(row.questionId) ||
        !integer(row.position, 1) || typeof row.prompt !== 'string' || !row.prompt.trim() ||
        typeof row.kind !== 'string' || !questionKinds.has(row.kind as QuestionKind) ||
        !Array.isArray(row.options) || row.options.length < 2 || !row.options.every((o) => typeof o === 'string' && !!o.trim()) ||
        !Array.isArray(row.selectedOptions) || row.selectedOptions.length !== row.options.length || !row.selectedOptions.every((s) => typeof s === 'boolean') || !validMask(row.kind, row.options, row.selectedOptions) ||
        typeof row.correct !== 'boolean' || row.correct && !row.selectedOptions.some(Boolean)
    ) {
        throw protocolError();
    }
    return {
        questionId: row.questionId,
        position: row.position,
        prompt: row.prompt,
        kind: row.kind as QuestionKind,
        options: row.options as string[],
        selectedOptions: row.selectedOptions as boolean[],
        correct: row.correct,
    };
}

function decodeAttemptResult(value: unknown): B3AttemptResult {
    const row = object(value, ['attemptId', 'quizId', 'courseId', 'attemptNumber', 'startedAt', 'expiresAt', 'status', 'submittedAt', 'scorePercentage', 'answers']);
    if (
        typeof row.attemptId !== 'string' || !uuid.test(row.attemptId) ||
        typeof row.quizId !== 'string' || !uuid.test(row.quizId) ||
        typeof row.courseId !== 'string' || !uuid.test(row.courseId) ||
        !integer(row.attemptNumber, 1) || !timestamp(row.startedAt) || !timestamp(row.expiresAt) || instant(row.expiresAt) <= instant(row.startedAt) ||
        row.status !== 'submitted' || !timestamp(row.submittedAt) ||
        typeof row.scorePercentage !== 'number' || !Number.isFinite(row.scorePercentage) || row.scorePercentage < 0 || row.scorePercentage > 100 ||
        instant(row.submittedAt as string) < instant(row.startedAt as string) || instant(row.submittedAt as string) > instant(row.expiresAt as string) || !Array.isArray(row.answers) || row.answers.length < 1
    ) {
        throw protocolError();
    }
    const answers = ordered(row.answers.map(decodeResultAnswer));
    if (row.scorePercentage !== Math.round(answers.filter(a => a.correct).length * 10000 / answers.length) / 100) throw protocolError();
    return {
        attemptId: row.attemptId,
        quizId: row.quizId,
        courseId: row.courseId,
        attemptNumber: row.attemptNumber,
        startedAt: row.startedAt,
        expiresAt: row.expiresAt,
        status: 'submitted',
        submittedAt: row.submittedAt,
        scorePercentage: row.scorePercentage,
        answers,
    };
}

function decodeAttemptRead(value: unknown): B3AttemptRead {
    if (!isRecord(value) || typeof value.status !== 'string') throw protocolError();
    if (value.status === 'submitted') return decodeAttemptResult(value);
    return decodeAttempt(value);
}

function decodeAttemptSummary(value: unknown): B3AttemptSummary {
    const row = object(value, ['attemptId', 'quizId', 'courseId', 'attemptNumber', 'startedAt', 'expiresAt', 'status', 'submittedAt', 'scorePercentage']);
    if (
        typeof row.attemptId !== 'string' || !uuid.test(row.attemptId) ||
        typeof row.quizId !== 'string' || !uuid.test(row.quizId) ||
        typeof row.courseId !== 'string' || !uuid.test(row.courseId) ||
        !integer(row.attemptNumber, 1) || !timestamp(row.startedAt) || !timestamp(row.expiresAt) || instant(row.expiresAt) <= instant(row.startedAt) ||
        (row.status !== 'active' && row.status !== 'overdue' && row.status !== 'submitted') ||
        (row.submittedAt !== null && !timestamp(row.submittedAt)) ||
        (row.scorePercentage !== null && (typeof row.scorePercentage !== 'number' || !Number.isFinite(row.scorePercentage) || row.scorePercentage < 0 || row.scorePercentage > 100))
    ) {
        throw protocolError();
    }
    if (row.status === 'submitted' ? row.submittedAt === null || row.scorePercentage === null || instant(row.submittedAt as string) < instant(row.startedAt as string) || instant(row.submittedAt as string) > instant(row.expiresAt as string) : row.submittedAt !== null || row.scorePercentage !== null) throw protocolError();
    return {
        attemptId: row.attemptId,
        quizId: row.quizId,
        courseId: row.courseId,
        attemptNumber: row.attemptNumber,
        startedAt: row.startedAt,
        expiresAt: row.expiresAt,
        status: row.status,
        submittedAt: row.submittedAt as string | null,
        scorePercentage: row.scorePercentage as number | null,
    };
}

function decodeAttemptHistory(value: unknown): B3AttemptHistory {
    const row = object(value, ['content', 'page', 'size', 'totalElements', 'totalPages']);
    if (!Array.isArray(row.content) || !integer(row.page, 0) || !integer(row.size, 1) || row.size > 100 || !nonnegative(row.totalElements) || !integer(row.totalPages, 0)) {
        throw protocolError();
    }
    return {
        content: row.content.map(decodeAttemptSummary),
        page: row.page,
        size: row.size,
        totalElements: row.totalElements,
        totalPages: row.totalPages,
    };
}

export function listLearnerQuizzes(courseId: string, page = 0, size = 20, options: QuizRequestOptions = {}): Promise<B3QuizSummaryPage> {
    if (!validQuizId(courseId) || !nonnegative(page) || page > 2147483647 || !nonnegative(size) || size < 1 || size > 100) throw new ApiError('validation', 'Invalid quiz list link.');
    return request(`/courses/${encodeURIComponent(courseId)}/quizzes`, { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        query: new URLSearchParams({ page: String(page), size: String(size) }), decode: v => {
            const r = object(v, ['content', 'page', 'size', 'totalElements', 'totalPages']);
            if (!Array.isArray(r.content) || r.page !== page || r.size !== size || !nonnegative(r.totalElements) || !nonnegative(r.totalPages)
                || r.totalPages !== Math.ceil(r.totalElements / size) || r.content.length !== Math.min(size, Math.max(0, r.totalElements - page * size))) throw protocolError();
            const content = r.content.map(value => {
                const q = object(value, ['id', 'courseId', 'title', 'kind', 'timeLimitSeconds', 'published', 'questionCount']);
                if (!validQuizId(q.id) || !validQuizId(q.courseId) || q.courseId.toLowerCase() !== courseId.toLowerCase() || typeof q.title !== 'string' || !/\S/.test(q.title)
                    || !['diagnostic', 'practice', 'test'].includes(q.kind as string) || !nonnegative(q.timeLimitSeconds) || q.timeLimitSeconds < 1 || q.timeLimitSeconds > 2147483647
                    || q.published !== true || !nonnegative(q.questionCount) || q.questionCount > 2147483647) throw protocolError();
                return { ...q } as unknown as B3QuizSummary;
            });
            if (new Set(content.map(r => r.id.toLowerCase())).size !== content.length) throw protocolError();
            return { content, page, size, totalElements: r.totalElements, totalPages: r.totalPages };
        } });
}

export function listAttemptHistory(courseId: string, quizId: string, page = 0, size = 20, options: QuizRequestOptions = {}): Promise<B3AttemptHistory> {
    if (!validQuizId(courseId) || !validQuizId(quizId) || !integer(page, 0) || !integer(size, 1) || size > 100) {
        return Promise.reject(new ApiError('validation', 'Please check the requested page.'));
    }
    return request(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempts`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: value => { const r = decodeAttemptHistory(value); validatePage(r, page, size); r.content.forEach(a => identity(a, courseId, quizId)); if (new Set(r.content.map(a => a.attemptId.toLowerCase())).size !== r.content.length || r.content.some((a, i) => i > 0 && a.attemptNumber >= r.content[i-1].attemptNumber)) throw protocolError(); return r; },
        query: new URLSearchParams({ page: String(page), size: String(size) }),
    });
}

export async function startQuizAttempt(courseId: string, quizId: string, options: QuizRequestOptions = {}): Promise<B3Attempt & { startStatus: 200 | 201 }> {
    validateIds(courseId, quizId);
    const response = await request(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempts`, {
        ...options, method: 'POST', auth: 'authenticated', expectedStatus: [200, 201], responseMode: 'json-with-status',
        decode: value => { const a = decodeAttempt(value); identity(a, courseId, quizId); if (a.status !== 'active') throw protocolError(); return a; },
    });
    return { ...response.body, startStatus: response.status as 200 | 201 };
}

export function readQuizAttempt(courseId: string, quizId: string, attemptId: string, options: QuizRequestOptions = {}): Promise<B3AttemptRead> {
    validateIds(courseId, quizId, attemptId);
    return request(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempts/${encodeURIComponent(attemptId)}`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: value => { const a = decodeAttemptRead(value); identity(a, courseId, quizId, attemptId); return a; },
    });
}

export function saveQuizAnswers(courseId: string, quizId: string, attemptId: string, payload: B3AnswersWrite, options: QuizRequestOptions = {}): Promise<B3Attempt> {
    validateIds(courseId, quizId, attemptId);
    validatePayload(payload);
    return request(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempts/${encodeURIComponent(attemptId)}/answers`, {
        ...options,
        method: 'PUT',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: value => { const a = decodeAttempt(value); identity(a, courseId, quizId, attemptId); if (a.status !== 'active' || !sameSelections(a.questions, payload)) throw protocolError(); return a; },
        body: payload,
    });
}

export function submitQuizAttempt(courseId: string, quizId: string, attemptId: string, payload: B3AnswersWrite, options: QuizRequestOptions = {}): Promise<B3AttemptResult> {
    validateIds(courseId, quizId, attemptId);
    validatePayload(payload);
    return request(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempts/${encodeURIComponent(attemptId)}/submission`, {
        ...options,
        method: 'POST',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: value => { const a = decodeAttemptResult(value); identity(a, courseId, quizId, attemptId); return a; },
        body: payload,
    });
}

export function readAttemptResult(courseId: string, quizId: string, attemptId: string, options: QuizRequestOptions = {}): Promise<B3AttemptResult> {
    validateIds(courseId, quizId, attemptId);
    return request(`/courses/${encodeURIComponent(courseId)}/quizzes/${encodeURIComponent(quizId)}/attempts/${encodeURIComponent(attemptId)}/result`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: value => { const a = decodeAttemptResult(value); identity(a, courseId, quizId, attemptId); return a; },
    });
}
/** RFC3339 with a real calendar day, timezone, and finite JavaScript instant. */
function timestamp(v: unknown): v is string {
    if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(v) || !Number.isFinite(Date.parse(v))) return false;
    const day = new Date(v.slice(0, 10) + 'T00:00:00Z');
    return day.toISOString().slice(0, 10) === v.slice(0, 10);
}
function validMask(kind: unknown, options: unknown[], selected: unknown[]) {
    return (kind === 'multiple_choice' || selected.filter(Boolean).length <= 1) && (kind !== 'true_false' || options.length === 2 && options[0] === 'True' && options[1] === 'False');
}
function ordered<T extends { questionId: string; position: number }>(rows: T[]): T[] {
    if (new Set(rows.map(r => r.questionId.toLowerCase())).size !== rows.length || rows.some((r, i) => i > 0 && r.position <= rows[i - 1].position)) throw protocolError();
    return rows;
}
function validateIds(...ids: string[]) { if (!ids.every(validQuizId)) throw new ApiError('validation', 'Invalid quiz or attempt link.', 400); }
function identity(a: { courseId: string; quizId: string; attemptId: string }, course: string, quiz: string, attempt?: string) {
    if (a.courseId.toLowerCase() !== course.toLowerCase() || a.quizId.toLowerCase() !== quiz.toLowerCase() || attempt && a.attemptId.toLowerCase() !== attempt.toLowerCase()) throw protocolError();
}
function validatePage(r: B3AttemptHistory, page: number, size: number) {
    if (r.page !== page || r.size !== size || r.totalPages !== Math.ceil(r.totalElements / size) || r.content.length !== Math.min(size, Math.max(0, r.totalElements - page * size))) throw protocolError();
}
function validatePayload(payload: B3AnswersWrite) {
    const r = object(payload, ['answers']);
    if (!Array.isArray(r.answers) || !r.answers.length) throw protocolError();
    const seen = new Set<string>();
    for (const value of r.answers) {
        const a = object(value, ['questionId', 'selectedOptions']);
        if (!validQuizId(a.questionId) || seen.has(a.questionId.toLowerCase()) || !Array.isArray(a.selectedOptions) || a.selectedOptions.length < 2 || !a.selectedOptions.every(v => typeof v === 'boolean')) throw protocolError();
        seen.add(a.questionId.toLowerCase());
    }
}
function sameSelections(questions: B3AttemptQuestion[], payload: B3AnswersWrite) {
    return questions.length === payload.answers.length && questions.every(q => { const a = payload.answers.find(a => a.questionId.toLowerCase() === q.questionId.toLowerCase()); return a && a.selectedOptions.length === q.selectedOptions.length && a.selectedOptions.every((v, i) => v === q.selectedOptions[i]); });
}

/** Preserve PostgreSQL microsecond ordering at temporal boundaries. */
function instant(value: string): bigint {
    const fraction = /\.(\d+)(?:Z|[+-])/.exec(value)?.[1] ?? '';
    return BigInt(Date.parse(value)) * 1000n + BigInt(fraction.padEnd(6, '0').slice(3, 6));
}

/** CT16-UP-NEXT-RESOURCES: the Learner's finalized quiz and assignment results. */
export async function readMyAssessmentResults(courseId: string | undefined, page: number, options: PagedReadOptions = {}) {
    return request('/me/up-next/results', { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        query: fixedPageQuery(page, UP_NEXT_PAGE_SIZE, courseId), decode: value => decodeResourceActivity(value, page, courseId, 'results') });
}
