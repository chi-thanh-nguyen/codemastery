import { request } from '../../../shared/api/httpClient';
import { ApiError, fixedPageQuery, isRecord, protocolError } from '../../../shared/types/apiTypes';

export type NotificationDestination =
    | { kind: 'COURSE'; courseId: string; resourceId: null }
    | { kind: 'LESSON' | 'ASSIGNMENT' | 'QUIZ' | 'GRADING' | 'DISCUSSION'; courseId: string; resourceId: string }
    | { kind: 'QUIZ_RESULT'; courseId: string; resourceId: string; quizId: string };

export interface NotificationItemModel {
    id: string;
    message: string;
    read: boolean;
    createdAt: string;
    destination?: NotificationDestination;
    type?: 'CONTENT' | 'DEADLINE' | 'RESULT' | 'REPLY' | 'RECOMMENDATION' | 'GRADING';
}

export interface NotificationPage {
    content: NotificationItemModel[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
}

export interface UnreadCountResponse {
    unreadCount: number;
}

export interface MarkedCountResponse {
    markedCount: number;
}

export interface NotificationRequestOptions {
    signal?: AbortSignal;
    isCurrent?: () => boolean;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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

/** RFC 3339 instant, including the backend's microsecond precision; reject calendar rollover. */
function timestamp(value: unknown): value is string {
    if (typeof value !== 'string') return false;
    const match = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?([Zz]|[+-]\d{2}:\d{2})$/.exec(value);
    if (!match) return false;
    const [, y, m, d, h, minute, second, zone] = match;
    const year = Number(y), month = Number(m), day = Number(d);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1] &&
        Number(h) <= 23 && Number(minute) <= 59 && Number(second) <= 59 &&
        (zone.length === 1 || Number(zone.slice(1, 3)) <= 23 && Number(zone.slice(4)) <= 59) &&
        Number.isFinite(Date.parse(value.toUpperCase()));
}

function decodeDestination(value: unknown): NotificationDestination {
    const row = object(value, ['kind', 'courseId', 'resourceId', ...(isRecord(value) && value.kind === 'QUIZ_RESULT' ? ['quizId'] : [])]);
    if (typeof row.courseId !== 'string' || !uuid.test(row.courseId)) throw protocolError();
    if (row.kind === 'COURSE' && row.resourceId === null) return { kind: row.kind, courseId: row.courseId, resourceId: null };
    if (row.kind === 'QUIZ_RESULT' && typeof row.resourceId === 'string' && uuid.test(row.resourceId) && typeof row.quizId === 'string' && uuid.test(row.quizId)) {
        return { kind: row.kind, courseId: row.courseId, resourceId: row.resourceId, quizId: row.quizId };
    }
    if (['LESSON', 'ASSIGNMENT', 'QUIZ', 'GRADING', 'DISCUSSION'].includes(row.kind as string) &&
        typeof row.resourceId === 'string' && uuid.test(row.resourceId)) {
        return { kind: row.kind as 'LESSON' | 'ASSIGNMENT' | 'QUIZ' | 'GRADING' | 'DISCUSSION', courseId: row.courseId, resourceId: row.resourceId };
    }
    throw protocolError();
}

function decodeNotification(value: unknown): NotificationItemModel {
    const hasDestination = isRecord(value) && Object.hasOwn(value, 'destination');
    const hasType = isRecord(value) && Object.hasOwn(value, 'type');
    const row = object(value, ['id', 'message', 'read', 'createdAt', ...(hasDestination ? ['destination'] : []), ...(hasType ? ['type'] : [])]);
    if (
        typeof row.id !== 'string' ||
        !uuid.test(row.id) ||
        typeof row.message !== 'string' ||
        row.message.trim().length === 0 ||
        typeof row.read !== 'boolean' ||
        !timestamp(row.createdAt)
    ) {
        throw protocolError();
    }
    const destination = hasDestination ? decodeDestination(row.destination) : undefined;
    const allowed: Record<string, string[]> = { CONTENT: ['COURSE', 'LESSON', 'ASSIGNMENT', 'QUIZ'], DEADLINE: ['ASSIGNMENT'],
        RESULT: ['ASSIGNMENT', 'QUIZ_RESULT'], REPLY: ['DISCUSSION'], RECOMMENDATION: ['COURSE', 'LESSON'], GRADING: ['GRADING'] };
    if (hasType && (typeof row.type !== 'string' || !Object.hasOwn(allowed, row.type) || !destination || !allowed[row.type].includes(destination.kind))) throw protocolError();
    return {
        id: row.id,
        message: row.message,
        read: row.read,
        createdAt: row.createdAt,
        ...(destination ? { destination } : {}),
        ...(hasType ? { type: row.type as NotificationItemModel['type'] } : {}),
    };
}

function decodeNotificationPage(value: unknown): NotificationPage {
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
    const content = row.content.map(decodeNotification);
    const expectedLength = Math.min(row.size, Math.max(0, row.totalElements - row.page * row.size));
    if (row.totalPages !== Math.ceil(row.totalElements / row.size) || content.length !== expectedLength ||
        new Set(content.map((item) => item.id.toLowerCase())).size !== content.length) throw protocolError();
    return {
        content,
        page: row.page,
        size: row.size,
        totalElements: row.totalElements,
        totalPages: row.totalPages,
    };
}

export function listMyNotifications(
    unreadOnly = false,
    page = 0,
    size = 20,
    options: NotificationRequestOptions = {}
): Promise<NotificationPage> {
    if (typeof unreadOnly !== 'boolean' || !integer(page, 0) || page > 2147483647 || !integer(size, 1) || size > 100) {
        return Promise.reject(new ApiError('validation', 'Please check the requested page.'));
    }
    const query = new URLSearchParams({
        unreadOnly: String(unreadOnly),
        page: String(page),
        size: String(size),
    });
    return request('/me/notifications', {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: (value) => {
            const result = decodeNotificationPage(value);
            if (result.page !== page || result.size !== size || unreadOnly && result.content.some((item) => item.read)) throw protocolError();
            return result;
        },
        query,
    });
}

/** Typed, unread, owner-scoped task activity (CT11); reading never acknowledges a notification. */
export const ACTIVITY_PAGE_SIZE = 5;
export async function readNotificationActivity(page = 0, options: NotificationRequestOptions = {}): Promise<NotificationPage> {
    return request('/me/notifications/activity', { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        query: fixedPageQuery(page, ACTIVITY_PAGE_SIZE),
        decode: value => {
            const result = decodeNotificationPage(value);
            if (result.page !== page || result.size !== ACTIVITY_PAGE_SIZE
                || result.content.some(row => row.read || !row.type || row.type === 'RECOMMENDATION')) throw protocolError();
            return result;
        } });
}

export function countUnreadNotifications(
    options: NotificationRequestOptions = {}
): Promise<UnreadCountResponse> {
    return request('/me/notifications/unread-count', {
        ...options,
        method: 'GET',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: (value) => {
            const row = object(value, ['unreadCount']);
            if (!integer(row.unreadCount, 0)) throw protocolError();
            return { unreadCount: row.unreadCount };
        },
    });
}

export function markNotificationRead(
    notificationId: string,
    options: NotificationRequestOptions = {}
): Promise<NotificationItemModel> {
    if (!uuid.test(notificationId)) return Promise.reject(new ApiError('validation', 'Please check the notification identifier.'));
    return request(`/me/notifications/${encodeURIComponent(notificationId)}/read`, {
        ...options,
        method: 'PUT',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: (value) => {
            const result = decodeNotification(value);
            if (result.id.toLowerCase() !== notificationId.toLowerCase() || !result.read) throw protocolError();
            return result;
        },
    });
}

export function markAllNotificationsRead(
    options: NotificationRequestOptions = {}
): Promise<MarkedCountResponse> {
    return request('/me/notifications/read-all', {
        ...options,
        method: 'PUT',
        auth: 'authenticated',
        expectedStatus: 200,
        decode: (value) => {
            const row = object(value, ['markedCount']);
            if (!integer(row.markedCount, 0)) throw protocolError();
            return { markedCount: row.markedCount };
        },
    });
}
