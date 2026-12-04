import { request } from '../../../shared/api/httpClient';
import { ApiError, decodeResourceActivity, decodeTeachingAttention, fixedPageQuery, isRecord, protocolError, TEACHING_PAGE_SIZE, UP_NEXT_PAGE_SIZE } from '../../../shared/types/apiTypes';
import type { PagedReadOptions } from '../../../shared/types/apiTypes';
import type {
    ContentReportReceipt,
    ContentReportWrite,
    DiscussionAuthorRole,
    DiscussionPage,
    DiscussionPost,
    DiscussionPostWrite,
    DiscussionReply,
    DiscussionThread,
} from '../types/interactionTypes';

export interface DiscussionRequestOptions {
    signal?: AbortSignal;
    isCurrent?: () => boolean;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const roles = new Set<DiscussionAuthorRole>(['Learner', 'Instructor', 'Administrator']);

// RFC3339 with calendar validation; keep sub-millisecond precision for CT30 ordering.
function instant(value: unknown): bigint | null {
    if (typeof value !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?([Zz]|[+-]\d{2}:\d{2})$/.exec(value);
    if (!match) return null;
    const [, y, m, d, h, min, sec, fraction = '', zone] = match;
    const year = Number(y), month = Number(m), day = Number(d);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month < 1 || month > 12 || day < 1 || day > days[month - 1] || Number(h) > 23 ||
        Number(min) > 59 || Number(sec) > 59 || zone.length > 1 && (Number(zone.slice(1, 3)) > 23 || Number(zone.slice(4)) > 59)) return null;
    const second = Date.parse(`${y}-${m}-${d}T${h}:${min}:${sec}${zone.toUpperCase()}`);
    return Number.isFinite(second) ? BigInt(second) * 1000000n + BigInt(fraction.padEnd(9, '0')) : null;
}

/** CT30 producer: Character.isWhitespace || Character.isSpaceChar || NEL.
 * ECMAScript trim/\s differs: FEFF is content; NEL and U+001C–001F are blank.
 */
export function isDiscussionText(value: unknown): value is string {
    if (typeof value !== 'string' || !/[^\p{White_Space}\u001C-\u001F]/u.test(value)) return false;
    // Iteration combines valid surrogate pairs; lone surrogates remain in this range.
    // PostgreSQL cannot preserve NUL or lone surrogates verbatim.
    for (const character of value) {
        const codePoint = character.codePointAt(0)!;
        if (codePoint === 0 || codePoint >= 0xD800 && codePoint <= 0xDFFF) return false;
    }
    return true;
}
const sameId = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const validId = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);

/** Chronological order with UUID tie-breaking, as returned by CT30; no client clock sorting. */
export function compareDiscussionPosts(a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) {
    const first = instant(a.createdAt)!, second = instant(b.createdAt)!;
    return first < second ? -1 : first > second ? 1 : a.id.toLowerCase().localeCompare(b.id.toLowerCase());
}

const integer = (value: unknown, minimum: number): value is number =>
    Number.isSafeInteger(value) && (value as number) >= minimum;

function object(value: unknown, keys: string[]): Record<string, unknown> {
    if (
        !isRecord(value) ||
        Object.keys(value).length !== keys.length ||
        !keys.every((key) => Object.hasOwn(value, key))
    ) {
        throw protocolError();
    }
    return value;
}

function decodeRole(value: unknown): DiscussionAuthorRole | null {
    if (value === null) return null;
    if (typeof value === 'string' && roles.has(value as DiscussionAuthorRole)) {
        return value as DiscussionAuthorRole;
    }
    throw protocolError();
}

function decodeReply(value: unknown): DiscussionReply {
    const row = object(value, [
        'id',
        'parentPostId',
        'authorId',
        'authorDisplayName',
        'authorRole',
        'mine',
        'content',
        'createdAt',
    ]);
    if (
        typeof row.id !== 'string' ||
        !uuid.test(row.id) ||
        typeof row.parentPostId !== 'string' ||
        !uuid.test(row.parentPostId) ||
        typeof row.authorId !== 'string' ||
        !uuid.test(row.authorId) ||
        (row.authorDisplayName !== null && typeof row.authorDisplayName !== 'string') ||
        typeof row.mine !== 'boolean' ||
        !isDiscussionText(row.content) ||
        instant(row.createdAt) === null
    ) {
        throw protocolError();
    }
    return {
        id: row.id,
        parentPostId: row.parentPostId,
        authorId: row.authorId,
        authorDisplayName: row.authorDisplayName as string | null,
        authorRole: decodeRole(row.authorRole),
        mine: row.mine,
        content: row.content,
        createdAt: row.createdAt as string,
    };
}

function decodeThread(value: unknown): DiscussionThread {
    const row = object(value, [
        'id',
        'authorId',
        'authorDisplayName',
        'authorRole',
        'mine',
        'content',
        'createdAt',
        'replies',
    ]);
    if (
        typeof row.id !== 'string' ||
        !uuid.test(row.id) ||
        typeof row.authorId !== 'string' ||
        !uuid.test(row.authorId) ||
        (row.authorDisplayName !== null && typeof row.authorDisplayName !== 'string') ||
        typeof row.mine !== 'boolean' ||
        !isDiscussionText(row.content) ||
        instant(row.createdAt) === null ||
        !Array.isArray(row.replies)
    ) {
        throw protocolError();
    }
    return {
        id: row.id,
        authorId: row.authorId,
        authorDisplayName: row.authorDisplayName as string | null,
        authorRole: decodeRole(row.authorRole),
        mine: row.mine,
        content: row.content,
        createdAt: row.createdAt as string,
        replies: row.replies.map(decodeReply),
    };
}

function decodeDiscussionPage(value: unknown): DiscussionPage {
    const row = object(value, ['content', 'page', 'size', 'totalElements', 'totalPages']);
    if (
        !Array.isArray(row.content) ||
        !integer(row.page, 0) ||
        !integer(row.size, 1) ||
        row.size > 100 ||
        !integer(row.totalElements, 0) ||
        !integer(row.totalPages, 0)
    ) {
        throw protocolError();
    }
    const content = row.content.map(decodeThread);
    const seen = new Set<string>();
    for (const [index, thread] of content.entries()) {
        if (seen.has(thread.id.toLowerCase()) || index > 0 && compareDiscussionPosts(content[index - 1], thread) < 0) throw protocolError();
        seen.add(thread.id.toLowerCase());
        for (const [replyIndex, reply] of thread.replies.entries()) {
            if (!sameId(reply.parentPostId, thread.id) || seen.has(reply.id.toLowerCase()) ||
                replyIndex > 0 && compareDiscussionPosts(thread.replies[replyIndex - 1], reply) > 0) throw protocolError();
            seen.add(reply.id.toLowerCase());
        }
    }
    const expectedLength = Math.min(row.size, Math.max(0, row.totalElements - row.page * row.size));
    if (row.totalPages !== Math.ceil(row.totalElements / row.size) || content.length !== expectedLength) throw protocolError();
    return {
        content,
        page: row.page,
        size: row.size,
        totalElements: row.totalElements,
        totalPages: row.totalPages,
    };
}

function decodePost(value: unknown): DiscussionPost {
    const row = object(value, [
        'id',
        'lessonId',
        'parentPostId',
        'authorId',
        'authorDisplayName',
        'authorRole',
        'mine',
        'content',
        'createdAt',
    ]);
    if (
        typeof row.id !== 'string' ||
        !uuid.test(row.id) ||
        typeof row.lessonId !== 'string' ||
        !uuid.test(row.lessonId) ||
        (row.parentPostId !== null &&
            (typeof row.parentPostId !== 'string' || !uuid.test(row.parentPostId))) ||
        typeof row.authorId !== 'string' ||
        !uuid.test(row.authorId) ||
        (row.authorDisplayName !== null && typeof row.authorDisplayName !== 'string') ||
        typeof row.mine !== 'boolean' ||
        !isDiscussionText(row.content) ||
        instant(row.createdAt) === null
    ) {
        throw protocolError();
    }
    return {
        id: row.id,
        lessonId: row.lessonId,
        parentPostId: row.parentPostId as string | null,
        authorId: row.authorId,
        authorDisplayName: row.authorDisplayName as string | null,
        authorRole: decodeRole(row.authorRole),
        mine: row.mine,
        content: row.content,
        createdAt: row.createdAt as string,
    };
}

function decodeReportReceipt(value: unknown): ContentReportReceipt {
    const row = object(value, ['id', 'status', 'createdAt']);
    if (
        typeof row.id !== 'string' ||
        !uuid.test(row.id) ||
        row.status !== 'open' ||
        instant(row.createdAt) === null
    ) {
        throw protocolError();
    }
    return {
        id: row.id,
        status: 'open',
        createdAt: row.createdAt as string,
    };
}

/**
 * CT30 (b7ListLessonDiscussion): List visible questions and replies for a lesson.
 */
export function listLessonDiscussion(
    lessonId: string,
    page = 0,
    size = 20,
    options: DiscussionRequestOptions = {}
): Promise<DiscussionPage> {
    if (!validId(lessonId) || !integer(page, 0) || !integer(size, 1) || size > 100) {
        return Promise.reject(new ApiError('validation', 'Please check the requested page.'));
    }
    const query = new URLSearchParams({ page: String(page), size: String(size) });
    return request(`/lessons/${encodeURIComponent(lessonId)}/discussion`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: (value) => {
            const result = decodeDiscussionPage(value);
            if (result.page !== page || result.size !== size) throw protocolError();
            return result;
        },
        query,
    });
}

/**
 * CT30 (b7CreateLessonDiscussionPost): Post a question or a one-level reply.
 */
export function createLessonDiscussionPost(
    lessonId: string,
    payload: DiscussionPostWrite,
    options: DiscussionRequestOptions = {}
): Promise<DiscussionPost> {
    if (!validId(lessonId) || !isDiscussionText(payload.content) || payload.parentPostId != null && !validId(payload.parentPostId)) {
        return Promise.reject(new ApiError('validation', 'Post content cannot be blank.'));
    }
    const body: DiscussionPostWrite = {
        content: payload.content, // Stored verbatim per CT30
        ...(payload.parentPostId !== undefined ? { parentPostId: payload.parentPostId } : {}),
    };
    return request(`/lessons/${encodeURIComponent(lessonId)}/discussion`, {
        ...options,
        method: 'POST',
        auth: 'authenticated',
        expectedStatus: 201,
        decode: (value) => {
            const post = decodePost(value);
            if (!sameId(post.lessonId, lessonId) ||
                (payload.parentPostId == null ? post.parentPostId !== null : post.parentPostId === null || !sameId(post.parentPostId, payload.parentPostId)) ||
                !post.mine || post.content !== payload.content || post.parentPostId !== null && sameId(post.id, post.parentPostId)) throw protocolError();
            return post;
        },
        body,
    });
}

/**
 * CT30 (b7ReportLesson): Report inappropriate lesson content.
 */
export function reportLesson(
    lessonId: string,
    payload: ContentReportWrite,
    options: DiscussionRequestOptions = {}
): Promise<ContentReportReceipt> {
    if (!validId(lessonId) || !isDiscussionText(payload.reason)) {
        return Promise.reject(new ApiError('validation', 'Please provide a reason for your report.'));
    }
    return request(`/lessons/${encodeURIComponent(lessonId)}/reports`, {
        ...options,
        method: 'POST',
        auth: 'authenticated',
        expectedStatus: 201,
        decode: decodeReportReceipt,
        body: { reason: payload.reason },
    });
}

/**
 * CT30 (b7ReportDiscussionPost): Report an inappropriate discussion post or reply.
 */
export function reportDiscussionPost(
    lessonId: string,
    postId: string,
    payload: ContentReportWrite,
    options: DiscussionRequestOptions = {}
): Promise<ContentReportReceipt> {
    if (!validId(lessonId) || !validId(postId) || !isDiscussionText(payload.reason)) {
        return Promise.reject(new ApiError('validation', 'Please provide a reason for your report.'));
    }
    return request(
        `/lessons/${encodeURIComponent(lessonId)}/discussion/${encodeURIComponent(postId)}/reports`,
        {
            ...options,
            method: 'POST',
            auth: 'authenticated',
            expectedStatus: 201,
            decode: decodeReportReceipt,
            body: { reason: payload.reason },
        }
    );
}

/** CT16-TEACHING-ATTENTION: unanswered visible questions per owned Course. */
export async function readTeachingQuestions(page: number, options: PagedReadOptions = {}) {
    return request('/me/teaching/questions', { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        query: fixedPageQuery(page, TEACHING_PAGE_SIZE), decode: value => decodeTeachingAttention(value, page) });
}

/** CT16-UP-NEXT-RESOURCES: replies to the Learner's own questions. */
export async function readMyReplies(courseId: string | undefined, page: number, options: PagedReadOptions = {}) {
    return request('/me/up-next/replies', { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        query: fixedPageQuery(page, UP_NEXT_PAGE_SIZE, courseId), decode: value => decodeResourceActivity(value, page, courseId, 'replies') });
}
