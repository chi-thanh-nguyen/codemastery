import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, Link as TextLink, Typography } from '@mui/material';
import { Link, useLocation, useNavigate } from 'react-router';
import { AuthLayout } from '../../../layouts/AuthLayout';
import { PasswordChecklist } from '../components/RegisterForm';
import { PasswordField } from '../components/PasswordField';
import { PendingStatus, pendingSubmitProps, RecoveryErrorSummary, RecoveryFailureAlert, recoveryFailureOf, recoveryLinkSx, useBlurRevalidation, useSubmissionFocus } from './ForgotPasswordPage';
import type { RecoveryFailure } from './ForgotPasswordPage';
import { confirmPasswordReset } from '../api/authApi';
import { checkPassword, passwordResetCompletedMessage } from '../types/authTypes';
import { ApiError } from '../../../shared/types/apiTypes';

const passwordRule = 'Use at least 15 Unicode characters and at most 72 UTF-8 bytes.';
const mismatch = 'Passwords must match.';
/** The unchanged CT01 predicate the API client applies (code points and UTF-8 bytes; never trimmed). */
const passwordProblem = (value: string) => { try { checkPassword(value); return undefined; } catch (error) { return error instanceof ApiError ? error.fields.password ?? passwordRule : passwordRule; } };
/** The page changes in place, so focus moves to its new title (made focusable the way route focus does). */
function focusTitle() {
    const heading = document.querySelector<HTMLElement>('main h1');
    if (heading) { heading.tabIndex = -1; heading.focus(); }
}

export interface ResetPasswordPageProps {
    onSubmit: (password: string) => void;
    state: 'idle' | 'submitting' | 'done' | 'expired' | 'error';
    signInLink: ReactNode;
    requestNewLink: ReactNode;
    notice?: ReactNode;
    /** The decoded CT02 completion message, shown verbatim; the preview falls back to the approved text. */
    successMessage?: string;
    /** Which F14 failure the error state reports (default: network). */
    failure?: RecoveryFailure;
    /** A password error from the local CT01 check in the API client (the API itself returns no field errors). */
    passwordError?: string;
}

/** F1 step 5: new password with the live CT01 checklist; success creates no session. */
export function ResetPasswordPage({ onSubmit, state, signInLink, requestNewLink, notice, successMessage, failure = 'network', passwordError }: ResetPasswordPageProps) {
    const [password, setPassword] = useState(''), [confirm, setConfirm] = useState(''), [visible, setVisible] = useState(false), [errors, setErrors] = useState<Record<string, string>>({});
    /** Set when a later submit fails the local check: the F14 alert then describes an earlier attempt and is hidden. */
    const [failureSuperseded, setFailureSuperseded] = useState(false);
    const passwordInput = useRef<HTMLInputElement>(null), confirmInput = useRef<HTMLInputElement>(null), alert = useRef<HTMLDivElement>(null), submit = useRef<HTMLButtonElement>(null);
    const pending = state === 'submitting', afterBlur = useBlurRevalidation(), { start, finish } = useSubmissionFocus();
    /**
     * F1: on blur, only fields already in error are re-validated; the confirmation is checked against the current
     * password. It reads the fields' current values, because a pointer-caused blur is applied after the press ends.
     */
    const revalidate = () => setErrors((current) => {
        const password = passwordInput.current?.value ?? '', confirm = confirmInput.current?.value ?? '';
        const next = { ...current };
        if (current.password) { const problem = passwordProblem(password); if (problem) next.password = problem; else delete next.password; }
        if (current.confirm && password === confirm) delete next.confirm;
        return next;
    });
    useEffect(() => { if (passwordError) { setErrors((current) => ({ ...current, password: passwordError })); if (finish()) passwordInput.current?.focus(); } }, [passwordError, finish]);
    useEffect(() => {
        if (state !== 'submitting' && finish()) {
            if (state === 'error') alert.current?.focus();
            if (state === 'done' || state === 'expired') focusTitle();
        }
    }, [state, finish]);
    if (state === 'expired') {
        return <AuthLayout title="This reset link is invalid or has expired." subtitle="Request a new link from the sign-in page." notice={notice}>
            <Box sx={{ display: 'grid', gap: 2 }}>{requestNewLink}</Box>
        </AuthLayout>;
    }
    if (state === 'done') {
        return <AuthLayout title="Password updated" subtitle="You can now use your new password." notice={notice}>
            <Box sx={{ display: 'grid', gap: 3 }}>
                <Alert severity="success" role="status">
                    <Box>{successMessage ?? passwordResetCompletedMessage}</Box>
                    <Box sx={{ mt: 0.5 }}>Other signed-in sessions on your account have been signed out.</Box>
                </Alert>
                {signInLink}
            </Box>
        </AuthLayout>;
    }
    return <AuthLayout title="Reset password" subtitle="Choose a password you don't use anywhere else." notice={notice}>
        <Box component="form" aria-label="Reset password" aria-busy={state === 'submitting'} noValidate sx={{ display: 'grid', gap: 2.5 }} onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            const next: Record<string, string> = {}, problem = passwordProblem(password);
            if (problem) next.password = problem;
            if (password !== confirm) next.confirm = mismatch;
            setErrors(next);
            setFailureSuperseded(!!(next.password || next.confirm));
            if (next.password) { passwordInput.current?.focus(); return; }
            if (next.confirm) { confirmInput.current?.focus(); return; }
            // "Try again" leaves with its alert: keep keyboard focus on the (busy) submit button instead.
            if (document.activeElement !== passwordInput.current && document.activeElement !== confirmInput.current) submit.current?.focus();
            start();
            onSubmit(password);
        }}>
            {state === 'error' && !failureSuperseded && <RecoveryFailureAlert failure={failure} alertRef={alert} />}
            {Object.keys(errors).length > 0 && <RecoveryErrorSummary />}
            <Box><PasswordField inputRef={passwordInput} name="password" label="New password" visible={visible} onToggle={() => setVisible(value => !value)} autoComplete="new-password" required fullWidth value={password} onChange={(event) => setPassword(event.target.value)} onBlur={() => afterBlur(revalidate)}
                error={!!errors.password} helperText={errors.password ?? 'At least 15 Unicode characters, at most 72 UTF-8 bytes.'}
                describedBy="reset-password-helper-text reset-password-rules" id="reset-password" />
                <PasswordChecklist password={password} id="reset-password-rules" /></Box>
            <PasswordField inputRef={confirmInput} name="confirmPassword" label="Confirm new password" visible={visible} onToggle={() => setVisible(value => !value)} autoComplete="new-password" required fullWidth value={confirm} onChange={(event) => setConfirm(event.target.value)} onBlur={() => afterBlur(revalidate)} error={!!errors.confirm} helperText={errors.confirm} />
            <Button ref={submit} type="submit" variant="contained" fullWidth {...pendingSubmitProps(pending)}>{pending ? 'Resetting…' : 'Reset password'}</Button>
        </Box>
        <PendingStatus message={pending ? 'Resetting your password…' : undefined} />
    </AuthLayout>;
}

/** The opaque CT02 capability: 32 random bytes as 43 Base64url characters (OpenAPI `PasswordResetConfirm.token`). */
const capability = /^[A-Za-z0-9_-]{43}$/;
function capabilityFrom(hash: string): string | null {
    const token = new URLSearchParams(hash.replace(/^#/, '')).get('token');
    return token && capability.test(token) ? token : null;
}
const suppliesCapability = (hash: string) => new URLSearchParams(hash.replace(/^#/, '')).has('token');

/**
 * `/reset-password#token=…` (CT16.routes, anonymous; ADR006 §9.3). The capability is read once into
 * component memory and the history entry is replaced with `/reset-password` before paint and before
 * any request, so it never stays in the address bar, the router location, the DOM, storage or logs.
 * A reload therefore has no capability and shows the invalid-link state. A link opened later in the same tab
 * (a same-document fragment navigation, which does not reload the page) replaces the held capability: any
 * request for the previous one is abandoned and the form starts again, or the invalid-link state shows when
 * the new capability is malformed. A fragment without `token` leaves the held capability unchanged.
 *
 * ADR006 §9.3 Referrer-Policy: React hoists the `no-referrer` meta into the document head on the first
 * commit, before any request. Browsers apply it to the rest of this document, also after the meta is
 * removed; that only drops `Referer`. `fetch` requests (mode `cors`) still send the real `Origin`, so
 * ADR014's trusted-Origin checks on refresh and logout are unaffected.
 */
export function ResetPasswordRoute() {
    const location = useLocation(), navigate = useNavigate();
    const [token, setToken] = useState(() => capabilityFrom(location.hash));
    const [state, setState] = useState<ResetPasswordPageProps['state']>(token ? 'idle' : 'expired');
    const [successMessage, setSuccessMessage] = useState<string>(), [failure, setFailure] = useState<RecoveryFailure>('network');
    const [passwordError, setPasswordError] = useState<string>();
    /** Increments when a later link replaces the capability; it remounts the page so no field value carries over. */
    const [link, setLink] = useState(0);
    const work = useRef<AbortController | null>(null);
    /** The fragment already consumed: the one read at mount, then each later one (StrictMode re-runs see no change). */
    const consumed = useRef(location.hash);
    useLayoutEffect(() => {
        if (location.hash !== consumed.current) {
            consumed.current = location.hash;
            if (suppliesCapability(location.hash)) {
                const next = capabilityFrom(location.hash);
                work.current?.abort(); work.current = null; // never apply an answer for the replaced capability
                setToken(next); setState(next ? 'idle' : 'expired');
                setSuccessMessage(undefined); setPasswordError(undefined); setFailure('network'); setLink((value) => value + 1);
            }
        }
        if (location.hash || location.search) navigate('/reset-password', { replace: true });
    }, [location.hash, location.search, navigate]);
    useEffect(() => { if (link) focusTitle(); }, [link]);
    useEffect(() => () => work.current?.abort(), []);
    return <><meta name="referrer" content="no-referrer" /><ResetPasswordPage key={link} state={state} successMessage={successMessage} failure={failure} passwordError={passwordError}
        signInLink={<Button component={Link} to="/login" variant="contained" fullWidth>Sign in</Button>}
        requestNewLink={<Box sx={{ display: 'grid', gap: 2 }}>
            <Button component={Link} to="/forgot-password" variant="contained" fullWidth>Request a new link</Button>
            <Typography variant="body2" sx={{ textAlign: 'center', color: 'text.secondary' }}>
                <TextLink component={Link} to="/login" sx={recoveryLinkSx}>Back to sign in</TextLink>
            </Typography>
        </Box>}
        onSubmit={async (password) => {
            if (!token || work.current) return; // one request at a time; no automatic replay
            const controller = new AbortController();
            work.current = controller;
            setState('submitting'); setPasswordError(undefined);
            try {
                const result = await confirmPasswordReset({ token, password }, controller.signal);
                setSuccessMessage(result.message); setState('done');
            } catch (error) {
                if (controller.signal.aborted || error instanceof ApiError && error.kind === 'cancelled') return;
                if (error instanceof ApiError && error.kind === 'validation') {
                    // The API client's CT01 check refused the password before any request; the capability is kept.
                    setPasswordError(passwordRule); setState('idle');
                } else if (error instanceof ApiError && error.status === 400) {
                    // Every AU07 400 here is field-free. The page sends only a well-formed capability and a password
                    // that passed the identical CT01 predicate, so a 400 is CT02's generic invalid, used, replaced or
                    // expired capability, shown as the F1 invalid-link state.
                    setState('expired');
                } else {
                    setFailure(recoveryFailureOf(error)); setState('error');
                }
            } finally {
                if (work.current === controller) work.current = null;
            }
        }} /></>;
}
