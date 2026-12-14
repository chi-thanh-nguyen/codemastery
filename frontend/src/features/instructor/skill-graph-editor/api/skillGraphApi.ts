import { request } from '../../../../shared/api/httpClient';
import { decodeTeachingAttention, fixedPageQuery, isRecord, protocolError, TEACHING_PAGE_SIZE } from '../../../../shared/types/apiTypes';
import type { PagedReadOptions } from '../../../../shared/types/apiTypes';

/*
 * CT05 owner skill-graph client (ADR005; OpenAPI `getOwnedSkillGraph`, `createCourseSkill`,
 * `updateCourseSkill`, `deleteCourseSkill`, `addCoursePrerequisite`, `removeCoursePrerequisite`,
 * `mapCourseLessonSkill`, `unmapCourseLessonSkill`; implemented by AD07 #165).
 * Settings consume AD08 through the same session-owned transport (ADR005 §§13–17).
 */
export interface SkillGraphSkill { id: string; name: string; description: string | null }
export interface SkillGraphPrerequisite { skillId: string; prerequisiteSkillId: string }
export interface SkillGraphMapping { lessonId: string; skillId: string }
export interface OwnedSkillGraph {
    courseId: string;
    /** Sorted by lowercase UUID text, as returned. */
    skills: SkillGraphSkill[];
    prerequisites: SkillGraphPrerequisite[];
    mappings: SkillGraphMapping[];
}
export interface SkillWritePayload { name: string; description: string | null }
export interface SkillGraphRequestOptions { signal?: AbortSignal; isCurrent?: () => boolean }

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);
const text = (value: unknown): value is string => typeof value === 'string' && /\S/.test(value);
const same = (left: string, right: string) => left.toLowerCase() === right.toLowerCase();

function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
    if (!isRecord(value) || Object.keys(value).length !== keys.length || !keys.every((key) => Object.hasOwn(value, key))) throw protocolError();
    return value;
}

function decodeSkill(value: unknown, expectedId?: string): SkillGraphSkill {
    const skill = exact(value, ['id', 'name', 'description']);
    if (!id(skill.id) || (expectedId !== undefined && !same(skill.id, expectedId)) ||
        !text(skill.name) || (skill.description !== null && !text(skill.description))) {
        throw protocolError();
    }
    return { id: skill.id, name: skill.name, description: skill.description as string | null };
}

function decodeGraph(courseId: string) {
    return (value: unknown): OwnedSkillGraph => {
        const row = exact(value, ['courseId', 'skills', 'prerequisites', 'mappings']);
        if (!id(row.courseId) || !same(row.courseId, courseId) ||
            !Array.isArray(row.skills) || !Array.isArray(row.prerequisites) || !Array.isArray(row.mappings)) throw protocolError();
        const known = new Set<string>();
        const skills = row.skills.map((item) => {
            const decoded = decodeSkill(item);
            if (known.has(decoded.id.toLowerCase())) throw protocolError();
            known.add(decoded.id.toLowerCase());
            return decoded;
        });
        // Every edge and mapping refers to a skill of this graph.
        const member = (skillId: unknown): skillId is string => id(skillId) && known.has(skillId.toLowerCase());
        const prerequisites = row.prerequisites.map((item) => {
            const edge = exact(item, ['skillId', 'prerequisiteSkillId']);
            if (!member(edge.skillId) || !member(edge.prerequisiteSkillId)) throw protocolError();
            return { skillId: edge.skillId, prerequisiteSkillId: edge.prerequisiteSkillId };
        });
        const mappings = row.mappings.map((item) => {
            const mapping = exact(item, ['lessonId', 'skillId']);
            if (!id(mapping.lessonId) || !member(mapping.skillId)) throw protocolError();
            return { lessonId: mapping.lessonId, skillId: mapping.skillId };
        });
        return { courseId: row.courseId, skills, prerequisites, mappings };
    };
}

const courseBase = (courseId: string) => `/courses/${encodeURIComponent(courseId)}`;

/** `getOwnedSkillGraph`: every skill, prerequisite and Lesson mapping of an owned Course, unpaginated. */
export function getOwnedSkillGraph(courseId: string, options: SkillGraphRequestOptions = {}): Promise<OwnedSkillGraph> {
    return request(`${courseBase(courseId)}/skill-graph`, { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        decode: decodeGraph(courseId) });
}

/** `createCourseSkill`: creates a new skill in the course's skill graph (201). */
export function createCourseSkill(courseId: string, payload: SkillWritePayload, options: SkillGraphRequestOptions = {}): Promise<SkillGraphSkill> {
    return request(`${courseBase(courseId)}/skills`, { ...options, method: 'POST', auth: 'authenticated', expectedStatus: 201,
        body: payload, decode: (value) => decodeSkill(value) });
}

/** `updateCourseSkill`: replaces a skill's name and optional description (200). */
export function updateCourseSkill(courseId: string, skillId: string, payload: SkillWritePayload, options: SkillGraphRequestOptions = {}): Promise<SkillGraphSkill> {
    return request(`${courseBase(courseId)}/skills/${encodeURIComponent(skillId)}`, { ...options, method: 'PUT', auth: 'authenticated', expectedStatus: 200,
        body: payload, decode: (value) => decodeSkill(value, skillId) });
}

/** `deleteCourseSkill`: deletes an unreferenced skill (204; 409 when referenced). */
export function deleteCourseSkill(courseId: string, skillId: string, options: SkillGraphRequestOptions = {}): Promise<void> {
    return request(`${courseBase(courseId)}/skills/${encodeURIComponent(skillId)}`, { ...options, method: 'DELETE', auth: 'authenticated', expectedStatus: 204, responseMode: 'no-content' });
}

/** `addCoursePrerequisite`: idempotent prerequisite edge write; cycles and self-edges are rejected (204). */
export function addCoursePrerequisite(courseId: string, skillId: string, prerequisiteSkillId: string, options: SkillGraphRequestOptions = {}): Promise<void> {
    return request(`${courseBase(courseId)}/skills/${encodeURIComponent(skillId)}/prerequisites/${encodeURIComponent(prerequisiteSkillId)}`,
        { ...options, method: 'PUT', auth: 'authenticated', expectedStatus: 204, responseMode: 'no-content' });
}

/** `removeCoursePrerequisite`: idempotent prerequisite edge removal (204). */
export function removeCoursePrerequisite(courseId: string, skillId: string, prerequisiteSkillId: string, options: SkillGraphRequestOptions = {}): Promise<void> {
    return request(`${courseBase(courseId)}/skills/${encodeURIComponent(skillId)}/prerequisites/${encodeURIComponent(prerequisiteSkillId)}`,
        { ...options, method: 'DELETE', auth: 'authenticated', expectedStatus: 204, responseMode: 'no-content' });
}

/** `mapCourseLessonSkill`: idempotent Lesson → Skill mapping (204). */
export function mapCourseLessonSkill(courseId: string, lessonId: string, skillId: string, options: SkillGraphRequestOptions = {}): Promise<void> {
    return request(`${courseBase(courseId)}/lessons/${encodeURIComponent(lessonId)}/skills/${encodeURIComponent(skillId)}`,
        { ...options, method: 'PUT', auth: 'authenticated', expectedStatus: 204, responseMode: 'no-content' });
}

/** `unmapCourseLessonSkill`: idempotent Lesson → Skill unmapping (204). */
export function unmapCourseLessonSkill(courseId: string, lessonId: string, skillId: string, options: SkillGraphRequestOptions = {}): Promise<void> {
    return request(`${courseBase(courseId)}/lessons/${encodeURIComponent(lessonId)}/skills/${encodeURIComponent(skillId)}`,
        { ...options, method: 'DELETE', auth: 'authenticated', expectedStatus: 204, responseMode: 'no-content' });
}


import type { AdaptiveSettings, AdaptiveSettingsPolicy, AdaptiveSettingsWrite } from '../types/skillGraphTypes';
import type { ResponseWithMetadata } from '../../../../shared/api/httpClient';

const int32 = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647;
function gcd(a: number, b: number): number { while (b) { const next = a % b; a = b; b = next; } return a; }
function rational(value: unknown) {
    const r = exact(value, ['numerator', 'denominator']);
    if (!int32(r.numerator) || !int32(r.denominator) || r.numerator > r.denominator || gcd(r.numerator, r.denominator) !== 1) throw protocolError();
    return { numerator: r.numerator, denominator: r.denominator };
}
function decodeSettings(courseId: string) {
    return (value: unknown): AdaptiveSettings => {
        const row = exact(value, ['courseId', 'adaptiveEnabled', 'policy']);
        if (!id(row.courseId) || !same(row.courseId, courseId) || typeof row.adaptiveEnabled !== 'boolean') throw protocolError();
        let policy: AdaptiveSettingsPolicy | null = null;
        if (row.policy !== null) {
            const p = exact(row.policy, ['weak', 'mastered', 'minimumQuestionsPerSkill']);
            const weak = rational(p.weak), mastered = rational(p.mastered);
            if (!int32(p.minimumQuestionsPerSkill) || BigInt(weak.numerator) * BigInt(mastered.denominator) >= BigInt(mastered.numerator) * BigInt(weak.denominator)) throw protocolError();
            policy = { weak, mastered, minimumQuestionsPerSkill: p.minimumQuestionsPerSkill };
        } else if (row.adaptiveEnabled) throw protocolError();
        return { courseId: row.courseId, adaptiveEnabled: row.adaptiveEnabled, policy };
    };
}
/** A single strong entity-tag, verbatim; never a list, wildcard, weak or repaired tag. */
export function isStrongSettingsETag(value: unknown): value is string {
    return typeof value === 'string' && /^"[\x21\x23-\x7e\x80-\xff]*"$/.test(value);
}
export async function getCourseAdaptiveSettings(courseId: string, options: SkillGraphRequestOptions = {}): Promise<ResponseWithMetadata<AdaptiveSettings> & { etag: string }> {
    const pair = await request(`${courseBase(courseId)}/adaptive-settings`, { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        responseMode: 'json-with-metadata', decode: decodeSettings(courseId) });
    if (!isStrongSettingsETag(pair.etag)) throw protocolError();
    return { body: pair.body, etag: pair.etag };
}
export function replaceCourseAdaptiveSettings(courseId: string, payload: AdaptiveSettingsWrite, etag: string, options: SkillGraphRequestOptions = {}): Promise<AdaptiveSettings> {
    if (!isStrongSettingsETag(etag)) return Promise.reject(protocolError());
    return request(`${courseBase(courseId)}/adaptive-settings`, { ...options, method: 'PUT', auth: 'authenticated', expectedStatus: 200,
        headers: { 'If-Match': etag }, body: payload, decode: value => { const decoded = decodeSettings(courseId)(value); if (decoded.policy === null) throw protocolError(); return decoded; } });
}

/** CT16-TEACHING-ATTENTION: adaptive readiness problems per owned Course. */
export async function readTeachingReadiness(page: number, options: PagedReadOptions = {}) {
    return request('/me/teaching/readiness', { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200,
        query: fixedPageQuery(page, TEACHING_PAGE_SIZE), decode: value => decodeTeachingAttention(value, page, true) });
}
