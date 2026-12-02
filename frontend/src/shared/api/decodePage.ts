import { ApiError, isRecord, protocolError } from '../types/apiTypes';
import type { PageResponse } from '../types/apiTypes';

/** Exact CT18 page envelope shared by Administrator read consumers. */
export function exactObject(value: unknown, keys: readonly string[]): Record<string, unknown> {
    if (!isRecord(value) || Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) throw protocolError();
    return value;
}
export const isUuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export const isNatural = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
export function validatePage(page: number, size: number) {
    if (!isNatural(page) || page > 2147483647 || !isNatural(size) || size < 1 || size > 100) throw new ApiError('validation', 'Check the requested page.');
}
export function decodePage<T>(value: unknown, page: number, size: number, decode: (value: unknown) => T, identity: (row: T) => string): PageResponse<T> {
    const row = exactObject(value, ['content', 'page', 'size', 'totalElements', 'totalPages']);
    if (!Array.isArray(row.content) || row.page !== page || row.size !== size || !isNatural(row.totalElements) || !isNatural(row.totalPages)
        || row.totalPages !== Math.ceil(row.totalElements / size)
        || row.content.length !== Math.min(size, Math.max(0, row.totalElements - page * size))) throw protocolError();
    const content = row.content.map(decode);
    if (new Set(content.map(item => identity(item).toLowerCase())).size !== content.length) throw protocolError();
    return { content, page, size, totalElements: row.totalElements, totalPages: row.totalPages };
}
