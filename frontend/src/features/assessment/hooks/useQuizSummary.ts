import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { isRecord } from '../../../shared/types/apiTypes';
import { listLearnerQuizzes, validQuizId } from '../api/quizApi';
import type { B3QuizSummary } from '../types/assessmentTypes';

/** Deliberately regenerated on reload; history state from another document is a hint only. */
export const CURRENT_DOC_INSTANCE = globalThis.crypto.randomUUID();
interface CourseCache { rows: Map<string, B3QuizSummary>; controller?: AbortController; flight?: Promise<void>; users: number }
const caches = new Map<string, CourseCache>();
const cacheKey = (generation: number, course: string) => `${generation}|${course.toLowerCase()}`;
export function rememberQuizSummaries(generation: number, course: string, rows: B3QuizSummary[], lifetime?: AbortSignal) {
    if (lifetime?.aborted) return;
    const key = cacheKey(generation, course);
    let cache = caches.get(key);
    if (!cache) {
        cache = { rows: new Map(), users: 0 }; caches.set(key, cache);
        lifetime?.addEventListener('abort', () => { cache?.controller?.abort(); caches.delete(key); }, { once: true });
    }
    rows.forEach(row => cache!.rows.set(row.id.toLowerCase(), row));
    return cache;
}
export function cachedQuizSummary(generation: number, course: string, quiz: string) {
    return caches.get(cacheKey(generation, course))?.rows.get(quiz.toLowerCase()) ?? null;
}
/** One bounded sequential course lookup, shared by mounted consumers and cancelled with its last owner. */
export function useQuizSummary(course: string, quiz: string, revision = 0, navigation?: unknown) {
    const auth = useAuth(), generation = auth.generation;
    const [state, setState] = useState<{ key: string; summary: B3QuizSummary | null; loading: boolean }>({ key: '', summary: null, loading: true });
    const key = `${generation}|${course}|${quiz}|${revision}`;
    useEffect(() => {
        if (!validQuizId(course) || !validQuizId(quiz)) { setState({ key, summary: null, loading: false }); return; }
        let active = true;
        const navigationRow = currentDocumentSummary(navigation, course, quiz, generation, auth.user?.id);
        if (navigationRow && !cachedQuizSummary(generation, course, quiz)) rememberQuizSummaries(generation, course, [navigationRow], auth.sessionSignal);
        const cache = rememberQuizSummaries(generation, course, [], auth.sessionSignal)!;
        if (!cache) return;
        const held = cache.rows.get(quiz.toLowerCase());
        if (held) { setState({ key, summary: held, loading: false }); return; }
        setState({ key, summary: null, loading: true }); cache.users++;
        if (!cache.flight) {
            const controller = new AbortController(); cache.controller = controller;
            const current = () => !controller.signal.aborted && auth.isCurrent(generation);
            cache.flight = (async () => {
                const options = { signal: controller.signal, isCurrent: current };
                const first = await listLearnerQuizzes(course, 0, 100, options);
                if (!current()) return;
                rememberQuizSummaries(generation, course, first.content, auth.sessionSignal);
                // First-response bound, never extended by concurrent publications.
                for (let page = 1; page < first.totalPages; page++) {
                    if (!current()) return;
                    const next = await listLearnerQuizzes(course, page, 100, options);
                    if (!current()) return;
                    rememberQuizSummaries(generation, course, next.content, auth.sessionSignal);
                }
            })().catch(() => undefined).finally(() => { if (cache.controller === controller) { cache.flight = undefined; cache.controller = undefined; } });
        }
        void cache.flight.then(() => {
            if (active && auth.isCurrent(generation)) setState({ key, summary: cache.rows.get(quiz.toLowerCase()) ?? null, loading: false });
        });
        return () => { active = false; if (--cache.users === 0) { cache.controller?.abort(); cache.controller = undefined; cache.flight = undefined; } };
    }, [key, navigation]);
    return state.key === key ? state : { summary: null, loading: true };
}

export function currentQuizNavigation(navigation: unknown, generation: number, userId?: string): navigation is Record<string, unknown> {
    return isRecord(navigation) && navigation.docInstance === CURRENT_DOC_INSTANCE && navigation.sessionGeneration === generation
        && !!userId && typeof navigation.userId === 'string' && navigation.userId.toLowerCase() === userId.toLowerCase();
}
function currentDocumentSummary(navigation: unknown, course: string, quiz: string, generation: number, userId?: string): B3QuizSummary | null {
    if (!currentQuizNavigation(navigation, generation, userId) || !isRecord(navigation.quizSummary)) return null;
    const q = navigation.quizSummary;
    const keys = ['id', 'courseId', 'title', 'kind', 'timeLimitSeconds', 'published', 'questionCount'];
    const int = (v: unknown, min: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= 2147483647;
    if (Object.keys(q).length !== keys.length || !keys.every(k => Object.hasOwn(q, k)) || !validQuizId(q.id) || !validQuizId(q.courseId)
        || q.id.toLowerCase() !== quiz.toLowerCase() || q.courseId.toLowerCase() !== course.toLowerCase() || typeof q.title !== 'string' || !q.title.trim()
        || !['diagnostic', 'practice', 'test'].includes(q.kind as string) || !int(q.questionCount, 0) || !int(q.timeLimitSeconds, 1) || q.published !== true) return null;
    return { ...q } as unknown as B3QuizSummary;
}
