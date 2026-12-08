import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Link as TextLink, TextField, Typography } from '@mui/material';
import { Link } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { authenticationFailure, canonicalDisplayName, canonicalEmail, checkPassword, registrationInput } from '../types/authTypes';
import { ApiError } from '../../../shared/types/apiTypes';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import { PasswordField } from './PasswordField';
import { VerificationCodeField } from './VerificationCodeField';
import { clearCorrectedField, pendingSubmitProps, PendingStatus, useBlurRevalidation, useSubmissionFocus } from '../pages/ForgotPasswordPage';
import { roles } from '../../../app/theme/theme';
import { requestRegistrationEmail } from '../api/authApi';

/** Live checklist mirroring the approved CT01 predicates (code points and UTF-8 bytes, no trimming). */
export function PasswordChecklist({ password, id }: { password: string; id: string }) {
    const checks = [
        { label: 'At least 15 Unicode characters', met: [...password].length >= 15 },
        { label: 'At most 72 UTF-8 bytes', met: password.length > 0 && new TextEncoder().encode(password).length <= 72 },
    ];
    return <Box component="ul" id={id} aria-label="Password rules" sx={{ listStyle: 'none', m: 0, mt: 1, p: 0, display: 'grid', gap: .5 }}>
        {checks.map((check) => <Box component="li" key={check.label} sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: '0.8125rem', fontWeight: 500, color: check.met ? roles.tone.mint.strong : 'text.secondary' }}>
            <PresentationIcon name={check.met ? 'check-circle' : 'dashed-circle'} sx={{ fontSize: 16 }} />
            {check.label}<span className="cm-visually-hidden">{check.met ? ', met' : ', not met yet'}</span>
        </Box>)}
    </Box>;
}

export interface RegisterFormProps { onSuccess: () => void; onVerificationChange?: (email: string | null) => void }
export function RegisterForm({ onSuccess, onVerificationChange }: RegisterFormProps) {
    const auth = useAuth();
    const [displayName, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('');
    const [confirmPassword, setConfirm] = useState(''), [loading, setLoading] = useState(false), [visible, setVisible] = useState(false);
    const [failure, setFailure] = useState<{ message: string; fields: Record<string, string> } | null>(null);
    const [challenge, setChallenge] = useState<string | null>(null), [code, setCode] = useState('');
    const [requestingCode, setRequestingCode] = useState(false), [notice, setNotice] = useState<string | null>(null);
    const [retryAt, setRetryAt] = useState(0), [now, setNow] = useState(performance.now());
    const codeInput = useRef<HTMLInputElement>(null), keepCodeFocus = useRef(false);
    useEffect(() => { onVerificationChange?.(challenge ? canonicalEmail(email) : null); }, [challenge, email, onVerificationChange]);
    useEffect(() => {
        if (!challenge) return;
        if (keepCodeFocus.current) codeInput.current?.focus();
        const timer = window.setInterval(() => setNow(performance.now()), 1000);
        return () => window.clearInterval(timer);
    }, [challenge]);
    const form = useRef<HTMLFormElement>(null), summary = useRef<HTMLDivElement>(null);
    const afterBlur = useBlurRevalidation(), submissionFocus = useSubmissionFocus();
    const rejectedEmail = useRef<string | null>(null);
    const revalidate = (field: 'displayName' | 'email' | 'password' | 'confirmPassword') => afterBlur(() => setFailure(current => clearCorrectedField(current, field, () => {
        const value = (name: string) => (form.current?.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '';
        if (field === 'email') { if (canonicalEmail(value(field)) === rejectedEmail.current) throw new Error('Unchanged email conflict'); }
        else if (field === 'displayName') canonicalDisplayName(value(field));
        else if (field === 'password') checkPassword(value(field));
        else if (value(field) !== value('password')) throw new Error('Passwords must match.');
    })));
    const work = useRef<AbortController | null>(null), alive = useRef(true), focusError = useRef(false);
    const sendCode = async (resend = false) => {
        const controller = new AbortController(), generation = auth.generation;
        if (work.current) return;
        submissionFocus.start();
        work.current = controller; setLoading(true); setRequestingCode(true); setFailure(null); setNotice(null);
        const current = () => alive.current && work.current === controller && !controller.signal.aborted && auth.generation === generation;
        try {
            const response = await requestRegistrationEmail(email, resend ? challenge! : undefined, controller.signal, current);
            if (!current()) return;
            keepCodeFocus.current = submissionFocus.finish();
            const active = document.activeElement;
            if (!resend && keepCodeFocus.current && active instanceof HTMLInputElement && form.current?.contains(active)) active.blur();
            setChallenge(response.challenge);
            if (!resend) setCode('');
            else setNotice("Request received. Delivery isn't confirmed. Keep your code until a newer email arrives.");
            setRetryAt(performance.now() + response.retryAfterSeconds * 1000); setNow(performance.now());
            if (!resend && keepCodeFocus.current) codeInput.current?.focus();
        } catch (error) {
            if (current()) { focusError.current = submissionFocus.finish(); setFailure(authenticationFailure(error, resend ? 'registration-email-resends' : 'registration-email-requests')); }
        } finally { if (work.current === controller) { submissionFocus.finish(); if (alive.current) { work.current = null; setLoading(false); setRequestingCode(false); } } }
    };
    useEffect(() => { alive.current = true; return () => { alive.current = false; work.current?.abort(); }; }, []);
    useLayoutEffect(() => {
        const element = form.current;
        return () => {
            // Registration success removes this form while AuthLayout stays mounted.
            const active = element?.ownerDocument.activeElement;
            if (active instanceof HTMLInputElement && element?.contains(active)) active.blur();
        };
    }, []);
    useLayoutEffect(() => {
        if (!failure || !focusError.current) return;
        focusError.current = false;
        const field = Object.keys(failure.fields)[0];
        const input = field ? form.current?.elements.namedItem(field) : null;
        if (input instanceof HTMLElement) input.focus(); else summary.current?.focus();
    }, [failure]);
    const startAgain = () => {
        setNotice(loading && !requestingCode ? 'Account creation may have finished. Try signing in before creating another account.' : null);
        work.current?.abort(); work.current = null; submissionFocus.finish(); setChallenge(null); setCode('');
        setPassword(''); setConfirm(''); setFailure(null); setLoading(false); setRequestingCode(false);
    };
    const feedback = <Box id="register-feedback" sx={challenge ? { minHeight: '6.5rem', display: 'grid', alignContent: 'start' } : undefined}>
        {failure ? <Alert ref={summary} tabIndex={-1} severity="error">{failure.message}</Alert>
            : notice ? <Alert severity="info" role="status">{notice}</Alert>
                : challenge ? <Typography variant="body2" sx={{ color: 'text.secondary' }}>No code, or unable to verify? Check your email address and spam folder, or start again. Request limits still apply.</Typography> : null}
    </Box>;
    return <><Box component="form" ref={form} aria-label={challenge ? 'Verify your email' : 'Create account'} aria-busy={loading} noValidate sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2.5 }} onSubmit={async (event) => {
        event.preventDefault(); if (loading || work.current) return;
        setFailure(null);
        try {
            registrationInput({ email, password, displayName });
            if (password !== confirmPassword) throw new ApiError('validation', 'Please check the supplied information.', undefined, undefined, { confirmPassword: 'Passwords must match.' });
            if (challenge && !/^[0-9]{6}$/.test(code)) throw new ApiError('validation', 'Enter the six-digit verification code.', undefined, undefined, { code: 'Enter six digits.' });
        } catch (error) { focusError.current = true; setFailure(authenticationFailure(error, 'register')); return; }
        if (!challenge) { await sendCode(); return; }
        const controller = new AbortController();
        submissionFocus.start();
        work.current = controller; setLoading(true);
        let generation = auth.generation;
        try {
            const result = auth.register({ email, password, displayName, challenge, code }, controller.signal);
            generation = auth.generation;
            await result;
            if (alive.current && work.current === controller && !controller.signal.aborted && auth.generation === generation) onSuccess();
        } catch (error) {
            if (!alive.current || work.current !== controller || controller.signal.aborted || auth.generation !== generation || error instanceof ApiError && error.kind === 'cancelled') return;
            focusError.current = submissionFocus.finish();
            rejectedEmail.current = error instanceof ApiError && error.status === 409 && error.problem?.instance === '/api/auth/register' ? canonicalEmail(email) : null;
            const next = authenticationFailure(error, 'register');
            if (rejectedEmail.current) {
                // Details are hidden during verification; cancellation discards stale responses.
                try { if (canonicalEmail((form.current?.elements.namedItem('email') as HTMLInputElement | null)?.value ?? email) !== rejectedEmail.current) delete next.fields.email; }
                catch { delete next.fields.email; }
            }
            if (error instanceof ApiError && (error.kind === 'network' || error.kind === 'protocol'
                || error.kind === 'http' && (error.status ?? 0) >= 500 && error.status !== 503))
                next.message += ' Account creation may have finished. Try signing in before submitting again.';
            if (['email', 'password', 'displayName'].some(field => next.fields[field])) { setChallenge(null); setCode(''); }
            setFailure(next);
        } finally { if (work.current === controller) { submissionFocus.finish(); if (alive.current) { work.current = null; setLoading(false); } } }
    }}>
        {!challenge && (failure || notice) && feedback}
        {challenge ? <>
            <Box>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>Code requested for</Typography>
                <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{canonicalEmail(email)}</Typography>
                <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>If registration is available, a code will be sent. Check your inbox and spam folder.</Typography>
            </Box>
            <VerificationCodeField value={code} inputRef={codeInput} error={!!failure?.fields.code} readOnly={loading && !requestingCode}
                onChange={next => {
                    if (next === code) return;
                    setCode(next);
                    setFailure(current => {
                        if (!current?.fields.code) return current;
                        const fields = { ...current.fields }; delete fields.code;
                        return Object.keys(fields).length ? { ...current, fields } : null;
                    });
                }} />
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>Use this browser. Codes expire 10 minutes after issue or at the 30-minute registration cutoff. A newly issued code replaces the previous code.</Typography>
        </> : <>
        <TextField id="register-displayName" name="displayName" label="Display name" autoComplete="name" required fullWidth slotProps={{ htmlInput: { readOnly: loading } }}
            value={displayName} onChange={(event) => setName(event.target.value)} onBlur={() => revalidate('displayName')} error={!!failure?.fields.displayName} helperText={failure?.fields.displayName ?? 'Shown to instructors and in your profile.'} />
        <TextField id="register-email" name="email" label="Email address" type="email" autoComplete="email" required fullWidth slotProps={{ htmlInput: { readOnly: loading } }}
            value={email} onChange={(event) => setEmail(event.target.value)} onBlur={() => revalidate('email')} error={!!failure?.fields.email} helperText={failure?.fields.email} />
        <Box>
            <PasswordField id="register-password" name="password" label="Password" readOnly={loading} visible={visible} onToggle={() => setVisible(value => !value)} autoComplete="new-password" required fullWidth
                value={password} onChange={(event) => setPassword(event.target.value)} onBlur={() => revalidate('password')} error={!!failure?.fields.password}
                helperText={failure?.fields.password ?? 'At least 15 Unicode characters, at most 72 UTF-8 bytes.'}
                describedBy="register-password-helper-text register-password-rules" />
            <PasswordChecklist password={password} id="register-password-rules" />
        </Box>
        <PasswordField id="register-confirm" name="confirmPassword" label="Confirm password" readOnly={loading} visible={visible} onToggle={() => setVisible(value => !value)} autoComplete="new-password" required fullWidth
            value={confirmPassword} onChange={(event) => setConfirm(event.target.value)} onBlur={() => revalidate('confirmPassword')} error={!!failure?.fields.confirmPassword} helperText={failure?.fields.confirmPassword} />
        </>}
        <Button type="submit" variant="contained" fullWidth {...pendingSubmitProps(loading)} sx={{ mt: .5 }}>{challenge ? 'Verify and create account' : 'Send verification code'}</Button>
        {challenge && <>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, justifyContent: 'space-between', alignItems: 'center' }}>
                <Button type="button" variant="outlined" {...pendingSubmitProps(loading || now < retryAt)}
                    onClick={() => { if (!loading && now >= retryAt) void sendCode(true); }}>
                    {now < retryAt ? `Resend code in ${Math.ceil((retryAt - now) / 1000)}s` : 'Resend code'}
                </Button>
                <Button type="button" onClick={startAgain}>Start again</Button>
            </Box>
            {feedback}
            <Typography variant="body2" sx={{ borderTop: `1px solid ${roles.line.hairline}`, pt: 2 }}>Already registered? <TextLink component={Link} to="/login" sx={{ fontWeight: 600 }}>Sign in</TextLink> or <TextLink component={Link} to="/forgot-password" sx={{ fontWeight: 600 }}>reset your password</TextLink>.</Typography>
        </>}
        {loading && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CircularProgress size={18} aria-labelledby="register-status" /><Typography id="register-status" variant="body2">{requestingCode ? 'Requesting your code…' : 'Verifying your code…'}</Typography>
        </Box>}
        {!challenge && <Typography sx={{ color: 'text.secondary' }}>Already have an account? <TextLink component={Link} to="/login" sx={{ fontWeight: 600 }}>Sign in</TextLink></Typography>}
    </Box><PendingStatus message={loading ? requestingCode ? 'Requesting your code…' : 'Verifying your code…' : undefined} /></>;
}
