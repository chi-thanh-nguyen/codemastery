// @vitest-environment jsdom
import { spawnSync } from 'node:child_process';
import { fileURLToPath, URL as NodeURL } from 'node:url';
import { act, StrictMode } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, AuthContext } from './AuthProvider';
import type { AuthContextValue } from './AuthProvider';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { LoginPage } from '../../features/auth/pages/LoginPage';
import { RegisterPage } from '../../features/auth/pages/RegisterPage';
import { registrationEmailMessage, registrationInput, canonicalEmail, stripInput, decodeLoginResponse, loginDeadline, decodePublicUser, passwordResetConfirmInput, passwordResetCompletedMessage, passwordResetRequestedMessage } from '../../features/auth/types/authTypes';
import { confirmPasswordReset, requestPasswordReset, requestRegistrationEmail } from '../../features/auth/api/authApi';
import type { UserRole } from '../../features/auth/types/authTypes';
import { request } from '../../shared/api/httpClient';
import { appTheme } from '../theme/theme';
import { readReviewedState, reviewedState } from '../../features/instructor/grading/hooks/useSubmissions';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const id = '00000000-0000-4000-8000-000000000001';
const user = (displayName = 'Person A', role: UserRole = 'Learner') => ({ id, displayName, role });
const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
function response(name = 'Person A', role: UserRole = 'Learner', claims = {}) {
    const iat = Math.floor(Date.now() / 1000);
    return { tokenType: 'Bearer', expiresIn: 900, user: user(name, role), accessToken: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id, iss: 'codemastery', aud: 'codemastery-api', sid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', iat, exp: iat + 900, ...claims })}.${'A'.repeat(43)}` };
}
const json = (value: unknown, status = 200, media = 'application/json') => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': media } });
const payload = { challenge: 'A'.repeat(43), code: '123456', email: ' LEARNER@EXAMPLE.COM ', password: ' exact password  ', displayName: '  Learner  ' };
function deferred() { let resolve!: (value: Response) => void; const promise = new Promise<Response>((done) => { resolve = done; }); return { promise, resolve }; }
let root: Root, host: HTMLDivElement, auth: AuthContextValue, fetcher: ReturnType<typeof vi.fn>;
function Probe() { auth = useAuth(); return <output aria-label="Session">{auth.user?.displayName ?? 'Anonymous'}</output>; }
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] }); vi.setSystemTime(new Date('2026-10-25T10:00:00Z')); vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080');
    fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher); host = document.createElement('div'); document.body.append(host); root = createRoot(host); localStorage.clear(); sessionStorage.clear();
});
afterEach(async () => { Reflect.deleteProperty(navigator, 'locks'); await act(async () => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });
async function mount(children?: ReactNode, strict = false) {
    const tree = <ThemeProvider theme={appTheme}><MemoryRouter><AuthProvider><Probe />{children}</AuthProvider></MemoryRouter></ThemeProvider>;
    await act(async () => root.render(strict ? <StrictMode>{tree}</StrictMode> : tree));
}
async function signIn(name = 'Person A', role: UserRole = 'Learner') { fetcher.mockResolvedValueOnce(json(response(name, role))); await act(async () => { await auth.login(payload); }); }
async function change(name: string, value: string) {
    const input = host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
}
async function submit() { await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); }
async function fillRegister(password = payload.password) {
    await change('email', payload.email); await change('displayName', payload.displayName); await change('password', password); await change('confirmPassword', password);
}
async function enterCode() {
    fetcher.mockResolvedValueOnce(json({ message: registrationEmailMessage, challenge: payload.challenge, retryAfterSeconds: 60 }, 202));
    await submit(); await change('code', payload.code);
}
describe('CT01 input predicates through FE03 boundaries', () => {
    it('strips exactly the Java whitespace set without altering internal or excluded Unicode characters', () => {
        const spaces = [9, 10, 11, 12, 13, 28, 29, 30, 31, 32, 0x1680,
            0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2008, 0x2009, 0x200a, 0x2028, 0x2029, 0x205f, 0x3000];
        for (const code of spaces) {
            const space = String.fromCharCode(code);
            expect(stripInput(`${space}A@B.COM${space}`)).toBe('A@B.COM');
            expect(stripInput(`a${space}b`)).toBe(`a${space}b`);
            expect(canonicalEmail(`${space}A@B.COM${space}`)).toBe('a@b.com');
        }
        for (const value of ['\u00a0', '\u2007', '\u202f', '\ufeff', '\u200b', '\ud800', '\udc00']) {
            expect(stripInput(`${value}a@b.com${value}`)).toBe(`${value}a@b.com${value}`);
            expect(() => canonicalEmail(`${value}a@b.com${value}`)).toThrow();
        }
        expect(stripInput('')).toBe(''); expect(stripInput(' \t\u3000')).toBe('');
    });
    it('bounds malformed long-input stripping in a disposable process', () => {
        // A child deadline detects the former quadratic suffix search without hanging this test worker.
        const script = `import {createServer} from 'vite';
            const server = await createServer({ configFile: false, appType: 'custom',
                server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
            try {
                const {stripInput: strip} = await server.ssrLoadModule(process.argv[1]);
                const value = 'a' + ' '.repeat(120000) + 'b@example.com';
                if (strip(value) !== value || strip(' '.repeat(120000) + 'A@B.COM' + ' '.repeat(120000)) !== 'A@B.COM') {
                    throw new Error('Long-input stripping changed the supplied content.');
                }
            } finally { await server.close(); }`;
        // Vite handles SIGTERM; SIGKILL keeps the child deadline enforceable.
        const result = spawnSync(process.execPath, ['--input-type=module', '-e', script,
            fileURLToPath(new NodeURL('../../features/auth/types/authTypes.ts', import.meta.url))], { cwd: fileURLToPath(new NodeURL('../../../', import.meta.url)), timeout: 2000, killSignal: 'SIGKILL', encoding: 'utf8' });
        expect(result.error).toBeUndefined(); expect(result.status).toBe(0);
    });
    it.each([
        'a@[IPv6:fe80::%eth0]', 'a@[IPv6:fe80::1%eth0]', 'a@[IPv6:fe80:%eth0]',
        `a@[IPv6:fe80::%${'a'.repeat(49)}]`, 'a@[IPv6:2001:db8::1]', 'a@[IPv6:::ffff:192.168.1.1]',
    ])('SEC01 preserves the backend-admitted IPv6 email literal %s', email => {
        expect(canonicalEmail(email)).toBe(email.toLowerCase());
    });
    it.each([
        'a@[IPv6:fe80::%]', 'a@[IPv6:fe80::%eth-0]', 'a@[IPv6:2001:db8::1%eth0]',
        `a@[IPv6:fe80::%${'a'.repeat(50)}]`, 'a@[IPv6:2001:db8:::1]', 'a@[IPv6:::ffff:999.1.1.1]',
    ])('SEC01 rejects IPv6 literal syntax the backend does not admit: %s', email => {
        expect(() => canonicalEmail(email)).toThrow();
    });
    it.each(['login', 'register', 'recovery'])('SEC01 forwards a canonical scoped email unchanged through %s', async operation => {
        const email = 'A@[IPv6:fe80::1%ETH0]', expected = email.toLowerCase();
        await mount();
        if (operation === 'login') {
            fetcher.mockResolvedValueOnce(json(response()));
            await act(async () => { await auth.login({ ...payload, email }); });
        } else if (operation === 'register') {
            fetcher.mockResolvedValueOnce(json(user(), 201));
            await act(async () => { await auth.register({ ...payload, email }); });
        } else {
            fetcher.mockResolvedValueOnce(json({ message: passwordResetRequestedMessage }, 202));
            await act(async () => { await requestPasswordReset({ email }); });
        }
        expect(fetcher).toHaveBeenCalledOnce();
        expect(JSON.parse(fetcher.mock.calls[0][1].body).email).toBe(expected);
    });
    it.each(['\uD800', '\uDC00'])('rejects unpaired Unicode at credential and public-name boundaries %#', (invalid) => {
        const password = 'a'.repeat(15) + invalid;
        expect(() => registrationInput({ ...payload, password })).toThrow();
        expect(() => passwordResetConfirmInput({ token: 'A'.repeat(43), password })).toThrow();
        expect(() => registrationInput({ ...payload, displayName: `Name${invalid}` })).toThrow();
        expect(() => decodePublicUser(user(`Name${invalid}`))).toThrow();
        expect(fetcher).not.toHaveBeenCalled();
    });
    it('preserves valid supplementary and replacement characters under the representation rule', () => {
        const displayName = '\u{1D800}\uFFFD', password = '😀'.repeat(15);
        expect(registrationInput({ ...payload, displayName, password })).toMatchObject({ displayName, password });
        expect(passwordResetConfirmInput({ token: 'A'.repeat(43), password }).password).toBe(password);
        expect(decodePublicUser(user(displayName)).displayName).toBe(displayName);
    });
    it.each([
        ['a'.repeat(14), false], ['a'.repeat(15), true], ['😀'.repeat(8), false], ['😀'.repeat(15), true],
        ['e\u0301'.repeat(7), false], ['e\u0301'.repeat(7) + 'x', true],
        ['😀'.repeat(14) + 'a'.repeat(15), true], // 71 UTF-8 bytes, 29 points
        ['😀'.repeat(14) + 'a'.repeat(16), true], // 72 bytes, 30 points
        ['😀'.repeat(14) + 'a'.repeat(17), false], // 73 bytes, 31 points
    ])('password boundary %# preserves exact value or rejects before transport', async (password, valid) => {
        await mount(<RegisterPage />); await fillRegister(password as string);
        if (valid) {
            await enterCode(); fetcher.mockResolvedValueOnce(json(user(), 201)); await submit();
            expect(fetcher).toHaveBeenCalledTimes(2);
            expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ email: 'learner@example.com' });
            expect(JSON.parse(fetcher.mock.calls[1][1].body).password).toBe(password);
        } else {
            await submit(); expect(fetcher).not.toHaveBeenCalled();
            expect(host.querySelector('[name="password"]')?.getAttribute('aria-invalid')).toBe('true');
            expect(document.activeElement).toBe(host.querySelector('[name="password"]'));
        }
        expect(auth.isAuthenticated).toBe(false);
    });
    it.each([' leading and trailing ', 'é'.repeat(15), 'e\u0301'.repeat(15)])('preserves byte-distinct passwords %#', (password) => { expect(registrationInput({ ...payload, password }).password).toBe(password); });
    it.each([['😀'.repeat(100), true], ['😀'.repeat(101), false], ['\t  \n', false], ['Valid\u0000Name', false], ['Name\u0085', false], ['😀'.repeat(51), true]])('display-name boundary %#', (name, valid) => {
        const run = () => registrationInput({ ...payload, displayName: ` ${name} ` }); if (valid) expect(run().displayName).toBe(name); else expect(run).toThrow();
    });
    it.each(['K@example.com', 'İ@example.com', 'é@example.com', 'a@ｅxample.com', 'a\u00a0@example.com', 'a..b@example.com', 'a@-example.com', 'a@example.com.', 'missing-at', 'a b@example.com'])('rejects email %# before canonicalization', (email) => { expect(() => canonicalEmail(email)).toThrow(); });
    it.each([' LEARNER@EXAMPLE.COM ', '\tPerson+tag@EXAMPLE.COM\n'])('canonicalizes ASCII email %#', (email) => { expect(canonicalEmail(email)).toBe(email.trim().toLowerCase()); });
    it.each([-7_200_000, 7_200_000])('keeps the resend duration stable after a wall-clock jump of %s ms', async offset => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        const resend = () => [...host.querySelectorAll('button')].find(button => button.textContent?.startsWith('Resend code'))!;
        vi.setSystemTime(Date.now() + offset);
        await act(async () => vi.advanceTimersByTime(1000));
        expect(resend().getAttribute('aria-disabled')).toBe('true');
        await act(async () => vi.advanceTimersByTime(59_000));
        expect(resend().getAttribute('aria-disabled')).toBeNull(); expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('registration whitelists payload, trims name, expects 201 and never authenticates', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode(); fetcher.mockResolvedValueOnce(json(user(), 201)); await submit();
        expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ email: 'learner@example.com', password: payload.password, displayName: 'Learner', challenge: payload.challenge, code: payload.code }); expect(fetcher.mock.calls[0][1].headers.has('Authorization')).toBe(false);
        expect(host.textContent).toContain('Account created. Sign in to continue.'); expect(auth.user).toBeNull();
    });
    it('blurs the connected registration input before success replaces the form inside its Auth layout', async () => {
        await mount(<RegisterPage />); await fillRegister();
        const passwordInput = host.querySelector<HTMLInputElement>('input[name="password"]')!;
        const connected: boolean[] = [];
        passwordInput.addEventListener('blur', () => connected.push(passwordInput.isConnected));
        await act(async () => passwordInput.focus()); await enterCode();
        expect(connected).toEqual([true]);
        const input=host.querySelector<HTMLInputElement>('input[name="code"]')!;
        input.addEventListener('blur', () => connected.push(input.isConnected));
        const work=deferred(); fetcher.mockReturnValueOnce(work.promise); await submit();
        expect(document.activeElement).toBe(input);
        await act(async () => work.resolve(json(user(), 201)));
        expect(connected).toEqual([true,true]); expect(host.querySelector('form')).toBeNull();
        expect(host.textContent).toContain('Account created. Sign in to continue.'); expect(auth.user).toBeNull();
    });
    it('rejects registration 200 and never publishes success', async () => { await mount(<RegisterPage />); await fillRegister(); await enterCode(); fetcher.mockResolvedValueOnce(json(user(), 200)); await submit(); expect(host.querySelector('[role="alert"]')?.textContent).toContain('invalid response'); expect(auth.user).toBeNull(); });
    it.each(['short', '😀'.repeat(30)])('login forwards unsuitable credentials unchanged %#', async (password) => {
        await mount(<LoginPage />); await change('email', payload.email); await change('password', password); fetcher.mockResolvedValueOnce(json(null, 401)); await submit();
        expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ email: 'learner@example.com', password }); expect(host.querySelector('[role="alert"]')?.textContent).toBe('Incorrect email address or password. Please try again.'); expect(fetcher).toHaveBeenCalledTimes(1);
    });
});
describe('registration OTP lifecycle', () => {
    it('retains keyboard focus and guards duplicate resends throughout pending work and the request delay', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        await act(async () => vi.advanceTimersByTime(60_000));
        const resend=[...host.querySelectorAll('button')].find(b=>b.textContent==='Resend code')!;
        await act(async () => resend.focus());
        const work=deferred();fetcher.mockReturnValueOnce(work.promise);
        await act(async () => resend.click());
        expect(document.activeElement).toBe(resend);expect(resend.getAttribute('aria-disabled')).toBe('true');
        await act(async () => resend.click());expect(fetcher).toHaveBeenCalledTimes(2);
        await act(async () => work.resolve(json({message:registrationEmailMessage,challenge:payload.challenge,retryAfterSeconds:60},202)));
        expect(document.activeElement).toBe(resend);expect(resend.getAttribute('aria-disabled')).toBe('true');
    });
    it('presents one native six-position field and truthful email context with recovery for every acknowledgement', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        expect(host.querySelector('h1')?.textContent).toBe('Verify your email');
        expect(host.textContent).not.toContain('Complete your Learner account registration.');
        expect(host.textContent).not.toContain('Code requested for');
        expect(host.textContent).toContain('10 minutes after issue');
        expect(host.textContent).toContain('30-minute registration cutoff');
        expect(host.textContent).toContain("resending doesn't extend the cutoff");
        expect(host.textContent).toContain('learner@example.com');
        expect(host.querySelectorAll('[data-verification-code] input')).toHaveLength(1);
        expect(host.querySelectorAll('[data-verification-code] [aria-hidden="true"] > div')).toHaveLength(6);
        const input=host.querySelector<HTMLInputElement>('[name="code"]')!;
        expect(input.autocomplete).toBe('one-time-code'); expect(input.inputMode).toBe('numeric');
        expect(input.maxLength).toBe(6); expect(input.type).toBe('text');
        expect(host.querySelectorAll('[role="alert"]')).toHaveLength(0);
        expect(host.querySelector('a[href="/forgot-password"]')?.textContent).toBe('reset your password');
        await change('code','000042'); expect(input.value).toBe('000042');
        expect(fetcher).toHaveBeenCalledTimes(1); // Filling six digits never submits automatically.
        await act(async () => vi.advanceTimersByTime(31*60_000));
        expect(host.querySelector('h1')?.textContent).toBe('Verify your email'); // No locally invented expiry state.
        await act(async () => [...host.querySelectorAll('button')].find(b=>b.textContent==='Start again')!.click());
        expect(host.querySelector('h1')?.textContent).toBe('Create account');
        expect(host.querySelector<HTMLInputElement>('[name="password"]')!.value).toBe('');
        expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('clears only code-owned feedback on editing and keeps unrelated unknown-outcome feedback', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        const detail='Verification code is invalid or expired. Request a new code if needed.';
        fetcher.mockResolvedValueOnce(json({type:'about:blank',title:'Bad Request',status:400,detail,instance:'/api/auth/register'},400,'application/problem+json'));
        await submit(); expect(host.querySelector('[name="code"]')?.getAttribute('aria-invalid')).toBe('true');
        await change('code','000042'); expect(host.querySelector('[role="alert"]')).toBeNull();
        fetcher.mockRejectedValueOnce(new TypeError('private transport failure')); await submit();
        const message=host.querySelector('[role="alert"]')?.textContent;
        await change('code','000043'); expect(host.querySelector('[role="alert"]')?.textContent).toBe(message);
        expect(message).toContain('Account creation may have finished.');
    });
    it('retains the entered code on failed and acknowledged resends without claiming delivery', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        await act(async () => vi.advanceTimersByTime(60_000));
        const resend=[...host.querySelectorAll('button')].find(b=>b.textContent==='Resend code')!;
        fetcher.mockRejectedValueOnce(new TypeError('private')); await act(async () => resend.click());
        expect(host.querySelector<HTMLInputElement>('[name="code"]')!.value).toBe(payload.code);
        expect(resend.getAttribute('aria-disabled')).toBeNull();
        fetcher.mockResolvedValueOnce(json({message:registrationEmailMessage,challenge:payload.challenge,retryAfterSeconds:60},202));
        await act(async () => resend.click());
        expect(host.querySelector<HTMLInputElement>('[name="code"]')!.value).toBe(payload.code);
        expect(host.textContent).toContain("Delivery isn't confirmed.");
        expect(resend.getAttribute('aria-disabled')).toBe('true'); expect(fetcher).toHaveBeenCalledTimes(3);
    });
    it.each(['request','resend','verify'])('maps the safe unavailable response for %s without exposing diagnostics', async operation => {
        await mount(<RegisterPage />); await fillRegister();
        if(operation!=='request') await enterCode();
        const path=operation==='request'?'registration-email-requests':operation==='resend'?'registration-email-resends':'register';
        fetcher.mockResolvedValueOnce(json({type:'about:blank',title:'Service Unavailable',status:503,detail:'PRIVATE CONFIGURATION',instance:`/api/auth/${path}`},503,'application/problem+json'));
        if(operation==='resend') {
            await act(async () => vi.advanceTimersByTime(60_000));
            await act(async () => [...host.querySelectorAll('button')].find(b=>b.textContent==='Resend code')!.click());
        } else await submit();
        expect(host.textContent).toContain('Account registration is temporarily unavailable. Try again later.');
        expect(host.innerHTML).not.toContain('PRIVATE CONFIGURATION');
    });
    it.each(['request', 'resend'])('does not steal relinquished focus after a successful %s', async kind => {
        await mount(<RegisterPage />); await fillRegister();
        if (kind === 'resend') { await enterCode(); await act(async () => vi.advanceTimersByTime(60_000)); }
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        if (kind === 'request') await submit();
        else await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Resend code')!.click());
        const outside = document.createElement('button'); document.body.append(outside);
        try {
            await act(async () => outside.focus());
            await act(async () => work.resolve(json({ message: registrationEmailMessage, challenge: payload.challenge, retryAfterSeconds: 60 }, 202)));
            expect(document.activeElement).toBe(outside);
        } finally { outside.remove(); }
    });
    it('keeps admitted details read-only while requesting their proof', async () => {
        await mount(<RegisterPage />); await fillRegister();
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise); await submit();
        try {
            for (const name of ['displayName', 'email', 'password', 'confirmPassword'])
                expect(host.querySelector<HTMLInputElement>(`[name="${name}"]`)!.readOnly).toBe(true);
        } finally { await act(async () => work.resolve(json({ message: registrationEmailMessage, challenge: payload.challenge, retryAfterSeconds: 60 }, 202))); }
    });
    it('shows only the approved invalid-proof and resend guidance for the resolved API path', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        const detail = 'Verification code is invalid or expired. Request a new code if needed.';
        fetcher.mockResolvedValueOnce(json({ type: 'about:blank', title: 'Bad Request', status: 400, detail, instance: '/api/auth/register' }, 400, 'application/problem+json'));
        await submit(); expect(host.querySelector('[role="alert"]')?.textContent).toBe(detail);
    });

    it('keeps proof in memory, rejects short codes and enforces the resend countdown', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        expect(document.activeElement).toBe(host.querySelector('[name="code"]'));
        expect(localStorage.length).toBe(0); expect(sessionStorage.length).toBe(0);
        await change('code', '123'); await submit(); expect(fetcher).toHaveBeenCalledTimes(1);
        const resend = Array.from(host.querySelectorAll('button')).find(button => button.textContent?.startsWith('Resend code'))!;
        expect(resend.getAttribute('aria-disabled')).toBe('true');
        await act(async () => vi.advanceTimersByTime(60_000)); expect(resend.getAttribute('aria-disabled')).toBeNull();
        fetcher.mockResolvedValueOnce(json({ message: registrationEmailMessage, challenge: payload.challenge, retryAfterSeconds: 60 }, 202));
        await act(async () => resend.click()); expect(fetcher).toHaveBeenCalledTimes(2);
        expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ email: 'learner@example.com', challenge: payload.challenge });
        expect(host.querySelector<HTMLInputElement>('[name="code"]')!.value).toBe('123');
    });
    it('cancels a pending create without publishing a late success or claiming rollback', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        const work=deferred(); fetcher.mockReturnValueOnce(work.promise); await submit();
        const signal=fetcher.mock.calls[1][1].signal;
        await act(async () => Array.from(host.querySelectorAll('button')).find(button => button.textContent==='Start again')!.click());
        expect(signal.aborted).toBe(true); expect(host.textContent).toContain('Account creation may have finished.');
        expect(host.querySelector<HTMLInputElement>('[name="password"]')!.value).toBe('');
        await act(async () => work.resolve(json(user(),201)));
        expect(host.textContent).not.toContain('Account created. Sign in to continue.'); expect(auth.user).toBeNull();
    });
    it('does not replay an unknown create outcome and offers the sign-in handoff', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        fetcher.mockRejectedValueOnce(new TypeError('PRIVATE_SENTINEL')); await submit();
        expect(host.textContent).toContain('Try signing in before submitting again.');
        expect(host.innerHTML).not.toContain('PRIVATE_SENTINEL');
        await act(async () => vi.advanceTimersByTime(30_000)); expect(fetcher).toHaveBeenCalledTimes(2);
    });
    it('rejects a resend acknowledgement for another private handle', async () => {
        fetcher.mockResolvedValueOnce(json({ message: registrationEmailMessage, challenge: 'B'.repeat(42)+'A', retryAfterSeconds: 60 },202));
        await expect(requestRegistrationEmail('learner@example.com',payload.challenge)).rejects.toMatchObject({ kind:'protocol' });
    });
});
describe('real provider concurrency, expiry and projection', () => {
    it.each(['logout', 'expiry', 'replacement'])('SEC02 purges private grading navigation context on actual provider %s', async transition => {
        await mount(); await signIn('Teacher', 'Instructor');
        const generation = auth.generation, lifetime = auth.sessionSignal!;
        const row = { id, assignmentId: id, learnerId: id, learnerDisplayName: 'Private learner', originalFilename: 'work.zip',
            submittedAt: '2026-11-20T09:15:02.123456Z', graded: false, gradePercentage: null, feedback: null, gradedAt: null };
        const value = { generation, courseId: id, assignmentId: id, row, title: 'Private assignment' };
        const navigation = reviewedState(value, lifetime);
        expect(readReviewedState(navigation, generation, id, id, id)?.row).toEqual(row);
        if (transition === 'logout') await act(async () => auth.logout());
        else if (transition === 'expiry') await act(async () => vi.advanceTimersByTime(900000));
        else await signIn('Another teacher', 'Instructor');
        expect(lifetime.aborted).toBe(true);
        // Checking the former receipt proves deletion, beyond masking by the new generation.
        expect(readReviewedState(navigation, generation, id, id, id)).toBeNull();
        expect(reviewedState(value, lifetime)).toBeNull();
    });
    it('logout prevents unfinished login resurrection', async () => {
        await mount(); const work = deferred(); fetcher.mockReturnValueOnce(work.promise); let result!: Promise<unknown>;
        await act(async () => { result = auth.login(payload).catch((e) => e); auth.logout(); }); await act(async () => work.resolve(json(response())));
        expect(await result).toMatchObject({ kind: 'cancelled' }); expect(auth.user).toBeNull();
    });
    it('latest login wins despite older transport ignoring abort', async () => {
        await mount(); const old = deferred(); fetcher.mockReturnValueOnce(old.promise); let pending!: Promise<unknown>; await act(async () => { pending = auth.login(payload).catch((e) => e); }); await signIn('Person B');
        await act(async () => old.resolve(json(response('Person A')))); expect(await pending).toMatchObject({ kind: 'cancelled' }); expect(auth.user?.displayName).toBe('Person B');
    });
    it.each([401, 403, 409, 500])('failed replacement login %s preserves A', async (status) => {
        await mount(); await signIn(); fetcher.mockResolvedValueOnce(json(null, status)); await act(async () => { await expect(auth.login(payload)).rejects.toMatchObject({ kind: 'http', status }); }); expect(auth.user?.displayName).toBe('Person A');
    });
    it.each([200, 401, 403])('stale private %s cannot publish or invalidate B', async (status) => {
        await mount(); await signIn(); const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        const result = request('/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: (v) => v }).catch((e) => e);
        const signal = fetcher.mock.calls[1][1].signal; await signIn('Person B'); expect(signal.aborted).toBe(true);
        await act(async () => work.resolve(json({ private: 'Person A' }, status))); expect(await result).toMatchObject({ kind: 'cancelled' }); expect(auth.user?.displayName).toBe('Person B');
    });
    it('logout aborts private work and suppresses late results', async () => {
        await mount(); await signIn(); const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        const result = request('/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: (v) => v }).catch((e) => e);
        const signal = fetcher.mock.calls[1][1].signal; await act(async () => auth.logout()); expect(signal.aborted).toBe(true); work.resolve(json({ private: true })); expect(await result).toMatchObject({ kind: 'cancelled' }); expect(auth.user).toBeNull();
    });
    it.each([401, 403])('current authenticated %s has scoped session effect', async (status) => {
        await mount(); await signIn(); fetcher.mockResolvedValueOnce(json(null, status)); await act(async () => { await expect(request('/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: (v) => v })).rejects.toMatchObject({ status }); }); expect(auth.isAuthenticated).toBe(status !== 401);
    });
    it('public registration and network failure preserve A', async () => {
        await mount(); await signIn(); fetcher.mockResolvedValueOnce(json(user('Registered'), 201)); await act(async () => { await auth.register(payload); }); expect(auth.user?.displayName).toBe('Person A');
        fetcher.mockRejectedValueOnce(new Error('private')); await act(async () => { await expect(auth.login(payload)).rejects.toMatchObject({ kind: 'network' }); }); expect(auth.user?.displayName).toBe('Person A');
    });
    it('cancelled login cannot install a response', async () => {
        await mount(); const work = deferred(), controller = new AbortController(); fetcher.mockReturnValueOnce(work.promise); const result = auth.login(payload, controller.signal).catch((e) => e); controller.abort(); work.resolve(json(response()));
        await act(async () => { expect(await result).toMatchObject({ kind: 'cancelled' }); }); expect(auth.user).toBeNull();
    });
    it.each(['timer', 'focus', 'pageshow', 'visibilitychange', 'request'])('expires before admission on %s', async (event) => {
        await mount(); await signIn(); if (event === 'timer') await act(async () => vi.advanceTimersByTime(900000));
        else { vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 900000); expect(auth.isAuthenticated).toBe(false); await act(async () => {
            if (event === 'request') await expect(request('/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: (v) => v })).rejects.toMatchObject({ status: 401 });
            else (event === 'visibilitychange' ? document : window).dispatchEvent(new Event(event));
        }); }
        expect(auth.user).toBeNull(); expect(host.textContent).toBe('Anonymous'); expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it.each([-7_200_000, 7_200_000])('keeps an active session on its monotonic lifetime after a wall-clock jump of %s ms', async offset => {
        await mount(); await signIn();
        const generation = auth.generation, signal = auth.sessionSignal!;
        vi.setSystemTime(Date.now() + offset);
        expect(auth.isAuthenticated).toBe(true);
        expect(auth.isCurrent(generation)).toBe(true);
        await act(async () => vi.advanceTimersByTime(899_000));
        expect(auth.isAuthenticated).toBe(false);
        expect(signal.aborted).toBe(true);
        expect(host.textContent).toBe('Anonymous');
    });
    it('deducts time spent awaiting the login response instead of granting a new lifetime at receipt', async () => {
        const work=deferred(),issued=response();
        await mount();fetcher.mockReturnValueOnce(work.promise);
        let pending!:Promise<unknown>;
        await act(async()=>{pending=auth.login(payload);});
        await act(async () => vi.advanceTimersByTime(898_000));
        await act(async()=>{work.resolve(json(issued));await pending;});
        await act(async()=>vi.advanceTimersByTime(999));expect(auth.isAuthenticated).toBe(true);
        await act(async()=>vi.advanceTimersByTime(1));expect(auth.isAuthenticated).toBe(false);
    });
    it.each([-7_200_000,7_200_000])('accepts a fresh server response when the device clock differs by %s ms', async offset=>{
        const issued=response();vi.setSystemTime(Date.now()+offset);
        await mount();fetcher.mockResolvedValueOnce(json(issued));
        await act(async()=>{await auth.login(payload);});expect(auth.isAuthenticated).toBe(true);
        fetcher.mockResolvedValueOnce(json({ok:true}));
        await expect(request('/me/courses',{method:'GET',auth:'authenticated',expectedStatus:200,decode:value=>value})).resolves.toEqual({ok:true});
    });
    it('rejects a login response whose complete request budget has already elapsed', async()=>{
        const monotonic=vi.spyOn(performance,'now').mockReturnValue(0),work=deferred(),issued=response();
        await mount();fetcher.mockReturnValueOnce(work.promise);
        let pending!:Promise<unknown>;
        await act(async()=>{pending=auth.login(payload).catch(error=>error);});
        monotonic.mockReturnValue(899_000);
        await act(async()=>work.resolve(json(issued)));
        expect(await pending).toMatchObject({kind:'protocol'});expect(auth.user).toBeNull();
    });
    it('keeps timing metadata bound to the decoded response identity and refuses late installation', () => {
        const decoded = decodeLoginResponse(response());
        expect(() => loginDeadline({ ...decoded })).toThrow();
        expect(loginDeadline(decoded)).toBe(899_000);
        vi.advanceTimersByTime(899_000);
        expect(() => loginDeadline(decoded)).toThrow();
    });
    it('refuses a refresh-shaped login response when body decoding consumes the remaining budget', async () => {
        const issued = response(), received = json(issued);
        let finish!: (value: unknown) => void;
        vi.spyOn(received, 'json').mockReturnValue(new Promise(resolve => { finish = resolve; }));
        await mount(); fetcher.mockResolvedValueOnce(received);
        let pending!: Promise<unknown>;
        await act(async () => { pending = auth.login(payload).catch(error => error); });
        await act(async () => vi.advanceTimersByTime(899_000));
        await act(async () => finish(issued));
        expect(await pending).toMatchObject({ kind: 'protocol' }); expect(auth.user).toBeNull();
    });
    it.each([-7_200_000,7_200_000])('accepts login when the device adjusts its wall clock by %s ms during the request', async offset=>{
        const issued=response(),work=deferred();await mount();fetcher.mockReturnValueOnce(work.promise);
        let pending!:Promise<unknown>;
        await act(async()=>{pending=auth.login(payload);});vi.setSystemTime(Date.now()+offset);
        await act(async()=>{work.resolve(json(issued));await pending;});expect(auth.isAuthenticated).toBe(true);
    });
    it.each([
        (r: ReturnType<typeof response>) => ({ ...r, tokenType: 'Basic' }), (r: ReturnType<typeof response>) => ({ ...r, expiresIn: -1 }),
        (r: ReturnType<typeof response>) => ({ ...r, user: { ...r.user, role: 'Owner' } }), (r: ReturnType<typeof response>) => ({ ...r, accessToken: 'not-jwt' }),
        (r: ReturnType<typeof response>) => ({ ...r, user: null }), (r: ReturnType<typeof response>) => ({ ...r, unexpected: true }),
    ])('rejects malformed login DTO %# before installing', async (mutate) => {
        await mount(); fetcher.mockResolvedValueOnce(json(mutate(response()))); await act(async () => { await expect(auth.login(payload)).rejects.toMatchObject({ kind: 'protocol' }); }); expect(auth.user).toBeNull();
    });
    it.each([{ iss: 'other' }, { aud: 'other' }, { sub: '00000000-0000-4000-8000-000000000002' }, { iat: -1, exp: 899 }, { iat: 0, exp: 899 }, { exp: '900' }])('rejects JWT claim/lifetime %#', (claims) => { expect(() => decodeLoginResponse(response('A', 'Learner', claims))).toThrow(); });
    it.each([undefined, null, 42, 'not-a-session', 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA'])('rejects a missing or noncanonical session claim: %s', sid => {
        expect(() => decodeLoginResponse(response('A', 'Learner', { sid }))).toThrow();
    });
    it('StrictMode cleanup clears timers/binding and fresh mount starts anonymous', async () => {
        await mount(undefined, true); await signIn(); await act(async () => root.unmount()); root = createRoot(host); expect(vi.getTimerCount()).toBe(0);
        await expect(request('/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: (v) => v })).rejects.toMatchObject({ status: 401 }); await mount(undefined, true); expect(auth.user).toBeNull(); expect(localStorage.length + sessionStorage.length).toBe(0);
    });
});
describe('real Auth UI observable states', () => {
    it('ends sign-in navigation at account creation without a catalogue row', async () => {
        await mount(<LoginPage />);
        const form=host.querySelector('form')!;
        expect([...form.querySelectorAll('a')].map(link=>[link.textContent,link.getAttribute('href')]))
            .toEqual([['Forgot password?', '/forgot-password'],['Create an account','/register']]);
        expect(form.lastElementChild?.textContent).toBe('New to CodeMastery? Create an account');
        expect(host.querySelector('a[href="/courses"]')).toBeNull();
        expect(host.querySelector('a[aria-label="CodeMastery home"]')?.getAttribute('href')).toBe('/');
        expect(fetcher).not.toHaveBeenCalled();
    });
    it.each(['Unknown account', 'Wrong password', 'Locked account'])('keeps credential feedback identical and field-free despite diagnostic %s', async detail => {
        await mount(<LoginPage />); await change('email', payload.email); await change('password', 'short');
        fetcher.mockResolvedValueOnce(json({ type: 'about:blank', title: 'Unauthorized', status: 401, detail, instance: '/api/auth/login', errors: [{ field: 'email', code: 'Email', message: detail }] }, 401, 'application/problem+json'));
        await submit();
        expect(host.querySelector('[role="alert"]')?.textContent).toBe('Incorrect email address or password. Please try again.');
        expect(host.querySelector('[aria-invalid="true"]')).toBeNull(); expect(host.innerHTML).not.toContain(detail);
        expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('requires a sign-in password locally without applying registration strength rules', async () => {
        await mount(<LoginPage />); await change('email', payload.email); await submit();
        expect(fetcher).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(host.querySelector('[name="password"]'));
        expect(host.textContent).toContain('Enter your password.');
        await change('password', 'short');
        await act(async () => { const input = host.querySelector<HTMLInputElement>('[name="password"]')!; input.focus(); input.blur(); });
        expect(host.querySelector('[role="alert"]')).toBeNull();
        fetcher.mockResolvedValueOnce(json(null, 401)); await submit();
        expect(JSON.parse(fetcher.mock.calls[0][1].body).password).toBe('short');
        expect(host.textContent).toContain('Incorrect email address or password. Please try again.');
    });
    it('admits a registration email conflict only for the decoded registration operation and retains it until correction', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        fetcher.mockResolvedValueOnce(json({ type: 'about:blank', title: 'Conflict', status: 409, detail: 'PRIVATE DIAGNOSTIC', instance: '/api/auth/register' }, 409, 'application/problem+json'));
        await submit();
        const email = host.querySelector<HTMLInputElement>('[name="email"]')!;
        expect(email.getAttribute('aria-invalid')).toBe('true');
        await act(async () => { email.focus(); email.blur(); });
        expect(email.getAttribute('aria-invalid')).toBe('true');
        expect(host.textContent).toContain('Sign in or use a different email address.');
        await change('email', 'another@example.test'); await act(async () => { email.focus(); email.blur(); });
        expect(email.getAttribute('aria-invalid')).toBe('false');
        expect(host.querySelector('[role="alert"]')).toBeNull();
        expect(fetcher).toHaveBeenCalledTimes(2); expect(host.innerHTML).not.toContain('PRIVATE DIAGNOSTIC');
    });
    it('discards an old registration conflict after changing details and replacing the email', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise); await submit();
        await act(async () => [...host.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Start again')!.click());
        await change('email', 'replacement@example.test');
        await act(async () => work.resolve(json({ type: 'about:blank', title: 'Conflict', status: 409, detail: 'PRIVATE', instance: '/api/auth/register' }, 409, 'application/problem+json')));
        expect(host.querySelector('[name="email"]')?.getAttribute('aria-invalid')).toBe('false');
        expect(host.querySelector('[role="alert"]')).toBeNull();
        expect(host.textContent).toContain('Account creation may have finished.');
    });
    it('keeps the new code request focus claim when cancelled account creation settles late', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode();
        const old = deferred(); fetcher.mockReturnValueOnce(old.promise); await submit();
        await act(async () => [...host.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Start again')!.click());
        await fillRegister();
        const current = deferred(); fetcher.mockReturnValueOnce(current.promise);
        await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.focus()); await submit();
        await act(async () => old.resolve(json(user(), 201)));
        await act(async () => current.resolve(json(null, 503)));
        expect(document.activeElement).toBe(host.querySelector('[role="alert"]'));
        expect(host.textContent).not.toContain('Account created.');
    });
    it.each(['login', 'register'].flatMap(kind => ['outside', 'blur'].map(mode => [kind, mode])))('does not reacquire %s focus after %s leaves focus on the body', async (kind, mode) => {
        await mount(kind === 'login' ? <LoginPage /> : <RegisterPage />);
        if (kind === 'login') { await change('email', payload.email); await change('password', payload.password); } else { await fillRegister(); await enterCode(); }
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.focus());
        await submit();
        await act(async () => {
            if (mode === 'outside') host.querySelector<HTMLAnchorElement>('a')!.focus();
            (document.activeElement as HTMLElement).blur();
        });
        expect(document.activeElement).toBe(document.body);
        await act(async () => work.resolve(json(null, 500)));
        expect(host.querySelector('[role="alert"]')).not.toBeNull(); expect(document.activeElement).toBe(document.body);
    });
    it('revalidates an already-invalid sign-in email on blur without adding a new blur error or sending a request', async () => {
        await mount(<LoginPage />);
        const email = host.querySelector<HTMLInputElement>('[name="email"]')!;
        await act(async () => { email.focus(); email.blur(); });
        expect(email.getAttribute('aria-invalid')).toBe('false');
        await submit(); expect(email.getAttribute('aria-invalid')).toBe('true');
        await change('email', payload.email);
        expect(email.getAttribute('aria-invalid')).toBe('true');
        await act(async () => { email.focus(); email.blur(); });
        expect(email.getAttribute('aria-invalid')).toBe('false');
        expect(host.querySelector('[role="alert"]')).toBeNull(); expect(fetcher).not.toHaveBeenCalled();
    });
    it.each([
        ['displayName', '', 'Learner'], ['email', 'invalid', payload.email],
        ['password', 'short', payload.password], ['confirmPassword', 'different', payload.password],
    ])('revalidates the corrected registration %s on blur using the current field values', async (name, invalid, valid) => {
        await mount(<RegisterPage />); await fillRegister(); await change(name, invalid); await submit();
        const input = host.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
        expect(input.getAttribute('aria-invalid')).toBe('true');
        await change(name, valid); expect(input.getAttribute('aria-invalid')).toBe('true');
        await act(async () => { input.focus(); input.blur(); });
        expect(input.getAttribute('aria-invalid')).toBe('false');
        expect(host.querySelector('[role="alert"]')).toBeNull(); expect(fetcher).not.toHaveBeenCalled();
    });
    it.each(['login', 'register'])('keeps %s action/progress names while pending', async (kind) => {
        await mount(kind === 'login' ? <LoginPage /> : <RegisterPage />);
        if (kind === 'login') { await change('email', payload.email); await change('password', payload.password); }
        else { await fillRegister(); await enterCode(); }
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise); await submit();
        const button = host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
        expect(button.disabled).toBe(false); expect(button.getAttribute('aria-disabled')).toBe('true'); expect(button.textContent).toBe(kind === 'login' ? 'Sign in' : 'Verify and create account');
        const bar = host.querySelector('[role="progressbar"]')!;
        expect(document.getElementById(bar.getAttribute('aria-labelledby')!)?.textContent).toBe(kind === 'login' ? 'Signing in…' : 'Verifying your code…');
        await act(async () => work.resolve(json(null, 503)));
        expect(button.disabled).toBe(false); expect(host.querySelector('[role="progressbar"]')).toBeNull();
        expect(fetcher).toHaveBeenCalledTimes(kind === 'login' ? 1 : 2);
    });
    it('associates safe server errors and focuses affected input', async () => {
        await mount(<RegisterPage />); await fillRegister(); await enterCode(); await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.focus()); fetcher.mockResolvedValueOnce(json({ type: 'about:blank', title: 'Bad Request', status: 400, detail: '<script>PRIVATE SENTINEL</script>', instance: '/api/auth/register', errors: [{ field: 'email', code: 'Email', message: 'PRIVATE SENTINEL' }] }, 400, 'application/problem+json')); await submit();
        const input = host.querySelector<HTMLInputElement>('[name="email"]')!; expect(input.getAttribute('aria-invalid')).toBe('true'); expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toBe('Enter a valid ASCII email address.'); expect(document.activeElement).toBe(input); expect(host.innerHTML).not.toContain('PRIVATE SENTINEL'); expect(host.querySelector('script')).toBeNull();
    });
    it('focuses local validation and leaves focus alone for late errors', async () => {
        await mount(<LoginPage />); await submit(); expect(document.activeElement).toBe(host.querySelector('[name="email"]')); await change('email', payload.email); await change('password', payload.password);
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise); await submit(); const link = host.querySelector<HTMLAnchorElement>('a[href="/register"]')!; await act(async () => link.focus()); await act(async () => work.resolve(json(null, 401))); expect(document.activeElement).toBe(link);
    });
    it('renders local general fallback without leaking diagnostics/password or logging', async () => {
        const log = vi.spyOn(console, 'log'), error = vi.spyOn(console, 'error'); await mount(<LoginPage />); await change('email', payload.email); await change('password', payload.password);
        fetcher.mockResolvedValueOnce(new Response('<html>PRIVATE SENTINEL</html>', { status: 503, headers: { 'Content-Type': 'text/html' } })); await submit();
        expect(host.querySelector('[role="alert"]')?.textContent).toBe('Something went wrong on our side. Try again in a moment.'); expect(host.textContent).not.toContain(payload.password); expect(host.innerHTML).not.toContain('PRIVATE SENTINEL'); expect(log).not.toHaveBeenCalled(); expect(error).not.toHaveBeenCalled(); expect(localStorage.length + sessionStorage.length).toBe(0);
    });
});

describe('additional UI failure and lifecycle regressions', () => {
    it.each(['login', 'register'].flatMap((kind) => [400, 401, 409, 500, 'network'].map((outcome) => [kind, outcome] as const)))('%s safely presents %s without retry or authentication', async (kind, outcome) => {
        await mount(kind === 'login' ? <LoginPage /> : <RegisterPage />);
        if (kind === 'login') { await change('email', payload.email); await change('password', payload.password); } else await fillRegister();
        if (outcome === 'network') fetcher.mockRejectedValueOnce(new Error('PRIVATE SENTINEL'));
        else fetcher.mockResolvedValueOnce(json({ secret: 'PRIVATE SENTINEL' }, outcome as number, 'application/problem+json'));
        await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.focus()); await submit();
        expect(host.querySelector('[role="alert"]')).not.toBeNull(); expect(host.innerHTML).not.toContain('PRIVATE SENTINEL'); expect(auth.user).toBeNull(); expect(fetcher).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(host.querySelector('[role="alert"]'));
    });
    it.each([['😀'.repeat(100), true], ['😀'.repeat(101), false], ['Good\u0001Name', false]])('real registration display-name boundary %#', async (name, valid) => {
        await mount(<RegisterPage />); await fillRegister(); await change('displayName', name as string); fetcher.mockResolvedValueOnce(json(user(), 201)); await submit(); expect(fetcher).toHaveBeenCalledTimes(valid ? 1 : 0);
    });
    it('rejects Unicode email in the actual form before transport', async () => {
        await mount(<RegisterPage />); await fillRegister(); await change('email', 'K@example.com'); await submit(); expect(fetcher).not.toHaveBeenCalled(); expect(document.activeElement).toBe(host.querySelector('[name="email"]'));
    });
    it('unmount cancels a pending StrictMode operation despite a late success', async () => {
        await mount(<LoginPage />, true); await change('email', payload.email); await change('password', payload.password); const work = deferred(); fetcher.mockReturnValueOnce(work.promise); await submit();
        const signal = fetcher.mock.calls[0][1].signal; const late = response(); await act(async () => root.unmount()); root = createRoot(host); expect(signal.aborted).toBe(true);
        await act(async () => work.resolve(json(late))); await mount(undefined, true); expect(auth.user).toBeNull(); expect(vi.getTimerCount()).toBe(0);
    });
});

it.each(['Instructor', 'Administrator'] as const)('registration rejects a non-Learner success snapshot %s', async (role) => {
    await mount(<RegisterPage />); await fillRegister(); await enterCode(); fetcher.mockResolvedValueOnce(json(user('Wrong role', role), 201)); await submit();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('invalid response'); expect(auth.user).toBeNull(); expect(host.textContent).not.toContain('Your account was registered.');
});

it('returns a session receipt that consumers can reject after replacement or logout', async () => {
    await mount(); fetcher.mockResolvedValueOnce(json(response())); let receipt!: number;
    await act(async () => { receipt = await auth.login(payload); }); expect(auth.isCurrent(receipt)).toBe(true);
    await signIn('Person B'); expect(auth.isCurrent(receipt)).toBe(false);
    fetcher.mockResolvedValueOnce(json(response('Person C'))); await act(async () => { receipt = await auth.login(payload); });
    await act(async () => auth.logout()); expect(auth.isCurrent(receipt)).toBe(false);
});

it.each(['logout', 'replacement'])('real LoginPage suppresses a resolved continuation after %s', async (transition) => {
    function InterleavedLogin() {
        const actual = useAuth(), location = useLocation();
        // Delay only the consumer continuation; every session transition uses the real provider.
        const consumer = Object.create(actual) as AuthContextValue;
        consumer.login = async (input, signal) => {
            const receipt = await actual.login(input, signal);
            if (transition === 'logout') actual.logout(); else await actual.login(input);
            return receipt;
        };
        return <AuthContext.Provider value={consumer}><LoginPage /><output id="consumer-path">{location.pathname}</output></AuthContext.Provider>;
    }
    await mount(<InterleavedLogin />); await change('email', payload.email); await change('password', payload.password);
    fetcher.mockResolvedValueOnce(json(response('Person A')));
    if (transition === 'replacement') fetcher.mockResolvedValueOnce(json(response('Person B')));
    await submit(); expect(host.querySelector('#consumer-path')?.textContent).toBe('/');
    expect(auth.user?.displayName ?? null).toBe(transition === 'replacement' ? 'Person B' : null);
});

it('real registration form suppresses success after logout between result and UI continuation', async () => {
    function InterleavedRegistration() {
        const actual = useAuth(), consumer = Object.create(actual) as AuthContextValue;
        consumer.register = async (input, signal) => { const user = await actual.register(input, signal); actual.logout(); return user; };
        return <AuthContext.Provider value={consumer}><RegisterPage /></AuthContext.Provider>;
    }
    await mount(<InterleavedRegistration />); await fillRegister(); fetcher.mockResolvedValueOnce(json(user(), 201)); await submit();
    expect(host.textContent).not.toContain('Your account was registered.'); expect(host.querySelector('form')).not.toBeNull(); expect(auth.user).toBeNull();
});

it.each(['login', 'register'])('real %s form suppresses a rejected continuation after logout', async (kind) => {
    function InterleavedFailure() {
        const actual = useAuth(), consumer = Object.create(actual) as AuthContextValue;
        consumer.login = async (input, signal) => { try { return await actual.login(input, signal); } catch (error) { actual.logout(); throw error; } };
        consumer.register = async (input, signal) => { try { return await actual.register(input, signal); } catch (error) { actual.logout(); throw error; } };
        return <AuthContext.Provider value={consumer}>{kind === 'login' ? <LoginPage /> : <RegisterPage />}</AuthContext.Provider>;
    }
    await mount(<InterleavedFailure />);
    if (kind === 'login') { await change('email', payload.email); await change('password', payload.password); } else { await fillRegister(); await enterCode(); }
    fetcher.mockResolvedValueOnce(json(null, kind === 'login' ? 401 : 400)); await submit();
    expect(host.querySelector('[role="alert"]')).toBeNull(); expect(auth.user).toBeNull();
});

describe('ADR014 hybrid refresh-session lifecycle', () => {
    const sidA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sidB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const session = (name = 'Person A', sid = sidA, role: UserRole = 'Learner') => response(name, role, { sid });
    const path = (call: unknown[]) => new URL(call[0] as string).pathname;
    const calls = (pathname: string) => fetcher.mock.calls.filter((call) => path(call) === pathname);
    const empty = () => new Response(null, { status: 204 });
    async function mountHybrid(strict = false, restoreOnLoad = true) {
        const tree = <ThemeProvider theme={appTheme}><MemoryRouter><AuthProvider refreshSessions restoreOnLoad={restoreOnLoad}><Probe /></AuthProvider></MemoryRouter></ThemeProvider>;
        await act(async () => root.render(strict ? <StrictMode>{tree}</StrictMode> : tree));
    }
    async function settle() { for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); }); }
    const bearer = async () => {
        fetcher.mockResolvedValueOnce(json({ ok: true }));
        await act(async () => { await request('/me/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: (v) => v }); });
        return (fetcher.mock.calls.at(-1)![1].headers as Headers).get('Authorization');
    };
    it.each([-7_200_000,7_200_000])('restores and renews a server session with device offset %s ms', async offset=>{
        const initial=session(),serverNow=Date.now();
        vi.setSystemTime(serverNow+offset);fetcher.mockResolvedValueOnce(json(initial));
        await mountHybrid();await settle();expect(auth.isAuthenticated).toBe(true);
        const generation=auth.generation;
        const issued=Math.floor((serverNow+839_000)/1000);
        fetcher.mockResolvedValueOnce(json(response('Person A','Learner',{sid:sidA,iat:issued,exp:issued+900})));
        await act(async()=>vi.advanceTimersByTime(839_000));await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(2);
        expect(auth.isAuthenticated).toBe(true);expect(auth.generation).toBe(generation);
    });

    it('restores on load from the cookie with one credentialed refresh, also under StrictMode, and stores nothing', async () => {
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        await mountHybrid(true);
        expect(auth.restoring).toBe(true); expect(auth.isAuthenticated).toBe(false);
        await act(async () => work.resolve(json(session())));
        await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(1);
        expect(calls('/api/auth/refresh')[0][1]).toMatchObject({ method: 'POST', credentials: 'include', cache: 'no-store', body: undefined });
        expect(auth.user?.displayName).toBe('Person A'); expect(auth.restoring).toBe(false);
        expect(localStorage.length + sessionStorage.length).toBe(0); expect(document.cookie).toBe('');
    });
    it('a refused restore leaves an anonymous, settled provider', async () => {
        fetcher.mockResolvedValueOnce(json(null, 401)); await mountHybrid(); await settle();
        expect(auth.user).toBeNull(); expect(auth.restoring).toBe(false); expect(calls('/api/auth/refresh')).toHaveLength(1);
    });
    it('a document opened at the design preview does not restore', async () => {
        await mountHybrid(false, false); await settle();
        expect(fetcher).not.toHaveBeenCalled(); expect(auth.restoring).toBe(false);
    });
    // ---- A13 (DESIGN S26, ADR014 §7, CT14): a document opened at /preview stays isolated. ----
    function previewChannels() {
        const list: { onmessage: ((event: MessageEvent) => void) | null; posted: unknown[] }[] = [];
        vi.stubGlobal('BroadcastChannel', class { onmessage: ((event: MessageEvent) => void) | null = null; posted: unknown[] = []; constructor() { list.push(this); } postMessage(value: unknown) { this.posted.push(value); } close() { /* test double */ } });
        return list;
    }
    const tell = async (tabs: { onmessage: ((event: MessageEvent) => void) | null }[], type: string) => {
        for (const tab of tabs) await act(async () => tab.onmessage?.({ data: { type } } as MessageEvent));
        await settle();
    };
    it('A13: another tab signing in, repeatedly, sends nothing from a preview document and installs no session', async () => {
        const tabs = previewChannels();
        await mountHybrid(false, false); await settle();
        const generation = auth.generation;
        for (let i = 0; i < 3; i++) await tell(tabs, 'signed-in');
        expect(fetcher).not.toHaveBeenCalled();
        expect(auth.user).toBeNull(); expect(auth.restoring).toBe(false); expect(auth.generation).toBe(generation);
        expect(localStorage.length + sessionStorage.length).toBe(0);
    });
    it('A13: another tab signing out sends nothing and changes nothing in a preview document', async () => {
        const tabs = previewChannels();
        await mountHybrid(false, false); await settle();
        const generation = auth.generation;
        await tell(tabs, 'signed-out'); await tell(tabs, 'signed-in'); await tell(tabs, 'signed-out');
        expect(fetcher).not.toHaveBeenCalled(); expect(auth.generation).toBe(generation); expect(auth.restoring).toBe(false);
        expect(tabs.flatMap((tab) => tab.posted)).toEqual([]);
    });
    it('A13: StrictMode setup and cleanup do not bypass the isolation', async () => {
        const tabs = previewChannels();
        await mountHybrid(true, false); await settle();
        expect(tabs.length).toBeGreaterThanOrEqual(2); // the StrictMode re-run created a second channel
        await tell(tabs, 'signed-in');
        expect(fetcher).not.toHaveBeenCalled(); expect(auth.user).toBeNull();
    });
    it('A13: focus, page show, visibility changes and timers never restore in a preview document', async () => {
        previewChannels();
        await mountHybrid(false, false); await settle();
        await act(async () => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('pageshow')); document.dispatchEvent(new Event('visibilitychange')); });
        await act(async () => { vi.advanceTimersByTime(20 * 60_000); }); await settle();
        expect(fetcher).not.toHaveBeenCalled();
    });
    it('A13: a later change of restoreOnLoad cannot start a restore', async () => {
        previewChannels();
        await mountHybrid(false, false); await settle();
        await mountHybrid(false, true); await settle();
        expect(fetcher).not.toHaveBeenCalled(); expect(auth.restoring).toBe(false);
    });
    it('A13: a failed explicit sign-in in a preview document does not restore', async () => {
        previewChannels();
        await mountHybrid(false, false); await settle();
        fetcher.mockResolvedValueOnce(json(null, 401));
        await act(async () => { await auth.login(payload).catch(() => undefined); }); await settle();
        expect(fetcher.mock.calls.map(path)).toEqual(['/api/auth/login']);
        expect(auth.user).toBeNull();
    });
    it('A13: an explicit sign-in in the document ends the isolation; the normal lifecycle follows', async () => {
        const tabs = previewChannels();
        await mountHybrid(false, false); await settle();
        await signIn('Person A');
        expect(tabs.at(-1)!.posted).toContainEqual({ type: 'signed-in' });
        fetcher.mockResolvedValueOnce(json(session('Person B', sidB)));
        await tell(tabs.slice(-1), 'signed-in');
        expect(calls('/api/auth/refresh')).toHaveLength(1); expect(auth.user?.displayName).toBe('Person B');
        await tell(tabs.slice(-1), 'signed-out');
        expect(auth.user).toBeNull(); expect(calls('/api/auth/refresh')).toHaveLength(1);
    });
    it('A13: a sign-out in another tab still cancels a sign-in pending in a preview document', async () => {
        const tabs = previewChannels();
        await mountHybrid(false, false); await settle();
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        let outcome: unknown;
        await act(async () => { void auth.login(payload).then(() => 'installed', (error: unknown) => error).then((value) => { outcome = value; }); });
        await tell(tabs.slice(-1), 'signed-out');
        await act(async () => work.resolve(json(session('Late')))); await settle();
        expect(auth.user).toBeNull(); expect(outcome).not.toBe('installed');
    });
    it('normal documents still adopt another tab\'s sign-in and follow its sign-out', async () => {
        const tabs = previewChannels();
        fetcher.mockResolvedValueOnce(json(null, 401)); await mountHybrid(); await settle();
        fetcher.mockResolvedValueOnce(json(session('Person B', sidB)));
        await tell(tabs.slice(-1), 'signed-in');
        expect(auth.user?.displayName).toBe('Person B'); expect(calls('/api/auth/refresh')).toHaveLength(2);
        await tell(tabs.slice(-1), 'signed-out');
        expect(auth.user).toBeNull(); expect(calls('/api/auth/refresh')).toHaveLength(2);
    });
    it('renews before expiry in place: same generation, new bearer', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const generation = auth.generation, before = await bearer();
        const next = session(); next.accessToken = next.accessToken.replace(/\.[^.]+$/, `.${'B'.repeat(42)}A`);
        fetcher.mockResolvedValueOnce(json(next));
        await act(async () => vi.advanceTimersByTime(900_000 - 60_000)); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(2);
        expect(auth.generation).toBe(generation); expect(auth.isAuthenticated).toBe(true);
        expect(await bearer()).not.toBe(before);
    });
    it('SEC02 retains reviewed grading context through in-place session renewal', async () => {
        fetcher.mockResolvedValueOnce(json(session('Teacher', sidA, 'Instructor'))); await mountHybrid(); await settle();
        const generation = auth.generation, lifetime = auth.sessionSignal!;
        const row = { id, assignmentId: id, learnerId: id, learnerDisplayName: 'Private learner', originalFilename: 'work.zip',
            submittedAt: '2026-11-20T09:15:02.123456Z', graded: false, gradePercentage: null, feedback: null, gradedAt: null };
        const navigation = reviewedState({ generation, courseId: id, assignmentId: id, row, title: 'Lab' }, lifetime);
        fetcher.mockImplementationOnce(async () => json(session('Teacher', sidA, 'Instructor')));
        await act(async () => vi.advanceTimersByTime(840_000)); await settle();
        expect(auth.generation).toBe(generation); expect(auth.sessionSignal).toBe(lifetime); expect(lifetime.aborted).toBe(false);
        expect(readReviewedState(navigation, generation, id, id, id)?.row).toEqual(row);
    });
    it.each(['response', 'body'])('a private request survives in-place renewal and completion past its original bearer expiry during %s', async stage => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const generation = auth.generation, signal = auth.sessionSignal, work = deferred();
        let finishBody!: (value: unknown) => void;
        const response = json({ ok: true });
        if (stage === 'body') {
            vi.spyOn(response, 'json').mockReturnValue(new Promise(resolve => { finishBody = resolve; }));
            fetcher.mockResolvedValueOnce(response);
        } else fetcher.mockReturnValueOnce(work.promise);
        const pending = request('/me/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: v => v });
        await settle();
        const sentBearer = (calls('/api/me/courses')[0][1].headers as Headers).get('Authorization');
        fetcher.mockImplementationOnce(async () => json(session()));
        await act(async () => vi.advanceTimersByTime(840_000)); await settle();
        expect(auth.generation).toBe(generation); expect(auth.sessionSignal).toBe(signal);
        await act(async () => vi.advanceTimersByTime(60_001)); await settle();
        expect(auth.isCurrent(generation)).toBe(true); expect(signal?.aborted).toBe(false);
        await act(async () => { if (stage === 'body') finishBody({ ok: true }); else work.resolve(response); await expect(pending).resolves.toEqual({ ok: true }); });
        expect(calls('/api/me/courses')).toHaveLength(1); expect(calls('/api/auth/refresh')).toHaveLength(2);
        expect((calls('/api/me/courses')[0][1].headers as Headers).get('Authorization')).toBe(sentBearer);
    });
    it.each((['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const).flatMap(method => [false, true].map(expired => ({ method, expired }))))(
        'a late old-bearer $method 401 (original expired=$expired) preserves renewal, concurrent work and explicit recovery without replay', async ({ method, expired }) => {
            const first = session();
            fetcher.mockResolvedValueOnce(json(first)); await mountHybrid(); await settle();
            const generation = auth.generation, signal = auth.sessionSignal;
            const old = deferred(); fetcher.mockReturnValueOnce(old.promise);
            const options = { method, auth: 'authenticated' as const, expectedStatus: 200, decode: (v: unknown) => v };
            const failed = request('/me/courses', options).catch(e => e);
            fetcher.mockImplementationOnce(async () => json(session()));
            await act(async () => vi.advanceTimersByTime(840_000)); await settle();
            const renewed = await bearer();
            expect(renewed).not.toBe(`Bearer ${first.accessToken}`);
            const other = deferred(); fetcher.mockReturnValueOnce(other.promise);
            const pending = request('/me/courses', { ...options, method: 'GET' }).catch(e => e);
            const concurrent = calls('/api/me/courses').at(-1)![1];
            // Exercise both windows: before and after A's original expiry.
            if (expired) await act(async () => vi.advanceTimersByTime(60_001));
            const timers = vi.getTimerCount(), refreshes = calls('/api/auth/refresh').length;
            const refusal = new Response(new ReadableStream(), { status: 401 });
            const readBody = vi.spyOn(refusal, 'json');
            await act(async () => { old.resolve(refusal); expect(await failed).toMatchObject({ kind: 'http', status: 401 }); });
            expect(readBody).not.toHaveBeenCalled();
            expect(auth.generation).toBe(generation); expect(auth.isCurrent(generation)).toBe(true);
            expect(auth.sessionSignal).toBe(signal); expect(signal?.aborted).toBe(false);
            expect(concurrent.signal.aborted).toBe(false);
            expect(concurrent.headers.get('Authorization')).toBe(renewed);
            await act(async () => { other.resolve(json({ ok: true })); expect(await pending).toEqual({ ok: true }); });
            expect(calls('/api/me/courses')).toHaveLength(3);
            expect(await bearer()).toBe(renewed);
            expect(calls('/api/auth/refresh')).toHaveLength(refreshes); expect(vi.getTimerCount()).toBe(timers);
        });
    it('a current renewed-bearer 401 immediately ends the session and aborts its pending work', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        fetcher.mockImplementationOnce(async () => json(session()));
        await act(async () => vi.advanceTimersByTime(840_000)); await settle();
        const generation = auth.generation, signal = auth.sessionSignal, old = deferred();
        fetcher.mockReturnValueOnce(old.promise);
        const pending = request('/me/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: v => v }).catch(e => e);
        fetcher.mockResolvedValueOnce(new Response(new ReadableStream(), { status: 401 }));
        await act(async () => {
            await expect(request('/me/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: v => v })).rejects.toMatchObject({ kind: 'http', status: 401 });
        });
        expect(auth.isAuthenticated).toBe(false); expect(auth.isCurrent(generation)).toBe(false); expect(signal?.aborted).toBe(true);
        await act(async () => { old.resolve(json({ ok: true })); expect(await pending).toMatchObject({ kind: 'cancelled' }); });
        expect(calls('/api/me/courses')).toHaveLength(2); expect(calls('/api/auth/refresh')).toHaveLength(2);
    });
    it('a renewal for another session or account is a replacement with a new generation', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const generation = auth.generation; fetcher.mockResolvedValueOnce(json(session('Person B', sidB)));
        await act(async () => vi.advanceTimersByTime(840_000)); await settle();
        expect(auth.generation).toBeGreaterThan(generation); expect(auth.user?.displayName).toBe('Person B');
    });
    it.each([401, 403])('a refused renewal (%s) ends the session', async (status) => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        fetcher.mockResolvedValueOnce(json(null, status)); await act(async () => vi.advanceTimersByTime(840_000)); await settle();
        expect(auth.user).toBeNull();
    });
    it('a transient renewal failure retries and keeps the session', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        fetcher.mockRejectedValueOnce(new Error('offline')); await act(async () => vi.advanceTimersByTime(840_000)); await settle();
        expect(auth.isAuthenticated).toBe(true);
        fetcher.mockResolvedValueOnce(json(session())); await act(async () => vi.advanceTimersByTime(10_000)); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(3); expect(auth.isAuthenticated).toBe(true);
    });
    it('a late renewal cannot revive a session signed out meanwhile', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        await act(async () => vi.advanceTimersByTime(840_000));
        fetcher.mockResolvedValueOnce(empty());
        await act(async () => auth.logout());
        await act(async () => work.resolve(json(session()))); await settle();
        expect(auth.user).toBeNull();
    });
    it('sign-out clears at once, revokes with keepalive and is retried on the next load when unconfirmed', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        fetcher.mockRejectedValueOnce(new Error('offline'));
        await act(async () => auth.logout()); await settle();
        expect(auth.user).toBeNull();
        expect(calls('/api/auth/logout')[0][1]).toMatchObject({ method: 'POST', credentials: 'include', keepalive: true });
        // Time-bounded inside the shared Web Lock, like refresh.
        expect(calls('/api/auth/logout')[0][1].signal).toBeInstanceOf(AbortSignal);
        expect(localStorage.getItem('codemastery.auth.pendingSignOut')).toBe('1');
        await act(async () => root.unmount()); root = createRoot(host);
        fetcher.mockResolvedValueOnce(empty()); await mountHybrid(); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(1); expect(calls('/api/auth/logout')).toHaveLength(2);
        expect(localStorage.length).toBe(0); expect(auth.user).toBeNull(); expect(auth.restoring).toBe(false);
    });
    it('sign-in while a restore is in flight wins and the late restore is ignored', async () => {
        uncoordinatedResponses();
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise); await mountHybrid();
        await signIn('Person B'); expect(auth.restoring).toBe(false);
        await act(async () => work.resolve(json(session('Person A', sidB)))); await settle();
        expect(auth.user?.displayName).toBe('Person B');
    });
    it('follows other tabs: signed-out clears without a request, signed-in adopts the cookie session', async () => {
        const channels: { onmessage: ((event: MessageEvent) => void) | null; posted: unknown[] }[] = [];
        vi.stubGlobal('BroadcastChannel', class { onmessage: ((event: MessageEvent) => void) | null = null; posted: unknown[] = []; constructor() { channels.push(this); } postMessage(value: unknown) { this.posted.push(value); } close() { /* test double */ } });
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const channel = channels.at(-1)!, requests = fetcher.mock.calls.length;
        await act(async () => channel.onmessage?.({ data: { type: 'signed-out' } } as MessageEvent));
        expect(auth.user).toBeNull(); expect(fetcher.mock.calls.length).toBe(requests);
        fetcher.mockResolvedValueOnce(json(session('Person B', sidB)));
        await act(async () => channel.onmessage?.({ data: { type: 'signed-in' } } as MessageEvent)); await settle();
        expect(auth.user?.displayName).toBe('Person B');
        fetcher.mockResolvedValueOnce(json(session('Person C', sidA))); await act(async () => { await auth.login(payload); });
        expect(channel.posted).toContainEqual({ type: 'signed-in' });
        fetcher.mockResolvedValueOnce(empty()); await act(async () => auth.logout());
        expect(channel.posted).toContainEqual({ type: 'signed-out' });
    });
    it('runs sign-in, refresh and sign-out under one Web Lock', async () => {
        const held: string[] = [];
        Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (name: string, work: () => Promise<unknown>) => { held.push(name); return work(); } } });
        try {
            fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
            await signIn('Person B'); fetcher.mockResolvedValueOnce(empty()); await act(async () => auth.logout()); await settle();
            expect(held).toEqual(['codemastery-auth-session', 'codemastery-auth-session', 'codemastery-auth-session']);
        } finally { Reflect.deleteProperty(navigator, 'locks'); }
    });
    it('does not install a renewal held across a wake with a paused monotonic clock', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const stale = deferred(); fetcher.mockReturnValueOnce(stale.promise);
        await act(async () => vi.advanceTimersByTime(839_000));
        const old = session('Stale before sleep');
        vi.setSystemTime(Date.now() + 1_200_000);
        fetcher.mockResolvedValueOnce(json(session('Fresh after wake')));
        await act(async () => window.dispatchEvent(new Event('focus')));
        await act(async () => stale.resolve(json(old))); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(3);
        expect(auth.user?.displayName).toBe('Fresh after wake');
    });
    it('refuses confirmation crossing another wake without an immediate refresh loop', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const stale = deferred(), confirmation = deferred();
        fetcher.mockReturnValueOnce(stale.promise).mockReturnValueOnce(confirmation.promise);
        await act(async () => vi.advanceTimersByTime(839_000));
        await act(async () => window.dispatchEvent(new Event('focus')));
        await act(async () => stale.resolve(json(session('Unconfirmed')))); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(3);
        expect(auth.user?.displayName).toBe('Person A');
        await act(async () => window.dispatchEvent(new Event('pageshow')));
        await act(async () => confirmation.resolve(json(session('Crossed another wake')))); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(3);
        expect(auth.user).toBeNull(); // Protocol refusal ends the unconfirmed session.
    });
    it.each([false, true].flatMap(locked => ['user', 'session', 'same'].map(changed => ({ locked, changed }))))(
        'confirmation independently binds $changed with FIFO Web Locks=$locked', async ({ locked, changed }) => {
            const release = locked ? fifoLocks() : () => undefined;
            try {
                fetcher.mockResolvedValueOnce(json(null, 401)); await mountHybrid(); await settle();
                const initial = deferred(); fetcher.mockReturnValueOnce(initial.promise);
                const confirmedId = changed === 'user' ? '00000000-0000-4000-8000-000000000099' : id;
                const confirmed = response('Confirmed identity', 'Learner', { sub: confirmedId, sid: changed === 'session' ? sidB : sidA });
                confirmed.user.id = confirmedId;
                expect(decodeLoginResponse(confirmed).user.id).toBe(confirmedId);
                fetcher.mockResolvedValueOnce(json(confirmed));
                let result!: Promise<unknown>; await act(async () => { result = auth.login(payload).catch(error => error); });
                await act(async () => window.dispatchEvent(new Event('pageshow')));
                await act(async () => initial.resolve(json(session('Requested identity')))); await settle();
                if (changed === 'same') { expect(await result).toBe(auth.generation); expect(auth.user?.id).toBe(id); }
                else { expect(await result).toMatchObject({ kind: 'protocol' }); expect(auth.user).toBeNull(); }
                expect(calls('/api/auth/login')).toHaveLength(1); expect(calls('/api/auth/refresh')).toHaveLength(2);
            } finally { release(); }
        });
    it('confirmation timeout after accepted credentials clears local state without restoring the cookie', async () => {
        fetcher.mockResolvedValueOnce(json(null, 401)); await mountHybrid(); await settle();
        const initial = deferred(); fetcher.mockReturnValueOnce(initial.promise);
        const timeout = new AbortController(); vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(timeout.signal);
        fetcher.mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
            options.signal.addEventListener('abort', () => reject(new DOMException('Timed out', 'TimeoutError')), { once: true });
        }));
        let result!: Promise<unknown>; await act(async () => { result = auth.login(payload).catch(error => error); });
        await act(async () => window.dispatchEvent(new Event('pageshow')));
        await act(async () => initial.resolve(json(session()))); await settle();
        expect(AbortSignal.timeout).toHaveBeenCalledWith(15_000);
        await act(async () => timeout.abort()); await settle();
        expect(await result).toMatchObject({ kind: 'cancelled' }); expect(auth.user).toBeNull();
        expect(calls('/api/auth/refresh')).toHaveLength(2);
    });
    it.each(['login', 'logout'])('cancelled confirmation retains the bounded lock but the newer %s wins', async newer => {
        const release = fifoLocks();
        try {
            fetcher.mockResolvedValueOnce(json(null, 401)); await mountHybrid(); await settle();
            const initial = deferred(), leave = new AbortController(), timeout = new AbortController();
            vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(timeout.signal);
            let confirmationSignal!: AbortSignal;
            fetcher.mockReturnValueOnce(initial.promise).mockImplementationOnce((_url, options) => {
                confirmationSignal = options.signal;
                return new Promise((_resolve, reject) => confirmationSignal.addEventListener('abort', () => reject(new DOMException('Timed out', 'TimeoutError')), { once: true }));
            });
            let old!: Promise<unknown>; await act(async () => { old = auth.login(payload, leave.signal).catch(error => error); });
            await act(async () => window.dispatchEvent(new Event('pageshow')));
            await act(async () => initial.resolve(json(session()))); await settle();
            await act(async () => leave.abort()); await settle();
            expect(confirmationSignal.aborted).toBe(false); // Open P3: cancellation does not release the lock.
            let next!: Promise<number>;
            if (newer === 'login') {
                fetcher.mockResolvedValueOnce(json(session('Newest sign-in', sidB)));
                await act(async () => { next = auth.login(payload); });
            } else { fetcher.mockResolvedValueOnce(empty()); await act(async () => auth.logout()); }
            expect(calls('/api/auth/login')).toHaveLength(1); expect(calls('/api/auth/logout')).toHaveLength(0);
            expect(AbortSignal.timeout).toHaveBeenCalledWith(15_000);
            await act(async () => timeout.abort()); await settle();
            expect(await old).toMatchObject({ kind: 'cancelled' });
            if (newer === 'login') { expect(await next).toBe(auth.generation); expect(auth.user?.displayName).toBe('Newest sign-in'); }
            else { expect(auth.user).toBeNull(); expect(calls('/api/auth/logout')).toHaveLength(1); }
            expect(calls('/api/auth/refresh')).toHaveLength(2);
        } finally { release(); }
    });
    it.each(['user', 'session'])('explicit login binds confirmation to its %s identity', async changed => {
        fetcher.mockResolvedValueOnce(json(null, 401)); await mountHybrid(); await settle();
        const initial = deferred(); fetcher.mockReturnValueOnce(initial.promise);
        const otherId = changed === 'user' ? '00000000-0000-4000-8000-000000000099' : id;
        const other = response('Other account', 'Learner', { sub: otherId, sid: sidB });
        other.user.id = otherId; fetcher.mockResolvedValueOnce(json(other));
        let login!: Promise<unknown>; await act(async () => { login = auth.login(payload).catch(error => error); });
        await act(async () => window.dispatchEvent(new Event('pageshow')));
        await act(async () => initial.resolve(json(session('Requested account')))); await settle();
        expect(await login).toMatchObject({ kind: 'protocol' }); expect(auth.user).toBeNull();
        expect(calls('/api/auth/refresh')).toHaveLength(2);
    });
    it('refused sign-in confirmation cannot silently restore the committed login', async () => {
        fetcher.mockResolvedValueOnce(json(null, 401)); await mountHybrid(); await settle();
        const initial=deferred(), confirmation=deferred();
        fetcher.mockReturnValueOnce(initial.promise).mockReturnValueOnce(confirmation.promise).mockResolvedValueOnce(json(session('Silently adopted')));
        let login!: Promise<unknown>; await act(async () => {login=auth.login(payload).catch(error=>error);});
        await act(async () => window.dispatchEvent(new Event('pageshow')));
        await act(async () => initial.resolve(json(session()))); await settle();
        await act(async () => window.dispatchEvent(new Event('focus')));
        await act(async () => confirmation.resolve(json(session()))); await settle();
        expect(await login).toMatchObject({kind:'protocol'});expect(auth.user).toBeNull();
        expect(calls('/api/auth/refresh')).toHaveLength(2);
    });
    it('cancelling an accepted sign-in confirmation cannot restore its cookie session', async () => {
        fetcher.mockResolvedValueOnce(json(null, 401)); await mountHybrid(); await settle();
        const initial = deferred(), confirmation = deferred(), controller = new AbortController();
        fetcher.mockReturnValueOnce(initial.promise).mockReturnValueOnce(confirmation.promise);
        let login!: Promise<unknown>;
        await act(async () => { login = auth.login(payload, controller.signal).catch(error => error); });
        await act(async () => window.dispatchEvent(new Event('pageshow')));
        await act(async () => initial.resolve(json(session()))); await settle();
        await act(async () => controller.abort());
        await act(async () => confirmation.resolve(json(session()))); await settle();
        expect(await login).toMatchObject({ kind: 'cancelled' }); expect(auth.user).toBeNull();
        expect(calls('/api/auth/refresh')).toHaveLength(2);
    });
    it.each([false,true])('wake 401 recovery respects subsequent logout %s without request replay', async logout => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const confirmation=deferred();fetcher.mockReturnValueOnce(confirmation.promise);
        await act(async()=>window.dispatchEvent(new Event('focus')));
        fetcher.mockResolvedValueOnce(json(null,401));
        await act(async()=>{await expect(request('/me/courses',{method:'GET',auth:'authenticated',expectedStatus:200,decode:v=>v})).rejects.toMatchObject({status:401});});
        if(logout){fetcher.mockResolvedValueOnce(empty());await act(async()=>auth.logout());}
        await act(async()=>confirmation.resolve(json(session('Confirmed after wake'))));await settle();
        expect(auth.user?.displayName??null).toBe(logout?null:'Confirmed after wake');
        expect(calls('/api/me/courses')).toHaveLength(1);expect(calls('/api/auth/refresh')).toHaveLength(2);
    });
    it.each(['refusal', 'cancel'])('accepted confirmation %s cannot revive an overlapping old wake', async outcome => {
        uncoordinatedResponses();
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const oldWake = deferred(); fetcher.mockReturnValueOnce(oldWake.promise);
        await act(async () => window.dispatchEvent(new Event('focus')));
        const initial = deferred(), confirmation = deferred(), controller = new AbortController();
        fetcher.mockReturnValueOnce(initial.promise).mockReturnValueOnce(confirmation.promise);
        let login!: Promise<unknown>; await act(async () => { login = auth.login(payload, controller.signal).catch(error => error); });
        await act(async () => window.dispatchEvent(new Event('pageshow')));
        await act(async () => initial.resolve(json(session('Requested sign-in', sidB)))); await settle();
        if (outcome === 'cancel') await act(async () => controller.abort());
        await act(async () => confirmation.resolve(outcome === 'cancel' ? json(session('Requested sign-in', sidB)) : json(null, 401))); await settle();
        expect(await login).toMatchObject(outcome === 'cancel' ? { kind: 'cancelled' } : { kind: 'http', status: 401 });
        await act(async () => oldWake.resolve(json(session('Rejected previous session')))); await settle();
        expect(auth.user).toBeNull(); expect(auth.restoring).toBe(false);
        expect(calls('/api/auth/refresh')).toHaveLength(3); expect(calls('/api/auth/login')).toHaveLength(1);
    });
    it.each(['session', 'account'])('an old wake cannot restore the previous %s after a newer sign-in gets 401', async changed => {
        uncoordinatedResponses();
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const oldWake = deferred(); fetcher.mockReturnValueOnce(oldWake.promise);
        await act(async () => window.dispatchEvent(new Event('focus')));
        const nextId = changed === 'account' ? '00000000-0000-4000-8000-000000000099' : id;
        const next = response('New sign-in', 'Learner', { sub: nextId, sid: sidB }); next.user.id = nextId;
        expect(decodeLoginResponse(next).user.id).toBe(nextId);
        fetcher.mockResolvedValueOnce(json(next)); await act(async () => { await auth.login(payload); });
        expect(auth.user?.id).toBe(nextId);
        fetcher.mockResolvedValueOnce(json(null, 401));
        await act(async () => { await expect(request('/me/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: v => v })).rejects.toMatchObject({ status: 401 }); });
        await act(async () => oldWake.resolve(json(session('Previous session')))); await settle();
        expect(auth.user).toBeNull(); expect(auth.restoring).toBe(false);
        expect(calls('/api/auth/refresh')).toHaveLength(2); expect(calls('/api/me/courses')).toHaveLength(1);
    });
    it('FIFO Web Locks serialize the old wake before the new account and its protected 401', async () => {
        const release = fifoLocks();
        try {
            fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
            const oldWake = deferred(); fetcher.mockReturnValueOnce(oldWake.promise);
            await act(async () => window.dispatchEvent(new Event('focus')));
            const next = response('New account', 'Learner', { sub: '00000000-0000-4000-8000-000000000099', sid: sidB });
            next.user.id = '00000000-0000-4000-8000-000000000099';
            fetcher.mockResolvedValueOnce(json(next));
            let login!: Promise<number>; await act(async () => { login = auth.login(payload); });
            expect(calls('/api/auth/login')).toHaveLength(0);
            await act(async () => oldWake.resolve(json(session()))); await settle();
            expect(await login).toBe(auth.generation); expect(auth.user?.id).toBe(next.user.id);
            fetcher.mockResolvedValueOnce(json(null, 401));
            await act(async () => { await expect(request('/me/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: v => v })).rejects.toMatchObject({ status: 401 }); });
            await settle(); expect(auth.user).toBeNull();
            expect(calls('/api/auth/refresh')).toHaveLength(2); expect(calls('/api/me/courses')).toHaveLength(1);
        } finally { release(); }
    });
    it('a new-session wake owns its refresh and cleanup despite an older wake still finishing', async () => {
        uncoordinatedResponses();
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const oldWake = deferred(); fetcher.mockReturnValueOnce(oldWake.promise);
        await act(async () => window.dispatchEvent(new Event('focus')));
        const next = response('New account', 'Learner', { sub: '00000000-0000-4000-8000-000000000099', sid: sidB });
        next.user.id = '00000000-0000-4000-8000-000000000099';
        fetcher.mockResolvedValueOnce(json(next)); await act(async () => { await auth.login(payload); });
        const currentWake = deferred(); fetcher.mockReturnValueOnce(currentWake.promise);
        await act(async () => window.dispatchEvent(new Event('focus')));
        expect(calls('/api/auth/refresh')).toHaveLength(3);
        // A's obsolete flight must neither confirm nor clear B's in-flight ownership.
        await act(async () => oldWake.resolve(json(session('Previous account')))); await settle();
        expect(auth.user?.id).toBe(next.user.id);
        await act(async () => window.dispatchEvent(new Event('pageshow')));
        expect(calls('/api/auth/refresh')).toHaveLength(3);
        fetcher.mockResolvedValueOnce(json(null, 401));
        await act(async () => { await expect(request('/me/courses', { method: 'GET', auth: 'authenticated', expectedStatus: 200, decode: v => v })).rejects.toMatchObject({ status: 401 }); });
        fetcher.mockResolvedValueOnce(json(next));
        await act(async () => currentWake.resolve(json(next))); await settle();
        expect(auth.user?.id).toBe(next.user.id); expect(auth.restoring).toBe(false);
        expect(calls('/api/auth/refresh')).toHaveLength(4); expect(calls('/api/me/courses')).toHaveLength(1);
        expect(await bearer()).toBe(`Bearer ${next.accessToken}`);
    });
    it('revalidates a sign-in response held across a wake without replaying the credentials', async () => {
        fetcher.mockResolvedValueOnce(json(null, 401)); await mountHybrid(); await settle();
        const stale = deferred(); fetcher.mockReturnValueOnce(stale.promise);
        let signedIn!: Promise<number>; await act(async () => { signedIn = auth.login(payload); });
        const old = session('Stale sign-in'); vi.setSystemTime(Date.now() + 1_200_000);
        fetcher.mockResolvedValueOnce(json(session('Confirmed sign-in')));
        await act(async () => window.dispatchEvent(new Event('pageshow')));
        await act(async () => { stale.resolve(json(old)); await signedIn; }); await settle();
        expect(calls('/api/auth/login')).toHaveLength(1); expect(calls('/api/auth/refresh')).toHaveLength(2);
        expect(auth.user?.displayName).toBe('Confirmed sign-in');
    });
    it.each(['focus', 'pageshow', 'visibilitychange'])('revalidates on %s even when the OS suspended the monotonic clock', async event => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const generation = auth.generation, work = deferred();
        fetcher.mockReturnValueOnce(work.promise);
        // Advancing only the wall clock represents sleep on a platform that pauses performance.now.
        vi.setSystemTime(Date.now() + 3_600_000);
        await act(async () => {
            (event === 'visibilitychange' ? document : window).dispatchEvent(new Event(event));
            window.dispatchEvent(new Event('focus'));
        });
        expect(calls('/api/auth/refresh')).toHaveLength(2);
        await act(async () => work.resolve(json(null, 401))); await settle();
        expect(auth.isAuthenticated).toBe(false); expect(auth.isCurrent(generation)).toBe(false);
        expect(host.textContent).toBe('Anonymous');
    });
    it('does not refresh on a hidden visibility event and discards wake renewal after sign-out', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        await act(async () => document.dispatchEvent(new Event('visibilitychange')));
        expect(calls('/api/auth/refresh')).toHaveLength(1);
        visibility.mockReturnValue('visible');
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        await act(async () => window.dispatchEvent(new Event('focus')));
        fetcher.mockResolvedValueOnce(empty()); await act(async () => auth.logout());
        await act(async () => work.resolve(json(session()))); await settle();
        expect(auth.user).toBeNull();
    });
    it.each([-7_200_000, 7_200_000])('keeps renewal/retry scheduling monotonic after a wall-clock jump of %s ms', async offset => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const generation = auth.generation;
        vi.setSystemTime(Date.now() + offset);
        fetcher.mockRejectedValueOnce(new Error('offline'));
        await act(async () => vi.advanceTimersByTime(839_000)); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(2); expect(auth.isCurrent(generation)).toBe(true);
        fetcher.mockResolvedValueOnce(json(session()));
        await act(async () => vi.advanceTimersByTime(10_000)); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(3); expect(auth.isCurrent(generation)).toBe(true);
        await act(async () => vi.advanceTimersByTime(1000));
        expect(calls('/api/auth/refresh')).toHaveLength(3);
    });
    it('waking after expiry restores from the cookie once, rate-limited', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 901_000);
        fetcher.mockResolvedValueOnce(json(session()));
        await act(async () => window.dispatchEvent(new Event('focus'))); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(2); expect(auth.user?.displayName).toBe('Person A'); expect(auth.restoring).toBe(false);
        vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 901_000);
        await act(async () => window.dispatchEvent(new Event('focus'))); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(3);
    });
    // ---- Independent-review remediation F04/F05 (ADR014 §15). Native-lock evidence is in e2e/. ----
    /** Deliberately bypass transport ordering to retain adversarial state-ownership controls.
     * Production fallback/FIFO ordering is exercised separately by cookie-ordering regressions.
     */
    function uncoordinatedResponses() {
        Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (_name: string, work: () => Promise<unknown>) => work() } });
    }
    it.each([false, true].flatMap(locked => ['session', 'account'].map(changed => ({ locked, changed }))))(
        'cookie ordering preserves a newer $changed with FIFO Web Locks=$locked', async ({ locked, changed }) => {
            const release = locked ? fifoLocks() : () => undefined;
            let cookie = 'A0';
            const sent: string[] = [];
            try {
                fetcher.mockImplementationOnce(async () => { cookie = 'A1'; return json(session()); });
                await mountHybrid(); await settle();
                const oldWake = deferred();
                fetcher.mockImplementationOnce(() => {
                    sent.push(`refresh:${cookie}`);
                    // Model Set-Cookie at response delivery, before frontend currentness checks.
                    return oldWake.promise.then(value => { cookie = 'A2'; return value; });
                });
                await act(async () => window.dispatchEvent(new Event('focus')));
                const nextId = changed === 'account' ? '00000000-0000-4000-8000-000000000099' : id;
                const next = response('New login', 'Learner', { sub: nextId, sid: sidB }); next.user.id = nextId;
                fetcher.mockImplementationOnce(async () => {
                    sent.push(`login:${cookie}`);
                    cookie = 'B0'; return json(next);
                });
                let login!: Promise<number>;
                await act(async () => { login = auth.login(payload); void login.catch(() => undefined); });
                expect(calls('/api/auth/login')).toHaveLength(0);
                await act(async () => oldWake.resolve(json(session()))); await settle();
                expect(await login).toBe(auth.generation); expect(cookie).toBe('B0');
                fetcher.mockImplementationOnce(async () => {
                    sent.push(`refresh:${cookie}`);
                    cookie = 'B1'; return json(next);
                });
                await act(async () => window.dispatchEvent(new Event('focus'))); await settle();
                expect(auth.user?.id).toBe(nextId); expect(await bearer()).toBe(`Bearer ${next.accessToken}`);
                fetcher.mockImplementationOnce(async () => {
                    sent.push(`logout:${cookie}`); cookie = ''; return empty();
                });
                await act(async () => auth.logout()); await settle();
                expect(cookie).toBe(''); expect(auth.user).toBeNull();
                expect(sent).toEqual(['refresh:A1', 'login:A2', 'refresh:B0', 'logout:B1']);
                expect(calls('/api/auth/login')).toHaveLength(1);
            } finally { release(); }
        });
    it.each(['refusal', 'network', 'timeout'])('fallback queue releases after refresh %s and skips a cancelled queued login', async outcome => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const timeout = new AbortController();
        vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(timeout.signal);
        let finish!: (response: Response) => void, reject!: (error: Error) => void;
        fetcher.mockImplementationOnce((_url, options) => new Promise((resolve, fail) => {
            finish = resolve; reject = fail;
            options.signal.addEventListener('abort', () => fail(new DOMException('Timed out', 'TimeoutError')), { once: true });
        }));
        await act(async () => window.dispatchEvent(new Event('focus')));
        const leave = new AbortController(); let abandoned!: Promise<unknown>, newest!: Promise<number>;
        await act(async () => { abandoned = auth.login(payload, leave.signal).catch(error => error); });
        await act(async () => leave.abort());
        const next = session('Newest login', sidB); fetcher.mockResolvedValueOnce(json(next));
        await act(async () => { newest = auth.login(payload); });
        expect(calls('/api/auth/login')).toHaveLength(0);
        await act(async () => {
            if (outcome === 'refusal') finish(json(null, 401));
            else if (outcome === 'network') reject(new Error('offline'));
            else timeout.abort();
        }); await settle();
        expect(await abandoned).toMatchObject({ kind: 'cancelled' });
        expect(await newest).toBe(auth.generation); expect(auth.user?.displayName).toBe('Newest login');
        expect(calls('/api/auth/login')).toHaveLength(1); expect(await bearer()).toBe(`Bearer ${next.accessToken}`);
    });
    function fifoLocks() {
        let tail: Promise<unknown> = Promise.resolve();
        const value = { request: (_name: string, work: () => Promise<unknown>) => { const run = tail.then(work, work); tail = run.catch(() => undefined); return run; } };
        Object.defineProperty(navigator, 'locks', { configurable: true, value });
        return () => Reflect.deleteProperty(navigator, 'locks');
    }
    function channels() {
        const list: { onmessage: ((event: MessageEvent) => void) | null }[] = [];
        vi.stubGlobal('BroadcastChannel', class { onmessage: ((event: MessageEvent) => void) | null = null; constructor() { list.push(this); } postMessage() { /* test double */ } close() { /* test double */ } });
        return list;
    }
    it('F04: a signed-out broadcast during a pending restore discards the late response', async () => {
        const tabs = channels(); const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        await mountHybrid(); expect(auth.restoring).toBe(true);
        await act(async () => tabs.at(-1)!.onmessage?.({ data: { type: 'signed-out' } } as MessageEvent));
        expect(auth.restoring).toBe(false);
        await act(async () => work.resolve(json(session('Person A')))); await settle();
        expect(auth.user).toBeNull(); expect(host.textContent).toBe('Anonymous'); expect(auth.restoring).toBe(false);
    });
    it('F05: an explicit sign-in queued behind a pending restore is sent and wins', async () => {
        const release = fifoLocks();
        try {
            const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
            await mountHybrid();
            fetcher.mockResolvedValueOnce(json(session('Person B', sidB)));
            let signedIn!: Promise<number>;
            await act(async () => { signedIn = auth.login(payload); });
            expect(calls('/api/auth/login')).toHaveLength(0);
            await act(async () => work.resolve(json(session('Person A')))); await settle();
            await act(async () => { await signedIn; });
            expect(calls('/api/auth/login')).toHaveLength(1);
            expect(auth.user?.displayName).toBe('Person B'); expect(auth.restoring).toBe(false);
        } finally { release(); }
    });
    it('F05: a failed explicit sign-in restores the session it superseded', async () => {
        const release = fifoLocks();
        try {
            const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
            await mountHybrid();
            fetcher.mockResolvedValueOnce(json(null, 401));
            let attempt!: Promise<unknown>;
            await act(async () => { attempt = auth.login(payload).catch((e) => e); });
            fetcher.mockResolvedValueOnce(json(session('Person A')));
            await act(async () => work.resolve(json(session('Person A')))); await settle();
            expect(await attempt).toMatchObject({ kind: 'http', status: 401 }); await settle();
            expect(calls('/api/auth/refresh')).toHaveLength(2); expect(auth.user?.displayName).toBe('Person A');
        } finally { release(); }
    });
    it('F05: the old session expiring while a sign-in is in flight does not cancel it', async () => {
        uncoordinatedResponses();
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const monotonic = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 898_000);
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        let signedIn!: Promise<number>;
        await act(async () => { signedIn = auth.login(payload); });
        fetcher.mockResolvedValueOnce(json(null, 401));
        monotonic.mockReturnValue(performance.now() + 2_000);
        await act(async () => window.dispatchEvent(new Event('focus'))); await settle();
        fetcher.mockResolvedValueOnce(json(session('Person B', sidB))); // cookie confirmation after wake
        await act(async () => work.resolve(json(session('Person B', sidB)))); await act(async () => { await signedIn; });
        expect(auth.user?.displayName).toBe('Person B');
    });
    // ---- Second independent-review remediation N02 (ADR014 §16). Native-lock evidence is in e2e/. ----
    const sidC = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    it('N02: a renewal resolving with another sid does not cancel a sign-in queued behind it', async () => {
        const release = fifoLocks();
        try {
            fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
            const renewal = deferred(); fetcher.mockReturnValueOnce(renewal.promise);
            await act(async () => vi.advanceTimersByTime(840_000));
            fetcher.mockResolvedValueOnce(json(session('Person B', sidB)));
            let signedIn!: Promise<number>;
            await act(async () => { signedIn = auth.login(payload); });
            expect(calls('/api/auth/login')).toHaveLength(0);
            await act(async () => renewal.resolve(json(session('Person C', sidC)))); await settle();
            await act(async () => { await signedIn; });
            expect(calls('/api/auth/login')).toHaveLength(1);
            expect(auth.user?.displayName).toBe('Person B');
        } finally { release(); }
    });
    it('N02: a renewal resolving while a sign-in is in flight does not abort or overwrite it', async () => {
        uncoordinatedResponses();
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const signIn = deferred(); fetcher.mockReturnValueOnce(signIn.promise);
        let signedIn!: Promise<number>;
        await act(async () => { signedIn = auth.login(payload); });
        const loginSignal = calls('/api/auth/login')[0][1].signal as AbortSignal;
        fetcher.mockResolvedValueOnce(json(session('Person C', sidC)));
        await act(async () => vi.advanceTimersByTime(840_000)); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(2); expect(loginSignal.aborted).toBe(false);
        expect(auth.user?.displayName).toBe('Person A');
        await act(async () => signIn.resolve(json(session('Person B', sidB)))); await act(async () => { await signedIn; });
        expect(auth.user?.displayName).toBe('Person B'); expect(calls('/api/auth/login')).toHaveLength(1);
    });
    it('N02: a failed sign-in renews the session whose renewal it superseded', async () => {
        uncoordinatedResponses();
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        const generation = auth.generation, signIn = deferred(); fetcher.mockReturnValueOnce(signIn.promise);
        let attempt!: Promise<unknown>;
        await act(async () => { attempt = auth.login(payload).catch((e) => e); });
        fetcher.mockResolvedValueOnce(json(session()));
        await act(async () => vi.advanceTimersByTime(840_000)); await settle();
        fetcher.mockResolvedValueOnce(json(session()));
        await act(async () => signIn.resolve(json(null, 401)));
        expect(await attempt).toMatchObject({ kind: 'http', status: 401 }); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(3);
        expect(auth.user?.displayName).toBe('Person A'); expect(auth.generation).toBe(generation);
    });
    // ---- Final remediation A01 (ADR014 §17): renewal versus a failed sign-in, both completion orders. ----
    /** A response for `sid` whose bearer is recognisable by its signature letter. */
    const signed = (letter: string, name = 'Person A', sid = sidA) => { const value = session(name, sid); value.accessToken = value.accessToken.replace(/\.[^.]+$/, `.${letter.repeat(42)}A`); return value; };
    const bearerOf = (value: { accessToken: string }) => `Bearer ${value.accessToken}`;
    /** Installs session A through a load-time restore and starts its delayed renewal. */
    async function renewalPending() {
        const first = signed('O'); fetcher.mockResolvedValueOnce(json(first)); await mountHybrid(); await settle();
        const renewal = deferred(); fetcher.mockReturnValueOnce(renewal.promise);
        await act(async () => vi.advanceTimersByTime(840_000));
        expect(calls('/api/auth/refresh')).toHaveLength(2);
        return { first, renewal, generation: auth.generation };
    }
    /** The recovered session is usable: its bearer is sent, and its own renewal is scheduled again. */
    async function expectUsable(recovered: { accessToken: string }, refreshes: number, sid = sidA) {
        expect(auth.isAuthenticated).toBe(true); expect(await bearer()).toBe(bearerOf(recovered));
        const next = signed('N', 'Person A', sid); fetcher.mockResolvedValueOnce(json(next));
        await act(async () => vi.advanceTimersByTime(840_000)); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(refreshes + 1); expect(await bearer()).toBe(bearerOf(next));
    }
    it('A01 order A: the renewal completes first, then the explicit sign-in fails; the session renews from the cookie', async () => {
        uncoordinatedResponses();
        const { first, renewal, generation } = await renewalPending();
        const signIn = deferred(); fetcher.mockReturnValueOnce(signIn.promise);
        let attempt!: Promise<unknown>;
        await act(async () => { attempt = auth.login(payload).catch((e) => e); });
        await act(async () => renewal.resolve(json(signed('R')))); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(2); expect(await bearer()).toBe(bearerOf(first));
        const recovered = signed('C'); fetcher.mockResolvedValueOnce(json(recovered));
        await act(async () => signIn.resolve(json(null, 401)));
        expect(await attempt).toMatchObject({ kind: 'http', status: 401 }); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(3); expect(auth.generation).toBe(generation);
        await expectUsable(recovered, 3);
    });
    it('A01 order B: the explicit sign-in fails first, then the delayed renewal completes; the session renews from the cookie', async () => {
        uncoordinatedResponses();
        const { first, renewal, generation } = await renewalPending();
        fetcher.mockResolvedValueOnce(json(null, 401));
        await act(async () => { await expect(auth.login(payload)).rejects.toMatchObject({ kind: 'http', status: 401 }); });
        await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(2); expect(await bearer()).toBe(bearerOf(first));
        const recovered = signed('C'); fetcher.mockResolvedValueOnce(json(recovered));
        await act(async () => renewal.resolve(json(signed('R')))); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(3); expect(auth.generation).toBe(generation);
        // Neither the original bearer nor the superseded renewal's bearer is kept.
        await expectUsable(recovered, 3);
    });
    it('A01: a renewal that completes while the sign-in is queued behind it waits; a failed sign-in then recovers', async () => {
        const release = fifoLocks();
        try {
            const { first, renewal } = await renewalPending();
            fetcher.mockResolvedValueOnce(json(null, 401));
            let attempt!: Promise<unknown>;
            await act(async () => { attempt = auth.login(payload).catch((e) => e); });
            expect(calls('/api/auth/login')).toHaveLength(0);
            const recovered = signed('C'); fetcher.mockResolvedValueOnce(json(recovered));
            await act(async () => renewal.resolve(json(signed('R')))); await settle();
            expect(await attempt).toMatchObject({ kind: 'http', status: 401 }); await settle();
            expect(calls('/api/auth/login')).toHaveLength(1); expect(calls('/api/auth/refresh')).toHaveLength(3);
            expect(await bearer()).not.toBe(bearerOf(first));
            await expectUsable(recovered, 3);
        } finally { release(); }
    });
    it('A01: a queued sign-in the user abandons settles as cancelled; the renewal it superseded still recovers', async () => {
        const release = fifoLocks();
        try {
            const { first, renewal, generation } = await renewalPending();
            const leave = new AbortController();
            let attempt!: Promise<unknown>;
            await act(async () => { attempt = auth.login(payload, leave.signal).catch((e) => e); });
            await act(async () => leave.abort());
            const recovered = signed('C'); fetcher.mockResolvedValueOnce(json(recovered));
            await act(async () => renewal.resolve(json(signed('R')))); await settle();
            expect(await attempt).toMatchObject({ kind: 'cancelled' }); await settle();
            expect(calls('/api/auth/login')).toHaveLength(0); expect(calls('/api/auth/refresh')).toHaveLength(3);
            expect(auth.generation).toBe(generation); expect(await bearer()).not.toBe(bearerOf(first));
            await expectUsable(recovered, 3);
        } finally { release(); }
    });
    it('A01: a renewal that completes while the sign-in is in flight neither aborts nor installs before the sign-in fails', async () => {
        uncoordinatedResponses();
        const { renewal } = await renewalPending();
        const signIn = deferred(); fetcher.mockReturnValueOnce(signIn.promise);
        let attempt!: Promise<unknown>;
        await act(async () => { attempt = auth.login(payload).catch((e) => e); });
        const loginSignal = calls('/api/auth/login')[0][1].signal as AbortSignal;
        await act(async () => renewal.resolve(json(signed('R', 'Person C', sidC)))); await settle();
        expect(loginSignal.aborted).toBe(false); expect(auth.user?.displayName).toBe('Person A');
        const recovered = signed('C'); fetcher.mockResolvedValueOnce(json(recovered));
        await act(async () => signIn.resolve(json(null, 401)));
        expect(await attempt).toMatchObject({ kind: 'http', status: 401 }); await settle();
        expect(auth.user?.displayName).toBe('Person A'); await expectUsable(recovered, 3);
    });
    it('A01: an explicit sign-in that succeeds while the renewal is delayed wins; the late renewal changes nothing', async () => {
        uncoordinatedResponses();
        const { renewal, generation } = await renewalPending();
        const chosen = signed('B', 'Person B', sidB); fetcher.mockResolvedValueOnce(json(chosen));
        await act(async () => { await auth.login(payload); });
        const installed = auth.generation; expect(installed).toBeGreaterThan(generation);
        await act(async () => renewal.resolve(json(signed('R')))); await settle();
        expect(auth.user?.displayName).toBe('Person B'); expect(auth.generation).toBe(installed);
        expect(calls('/api/auth/refresh')).toHaveLength(2); expect(await bearer()).toBe(bearerOf(chosen));
    });
    it('A01: a sign-out before the delayed renewal completes wins, also while a failed sign-in was pending', async () => {
        uncoordinatedResponses();
        const { renewal } = await renewalPending();
        fetcher.mockResolvedValueOnce(json(null, 401));
        await act(async () => { await expect(auth.login(payload)).rejects.toMatchObject({ status: 401 }); });
        fetcher.mockResolvedValueOnce(empty()); await act(async () => auth.logout());
        await act(async () => renewal.resolve(json(signed('R')))); await settle();
        expect(auth.user).toBeNull(); expect(calls('/api/auth/refresh')).toHaveLength(2); expect(calls('/api/auth/logout')).toHaveLength(1);
    });
    it('A01: a newer sign-in supersedes the older one; the renewal waits for the newest and recovers only once', async () => {
        uncoordinatedResponses();
        const { renewal } = await renewalPending();
        const older = deferred(), newer = deferred(); fetcher.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
        let first!: Promise<unknown>, second!: Promise<unknown>;
        await act(async () => { first = auth.login(payload).catch((e) => e); });
        await act(async () => renewal.resolve(json(signed('R')))); await settle();
        await act(async () => { second = auth.login(payload).catch((e) => e); });
        await act(async () => older.resolve(json(signed('X', 'Person X', sidC))));
        expect(await first).toMatchObject({ kind: 'cancelled' }); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(2); expect(auth.user?.displayName).toBe('Person A');
        const recovered = signed('C'); fetcher.mockResolvedValueOnce(json(recovered));
        await act(async () => newer.resolve(json(null, 401)));
        expect(await second).toMatchObject({ kind: 'http', status: 401 }); await settle();
        expect(calls('/api/auth/refresh')).toHaveLength(3); await expectUsable(recovered, 3);
    });
    it('A01: a newer successful sign-in after a superseded one wins over the waiting renewal', async () => {
        uncoordinatedResponses();
        const { renewal } = await renewalPending();
        const older = deferred(); fetcher.mockReturnValueOnce(older.promise);
        let first!: Promise<unknown>;
        await act(async () => { first = auth.login(payload).catch((e) => e); });
        await act(async () => renewal.resolve(json(signed('R')))); await settle();
        const chosen = signed('B', 'Person B', sidB); fetcher.mockResolvedValueOnce(json(chosen));
        await act(async () => { await auth.login(payload); });
        await act(async () => older.resolve(json(signed('X', 'Person X', sidC))));
        expect(await first).toMatchObject({ kind: 'cancelled' }); await settle();
        expect(auth.user?.displayName).toBe('Person B'); expect(calls('/api/auth/refresh')).toHaveLength(2);
        expect(await bearer()).toBe(bearerOf(chosen));
    });
    it('A01: the recovery after a failed sign-in installs another sid as a replacement, never the stale bearer', async () => {
        uncoordinatedResponses();
        const { first, renewal, generation } = await renewalPending();
        fetcher.mockResolvedValueOnce(json(null, 401));
        await act(async () => { await expect(auth.login(payload)).rejects.toMatchObject({ status: 401 }); });
        const recovered = signed('D', 'Person A', sidB); fetcher.mockResolvedValueOnce(json(recovered));
        await act(async () => renewal.resolve(json(signed('R')))); await settle();
        expect(auth.generation).toBeGreaterThan(generation); expect(auth.user?.displayName).toBe('Person A');
        expect(await bearer()).not.toBe(bearerOf(first)); await expectUsable(recovered, 3, sidB);
    });
    it('A01: a refused recovery after a failed sign-in ends the session instead of keeping the stale bearer', async () => {
        uncoordinatedResponses();
        const { renewal } = await renewalPending();
        fetcher.mockResolvedValueOnce(json(null, 401));
        await act(async () => { await expect(auth.login(payload)).rejects.toMatchObject({ status: 401 }); });
        fetcher.mockResolvedValueOnce(json(null, 401));
        await act(async () => renewal.resolve(json(signed('R')))); await settle();
        expect(auth.user).toBeNull(); expect(calls('/api/auth/refresh')).toHaveLength(3);
    });
    it('a newer sign-out still cancels a pending sign-in', async () => {
        fetcher.mockResolvedValueOnce(json(null, 401)); await mountHybrid(); await settle();
        const work = deferred(); fetcher.mockReturnValueOnce(work.promise);
        let attempt!: Promise<unknown>;
        await act(async () => { attempt = auth.login(payload).catch((e) => e); });
        fetcher.mockResolvedValueOnce(empty()); await act(async () => auth.logout());
        await act(async () => work.resolve(json(session('Person B', sidB))));
        expect(await attempt).toMatchObject({ kind: 'cancelled' }); expect(auth.user).toBeNull();
    });
    it('never retries a mutation after a refusal or renewal', async () => {
        fetcher.mockResolvedValueOnce(json(session())); await mountHybrid(); await settle();
        fetcher.mockResolvedValueOnce(json(null, 401));
        await act(async () => { await expect(request('/courses/x/membership', { method: 'PUT', auth: 'authenticated', expectedStatus: 200, decode: (v) => v })).rejects.toMatchObject({ status: 401 }); });
        await settle();
        expect(fetcher.mock.calls.filter((call) => (call[1] as RequestInit).method === 'PUT')).toHaveLength(1);
        expect(auth.user).toBeNull();
    });
});
describe('CT02 password-reset REST client (FE06 part 1)', () => {
    const requested = passwordResetRequestedMessage, completed = passwordResetCompletedMessage;
    const requestPath = '/api/auth/password-reset-requests', resetPath = '/api/auth/password-resets';
    const token = `${'A'.repeat(42)}g`, exact = '  exact new password  ';
    const problem = (status: number, title: string, instance: string) => json({
        type: 'about:blank', title, status, detail: 'The request could not be completed.', instance,
    }, status, 'application/problem+json');
    const sent = (index = 0) => ({ url: fetcher.mock.calls[index][0] as string, init: fetcher.mock.calls[index][1] as RequestInit & { headers: Headers } });
    const thrown = (run: () => unknown) => { try { run(); } catch (error) { return error; } throw new Error('Expected a synchronous rejection.'); };
    it('requests a reset with the canonical CT01 email and returns the approved acknowledgement', async () => {
        fetcher.mockResolvedValueOnce(json({ message: requested }, 202));
        const result = await requestPasswordReset({ email: ' \tLEARNER+Tag@EXAMPLE.COM\n' });
        expect(result).toEqual({ message: requested }); expect(Object.isFrozen(result)).toBe(true);
        const { url, init } = sent();
        expect(url).toBe(`http://localhost:8080${requestPath}`);
        expect(init).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error' });
        expect(JSON.parse(init.body as string)).toEqual({ email: 'learner+tag@example.com' });
        expect(init.headers.get('Content-Type')).toBe('application/json'); expect(init.headers.has('Authorization')).toBe(false);
        expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it.each(['\u212a@example.com', 'a@example.com\u00a0', '\ufeffa@example.com', '\u00e9@example.com', 'not-an-email', '', '   '])('rejects reset-request email %# before transport', (email) => {
        expect(thrown(() => requestPasswordReset({ email }))).toMatchObject({ kind: 'validation', fields: { email: stripInput(email) ? 'Enter a valid ASCII email address.' : 'Enter your email address.' } });
        expect(fetcher).not.toHaveBeenCalled();
    });
    it('confirms with the exact capability and untrimmed password in the POST body only', async () => {
        fetcher.mockResolvedValueOnce(json({ message: completed }));
        const result = await confirmPasswordReset({ token, password: exact });
        expect(result).toEqual({ message: completed }); expect(Object.isFrozen(result)).toBe(true);
        const { url, init } = sent();
        expect(url).toBe(`http://localhost:8080${resetPath}`); expect(url).not.toContain(token);
        expect(init).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error' });
        expect(JSON.parse(init.body as string)).toEqual({ token, password: exact });
        expect(init.headers.has('Authorization')).toBe(false);
        expect(localStorage.length + sessionStorage.length).toBe(0);
    });
    it.each([
        ['a'.repeat(14), false], ['a'.repeat(15), true], ['😀'.repeat(14) + 'a'.repeat(16), true], ['😀'.repeat(14) + 'a'.repeat(17), false],
    ])('applies the CT01 password predicate %# before transport', async (password, valid) => {
        if (valid) {
            fetcher.mockResolvedValueOnce(json({ message: completed }));
            await confirmPasswordReset({ token, password }); expect(JSON.parse(sent().init.body as string).password).toBe(password);
        } else {
            expect(thrown(() => confirmPasswordReset({ token, password }))).toMatchObject({ kind: 'validation', fields: { password: 'Use at least 15 Unicode characters and at most 72 UTF-8 bytes.' } });
            expect(fetcher).not.toHaveBeenCalled();
        }
    });
    it.each([[{}], [null], [[]], ['text'], [{ message: 1 }], [{ message: 'Something else.' }], [{ message: requested, token: 'x' }], [{ message: completed }]])(
        'rejects acknowledgement body %# as a protocol error', async (body) => {
            fetcher.mockResolvedValueOnce(json(body, 202));
            await expect(requestPasswordReset({ email: 'a@example.com' })).rejects.toMatchObject({ kind: 'protocol' });
        });
    it.each([[{}], [null], [{ message: 'Signed in.' }], [{ message: completed, accessToken: 'x' }], [{ message: requested }]])(
        'rejects completion body %# as a protocol error', async (body) => {
            fetcher.mockResolvedValueOnce(json(body));
            await expect(confirmPasswordReset({ token, password: exact })).rejects.toMatchObject({ kind: 'protocol' });
        });
    it.each([
        ['request', 200, 'application/json'], ['request', 202, 'text/plain'], ['confirm', 202, 'application/json'], ['confirm', 200, 'application/problem+json'],
    ] as const)('rejects an unexpected %s success (%i %s)', async (operation, status, media) => {
        fetcher.mockResolvedValueOnce(json({ message: operation === 'request' ? requested : completed }, status, media));
        const call = operation === 'request' ? requestPasswordReset({ email: 'a@example.com' }) : confirmPasswordReset({ token, password: exact });
        await expect(call).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('rejects malformed success JSON', async () => {
        fetcher.mockResolvedValueOnce(new Response('{"message":', { status: 202, headers: { 'Content-Type': 'application/json' } }));
        await expect(requestPasswordReset({ email: 'a@example.com' })).rejects.toMatchObject({ kind: 'protocol' });
    });
    // AU07 answers every 400 of these operations with a field-free problem (BusinessRuleException): the capability
    // failure carries the ADR006 §9.2 detail, a refused password or closed-syntax failure the safe default detail.
    it.each([
        ['an invalid, used, replaced or expired capability', resetPath, 'Reset link is invalid or expired.'],
        ['a refused password or malformed confirmation', resetPath, 'The request is invalid.'],
        ['a malformed reset request', requestPath, 'The request is invalid.'],
    ])('maps the producer 400 for %s to a field-free error without server text', async (_case, path, detail) => {
        fetcher.mockResolvedValueOnce(json({ type: 'about:blank', title: 'Bad Request', status: 400, detail, instance: path }, 400, 'application/problem+json'));
        const call = path === resetPath ? confirmPasswordReset({ token, password: exact }) : requestPasswordReset({ email: 'a@example.com' });
        const error = await call.catch((failure) => failure);
        expect(error).toMatchObject({ kind: 'http', status: 400, message: 'Please check the supplied information.' });
        expect(error.fields).toEqual({}); expect(error.problem).toMatchObject({ detail: 'Please check the supplied information.', errors: [] });
        expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it.each([[415, 'Unsupported Media Type'], [500, 'Internal Server Error']])('maps %i without retrying', async (status, title) => {
        fetcher.mockResolvedValueOnce(problem(status, title, requestPath));
        await expect(requestPasswordReset({ email: 'a@example.com' })).rejects.toMatchObject({ kind: 'http', status });
        expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('maps a network failure without retrying', async () => {
        fetcher.mockRejectedValueOnce(new Error('private'));
        await expect(confirmPasswordReset({ token, password: exact })).rejects.toMatchObject({ kind: 'network' });
        expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it('honours abort and isCurrent before transport and after the response', async () => {
        const aborted = new AbortController(); aborted.abort();
        await expect(requestPasswordReset({ email: 'a@example.com' }, aborted.signal)).rejects.toMatchObject({ kind: 'cancelled' });
        await expect(confirmPasswordReset({ token, password: exact }, undefined, () => false)).rejects.toMatchObject({ kind: 'cancelled' });
        expect(fetcher).not.toHaveBeenCalled();
        const late = new AbortController(), first = deferred(); fetcher.mockReturnValueOnce(first.promise);
        const pendingAbort = requestPasswordReset({ email: 'a@example.com' }, late.signal).catch((error) => error);
        late.abort(); first.resolve(json({ message: requested }, 202));
        expect(await pendingAbort).toMatchObject({ kind: 'cancelled' });
        let current = true; const second = deferred(); fetcher.mockReturnValueOnce(second.promise);
        const pendingStale = confirmPasswordReset({ token, password: exact }, undefined, () => current).catch((error) => error);
        current = false; second.resolve(json({ message: completed }));
        expect(await pendingStale).toMatchObject({ kind: 'cancelled' });
    });
    it('neither sends nor ends the current session', async () => {
        await mount(); await signIn(); const generation = auth.generation;
        fetcher.mockResolvedValueOnce(json({ message: completed }));
        await act(async () => { await confirmPasswordReset({ token, password: exact }); });
        const [url, init] = fetcher.mock.calls.at(-1)! as [string, RequestInit & { headers: Headers }];
        expect(url).toBe(`http://localhost:8080${resetPath}`); expect(init.credentials).toBe('omit'); expect(init.headers.has('Authorization')).toBe(false);
        expect(auth.isAuthenticated).toBe(true); expect(auth.generation).toBe(generation);
    });
});


describe('FE32 one shared start decision and one-use Profile memory', () => {
    it.each([['Learner', '/home'], ['Instructor', '/teach'], ['Administrator', '/admin']] as const)
    ('uses the delivered start for %s, gives Profile precedence once and clears it on explicit logout', async (role, start) => {
        await mount(); await signIn('Role fixture', role);
        expect(auth.startPath).toBe(start); expect(auth.consumeReturn()).toBe(start);
        auth.rememberProfile(); expect(auth.startPath).toBe('/profile'); expect(auth.startPath).toBe('/profile');
        expect(auth.consumeReturn()).toBe('/profile'); expect(auth.startPath).toBe(start); expect(auth.consumeReturn()).toBe(start);
        auth.rememberProfile(); await act(async () => auth.logout()); await signIn('Next session', role);
        expect(auth.startPath).toBe(start); expect(auth.consumeReturn()).toBe(start);
    });
});
