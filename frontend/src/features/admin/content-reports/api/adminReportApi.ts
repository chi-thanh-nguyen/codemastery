import { request } from '../../../../shared/api/httpClient';
import { ApiError, isRecord, protocolError } from '../../../../shared/types/apiTypes';
import type { ModerationDecision, ModerationDecisionWrite, ModerationReport, ModerationReportPage, ModerationReportStatus } from '../types/contentReportTypes';

export interface ModerationRequestOptions { signal?: AbortSignal; isCurrent?: () => boolean }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identifier = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);
const nullableId = (value: unknown) => value === null || identifier(value);
const nullableText = (value: unknown) => value === null || typeof value === 'string';
const integer = (value: unknown, minimum: number): value is number => Number.isSafeInteger(value) && (value as number) >= minimum;
// Match IN06's persisted Unicode scalar text and Java isWhitespace/isSpaceChar/U+0085 predicate.
// JS trim also removes U+FEFF, which the producer accepts as non-whitespace.
function reasonText(value: unknown): value is string {
    if (typeof value !== 'string' || !/[^\u0009-\u000d\u001c-\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/u.test(value)) return false;
    // for..of combines valid pairs and leaves lone surrogates in the surrogate range.
    for (const character of value) {
        const scalar = character.codePointAt(0)!;
        if (scalar === 0 || scalar >= 0xd800 && scalar <= 0xdfff) return false;
    }
    return true;
}
const statuses = ['open', 'resolved', 'dismissed'];
function object(value: unknown, keys: string[]): Record<string, unknown> {
    if (!isRecord(value) || Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) throw protocolError();
    return value;
}
/** RFC 3339, including microseconds. Date.parse alone silently accepts invalid calendar dates. */
function timestamp(value: unknown): value is string {
    if (typeof value !== 'string') return false;
    const parts = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?([Zz]|[+-]\d{2}:\d{2})$/.exec(value);
    if (!parts) return false;
    const [, y, m, d, h, min, sec, zone] = parts;
    const year = Number(y), month = Number(m), day = Number(d);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1] && Number(h) <= 23 && Number(min) <= 59 && Number(sec) <= 59 &&
        (zone.length === 1 || Number(zone.slice(1, 3)) <= 23 && Number(zone.slice(4)) <= 59) && Number.isFinite(Date.parse(value.toUpperCase()));
}
function decodeReport(value: unknown): ModerationReport {
    const row = object(value, ['reportId', 'status', 'reason', 'createdAt', 'resolvedAt', 'reporterId', 'reporterDisplayName', 'targetType',
        'postId', 'postContent', 'postAuthorId', 'postAuthorDisplayName', 'postHidden', 'lessonId', 'lessonTitle', 'lessonPublicationStatus', 'courseId', 'courseTitle']);
    if (!identifier(row.reportId) || !identifier(row.reporterId) || !identifier(row.lessonId) || !nullableId(row.courseId) ||
        typeof row.status !== 'string' || !statuses.includes(row.status) || !reasonText(row.reason) ||
        !timestamp(row.createdAt) || !(row.resolvedAt === null || timestamp(row.resolvedAt)) ||
        (row.status === 'open') !== (row.resolvedAt === null) ||
        !['reporterDisplayName', 'postAuthorDisplayName', 'lessonTitle', 'courseTitle'].every(key => nullableText(row[key])) ||
        ![null, 'hidden', 'published'].includes(row.lessonPublicationStatus as null | string)) throw protocolError();
    if (row.targetType === 'discussion_post') {
        if (!identifier(row.postId) || typeof row.postContent !== 'string' || !identifier(row.postAuthorId) || typeof row.postHidden !== 'boolean') throw protocolError();
    } else if (row.targetType === 'lesson') {
        if (['postId', 'postContent', 'postAuthorId', 'postAuthorDisplayName', 'postHidden'].some(key => row[key] !== null)) throw protocolError();
    } else throw protocolError();
    // CT40 context is present as one projection or wholly unavailable, never a fabricated partial resource.
    const context = [row.lessonTitle, row.lessonPublicationStatus, row.courseId, row.courseTitle];
    if (context.some(value => value === null) && !context.every(value => value === null)) throw protocolError();
    return row as unknown as ModerationReport;
}

/** b7ListContentReports: a single status partition, zero-based, oldest first from the server. */
export function listContentReports(status: ModerationReportStatus = 'open', page = 0, size = 20, options: ModerationRequestOptions = {}): Promise<ModerationReportPage> {
    if (!statuses.includes(status) || !integer(page, 0) || page > 2147483647 || !integer(size, 1) || size > 100)
        return Promise.reject(new ApiError('validation', 'Please check the requested report page.'));
    return request('/admin/content-reports', {
        ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        query: new URLSearchParams({ status, page: String(page), size: String(size) }),
        decode: value => {
            const row = object(value, ['content', 'page', 'size', 'totalElements', 'totalPages']);
            if (!Array.isArray(row.content) || row.page !== page || row.size !== size || !integer(row.totalElements, 0) || !integer(row.totalPages, 0) ||
                row.totalPages !== Math.ceil(row.totalElements / size) || row.content.length !== Math.min(size, Math.max(0, row.totalElements - page * size))) throw protocolError();
            const content = row.content.map(decodeReport);
            if (content.some(report => report.status !== status) || new Set(content.map(report => report.reportId.toLowerCase())).size !== content.length) throw protocolError();
            return { content, page, size, totalElements: row.totalElements, totalPages: row.totalPages };
        },
    });
}
/** b7DecideContentReport. Never replay; even an unusable 200 can follow a committed transaction. */
export function decideContentReport(reportId: string, body: ModerationDecisionWrite, options: ModerationRequestOptions = {}): Promise<ModerationDecision> {
    if (!identifier(reportId) || !isRecord(body) || !Object.hasOwn(body, 'decision') || Object.keys(body).length !== 1 || !['hide', 'dismiss'].includes(body.decision))
        return Promise.reject(new ApiError('validation', 'Please check the moderation decision.'));
    const decision = body.decision;
    return request(`/admin/content-reports/${encodeURIComponent(reportId)}/decision`, {
        ...options, method: 'PUT', auth: 'authenticated', expectedStatus: 200, body: { decision },
        decode: value => {
            const row = object(value, ['decision', 'resolvedReportIds', 'status', 'resolvedAt']);
            if (row.decision !== decision || row.status !== (decision === 'hide' ? 'resolved' : 'dismissed') || !timestamp(row.resolvedAt) ||
                !Array.isArray(row.resolvedReportIds) || !row.resolvedReportIds.length || !row.resolvedReportIds.every(identifier)) throw protocolError();
            const ids = row.resolvedReportIds.map(id => id.toLowerCase());
            if (!ids.includes(reportId.toLowerCase()) || new Set(ids).size !== ids.length || decision === 'dismiss' && ids.length !== 1) throw protocolError();
            return { decision, resolvedReportIds: row.resolvedReportIds, status: row.status, resolvedAt: row.resolvedAt } as ModerationDecision;
        },
    });
}
