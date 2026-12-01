// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../../../app/providers/AuthProvider';
import type { AuthContextValue } from '../../../../app/providers/AuthProvider';
import { ProductionAdaptiveSettingsPanel } from '../../skill-graph-editor/components/AdaptiveSettingsPanel';
import { settingsPayload } from '../../skill-graph-editor/hooks/useAdaptiveSettings';
import * as api from '../../skill-graph-editor/api/skillGraphApi';
import type { AdaptiveSettings } from '../../skill-graph-editor/types/skillGraphTypes';
import { ApiError } from '../../../../shared/types/apiTypes';
vi.mock('../../skill-graph-editor/api/skillGraphApi', async original => ({ ...await original<object>(), getCourseAdaptiveSettings: vi.fn(), replaceCourseAdaptiveSettings: vi.fn() }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const c = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002';
const body = (n = 2): AdaptiveSettings => ({ courseId: c, adaptiveEnabled: false, policy: { weak: { numerator: 1, denominator: 3 }, mastered: { numerator: 2, denominator: 3 }, minimumQuestionsPerSkill: n } });
const pair = (n = 2, etag = '"original"') => ({ body: body(n), etag });
let root: Root, host: HTMLDivElement, auth: AuthContextValue;
const dirty = vi.fn();
const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
const text = () => document.body.textContent ?? '';
function button(label: string) { const found = [...document.querySelectorAll<HTMLButtonElement>('button')].find(el => el.textContent === label); if (!found) throw new Error(`Missing ${label}`); return found; }
const click = async (label: string) => { await act(async () => button(label).click()); await flush(); };
function field(label = 'Minimum questions per skill') { const node = [...document.querySelectorAll('label')].find(el => el.textContent?.replaceAll('*', '').trim() === label); if (!node) throw new Error(`Missing ${label}`); return document.getElementById(node.htmlFor) as HTMLInputElement; }
const type = async (value: string, label?: string) => { const el = field(label); await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); }); };
async function mount(courseId = c, generation = 1) { auth = { ...auth, generation, isCurrent: n => n === generation }; await act(async () => root.render(<AuthContext.Provider value={auth}><ProductionAdaptiveSettingsPanel key={`${courseId}|${generation}`} courseId={courseId} onDirty={dirty} /></AuthContext.Provider>)); await flush(); }
function deferred<T>() { let resolve!: (v: T) => void, reject!: (v: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }
beforeEach(() => {
    vi.resetAllMocks(); host = document.createElement('div'); document.body.append(host); root = createRoot(host);
    auth = { user: { id: c, displayName: 'Instructor', role: 'Instructor' }, generation: 1, isAuthenticated: true, restoring: false, isCurrent: n => n === 1, login: vi.fn(), register: vi.fn(), logout: vi.fn(), rememberProfile: vi.fn(), startPath: '/teach', consumeReturn: () => '/teach' };
    vi.mocked(api.getCourseAdaptiveSettings).mockResolvedValue(pair());
    vi.mocked(api.replaceCourseAdaptiveSettings).mockResolvedValue(body(3));
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
describe('FE18 conditional Adaptive Settings lifecycle', () => {
    it('loads real values and keeps the switch available with static guidance', async () => {
        await mount(); expect(field().value).toBe('2'); expect(document.querySelector('input[type="checkbox"]')?.hasAttribute('disabled')).toBe(false);
        expect(text()).toContain('This list does not indicate current readiness'); expect(button('Save settings').disabled).toBe(true);
        await type('3'); expect(button('Save settings').disabled).toBe(false); expect(dirty).toHaveBeenLastCalledWith(true);
    });
    it('fails closed on an unusable initial read and recovers only through deliberate reload', async () => {
        vi.mocked(api.getCourseAdaptiveSettings).mockRejectedValueOnce(new ApiError('protocol', 'Bad validator')).mockResolvedValue(pair());
        await mount(); expect(text()).toContain("Settings couldn't be loaded."); expect(button('Save settings').disabled).toBe(true);
        expect(api.getCourseAdaptiveSettings).toHaveBeenCalledTimes(1); await click('Reload settings'); expect(field().value).toBe('2');
        await act(async () => document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
        expect(api.replaceCourseAdaptiveSettings).not.toHaveBeenCalled();
    });
    it('shows empty fields for a disabled null policy and requires explicit valid values', async () => {
        vi.mocked(api.getCourseAdaptiveSettings).mockResolvedValue({ body: { courseId: c, adaptiveEnabled: false, policy: null }, etag: '"empty"' });
        await mount(); expect(field().value).toBe(''); await type('3'); await click('Save settings');
        expect(text()).toContain('Enter positive whole numbers'); expect(api.replaceCourseAdaptiveSettings).not.toHaveBeenCalled();
    });
    it.each([400, 409])('retains draft and paired snapshot after confirmed %s and requires deliberate retry', async status => {
        vi.mocked(api.replaceCourseAdaptiveSettings).mockRejectedValueOnce(new ApiError('http', 'Code-owned refusal', status));
        await mount(); await type('3'); await click('Save settings'); expect(field().value).toBe('3'); expect(text()).toContain('Code-owned refusal');
        expect(api.getCourseAdaptiveSettings).toHaveBeenCalledTimes(1); expect(api.replaceCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
        await type('4'); await click('Save settings'); expect(api.replaceCourseAdaptiveSettings).toHaveBeenLastCalledWith(c, expect.objectContaining({ policy: expect.objectContaining({ minimumQuestionsPerSkill: 4 }) }), '"original"', expect.any(Object));
    });
    it.each([412, 428, 500, undefined])('invalidates on %s, re-reads, compares all fields and never replays', async status => {
        const refresh = deferred<ReturnType<typeof pair>>();
        vi.mocked(api.getCourseAdaptiveSettings).mockResolvedValueOnce(pair()).mockImplementationOnce(() => refresh.promise);
        vi.mocked(api.replaceCourseAdaptiveSettings).mockRejectedValueOnce(new ApiError(status ? 'http' : 'network', 'Failure', status));
        await mount(); await type('3'); await click('Save settings'); expect(button('Save settings').disabled).toBe(true); expect(field().value).toBe('3');
        await act(async () => refresh.resolve(pair(4, '"new"'))); await flush();
        expect(text()).toContain('Your draft: 3'); expect(text()).toContain('Current: 4'); expect(button('Save settings').disabled).toBe(true);
        expect(api.replaceCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
        await click('Keep my changes'); expect(field().value).toBe('3'); await click('Save settings');
        expect(api.replaceCourseAdaptiveSettings).toHaveBeenLastCalledWith(c, expect.any(Object), '"new"', expect.any(Object));
    });
    it('acknowledges canonical PUT, locks until mandatory GET, then uses only that GET pair', async () => {
        const refresh = deferred<ReturnType<typeof pair>>();
        vi.mocked(api.getCourseAdaptiveSettings).mockResolvedValueOnce(pair()).mockImplementationOnce(() => refresh.promise);
        await mount(); await type('3'); await click('Save settings'); expect(text()).toContain('Settings saved'); expect(field().value).toBe('3'); expect(button('Save settings').disabled).toBe(true);
        await act(async () => refresh.resolve(pair(4, '"post-save"'))); await flush(); expect(field().value).toBe('4');
        await type('5'); await click('Save settings'); expect(api.replaceCourseAdaptiveSettings).toHaveBeenLastCalledWith(c, expect.any(Object), '"post-save"', expect.any(Object));
    });
    it('retains acknowledged success on failed refresh, including another failed reload', async () => {
        vi.mocked(api.getCourseAdaptiveSettings).mockResolvedValueOnce(pair()).mockRejectedValue(new ApiError('network', 'Lost'));
        await mount(); await type('3'); await click('Save settings'); expect(text()).toContain("Settings saved, but the current values couldn't be loaded."); expect(field().value).toBe('3');
        await click('Reload settings'); expect(text()).toContain("Settings saved, but the current values couldn't be loaded."); expect(api.replaceCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
    });
    it('synchronously admits only one submit before React disables the controls', async () => {
        const sent = deferred<AdaptiveSettings>(); vi.mocked(api.replaceCourseAdaptiveSettings).mockImplementation(() => sent.promise);
        await mount(); await type('3'); const form = document.querySelector('form')!;
        await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
        expect(api.replaceCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
        await act(async () => sent.resolve(body(3))); await flush();
    });
    it.each([403, 404])('invalidates on access refusal %s without refresh or another write', async status => {
        vi.mocked(api.replaceCourseAdaptiveSettings).mockRejectedValue(new ApiError('http', 'No access', status));
        await mount(); await type('3'); await click('Save settings'); expect(button('Save settings').disabled).toBe(true);
        expect(api.getCourseAdaptiveSettings).toHaveBeenCalledTimes(1); expect(button('Reload settings').disabled).toBe(true);
        expect(field().value).toBe('3');
    });
    it('confirms reload before discarding a draft; cancel preserves it and use-current is deliberate', async () => {
        await mount(); await type('3'); await click('Reload settings'); expect(api.getCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
        expect(document.querySelector('[role="dialog"]')).not.toBeNull();
        const cancel = [...document.querySelectorAll<HTMLButtonElement>('button')].find(x => x.textContent === 'Cancel')!;
        await act(async () => cancel.click()); await flush(); expect(field().value).toBe('3');
    });
    it('ignores stale GET completion across course/session changes and aborts the old read', async () => {
        const late = deferred<ReturnType<typeof pair>>(); vi.mocked(api.getCourseAdaptiveSettings).mockImplementationOnce(() => late.promise);
        await mount(); const options = vi.mocked(api.getCourseAdaptiveSettings).mock.calls[0][1]!;
        vi.mocked(api.getCourseAdaptiveSettings).mockResolvedValue({ body: { ...body(8), courseId: other }, etag: '"other"' });
        await mount(other, 2); expect(options.signal?.aborted).toBe(true); expect(field().value).toBe('8');
        await act(async () => late.resolve(pair(99))); await flush(); expect(field().value).toBe('8'); expect(api.replaceCourseAdaptiveSettings).not.toHaveBeenCalled();
    });
    it('never exposes old PUT completion after unmount and remount', async () => {
        const late = deferred<AdaptiveSettings>(); vi.mocked(api.replaceCourseAdaptiveSettings).mockImplementationOnce(() => late.promise);
        await mount(); await type('3'); await click('Save settings'); await mount(other, 2);
        await act(async () => late.resolve(body(99))); await flush(); expect(field().value).toBe('2'); expect(text()).not.toContain('Settings saved');
    });
    it('supports deliberate use-current after an unknown result without another PUT', async () => {
        vi.mocked(api.replaceCourseAdaptiveSettings).mockRejectedValue(new ApiError('protocol', 'Bad body'));
        vi.mocked(api.getCourseAdaptiveSettings).mockResolvedValueOnce(pair()).mockResolvedValue(pair(5, '"current"'));
        await mount(); await type('3'); await click('Save settings'); await click('Use current values'); expect(field().value).toBe('5'); expect(button('Save settings').disabled).toBe(true); expect(api.replaceCourseAdaptiveSettings).toHaveBeenCalledTimes(1);
    });
    it('uses exact rational local validation at the int32 boundary', () => {
        const draft = { adaptiveEnabled: true, weakNumerator: '2147483645', weakDenominator: '2147483646', masteredNumerator: '2147483646', masteredDenominator: '2147483647', minimumQuestionsPerSkill: '1' };
        expect(settingsPayload(draft)).not.toBeNull(); expect(settingsPayload({ ...draft, weakNumerator: draft.masteredNumerator, weakDenominator: draft.masteredDenominator, masteredNumerator: draft.weakNumerator, masteredDenominator: draft.weakDenominator })).toBeNull();
    });
});

it('an owned old-bearer 401 retains the settings draft and offers deliberate read recovery without replay', async () => {
    vi.mocked(api.replaceCourseAdaptiveSettings).mockRejectedValueOnce(new ApiError('http', 'Authentication failed.', 401));
    await mount(); await type('3'); await click('Save settings');
    expect(auth.isCurrent(auth.generation)).toBe(true); expect(field().value).toBe('3');
    expect(text()).not.toContain('Your session has ended'); expect(text()).not.toContain('outcome is unknown');
    expect(button('Save settings').disabled).toBe(true); expect(button('Reload settings').disabled).toBe(false);
    expect(api.getCourseAdaptiveSettings).toHaveBeenCalledOnce(); expect(api.replaceCourseAdaptiveSettings).toHaveBeenCalledOnce();
    await click('Reload settings'); expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    const dialog = document.querySelector('[role="dialog"]')!;
    await act(async () => [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === 'Reload settings')!.click()); await flush();
    expect(field().value).toBe('2'); expect(button('Reload settings').disabled).toBe(false);
    expect(api.getCourseAdaptiveSettings).toHaveBeenCalledTimes(2); expect(api.replaceCourseAdaptiveSettings).toHaveBeenCalledOnce();
});
