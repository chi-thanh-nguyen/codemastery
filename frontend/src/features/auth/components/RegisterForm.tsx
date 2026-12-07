import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Link as TextLink, TextField, Typography } from '@mui/material';
import { Link } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { authenticationFailure, canonicalDisplayName, canonicalEmail, checkPassword, registrationInput } from '../types/authTypes';
import { ApiError } from '../../../shared/types/apiTypes';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import { PasswordField } from './PasswordField';
import { clearCorrectedField, pendingSubmitProps, PendingStatus, useBlurRevalidation, useSubmissionFocus } from '../pages/ForgotPasswordPage';
import { roles } from '../../../app/theme/theme';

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

export interface RegisterFormProps { onSuccess: () => void }
export function RegisterForm({ onSuccess }: RegisterFormProps) {
    const auth = useAuth();
    const [displayName, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('');
    const [confirmPassword, setConfirm] = useState(''), [loading, setLoading] = useState(false), [visible, setVisible] = useState(false);
    const [failure, setFailure] = useState<{ message: string; fields: Record<string, string> } | null>(null);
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
    return <><Box component="form" ref={form} aria-label="Create account" aria-busy={loading} noValidate sx={{ display: 'grid', gap: 2.5 }} onSubmit={async (event) => {
        event.preventDefault(); if (loading || work.current) return;
        setFailure(null);
        try {
            registrationInput({ email, password, displayName });
            if (password !== confirmPassword) throw new ApiError('validation', 'Please check the supplied information.', undefined, undefined, { confirmPassword: 'Passwords must match.' });
        } catch (error) { focusError.current = true; setFailure(authenticationFailure(error, 'register')); return; }
        const controller = new AbortController();
        submissionFocus.start();
        work.current = controller; setLoading(true);
        let generation = auth.generation;
        try {
            const result = auth.register({ email, password, displayName }, controller.signal);
            generation = auth.generation;
            await result;
            if (alive.current && work.current === controller && !controller.signal.aborted && auth.generation === generation) onSuccess();
        } catch (error) {
            if (!alive.current || work.current !== controller || controller.signal.aborted || auth.generation !== generation || error instanceof ApiError && error.kind === 'cancelled') return;
            focusError.current = submissionFocus.finish();
            rejectedEmail.current = error instanceof ApiError && error.status === 409 && error.problem?.instance === '/api/auth/register' ? canonicalEmail(email) : null;
            const failure = authenticationFailure(error, 'register');
            if (rejectedEmail.current) {
                // A conflict describes the submitted address, never a replacement typed while waiting.
                try { if (canonicalEmail((form.current?.elements.namedItem('email') as HTMLInputElement | null)?.value ?? '') !== rejectedEmail.current) delete failure.fields.email; }
                catch { delete failure.fields.email; }
            }
            setFailure(failure);
        } finally { submissionFocus.finish(); if (alive.current && work.current === controller) { work.current = null; setLoading(false); } }
    }}>
        {failure && <Alert ref={summary} tabIndex={-1} severity="error">{failure.message}</Alert>}
        <TextField id="register-displayName" name="displayName" label="Display name" autoComplete="name" required fullWidth
            value={displayName} onChange={(event) => setName(event.target.value)} onBlur={() => revalidate('displayName')} error={!!failure?.fields.displayName} helperText={failure?.fields.displayName ?? 'Shown to instructors and in your profile.'} />
        <TextField id="register-email" name="email" label="Email address" type="email" autoComplete="email" required fullWidth
            value={email} onChange={(event) => setEmail(event.target.value)} onBlur={() => revalidate('email')} error={!!failure?.fields.email} helperText={failure?.fields.email} />
        <Box>
            <PasswordField id="register-password" name="password" label="Password" visible={visible} onToggle={() => setVisible(value => !value)} autoComplete="new-password" required fullWidth
                value={password} onChange={(event) => setPassword(event.target.value)} onBlur={() => revalidate('password')} error={!!failure?.fields.password}
                helperText={failure?.fields.password ?? 'At least 15 Unicode characters, at most 72 UTF-8 bytes.'}
                describedBy="register-password-helper-text register-password-rules" />
            <PasswordChecklist password={password} id="register-password-rules" />
        </Box>
        <PasswordField id="register-confirm" name="confirmPassword" label="Confirm password" visible={visible} onToggle={() => setVisible(value => !value)} autoComplete="new-password" required fullWidth
            value={confirmPassword} onChange={(event) => setConfirm(event.target.value)} onBlur={() => revalidate('confirmPassword')} error={!!failure?.fields.confirmPassword} helperText={failure?.fields.confirmPassword} />
        <Button type="submit" variant="contained" fullWidth {...pendingSubmitProps(loading)} sx={{ mt: .5 }}>Create account</Button>
        {loading && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CircularProgress size={18} aria-labelledby="register-status" /><Typography id="register-status" variant="body2">Creating your account…</Typography>
        </Box>}
        <Typography sx={{ color: 'text.secondary' }}>Already have an account? <TextLink component={Link} to="/login" sx={{ fontWeight: 600 }}>Sign in</TextLink></Typography>
    </Box><PendingStatus message={loading ? 'Creating your account…' : undefined} /></>;
}
