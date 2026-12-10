import { ApiError, formFailure, isRecord, protocolError } from '../../../shared/types/apiTypes';

export type UserRole = 'Learner' | 'Instructor' | 'Administrator';
export interface PublicUser { id: string; displayName: string; role: UserRole }
export interface RegistrationDetails { email: string; password: string; displayName: string }
export interface RegisterRequest extends RegistrationDetails { challenge: string; code: string }
export interface LoginRequest { email: string; password: string }
export interface LoginResponse { accessToken: string; tokenType: 'Bearer'; expiresIn: 900; user: PublicUser }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const control = /[\u0000-\u001f\u007f-\u009f]/;
// Unicode mode treats a valid surrogate pair as one supplementary code point.
const malformedUnicode = /[\uD800-\uDFFF]/u;
// CT01 uses Hibernate's email-domain grammar, including scoped link-local literals.
// An email literal is not a navigation host: the WHATWG URL parser rejects valid inputs here.
const ipv6Hex = '[0-9a-f]{1,4}', ipv4Octet = '(?:25[0-5]|(?:2[0-4]|1?[0-9])?[0-9])';
const ipv6EmailDomain = new RegExp(`^\\[ipv6:(?:${[
    `(?:${ipv6Hex}:){7}${ipv6Hex}`, `(?:${ipv6Hex}:){1,7}:`,
    `(?:${ipv6Hex}:){1,6}:${ipv6Hex}`, `(?:${ipv6Hex}:){1,5}(?::${ipv6Hex}){1,2}`,
    `(?:${ipv6Hex}:){1,4}(?::${ipv6Hex}){1,3}`, `(?:${ipv6Hex}:){1,3}(?::${ipv6Hex}){1,4}`,
    `(?:${ipv6Hex}:){1,2}(?::${ipv6Hex}){1,5}`, `${ipv6Hex}:(?:(?::${ipv6Hex}){1,6})`,
    `:(?:(?::${ipv6Hex}){1,7}|:)`, 'fe80:(?::[0-9a-f]{0,4}){0,4}%[0-9a-z]+',
    `::(?:ffff(?::0{1,4})?:)?(?:${ipv4Octet}\\.){3}${ipv4Octet}`,
    `(?:${ipv6Hex}:){1,4}:(?:${ipv4Octet}\\.){3}${ipv4Octet}`,
].join('|')})\\]$`);
// Match the producer's Java String.strip (not JS trim's extra NBSP/BOM removal).
const javaWhitespace = /[\u0009-\u000d\u001c-\u0020\u1680\u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]/;
export function stripInput(value: string) {
    let start = 0, end = value.length;
    while (start < end && javaWhitespace.test(value[start])) start++;
    while (end > start && javaWhitespace.test(value[end - 1])) end--;
    return value.slice(start, end);
}
function invalid(field: string, message: string): never {
    throw new ApiError('validation', 'Please check the supplied information.', undefined, undefined, { [field]: message });
}
export function canonicalEmail(value: string) {
    const trimmed = stripInput(value);
    if (!trimmed) return invalid('email', 'Enter your email address.');
    // Reject Unicode BEFORE lowercasing (Kelvin sign must never become ASCII k).
    if (!/^[\x21-\x7e]+$/.test(trimmed)) return invalid('email', 'Enter a valid ASCII email address.');
    const email = trimmed.toLowerCase(), split = email.lastIndexOf('@');
    const local = email.slice(0, split), domain = email.slice(split + 1);
    const atom = "[a-z0-9!#$%&'*+/=?^_`{|}~-]+";
    const quoted = '"(?:[a-z0-9!#$%&\'*.(),<>\\[\\]:;@+/=?^_`{|}~-]|\\\\[\\\\"])+"';
    const localPattern = new RegExp(`^(?:${atom}|${quoted})(?:\\.(?:${atom}|${quoted}))*$`, 'i');
    const label = /^[a-z0-9!#$%&'*+/=?^_`{|}~]+(?:-+[a-z0-9!#$%&'*+/=?^_`{|}~]+)*$/i;
    let domainValid = domain.length <= 255 && domain.split('.').every((part) => part.length <= 63 && label.test(part));
    if (/^\[\d{1,3}(?:\.\d{1,3}){3}\]$/.test(domain)) domainValid = true;
    if (domain.startsWith('[ipv6:') && domain.endsWith(']')) {
        // Java IDN.toASCII also bounds each ASCII label to 63 and the domain to 255.
        domainValid = domain.length <= 255 && domain.split('.').every(part => part.length <= 63) && ipv6EmailDomain.test(domain);
    }
    if (split < 1 || local.length > 64 || !localPattern.test(local) || !domainValid) {
        return invalid('email', 'Enter a valid ASCII email address.');
    }
    return email;
}
/** CT01's Unicode representation and length predicate; never trim or normalize the credential. */
export function checkPassword(password: string) {
    if (!password) invalid('password', 'Enter a password.');
    if (malformedUnicode.test(password) || [...password].length < 15 || new TextEncoder().encode(password).length > 72) {
        invalid('password', 'Use at least 15 Unicode characters and at most 72 UTF-8 bytes.');
    }
}
export function canonicalDisplayName(value: string) {
    const displayName = stripInput(value);
    if (!displayName) return invalid('displayName', 'Enter your display name.');
    if ([...displayName].length > 100 || control.test(displayName) || malformedUnicode.test(displayName)) {
        return invalid('displayName', 'Use a nonblank display name of at most 100 characters without controls.');
    }
    return displayName;
}
export function registrationInput(payload: RegistrationDetails): RegistrationDetails {
    const email = canonicalEmail(payload.email), displayName = canonicalDisplayName(payload.displayName);
    checkPassword(payload.password);
    return { email, displayName, password: payload.password };
}

export interface RegistrationEmailResponse { message: string; challenge: string; retryAfterSeconds: 60 }
export const registrationEmailMessage = 'If registration is available, a verification code will be sent. Check your inbox.';
export function decodeRegistrationEmail(value: unknown): RegistrationEmailResponse {
    if (!isRecord(value) || !exactKeys(value, ['message', 'challenge', 'retryAfterSeconds'])
        || value.message !== registrationEmailMessage || value.retryAfterSeconds !== 60
        || typeof value.challenge !== 'string' || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value.challenge)) throw protocolError();
    return { message: registrationEmailMessage, challenge: value.challenge, retryAfterSeconds: 60 };
}
export function loginInput(payload: LoginRequest): LoginRequest {
    return { email: canonicalEmail(payload.email), password: payload.password };
}

/** Presentation only: operation-specific, code-owned feedback; never expose server diagnostics. */
export function authenticationFailure(error: unknown, operation: 'login' | 'register' | 'registration-email-requests' | 'registration-email-resends') {
    const failure = formFailure(error, operation === 'login' ? ['email', 'password'] : ['email', 'password', 'displayName', 'confirmPassword', 'code']);
    if (!(error instanceof ApiError)) return { ...failure, message: 'The request could not be completed. Please try again.' };
    if (error.kind === 'network') return { message: "We couldn't reach CodeMastery. Check your connection and try again.", fields: {} };
    if (error.kind !== 'http') return failure;
    if (operation === 'login' && error.status === 401) {
        return { message: 'Incorrect email address or password. Please try again.', fields: {} };
    }
    if (operation === 'register' && error.status === 409 && error.problem?.instance === '/api/auth/register') {
        return { message: 'The submitted email address is already in use. Sign in or use a different email address.', fields: { email: 'This email address is already in use.' } };
    }
    if (operation !== 'login' && error.status === 503 && error.problem?.instance === `/api/auth/${operation}`) {
        return { message: 'Account registration is temporarily unavailable. Try again later. You can still sign in to an existing account.', fields: {} };
    }
    if (operation === 'register' && error.status === 400 && error.problem?.instance === '/api/auth/register'
        && error.problem.detail === 'Verification code is invalid or expired. Request a new code if needed.') {
        return { message: 'Verification code is invalid or expired. Request a new code if needed.', fields: { code: 'Check your verification code.' } };
    }
    if (error.status !== undefined && error.status >= 500) return { message: 'Something went wrong on our side. Try again in a moment.', fields: {} };
    // The transport has admitted the full ProblemDetail envelope and allowlisted codes, not its raw messages.
    const fields: Record<string, string> = {};
    if (error.status === 400 && error.problem?.instance === `/api/auth/${operation}`) {
        for (const { field, code } of error.problem.errors ?? []) {
            if (field === 'email' && ['NotNull', 'NotBlank', 'Email', 'Pattern'].includes(code)) fields.email = 'Enter a valid ASCII email address.';
            if (operation === 'register' && field === 'password' && ['NotNull', 'StrongPassword'].includes(code)) fields.password = 'Use at least 15 Unicode characters and at most 72 UTF-8 bytes.';
            if (operation === 'register' && field === 'displayName' && ['NotNull', 'DisplayName'].includes(code)) fields.displayName = 'Use a nonblank display name of at most 100 characters without controls.';
            if (operation === 'login' && field === 'password' && code === 'NotNull') fields.password = 'Enter your password.';
        }
    }
    return { message: failure.message, fields };
}
function exactKeys(value: Record<string, unknown>, keys: string[]) {
    return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
export function decodePublicUser(value: unknown): PublicUser {
    if (!isRecord(value) || !exactKeys(value, ['id', 'displayName', 'role']) ||
        typeof value.id !== 'string' || !uuid.test(value.id) || typeof value.displayName !== 'string' ||
        !stripInput(value.displayName) || [...value.displayName].length > 100 || control.test(value.displayName) || malformedUnicode.test(value.displayName) ||
        !['Learner', 'Instructor', 'Administrator'].includes(value.role as string)) throw protocolError();
    return Object.freeze({ id: value.id, displayName: value.displayName, role: value.role as UserRole });
}
function jwtPart(value: string): unknown {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) throw protocolError();
    const bytes = Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}
// Private response timing never enters the DTO, browser storage, URLs or telemetry.
const loginDeadlines = new WeakMap<LoginResponse, number>();
/** Browser parsing checks the fixed profile; only the backend validates JWT wall-clock claims. */
function loginLifetime(response: LoginResponse): number {
    const parts = response.accessToken.split('.');
    if (parts.length !== 3 || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(parts[2])) throw protocolError();
    const header = jwtPart(parts[0]), claims = jwtPart(parts[1]);
    if (!isRecord(header) || header.alg !== 'HS256' || header.typ !== 'JWT' || !isRecord(claims) ||
        typeof claims.sid !== 'string' || !uuid.test(claims.sid) || claims.sid !== claims.sid.toLowerCase() ||
        claims.iss !== 'codemastery' || !(claims.aud === 'codemastery-api' ||
            Array.isArray(claims.aud) && claims.aud.every((entry) => typeof entry === 'string') && claims.aud.includes('codemastery-api')) ||
        typeof claims.sub !== 'string' || !uuid.test(claims.sub) || claims.sub.toLowerCase() !== response.user.id.toLowerCase() ||
        !Number.isSafeInteger(claims.iat) || !Number.isSafeInteger(claims.exp) ||
        (claims.iat as number) < 0 || (claims.exp as number) - (claims.iat as number) !== 900) throw protocolError();
    // The issuer truncates iat to whole seconds. Deduct that precision unit and
    // anchor before dispatch, so network/body/coordination delays never extend the grant.
    return (Math.min(response.expiresIn, (claims.exp as number) - (claims.iat as number)) - 1) * 1000;
}
/** Keep the private request deadline in its original monotonic coordinate for the entire session. */
export function loginDeadline(response: LoginResponse): number {
    const deadline = loginDeadlines.get(response) ?? -Infinity;
    if (!Number.isFinite(deadline) || deadline <= performance.now()) throw protocolError();
    return deadline;
}
/**
 * The access token's refresh-session claim (`sid`, ADR014 §3), decoded only so the provider can
 * tell an in-place rotation from a different session. It authorizes nothing; null when absent.
 */
export function accessSessionId(accessToken: string): string | null {
    try {
        const claims = jwtPart(accessToken.split('.')[1] ?? '');
        return isRecord(claims) && typeof claims.sid === 'string' && uuid.test(claims.sid) ? claims.sid.toLowerCase() : null;
    } catch { return null; }
}
export function decodeLoginResponse(value: unknown, requestedAt = performance.now()): LoginResponse {
    if (!isRecord(value) || !exactKeys(value, ['accessToken', 'tokenType', 'expiresIn', 'user']) ||
        typeof value.accessToken !== 'string' || value.tokenType !== 'Bearer' || value.expiresIn !== 900) throw protocolError();
    const response: LoginResponse = { accessToken: value.accessToken, tokenType: 'Bearer', expiresIn: 900, user: decodePublicUser(value.user) };
    if (!Number.isFinite(requestedAt) || requestedAt > performance.now()) throw protocolError();
    loginDeadlines.set(response, requestedAt + loginLifetime(response));
    loginDeadline(response);
    return Object.freeze(response);
}
export interface PasswordResetRequestPayload { email: string }
export interface PasswordResetConfirmPayload { token: string; password: string }
export interface PasswordResetResponse { message: string }
/** CT02-REST approved bodies (ADR006 §9.3, OpenAPI `const`); the UI shows them verbatim. */
export const passwordResetRequestedMessage = 'If an account matches, a password reset link will be sent.';
export const passwordResetCompletedMessage = 'Password reset. Sign in with your new password.';
/** CT02 requests use the same CT01 canonical email as sign-in; invalid input never reaches transport. */
export function passwordResetRequestInput(payload: PasswordResetRequestPayload): PasswordResetRequestPayload {
    return { email: canonicalEmail(payload.email) };
}
/** The capability is passed through unchanged (the server decides validity); the password is checked, never altered. */
export function passwordResetConfirmInput(payload: PasswordResetConfirmPayload): PasswordResetConfirmPayload {
    checkPassword(payload.password);
    return { token: payload.token, password: payload.password };
}
function decodeResetMessage(value: unknown, message: string): PasswordResetResponse {
    if (!isRecord(value) || !exactKeys(value, ['message']) || value.message !== message) throw protocolError();
    return Object.freeze({ message });
}
export const decodePasswordResetRequested = (value: unknown) => decodeResetMessage(value, passwordResetRequestedMessage);
export const decodePasswordResetCompleted = (value: unknown) => decodeResetMessage(value, passwordResetCompletedMessage);
