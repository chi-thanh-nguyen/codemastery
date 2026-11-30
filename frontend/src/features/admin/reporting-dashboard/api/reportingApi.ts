import { request } from '../../../../shared/api/httpClient';
import { ApiError, isRecord, protocolError } from '../../../../shared/types/apiTypes';
import type {
    AuditLogSearchParams,
    B7AuditLogEntry,
    B7AuditLogPage,
    B7CourseMetrics,
    B7CourseMetricsDetail,
    B7CourseMetricsPage,
    B7SkillMasteryCount,
} from '../types/reportingTypes';

export interface ReportingRequestOptions {
    signal?: AbortSignal;
    isCurrent?: () => boolean;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const integer = (value: unknown, minimum: number): value is number =>
    Number.isSafeInteger(value) && (value as number) >= minimum;

const validActions = new Set([
    'user_role_set_learner',
    'user_role_set_instructor',
    'user_role_set_admin',
    'user_locked',
    'user_unlocked',
    'course_hidden',
    'report_post_hidden',
    'report_lesson_hidden',
    'report_dismissed',
]);
const validTargetTypes = new Set(['user', 'course', 'content_report']);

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

function decodeCourseMetrics(value: unknown): B7CourseMetrics {
    const row = object(value, [
        'courseId',
        'title',
        'publicationStatus',
        'activeEnrollments',
        'completedEnrollments',
        'leftEnrollments',
        'joinedLearners',
        'completedLearners',
        'completionRatePercent',
        'averageQuizScore',
        'scoredLearnerQuizPairs',
    ]);
    if (
        typeof row.courseId !== 'string' ||
        !uuid.test(row.courseId) ||
        typeof row.title !== 'string' ||
        (row.publicationStatus !== 'hidden' && row.publicationStatus !== 'published') ||
        !integer(row.activeEnrollments, 0) ||
        !integer(row.completedEnrollments, 0) ||
        !integer(row.leftEnrollments, 0) ||
        !integer(row.joinedLearners, 0) ||
        !integer(row.completedLearners, 0) ||
        (row.completionRatePercent !== null &&
            (!integer(row.completionRatePercent, 0) || row.completionRatePercent > 100)) ||
        (row.averageQuizScore !== null &&
            (typeof row.averageQuizScore !== 'number' || row.averageQuizScore < 0 || row.averageQuizScore > 100)) ||
        !integer(row.scoredLearnerQuizPairs, 0)
    ) {
        throw protocolError();
    }
    return {
        courseId: row.courseId,
        title: row.title,
        publicationStatus: row.publicationStatus,
        activeEnrollments: row.activeEnrollments,
        completedEnrollments: row.completedEnrollments,
        leftEnrollments: row.leftEnrollments,
        joinedLearners: row.joinedLearners,
        completedLearners: row.completedLearners,
        completionRatePercent: row.completionRatePercent as number | null,
        averageQuizScore: row.averageQuizScore as number | null,
        scoredLearnerQuizPairs: row.scoredLearnerQuizPairs,
    };
}

function decodeCourseMetricsPage(value: unknown): B7CourseMetricsPage {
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
    return {
        content: row.content.map(decodeCourseMetrics),
        page: row.page,
        size: row.size,
        totalElements: row.totalElements,
        totalPages: row.totalPages,
    };
}

function decodeSkillMasteryCount(value: unknown): B7SkillMasteryCount {
    const row = object(value, ['skillId', 'skillName', 'unknown', 'learning', 'mastered', 'weak']);
    if (
        typeof row.skillId !== 'string' ||
        !uuid.test(row.skillId) ||
        typeof row.skillName !== 'string' ||
        !integer(row.unknown, 0) ||
        !integer(row.learning, 0) ||
        !integer(row.mastered, 0) ||
        !integer(row.weak, 0)
    ) {
        throw protocolError();
    }
    return {
        skillId: row.skillId,
        skillName: row.skillName,
        unknown: row.unknown,
        learning: row.learning,
        mastered: row.mastered,
        weak: row.weak,
    };
}

function decodeCourseMetricsDetail(value: unknown): B7CourseMetricsDetail {
    const row = object(value, [
        'courseId',
        'title',
        'publicationStatus',
        'activeEnrollments',
        'completedEnrollments',
        'leftEnrollments',
        'joinedLearners',
        'completedLearners',
        'completionRatePercent',
        'averageQuizScore',
        'masteryDistribution',
        'scoredLearnerQuizPairs',
    ]);
    const base = decodeCourseMetrics(row);
    if (!Array.isArray(row.masteryDistribution)) throw protocolError();
    return {
        ...base,
        masteryDistribution: row.masteryDistribution.map(decodeSkillMasteryCount),
    };
}

function decodeAuditLogEntry(value: unknown): B7AuditLogEntry {
    const row = object(value, [
        'id',
        'actorId',
        'actorDisplayName',
        'action',
        'targetType',
        'targetReference',
        'occurredAt',
    ]);
    if (
        typeof row.id !== 'string' ||
        !uuid.test(row.id) ||
        typeof row.actorId !== 'string' ||
        !uuid.test(row.actorId) ||
        (row.actorDisplayName !== null && typeof row.actorDisplayName !== 'string') ||
        typeof row.action !== 'string' ||
        !validActions.has(row.action) ||
        typeof row.targetType !== 'string' ||
        !validTargetTypes.has(row.targetType) ||
        typeof row.targetReference !== 'string' ||
        typeof row.occurredAt !== 'string'
    ) {
        throw protocolError();
    }
    return {
        id: row.id,
        actorId: row.actorId,
        actorDisplayName: row.actorDisplayName as string | null,
        action: row.action as B7AuditLogEntry['action'],
        targetType: row.targetType as B7AuditLogEntry['targetType'],
        targetReference: row.targetReference,
        occurredAt: row.occurredAt,
    };
}

function decodeAuditLogPage(value: unknown): B7AuditLogPage {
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
    return {
        content: row.content.map(decodeAuditLogEntry),
        page: row.page,
        size: row.size,
        totalElements: row.totalElements,
        totalPages: row.totalPages,
    };
}

/** CT13 (b7ListCourseMetrics): Read platform metrics for all courses. */
export function listCourseMetrics(
    page = 0,
    size = 20,
    options: ReportingRequestOptions = {}
): Promise<B7CourseMetricsPage> {
    if (!integer(page, 0) || !integer(size, 1) || size > 100) {
        return Promise.reject(new ApiError('validation', 'Please check the requested page.'));
    }
    const query = new URLSearchParams({ page: String(page), size: String(size) });
    return request('/admin/metrics/courses', {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: decodeCourseMetricsPage,
        query,
    });
}

/** CT13 (b7ReadCourseMetrics): Read detailed metrics and skill mastery distribution for one course. */
export function readCourseMetrics(
    courseId: string,
    options: ReportingRequestOptions = {}
): Promise<B7CourseMetricsDetail> {
    return request(`/admin/metrics/courses/${encodeURIComponent(courseId)}`, {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: decodeCourseMetricsDetail,
    });
}

/** CT31 (b7ListAuditLogs): Search and filter audit log entries. */
export function listAuditLogs(
    params: AuditLogSearchParams = {},
    options: ReportingRequestOptions = {}
): Promise<B7AuditLogPage> {
    const page = params.page ?? 0;
    const size = params.size ?? 20;
    if (!integer(page, 0) || !integer(size, 1) || size > 100) {
        return Promise.reject(new ApiError('validation', 'Please check the requested page.'));
    }

    const query = new URLSearchParams({ page: String(page), size: String(size) });
    if (params.actorId) query.set('actorId', params.actorId);
    if (params.action) query.set('action', params.action);
    if (params.targetType) query.set('targetType', params.targetType);
    if (params.targetReference) query.set('targetReference', params.targetReference);
    if (params.occurredFrom) query.set('occurredFrom', params.occurredFrom);
    if (params.occurredTo) query.set('occurredTo', params.occurredTo);

    return request('/admin/audit-logs', {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: decodeAuditLogPage,
        query,
    });
}