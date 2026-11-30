import { request } from '../../../../shared/api/httpClient';
import { ApiError, isRecord, protocolError } from '../../../../shared/types/apiTypes';
import type { AdminCourse, AdminCourseChange, AdminCoursePage, AdminCourseSearch } from '../types/adminCourseTypes';

export interface AdminCourseRequestOptions { signal?: AbortSignal; isCurrent?: () => boolean }
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const natural = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
function exact(value: unknown, keys: string[]): Record<string, unknown> {
    if (!isRecord(value) || Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) throw protocolError();
    return value;
}
export function decodeAdminCourse(value: unknown): AdminCourse {
    const row = exact(value, ['courseId', 'title', 'publicationStatus', 'instructorId', 'instructorDisplayName']);
    if (!uuid(row.courseId) || !uuid(row.instructorId) || typeof row.title !== 'string' || !/\S/.test(row.title)
        || !['published', 'hidden'].includes(row.publicationStatus as string)
        || !(row.instructorDisplayName === null || typeof row.instructorDisplayName === 'string')) throw protocolError();
    return { ...row } as unknown as AdminCourse;
}
/** CT12.course/rest: server search, ordering and pagination; no catalogue identity lookup. */
export function listAdminCourses({ query = '', publicationStatus, page = 0, size = 20 }: AdminCourseSearch = {}, options: AdminCourseRequestOptions = {}): Promise<AdminCoursePage> {
    if (typeof query !== 'string' || query.includes('\0') || /[\uD800-\uDFFF]/u.test(query) || !natural(page) || page > 2147483647
        || !natural(size) || size < 1 || size > 100 || publicationStatus !== undefined && !['published', 'hidden'].includes(publicationStatus)) {
        throw new ApiError('validation', 'Check the course search and page.');
    }
    const params = new URLSearchParams({ query, page: String(page), size: String(size) });
    if (publicationStatus !== undefined) params.set('publicationStatus', publicationStatus);
    return request('/admin/courses', { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200, query: params, decode: value => {
        const result = exact(value, ['content', 'page', 'size', 'totalElements', 'totalPages']);
        if (!Array.isArray(result.content) || result.page !== page || result.size !== size || !natural(result.totalElements) || !natural(result.totalPages)
            || result.totalPages !== Math.ceil(result.totalElements / size)
            || result.content.length !== Math.min(size, Math.max(0, result.totalElements - page * size))) throw protocolError();
        const content = result.content.map(decodeAdminCourse);
        if (new Set(content.map(row => row.courseId.toLowerCase())).size !== content.length
            || publicationStatus !== undefined && content.some(row => row.publicationStatus !== publicationStatus)) throw protocolError();
        return { content, page, size, totalElements: result.totalElements, totalPages: result.totalPages };
    } });
}
/** The sole mutation. Deliberately no caller-supplied publication value or automatic replay. */
export function hideAdminCourse(courseId: string, options: AdminCourseRequestOptions = {}): Promise<AdminCourseChange> {
    if (!uuid(courseId)) throw new ApiError('validation', 'Invalid course.');
    return request(`/admin/courses/${encodeURIComponent(courseId)}/publication`, { ...options, method: 'PUT', auth: 'authenticated', expectedStatus: 200,
        body: { publicationStatus: 'hidden' }, decode: value => {
            const result = exact(value, ['course', 'changed']), course = decodeAdminCourse(result.course);
            if (typeof result.changed !== 'boolean' || course.courseId.toLowerCase() !== courseId.toLowerCase() || course.publicationStatus !== 'hidden') throw protocolError();
            return { course, changed: result.changed };
        } });
}
