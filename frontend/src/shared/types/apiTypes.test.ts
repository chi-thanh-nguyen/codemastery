import { describe, expect, it } from 'vitest';
import { decodeTeachingAttention } from './apiTypes';
const id = '10000000-0000-4000-8000-000000000001';
const row = { courseId: id, courseTitle: 'Owned Course', count: 2 };
const page = (content: unknown[], extra = {}) => ({ content, page: 0, size: 5, totalElements: content.length, totalPages: content.length ? 1 : 0, ...extra });
describe('Teaching attention protocol', () => {
    it('keeps authoritative positive counts and ready Courses with empty problems', () => {
        expect(decodeTeachingAttention(page([row]), 0).content).toEqual([row]);
        expect(decodeTeachingAttention(page([{ courseId: id, courseTitle: 'Owned Course', problems: [] }]), 0, true).content[0].problems).toEqual([]);
    });
    it.each([
        { ...row, count: 0 }, { ...row, count: -1 }, { ...row, count: 1.2 }, { ...row, count: Number.MAX_SAFE_INTEGER + 1 },
        { ...row, courseId: 'foreign-looking text' }, { ...row, courseTitle: ' ' }, { ...row, arbitrary: true },
    ])('rejects malformed count projections', invalid => expect(() => decodeTeachingAttention(page([invalid]), 0)).toThrow());
    it.each([page([row, row]), page([row], { page: 1 }), page([row], { totalElements: 8 }), page([row], { totalPages: 2 }), page([row], { size: 100 })])('rejects mixed page bounds and duplicate Course identities', invalid => expect(() => decodeTeachingAttention(invalid, 0)).toThrow());
    it.each([null, [''], [42], 'Missing skills'])('rejects invalid readiness problems', problems => {
        expect(() => decodeTeachingAttention(page([{ courseId: id, courseTitle: 'Owned Course', problems }]), 0, true)).toThrow();
    });
    it('compares UUID identities without case-dependent duplicates', () => {
        const lower = { ...row, courseId: 'abcdef00-0000-0000-0000-000000000001' };
        expect(() => decodeTeachingAttention(page([lower, { ...lower, courseId: lower.courseId.toUpperCase() }]), 0)).toThrow();
    });
});

import { decodeResourceActivity } from './apiTypes';
describe('resource activity protocol', () => {
    const result = { id, courseId:id, courseTitle:'Course', resourceId:id, quizId:id, kind:'QUIZ_RESULT', title:'Quiz', occurredAt:'2026-12-03T08:00:00.123456Z', scorePercentage:75, body:null };
    const response = (rows:unknown[]) => ({content:rows,page:0,size:3,totalElements:rows.length,totalPages:rows.length?1:0});
    it('accepts finalized result data without notification metadata or read state', () => expect(decodeResourceActivity(response([result]),0,id,'results').content[0]).toEqual(result));
    it.each([{...result,type:'RESULT'},{...result,quizId:null},{...result,scorePercentage:null},{...result,scorePercentage:101},{...result,occurredAt:'2026-02-30T08:00:00Z'},{...result,kind:'REPLY'}])('rejects incoherent resource identities, dates, kinds and result state', row => expect(()=>decodeResourceActivity(response([row]),0,id,'results')).toThrow());
    it('rejects foreign Course data and duplicate resources',()=>{
        expect(()=>decodeResourceActivity(response([result]),0,'20000000-0000-4000-8000-000000000002','results')).toThrow();
        expect(()=>decodeResourceActivity(response([result,result]),0,id,'results')).toThrow();
    });
    it('matches Course filters case-insensitively and rejects case variants of one row', () => {
        const lower = { ...result, id: 'abcdef00-0000-0000-0000-000000000001', courseId: 'abcdef00-0000-0000-0000-000000000002' };
        expect(decodeResourceActivity(response([lower]), 0, lower.courseId.toUpperCase(), 'results').content).toEqual([lower]);
        expect(() => decodeResourceActivity(response([lower, { ...lower, id: lower.id.toUpperCase() }]), 0, undefined, 'results')).toThrow();
    });
});
