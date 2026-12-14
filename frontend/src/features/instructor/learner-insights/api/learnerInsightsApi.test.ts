// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bindAuthSession } from '../../../../shared/api/httpClient';
import * as api from './learnerInsightsApi';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const c = id(1), l = id(2), q = id(3), a = id(4), s = id(5);
const at = '2026-11-30T10:00:00.123456Z';
const learner = { learnerId: l, displayName: null, membershipStatus: 'active', completedLessons: 1, totalLessons: 3, progressPercentage: 33,
    masteryCounts: { unknown: 1, learning: 0, mastered: 0, weak: 0 }, currentRecommendation: null };
const skill = { id: s, name: 'Loops', description: null, state: 'unknown', prerequisiteSkillIds: [], relatedLessonIds: [id(6)], latestScore: null, latestAssessedAt: null };
const map = { courseId: c, learnerId: l, adaptiveEnabled: false, skills: [skill] };
const answer = { questionId: id(7), position: 1, prompt: 'Select\n the answer', kind: 'single_choice', options: ['A', 'B'], selectedOptions: [true, false], correct: true };
const result = { courseId: c, quizId: q, attemptId: a, attemptNumber: 1, status: 'submitted', startedAt: '2026-11-30T09:00:00Z', expiresAt: '2026-11-30T11:00:00Z', submittedAt: at, scorePercentage: 100, answers: [answer] };
const attempt = { attemptId: a, quizId: q, quizTitle: 'Quiz', quizKind: 'test', attemptNumber: 1, submittedAt: at, scorePercentage: 100 };
const rec = { id: id(8), type: 'remedial', targetLessonId: id(6), reason: '  Verbatim\nreason.  ', recommendedAt: at };
const page = (content: unknown[], extra = {}) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: content.length ? 1 : 0, ...extra });
let fetcher: ReturnType<typeof vi.fn>, unbind: () => void;
const reply = (value: unknown) => fetcher.mockResolvedValue(new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } }));
beforeEach(() => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080'); fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    unbind = bindAuthSession({ capture: () => ({ generation: 1, accessToken: 'synthetic', expiresAt: performance.now() + 60000 }), isCurrent: () => true, invalidate: vi.fn() });
});
afterEach(() => { unbind(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
it('binds each approved FE19 operation through the authenticated shared transport', async () => {
    const cases: [string, unknown, () => Promise<unknown>][] = [
        ['/instructor/courses', page([{ id: c, title: 'Course', description: 'Description', publicationStatus: 'published' }]), () => api.listOwnedCoursesForInsights(0, 20)],
        [`/instructor/courses/${c}/learners`, page([learner]), () => api.listCourseLearners(c)],
        [`/instructor/courses/${c}/learners/${l}`, learner, () => api.readCourseLearner(c, l)],
        [`/instructor/courses/${c}/learners/${l}/mastery-map`, map, () => api.readLearnerMasteryMap(c, l)],
        [`/instructor/courses/${c}/learners/${l}/recommendations`, page([rec]), () => api.listLearnerRecommendations(c, l)],
        [`/instructor/courses/${c}/learners/${l}/attempts`, page([attempt]), () => api.listLearnerAttempts(c, l)],
        [`/courses/${c}/quizzes/${q}/owned-attempts/${a}/result`, result, () => api.readOwnedAttemptResult(c, q, a)],
    ];
    for (const [path, body, read] of cases) {
        reply(body); expect(await read()).toEqual(body);
        const [url, options] = fetcher.mock.calls.at(-1)!;
        expect(new URL(url).pathname).toBe(`/api${path}`); expect(options.method).toBe('GET'); expect(options.credentials).toBe('omit');
        expect(options.headers.get('Authorization')).toBe('Bearer synthetic'); expect(options.cache).toBe('no-store');
    }
});
it.each([
    { prerequisiteSkillIds: [null] }, { relatedLessonIds: [null] }, { relatedLessonIds: ['bad'] }, { relatedLessonIds: [id(6), id(6).toUpperCase()] },
    { prerequisiteSkillIds: [s] }, { prerequisiteSkillIds: [id(99)] }, { state: 'skippable' }, { latestScore: 101, latestAssessedAt: at },
    { latestScore: 0 }, { latestAssessedAt: at }, { latestScore: -1, latestAssessedAt: at }, { latestScore: 0.123, latestAssessedAt: at },
    { latestScore: 0, latestAssessedAt: '2026-02-30T00:00:00Z' }, { latestScore: 0, latestAssessedAt: '2026-11-30' }, { name: '' }, { description: '' },
])('rejects malformed skill %# (CR-01)', async patch => { reply({ ...map, skills: [{ ...skill, ...patch }] }); await expect(api.readLearnerMasteryMap(c, l)).rejects.toMatchObject({ kind: 'protocol' }); });
it.each([{ courseId: q }, { learnerId: q }, { skills: [skill, skill] }, { adaptiveEnabled: null }, { skills: [{ ...skill, prerequisiteSkillIds: [id(9)] }, { ...skill, id: id(9), prerequisiteSkillIds: [s] }] }])('rejects foreign identities and corrupt graphs %#', async patch => {
    reply({ ...map, ...patch }); await expect(api.readLearnerMasteryMap(c, l)).rejects.toMatchObject({ kind: 'protocol' });
});
it('preserves disabled-mode records, null evidence and valid zero evidence', async () => { reply({ ...map, skills: [skill, { ...skill, id: id(9), prerequisiteSkillIds: [s], latestScore: 0, latestAssessedAt: at }] }); expect((await api.readLearnerMasteryMap(c, l)).skills[1].latestScore).toBe(0); });
it.each([
    { learnerId: q }, { membershipStatus: 'left' }, { completedLessons: 4 }, { progressPercentage: 34 }, { displayName: '' }, { currentRecommendation: undefined },
    { currentRecommendation: { type: 'skip', recommendedAt: at } }, { currentRecommendation: { type: 'continue', recommendedAt: 'bad' } },
    { masteryCounts: { unknown: -1, learning: 0, mastered: 0, weak: 0 } }, { unsupported: 'field' },
])('rejects malformed learner or identity %#', async patch => { reply({ ...learner, ...patch }); await expect(api.readCourseLearner(c, l)).rejects.toMatchObject({ kind: 'protocol' }); });
it.each([{ page: 1 }, { size: 21 }, { totalPages: 2 }, { totalElements: 2 }, { totalElements: -1 }, { content: [learner, learner] }, { size: 0 }])('rejects inconsistent page metadata/content %#', async patch => {
    reply(page([learner], patch)); await expect(api.listCourseLearners(c)).rejects.toMatchObject({ kind: 'protocol' });
});
it('accepts a beyond-last empty page and a partial final page with exact totals', async () => {
    reply(page([], { page: 2, totalElements: 21, totalPages: 2 })); expect((await api.listLearnerRecommendations(c, l, 2)).content).toEqual([]);
    reply(page([rec], { page: 1, totalElements: 21, totalPages: 2 })); expect((await api.listLearnerRecommendations(c, l, 1)).totalElements).toBe(21);
});
it.each([
    { options: [{}] }, { options: ['A', ''] }, { selectedOptions: ['false', false] }, { selectedOptions: [false] }, { selectedOptions: [true, true] },
    { questionId: 'bad' }, { position: 0 }, { kind: 'essay' }, { prompt: ' ' }, { correctOptions: [true, false] }, { answerKey: 'A' },
    { kind: 'true_false' }, { selectedOptions: [false, false], correct: true },
])('rejects malformed answer/mask or answer-key field %# (CR-01)', async patch => { reply({ ...result, answers: [{ ...answer, ...patch }] }); await expect(api.readOwnedAttemptResult(c, q, a)).rejects.toMatchObject({ kind: 'protocol' }); });
it.each([{ courseId: l }, { quizId: l }, { attemptId: l }, { scorePercentage: 101 }, { scorePercentage: 0 }, { status: 'active' }, { submittedAt: '2026-11-30T12:00:00Z' }, { expiresAt: result.startedAt }, { answers: [] }, { answers: [answer, answer] }, { correctOptions: [] }])('rejects malformed submitted result %#', async patch => {
    reply({ ...result, ...patch }); await expect(api.readOwnedAttemptResult(c, q, a)).rejects.toMatchObject({ kind: 'protocol' });
});
it('preserves captured order with position gaps and permits unanswered incorrect masks', async () => {
    const body = { ...result, scorePercentage: 50, answers: [answer, { ...answer, questionId: id(20), position: 3, selectedOptions: [false, false], correct: false }] };
    reply(body); expect(await api.readOwnedAttemptResult(c, q, a)).toEqual(body);
    reply({ ...body, answers: [...body.answers].reverse() }); await expect(api.readOwnedAttemptResult(c, q, a)).rejects.toMatchObject({ kind: 'protocol' });
});
it('keeps history wire order, nanosecond precision, Test-out and verbatim reasons', async () => {
    const content = [{ ...rec, id: id(10), recommendedAt: '2026-11-30T10:00:00.123456789Z' }, { ...rec, id: id(11), type: 'skip', recommendedAt: '2026-11-30T10:00:00.123456789Z' }, rec];
    reply(page(content)); expect((await api.listLearnerRecommendations(c, l)).content).toEqual(content);
    reply(page([...content].reverse())); await expect(api.listLearnerRecommendations(c, l)).rejects.toMatchObject({ kind: 'protocol' });
});
it.each([{ quizId: 'bad' }, { quizKind: 'exam' }, { attemptNumber: 0 }, { scorePercentage: 100.001 }, { submittedAt: 'not-time' }])('rejects malformed attempt summary %#', async patch => {
    reply(page([{ ...attempt, ...patch }])); await expect(api.listLearnerAttempts(c, l)).rejects.toMatchObject({ kind: 'protocol' });
});
it.each([[-1, 20], [0, 101], [0.5, 20]])('rejects invalid page arguments %s/%s before send', async (p, size) => {
    expect(() => api.listCourseLearners(c, p, size)).toThrow(); await expect(api.listLearnerAttempts(c, l, p, size)).rejects.toMatchObject({ kind: 'validation' });
    await expect(api.listLearnerRecommendations(c, l, p, size)).rejects.toMatchObject({ kind: 'validation' }); expect(fetcher).not.toHaveBeenCalled();
});
it('rejects invalid resource IDs before sending', () => { expect(() => api.readCourseLearner('bad', l)).toThrow(); expect(() => api.readOwnedAttemptResult(c, 'bad', a)).toThrow(); expect(fetcher).not.toHaveBeenCalled(); });
