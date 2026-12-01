import { request } from '../../../shared/api/httpClient';
import { isRecord, protocolError } from '../../../shared/types/apiTypes';
import type { AdaptiveGuidanceResponse, MasteryMapResponse, MasterySkillResponse } from '../types/masteryTypes';

interface ReadOptions { signal?: AbortSignal; isCurrent?: () => boolean }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (v: unknown): v is string => typeof v === 'string' && uuid.test(v);
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.every(id) && new Set(v.map(x => x.toLowerCase())).size === v.length;
function object(v: unknown, keys: string[]) {
    if (!isRecord(v) || Object.keys(v).length !== keys.length || !keys.every(k => Object.hasOwn(v, k))) throw protocolError();
    return v;
}
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
// RFC3339 date-time, with a real calendar date and explicit timezone. Date.parse alone
// normalizes impossible dates (for example February 30) instead of rejecting them.
const time = (v: unknown): v is string => {
    if(typeof v!=='string') return false;
    const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/.exec(v);
    if(!m) return false;
    const [year,month,day,hour,minute,second]=m.slice(1,7).map(Number);
    const days=[31,year%4===0&&(year%100!==0||year%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
    return month>=1 && month<=12 && day>=1 && day<=days[month-1] && hour<24 && minute<60 && second<60
        && (m[7]==='Z' || Number(m[7].slice(1,3))<24 && Number(m[7].slice(4))<60) && Number.isFinite(Date.parse(v));
};
export function b6ReadMasteryMap(courseId: string, learnerId: string, options: ReadOptions = {}): Promise<MasteryMapResponse> {
    return request(`/courses/${encodeURIComponent(courseId)}/mastery-map`, { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: value => {
        const row = object(value, ['courseId', 'learnerId', 'adaptiveEnabled', 'skills']);
        if (!id(row.courseId) || row.courseId.toLowerCase() !== courseId.toLowerCase() || !id(row.learnerId) || row.learnerId.toLowerCase() !== learnerId.toLowerCase() || typeof row.adaptiveEnabled !== 'boolean' || !Array.isArray(row.skills)) throw protocolError();
        const skills = row.skills.map((v): MasterySkillResponse => {
            const s = object(v, ['id','name','description','state','prerequisiteSkillIds','relatedLessonIds','latestScore','latestAssessedAt']);
            if (!id(s.id) || !text(s.name) || s.description !== null && !text(s.description) || !['unknown','learning','mastered','weak'].includes(s.state as string)
                || !ids(s.prerequisiteSkillIds) || !ids(s.relatedLessonIds) || s.prerequisiteSkillIds.some(p => p.toLowerCase() === (s.id as string).toLowerCase())
                || s.latestScore !== null && (typeof s.latestScore !== 'number' || !Number.isFinite(s.latestScore) || s.latestScore < 0 || s.latestScore > 100)
                || s.latestAssessedAt !== null && !time(s.latestAssessedAt) || (s.latestScore === null) !== (s.latestAssessedAt === null)) throw protocolError();
            return s as unknown as MasterySkillResponse;
        });
        if (!ids(skills.map(s => s.id))) throw protocolError();
        const byId = new Map(skills.map(s => [s.id.toLowerCase(), s]));
        const done = new Set<string>(), visiting = new Set<string>();
        function visit(key: string) {
            if (visiting.has(key)) throw protocolError();
            if (done.has(key)) return;
            const s = byId.get(key); if (!s) throw protocolError();
            visiting.add(key); s.prerequisiteSkillIds.forEach(p => visit(p.toLowerCase())); visiting.delete(key); done.add(key);
        }
        skills.forEach(s => visit(s.id.toLowerCase()));
        return { courseId: row.courseId, learnerId: row.learnerId, adaptiveEnabled: row.adaptiveEnabled, skills };
    } });
}
export function b6ReadAdaptiveGuidance(courseId: string, options: ReadOptions = {}): Promise<AdaptiveGuidanceResponse> {
    return request(`/courses/${encodeURIComponent(courseId)}/adaptive-guidance`, { ...options, method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: value => {
        const r = object(value, ['courseId','adaptiveEnabled','placementOffered','placementQuizId','currentRecommendation','lessons']);
        if (!id(r.courseId) || r.courseId.toLowerCase() !== courseId.toLowerCase() || typeof r.adaptiveEnabled !== 'boolean' || typeof r.placementOffered !== 'boolean'
            || r.placementQuizId !== null && !id(r.placementQuizId) || r.placementOffered !== (r.placementQuizId !== null) || !Array.isArray(r.lessons)) throw protocolError();
        const lessons = r.lessons.map(v => { const l = object(v, ['lessonId','unmasteredPrerequisiteSkillIds']); if (!id(l.lessonId) || !ids(l.unmasteredPrerequisiteSkillIds)) throw protocolError(); return {lessonId:l.lessonId, unmasteredPrerequisiteSkillIds:l.unmasteredPrerequisiteSkillIds}; });
        if (!ids(lessons.map(l => l.lessonId))) throw protocolError();
        let currentRecommendation: AdaptiveGuidanceResponse['currentRecommendation'] = null;
        if (r.currentRecommendation !== null) {
            const c = object(r.currentRecommendation,['type','targetLessonId','reason','recommendedAt','targetCompleted']);
            if (c.type !== 'continue' && c.type !== 'remedial' || !id(c.targetLessonId) || !text(c.reason) || !time(c.recommendedAt) || typeof c.targetCompleted !== 'boolean'
                || c.targetCompleted && c.type !== 'remedial' || !lessons.some(l => l.lessonId.toLowerCase() === (c.targetLessonId as string).toLowerCase())) throw protocolError();
            currentRecommendation = c as unknown as NonNullable<AdaptiveGuidanceResponse['currentRecommendation']>;
        }
        if (!r.adaptiveEnabled && (r.placementOffered || currentRecommendation || lessons.some(l => l.unmasteredPrerequisiteSkillIds.length))) throw protocolError();
        return {courseId:r.courseId,adaptiveEnabled:r.adaptiveEnabled,placementOffered:r.placementOffered,placementQuizId:r.placementQuizId as string|null,currentRecommendation,lessons};
    } });
}
