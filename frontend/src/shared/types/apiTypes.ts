export interface PageResponse<T> {
    content: T[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
}
export interface ProblemDetailError { field: string; code: string; message: string }
export interface ProblemDetail {
    type: string;
    title: string;
    status: number;
    detail: string;
    instance: string;
    errors?: ProblemDetailError[];
}
export type ApiErrorKind = 'unknown-outcome' | 'http' | 'protocol' | 'network' | 'cancelled' | 'configuration' | 'validation';
/** Safe local representations; never raw response diagnostics. */
export class ApiError extends Error {
    constructor(
        public readonly kind: ApiErrorKind,
        message: string,
        public readonly status?: number,
        public readonly problem?: ProblemDetail,
        public readonly fields: Readonly<Record<string, string>> = {},
    ) { super(message); this.name = 'ApiError'; }
}
export const cancelled = () => new ApiError('cancelled', 'This request is no longer current.');
export const protocolError = () => new ApiError('protocol', 'The server returned an invalid response.');
export const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value);
export function formFailure(error: unknown, allowedFields: readonly string[]) {
    if (!(error instanceof ApiError)) return { message: 'The request could not be completed.', fields: {} };
    return {
        message: error.message,
        fields: Object.fromEntries(Object.entries(error.fields).filter(([field]) => allowedFields.includes(field))),
    };
}

/** RFC 3339 instant at a wire boundary; never accept local dates or normalized invalid days. */
export function isApiTimestamp(value: unknown): value is string {
    if (typeof value !== 'string') return false;
    const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/i.exec(value);
    if (!parts) return false;
    const [, y, m, d, h, minute, second, offsetHour, offsetMinute] = parts;
    const year = Number(y), month = Number(m), day = Number(d);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]
        && Number(h) <= 23 && Number(minute) <= 59 && Number(second) <= 59
        && (!offsetHour || Number(offsetHour) <= 23 && Number(offsetMinute) <= 59)
        && Number.isFinite(Date.parse(value));
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
const isText = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
function exactRecord(value: unknown, keys: readonly string[]): Record<string, unknown> {
    if (!isRecord(value) || Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) throw protocolError();
    return value;
}

export interface PagedReadOptions { signal?: AbortSignal; isCurrent?: () => boolean }

/** Query for a fixed-size, owner-scoped page; an invalid page or Course filter never reaches the server. */
export function fixedPageQuery(page: number, size: number, courseId?: string): URLSearchParams {
    if (!Number.isSafeInteger(page) || page < 0 || page > 2147483647 || courseId !== undefined && !isUuid(courseId)) {
        throw new ApiError('validation', 'Please check the request.');
    }
    const query = new URLSearchParams({ page: String(page), size: String(size) });
    if (courseId) query.set('courseId', courseId);
    return query;
}

/** Decodes an exact fixed-size page: bounds must match the request and row identities must be unique. */
export function decodeFixedPage<T>(value: unknown, page: number, size: number, decodeRow: (row: unknown) => T, identity: (row: T) => string): PageResponse<T> {
    const body = exactRecord(value, ['content', 'page', 'size', 'totalElements', 'totalPages']);
    const total = body.totalElements;
    if (!Array.isArray(body.content) || body.page !== page || body.size !== size || !Number.isSafeInteger(total) || (total as number) < 0
        || body.totalPages !== Math.ceil((total as number) / size)
        || body.content.length !== Math.min(size, Math.max(0, (total as number) - page * size))) throw protocolError();
    const content = body.content.map(decodeRow);
    if (new Set(content.map(row => identity(row).toLowerCase())).size !== content.length) throw protocolError();
    return { content, page, size, totalElements: total as number, totalPages: body.totalPages as number };
}

/** Teaching attention projections (CT16-TEACHING-ATTENTION): a count, or readiness problems, per owned Course. */
export const TEACHING_PAGE_SIZE = 5;
export interface TeachingAttentionRow { courseId: string; courseTitle: string; count?: number; problems?: string[] }
export type TeachingAttentionPage = PageResponse<TeachingAttentionRow>;
export function decodeTeachingAttention(value: unknown, page: number, readiness = false): TeachingAttentionPage {
    return decodeFixedPage(value, page, TEACHING_PAGE_SIZE, raw => {
        const item = exactRecord(raw, ['courseId', 'courseTitle', readiness ? 'problems' : 'count']);
        if (!isUuid(item.courseId) || !isText(item.courseTitle)) throw protocolError();
        if (readiness) {
            if (!Array.isArray(item.problems) || !item.problems.every(isText)) throw protocolError();
            return { courseId: item.courseId, courseTitle: item.courseTitle, problems: item.problems };
        }
        if (!Number.isSafeInteger(item.count) || (item.count as number) <= 0) throw protocolError();
        return { courseId: item.courseId, courseTitle: item.courseTitle, count: item.count as number };
    }, row => row.courseId);
}

/** Learner Up next resources (CT16-UP-NEXT-RESOURCES); independent of notification state. */
export const UP_NEXT_PAGE_SIZE = 3;
export type ResourceActivityKind = 'DEADLINE' | 'QUIZ_RESULT' | 'ASSIGNMENT_RESULT' | 'REPLY';
export interface ResourceActivityRow {
    id: string; courseId: string; courseTitle: string; resourceId: string; quizId: string | null;
    kind: ResourceActivityKind; title: string; occurredAt: string; scorePercentage: number | null; body: string | null;
}
export type ResourceActivityPage = PageResponse<ResourceActivityRow>;
const ACTIVITY_KINDS = { deadlines: ['DEADLINE'], results: ['QUIZ_RESULT', 'ASSIGNMENT_RESULT'], replies: ['REPLY'] } as const;
const ACTIVITY_KEYS = ['id', 'courseId', 'courseTitle', 'resourceId', 'quizId', 'kind', 'title', 'occurredAt', 'scorePercentage', 'body'] as const;
export function decodeResourceActivity(value: unknown, page: number, courseId: string | undefined, group: keyof typeof ACTIVITY_KINDS): ResourceActivityPage {
    return decodeFixedPage(value, page, UP_NEXT_PAGE_SIZE, raw => {
        const r = exactRecord(raw, ACTIVITY_KEYS);
        const kinds: readonly string[] = ACTIVITY_KINDS[group];
        if (!isUuid(r.id) || !isUuid(r.courseId) || !isUuid(r.resourceId) || !isText(r.courseTitle) || !isText(r.title)
            || typeof r.kind !== 'string' || !kinds.includes(r.kind) || courseId && r.courseId.toLowerCase() !== courseId.toLowerCase()) throw protocolError();
        if (typeof r.occurredAt !== 'string' || !/Z$/.test(r.occurredAt) || !isApiTimestamp(r.occurredAt)) throw protocolError();
        if (r.kind === 'QUIZ_RESULT' ? !isUuid(r.quizId) : r.quizId !== null) throw protocolError();
        const result = r.kind === 'QUIZ_RESULT' || r.kind === 'ASSIGNMENT_RESULT';
        if (result ? typeof r.scorePercentage !== 'number' || !Number.isFinite(r.scorePercentage) || r.scorePercentage < 0 || r.scorePercentage > 100
            : r.scorePercentage !== null) throw protocolError();
        if (r.kind === 'REPLY' ? !isText(r.body) : r.kind === 'ASSIGNMENT_RESULT' ? r.body !== null && typeof r.body !== 'string' : r.body !== null) throw protocolError();
        return r as unknown as ResourceActivityRow;
    }, row => `${row.kind}|${row.id}`);
}
