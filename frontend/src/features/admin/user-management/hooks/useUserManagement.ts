import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { ApiError } from '../../../../shared/types/apiTypes';
import { changeAdminUserAccountStatus, changeAdminUserRole, searchAdminUsers } from '../api/adminUserApi';
import type { AdminUser, AdminUserPage, Role } from '../types/userManagementTypes';

export type RoleFilter = 'all' | Role;
export type StatusFilter = 'all' | AdminUser['accountStatus'];
interface Criteria { query: string; role: RoleFilter; accountStatus: StatusFilter; page: number }
interface Notice { severity: 'success' | 'info' | 'warning' | 'error'; message: string }
interface Confirmation { user: AdminUser; action: 'role' | 'status'; snapshot: AdminUserPage; generation: number }
const initial: Criteria = { query: '', role: 'all', accountStatus: 'all', page: 0 };
const unknownNotice: Notice = { severity: 'warning', message: 'The change outcome could not be confirmed. It may have completed or may still complete later, including after another change. Refresh users and review their current state before making another change. A refreshed or missing row does not prove this change committed or ended. The request will not be replayed.' };
// A departure receipt contains no user records, target IDs, email addresses or credentials.
const departed = new WeakMap<(generation: number) => boolean, { generation: number; until: number }>();
export const USER_REQUEST_DEADLINE_MS = 30_000;
/** Local liveness budget only; aborting transport does not roll back a dispatched PUT. */
function bounded<T>(owner: AbortController, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const transport = new AbortController();
    let timer: ReturnType<typeof setTimeout>, abort: () => void;
    const stopped = new Promise<never>((_resolve, reject) => {
        abort = () => { reject(new ApiError('cancelled', 'Request cancelled.')); transport.abort(); };
        owner.signal.addEventListener('abort', abort, { once: true });
        timer = setTimeout(() => { reject(new ApiError('network', 'Request timed out.')); transport.abort(); }, USER_REQUEST_DEADLINE_MS);
    });
    return Promise.race([stopped, Promise.resolve().then(() => {
        if (owner.signal.aborted) throw new ApiError('cancelled', 'Request cancelled.');
        return run(transport.signal);
    })]).finally(() => { clearTimeout(timer); owner.signal.removeEventListener('abort', abort); transport.abort(); });
}
const failure = (value: unknown) => value instanceof ApiError ? value : new ApiError('network', 'Unable to load users.');

/** Independent read/write ownership, one session generation, no optimistic directory patches or PUT replay. */
export function useUserManagement() {
    const auth = useAuth(), generation = auth.generation, latest = useRef(auth);
    latest.current = auth;
    const [selection, setSelection] = useState({ generation, criteria: initial });
    const criteria = selection.generation === generation ? selection.criteria : initial;
    const criteriaRef = useRef(criteria); criteriaRef.current = criteria;
    const [revision, setRevision] = useState(0);
    const key = JSON.stringify([generation, criteria, revision]);
    const activeKey = useRef(key); activeKey.current = key;
    const [read, setRead] = useState<{ key: string; startedAt: number; data?: AdminUserPage; error?: ApiError } | null>(null);
    const snapshot = useRef<AdminUserPage | null>(null), snapshotKey = useRef<string | null>(null);
    const [confirmation, setConfirmation] = useState<Confirmation | null>(null), confirmationRef = useRef<Confirmation | null>(null);
    const [detail, setDetail] = useState<{ generation: number; user: AdminUser } | null>(null);
    const [feedback, setFeedback] = useState<(Notice & { generation: number }) | null>(null);
    const [pending, setPending] = useState<number | null>(null), [deniedAt, setDeniedAt] = useState<number | null>(null);
    const deniedRef = useRef<number | null>(null), mounted = useRef(false);
    const readController = useRef<AbortController | null>(null), readSequence = useRef(0);
    const write = useRef<AbortController | null>(null), dispatched = useRef<AbortController | null>(null), writeUntil = useRef(0);
    const uncertain = useRef(false), [unknownAt, setUnknownAt] = useState<number | null>(null);
    const recoveryUntil = useRef(0);
    const admitted = auth.isAuthenticated && auth.user?.role === 'Administrator' && deniedAt !== generation;
    const current = () => mounted.current && latest.current.generation === generation && latest.current.isCurrent(generation)
        && latest.current.isAuthenticated && latest.current.user?.role === 'Administrator' && deniedRef.current !== generation;
    function notice(value: Notice | null) { setFeedback(value ? { ...value, generation } : null); }
    function clearConfirmation() { confirmationRef.current = null; setConfirmation(null); }
    function invalidateRead() {
        ++readSequence.current; readController.current?.abort(); snapshot.current = null; snapshotKey.current = null;
    }
    function withdraw(refusedWrite?: AbortController) {
        // A refusal of another request does not establish this dispatched PUT's outcome.
        // Preserve its original recovery floor before abort settles and releases local ownership.
        if (write.current && dispatched.current === write.current && write.current !== refusedWrite) {
            uncertain.current = true; recoveryUntil.current = writeUntil.current;
            departed.set(auth.isCurrent, { generation, until: recoveryUntil.current });
        }
        deniedRef.current = generation; setDeniedAt(generation); invalidateRead(); setRead(null);
        write.current?.abort(); setPending(null); clearConfirmation(); setDetail(null); notice(null);
    }
    function onForbidden(refusedWrite?: AbortController) { if (current()) withdraw(refusedWrite); }
    useLayoutEffect(() => {
        mounted.current = true; deniedRef.current = null; uncertain.current = false; recoveryUntil.current = 0;
        confirmationRef.current = null; snapshot.current = null; snapshotKey.current = null;
        const receipt = departed.get(auth.isCurrent);
        let timer: ReturnType<typeof setTimeout> | undefined;
        if (receipt?.generation === generation) {
            uncertain.current = true; setUnknownAt(generation); notice(unknownNotice); recoveryUntil.current = receipt.until;
            // Never admit a new write from an entry read taken before the departed operation's deadline.
            timer = setTimeout(() => { if (current()) { invalidateRead(); setRevision(value => value + 1); } }, Math.max(0, receipt.until - performance.now()));
        }
        return () => {
            if (write.current && dispatched.current === write.current && latest.current.isCurrent(generation)) {
                departed.set(auth.isCurrent, { generation, until: writeUntil.current });
            } else if (uncertain.current && latest.current.isCurrent(generation)) {
                departed.set(auth.isCurrent, { generation, until: recoveryUntil.current });
            }
            mounted.current = false; clearTimeout(timer); invalidateRead(); confirmationRef.current = null;
            write.current?.abort(); write.current = null; dispatched.current = null;
        };
    }, [generation]);
    function changeCriteria(next: Criteria) {
        if (!current() || JSON.stringify(next) === JSON.stringify(criteriaRef.current)) return;
        invalidateRead(); setDetail(null);
        if (!write.current) clearConfirmation();
        criteriaRef.current = next; setSelection({ generation, criteria: next });
    }
    // Stable across read-driven renders: the page's debounce effect cannot become a request loop.
    const search = useCallback((query: string) => changeCriteria({ ...criteriaRef.current, query, page: 0 }), [generation]);
    function reload() {
        if (!current()) return;
        invalidateRead(); setDetail(null); if (!write.current) clearConfirmation();
        setRevision(value => value + 1);
    }
    useEffect(() => {
        if (!admitted || write.current) return;
        const controller = new AbortController(), sequence = ++readSequence.current, startedAt = performance.now();
        readController.current = controller;
        const valid = () => current() && !controller.signal.aborted && sequence === readSequence.current && key === activeKey.current;
        void bounded(controller, signal => searchAdminUsers({ query: criteria.query, role: criteria.role === 'all' ? undefined : criteria.role,
            accountStatus: criteria.accountStatus === 'all' ? undefined : criteria.accountStatus, page: criteria.page }, { signal, isCurrent: valid, onForbidden })).then(data => {
            if (!valid()) return;
            if (criteria.page > 0 && criteria.page >= data.totalPages) { changeCriteria({ ...criteria, page: Math.max(0, data.totalPages - 1) }); return; }
            snapshot.current = data; snapshotKey.current = key; setRead({ key, startedAt, data });
        }, value => {
            if (!valid()) return;
            const error = failure(value);
            if (error.status === 403) withdraw();
            else { snapshot.current = null; setRead({ key, startedAt, error }); }
        });
        return () => controller.abort();
    }, [key, admitted]);
    const busy = pending === generation;
    const data = admitted && !busy && read?.key === key ? read.data : undefined;
    const error = admitted && read?.key === key ? read.error : undefined;
    const ownedSnapshot = () => current() && !!data && snapshot.current === data && snapshotKey.current === key
        && activeKey.current === key && !readController.current?.signal.aborted;
    function select(userId: string, action: Confirmation['action']) {
        if (!ownedSnapshot() || write.current || uncertain.current) return;
        const user = data!.content.find(row => row.userId === userId);
        if (!user) return;
        if (user.userId.toLowerCase() === latest.current.user?.id.toLowerCase()) {
            notice({ severity: 'info', message: "You can't change your own role or status." }); return;
        }
        const choice: Confirmation = { user, action, snapshot: data!, generation };
        confirmationRef.current = choice; setConfirmation(choice); setDetail(null);
    }
    async function confirm(role?: Role) {
        const choice = confirmation;
        if (!choice || confirmationRef.current !== choice || !ownedSnapshot() || choice.snapshot !== snapshot.current
            || choice.generation !== generation || write.current || uncertain.current) return;
        if (choice.user.userId.toLowerCase() === latest.current.user?.id.toLowerCase()) return;
        if (choice.action === 'role' && !['Learner', 'Instructor', 'Administrator'].includes(role ?? '')) return;
        // Synchronous admission precedes all state updates and every async boundary.
        const controller = new AbortController(); write.current = controller; dispatched.current = null;
        writeUntil.current = performance.now() + USER_REQUEST_DEADLINE_MS;
        setPending(generation); notice(null); invalidateRead(); setDetail(null);
        const valid = () => current() && write.current === controller && !controller.signal.aborted;
        try {
            const result = await bounded(controller, signal => {
                if (!valid()) throw new ApiError('cancelled', 'Request cancelled.');
                dispatched.current = controller;
                const options = { signal, isCurrent: valid, onForbidden: () => onForbidden(controller) };
                return choice.action === 'role' ? changeAdminUserRole(choice.user.userId, role!, options)
                    : changeAdminUserAccountStatus(choice.user.userId, choice.user.accountStatus === 'active' ? 'locked' : 'active', options);
            });
            if (valid()) notice({ severity: result.changed ? 'success' : 'info', message: !result.changed ? 'No change was needed.'
                : choice.action === 'role' ? 'Role changed.' : result.user.accountStatus === 'locked' ? 'Account locked.' : 'Account unlocked.' });
        } catch (value) {
            if (!valid()) return;
            const error = failure(value);
            if (error.status === 403) withdraw(controller);
            else if (error.status === 401) notice({ severity: 'error', message: 'This request was not authorized. Refresh users before making another change.' });
            else if (['network', 'protocol', 'unknown-outcome', 'cancelled'].includes(error.kind) || (error.status ?? 0) >= 500) {
                uncertain.current = true; setUnknownAt(generation); notice(unknownNotice);
            } else {
                const known = ["You can't change your own role or status.", 'CodeMastery needs at least one active Administrator.'];
                notice({ severity: 'error', message: error.status === 409 && known.includes(error.problem?.detail ?? '') ? error.problem!.detail
                    : error.status === 404 ? 'This user is no longer available. Review the refreshed users.'
                    : 'The change was refused. Review the refreshed users before trying again.' });
            }
        } finally {
            if (write.current === controller) {
                write.current = null; dispatched.current = null;
                if (current()) { clearConfirmation(); setPending(null); reload(); }
            }
        }
    }
    return { criteria, search, data, error, busy, denied: deniedAt === generation,
        loading: admitted && !data && !error, notice: feedback?.generation === generation ? feedback : null,
        target: admitted && confirmation?.generation === generation ? confirmation : null,
        detail: admitted && detail?.generation === generation && data?.content.includes(detail.user) ? detail.user : null,
        unknown: unknownAt === generation, canAcknowledge: unknownAt === generation && !!data && !!read && read.startedAt >= recoveryUntil.current,
        roleFilter: (role: RoleFilter) => changeCriteria({ ...criteriaRef.current, role, page: 0 }),
        statusFilter: (accountStatus: StatusFilter) => changeCriteria({ ...criteriaRef.current, accountStatus, page: 0 }),
        setPage: (page: number) => changeCriteria({ ...criteriaRef.current, page }),
        clearFilters: () => changeCriteria(initial), reload, select, confirm,
        openDetail: (userId: string) => { if (ownedSnapshot() && !write.current) { const user = data!.content.find(row => row.userId === userId); if (user) setDetail({ generation, user }); } },
        closeDetail: () => { if (current()) setDetail(null); },
        acknowledge: () => {
            if (!ownedSnapshot() || write.current || !read || read.startedAt < recoveryUntil.current) return;
            uncertain.current = false; setUnknownAt(null); departed.delete(auth.isCurrent);
            notice({ severity: 'info', message: 'Current users reviewed. The earlier change outcome remains unconfirmed. Any new change requires a new confirmation.' });
        },
        cancel: () => { if (current() && confirmationRef.current === confirmation && !write.current) clearConfirmation(); },
    };
}
