import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../../auth/hooks/useAuth';
import { getCourseAdaptiveSettings, replaceCourseAdaptiveSettings } from '../api/skillGraphApi';
import type { AdaptiveSettings, AdaptiveSettingsWrite } from '../types/skillGraphTypes';
import { ApiError, cancelled } from '../../../../shared/types/apiTypes';
import { failureStatus, useAuthoringOperation } from '../../course-management/hooks/useAssessmentEditor';
import type { AuthoringOperationOwner } from '../../course-management/hooks/useAssessmentEditor';

export interface SettingsDraft { adaptiveEnabled: boolean; weakNumerator: string; weakDenominator: string; masteredNumerator: string; masteredDenominator: string; minimumQuestionsPerSkill: string }
export const settingsDraft = (body: AdaptiveSettings): SettingsDraft => ({
    adaptiveEnabled: body.adaptiveEnabled,
    weakNumerator: body.policy ? String(body.policy.weak.numerator) : '',
    weakDenominator: body.policy ? String(body.policy.weak.denominator) : '',
    masteredNumerator: body.policy ? String(body.policy.mastered.numerator) : '',
    masteredDenominator: body.policy ? String(body.policy.mastered.denominator) : '',
    minimumQuestionsPerSkill: body.policy ? String(body.policy.minimumQuestionsPerSkill) : '',
});
export function settingsPayload(draft: SettingsDraft): AdaptiveSettingsWrite | null {
    const keys = ['weakNumerator', 'weakDenominator', 'masteredNumerator', 'masteredDenominator', 'minimumQuestionsPerSkill'] as const;
    if (keys.some(key => !/^[0-9]+$/.test(draft[key]) || !Number.isSafeInteger(Number(draft[key])) || Number(draft[key]) < 1 || Number(draft[key]) > 2147483647)) return null;
    const [wn, wd, mn, md, minimumQuestionsPerSkill] = keys.map(key => Number(draft[key]));
    if (wn > wd || mn > md || BigInt(wn) * BigInt(md) >= BigInt(mn) * BigInt(wd)) return null;
    return { adaptiveEnabled: draft.adaptiveEnabled, policy: { weak: { numerator: wn, denominator: wd }, mastered: { numerator: mn, denominator: md }, minimumQuestionsPerSkill } };
}
export type SettingsPhase = 'loading' | 'load-failed' | 'ready' | 'saving' | 'validation' | 'refusal' | 'conflict' | 'out-of-date' | 'saved-refreshing' | 'saved-refresh-failed' | 'unknown' | 'no-access' | 'session-ended';
type Pair = Awaited<ReturnType<typeof getCourseAdaptiveSettings>>;
type Review = 'conflict' | 'out-of-date' | 'unknown';
interface State { phase: SettingsPhase; draft: SettingsDraft | null; snapshot: Pair | null; review: Review | null; acknowledged: boolean; message: string | null }
const initial = (): State => ({ phase: 'loading', draft: null, snapshot: null, review: null, acknowledged: false, message: null });

/** One session/course owns all reads, drafts and validators. Reconciliation never replays a write. */
export function useAdaptiveSettings(courseId: string | null, owner?: AuthoringOperationOwner,
    barriers?: { mutationPending: boolean; writesBlocked: () => boolean }, lazy = false) {
    const auth = useAuth();
    const identity = auth.isAuthenticated && courseId !== null ? `${auth.generation}|${courseId}` : null;
    // The Course provider retains the complete lifecycle after the first deliberate tab opening.
    // Merely entering another Course tab does not issue a settings request.
    const [activatedIdentity, setActivatedIdentity] = useState<string | null>(null);
    const enabled = identity !== null && (!lazy || activatedIdentity === identity);
    const activate = useCallback(() => { if (identity !== null && lazy) setActivatedIdentity(identity); }, [identity, lazy]);
    const [envelope, setEnvelope] = useState<{ identity: string | null; value: State }>({ identity, value: initial() });
    const currentIdentity = useRef(identity); currentIdentity.current = identity;
    const model = useRef(envelope); model.current = envelope;
    const flight = useRef<AbortController | null>(null), live = useRef(false);
    const operation = useAuthoringOperation(owner);
    const update = useCallback((value: State) => {
        if (!live.current || currentIdentity.current !== identity || !auth.isCurrent(auth.generation)) return;
        const next = { identity, value }; model.current = next; setEnvelope(next);
    }, [identity, auth.generation, auth.isCurrent]);
    const state = envelope.identity === identity && identity !== null ? envelope.value : initial();
    const read = useCallback(async (previous: State, preserve: boolean) => {
        if (flight.current || !enabled || courseId === null || identity === null || !live.current || !auth.isCurrent(auth.generation)) return;
        const controller = new AbortController(); flight.current = controller;
        const current = () => live.current && flight.current === controller && currentIdentity.current === identity && auth.isCurrent(auth.generation);
        update({ ...previous, snapshot: null, phase: previous.acknowledged ? 'saved-refreshing' : previous.review ?? 'loading' });
        try {
            const pair = await getCourseAdaptiveSettings(courseId, { signal: controller.signal, isCurrent: current });
            if (!current()) return;
            update({ ...previous, snapshot: pair, phase: previous.review ?? 'ready',
                draft: preserve && previous.draft ? previous.draft : settingsDraft(pair.body),
                message: previous.acknowledged ? 'Settings saved. Showing the latest settings.' : previous.message });
        } catch (error) {
            if (!current()) return;
            const status = failureStatus(error);
            // A current-bearer 401 fails current(); an owned 401 is a refused
            // old-bearer request. Invalidate the pair, retain the draft for recovery.
            update({ ...previous, snapshot: null, phase: status === 403 || status === 404 ? 'no-access' : previous.acknowledged ? 'saved-refresh-failed' : 'load-failed' });
        } finally { if (flight.current === controller) flight.current = null; }
    }, [identity, courseId, enabled, auth.generation, auth.isCurrent, update]);
    useEffect(() => {
        live.current = true; void read(initial(), false);
        return () => { live.current = false; flight.current?.abort(); flight.current = null; };
    }, [read]);
    const awaitingOwner = useRef(false);
    useEffect(() => {
        if (!enabled) { awaitingOwner.current = false; return; }
        const value = model.current.value;
        // A GET begun before a different retained Course write settled cannot establish
        // a write snapshot. This owner, unlike the visible tab, outlives child replacement.
        if (barriers?.mutationPending && value.phase !== 'saving') {
            awaitingOwner.current = true;
            flight.current?.abort(); flight.current = null;
            update({ ...value, snapshot: null, phase: value.acknowledged ? 'saved-refreshing' : 'loading',
                review: value.acknowledged ? null : value.draft ? 'out-of-date' : null });
        } else if (!barriers?.mutationPending && awaitingOwner.current) {
            awaitingOwner.current = false;
            void read(value, !value.acknowledged);
        }
    }, [barriers?.mutationPending, identity, enabled, read, update]);
    const edit = (draft: SettingsDraft) => {
        if (flight.current || !['ready', 'validation', 'refusal'].includes(state.phase)) return;
        update({ ...state, draft, phase: 'ready', acknowledged: false, message: null });
    };
    const save = async () => {
        const previous = model.current.identity === identity ? model.current.value : null;
        if (courseId === null || !previous || flight.current || !previous.snapshot || previous.review || !previous.draft || barriers?.writesBlocked() || !['ready', 'validation', 'refusal'].includes(previous.phase)) return;
        if (JSON.stringify(previous.draft) === JSON.stringify(settingsDraft(previous.snapshot.body))) return;
        const payload = settingsPayload(previous.draft);
        if (!payload) { update({ ...previous, phase: 'validation', message: 'Enter positive whole numbers up to 2147483647. Each fraction must be at most one, and Weak below must be less than Mastered at or above.' }); return; }
        const controller = new AbortController(); flight.current = controller;
        const current = () => live.current && flight.current === controller && currentIdentity.current === identity && auth.isCurrent(auth.generation);
        update({ ...previous, phase: 'saving', message: null });
        let followup: State | null = null;
        try {
            const canonical = await operation.run(options => {
                if (!current()) return Promise.reject(cancelled());
                return replaceCourseAdaptiveSettings(courseId, payload, previous.snapshot!.etag, options);
            });
            if (!current()) return;
            followup = { ...previous, phase: 'saved-refreshing', snapshot: null, acknowledged: true, review: null, draft: settingsDraft(canonical), message: 'Settings saved.' };
        } catch (error) {
            if (!current()) return;
            const status = failureStatus(error);
            const message = error instanceof ApiError ? error.message : 'The request could not be completed.';
            if (status === 400 || status === 409) update({ ...previous, phase: status === 400 ? 'validation' : 'refusal', message });
            else if (status === 401) update({ ...previous, snapshot: null, phase: 'load-failed', message });
            else if (status === 403 || status === 404) update({ ...previous, snapshot: null, phase: 'no-access' });
            else {
                const review = status === 412 ? 'conflict' : status === 428 ? 'out-of-date' : 'unknown';
                followup = { ...previous, snapshot: null, phase: review, review, acknowledged: false, message: null };
            }
        } finally { if (flight.current === controller) flight.current = null; }
        if (followup && live.current && currentIdentity.current === identity) { update(followup); await read(followup, !followup.acknowledged); }
    };
    const reload = () => { if (model.current.identity === identity) void read(model.current.value, !!model.current.value.review); };
    const reconcile = (keep: boolean) => {
        const value = model.current.value;
        if (flight.current || !value.snapshot || !value.review) return;
        update({ ...value, phase: 'ready', review: null, draft: keep ? value.draft : settingsDraft(value.snapshot.body), message: 'Current settings loaded. Saving is a new deliberate action.' });
    };
    const dirty = !!state.draft && !state.acknowledged && (!state.snapshot || JSON.stringify(state.draft) !== JSON.stringify(settingsDraft(state.snapshot.body)));
    const leave = useCallback(() => {
        const value = model.current.identity === identity ? model.current.value : null;
        // Navigation explicitly discards an unsent draft. Sent intent and its outcome remain
        // with the owner until reconciliation; leaving cannot turn an acknowledgment into failure.
        if (!value || flight.current || value.acknowledged || value.review || !value.snapshot) return;
        update({ ...value, draft: settingsDraft(value.snapshot.body), phase: 'ready', message: null });
    }, [identity, update]);
    return { ...state, dirty, edit, save, reload, reconcile, activate, leave,
        blocked: !!barriers?.mutationPending || !!barriers?.writesBlocked() };
}
