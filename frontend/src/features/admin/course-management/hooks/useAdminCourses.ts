import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { ApiError } from '../../../../shared/types/apiTypes';
import { hideAdminCourse, listAdminCourses } from '../api/adminCourseApi';
import type { AdminCourse, AdminCoursePage } from '../types/adminCourseTypes';

export type PublicationFilter = 'all' | AdminCourse['publicationStatus'];
interface Criteria { query: string; publicationStatus: PublicationFilter; page: number }
interface ReadState { key: string; data?: AdminCoursePage; error?: ApiError }
export interface CourseNotice { severity: 'success' | 'info' | 'warning' | 'error'; message: string }
const failure = (error: unknown) => error instanceof ApiError ? error : new ApiError('network', 'Unable to load courses. Please try again.');

/** Independent read/write ownership: changing a filter cancels only the read, never the admitted hide. */
export function useAdminCourses() {
    const auth = useAuth(), latestAuth = useRef(auth);
    latestAuth.current = auth;
    const generation = auth.generation;
    const first: Criteria = { query: '', publicationStatus: 'all', page: 0 };
    const [selection, setSelection] = useState({ generation, criteria: first });
    const criteria = selection.generation === generation ? selection.criteria : first;
    const criteriaRef = useRef(criteria);
    criteriaRef.current = criteria;
    const [revision, setRevision] = useState(0);
    const [read, setRead] = useState<ReadState | null>(null);
    const [confirmation, setConfirmation] = useState<{ generation: number; course: AdminCourse } | null>(null);
    const target = confirmation?.generation === generation ? confirmation.course : null;
    const targetRef = useRef(confirmation);
    const setTarget = (course: AdminCourse | null) => {
        targetRef.current = course ? { generation, course } : null;
        setConfirmation(targetRef.current);
    };
    const [pendingGeneration, setPendingGeneration] = useState<number | null>(null);
    const busy = pendingGeneration === generation;
    const setBusy = (pending: boolean) => setPendingGeneration(pending ? generation : null);
    const [feedback, setFeedback] = useState<(CourseNotice & { generation: number }) | null>(null);
    const notice = feedback?.generation === generation ? feedback : null;
    const setNotice = (value: CourseNotice | null) => setFeedback(value ? { ...value, generation } : null);
    const [deniedGeneration, setDeniedGeneration] = useState<number | null>(null);
    const denied = deniedGeneration === generation;
    const setDenied = () => setDeniedGeneration(generation);
    const readController = useRef<AbortController | null>(null), writeController = useRef<AbortController | null>(null);
    const readSequence = useRef(0), writeGate = useRef(false), mounted = useRef(false);
    const key = JSON.stringify([generation, criteria, revision]);
    const activeKey = useRef(key);
    activeKey.current = key;
    const admitted = auth.isAuthenticated && auth.user?.role === 'Administrator' && !denied;
    const current = () => mounted.current && latestAuth.current.isAuthenticated && latestAuth.current.user?.role === 'Administrator'
        && latestAuth.current.generation === generation && latestAuth.current.isCurrent(generation);
    useLayoutEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; ++readSequence.current; readController.current?.abort(); writeController.current?.abort(); writeController.current = null; writeGate.current = false; };
    }, [generation]);
    function invalidateRead() { ++readSequence.current; readController.current?.abort(); }
    function change(next: Criteria) {
        if (!current()) return false;
        if (JSON.stringify(next) === JSON.stringify(criteriaRef.current)) return false;
        invalidateRead();
        criteriaRef.current = next;
        // Criteria replace only the read; an admitted write still owns its confirmation.
        if (!writeGate.current) setTarget(null);
        setSelection({ generation, criteria: next });
        return true;
    }
    function reload() {
        if (!current()) return;
        invalidateRead();
        // A fresh snapshot needs a fresh confirmation. An admitted write retains its own dialog.
        if (!writeGate.current) setTarget(null);
        setRevision(value => value + 1);
    }
    useEffect(() => {
        if (!admitted || writeGate.current) return;
        const controller = new AbortController(), sequence = ++readSequence.current;
        readController.current = controller;
        const isCurrent = () => current() && !controller.signal.aborted && sequence === readSequence.current;
        void (async () => {
            try {
                const data = await listAdminCourses({ query: criteria.query, publicationStatus: criteria.publicationStatus === 'all' ? undefined : criteria.publicationStatus, page: criteria.page }, { signal: controller.signal, isCurrent });
                if (!isCurrent()) return;
                if (criteria.page > 0 && criteria.page >= data.totalPages) {
                    change({ ...criteria, page: Math.max(0, data.totalPages - 1) });
                    return;
                }
                setRead({ key, data });
            } catch (error) {
                if (!isCurrent()) return;
                const problem = failure(error);
                if (problem.status === 403) { setDenied(); setTarget(null); }
                setRead({ key, error: problem });
            }
        })();
        return () => controller.abort();
    }, [key, admitted]);
    const data = admitted && !busy && read?.key === key ? read.data : undefined;
    const error = admitted && read?.key === key ? read.error : undefined;
    function select(courseId: string) {
        if (!current() || writeGate.current || !data || activeKey.current !== read?.key || readController.current?.signal.aborted) return;
        const row = data.content.find(course => course.courseId === courseId);
        if (row?.publicationStatus === 'published') setTarget(row);
    }
    async function confirmHide() {
        if (!target || targetRef.current !== confirmation || !current() || denied || writeGate.current) return;
        // Synchronous admission closes the double-click window before React commits busy=true.
        writeGate.current = true;
        const controller = new AbortController();
        writeController.current = controller;
        setBusy(true); setNotice(null);
        // A pre-mutation read must not publish a snapshot after the hide.
        invalidateRead();
        const isCurrent = () => current() && !controller.signal.aborted;
        try {
            const result = await hideAdminCourse(target.courseId, { signal: controller.signal, isCurrent });
            if (!isCurrent()) return;
            setNotice({ severity: result.changed ? 'success' : 'info', message: result.changed ? 'Course hidden.' : 'No change was needed.' });
        } catch (error) {
            if (!isCurrent()) return;
            const problem = failure(error);
            if (problem.status === 403) { setDenied(); setNotice(null); }
            // A current-bearer 401 already ended the provider session. If still
            // current, only this old-bearer request failed; keep the live session.
            else if (problem.status === 401) setNotice({ severity: 'error', message: problem.message });
            else if (problem.kind === 'network' || problem.kind === 'protocol' || problem.kind === 'unknown-outcome' || problem.kind === 'cancelled' || (problem.status ?? 0) >= 500) {
                setNotice({ severity: 'warning', message: 'The hide outcome could not be confirmed. Review the refreshed courses before deciding whether to hide again. A missing row does not confirm that the course was hidden.' });
            } else setNotice({ severity: 'error', message: problem.status === 404 ? 'This course is no longer available. Review the refreshed courses.' : 'The course could not be hidden. Review the refreshed courses before trying again.' });
        } finally {
            if (isCurrent()) { setTarget(null); setBusy(false); reload(); }
            // This operation alone releases its gate; read cancellation never owns it.
            if (writeController.current === controller) { writeGate.current = false; writeController.current = null; }
        }
    }
    return { criteria, data, error, notice, denied, target: admitted ? target : null, busy,
        loading: admitted && !data && !error,
        search: (query: string) => { if (!change({ ...criteriaRef.current, query, page: 0 })) reload(); },
        filter: (publicationStatus: PublicationFilter) => change({ ...criteriaRef.current, publicationStatus, page: 0 }),
        setPage: (page: number) => change({ ...criteriaRef.current, page }),
        reload, select, confirmHide, cancel: () => {
            // A callback retained from an exited dialog cannot dismiss a newer confirmation.
            if (current() && targetRef.current === confirmation && !writeGate.current) setTarget(null);
        } };
}
