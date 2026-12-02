import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import type { AuthContextValue } from '../../../app/providers/AuthProvider';
import { ApiError, protocolError } from '../../../shared/types/apiTypes';
import { readQuizAttempt, saveQuizAnswers, submitQuizAttempt, validQuizId } from '../api/quizApi';
import type { B3AnswersWrite, B3Attempt, B3AttemptResult, SaveMachineState } from '../types/assessmentTypes';

type Answers = Record<string, boolean[]>;
interface Snapshot {
    attempt: B3Attempt | null; submittedResult: B3AttemptResult | null; discardedNotice: boolean;
    loading: boolean; loadErrorStatus: number | null; loadErrorMessage: string | null;
    localAnswers: Answers; differingIds: string[]; saveState: SaveMachineState;
    submitting: boolean; submitError: string | null; dirty: boolean; unloadUnsafe: boolean;
}
const records = new Map<string, AttemptRecord>();
const equal = (a: Answers, b: Answers) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => a[k].length === b[k]?.length && a[k].every((v, i) => v === b[k][i]));
const fromAttempt = (a: B3Attempt): Answers => Object.fromEntries(a.questions.map(q => [q.questionId, [...q.selectedOptions]]));
// Current-bearer 401 ends the provider session. A 401 still owned by this session
// belongs to a superseded bearer; preserve answers and use read reconciliation.
const noAccess = (e: unknown) => e instanceof ApiError && (e.status === 403 || e.status === 404);
const writable = (s: SaveMachineState) => s === 'Saved' || s === 'Pending' || s === 'Saving';

/** Document-owned operation state. A view subscription is deliberately shorter than a dispatched save. */
class AttemptRecord {
    state: Snapshot = { attempt: null, submittedResult: null, discardedNotice: false, loading: true, loadErrorStatus: null, loadErrorMessage: null, localAnswers: {}, differingIds: [], saveState: 'Saved', submitting: false, submitError: null, dirty: false, unloadUnsafe: false };
    confirmed: Answers = {};
    unconfirmedAnswers: Answers | null = null;
    listeners = new Set<() => void>();
    owner: symbol | null = null;
    admittedOwner: symbol | null = null;
    save: Promise<boolean> | null = null;
    reading = 0;
    debounce: ReturnType<typeof setTimeout> | undefined;
    expiry: ReturnType<typeof setTimeout> | undefined;
    submission = false;
    settlement: Promise<B3AttemptResult | null> | null = null;
    valid = true;
    readonly lifetime?: AbortSignal;
    constructor(readonly course: string, readonly quiz: string, readonly id: string, readonly generation: number, readonly auth: AuthContextValue, readonly key: string, sessionOwned = true) {
        this.lifetime = sessionOwned ? auth.sessionSignal : undefined;
        this.lifetime?.addEventListener('abort', this.discard, { once: true });
    }
    current = () => this.valid && this.auth.isCurrent(this.generation);
    owns = (owner: symbol) => this.current() && this.owner === owner;
    admitted = (owner: symbol) => this.owns(owner) && this.admittedOwner === owner;
    snapshot = () => this.state;
    subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
    publish(patch: Partial<Snapshot>) {
        const next = { ...this.state, ...patch };
        this.state = { ...next, unloadUnsafe: next.dirty || !!this.unconfirmedAnswers && !equal(this.unconfirmedAnswers, this.confirmed) };
        this.listeners.forEach(f => f());
    }
    cancelDebounce() { clearTimeout(this.debounce); this.debounce = undefined; }
    discard = () => {
        this.valid = false; this.admittedOwner = null; this.reading++; this.cancelDebounce(); clearTimeout(this.expiry);
        this.unconfirmedAnswers = null; this.confirmed = {}; this.publish({ attempt: null, submittedResult: null, localAnswers: {}, differingIds: [], dirty: false, saveState: 'No access', loading: false, submitting: false });
        if (records.get(this.key) === this) records.delete(this.key);
        this.lifetime?.removeEventListener('abort', this.discard);
    };
    expired() { return this.state.attempt?.status === 'overdue' || !!this.state.attempt && Date.now() >= Date.parse(this.state.attempt.expiresAt); }
    deny() {
        this.admittedOwner = null;
        this.cancelDebounce(); clearTimeout(this.expiry);
        this.unconfirmedAnswers = null; this.confirmed = {};
        this.publish({ attempt: null, submittedResult: null, localAnswers: {}, differingIds: [], dirty: false, saveState: 'No access' });
    }
    timeUp() {
        if (!this.current() || !this.state.attempt || this.state.submittedResult || this.state.saveState === 'No access') return;
        this.cancelDebounce(); this.publish({ saveState: 'Time is up' });
    }
    armExpiry() {
        clearTimeout(this.expiry);
        if (this.expired()) { this.timeUp(); return; }
        if (this.current() && this.state.attempt && !this.state.submittedResult && this.state.saveState !== 'No access') this.expiry = setTimeout(() => this.armExpiry(), Math.min(2147483647, Math.max(1, Date.parse(this.state.attempt.expiresAt) - Date.now())));
    }
    acceptAttempt(a: B3Attempt) {
        const previous = this.state.attempt;
        // Timing and captured question definitions are immutable for this identity.
        if (previous && (previous.startedAt !== a.startedAt || previous.expiresAt !== a.expiresAt || previous.attemptNumber !== a.attemptNumber || previous.questions.length !== a.questions.length || previous.questions.some((q, i) => { const n = a.questions[i]; return q.questionId !== n.questionId || q.position !== n.position || q.kind !== n.kind || q.prompt !== n.prompt || JSON.stringify(q.options) !== JSON.stringify(n.options); }))) throw protocolError();
        this.unconfirmedAnswers = null; this.confirmed = fromAttempt(a); this.publish({ attempt: a }); this.armExpiry();
    }
    finish(result: B3AttemptResult) {
        // Terminal state belongs to this view only: a later mount must read again, including access.
        if (records.get(this.key) === this) records.delete(this.key);
        this.cancelDebounce(); clearTimeout(this.expiry);
        const discardedNotice = this.state.dirty;
        this.unconfirmedAnswers = null; this.confirmed = {}; this.publish({ submittedResult: result, localAnswers: {}, dirty: false, differingIds: [], discardedNotice, loading: false });
    }
    refreshDiffs() {
        this.publish({ differingIds: Object.keys(this.state.localAnswers).filter(k => !equal({ [k]: this.state.localAnswers[k] }, { [k]: this.confirmed[k] ?? [] })) });
    }
    async read(owner: symbol, initial = false) {
        if (!this.owns(owner) || this.state.submittedResult) return;
        if (initial) this.admittedOwner = null;
        const seq = ++this.reading;
        this.cancelDebounce(); this.publish(initial ? { loading: true, loadErrorMessage: null, loadErrorStatus: null } : { saveState: 'Checking' });
        try {
            // A returning view waits for the entire reserved action, then admits only its own GET.
            if (this.settlement) await this.settlement;
            // A remount cannot race an older document-owned save confirmation.
            if (this.save) await this.save;
            if (!this.owns(owner) || seq !== this.reading) return;
            const a = await readQuizAttempt(this.course, this.quiz, this.id, { isCurrent: () => this.owns(owner) && seq === this.reading });
            if (!this.owns(owner) || seq !== this.reading) return;
            if (a.status === 'submitted') { this.finish(a); return; }
            this.acceptAttempt(a);
            const local = Object.keys(this.state.localAnswers).length ? this.state.localAnswers : this.confirmed;
            // The captured set cannot change; never submit a partial restored set.
            if (Object.keys(local).length !== a.questions.length || a.questions.some(q => !local[q.questionId] || local[q.questionId].length !== q.options.length)) throw protocolError();
            const dirty = !equal(local, this.confirmed);
            this.admittedOwner = owner;
            this.publish({ localAnswers: local, dirty, saveState: this.expired() ? 'Time is up' : dirty ? 'Reconcile' : 'Saved', loading: false }); this.refreshDiffs();
        } catch (e) {
            if (!this.owns(owner) || seq !== this.reading) return;
            if (noAccess(e)) this.deny();
            else if (!initial) this.publish({ saveState: this.expired() ? 'Time is up' : 'Check failed' });
            if (initial) this.publish({ loadErrorStatus: e instanceof ApiError ? e.status ?? null : null, loadErrorMessage: e instanceof Error ? e.message : "We couldn't load this attempt." });
        } finally { if (this.owns(owner) && seq === this.reading) this.publish({ loading: false }); }
    }
    payload(): B3AnswersWrite {
        return { answers: this.state.attempt!.questions.map(q => ({ questionId: q.questionId, selectedOptions: [...this.state.localAnswers[q.questionId]] })) };
    }
    saveNow(owner: symbol, final = false): Promise<boolean> {
        if (!this.admitted(owner) || !this.state.attempt || this.state.submittedResult || !writable(this.state.saveState) || this.submission && !final) return Promise.resolve(false);
        if (this.expired()) { this.timeUp(); return Promise.resolve(false); }
        if (this.save) return this.save;
        this.cancelDebounce();
        const payload = this.payload();
        // A dispatched full-set PUT can still commit after the learner reverts locally.
        // Retain uncertainty through failure until an authoritative read or denial settles it.
        this.unconfirmedAnswers = Object.fromEntries(payload.answers.map(a => [a.questionId, a.selectedOptions]));
        this.publish({ saveState: 'Saving' });
        // Reserve synchronously; callbacks captured before React commits cannot overlap writes.
        const operation = Promise.resolve().then(async () => {
            if (!this.current() || this.expired()) { if (this.current()) this.timeUp(); return false; }
            try {
                const a = await saveQuizAnswers(this.course, this.quiz, this.id, payload, { isCurrent: this.current });
                if (!this.current()) return false;
                const checking = this.state.saveState === 'Checking';
                this.acceptAttempt(a);
                const dirty = !equal(this.state.localAnswers, this.confirmed);
                this.publish({ dirty, differingIds: [], saveState: this.expired() ? 'Time is up' : checking ? 'Checking' : dirty ? 'Pending' : 'Saved' });
                return true;
            } catch (e) {
                if (!this.current()) return false;
                this.cancelDebounce();
                if (noAccess(e)) this.deny();
                else this.publish({ saveState: this.expired() ? 'Time is up' : 'Check failed' });
                return false;
            }
        });
        this.save = operation;
        void operation.then(async ok => {
            if (this.save !== operation) return;
            this.save = null;
            if (!this.owns(owner) || final || this.submission) return;
            if (!ok && this.state.saveState === 'Check failed') await this.read(owner);
            else if (ok && this.state.saveState === 'Pending') void this.saveNow(owner);
        });
        return operation;
    }
    setAnswer(owner: symbol, question: string, mask: boolean[]) {
        if (!this.admitted(owner) || !this.state.attempt || this.state.loading || this.submission || this.state.submittedResult || this.state.saveState === 'No access') return;
        if (this.expired()) { this.timeUp(); return; }
        const q = this.state.attempt.questions.find(q => q.questionId === question);
        if (!q || mask.length !== q.options.length || !mask.every(v => typeof v === 'boolean') || q.kind !== 'multiple_choice' && mask.filter(Boolean).length > 1) return;
        const localAnswers = { ...this.state.localAnswers, [question]: [...mask] };
        const suspended = !writable(this.state.saveState);
        this.publish({ localAnswers, dirty: !equal(localAnswers, this.confirmed), saveState: suspended || this.save ? this.state.saveState : 'Pending' });
        if (suspended) { this.refreshDiffs(); return; }
        this.cancelDebounce();
        if (!this.save) this.debounce = setTimeout(() => { void this.saveNow(owner); }, 1000);
    }
    flush(owner: symbol) { if (!this.submission && this.state.saveState === 'Pending') void this.saveNow(owner); }
    choose(owner: symbol, local: boolean, presented: Snapshot) {
        if (presented !== this.state) return;
        if (!this.admitted(owner) || this.state.saveState !== 'Reconcile' || this.save || this.submission) return;
        if (this.expired()) { this.timeUp(); return; }
        if (local) { this.publish({ saveState: 'Pending' }); void this.saveNow(owner); }
        else this.publish({ localAnswers: this.confirmed, differingIds: [], dirty: false, saveState: 'Saved' });
    }
    submit(owner: symbol): Promise<B3AttemptResult | null> {
        if (!this.admitted(owner) || !this.state.attempt || this.state.loading || this.submission || this.state.submittedResult || !writable(this.state.saveState)) return Promise.resolve(null);
        if (this.expired()) { this.timeUp(); return Promise.resolve(null); }
        this.submission = true; this.cancelDebounce(); this.publish({ submitting: true, submitError: null });
        // Reserve the settlement before any continuation can dispatch or a new view can mount.
        const operation = Promise.resolve().then(() => this.runSubmit(owner));
        this.settlement = operation;
        return operation;
    }
    async runSubmit(owner: symbol): Promise<B3AttemptResult | null> {
        let needsCheck = false;
        try {
            if (this.save && !await this.save) { if (this.snapshot().saveState === 'No access') return null; needsCheck = true; throw new Error('final-save'); }
            if (!this.owns(owner)) return null;
            if (this.expired()) { this.timeUp(); return null; }
            // Always send a distinct final full-set save, including when everything was Saved.
            const saved = await this.saveNow(owner, true);
            if (!saved) { if (this.snapshot().saveState === 'No access') return null; needsCheck = true; throw new Error('final-save'); }
            if (!this.owns(owner)) return null;
            if (this.expired()) { this.timeUp(); return null; }
            const payload = this.payload(); // edits are synchronously locked for this entire action
            const result = await submitQuizAttempt(this.course, this.quiz, this.id, payload, { isCurrent: this.current });
            if (!this.current()) return null;
            if (this.owns(owner)) { this.finish(result); return result; }
            // A different current owner must read for itself; an absent owner retains no terminal data.
            if (!this.owner) this.discard();
            return null;
        } catch (e) {
            if (!this.current()) return null;
            if (noAccess(e)) this.deny();
            else {
                const finalFailure = e instanceof Error && e.message === 'final-save';
                const refusedBearer = e instanceof ApiError && e.kind === 'http' && e.status === 401;
                needsCheck = needsCheck || !(e instanceof ApiError && e.status === 500 && e.kind === 'http');
                this.publish({ submitError: finalFailure ? "We couldn't save your answers, so the quiz wasn't submitted. Your answers are still on this page." : refusedBearer ? 'The submission request was not authenticated. Your answers are kept. Check the attempt before submitting again.' : needsCheck ? "We couldn't confirm whether the quiz was submitted. Check the attempt before submitting again." : 'Something went wrong on our side. Your saved answers are kept. Try submitting again.', saveState: this.expired() ? 'Time is up' : needsCheck ? 'Check failed' : 'Saved' });
            }
            return null;
        } finally {
            this.submission = false;
            this.settlement = null;
            if (this.current()) this.publish({ submitting: false });
            if (needsCheck && this.owns(owner) && this.snapshot().saveState !== 'No access') await this.read(owner);
        }
    }
}

export function useQuizAttempt(courseId?: string, quizId?: string, attemptId?: string) {
    const auth = useAuth(), generation = auth.generation;
    // UUID spelling is not a document/queue identity boundary.
    courseId = courseId?.toLowerCase(); quizId = quizId?.toLowerCase(); attemptId = attemptId?.toLowerCase();
    const key = `${generation}|${auth.user?.id}|${courseId}|${quizId}|${attemptId}`;
    const binding = useMemo(() => {
        for (const record of records.values()) if (!record.current()) record.discard();
        let record = records.get(key);
        if (!record) {
            const sessionOwned = [courseId, quizId, attemptId].every(validQuizId);
            record = new AttemptRecord(courseId ?? '', quizId ?? '', attemptId ?? '', generation, auth, key, sessionOwned);
            if (sessionOwned) records.set(key, record);
        }
        return { record, owner: Symbol(key) };
    }, [key]);
    const { record, owner } = binding;
    const state = useSyncExternalStore(record.subscribe, record.snapshot);
    useEffect(() => {
        record.owner = owner;
        if (attemptId) {
            if (![courseId, quizId, attemptId].every(validQuizId)) record.publish({ loading: false, loadErrorStatus: 400, loadErrorMessage: 'Invalid attempt link.' });
            else void record.read(owner, true);
        } else record.publish({ loading: false });
        return () => { record.flush(owner); record.cancelDebounce(); if (record.owner === owner) record.owner = null; record.reading++; if (record.state.submittedResult) record.discard(); };
    }, [record, owner]);
    const visible = record.owner === owner ? state : { ...state, loading: true, attempt: null, submittedResult: null, localAnswers: {} };
    return { ...visible, setAnswer: (question: string, mask: boolean[]) => record.setAnswer(owner, question, mask), flushSavePoint: () => record.flush(owner), checkAgain: () => record.read(owner), retryLoad: () => record.read(owner, true), reconcileUseLocal: () => record.choose(owner, true, state), reconcileUseServer: () => record.choose(owner, false, state), submit: () => record.submit(owner) };
}
