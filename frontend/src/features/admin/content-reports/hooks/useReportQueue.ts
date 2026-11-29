import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { ApiError } from '../../../../shared/types/apiTypes';
import { decideContentReport, listContentReports } from '../api/adminReportApi';
import type { ModerationDecisionWrite, ModerationReportPage, ModerationReportStatus } from '../types/contentReportTypes';

interface Query { status: ModerationReportStatus; page: number; size: number }
interface Selection { id: string; instance: number; snapshot: ModerationReportPage }
interface Feedback { severity: 'success' | 'warning' | 'error' | 'info'; message: string }
const initial: Query = { status: 'open', page: 0, size: 20 };
const cancelled = (error: unknown) => error instanceof ApiError && error.kind === 'cancelled';
const failure = (error: unknown) => error instanceof ApiError ? error.message : 'The request could not be completed. Please try again.';

/** One route/session owner. Reads can be superseded; a decision is admitted synchronously and never replayed. */
export function useReportQueue() {
    const auth = useAuth(), generation = auth.generation;
    const [query, setQuery] = useState(initial), [revision, setRevision] = useState(0);
    const [list, setList] = useState<{ query: Query; revision: number; generation: number; data?: ModerationReportPage; error?: string } | null>(null);
    const [feedback, setFeedback] = useState<Feedback | null>(null);
    const [selectedOwner, setSelectedOwner] = useState<Selection | null>(null);
    const [pending, setPending] = useState<string | null>(null);
    const selection = useRef<Selection | null>(null), selectionSequence = useRef(0);
    const snapshot = useRef<ModerationReportPage | null>(null);
    const clearSelection = () => { selection.current = null; setSelectedOwner(null); };
    const alive = useRef(false), read = useRef<AbortController | null>(null), mutation = useRef<AbortController | null>(null);
    const latest = useRef({ generation, query, revision });
    latest.current = { generation, query, revision };
    const current = useCallback(() => alive.current && latest.current.generation === generation && auth.isCurrent(generation), [generation, auth.isCurrent]);
    const invalidateRead = () => { read.current?.abort(); read.current = null; snapshot.current = null; };
    useLayoutEffect(() => {
        alive.current = true;
        setQuery(initial); setList(null); clearSelection(); setFeedback(null); setPending(null);
        return () => { alive.current = false; selection.current = null; invalidateRead(); mutation.current?.abort(); mutation.current = null; };
    }, [generation]);

    useEffect(() => {
        invalidateRead();
        if (!current() || mutation.current) return;
        const work = new AbortController(); read.current = work;
        const valid = () => current() && read.current === work && !work.signal.aborted && latest.current.query === query && latest.current.revision === revision;
        void listContentReports(query.status, query.page, query.size, { signal: work.signal, isCurrent: valid }).then(data => {
            if (!valid()) return;
            if (query.page > 0 && data.content.length === 0) {
                setQuery({ ...query, page: Math.max(0, data.totalPages - 1) }); return;
            }
            // Install authority before React commits so retained handlers cannot use a replaced snapshot.
            snapshot.current = data;
            setList({ query, revision, generation, data });
        }, error => {
            if (valid() && !cancelled(error)) setList({ query, revision, generation, error: failure(error) });
        });
        return () => work.abort();
    }, [query, revision, generation, current]);
    const owned = list?.generation === generation && list.query === query && list.revision === revision;
    const data = owned ? list.data : undefined, error = owned ? list.error : undefined;
    const selected = data?.content.find(report => report.reportId === selectedOwner?.id) ?? null;

    const changeQuery = (next: Query) => {
        if (!current() || mutation.current) return;
        invalidateRead(); clearSelection(); setFeedback(null); setQuery(next);
    };
    const refresh = () => {
        if (!current() || mutation.current) return;
        invalidateRead(); clearSelection(); setRevision(value => value + 1);
    };
    const decide = async (reportId: string, decision: ModerationDecisionWrite['decision']) => {
        if (!current() || mutation.current || !read.current || read.current.signal.aborted || !data || !selectedOwner ||
            selection.current !== selectedOwner || selectedOwner.snapshot !== snapshot.current || snapshot.current !== data ||
            selectedOwner.id !== reportId || selected?.reportId !== reportId || selected.status !== 'open' ||
            latest.current.query !== query || latest.current.revision !== revision) return;
        const work = new AbortController(); mutation.current = work;
        const valid = () => current() && mutation.current === work && !work.signal.aborted;
        invalidateRead(); setPending(reportId); setFeedback(null);
        try {
            const result = await decideContentReport(reportId, { decision }, { signal: work.signal, isCurrent: valid });
            if (valid()) setFeedback({ severity: 'success', message: result.decision === 'hide'
                ? 'Content hidden. Every open report about this target was resolved.' : 'Report dismissed. The content was not hidden by this decision.' });
        } catch (error) {
            if (valid() && !cancelled(error)) {
                if (error instanceof ApiError && error.status === 409) setFeedback({ severity: 'info', message: 'This report was already decided.' });
                else if (!(error instanceof ApiError) || ['network', 'protocol', 'unknown-outcome'].includes(error.kind) || (error.status ?? 0) >= 500)
                    setFeedback({ severity: 'warning', message: 'The decision outcome is unknown. Reloading the queue. Review its current state before deciding again; the request will not be replayed.' });
                else setFeedback({ severity: 'error', message: failure(error) });
            }
        } finally {
            if (mutation.current === work) {
                mutation.current = null;
                if (current()) {
                    setPending(null); clearSelection();
                    // Hide can resolve many reports, and a lost response may have committed. Always read the whole current page again.
                    setRevision(value => value + 1);
                }
            }
        }
    };
    return {
        query, data, error, loading: !data && !error, feedback, selected, selectionInstance: selectedOwner?.instance, pending,
        setStatus: (status: ModerationReportStatus) => changeQuery({ ...query, status, page: 0 }),
        setPage: (page: number) => changeQuery({ ...query, page }),
        setSize: (size: number) => changeQuery({ ...query, size, page: 0 }),
        open: (id: string) => {
            if (current() && !mutation.current && read.current && !read.current.signal.aborted && snapshot.current === data &&
                latest.current.query === query && latest.current.revision === revision && data?.content.some(report => report.reportId === id)) {
                const owner = { id, instance: ++selectionSequence.current, snapshot: data };
                selection.current = owner; setSelectedOwner(owner);
            }
        },
        close: () => { if (current() && selectedOwner && selection.current === selectedOwner && !mutation.current) clearSelection(); }, refresh, decide,
    };
}
