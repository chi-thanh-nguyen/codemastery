import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { ApiError, cancelled } from '../../../shared/types/apiTypes';
import { compareDiscussionPosts, createLessonDiscussionPost, listLessonDiscussion, reportDiscussionPost, reportLesson } from '../api/discussionApi';
import type { DiscussionRequestOptions } from '../api/discussionApi';
import type { DiscussionThread } from '../types/interactionTypes';

type Flight = { controller: AbortController; confirmed?: boolean };
type Scope = { key: string; live: boolean; read: Flight | null; mutation: Flight | null; uncertain: boolean };
type Snapshot = {
    key: string; threads: DiscussionThread[]; page: number; totalPages: number; totalElements: number;
    loading: boolean; loadingMore: boolean; pending: 'post' | 'report' | null; error: string | null; uncertain: boolean;
};
const initial = (key: string, read: boolean): Snapshot => ({ key, threads: [], page: 0, totalPages: 0, totalElements: 0,
    loading: read, loadingMore: false, pending: null, error: null, uncertain: false });
export const discussionOutcomeMessage = "We couldn't confirm whether your submission was saved. Check the current questions before deliberately trying again. A report may already exist; you can't check submitted reports here. Stopping a request does not undo it.";
const uncertainFailure = (error: unknown) => !(error instanceof ApiError) ||
    ['network', 'protocol', 'unknown-outcome', 'cancelled'].includes(error.kind) || (error.status ?? 0) >= 500;

/** CT30 ownership includes the Course, Lesson, session and effect lifetime (including StrictMode). */
export function useDiscussion(lessonId: string | undefined, pageSize = 20, courseId = '', read = true) {
    const auth = useAuth(), generation = auth.generation;
    const key = `${generation}|${courseId}|${lessonId ?? ''}|${pageSize}|${read}|${auth.isAuthenticated}`;
    const renderedKey = useRef(key); renderedKey.current = key;
    const owner = useRef<Scope | null>(null);
    const [snapshot, setSnapshot] = useState(() => initial(key, read));
    const state = snapshot.key === key ? snapshot : initial(key, read);
    const current = useCallback((scope: Scope) => scope.live && owner.current === scope && renderedKey.current === scope.key &&
        auth.isCurrent(generation), [auth.isCurrent, generation]);
    const update = useCallback((scope: Scope, patch: Partial<Snapshot>) => {
        if (current(scope)) setSnapshot(previous => ({ ...(previous.key === scope.key ? previous : initial(scope.key, read)), ...patch }));
    }, [current, read]);

    const load = useCallback(async (scope: Scope, targetPage = 0) => {
        if (!lessonId || !auth.isAuthenticated || !read || !current(scope)) return false;
        scope.read?.controller.abort();
        const flight = { controller: new AbortController() }; scope.read = flight;
        const valid = () => current(scope) && scope.read === flight && !flight.controller.signal.aborted;
        update(scope, { loading: targetPage === 0, loadingMore: targetPage > 0, error: null,
            ...(targetPage === 0 ? { threads: [], page: 0, totalPages: 0, totalElements: 0 } : {}) });
        try {
            // Offset pages are not snapshots. Re-read the entire requested prefix rather than append to
            // a pre-mutation offset. Reject observable movement; never invent stable cursor guarantees.
            const threads: DiscussionThread[] = [];
            const ids = new Set<string>();
            let total: number | null = null, pages = 0, lastPage = 0;
            for (let page = 0; page <= targetPage; page++) {
                const result = await listLessonDiscussion(lessonId, page, pageSize, { signal: flight.controller.signal, isCurrent: valid });
                if (!valid()) return false;
                if (total !== null && total !== result.totalElements || result.content.some(thread => ids.has(thread.id.toLowerCase()) || thread.replies.some(reply => ids.has(reply.id.toLowerCase()))) ||
                    threads.length > 0 && result.content.length > 0 && compareDiscussionPosts(threads[threads.length - 1], result.content[0]) < 0) {
                    throw new ApiError('validation', 'Questions changed while loading. Refresh questions to see the current list.');
                }
                total = result.totalElements; pages = result.totalPages; lastPage = page;
                for (const thread of result.content) {
                    ids.add(thread.id.toLowerCase());
                    for (const reply of thread.replies) ids.add(reply.id.toLowerCase());
                    threads.push(thread);
                }
                if (page + 1 >= pages) break;
            }
            update(scope, { threads, page: lastPage, totalPages: pages, totalElements: total ?? 0 });
            return true;
        } catch (error) {
            if (valid()) update(scope, { threads: [], totalPages: 0, totalElements: 0,
                error: error instanceof ApiError ? error.message : "Couldn't load questions. Try again." });
            return false;
        } finally {
            if (current(scope) && scope.read === flight) { scope.read = null; update(scope, { loading: false, loadingMore: false }); }
        }
    }, [lessonId, auth.isAuthenticated, pageSize, read, current, update]);

    useEffect(() => {
        const scope: Scope = { key, live: true, read: null, mutation: null, uncertain: false };
        owner.current = scope;
        setSnapshot(initial(key, read && !!lessonId && auth.isAuthenticated));
        void load(scope);
        return () => { scope.live = false; scope.read?.controller.abort(); scope.mutation?.controller.abort(); };
    }, [key, load]);

    const run = useCallback(async <T,>(kind: 'post' | 'report', operation: (options: DiscussionRequestOptions) => Promise<T>): Promise<T> => {
        const scope = owner.current;
        if (!scope || scope.key !== key || !lessonId || !auth.isAuthenticated || !current(scope)) throw cancelled();
        if (scope.mutation) throw new ApiError('validation', 'Wait for the current submission to finish.');
        if (scope.uncertain) throw new ApiError('validation', discussionOutcomeMessage);
        const flight: Flight = { controller: new AbortController() }; scope.mutation = flight;
        // Admission is synchronous, across every question/reply/report control using this owner.
        scope.read?.controller.abort(); scope.read = null;
        update(scope, { pending: kind, loading: false, loadingMore: false });
        const valid = () => current(scope) && scope.mutation === flight && !flight.controller.signal.aborted;
        try {
            const result = await operation({ signal: flight.controller.signal, isCurrent: valid });
            if (!valid()) throw cancelled();
            flight.confirmed = true;
            if (kind === 'post') await load(scope);
            if (!valid()) throw cancelled();
            return result;
        } catch (error) {
            if (!current(scope) || scope.mutation !== flight) throw cancelled();
            if (uncertainFailure(error)) {
                scope.uncertain = true;
                update(scope, { uncertain: true });
                throw new ApiError('unknown-outcome', discussionOutcomeMessage);
            }
            if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
                // A hidden parent/post and lost Lesson access share 404. Re-admit the list; this
                // failure must not tear down the otherwise independently admitted FE08 workspace.
                update(scope, { threads: [], totalPages: 0, totalElements: 0 });
                void load(scope);
            }
            throw error;
        } finally {
            if (current(scope) && scope.mutation === flight) { scope.mutation = null; update(scope, { pending: null }); }
        }
    }, [key, lessonId, auth.isAuthenticated, current, update, load]);

    const refresh = useCallback(() => {
        const scope = owner.current;
        return scope && scope.key === key && !scope.mutation ? load(scope) : Promise.resolve(false);
    }, [key, load]);
    const allowAnotherAttempt = useCallback(() => {
        const scope = owner.current;
        if (scope && scope.key === key && current(scope) && !scope.mutation) {
            scope.uncertain = false; update(scope, { uncertain: false });
        }
    }, [key, current, update]);
    const stopWaiting = useCallback(() => {
        const scope = owner.current;
        if (scope?.key === key && current(scope)) {
            if (scope.mutation?.confirmed) {
                // A decoded 201 already proves the write succeeded. Stopping only its follow-up GET
                // must never turn that known result into an ambiguous mutation or invite replay.
                scope.read?.controller.abort();
                update(scope, { error: 'Your post was saved. Refresh questions to load the current list.' });
            } else scope.mutation?.controller.abort();
        }
    }, [key, current, update]);
    const hasMore = state.page + 1 < state.totalPages;
    return {
        ...state, hasMore, isCurrent: () => { const scope = owner.current; return !!scope && scope.key === key && current(scope); }, posting: state.pending === 'post', reporting: state.pending === 'report',
        refresh, allowAnotherAttempt, stopWaiting,
        loadMore: () => {
            const scope = owner.current;
            return hasMore && !scope?.read && !scope?.mutation ? load(scope!, state.page + 1) : Promise.resolve(false);
        },
        askQuestion: (content: string) => run('post', options => createLessonDiscussionPost(lessonId!, { content }, options)),
        replyToQuestion: (parentPostId: string, content: string) => run('post', options => createLessonDiscussionPost(lessonId!, { content, parentPostId }, options)),
        submitPostReport: (postId: string, reason: string) => run('report', options => reportDiscussionPost(lessonId!, postId, { reason }, options)),
        submitLessonReport: (reason: string) => run('report', options => reportLesson(lessonId!, { reason }, options)),
    };
}
