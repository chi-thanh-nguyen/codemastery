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
