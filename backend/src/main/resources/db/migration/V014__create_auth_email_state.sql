-- AUTH-EMAIL-2026-12-07-r1. No grants: CT17 runtime policy owns privileges.
CREATE TABLE public.registration_challenges (
    handle_digest bytea PRIMARY KEY CHECK (octet_length(handle_digest) = 32),
    email text NOT NULL,
    code_digest bytea NOT NULL CHECK (octet_length(code_digest) = 32),
    created_at timestamptz NOT NULL,
    issued_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    deadline_at timestamptz NOT NULL,
    sends integer NOT NULL CHECK (sends BETWEEN 1 AND 3),
    failures integer NOT NULL CHECK (failures BETWEEN 0 AND 5),
    CHECK (created_at <= issued_at AND issued_at < expires_at AND expires_at <= deadline_at)
);
CREATE INDEX ix_registration_challenges_email ON public.registration_challenges (email);
CREATE INDEX ix_registration_challenges_deadline ON public.registration_challenges (deadline_at);

-- Fixed UTC windows. Keys are purpose-separated SHA-256, never plaintext addresses/IPs.
CREATE TABLE public.auth_email_limits (
    key_digest bytea NOT NULL CHECK (octet_length(key_digest) = 32),
    window_at timestamptz NOT NULL,
    uses integer NOT NULL CHECK (uses >= 0),
    PRIMARY KEY (key_digest, window_at)
);
-- Submission reservations survive restarts. Unknown SMTP outcomes are never refunded.
CREATE TABLE public.auth_email_budgets (
    day date PRIMARY KEY,
    recovery integer NOT NULL CHECK (recovery >= 0),
    registration integer NOT NULL CHECK (registration >= 0)
);
