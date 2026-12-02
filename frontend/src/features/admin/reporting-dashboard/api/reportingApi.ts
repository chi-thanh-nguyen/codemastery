import { stripInput } from '../../../auth/types/authTypes';
import { request } from '../../../../shared/api/httpClient';
import { decodePage, exactObject, isNatural, isUuid, validatePage } from '../../../../shared/api/decodePage';
import { ApiError, isApiTimestamp, protocolError } from '../../../../shared/types/apiTypes';
import type { AuditActionCode, AuditLogSearchParams, B7AuditLogEntry, B7AuditLogPage, CourseMetrics, CourseMetricsDetail, CourseMetricsPage, SkillMasteryCount } from '../types/reportingTypes';

export interface ReportingRequestOptions { signal?: AbortSignal; isCurrent?: () => boolean; onForbidden?: () => void }
export const auditActions: Record<AuditActionCode, string> = {
    user_role_set_learner: 'Role changed to Learner', user_role_set_instructor: 'Role changed to Instructor', user_role_set_admin: 'Role changed to Administrator',
    user_locked: 'User locked', user_unlocked: 'User unlocked', course_hidden: 'Course hidden',
    report_post_hidden: 'Reported post hidden', report_lesson_hidden: 'Reported lesson hidden', report_dismissed: 'Report dismissed',
};
export const auditTargets = { user: 'User', course: 'Course', content_report: 'Content report' };
const metricKeys = ['courseId', 'title', 'publicationStatus', 'activeEnrollments', 'completedEnrollments', 'leftEnrollments', 'joinedLearners', 'completedLearners', 'completionRatePercent', 'averageQuizScore', 'scoredLearnerQuizPairs'];
export function decodeCourseMetrics(value: unknown): CourseMetrics {
    const row = exactObject(value, metricKeys);
    if (!isUuid(row.courseId) || typeof row.title !== 'string' || !stripInput(row.title) || !['hidden', 'published'].includes(row.publicationStatus as string)
        || !isNatural(row.activeEnrollments) || !isNatural(row.completedEnrollments) || !isNatural(row.leftEnrollments)
        || !isNatural(row.joinedLearners) || !isNatural(row.completedLearners) || !isNatural(row.scoredLearnerQuizPairs)
        || row.joinedLearners !== row.activeEnrollments + row.completedEnrollments || row.completedLearners > row.joinedLearners
        || (row.completionRatePercent !== null && (!isNatural(row.completionRatePercent) || row.completionRatePercent > 100))
        || (row.joinedLearners === 0) !== (row.completionRatePercent === null)
        || (row.averageQuizScore !== null && (typeof row.averageQuizScore !== 'number' || !Number.isFinite(row.averageQuizScore) || row.averageQuizScore < 0 || row.averageQuizScore > 100))
        || (row.scoredLearnerQuizPairs === 0) !== (row.averageQuizScore === null) || row.joinedLearners === 0 && row.scoredLearnerQuizPairs !== 0) throw protocolError();
    if (row.joinedLearners > 0 && row.completionRatePercent !== Number(100n * BigInt(row.completedLearners) / BigInt(row.joinedLearners))) throw protocolError();
    if (typeof row.averageQuizScore === 'number' && row.averageQuizScore !== Number(row.averageQuizScore.toFixed(2))) throw protocolError();
    // Consume backend-owned metrics verbatim. No business-metric recomputation in the UI.
    return row as unknown as CourseMetrics;
}
function decodeSkill(value: unknown): SkillMasteryCount {
    const row = exactObject(value, ['skillId', 'skillName', 'unknown', 'learning', 'mastered', 'weak']);
    if (!isUuid(row.skillId) || typeof row.skillName !== 'string' || !stripInput(row.skillName)
        || ![row.unknown, row.learning, row.mastered, row.weak].every(isNatural)) throw protocolError();
    return row as unknown as SkillMasteryCount;
}
export function decodeCourseMetricsDetail(value: unknown): CourseMetricsDetail {
    const row = exactObject(value, [...metricKeys, 'masteryDistribution']);
    const { masteryDistribution, ...summary } = row;
    const base = decodeCourseMetrics(summary);
    if (!Array.isArray(masteryDistribution)) throw protocolError();
    const skills = masteryDistribution.map(decodeSkill);
    if (new Set(skills.map(skill => skill.skillId.toLowerCase())).size !== skills.length
        || skills.some(skill => skill.unknown + skill.learning + skill.mastered + skill.weak !== base.joinedLearners)) throw protocolError();
    return { ...base, masteryDistribution: skills };
}
/** CT31 uses RFC 3339 instants with at most microsecond precision. */
export function isAuditTimestamp(value: unknown): value is string {
    return isApiTimestamp(value) && !/\.\d{7}/.test(value);
}
/** Compare CT31 instants without truncating their microseconds through Date. */
function auditInstant(value: string): bigint {
    const fraction = /\.(\d+)/.exec(value)?.[1] ?? '';
    return BigInt(Date.parse(value.replace(/\.\d+/, ''))) * 1000n + BigInt(fraction.padEnd(6, '0'));
}
export function decodeAuditLogEntry(value: unknown): B7AuditLogEntry {
    const row = exactObject(value, ['id', 'actorId', 'actorDisplayName', 'action', 'targetType', 'targetReference', 'occurredAt']);
    if (!isUuid(row.id) || !isUuid(row.actorId) || !(row.actorDisplayName === null || typeof row.actorDisplayName === 'string')
        || typeof row.action !== 'string' || !Object.hasOwn(auditActions, row.action)
        || typeof row.targetType !== 'string' || !Object.hasOwn(auditTargets, row.targetType)
        || !isUuid(row.targetReference) || !isAuditTimestamp(row.occurredAt)) throw protocolError();
    const target = row.action.startsWith('user_') ? 'user' : row.action === 'course_hidden' ? 'course' : 'content_report';
    if (row.targetType !== target) throw protocolError();
    return row as unknown as B7AuditLogEntry;
}
export function listCourseMetrics(page = 0, size = 20, options: ReportingRequestOptions = {}): Promise<CourseMetricsPage> {
    validatePage(page, size);
    return request('/admin/metrics/courses', { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        query: new URLSearchParams({ page: String(page), size: String(size) }),
        decode: value => decodePage(value, page, size, decodeCourseMetrics, row => row.courseId) });
}
export function readCourseMetrics(courseId: string, options: ReportingRequestOptions = {}): Promise<CourseMetricsDetail> {
    if (!isUuid(courseId)) throw new ApiError('validation', 'Choose a valid course.');
    return request(`/admin/metrics/courses/${encodeURIComponent(courseId)}`, { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: value => {
        const detail = decodeCourseMetricsDetail(value);
        if (detail.courseId.toLowerCase() !== courseId.toLowerCase()) throw protocolError();
        return detail;
    } });
}
export function listAuditLogs(params: AuditLogSearchParams = {}, options: ReportingRequestOptions = {}): Promise<B7AuditLogPage> {
    const { page = 0, size = 20 } = params;
    validatePage(page, size);
    if (params.actorId !== undefined && !isUuid(params.actorId) || params.targetReference !== undefined && !isUuid(params.targetReference)
        || params.action !== undefined && !Object.hasOwn(auditActions, params.action) || params.targetType !== undefined && !Object.hasOwn(auditTargets, params.targetType)
        || params.occurredFrom !== undefined && !isAuditTimestamp(params.occurredFrom) || params.occurredTo !== undefined && !isAuditTimestamp(params.occurredTo)
        || params.occurredFrom && params.occurredTo && auditInstant(params.occurredFrom) >= auditInstant(params.occurredTo)) throw new ApiError('validation', 'Check the audit filters and date range.');
    const query = new URLSearchParams({ page: String(page), size: String(size) });
    for (const key of ['actorId', 'action', 'targetType', 'targetReference', 'occurredFrom', 'occurredTo'] as const) if (params[key] !== undefined) query.set(key, params[key]);
    return request('/admin/audit-logs', { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200, query,
        decode: value => {
            const result = decodePage(value, page, size, decodeAuditLogEntry, row => row.id);
            if (result.content.some(row => params.actorId !== undefined && row.actorId.toLowerCase() !== params.actorId.toLowerCase()
                || params.action !== undefined && row.action !== params.action || params.targetType !== undefined && row.targetType !== params.targetType
                || params.targetReference !== undefined && row.targetReference.toLowerCase() !== params.targetReference.toLowerCase()
                || params.occurredFrom !== undefined && auditInstant(row.occurredAt) < auditInstant(params.occurredFrom)
                || params.occurredTo !== undefined && auditInstant(row.occurredAt) >= auditInstant(params.occurredTo))) throw protocolError();
            if (result.content.some((row, index, rows) => {
                if (index === 0) return false;
                const previous = rows[index - 1], time = auditInstant(previous.occurredAt) - auditInstant(row.occurredAt);
                return time < 0n || time === 0n && previous.id.toLowerCase() < row.id.toLowerCase();
            })) throw protocolError();
            return result;
        } });
}
