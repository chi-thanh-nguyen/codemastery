import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { ApiError } from '../../../shared/types/apiTypes';
import type { MasteryState } from '../../../shared/components/StatusPill';
import { b6ListMyRecommendations, b6ReadAdaptiveGuidance, b6ReadMasteryMap } from '../api/masteryApi';
import type {
    AdaptiveGuidanceResponse,
    Ct33Page,
    MyRecommendationResponse,
    LessonProgressLabel,
    MasteryCourseLessons,
    MasteryCourseProgress,
    MasteryMapReaders,
    MasteryMapResponse,
    RecommendationView,
    SkillView,
} from '../types/masteryTypes';

export interface MasteryMapData {
    courseTitle: string;
    adaptiveEnabled: boolean;
    placementOffered: boolean;
    skills: SkillView[];
    recommendation: RecommendationView | null;
    /** Skills whose state differs from the previous successful read in this session (D8-14). */
    updatedIds: string[];
}

/** Independently read responses that do not describe one course state; a fresh read may agree. */
export class MasterySnapshotMismatch extends Error {
    constructor() { super('The course changed while the Mastery Map was loading.'); }
}

const key = (id: string) => id.toLowerCase();
const timestamp = (value: string) => new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

/**
 * Joins the four approved reads into one view. The CT33 decoders already validate each response;
 * this checks only that the independent responses describe the same course and publication.
 * Nothing is calculated: states, scores, recommendation and lesson status are the server's values.
 */
export function reconcileMasteryMap(courseId: string, map: MasteryMapResponse, guidance: AdaptiveGuidanceResponse,
    course: MasteryCourseLessons, progress: MasteryCourseProgress): Omit<MasteryMapData, 'updatedIds'> {
    const lessons = course.syllabus.flatMap((chapter) => chapter.lessons);
    const titles = new Map(lessons.map((lesson) => [key(lesson.id), lesson.title]));
    const status = new Map(progress.lessons.map((lesson) => [key(lesson.lessonId), lesson]));
    const skillIds = new Set(map.skills.map((skill) => key(skill.id)));
    const masteredSkillIds = new Set(map.skills.filter((skill) => skill.state === 'mastered').map((skill) => key(skill.id)));
    const canonicalSkillIds = new Map(map.skills.map((skill) => [key(skill.id), skill.id]));
    const sameLessons = (ids: string[]) => ids.length === titles.size && new Set(ids.map(key)).size === ids.length && ids.every((id) => titles.has(key(id)));
    if ([map.courseId, guidance.courseId, course.id, progress.courseId].some((id) => key(id) !== key(courseId))
        || titles.size !== lessons.length
        || !sameLessons(progress.lessons.map((lesson) => lesson.lessonId))
        || !sameLessons(guidance.lessons.map((lesson) => lesson.lessonId))
        || map.adaptiveEnabled !== guidance.adaptiveEnabled
        || map.skills.some((skill) => skill.relatedLessonIds.some((id) => !titles.has(key(id))))
        || guidance.lessons.some((lesson) => lesson.unmasteredPrerequisiteSkillIds.some((id) => !skillIds.has(key(id)) || masteredSkillIds.has(key(id))))
        || guidance.currentRecommendation !== null && guidance.currentRecommendation.targetCompleted !== status.get(key(guidance.currentRecommendation.targetLessonId))?.completed) {
        throw new MasterySnapshotMismatch();
    }
    const progressLabel = (lessonId: string): LessonProgressLabel => {
        const entry = status.get(key(lessonId))!;
        return entry.masterySkipped ? 'Mastered' : entry.completed ? 'Completed' : 'Not started';
    };
    const skills: SkillView[] = map.skills.map((skill) => ({
        id: skill.id,
        name: skill.name,
        description: skill.description ?? undefined,
        state: skill.state,
        prerequisiteIds: skill.prerequisiteSkillIds.map((id) => canonicalSkillIds.get(key(id))!),
        latestScore: skill.latestScore,
        latestAssessedAtLabel: skill.latestAssessedAt === null ? undefined : timestamp(skill.latestAssessedAt),
        relatedLessons: skill.relatedLessonIds.map((id) => ({ id, title: titles.get(key(id))!, progress: progressLabel(id) })),
    }));
    const current = guidance.currentRecommendation;
    return {
        courseTitle: course.title,
        adaptiveEnabled: map.adaptiveEnabled,
        placementOffered: guidance.placementOffered,
        skills,
        recommendation: current && {
            id: `${current.type}|${key(current.targetLessonId)}|${current.recommendedAt}`,
            type: current.type,
            targetLessonId: current.targetLessonId,
            targetLessonTitle: titles.get(key(current.targetLessonId))!,
            reason: current.reason,
            createdAtLabel: timestamp(current.recommendedAt),
            targetCompleted: current.targetCompleted,
        },
    };
}

/**
 * D8-14 comparison evidence: the states of the last successful Mastery Map read for one
 * session generation, learner and course. Document memory only (never browser storage), purged
 * when the session ends and whenever a read commits under a newer generation.
 */
const previousReads = new Map<string, { generation: number; states: Map<string, MasteryState>; assessmentReturned?: boolean }>();
const readKey = (generation: number, learnerId: string, courseId: string) => `${generation}|${key(learnerId)}|${key(courseId)}`;
/** Route composition calls this only after an authoritative result read, never from navigation state. */
export function observeMasteryAssessmentResult(generation: number, learnerId: string, courseId: string) {
    const previous = previousReads.get(readKey(generation, learnerId, courseId));
    if (previous) previous.assessmentReturned = true;
}
function rememberRead(generation: number, entryKey: string, states: Map<string, MasteryState>, lifetime?: AbortSignal) {
    if (lifetime?.aborted) return;
    for (const [other, entry] of previousReads) if (entry.generation !== generation) previousReads.delete(other);
    if (!previousReads.has(entryKey)) lifetime?.addEventListener('abort', () => previousReads.delete(entryKey), { once: true });
    previousReads.set(entryKey, { generation, states });
}

interface ReadState { owner: string; data: MasteryMapData | null; error: unknown; loading: boolean }

/** Route/session-owned S14 reads. Results of an earlier owner, request or session are never shown or remembered. */
export function useMasteryMap(courseId: string, readers: MasteryMapReaders) {
    const auth = useAuth(), generation = auth.generation, learnerId = auth.user?.id ?? '', isCurrent = auth.isCurrent;
    const owner = `${generation}|${key(learnerId)}|${key(courseId)}`;
    const [revision, retry] = useState(0);
    const [state, setState] = useState<ReadState>({ owner: '', data: null, error: null, loading: true });
    const ownerRef = useRef(owner);
    const markers = useRef<{ owner: string; ids: Set<string> }>({ owner, ids: new Set() });
    useLayoutEffect(() => { ownerRef.current = owner; }, [owner]);
    const { readCourse, readProgress } = readers, lifetime = auth.sessionSignal;
    useEffect(() => {
        if (!learnerId) return;
        const controller = new AbortController();
        const current = () => !controller.signal.aborted && ownerRef.current === owner && isCurrent(generation);
        const options = { signal: controller.signal, isCurrent: current };
        setState({ owner, data: null, error: null, loading: true });
        const readAll = () => Promise.all([b6ReadMasteryMap(courseId, learnerId, options), b6ReadAdaptiveGuidance(courseId, options),
            readCourse(courseId, options), readProgress(courseId, options)])
            .then(([map, guidance, course, progress]) => reconcileMasteryMap(courseId, map, guidance, course, progress));
        // A concurrent server change between the independent reads gets one fresh read; it is never patched up.
        void readAll().catch((error: unknown) => { if (error instanceof MasterySnapshotMismatch && current()) return readAll(); throw error; })
            .then((composed) => {
                if (!current()) return;
                const entryKey = readKey(generation, learnerId, courseId), previous = previousReads.get(entryKey);
                if (markers.current.owner !== owner) markers.current = { owner, ids: new Set() };
                if (previous?.assessmentReturned) composed.skills.forEach((skill) => {
                    if (previous.states.has(key(skill.id)) && previous.states.get(key(skill.id)) !== skill.state) markers.current.ids.add(key(skill.id));
                });
                const updatedIds = composed.skills.filter((skill) => markers.current.ids.has(key(skill.id))).map((skill) => skill.id);
                rememberRead(generation, entryKey, new Map(composed.skills.map((skill) => [key(skill.id), skill.state])), lifetime);
                setState({ owner, data: { ...composed, updatedIds }, error: null, loading: false });
            })
            .catch((error: unknown) => { if (current()) setState({ owner, data: null, error, loading: false }); });
        return () => controller.abort();
    }, [owner, revision, courseId, learnerId, generation, isCurrent, readCourse, readProgress, lifetime]);
    const refresh = useCallback(() => retry((value) => value + 1), []);
    // A changed owner never exposes the previous owner's content during render.
    const visible = state.owner === owner && isCurrent(generation);
    const error = visible ? state.error : null;
    return {
        data: visible ? state.data : null,
        loading: !visible || state.loading,
        errorStatus: error instanceof ApiError ? error.status ?? null : null,
        errorMessage: !error ? null : error instanceof MasterySnapshotMismatch
            ? 'The course changed while your map was loading. Try again.' : "Couldn't load your Mastery Map. Try again.",
        refresh,
    };
}

/** Learner-level CT33 read, owned by Mastery and composed into /home by the route. */
export function useMyRecommendations() {
    const auth = useAuth(), generation = auth.generation, learnerId = auth.user?.id ?? '';
    const sessionOwner = `${generation}|${learnerId.toLowerCase()}`;
    const [page, setPage] = useState(0), [revision, setRevision] = useState(0);
    const owner = `${sessionOwner}|${page}|${revision}`;
    const activeOwner = useRef(owner), work = useRef<AbortController | null>(null);
    const [state, setState] = useState<{ owner: string; data: Ct33Page<MyRecommendationResponse> | null; error: unknown }>({ owner: '', data: null, error: null });
    // Navigation survives replacement reads; these are last-known bounds, never fresh page data.
    const [paging, setPaging] = useState<{ sessionOwner: string; pages: number; shown: boolean } | null>(null);
    useLayoutEffect(() => { activeOwner.current = owner; }, [owner]);
    useEffect(() => {
        if (!learnerId || !auth.isAuthenticated || auth.user?.role !== 'Learner') return;
        const controller = new AbortController(); work.current = controller;
        const current = () => !controller.signal.aborted && activeOwner.current === owner && work.current === controller && auth.isCurrent(generation);
        const abort = () => controller.abort();
        auth.sessionSignal?.addEventListener('abort', abort, { once: true });
        if (auth.sessionSignal?.aborted) abort();
        setState({ owner, data: null, error: null });
        if (current()) void b6ListMyRecommendations(page, 20, { signal: controller.signal, isCurrent: current }).then(data => {
            if (!current()) return;
            setPaging(previous => ({ sessionOwner, pages: data.totalPages,
                shown: data.totalPages > 1 || previous?.sessionOwner === sessionOwner && previous.shown }));
            // Recover a page removed by a concurrent leave/completion without inventing a row.
            if (page > 0 && page >= data.totalPages) { setPage(Math.max(0, data.totalPages - 1)); return; }
            setState({ owner, data, error: null });
        }).catch((error: unknown) => { if (current()) setState({ owner, data: null, error }); });
        return () => { controller.abort(); auth.sessionSignal?.removeEventListener('abort', abort); };
    }, [owner]);
    const current = state.owner === owner && auth.isCurrent(generation) && auth.isAuthenticated && auth.user?.role === 'Learner';
    const data = current ? state.data : null, error = current ? state.error : null;
    const replace = (nextPage?: number) => {
        if (!auth.isCurrent(generation)) return;
        work.current?.abort();
        if (nextPage !== undefined) setPage(nextPage);
        setRevision(n => n + 1);
    };
    return { data, error, loading: !data && !error, retry: () => replace(),
        paging: paging?.sessionOwner === sessionOwner && paging.shown && auth.isCurrent(generation)
            && auth.isAuthenticated && auth.user?.role === 'Learner' ? { page, pages: paging.pages,
                previous: page > 0 ? () => replace(page - 1) : undefined,
                next: data && page + 1 < data.totalPages ? () => replace(page + 1) : undefined } : undefined };
}
