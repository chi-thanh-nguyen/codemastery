# Authentication decisions

This reference owns the binding decisions, rationale and approval provenance for this topic. Technical guides describe implementation and procedures; this record does not create new approval, independent acceptance or operational authority.

AUTH-SESSION-2026-11-16-r1 and its 16–17 November corrections govern session-bound access JWTs, refresh cookies, logout and reset revocation. Earlier stateless/no-refresh/no-cookie/client-only-logout clauses are predecessor history only within that exact supersession scope; identity, credential predicates, role/resource policy and unrelated gates remain effective. ADR004 governs the earlier LEADER_APPROVED records despite their dated pending-integration prose.

## Decision and revision map

### Transactional authentication email — 7 December 2026

**AUTH-EMAIL-2026-12-07-r1: bounded decision under explicit Leader delegation
for [PR #360](https://github.com/chi-thanh-nguyen/codemastery/pull/360).** The
authorizing task explicitly grants "contract amendments, repository structure
additions" and delegates extending the "reset-only email exception" to exactly
password recovery and registration email verification. This records that actual
instruction, not a personal Leader review or independent acceptance. The changes
below supersede only the affected CT01 registration, CT02 delivery/configuration
and reset-only email clauses. Other Auth/session, architecture and notification
invariants remain effective; canonical originals are unchanged. Protected
integration, activation, deployment and residual-risk acceptance remain separate.

- Auth sends only reset links and pre-account registration codes (presentation
  follows the [bounded format amendment](#transactional-email-presentation--8-december-2026)),
  sharing the existing mandatory authenticated STARTTLS/certificate/hostname
  policy. The Leader-provisioned provider is Resend (`smtp.resend.com:587`, user
  `resend`); runtime credentials remain operator-owned. Use the bare sender
  `noreply@auth.codemastery.app` and reset origin `https://codemastery.app`.
- Public registration requires `challenge` and six-digit `code` in addition to
  the existing fields. Closed/strict JSON and no-store apply. No legacy payload,
  disabled integration or provider failure permits unverified creation. Creation
  of an ACTIVE Learner and consumption of all that email's proofs are atomic;
  existing accounts/roles acquire no inferred verification label or new login rule.
  Validate proof before any account-existence probe or BCrypt work: unknown/used
  proof is generic 400 for existing and absent accounts alike. A database email
  uniqueness race after valid proof remains 409. Registration owns its physical
  transaction; callers already in a transaction are rejected before proof writes.
- The request operation takes `{email}`; resend takes `{email,challenge}`. Both
  return 202 `{message,challenge,retryAfterSeconds:60}` without revealing account,
  challenge or delivery state. Initial handles are fresh random 256-bit values
  even on suppression; only their SHA-256 digests persist. OTPs use SecureRandom
  and HMAC-SHA256 with an independent runtime `REGISTRATION_OTP_SECRET`.
- Up to three independent challenges per email preserve other browsers' proofs.
  Each has a 30-minute absolute deadline, ten-minute code TTL bounded by that
  deadline, 60-second resend cooldown, three sends and five wrong guesses.
  Per-email UTC windows cap sends at three/hour and five/day, and verification
  checks at ten/hour across challenges; resend never resets those counters.
  Wrong guesses commit before returning generic 400. Reload/cancel discards the
  browser-memory handle and requires a new request. Passwords are not persisted
  before verification; proofs travel in POST bodies only.
- Eligibility/cooldown precede durable quota reservation and capability writes.
  Quota denial preserves prior codes/reset tokens and address send allowances;
  address allowance and shared reservation commit together. Email advisory locks precede
  challenge work; reset retains User-first locking. A separate global quota mutex
  follows eligibility. SMTP starts after commit without database locks; failed or
  unknown acceptance is never refunded or automatically replayed.
- Application budgets default to 90/day UTC and 2,700 over the current plus
  preceding 31 UTC dates, conservatively covering an unknown monthly billing
  anchor. Registration leaves 20/day and 600/window reserved for recovery;
  recovery additionally allows six sends/email/UTC day. The four `AUTH_EMAIL_*`
  inputs configure these limits. Other provider usage and restored ledger loss
  require operator reconciliation. Free quota cannot support 50 initial OTPs,
  50 resends and recovery on the same day.
- Registration has two workers, 64 pending requests and a 30-second admission
  age limit, separate from recovery's queue. Shared SMTP starts are spaced by
  200 ms outside transactions. These bound resources; they assert no throughput
  SLA or production-load acceptance. V014 owns durable challenges, abuse counters
  and submission reservations, with bounded opportunistic expiry cleanup.
- `REGISTRATION_EMAIL_ENABLED=false` disables registration admission; valid
  independent secret and active transport are required when enabled. Otherwise
  registration returns safe 503 while login continues. Compose/VM guards now bind
  the existing SMTP/reset inputs and the new feature/budget inputs. No SDK,
  broker, Redis, new service or real-provider test is authorized by this record.
  Malformed shared budgets disable both email purposes rather than preventing
  unrelated login/startup; VM preflight rejects them before activation.
- A pre-V014 binary is not an approved rollback target: it permits unverified
  registration. Restore must retire restored capabilities/sessions and reconcile
  provider usage before reopening admission; migration/restore alone proves none
  of those operational conditions.

### Registration verification work — 9 December 2026

**AUTH-EMAIL-VERIFY-2026-12-09-r1 — bounded Leader-delegated decision for
[PR #359](https://github.com/chi-thanh-nguyen/codemastery/pull/359).** The explicit
F01–F15 instruction authorizes this defensive refinement of AUTH-EMAIL r1’s
verification work and the synchronized S2 presentation. It changes no public
payload, response, proof predicate, schema, quota, expiry or session contract.

Every well-shaped proof computes its HMAC and compares fixed-length digests,
including unknown/foreign proofs. After the email advisory lock, use one challenge
read and one conditional admission/failure statement for unknown, foreign,
expired, exhausted and wrong proofs. Only an eligible, email-bound challenge
spends the existing ten/hour allowance; a wrong eligible attempt commits its
failure before the generic refusal. Unknown inputs create no counter or challenge
row, and foreign/expired/exhausted proofs spend no other challenge’s allowance.
Account creation/consumption remain atomic and BCrypt remains behind valid proof.
No dummy BCrypt, artificial delay, extra global mutex or padding write is added.
Database/cache/scheduler effects can still vary; this is bounded work equalization,
not a constant-latency or production exploitability guarantee.

Request/resend 202 acknowledges best-effort work only: it establishes neither
challenge persistence, code replacement nor delivery. The UI retains the entered
code, treats `retryAfterSeconds` as a request delay, offers the same sign-in/reset
and start-again recovery to everyone, and never infers authoritative expiry or
account existence. [DESIGN.md S2](../../DESIGN.md#s2-sign-in-create-account-and-recovery)
owns presentation. AUTH-EMAIL r1’s queue bounds, secure randomness, budgets/recovery
reserves, no automatic replay and operational/independent acceptance gates remain.

### Transactional email presentation — 8 December 2026

**AUTH-EMAIL-PRESENTATION-2026-12-08-r1 — bounded Leader-delegated decision.**
The Leader's explicit “CodeMastery — Premium Transactional Auth Email Design”
task (§§1, 6, 10) authorizes branded HTML with an equivalent plain-text alternative,
the necessary owning documentation amendments and minimal Auth-owned helpers.
This supersedes only the plain-text-only format restrictions in AUTH-EMAIL r1,
CT02 delivery and the AU07 transport record; their historical rationale and all
other constraints remain effective. It grants no independent acceptance or deployment.

The Leader's same-day critical-refinement follow-up additionally authorizes the
official CodeMastery logo. Both purposes use UTF-8 `multipart/alternative` (plain
text first, HTML representation second); that representation is `multipart/related`
with HTML first and one fixed, packaged PNG referenced by a constant CID. Image
loading is local to the message, not a remote request. Composition failures remain
isolated to delivery; inactive delivery does not read the asset. Preserve the
configured bare From address, display name `CodeMastery` and existing subjects.
Fixed templates escape inserted values; the selectable six-digit OTP
and exact trusted reset URL/fragment remain unchanged. Both alternatives explain
the same purpose, expiry, browser binding where applicable and unsolicited-request
guidance. No remote resources, tracking, new provider/configuration, capability in
headers or additional authentication action is permitted. Layout and email-client
adaptations belong to [DESIGN.md S2](../../DESIGN.md#transactional-auth-emails).
Auth services, SMTP security/deadlines/redaction, pacing, quota reservations,
failure isolation and no-retry/no-refund semantics are unchanged.

| Source | Revision and disposition | Effective scope |
| --- | --- | --- |
| [ADR001 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR002 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR006 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 3 topic slices; unrelated decisions stay with their owning domain |
| [ADR010 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |
| [ADR014 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 11 topic slices; unrelated decisions stay with their owning domain |
| [ADR012 original](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md) | Original slice-specific IDs, statuses and authority are preserved in the topic sections | 1 topic slice; unrelated decisions stay with their owning domain |

Original section numbers inside retained clauses identify the linked original record. Explicit supersession notices govern predecessor text; neither relocation nor the age/order of a record grants approval.

<a id="adr001-11-ct01-approved-technical-contract--protected-integration-pending"></a>

## CT01 identity, authentication and authorization baseline

| Record | Authority and scope |
| --- | --- |
| [11. CT01 approved technical contract — protected integration pending](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/001-modular-monolith-module-boundaries.md#L172-L487) | CT01-2026-10-21-r1: DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED by the bounded effectiveness decision in governance.md. Session clauses are superseded only as AUTH-SESSION specifies. |

### Authority and unchanged baseline

**CT01-2026-10-21-r1: DELEGATED_TECHNICAL_APPROVAL;
[LEADER_APPROVED](README.md#approval-status-labels).** On 2026-10-21 (Asia/Ho_Chi_Minh),
the Project Leader @chi-thanh-nguyen explicitly delegated actual technical
approval, reaffirmation and justified refinement of CT01/CT03 in the instruction
“CodeMastery — Complete CT01/CT03 Technical Approval Under Explicit Leader
Delegation”. After the independent reconciliation below, Codex, acting as
delegated technical approval authority, **approves the CT01-owned contracts in
§§11.2–11.5**, with the exclusions and implementation gates recorded here.
This revision is selected and technically approved, not another proposal.
Its new approvals become effective on `main` only through protected integration;
no GitHub APPROVE review, CODEOWNER approval or implementation is asserted.
Sections 1–10 and all unaffected decisions retain their existing authority.

The 2026-10-17 analysis/selection instruction produced the proposal integrated in
PR #82; that merge did not approve all embedded selections. The present delegation
resolves their technical-approval gate, not the independent review/protection
gates. The Leader's separate, personal 2026-10-21 acceptance in §11.3 resolves
the retained logout-risk gate; it is not inferred from delegated authority.

**Bounded update, 2026-10-18:** PR #82 is integrated as `39748f6`. The Leader
separately signed off CT01.identity and its limited U01 binding by explicit
instruction in this Codex session; §11.4 records that approval. Remaining CT01
conditions and logout risk were not approved by that earlier instruction.
Required review/implementation/verification gates were not waived.

### Alternatives and selected contracts

| Decision | Selected solution and rationale | Rejected/deferred alternatives |
| --- | --- | --- |
| Logout/revocation | APPROVE client-local logout with fixed non-sliding 15-minute access JWT and the Leader's specific risk acceptance in §11.3. Fits existing bearer/memory policy without new state/schema; it offers bounded exposure, not immediate revocation. | Durable token versions/session tables need schema and lifecycle approval; external revocation storage adds infrastructure; an in-memory denylist can resurrect revoked tokens on restart and is not durable across instances. A fail-closed allowlist avoids resurrection but adds session state, restart logouts and capacity/concurrency obligations. Shorter expiry increases reauthentication without eliminating replay. No mandatory source requires immediate server revocation. |
| Identity | Minimal read-only Auth application facade in existing `UserAccountService.java`, with immutable nested public boundary types. | Importing `AuthenticatedUser`, Auth entities/repositories or joining Auth tables leaks internals; a new top-level interface/file needs structural approval; JWT claims alone cannot enforce current account state. |
| Instructor identity | Bulk UUID-to-displayName lookup for Course-owned IDs; no email or account objects. | Per-row lookups encourage N+1 queries; extending REST DTOs here would reopen CT21's selected shape; a public user-directory endpoint is unnecessary. |
| Authorization | Auth validates identity/current status; owning module enforces explicit role and resource rules, default deny. | Frontend guards or token role claims alone permit bypass/stale privileges; implicit Administrator superuser inheritance is not approved. |
| Client coordination | Existing memory-only provider; session-generation checks prevent old responses restoring/clearing a newer session. | Persistent token storage, cookies, refresh sessions and automatic POST retries change approved contracts or replay risk. |

### Login, logout and token lifecycle

Preserve ADR002 exactly: canonical ASCII email, unchanged password predicate,
BCrypt `$2b$` cost 14, Learner-only registration without auto-login, DTO role
values `Learner`/`Instructor`/`Administrator`, and the existing register/login
OpenAPI payloads. `AuthService` owns orchestration and the uniqueness-race-to-409
mapping. Supplied role/status or other unknown registration properties are 400.
Missing/null/wrongly typed login fields or invalid email syntax are 400; otherwise
incorrect credentials, including an unsuitable password, missing account or
locked account, share the same 401 representation. Never truncate/normalize a
password; do not call BCrypt with an over-72-byte candidate. Such candidates take
the generic failure path with dummy verification, as do missing users. Do not
log supplied values or expose which credential/account check failed.

JWT requirements remain HS256, the 32-byte hex-decoded runtime key, issuer
`codemastery`, audience `codemastery-api`, UUID `sub`, NumericDate `iat`/`exp`,
`exp = iat + 900 seconds`, zero skew and rejection at `now >= exp` or `iat > now`.
Issue `typ: JWT`; reject other token types, non-HS256 algorithms, missing/malformed
required claims and failed signature/issuer/audience validation. Never fetch keys
from token-supplied URLs. No password/email/displayName/status/role claims are
needed: role and active/locked status come from Auth-owned data on every protected
request, with no cross-request account-state cache. A missing/locked account is
401; a state-read failure fails closed with a safe 500, not cached authorization.
This does not promise cancellation of a request admitted before a concurrent
account lock; subsequent protected requests must observe committed account state.

There is no refresh token, sliding renewal, persistent login, idle-timeout claim,
server session or logout endpoint in this selection. Login creates an independent
15-minute credential; a later login does not revoke earlier credentials.
Logout immediately clears that browser provider's token, user and private cached
data and invalidates its outstanding session generation. No HTTP call is needed;
logout works offline. Reload also loses the credential. Independently logged-in
tabs/devices are separate sessions; no cross-tab/global logout guarantee is made.
Already-admitted server requests can finish after logout; clearing browser state
does not roll back committed work or cancel server-side effects.

**Material residual risk / personal Leader acceptance recorded 2026-10-21:** a copied access JWT
remains usable after client logout for its remaining lifetime (at most 15 minutes
from issuance), while the account is active and the signing key unchanged. An
attacker can act during that window; this design is not server-side revocation.
Account locking blocks subsequent protected requests but is a CT12-owned action,
not a logout implementation; unlocking before expiry can make an old token usable
again. Key replacement invalidates all old signatures and is an operational
incident action, not routine per-user logout. Asked specifically about copied-token
validity after logout until expiry while active, possible reuse after unlock before
expiry, and unaffected other tabs/devices/already-admitted requests, the Leader
@chi-thanh-nguyen replied **“Accept these specific residual risks”** on 2026-10-21.
This is the Leader's personal acceptance of precisely those facts, separately from
Codex's technical approval. It accepts no broader vulnerability, production
exposure or future session design. Immediate invalidation would require a separately
approved revocation contract; it must never be claimed for this policy.

### CT01.identity: exact public boundary and U01 disposition

**CT01.identity — explicit Leader technical approval, 2026-10-18
(Asia/Ho_Chi_Minh).** @chi-thanh-nguyen approved this read-only facade's existing
location, both methods, documented boundary types/semantics, Course → Auth
direction and limited U01 current-identity binding, referring to the shape already
integrated through PR #82 (`39748f62223fcb90bb198366a377ab9b26e9c05b`). Provenance:
the Leader's explicit response to the CT03 reconciliation question in this Codex
session; Codex records that instruction, not a separate manual GitHub PR review.
The approval expressly excludes logout residual risk, unresolved CT01 checkpoints,
implementation/deployment authorization and integration/security verification.
PR #82 has a Course APPROVED review from @TamiaoNguyen; no Auth/Frontend review
was found there. This instruction does not fabricate those reviews or waive
applicable protected review requirements for this reconciliation PR.

Approved read-only public application facade:
`com.codemastery.modules.auth.application.service.UserAccountService`, at
`backend/src/main/java/com/codemastery/modules/auth/application/service/UserAccountService.java`.
Its only cross-module read methods/types selected here are:

```java
public CurrentIdentity requireCurrentIdentity();
public Map<UUID, String> instructorDisplayNames(Set<UUID> instructorIds);
public record CurrentIdentity(UUID userId, IdentityRole role) {}
public enum IdentityRole { LEARNER, INSTRUCTOR, ADMINISTRATOR }
```

The record/enum are nested public types in that existing file, not new top-level
files. UUIDs and Java collection/string types are the only other exposed types.
`requireCurrentIdentity()` derives identity solely from the trusted request
security context established by Auth after JWT/current-account validation. No
caller-supplied user ID, request DTO or constructed record establishes identity.
No identity exists outside that authenticated request; absence/invalidity raises
Spring Security `AuthenticationException` for the generic 401 path. Infrastructure
principal adaptation stays inside Auth; the application-facing facade must not
expose or require an `AuthenticatedUser` parameter. A future implementation must
preserve application/infrastructure dependency inversion inside existing files.

`instructorDisplayNames` is a read-only, bulk Auth-owned lookup returning an
immutable map of requested Instructor IDs to stored public display names. Course
supplies only IDs from its selected published-course results, bounded by that
operation's existing page/detail scope; empty input returns an empty map, missing
or non-Instructor IDs are omitted, and storage failure propagates as a safe 500.
It returns no email, password/hash, status, entity or mutable account reference.
Account locking is an authentication restriction, not a new rule hiding an
otherwise published course's instructor name. Course must not fabricate names
for omitted IDs. The existing instructorId-only REST DTOs remain unchanged;
their display-name field/fallback requires a CT21 consumer contract before use.

Permitted direction: Course application services → these Auth application reads;
other modules may consume `requireCurrentIdentity()` for already-selected
protected operations, but gain no new resource policy or user-directory access.
Auth never calls Course to satisfy these reads. Auth repositories, domain account
objects and security infrastructure remain private. Own-module services resolve
ownership/enrolment using the trusted UUID; the identity record is not permission
to read another module's data.

The historical planning candidate **U01 (A04 → C03)** identifies infrastructure
identity leakage. The Leader's 2026-10-18 sign-off approves its current-identity
binding to this facade with the documented consumer-specific limitations. Auth
@duyduyit, Course @TamiaoNguyen and Leader @chi-thanh-nguyen remain the affected
owners; no unobserved review is asserted. No graph/native relationship is changed.
Public catalogue/detail need no current actor.
Protected Course method signatures/resource rules (CT03/CT21/CT22), instructor
display REST composition, other feature bindings, recovery (CT02), and Admin
mutation/audit boundaries (CT12/CT31) remain separately gated. Those exclusions
do not prevent review of this read-only identity contract.

### Selected authorization, errors and client/runtime handoffs

| Surface/capability | Authentication and authorization contract |
| --- | --- |
| POST register/login; GET published catalogue/detail | Anonymous as already specified. The client sends no bearer credential on these public operations; unrelated invalid bearer input must not turn the selected public catalogue into a protected resource. No hidden data is exposed. |
| Current-actor identity read | Active, currently validated account of any of the three roles; returns only self UUID/current role. No new REST identity/probe endpoint. |
| Instructor-owned content management | Instructor role plus owning Course/resource check; Learner denied with 403. CT03/CT21 retain exact operation/binding approval. |
| Administrative capability | Administrator role; Learner/Instructor denied with 403. CT12 retains mutations, exact operations and auditing. No implicit role inheritance. |
| Other protected feature operations | Require explicit owning-contract role/resource policy before exposure; unselected routes/capabilities deny by default. No wildcard authenticated access to all `/api/**`. |

Authentication runs before protected business effects. Missing/malformed/expired
bearer credentials or missing/locked accounts yield identical safe 401 errors;
after authentication, an unsupported role gets 403 before resource lookup.
The owning contract then distinguishes unavailable/concealed resources (404)
from authorization denial on a disclosed resource (403). For the Course
predicates, §12.4 defines the exact order and concealment rules; there is no
blanket 403 override for those 404s. All denials prevent protected effects.
Ownership predicates do not follow from role alone. This approved clarification
of authorization selections changes neither effective CT01.core/identity approval
nor CT18's error representation.
Auth's filter-chain `RestSecurityErrorHandler` owns authentication/authorization
errors, including method-security failures; it uses CT18 ProblemDetail just like
MVC, without relying only on `GlobalExceptionHandler` (which rethrows security
exceptions). Use `WWW-Authenticate: Bearer` on 401, without account/token detail.
Do not mislabel role denial as token failure or erase a valid session on 403.

CT16/FE03 Auth-side handoff: tokens stay solely in AuthProvider memory; send Authorization only to
the configured API origin, never URL/cookies/storage/logs. Recheck the origin on
redirects: reject redirected authenticated requests rather than forward a bearer
credential to another origin. Clear on current-session 401/expiry/logout, ignore
late responses from superseded generations, never restore a logged-out session
from an in-flight login, and discard private results after logout. A failed public
login does not clear an unrelated current session. A late 401
from an old session must not clear a newer login. 403 preserves the session;
network/5xx failures are not authentication failures. The UI timer conservatively
bounds the fresh JWT lifetime using the request's elapsed budget under
[CT16-AUTH-CLOCK-2026-12-08-r1](frontend.md#auth-response-timing--ct16-auth-clock-2026-12-08-r1),
and checks expiry before sends/on resume; server validation is
authoritative. No retry of mutations or silent renewal. Browser-controlled state
and role guards never authorize backend access. These are approved CT01 session
requirements on consumers; the delegation does not approve CT16's remaining
router/shell, HTTP implementation choices, dependency or path corrections.

CT18: preserve application/problem+json, about:blank, standard title, status,
safe detail, path-only instance and sorted validation errors without rejected
values. Use the existing shared messages `Authentication failed.` / `Access is
denied.`. Register/login responses and all authentication failures use
`Cache-Control: no-store`; token-carrying traffic requires HTTPS outside the
already-approved loopback development environment. Cookie/session authentication
is not selected. CORS must permit only the consumed explicit origins/methods and
Authorization/Content-Type headers; unauthenticated preflight grants no business
permission. This is not a general CSRF exemption for future cookie-based features.

CT38: retain JWT_SECRET/JWT_EXPIRATION/CORS_ALLOWED_ORIGINS/VITE_API_BASE_URL,
PT15M, fixed issuer/audience and consumption-scoped fail-fast validation. Existing
AppConfig bindings implement part of that input validation, not JWT/security/CORS
enforcement. No new environment variable, secret value, dependency or production
origin is selected. B01/B02 are addressed only for these consumed fields;
production abuse controls, host BCrypt capacity and deployment policy remain
separate prerequisites before external exposure.

Security limits: memory-only storage reduces persistence exposure but cannot
prevent active XSS from stealing/using the bearer token. HTTPS, safe rendering
and secret-free logs remain required; CORS is not authorization or XSS protection.
The already-approved registration 409 reveals canonical-email availability even
though login failures are generic; this is retained policy, not a new privacy
guarantee. Expensive BCrypt does not replace abuse controls or load testing.
No new numerical rate limit, automatic account lock, production exposure or
cookie policy is selected here.

### Acceptance examples, owners and remaining gates

These are contract examples, **not executed security verification**:

| Given / action | Required result and evidence owner |
| --- | --- |
| Valid unused email, approved password/displayName; register | 201 Learner, encoded password, no token; supplied role/status → 400; canonical email race → 409. AU04/AU06, QA01. |
| Valid active account / wrong password / missing account / locked account; login | 200 exact LoginResponse for valid active account; otherwise generic 401 with costly verification and no credential disclosure. AU05/AU06, QA01. |
| Wrong alg/signature/issuer/audience/type; missing claims; future iat; now=exp | Protected authentication fails with generic 401, no side effect. AU05, QA01. |
| Valid token, then committed account lock | Next protected request → 401; database failure → safe 500 and no business work. AU05, QA01. |
| Learner invokes selected Instructor/Admin capability | 403, unchanged state; instructor with wrong resource ownership also denied under owning contract. QA01 requires an approved real operation binding. |
| Logout / copied token / delayed login or 401 response | Browser clears immediately; copied token can still authenticate until expiry while account active; delayed responses cannot revive/erase a newer session. FE03/QA07, AU05/QA01; personal residual-risk acceptance recorded in §11.3. |
| Course consumes identity / renders current selected public DTO | UUID/current role or requested public names only; no Auth internal imports; instructorId-only payload unchanged. AU06/CO04/CO05, Auth/Course review. |

Review must include Auth, Frontend @heizseung, Course and affected protected-operation
owners. The three documentation paths are Leader-owned. Evidence of technical
approval is this exact revision, the explicit 2026-10-21 delegation and separate
§11.3 personal acceptance. Required owner/consumer review and the protected merged
revision remain integration evidence to obtain, not fabricated completed reviews.
No self-authored examples or CI build claim actual security verification. QA01
must later execute the real configured security chain and PostgreSQL account
state, selected approved role/resource operations, and contract JWT boundary cases
at the approved Auth/AuthorizationIntegrationTest locations; QA07 independently
checks browser session behavior. No fake security probe endpoint is authorized to
make a role-denial test pass. Missing protected operation bindings remain an
explicit execution gap, not proof that anonymous catalogue tests satisfy US-01.

Issue #18 retains its effective registration, CT01.identity and limited U01
checkmarks. Its combined login/logout, complete CT01 identity/API and cross-contract
criteria are technically satisfied within CT01 by this revision, but their proposed
checkmarks must wait for effective protected integration. Separate CT16/CT18/CT38
unapproved extensions are excluded, not silently approved to satisfy those criteria.
No Issue closure, Project status/readiness/dependency change, implementation,
deployment or real security verification is authorized by this contract approval.

### Approval disposition and retained gates

All new approvals below use **CT01-2026-10-21-r1**, dated **2026-10-21**,
under the explicit Leader instruction named in §11.1. The PR commit identifies
the exact selected bytes. Labels in this table report disposition; they do not
rewrite ADR002's historical project-specific statuses.

| Decision / consumers | Determination and rationale | Approval disposition / exclusions |
| --- | --- | --- |
| CT01.core / AU04, AU05, AU06, FE03, QA01 | REAFFIRM ADR002's 11 October approval: canonical validation, BCrypt, HS256/claims/lifetime, locked-account exclusion, DTOs and generic failures. Correct, compatible with V001 and no replacement needed. | PREVIOUSLY_APPROVED; EFFECTIVE_APPROVAL via PR #73. No implementation or host-capacity proof. |
| CT01.identity, limited U01 / Auth and protected consumers, Course public names | REAFFIRM the Leader's 18 October approval and exact §11.4 facade. Minimal trusted read surface; public catalogue still has no identity dependency. | PREVIOUSLY_APPROVED; EFFECTIVE_APPROVAL recorded through PR #83. CT21 display-name REST extension, CT02 recovery and CT12 mutations excluded. |
| Login/registration edge semantics and JWT lifecycle / AU05/AU06 | CLARIFY and APPROVE §11.3: malformed requests versus generic credential failure, no BCrypt truncation, fixed JWT validation and current-account reads. Extends pending detail without changing effective CT01.core payloads/policy. | DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED. |
| Logout/session / AU05, FE03, QA01/QA07 | APPROVE client-local logout after evaluating durable and ephemeral revocation alternatives (§11.2); no new state, dependency or endpoint. §11.3 separately records actual Leader risk acceptance. | DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED. No server revocation, global logout or production readiness claim. |
| Role/resource/default-deny and exception handoff / all selected protected consumers | APPROVE §11.5: Auth establishes current identity; owning module checks permission/ancestry; CT18 exceptions propagate through security handling. No duplicate policy, role inheritance or fabricated protected route. | DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED. CT03's exact predicates retain their own approval; other operations remain owner-controlled. |
| CT16/CT18/CT38 interoperability / Auth, shared infrastructure, FE03 | REUSE effective minimum/core slices; APPROVE CT01-side generation/expiry/401/403, error and runtime obligations in §11.5. | DELEGATED_TECHNICAL_APPROVAL; LEADER_APPROVED for new CT01 detail only. Full other-Issue contracts DEFERRED. |

**CT01 verdict: FULLY TECHNICALLY APPROVED; new approvals pending protected
integration.** No previously approved contract is superseded. The pending-selection
dispositions of PR #82/§11 are resolved prospectively by this authority, not
backdated into those historical merges. Protected review, last-push approval,
conversation resolution, required checks and security scanning remain mandatory.
Current CODEOWNERS names the Leader alone for these files; a Leader-authored PR
cannot self-satisfy that review. A compliant independent author/reviewer workflow
is required, without impersonation or protection changes. AU04–AU06/FE03 execution
authorization, real configured security/database/browser verification by QA01/QA07,
capacity/abuse controls and production exposure remain separate gates.

Technical references: [JWT BCP RFC8725](https://www.rfc-editor.org/rfc/rfc8725.html),
[Bearer transport RFC6750](https://www.rfc-editor.org/rfc/rfc6750.html),
[OWASP REST security](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html).
They inform the analysis; project policy and approval come from the sources and
explicit authority above. Codex analyzed and authored this documentation; no AI
service is added to the application.

<a id="adr002-ct01core--delegated_approved"></a>

## CT01.core — DELEGATED_APPROVED

Original record: [CT01.core — DELEGATED_APPROVED](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/002-interim-delegated-contracts.md#L35-L46).

Registration/login email: trim outer whitespace, ASCII lowercase, require syntactically valid ASCII email with no remaining whitespace, consistent with V001 unique canonical email. Password: do not trim or normalize; minimum15 Unicode code points, maximum72 UTF-8 bytes; no character-class rules; reject overflow. displayName: trim, nonblank, maximum100 Unicode code points, no control characters. Learner self-registration only; no supplied role/status accepted. BCrypt $2b$, local work factor14: five measured verification samples median835.355ms, maximum836.828ms with Spring Security crypto7.1.1 on Java25; remeasure on target host before deployment. JJWT0.13.0 fixed HS256, hex-decoded JWT_SECRET exactly64 hexadecimal characters (32 random bytes supplied at runtime, no secret value here), issuer codemastery, audience codemastery-api, UUID subject, iat and exp required, lifetime PT15M, zero expiry clock skew; reject incorrect algorithm/signature/issuer/audience, future iat, expired token or absent claims. Effective account status and role are checked against Auth-owned data for each protected request; locked accounts cannot authenticate or use a token. POST /api/auth/register201 returns {id,displayName,role}; POST /api/auth/login200 returns {accessToken,tokenType:Bearer,expiresIn:900,user:{id,displayName,role}}. No registration auto-login. Role values Learner/Instructor/Administrator at public DTO boundary, mapped to existing learner/instructor/admin storage. Never log passwords/tokens. Generic401 for missing user, bad password or locked account; use an equally costly dummy verification for missing accounts. AuthService owns application orchestration, UserRepository stays inside Auth; transactional registration relies on DB uniqueness and safely maps races to409.

**Display-name clarification — `CT01-DISPLAY-NAME-UNICODE-2026-12-03-r1`
(DELEGATED_APPROVED).** Under the Leader's explicit PR #336 backend-finalization
instruction, display names must contain valid Unicode scalar values: unpaired
UTF-16 surrogates are rejected with 400 before persistence, because PostgreSQL
cannot preserve them. Valid supplementary characters and the existing trim,
nonblank, 100-code-point and control-character rules are unchanged. This refines
only CT01.core's display-name representation; password policy, API fields,
independent review and operational-risk gates are unchanged.

**Credential representation amendment — `CT01-CREDENTIAL-UNICODE-2026-12-03-r1`
(DELEGATED_APPROVED).** The same Leader delegation authorizes rejecting unpaired
UTF-16 surrogates before credential encoding. This supersedes only their admission
by CT01.core/CT01-2026-10-21-r1's literal length predicate and the CT02 confirmation
consumer: Java's UTF-8 replacement would otherwise change the supplied credential,
contradicting the no-normalization invariant. Registration and reset reject them
with 400 before persistence; login uses the generic 401 with dummy verification.
All well-formed Unicode passwords retain the 15-code-point/72-byte bounds, including
space-only passwords, with no character-class rule. Existing hashes, BCrypt,
valid credentials and API fields are unchanged. Replacement or alternate credential
encoding was rejected because it changes input or hash compatibility. Independent
security review, CI, protected integration and operational-risk gates remain.

Rationale: 15-minute lifetime bounds stolen-token exposure while memory-only clients can reauthenticate; fixed HS256 avoids algorithm confusion. Cost14 is the strongest measured candidate under the ~1-second local verification budget. This is evidence about this machine, not a concurrency or production benchmark. Existing three roles/trust boundaries remain.

Alternatives considered: HttpOnly cookie transport adds cookie/CSRF/origin policy and changes the API; localStorage persists theft exposure; refresh/revocation tables create new durable commitments. Stateless logout is simpler but does NOT immediately revoke a stolen token. HS256 suits one trust domain; asymmetric multi-service trust is unnecessary for this monolith. BCrypt remains mandated; no Argon2 substitution.

Owner: Auth @duyduyit; Frontend and Leader review. Consumers: CT01, AU03, AU04, AU05, AU06, FE03, QA01. Checkpoints: ['AU04 password predicate', 'AU05 JWT/security', 'AU06 selected API', 'FE03 Auth client', 'QA01 selected expectations'].

Deferred: Server logout/revocation and explicit acceptance of residual-token validity require Leader security decision; no logout endpoint approved here. Profile/reset/refresh/persistent browser sessions, production abuse controls and external trust/access policy remain unapproved. Rebenchmark cost on deployment host.

<a id="adr006-71-reset-only-email-architecture-exception"></a>

## Reset-only email architecture exception

Original record: [7.1 Reset-only email architecture exception](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L288-L317).

**ARCH-RESET-EMAIL-2026-11-09-r1 — LEADER_AUTHORIZED_BY_EXPLICIT_INSTRUCTION.**
The Leader answered **“Authorize reset-only email exception and record”** after
reviewing the single recommendation in this task. The exception permits only
transactional password-reset email to the account's stored email address. All
learning notifications stay in-app; other email/SMS/push remains excluded.
This is the only architecture scope amendment authorized here. Canonical originals
and AGENTS remain untouched; the architecture derivative carries an explicit
supersession notice rather than rewriting the historical original.

Evidence and necessity: canonical architecture §10 excludes email/SMS/push;
US-01 requires a time-limited link; mandatory requirements §4.1 requires recovery.
V001 supplies email/password hash, with no prior verified recovery factor or token
table. The existing PasswordResetService is empty. An anonymous response cannot
prove ownership; an authenticated-only flow fails a user who lost the credential;
an Administrator-issued link would require an additional identity-verification and
administration contract absent from CT01/CT12. No pre-issued offline factor exists.
This is a missing secure approved channel, not a claim that email is the only
possible design. The single recommended exception was selected because it minimally
extends the existing email identity/self-service screen without adding Admin or
Interaction ownership. It is now authorized; §9 provides Codex's technical approval.

Impacts: Auth delivery orchestration, AU07/FE06, new token persistence and eventual
SMTP adapter/configuration. A trusted HTTPS reset origin, provider/sender, credentials,
adapter/dependency/placement qualification and production abuse/capacity controls
are implementation/deployment gates. No actual provider, host, secret, new deployable
service, runtime grant or residual risk is accepted here. CT01's stateless JWT
contract is unchanged, including the explicit exposure gate in §9.4.

<a id="adr006-9-ct02-recovery-chain--approved-after-the-explicit-exception"></a>

## CT02 recovery chain — approved after the explicit exception

Original record: [9. CT02 recovery chain — approved after the explicit exception](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L418-L573).

`CT02-DELIVERY-2026-11-09-r1`, `CT02-WORKFLOW-2026-11-09-r1`,
`CT02-TOKEN-2026-11-09-r1` and `CT02-REST-2026-11-09-r1` are each
**DELEGATED_APPROVED** under §1, in that order. Auth owns the user, capability,
password change and email orchestration; there is no Interaction/Admin handoff.
This supplies new feature decisions, not a claim that an unused framework default
or earlier CT01 exclusion already approved them.

### Request, delivery and failure isolation

The public request accepts the existing CT01-canonical email representation. For
every syntactically valid request return identical **202** JSON:
`{"message":"If an account matches, a password reset link will be sent."}`.
Lookup, account-status decisions, token issuance and SMTP occur off the HTTP response
path; do not run the worker inline in a transaction after the controller returns. Submit only the canonical email to an Auth-owned single-worker FIFO memory
queue, capacity **128 pending requests**; rejection/full queue returns the same 202.
Queue processing is best effort, not durable delivery: shutdown/failure may lose
an acknowledged request and the user can request again. No account-dependent
response latency/status/body, synchronous SMTP, email echo or delivery status.
No public delivery-status endpoint. Malformed request remains CT18 400.
No credentials on these public operations, and failure never clears another session.

Worker locks the Auth User row before token state. Unknown/locked account sends
nothing; known active account with an outstanding row can reissue at most once per
**PT1M** since that row's issued_at. A successful reset deletes the row; the next
request can then issue immediately, since no issuance-history retention is approved.
Suppressed requests produce no new token, expiry extension or email. A subsequent
eligible request replaces the sole capability for that user and invalidates the
previous link. This is an explicit coarse single-VM protection, not proven
production abuse resistance. Queue size, worker count and minimum interval are
selected bounded technical values; they are not empirical service-level claims.
Ingress rate/size/connection controls and abuse/load qualification remain required
before exposure, without silently adding a rate-limit library or 429 API policy.

Generate the capability, commit its digest/expiry, release the user lock, then send
the link. Never send a link before its transaction commits or hold DB locks over
SMTP. Dispatch failure does not roll back a committed capability or affect login,
account status or password. No automatic send retry/reissue (avoids accidentally
reviving superseded tokens); later user request follows PT1M. A delayed superseded
message may contain an unusable link; confirmation handles it generically. Never
claim successful delivery from 202. Emit only redacted aggregate failure metrics.

Use a fixed, configured, deployment-approved HTTPS frontend origin plus
`/reset-password#token={capability}`. Never derive origin from Host/Forwarded or
request parameters; no open redirect, arbitrary recipient, template HTML or callback.
Email is plain text identifying CodeMastery and the link/30-minute expiry. Provider,
sender and actual trusted origin are required operator inputs with no guessed value.
SMTP must use authenticated certificate-verified TLS and qualified finite network
deadlines; no plaintext fallback.
Implement the Auth-internal delivery port as a nested interface/immutable message
in existing PasswordResetService; a later approved infrastructure adapter and
dependency/file placement must satisfy it. It is not a public cross-module facade.
No SMTP library, adapter file or production binding is added by this PR.

### Capability, storage and confirmation transaction

Use 32 cryptographically random bytes from Java SecureRandom, Base64url without
padding (exactly 43 ASCII URL-safe characters). Persist only SHA-256 of the decoded
32 bytes, never plaintext or a reversible token. Decode and re-encode must equal
the original 43-character token, rejecting noncanonical unused-bit variants; use constant-time digest comparison
where compared in application code. Random opaque capability is distinct from JWT;
no signing-key reuse. SHA-256 is suitable for this 256-bit random value, not passwords.
Passwords retain unchanged BCrypt/StrongPassword; no trim, normalization or truncation.

Select **PT30M** expiry explicitly after evaluating the existing dormant PT30M
setting: it limits link exposure while allowing manual email handling, without
adding another duration. This task approves that exact feature value; it is not
inferred from the default. Service-local UTC Clock supplies issuance/verification
time and can be replaced by a test clock in the existing service's constructor;
no shared Clock bean/CT39 decision. Valid iff issued_at <= now < expires_at.

At the 9 November 2026 approval, this was an approved NEW-migration design,
**not yet implemented at that date**: `public.password_reset_tokens`
owned by Auth; columns id uuid NOT NULL (application UUID v4), user_id uuid NOT NULL,
token_digest bytea NOT NULL, issued_at timestamptz NOT NULL, expires_at timestamptz
NOT NULL. PK pk_password_reset_tokens(id); unique uq_password_reset_tokens_user(user_id)
and uq_password_reset_tokens_digest(token_digest); FK fk_password_reset_tokens_user
to users(id), ON DELETE/UPDATE NO ACTION, NOT DEFERRABLE; CHECK
ck_password_reset_tokens_digest octet_length(token_digest)=32; CHECK
ck_password_reset_tokens_expiry expires_at > issued_at. No defaults, raw capability,
recovery email copy or consumed-history column. One outstanding row per user.
Replace on eligible request; delete on successful reset (single use) in the same
transaction as password update. Expired rows never authorize anything and may be
deleted by a later same-user issuance; no scheduler or retention policy is invented.
Existing UserRepository/UserRepositoryImpl own private SQL and nested value types;
no new entity/repository/service file or cross-module data access is approved.

Confirmation first validates closed request syntax and the unchanged password
predicate, then resolves digest privately, locks User first and re-reads the matching
capability after locking. Check current active status and exact expiry there.
Missing, malformed, used, replaced, expired, future-issued or locked-account token
has the same safe 400 detail **“Reset link is invalid or expired.”**, with no token
or account field error. Do not consume a valid token on password validation failure.
Update password hash and delete that matching token atomically; rollback restores
both. Two confirmations serialize and exactly one can succeed. Request/confirm
races use the same User-first order; the final matching token must still exist.
Never unlock an account, change email/role or silently accept a stale token.
No auto-login, new JWT, refresh token or redirect is returned.

**Account-lock recovery amendment — `CT02-LOCK-RECOVERY-2026-12-02-r1`
(LEADER_APPROVED).** The Project Leader's explicit combined closure/recovery
instruction for [PR #334](https://github.com/chi-thanh-nguyen/codemastery/pull/334)
selects this stronger containment policy. It supersedes only CT02's capability
lifetime across an actual CT12.user `active → locked` transition: Auth deletes
any outstanding capability for that target, including an expired row, in the
same physical transaction as status change, required session revocation and CT31
audit. Failure or rollback restores all four effects; absence is valid. No-op,
role-change and unlock operations do not retire or restore capabilities. No new
audit action, schema or runtime grant is required; CT17-P6 already grants DELETE.
This is a new bounded decision, not historical CT02 noncompliance or independent
acceptance of its implementation.

User-first locking serializes issuance/replacement/confirmation (`FOR UPDATE`)
with CT12.user (`FOR NO KEY UPDATE`). Issuance committed first is retired; a
worker acquiring User after lock observes locked status and issues nothing.
Confirmation committed first remains completed; confirmation waiting behind lock
must re-read capability state and cannot use the old link, even after unlock.
Eligible post-unlock issuance creates a new capability. Deletion also removes the
old row's PT1M issuance timestamp, so post-unlock issuance may be immediate; no
issuance-history store or stronger abuse-control claim is introduced.

A delayed email may still deliver a retired, unusable link. An acknowledged FIFO
request without an issued capability can run against current state after unlock;
this guarantee retires outstanding capabilities, not queued requests or mail.
No queue scanning, global cancellation, credential epoch or new public response
policy is selected. Activation, generic 202/400, expiry and single-use rules stay.
The [owning CT12.user ordering](interaction-and-administration.md#adr012-101-ct12user)
and ADR014 session boundaries remain effective; production risk acceptance,
independent acceptance, integration and deployment remain separate.

### Exact REST and frontend handoff

`POST /api/auth/password-reset-requests` accepts `{email:string}` and returns the
202 acknowledgement above. `POST /api/auth/password-resets` accepts
`{token:string,password:string}` and returns 200
`{"message":"Password reset. Sign in with your new password."}` after commit.
Both are explicitly public (no bearer consumed), JSON-only, no-store, strict
closed DTOs with duplicate/unknown/typed-invalid fields rejected. CT18 400 validation
and safe 500 operational failures apply; neither account existence nor account
locking produces a distinguishable 401/403/404. No new error envelope or status.
AuthController/AuthRequests bind PasswordResetService.requestReset(email) and
resetPassword(token,password). Secret-bearing DTO toString/logging is redacted.

FE06 uses existing authApi/authTypes and ForgotPasswordPage/ResetPasswordPage through
unchanged CT16 shared public transport. Capture fragment into component memory and
immediately replace browser history with `/reset-password` before any API/provider
request; never put capability in query, router returnTo, persistent storage or logs.
Reset page loads no third-party resources and uses Referrer-Policy no-referrer.
Submit capability only in the POST body, disable repeat submission while pending,
show generic invalid/expired feedback, and require ordinary sign-in after success.
Reload loses the capability and requires reopening the email. No token in the DOM,
prefilled visible input or error message. Existing session-generation/abort checks
and no automatic mutation replay remain; these public operations never authenticate
the caller or invalidate an unrelated current session.

### Existing contracts and actual exposure gates

The CT01 stateless JWT validation/logout contract is **unchanged**. Changing a
password does not revoke already issued bearer tokens; they remain subject to
the approved current-account/key/expiry checks and PT15M maximum lifetime.
The earlier personal logout risk acceptance is **not** extended to reset.
This consequence is explicitly **PENDING_LEADER_RISK_ACCEPTANCE** for public
recovery exposure: no risk is accepted by this technical approval or this PR.
Do not claim account-compromise recovery or global logout. A different revocation
guarantee would require separately authorized CT01 change and consumer review.
The present contract remains compatible; it does not silently change token policy.

Required before implementation acceptance/exposure: NEW Flyway migration approval
and execution authorization, minimal runtime privileges, SMTP adapter/dependency
and approved placement, configured trusted origin/sender/TLS secrets, provider
delivery/failure/timing and queue-load tests, current-account lock races, independent
security/module/QA review, implementation authorization and protected merge/CI.
No production service choice, credential, residual-risk acceptance or deployment
is inferred from technical approval.

| Oracle | Input / required outcome — implementation NOT_RUN |
| --- | --- |
| B2-O12 | Known/unknown/locked/full-queue request → identical 202, no account-dependent HTTP wait. Only eligible active worker sends after commit; <PT1M repeat changes nothing. SMTP failure/queue loss never changes password/account or exposes token. |
| B2-O13 | Token 32-byte entropy/43-character canonical encoding; only 32-byte digest stored. PT30M exact-before/equal/after boundary; malformed/replaced/used/locked all generic 400. Password predicate boundaries unchanged. |
| B2-O14 | Barriers: two confirmations → one success; hash-write failure rolls back deletion; request versus confirm rechecks under same User-first lock. No lock held over network send. |
| B2-O15 | Fragment erased before requests; no capability in URL query/history after capture/log/storage/Referer; no third-party reset resources; success returns no JWT and requires sign-in. Existing bearer behavior unchanged, no invented revocation guarantee. |
| B2-O16 | Missing/invalid sender/trusted-origin/TLS/adapter/grant qualifications prevent activation/exposure. No assumed PT30M/default/provider makes unconfigured recovery ready. |

Security mechanism reference: [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).
It supports side-channel possession, indistinguishable requests and expiring single
use; the exact CodeMastery values/semantics above come from this delegated decision.

<a id="adr006-10-au07-implementation-record-and-gate-status--1213-november-2026"></a>

## AU07 implementation record and gate status — 12–13 November 2026

Original record: [10. AU07 implementation record and gate status — 12–13 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/006-batch-02-contract-approvals.md#L574-L811).

This section records the AU07 implementation in
[PR #239](https://github.com/chi-thanh-nguyen/codemastery/pull/239) and the Project
Leader's bounded decisions about it. **It does not re-approve, supersede or modify any
CT02 revision.** `CT02-DELIVERY/WORKFLOW/TOKEN/REST-2026-11-09-r1` and
`ARCH-RESET-EMAIL-2026-11-09-r1` remain effective exactly as written in §§7.1 and 9.
The §9.1 sentence "No SMTP library, adapter file or production binding is added by this
PR" described PR #229; the approved adapter below answers the §9.1 adapter gate rather
than superseding it.

### Authorization provenance

- **12 November 2026, relayed claim (historical, never confirmed as relayed).** The PR
  author @duyduyit relayed, in a Codex session, a Leader instruction authorizing AU07
  implementation, V007 with runtime grants, and the SMTP adapter, and stating that the
  reset-specific JWT risk had been accepted. No Leader-authored record of it was found.
  It is not an authority source. §10.2 replaces it for the items listed there; the
  risk-acceptance part remains unconfirmed.
- **13 November 2026, Leader remediation instruction.** In a Claude Code session, the
  Leader instructed remediation engineering of PR #239 and an independent technical
  assessment, explicitly not as approval of new contracts or risk acceptance. It is the
  authority for the corrections listed after the table in §10.3.
- **13 November 2026, Leader decisions.** The authority for §10.2.

### Leader decisions — `AU07-IMPL-2026-11-13-r1` and `CT17-P6-PRIVILEGES-2026-11-13-r2`

**LEADER_APPROVED, 13 November 2026 (Asia/Ho_Chi_Minh).** Authority: the explicit
instruction of Project Leader and repository Owner @chi-thanh-nguyen, "CodeMastery —
PR #239 Leader Authorization, Contract Synchronization & PR Finalization", given in a
Claude Code session and recorded on
[Issue #180](https://github.com/chi-thanh-nguyen/codemastery/issues/180) from the
authenticated Leader account. These are personal Leader approvals of bounded technical
choices and implementation scope. They are not independent review, CI or merge evidence.

`AU07-IMPL-2026-11-13-r1` approves:

1. **AU07 implementation authorization:** the password-recovery implementation under
   the four CT02 r1 revisions, including the existing Auth service, REST endpoints,
   persistence integration and required tests.
2. **Flyway V007:** `V007__create_password_reset_tokens.sql` exactly as specified in
   §9.2, with no embedded runtime GRANT and no Flyway role placeholder. This approves
   inclusion in the repository and execution in controlled test environments (CI,
   Testcontainers and disposable qualification databases). It does **not** authorize
   execution against a shared or production database.
3. **SMTP adapter and structure:** Spring Mail (`spring-boot-starter-mail`,
   Boot-managed version) and the Auth-owned `SmtpPasswordResetEmailAdapter` under
   `modules/auth/infrastructure/email/`. Transport stays fixed: authenticated SMTP on
   port 587, mandatory STARTTLS, certificate and hostname verification, finite
   timeouts, and transactional reset email only (`ARCH-RESET-EMAIL-2026-11-09-r1`).
4. **Feature-scoped fail-closed behavior:** the backend stays operational without valid
   SMTP/recovery settings. The reset request then keeps the generic 202, issues no
   token and sends no email. Unrelated functionality and backend health are unaffected.

`CT17-P6-PRIVILEGES-2026-11-13-r2` approves a bounded AU07 extension of the CT17 r1
runtime matrix: `users` keeps SELECT, INSERT and adds UPDATE (password_hash);
`password_reset_tokens` gets SELECT, INSERT, DELETE. It approves no other privilege,
role elevation or change. The
[deployment record](../deployment.md#ct17-p6-privileges-2026-11-13-r2--au07-extension-leader_approved-13-november-2026)
holds the revision; the r1 record stays unchanged as history.

**Exclusions:** public recovery exposure, production provisioning, real SMTP
credentials, VM deployment, bypass of independent review, and merging PR #239. The
reset-specific JWT residual risk (§9.4) remains **PENDING_LEADER_RISK_ACCEPTANCE**;
CT01 is unchanged.

### Implementation decisions and their status

| Decision | Gate addressed | Status |
| --- | --- | --- |
| Spring Mail with the Auth-owned adapter in `modules/auth/infrastructure/email/`. The adapter builds its own `JavaMailSenderImpl`, so there is no `spring.mail.*` binding and no Spring Boot mail sender or health contributor | §9.1 adapter, dependency and placement | LEADER_APPROVED (§10.2 item 3) |
| Fixed transport policy: authenticated submission on port 587; STARTTLS enabled and required; server-identity check; 5000 ms connect, read and write deadlines; no trust override or plaintext fallback; plain-text message | §9.1 TLS and finite deadlines | LEADER_APPROVED (§10.2 item 3) |
| Feature-scoped activation. Recovery is active only when `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `PASSWORD_RESET_EMAIL_FROM` (a bare address) and `PASSWORD_RESET_FRONTEND_ORIGIN` are valid and `PASSWORD_RESET_TOKEN_TTL` is PT30M. A valid origin is HTTPS with a lowercase host and has no path, query, fragment, userinfo or wildcard. Otherwise: identical 202, no lookup, capability or email; one variable-named startup warning and an aggregate counter. Confirmation, unrelated features and health are unaffected | B2-O16 | LEADER_APPROVED (§10.2 item 4) |
| `management.health.mail.enabled: false` | §9.1 failure isolation | Conforms (item 4) |
| V007 creates exactly the §9.2 table and grants nothing | §9.2; §9.4 migration gate | LEADER_APPROVED (§10.2 item 2) |
| Runtime privileges come only from the CT17 matrix | §9.4 minimal runtime privileges | LEADER_APPROVED (`CT17-P6-PRIVILEGES-2026-11-13-r2`) |
| Confirmation re-reads the capability after the User lock, without a token row lock, because every capability write holds that lock | §9.2 | Conforms; no contract change |
| Queue capacity 128, single worker, PT1M reissue and PT30M lifetime | §9.1/§9.2 | Unchanged CT02 r1 values |
| JSON-only operations (other media types get CT18 415); strict closed DTOs; generic 400 detail from a code-fixed `BusinessRuleException` public detail (no new exception class or status) | §9.3, §8 | Conforms |
| Tests in `AuthServiceTest` and `AuthorizationIntegrationTest`, plus required updates to existing `CourseRepositoryIntegrationTest` and the CT17 VM test scripts | §8 placement | Existing files only; covered by item 1 |

The 12 November draft also contained a V007 `GRANT … TO ${runtime-role}`, a global
lowercase `DB_USER` rule, required `spring.mail.*` settings and Compose variables that
every environment had to supply. These broke direct-SQL migration paths, the CT17
verification, application health and the VM release, and the 13 November remediation
replaced them as above.

### Gates that remain open

- **Reset-specific JWT residual risk:** §9.4 remains PENDING_LEADER_RISK_ACCEPTANCE. CT01
  is unchanged and nothing is revoked; a previously issued bearer stays valid until its
  own PT15M expiry. An integration test records this behavior and does not establish a
  revocation guarantee. Public recovery exposure requires a separate Leader acceptance.
- **Independent review and integration:**
  - CODEOWNER reviews: Leader for `common/`, configuration, migration, `pom.xml` and
    docs; @tihh647-ui for `infrastructure/`; @TamiaoNguyen for
    `CourseRepositoryIntegrationTest`;
  - the eligible non-last-pusher approval required by the ruleset;
  - required CI on the final head;
  - protected merge, which is not authorized here.
- **Migration execution** on any shared or production database: separately Leader-reserved.
- **Deployment-only:**
  - a separately authorized SMTP binding (the VM release environment allowlist passes
    no SMTP variables, so recovery stays inactive there);
  - real provider delivery and failure qualification;
  - ingress abuse and load qualification;
  - the FE06 frontend handoff.

### Delegated decisions on the independent-review findings — `AU07-REVIEW-2026-11-13-r1` and `CT38-PASSWORD-RESET-2026-11-13-r1`

**DELEGATED_APPROVED, 13 November 2026 (Asia/Ho_Chi_Minh).** Authority line:
DELEGATED_TECHNICAL_APPROVAL. Authority: the explicit instruction of Project Leader and
repository Owner @chi-thanh-nguyen, "CodeMastery — PR #239 Remaining Findings
Remediation", given in a Claude Code session. It authorized the agent to reassess the
seven P2 findings of the independent review of PR #239 head `e685b24`, to resolve the
CT38 variable-name and §9.4 gate-classification findings with contract-compatible
decisions, and to approve and record bounded technical decisions on the Leader's behalf
where they are verified as necessary, sound, secure and consistent with existing
approved contracts. That instruction excludes, and these decisions do not grant:

- acceptance of the reset-specific JWT residual risk (§9.4 stays
  PENDING_LEADER_RISK_ACCEPTANCE);
- production provisioning, shared-database migration execution, public exposure and
  deployment;
- review bypass or merge of PR #239.

These decisions are additions. They re-approve, supersede or modify none of the CT02 r1
revisions, `ARCH-RESET-EMAIL-2026-11-09-r1`, `AU07-IMPL-2026-11-13-r1`,
`CT17-P6-PRIVILEGES-2026-11-13-r2`, CT38.core or any other record. They were made
through AI-assisted development and are not independent review evidence.

#### `CT38-PASSWORD-RESET-2026-11-13-r1` — CT38.feature.password-reset

CT38.core retains a fixed variable list and notes that inventing new names expands the
contract; CT38.remaining stays DEFERRED. The AU07 delivery inputs therefore need their
own bounded slice, following the `CT38-QUIZ-EXPIRY-2026-11-09-r1` pattern (ADR007
§3.2). This slice approves exactly these backend host/process inputs, bound in existing
`common/config/AppConfig.java` and `application.yml` and consumed only by the Auth
recovery activation and its SMTP adapter:

| Environment input | Spring property (`codemastery.security.password-reset.*`) | Validation |
| --- | --- | --- |
| `PASSWORD_RESET_TOKEN_TTL` | `token-ttl` | Existing name and PT30M default (already on `main`); must equal PT30M (`CT02-TOKEN-2026-11-09-r1`) |
| `PASSWORD_RESET_FRONTEND_ORIGIN` | `frontend-origin` | HTTPS origin; lowercase host equal to its ASCII form; no userinfo, path, query, fragment or wildcard |
| `PASSWORD_RESET_EMAIL_FROM` | `email-from` | One bare address, strictly parsed; no display name or list |
| `SMTP_HOST` | `smtp-host` | Required; no whitespace |
| `SMTP_USERNAME` | `smtp-username` | Required; never logged or echoed |
| `SMTP_PASSWORD` | `smtp-password` | Required secret; never logged or echoed; no default |

Every input except the TTL rejects blank values and the existing placeholder rule:
values containing `${` or `<SET_ME`, or exactly `changeme` or `placeholder`. The slice applies `AU07-IMPL-2026-11-13-r1`
item 4 instead of CT38.core's startup failure. Recovery is active only when all six
inputs are valid. Otherwise the backend still starts, recovery stays inactive, and one
warning names the variables but never their values. This matches CT38.core's rule that
optional integrations are validated only when actually consumed. The following stay
fixed in code and have no input:

- the submission port 587;
- mandatory STARTTLS, certificate and hostname verification;
- mandatory SMTP authentication (§10.5.2 item 3);
- finite timeouts.

No `spring.mail.*` binding and no `VITE_*` variable are approved. Local Compose and the
VM release environment allowlist pass none of these inputs. Production values, a
deployment binding and real credentials remain deployment gates, and secrets stay out
of the repository.

#### `AU07-REVIEW-2026-11-13-r1` — findings dispositions

1. **Implementation file scope.** The AU07 additions to existing shared files are
   bounded consequences of approved contracts and stay within `AU07-IMPL-2026-11-13-r1`
   item 1. No new file outside the approved structure is involved.
   - `AppConfig`: the typed settings and activation holder for §10.5.1. This is the
     same placement the CT38.feature precedent uses.
   - `BusinessRuleException` / `GlobalExceptionHandler`: the code-fixed public detail
     for the exact §9.2 400 message. No new exception class, status or error envelope is
     added.
2. **§9.4 gate classification.** §9.4 lists items "required before implementation
   acceptance/exposure". It is read without removing any item.
   - **Before implementation acceptance (independent CODEOWNER review, protected merge
     and CI):** deterministic repository tests of delivery, failure, timing and queue
     behavior, and of current-account lock races. These include the real SMTP exchanges
     with an isolated loopback server, the full-queue and after-commit tests, and the
     runtime-role request-worker run.
   - **Before exposure:** everything in §9.4 that needs a real environment, as listed
     in §10.4. This covers real-provider delivery and failure qualification, timing and
     queue-load or abuse qualification in the deployed environment, configured trusted
     origin, sender and TLS secrets, migration execution authorization, and Leader risk
     acceptance.
   - Merging therefore does not expose recovery or accept any risk. Recovery stays
     inactive wherever the §10.5.1 inputs are absent.
3. **Mandatory SMTP authentication.** An isolated test server reproduced the defect on
   PR head `e685b24`: when the server's post-STARTTLS EHLO did not offer AUTH, the
   adapter delivered the reset message unauthenticated. With `mail.smtp.auth=true`,
   Jakarta Mail skips authentication in that case. §9.1 and §10.2 item 3 require
   authenticated SMTP.
   - The adapter's sender now refuses the connection before `MAIL FROM` unless AUTH
     was offered. When AUTH is offered, Jakarta Mail authenticates during connect and
     fails on rejection.
   - The check uses the Jakarta Mail implementation that `spring-boot-starter-mail`
     already supplies, `org.eclipse.angus:angus-mail`. It is declared at compile scope
     with its Boot-managed version, so no new library, version or technology is added
     (within §10.2 item 3).
4. **Confirmation lock duration.** Confirmation resolves the digest without a lock
   first, so an unknown, used or replaced capability costs no BCrypt work. It then
   computes the cost-14 hash and only after that takes the User row lock to re-read,
   check and write.
   - The §9.2 order (private digest resolution, User-first lock, re-read after locking,
     status and exact expiry checks, atomic update and delete) is unchanged.
   - The lock is no longer held for about a second of hashing, which used to delay the
     same user's foreign-key inserts.
   - The `FOR UPDATE` lock mode is unchanged.
5. **Test-context isolation.** A test-only catch-all `/api/**` controller in
   `JwtTokenProviderTest` was component-scanned into the integration application
   context. There it answered permitted paths and hid the production 415. It is now a
   Spring Boot `@TestComponent`, registered only by its own fixture. An integration test
   asserts the production 415 for both recovery operations and the deny-by-default 403
   for an unlisted operation.
6. **Runtime-role request worker.** `test-runtime-real-backend-privileges.sh` restarts
   the real backend image with recovery activated by synthetic inputs. The SMTP host is
   an unresolvable `.invalid` name, so delivery fails after commit. Under the CT17 r2
   runtime role the run verifies:
   - issuance with a PT30M lifetime and a 32-byte digest;
   - PT1M suppression and FIFO processing;
   - no capability for locked or unknown accounts;
   - no recipient address in the logs;
   - no permission failure.
7. **OpenAPI status vocabulary.** The AU07 operations drop the per-operation marker,
   following the precedent of the PR #101 implemented operations. The Batch 2 summary
   uses the existing `SELECTED_OPERATIONS_IMPLEMENTED_IN_PR_…` form, so neither goes
   stale at merge.

The gates in §10.4 remain open, as do Flyway's automatic application of V007 whenever a
build containing it starts against a database and the remaining operational gates in
the [CT17 r2 record](../deployment.md#ct17-p6-privileges-2026-11-13-r2--au07-extension-leader_approved-13-november-2026).
Starting any such build against a shared or production database executes V007. That
execution remains Leader-reserved under §10.2 item 2 and is not authorized.

<a id="adr010-31-ct01learner-names"></a>

## CT01.learner-names

Original record: [3.1 CT01.learner-names](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/010-batch-05-contract-approvals.md#L79-L109).

**`CT01-LEARNER-NAMES-2026-11-12-r1` — DELEGATED_APPROVED**, [CT01 #18](https://github.com/chi-thanh-nguyen/codemastery/issues/18).
US-13 requires an Instructor to recognise who submitted; no approved read returns
learner names (CT01.identity has only `instructorDisplayNames`). Add, as a bounded
companion that leaves both Leader-approved CT01.identity methods unchanged, to
existing `modules/auth/application/service/UserAccountService.java`:

```java
public Map<UUID, String> learnerDisplayNames(Set<UUID> learnerIds);
```

Read-only bulk lookup of stored public display names for the requested existing
user IDs, immutable result; empty input → empty map; unknown IDs omitted; account
status and later role changes do not hide a name. No email, role, status, entity
or account reference. Storage failure → safe 500. Only Course application services
call it (ADR001 §12.6's Assessment → Course → Auth direction is kept), and only for
IDs that hold an Enrollment row in a Course whose ownership Course has just proven,
bounded by the caller's page. Assessment reaches it through this Course method in
existing `modules/course/application/service/EnrollmentService.java`:

```java
public Map<UUID, String> learnerDisplayNames(UUID courseId, Set<UUID> learnerIds);
```

Course applies CT03 `requireCourseOwnership(courseId)`, keeps only IDs with an
Enrollment row of any status in that Course (a submission can outlive membership),
asks Auth for those and omits the rest. At most 100 IDs per call. No REST user
directory, search or Administrator use is approved; Auth never calls Course or
Assessment. Auth @duyduyit and Course @TamiaoNguyen review.

<a id="adr014-1-authority-provenance-and-scope"></a>

## Hybrid-session authority and scoped predecessor map

| Record | Authority and scope |
| --- | --- |
| [1. Authority, provenance and scope](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L3-L64) | AUTH-SESSION-2026-11-16-r1 and companions: DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED under the named Leader instruction. Dated branch-state observations are historical. |

**DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED**, 16 November 2026
(Asia/Ho_Chi_Minh). On that date the Project Leader and repository Owner
@chi-thanh-nguyen gave the explicit instruction **“CodeMastery — End-to-End Hybrid
Authentication Upgrade with Delegated Technical Approval”**. It delegates to Claude
Code (Anthropic) the authority to select and technically approve the design of a
memory-only access JWT combined with a rotating opaque refresh token in a Secure,
HttpOnly cookie and PostgreSQL-backed refresh sessions; to amend or supersede the
existing technical contracts that conflict with it; to record those decisions in the
same implementation PR; and to synchronize the affected Issues and Project fields.

Claude Code made every selection below **independently under that delegation**. The
Leader did not review or approve any individual selection personally, and no
residual risk in §12 is accepted by the Leader. The delegation excludes, and this
record does not claim: CODEOWNER or other independent review, a GitHub approving
review, CI or acceptance evidence beyond what §9 records as executed, merge or
integration into `main`, deployment, execution of migrations or grants on any shared
or production database, spending, credential or secret changes, and Leader
acceptance of residual risk.

The revisions below are approved and acted upon **in the implementation branch**
`feature/auth-hybrid-refresh-sessions`, [PR #246](https://github.com/chi-thanh-nguyen/codemastery/pull/246). They become effective on protected `main`
only through compliant integration of that PR; until then the earlier contracts
remain the effective `main` contracts. Technical approval is not implementation
completion, independent review, integration verification or deployment readiness;
§13 keeps those gates separate.

Known AI use: Claude Code (Anthropic) analysed the repository, selected the design,
wrote the implementation, tests and this record. No AI service is added to the
application.

### Baseline and affected contracts

Starting `main`: `7aafe96621755fa5d6aa5a9f7debfc0a4e60143e` (verified 16 November
2026; working tree clean; open PRs #240/#241 change the E2E lifecycle and CI only and
are not modified here).

Implementation verified before the change: HS256 access JWT with a fixed 900-second
lifetime held only in React memory; `Authorization: Bearer` on protected APIs; current
account status and role read on every protected request; no refresh token,
refresh endpoint, logout endpoint or server session; `httpClient.ts` used
`credentials: 'omit'`; Spring Security ignored CSRF for `/api/**`; the production
ingress used `proxy_pass_request_headers off` with an allowlist excluding `Cookie`;
E2E asserted no cookies and loss of the session on reload; V007 stored password-reset
capabilities only; production is single-origin HTTPS while the E2E stack used two
loopback ports.

| Contract (revision, authority) | Effect of this record |
| --- | --- |
| CT01.core (ADR002, 11 Oct 2026, DELEGATED_APPROVED; reaffirmed in CT01-2026-10-21-r1) | Bounded amendment: one additional required claim `sid` (§3). Algorithm, key, issuer, audience, subject, `iat`/`exp`, PT15M, zero skew, DTOs, BCrypt, generic failures and current-account checks unchanged. |
| CT01-2026-10-21-r1 (ADR001 §§11.2–11.7, LEADER_APPROVED) | Logout/session, client-coordination, “no refresh/no cookie/no logout endpoint” and the related §11.5/§11.6 clauses superseded as listed in §11. Identity facade (§11.4), authorization order and error contract unchanged. |
| CT16.minimum (ADR002) and CT16-2026-10-24-r1 / CT16-FINAL r1 (setup) | The access token stays memory-only. “Reload requires login”, “no default credentials cookie” and “no silent renewal” superseded by CT16-SESSION (§7). |
| CT38.core (ADR002) | No new variable. `CORS_ALLOWED_ORIGINS` additionally lists the trusted origins of the cookie operations and selects the cookie mode (§5). |
| CT18.minimum / ADR001 §11.5 CT18 paragraph | Representation unchanged. 403 `Access is denied.` added for untrusted cookie-operation origins; 204 for logout. |
| CT14 (testing record) | Session expectations replaced by CT14-SESSION (§9). |
| CT17 P6 r1 + r2 (deployment record) | Extended by CT17-P6-PRIVILEGES-2026-11-16-r3 (two new relations). |
| CT17 P7 ingress allowlist (deployment record) | Bounded amendment CT17-INGRESS-COOKIE-2026-11-16-r1 (three exact locations). |
| AU07 / ADR006 §9.4 residual (earlier bearer valid after reset) | Superseded: reset revokes all refresh sessions and their access JWTs (§6). |
| CT12.user (ADR012 §10.1, “Effects: no cascade”) | Binding addition for the future implementation: locking an account revokes its refresh sessions in the same transaction (§6). Implemented by IN11 in PR #334; protected integration remains separate. |
| Approved architecture, repository structure | Unchanged architecture (Auth module of the modular monolith). Three file additions recorded as STRUCT-AUTH-SESSION-2026-11-16-r1 (§10). |

<a id="adr014-3-auth-session-2026-11-16-r1--access-jwt"></a>

## `AUTH-SESSION-2026-11-16-r1` — access JWT

Original record: [3. `AUTH-SESSION-2026-11-16-r1` — access JWT](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L65-L73).

| Decision | Selection and rationale | Alternatives rejected |
| --- | --- | --- |
| Transport and storage | Unchanged: memory-only in AuthProvider, `Authorization: Bearer`, never in cookies, storage, URLs, history or logs. Protected business endpoints never accept cookie authentication. | Access JWT in a cookie (ambient credential on every endpoint, CSRF surface); storage (persistent XSS exposure). |
| Profile | Unchanged HS256/key/`iss`/`aud`/UUID `sub`/`iat`/`exp`/PT15M/zero skew/`typ: JWT`, plus a **required `sid` claim**: the canonical lower-case UUID string of the refresh session that issued the token. Missing, mistyped or non-canonical `sid` is the generic 401. | A token-version column on `users` (revokes all devices together, needs a `users` UPDATE grant); a denylist (state that can be lost or must be replicated). |
| Per-request check | The filter now loads the account through one join: the user must exist and be active **and** the bound session must be unrevoked and unexpired. A failed read is the existing safe 500. | Keep stateless access tokens (logout would leave a copied token valid up to 15 minutes). |
| Consequence | Logout, replay detection, password reset and (future) account lock end the session's access JWTs **immediately**, not after up to 15 minutes. This is a stronger revocation mechanism, explicitly approved here; it costs one indexed join per protected request that already performed a primary-key read. | — |

**IN11 credential-recovery amendment — `CT12-SESSION-2026-12-02-r1`.**
DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED under the Project Leader's
explicit ADV-05/all-IN completion instruction for
[PR #334](https://github.com/chi-thanh-nguyen/codemastery/pull/334).
Auth retains the validated JWT `sid` in its internal principal and adapts it only
inside Auth, requiring the same authenticated user. Identity-only principals
remain usable by CT01 consumers but cannot authorize IN11 writes. No request
parameter/header/body may select that session; no raw bearer or refresh token
crosses into Admin, and the public CT01.identity facade is unchanged.

For the two CT12.user writes only, the fresh actor-account decision under the
existing r3/User locks is followed by a fresh bound-session read before protections,
no-op return or mutation. Invalid/missing/revoked/expired sessions yield generic
401/no-store/Bearer; actor role/status refusal retains 403 precedence and provider
failure yields safe 500/rollback. Password reset shares the actor User lock:
reset-first refuses the queued mutation, mutation-first may finish before reset.
Session-only logout/replay/replacement/purge can still commit after that unlocked
session read; no commit-time revocation exclusion is claimed. Absolute session
expiry is sampled at revalidation, access-JWT expiry only at initial admission;
refresh-token idle expiry adds no access-request rule. Other admitted application
requests retain their existing completion semantics. The
[owning CT12.user decision](interaction-and-administration.md#adr012-101-ct12user)
defines the complete ordering, exclusions and authority; this amendment grants
no independent acceptance, integration or operational risk acceptance.

<a id="adr014-4-refresh-tokens-sessions-and-schema-v008"></a>

## Refresh tokens, sessions and schema (V008)

Original record: [4. Refresh tokens, sessions and schema (V008)](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L74-L134).

**Token.** 32 bytes from `SecureRandom` (256 bits), carried only in the cookie as
43-character unpadded base64url; only the canonical form is accepted. PostgreSQL stores
the SHA-256 digest (`bytea`, exactly 32 bytes). A digest of a 256-bit random value
needs no salt or slow hash; lookups are exact and indexed. The plaintext never
reaches logs, exceptions, metrics or response bodies; value types redact `toString`.

**Lifetimes (contract constants, not configuration).** Absolute session lifetime
**7 days** from sign-in; each refresh token is valid for **24 hours** of idleness,
capped by the session end; every rotation restarts the idle window. A device that is
not used for 24 hours, or any session older than 7 days, must sign in again.
Rationale: a persistent sign-in for a course platform used on personal and shared
lab computers; the absolute cap bounds a stolen cookie, and the idle cap bounds an
abandoned shared computer. Longer windows were rejected for shared-device exposure;
shorter idle windows for repeated sign-ins between study days.

**Schema `V008__create_refresh_sessions.sql`** (new migration after the verified
V001–V007 inventory; no earlier migration changed; no grants in migrations):

| Table | Columns and constraints |
| --- | --- |
| `refresh_sessions` | `id` uuid PK; `user_id` uuid NOT NULL FK `users` (NO ACTION, not deferrable); `created_at`, `expires_at` timestamptz NOT NULL with `expires_at > created_at`; `revoked_at` timestamptz NULL with `revoked_at >= created_at`; indexes on `user_id` and `expires_at`. |
| `refresh_tokens` | `id` uuid PK; `session_id` uuid NOT NULL FK `refresh_sessions` (NO ACTION, not deferrable); `token_digest` bytea NOT NULL UNIQUE, exactly 32 bytes; `issued_at`, `expires_at` timestamptz NOT NULL with `expires_at > issued_at`; `consumed_at` NULL with `consumed_at >= issued_at`; index on `session_id`; **partial unique index on `session_id` WHERE `consumed_at IS NULL`** (at most one current token per session, so a family can never fork). |

The application supplies all UUIDs and timestamps (microsecond precision). Rotated
tokens keep their rows for replay detection until their session is purged after
expiry.

**Rotation (atomic, READ COMMITTED).** Resolve the digest without a lock (an unknown
digest costs one indexed read), then lock the session row `FOR UPDATE`, re-read the
token under that lock (every token write of a session holds it) and decide:

1. revoked or expired session, expired token, token issued in the future, or digest
   mismatch → 401;
2. token already consumed **less than 30 seconds ago** → 401 **without** revocation:
   a concurrent refresh by the same browser already holds the successor;
3. token consumed 30 seconds ago or earlier → **replay**: revoke the whole session
   (and with it every access JWT bound to it), commit, then 401;
4. missing or locked account → revoke the session, 401;
5. otherwise mark the token consumed, insert the successor with
   `min(now + 24 h, session end)`, issue a new access JWT with the same `sid`.

Revocations commit before the failure is reported. Concurrent presentations of one
token therefore produce exactly one rotation (verified with six parallel requests
against PostgreSQL). Rejected alternatives: returning the successor to a racing
request (requires storing recoverable token material); issuing sibling tokens inside
the grace window (forks the family and weakens replay detection); no grace window
(legitimate cross-tab races would log users out and look like theft).

**Sign-in.** *(Superseded in part by §15: credential revalidation under the User-row lock,
single-account locking and the cross-account replacement order.)* One transaction inserts the session and its first token (the foreign-key
check takes the User key-share lock first, the same User-before-session order as
password reset and CT12), locks the account's active sessions in `id` order (§14), revokes
the session of a refresh cookie the browser still presented (login replacement), then
keeps at most **10 active sessions per account**, revoking the oldest. Afterwards, best
effort and never failing the sign-in, up to 100 globally expired sessions are purged with
their tokens; rows locked by another transaction are skipped (`FOR UPDATE SKIP LOCKED`). A scheduled purge is not
introduced (scheduling stays disabled by default); expired rows of accounts that never
sign in again remain until another sign-in purges them (§12).

<a id="adr014-5-cookie-transport-csrf-origin-and-cors"></a>

## Cookie transport, CSRF, Origin and CORS

Original record: [5. Cookie transport, CSRF, Origin and CORS](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L135-L179).

| Attribute | Selection |
| --- | --- |
| Name | `__Host-cm_refresh` by default: in production and whenever any configured origin is not HTTP loopback (*corrected in §14*). The `__Host-` prefix forces Secure, `Path=/` and no `Domain`, so no sibling host can set, toss or read it. |
| Attributes | `Secure; HttpOnly; SameSite=Strict; Path=/`; no `Domain`; `Max-Age` = the token's remaining idle lifetime. Deletion: same name/path/attributes with `Max-Age=0`. |
| Loopback development mode | Only when **every** `CORS_ALLOWED_ORIGINS` entry is `http://localhost`, `http://127.0.0.1` or `http://[::1]` (any port) is the cookie `cm_refresh` without `Secure`, because WebKit drops Secure cookies on plain-HTTP loopback (observed on 16 November 2026 with the pinned Playwright WebKit; Chromium kept them). This is CT01 §11.5's existing loopback exception; HTTPS deployments cannot select it, and `deploy.sh` already requires `CORS_ALLOWED_ORIGINS` to equal the HTTPS origin. |
| Scope | Read only by `POST /api/auth/login`, `/refresh` and `/logout`. The frontend sends credentials only for these three; the production ingress forwards `Cookie` only to these three exact paths (CT17-INGRESS-COOKIE). Ambiguous duplicate cookies fail closed. |
| Path choice | `Path=/` is required by `__Host-`. Narrower `Path=/api/auth` with `__Secure-` was rejected: it permits cookie tossing from sibling subdomains (session fixation), while exposure to other paths is already removed by credential-omitting fetches and the ingress allowlist. |

**CSRF protection (all three cookie operations).** A dedicated
`RefreshCookieSecurity.TrustedOriginFilter` in the Spring Security chain rejects with
the CT18 403 representation when: `Sec-Fetch-Site` is present and is not
`same-origin`/`same-site`; `Sec-Fetch-Mode` is present and is not `cors`/`same-origin`
(blocks form posts and navigations); more than one `Origin` header is sent; or the
`Origin` is not exactly one of `CORS_ALLOWED_ORIGINS`. Refresh and logout **require** a
trusted Origin (they authenticate with the ambient cookie). Login requires a trusted
Origin **when one is sent**: it authenticates with body credentials, browsers always
send Origin on cross-origin requests, and absent Origin identifies non-browser clients
— this blocks login CSRF without breaking API clients. Spring's synchronizer-token
CSRF stays unused: bearer endpoints carry no ambient credential, and a token would
require a readable cookie or an extra round trip without adding protection beyond
exact Origin checks. SameSite=Strict and CORS are additional layers, never the
decision.

**CORS.** The three cookie paths have their own configuration (registered first):
the same explicit origins, `POST`/`OPTIONS`, request header `Content-Type` only, and
`Access-Control-Allow-Credentials: true`. Every other path keeps the earlier
configuration without credentials. Production is same-origin; credentials matter only
for the same-site loopback development frontend on another port.

**REST contracts** (documented in `docs/api/openapi.yaml`):

- `POST /api/auth/login` — unchanged JSON request/response; adds `Set-Cookie`.
- `POST /api/auth/refresh` — no body; cookie only; 200 with the login representation
  and a rotated `Set-Cookie`; 401 (generic, `WWW-Authenticate: Bearer`, no
  `Set-Cookie`) for every refused refresh; 403 for an untrusted origin.
- `POST /api/auth/logout` — no body; revokes the presented session when known; always
  204 with the deleting `Set-Cookie` (idempotent, also without a cookie); 403 for an
  untrusted origin.

All responses use `Cache-Control: no-store`. A refused refresh never sets or deletes
the cookie: a late failure must not erase a newer cookie written by a concurrent
success or sign-in.

<a id="adr014-6-lifecycle-interactions-errors-and-abuse-controls"></a>

## Lifecycle interactions, errors and abuse controls

Original record: [6. Lifecycle interactions, errors and abuse controls](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L180-L190).

| Event | Behavior |
| --- | --- |
| Logout | Revokes the presented session; its access JWTs fail at once; the cookie is deleted. Other sessions (devices) stay valid; there is no “sign out everywhere” endpoint. |
| Password reset (AU07) | The confirmation transaction, after updating the hash and consuming the capability, revokes every session of the account. Supersedes ADR006 §9.4's residual: a bearer issued before the reset is now rejected. |
| Account lock (CT12.user) | Refresh and every protected request already fail for a locked account, and a refresh attempt revokes that session. **Binding on the CT12.user implementation:** a change to `locked` must also call `UserRepository.revokeRefreshSessionsOfUser` in the same transaction, so unlocking cannot revive older sessions. Role changes need no revocation (the role is read per request and per refresh). |
| Unlock | With the binding above, an unlocked user signs in again. IN11 supplies the audited lock/unlock path. |
| Errors | Refused refresh: generic 401. Untrusted origin: 403 `Access is denied.`. Storage failure: safe 500 (fail closed); no failure path issues tokens or cookies. |
| Abuse controls | Unknown tokens cost one indexed read and take no lock; sign-in remains bounded by BCrypt cost 14; at most 10 active sessions per account; no request rate limiter is introduced (CT01 §11.5's production abuse-control gate remains open, §12). Counters: `auth.refresh.replay_detected`, `auth.refresh.rejected`, `auth.refresh.maintenance.failures` (no identifiers). |

<a id="adr014-11-supersession-register"></a>

## Supersession register

Original record: [11. Supersession register](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L291-L310).

Each entry supersedes only the quoted scope; the historical text stays in place.

| Superseded clause | Replacement |
| --- | --- |
| ADR002 CT01.core: claims list without `sid`; “Deferred: Server logout/revocation … no logout endpoint … refresh/persistent browser sessions … remain unapproved” | §3 (`sid` added), §§4–6 (logout endpoint, refresh, persistent sessions approved). Rest of CT01.core unchanged. |
| ADR002 CT16.minimum: “reload requires login”, “no … default credentials cookie” | §7: reload restores; credentials only for the three cookie operations. |
| ADR001 §11.2 rows “Logout/revocation” and “Client coordination” | §§3–7. |
| ADR001 §11.3 paragraph “There is no refresh token, sliding renewal, persistent login, idle-timeout claim, server session or logout endpoint …” through “… no cross-tab/global logout guarantee is made.” | §§4–7. “Already-admitted server requests can finish after logout” remains true. |
| ADR001 §11.3 sentence “a later login does not revoke earlier credentials” | A sign-in revokes the session of a refresh cookie the browser presented; other sessions remain independent (max 10). |
| ADR001 §11.3 residual-risk paragraph (copied JWT valid after client logout) | Historical Leader acceptance preserved as history. For session-bound tokens the risk is removed by §3; no new acceptance is claimed. |
| ADR001 §11.5 CT16 handoff “No retry of mutations or silent renewal” | Silent renewal approved (§7); no mutation retry retained. |
| ADR001 §11.5 CT18 paragraph “Cookie/session authentication is not selected. CORS must permit only … Authorization/Content-Type headers …” and Security limits “No … cookie policy is selected here” | §5: cookie authentication only for the three Auth session operations with the Origin guard and a separate credentialed CORS configuration. |
| ADR001 §11.6 example “Logout / copied token …” | §9 obligations. |
| ADR006 §9.4 / AU07 residual: earlier bearer valid after reset | §6. |
| setup.md CT16 records (r1, FINAL, PROFILE, CT16.auth) clauses stating memory-only reload loss, no cookie/refresh flow, `credentials: 'omit'` on all fetches, offline-only logout | §7 (pointers added at those sections). |
| deployment.md CT17 records: “no … cookie-based session inference” (CORS row), “No cookie/refresh …”, P7 allowlist without Cookie | §§5, 8. |
| testing.md expectations: memory-only storage, no cookies, reload loses the session | §9. |

<a id="adr014-12-residual-risks-rollback-and-remaining-gates"></a>

## Residual risks, rollback and remaining gates

Original record: [12. Residual risks, rollback and remaining gates](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L311-L352).

Residual risks (**not accepted by the Leader**; recorded for review):

1. **Active XSS** can still use the in-memory token and call refresh while the page
   is open (HttpOnly prevents reading the refresh token, not using it). Safe rendering
   (CT37) and HTTPS remain the mitigations.
2. **Persistent sign-in.** A stolen refresh cookie (malware, unlocked device) is usable
   for up to 24 idle hours / 7 days unless the user signs out, resets the password or
   rotation exposes it as a replay. No “sign out everywhere” endpoint exists.
3. **Grace window.** A thief who presents a stolen, already-rotated token within 30
   seconds is refused without triggering family revocation (it gains nothing, but the
   detection signal is lost).
4. **Browsers without Web Locks** rely on the server grace window for cross-tab races;
   a response lost after the server committed a rotation signs that browser out.
5. **No request rate limiter**; abuse controls before external exposure remain the
   open CT01 §11.5 gate.
6. **Purge** runs only after sign-ins; expired rows of inactive accounts persist.
7. **CT12.user lock revocation** is implemented by IN11 in the account mutation transaction.
8. **Cross-account early revocation** (added 17 November 2026, §16): a rejected sign-in
   presenting another account's cookie leaves that session revoked (availability only).

**Rollback.** Revert the PR before integration. After integration, the previous
application code tolerates an applied V008: Flyway ignores a newer applied migration by
default (`*:future`), Hibernate validates only mapped tables, the old code ignores the
cookie, and its tokens without `sid` would be rejected only by the new code. **A rollback
through `deploy.sh` is not automatic, however** (*corrected in §14*): an older release's
`RUNTIME_PRIVILEGE_MATRIX` does not list `refresh_sessions`/`refresh_tokens`, so its
privilege verification stops with "unexpected relation" and keeps ingress closed. Rolling
back a deployed release needs either a deploy script that keeps the r3 rows or a
Leader-authorized forward migration that drops the two tables. V008 must not be edited; a later forward migration would drop the tables
if the design were withdrawn. An emergency kill switch for all sessions is rotating
`JWT_SECRET` (access tokens) plus revoking all rows (`UPDATE refresh_sessions SET
revoked_at = now()`), an operational action requiring Leader authorization.

**Remaining gates.** Independent Auth (@duyduyit), Frontend (@heizseung),
Infrastructure (@tihh647-ui) and Leader CODEOWNER review; protected integration with
required checks; QA01/QA07 independent verification; V008 execution and r3 grants on
any shared or production database (Leader-reserved; Flyway applies V008 when any build
containing it starts); deployment authorization; Leader decision on the residual
risks above.

<a id="adr014-13-approval-disposition"></a>

## Approval disposition

The following table records the original 16 November 2026 PR-branch disposition.
Its pending-main wording is historical; it does not reverse the effective scoped
session decisions above or establish independent acceptance.

Original record: [13. Approval disposition](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L353-L369).

| Revision | Scope | Disposition |
| --- | --- | --- |
| `AUTH-SESSION-2026-11-16-r1` | §§3–6: session-bound access JWT, refresh tokens, V008 schema, rotation/replay, cookie, CSRF/Origin/CORS, REST contracts, lifecycle interactions, CT12.user binding | DELEGATED_TECHNICAL_APPROVAL; DELEGATED_APPROVED; implemented in the PR branch; not yet effective on `main` |
| `CT16-SESSION-2026-11-16-r1` | §7 frontend coordination | DELEGATED_APPROVED; implemented in the PR branch |
| `CT17-INGRESS-COOKIE-2026-11-16-r1` | §8 ingress | DELEGATED_APPROVED; implemented in the PR branch |
| `CT17-P6-PRIVILEGES-2026-11-16-r3` | §8 privileges | DELEGATED_APPROVED; matrix, script and tests synchronized; no real database provisioned |
| `CT14-SESSION-2026-11-16-r1` | §9 verification obligations | DELEGATED_APPROVED; executed evidence in testing.md; independent QA pending |
| `STRUCT-AUTH-SESSION-2026-11-16-r1` | §10 three file additions | DELEGATED_APPROVED |

Technical references (inform the analysis; approval comes from the authority in §1):
[RFC 9700 OAuth 2.0 Security BCP §4.14 (refresh token rotation)](https://www.rfc-editor.org/rfc/rfc9700.html),
[RFC 6265bis cookie prefixes](https://datatracker.ietf.org/doc/draft-ietf-httpbis-rfc6265bis/),
[OWASP CSRF Prevention Cheat Sheet (Fetch Metadata, Origin verification)](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html),
[OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

<a id="adr014-14-author-self-review-corrections--16-november-2026"></a>

## Author self-review corrections — 16 November 2026

Original record: [14. Author self-review corrections — 16 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L370-L403).

The 16 November author self-review corrections keep all six revision IDs unchanged. Sign-in session locking and issuance are further refined by the 17 November rules below. Purge orders by expires_at/id and uses FOR UPDATE SKIP LOCKED. Trusted-origin comparison ignores ASCII case, matching Spring CORS. Secure __Host- mode applies whenever any configured origin is not HTTP loopback. Rollback through an older deploy.sh lacking r3 relation rows fails privilege verification and keeps ingress closed. Sign-out has the same 15-second request bound as refresh; a hung sign-in inside the Web Lock remains a recorded availability limitation. These are author corrections, not independent acceptance.

<a id="adr014-15-independent-review-remediation--17-november-2026"></a>

## Independent review remediation — 17 November 2026

Original record: [15. Independent review remediation — 17 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L404-L489).

The 17 November author remediation retains all revision IDs. BCrypt verification runs outside locks. Issuance locks exactly one User row FOR NO KEY UPDATE and then requires the stored hash to equal the verified hash and the account still to be active; a mismatch yields the generic 401 without issuance. The salted hash is the credential version. The same User-row lock serializes the 10-session cap. A same-account replacement occurs in that transaction; a cross-account replaced session is revoked first in its own single-row transaction, and issuance never locks a second User. Lock order is User → session → token; rotation, logout, purge and cross-account revoke lock session/token only and never wait for User. Password reset/request worker use FOR UPDATE on User; CT12 keeps its Administrator-id/target lock order, then revokes sessions. A reset/lock committed before issuance prevents issuance; an earlier session is revoked by reset; rotation versus reset ends revoked. No additional runtime grant is required beyond r2 UPDATE(password_hash). The cross-account availability residual remains unaccepted. F04/F05 frontend precedence and later N02/A01 recovery are retained in frontend.md. PostgreSQL/Vitest/native-Web-Lock failures and negative controls are dated original evidence, not independent acceptance of this consolidated text.

<a id="adr014-16-second-independent-review-remediation--17-november-2026"></a>

## Second independent review remediation — 17 November 2026

Original record: [16. Second independent review remediation — 17 November 2026](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/014-hybrid-refresh-session-authentication.md#L490-L554).

Issuance time, session/token expiry and cookie Max-Age are sampled only after acquiring the User-row lock. The cap explicitly excludes the issuing session, retaining that session plus the newest nine others even on timestamp ties. A successful sign-in returns a session active at its transaction commit and never revoked by that same transaction; a later sign-in may revoke it normally. F01 credential revalidation, lock order and grants stay unchanged. The frontend N02 recovery is in frontend.md. Cross-account early revocation remains PENDING_LEADER_RISK_ACCEPTANCE: the browser holds A’s valid cookie, successfully verifies B’s password, then B issuance fails (reset, lock or stale verification); A remains revoked and must sign in again. The effect is availability only, not access gain. Moving revocation after commit could fail after success; locking both accounts reintroduces CT12 ordering risk. No acceptance is claimed.

<a id="adr012-34-ct01user-summaries"></a>

## Bounded public user summaries

| Record | Authority and scope |
| --- | --- |
| [3.4 CT01.user-summaries](https://github.com/chi-thanh-nguyen/codemastery/blob/490f7bf6fb826a7d7a3fb80b5a4f024b6a153493/docs/decisions/012-batch-07-contract-approvals.md#L196-L223) | CT01-USER-SUMMARIES-2026-11-15-r2: DELEGATED_APPROVED; full campaign authority and r2 refinement in interaction-and-administration.md. |

**`CT01-USER-SUMMARIES-2026-11-15-r2` — DELEGATED_APPROVED** (r1 → r2, §21), [CT01 #18](https://github.com/chi-thanh-nguyen/codemastery/issues/18).
Q&A authors may be Learners or Instructors and audit actors are Administrators;
`learnerDisplayNames` (ADR010 §3.1) is Course-only, and CT01.identity's
`instructorDisplayNames` is limited to published-course results (ADR001 §11). Add to existing
`modules/auth/application/service/UserAccountService.java`, leaving both CT01.identity
methods and `learnerDisplayNames` unchanged:

```java
public Map<UUID, UserSummary> userSummaries(Set<UUID> userIds);
public record UserSummary(UUID userId, String displayName, String role) {}
```

Stored display name and current role literal for existing IDs; unknown IDs omitted;
at most 100 IDs per call (callers split larger sets, for example a discussion page
with many replies or a moderation page with reporters and authors, into chunks of at
most 100); no email, account status or credential data. Callers, exactly:
Interaction `DiscussionService` (authors of posts it returns), Admin
`AuditLogService` and `ContentModerationService` (actors and reporters of rows they
return), and Admin `AdminCourseService` (only the `instructorId` values of the
Administrator Course page or hide result it is returning, §10.2, after its active-`admin` check; a
page has at most 100 rows, so at most 100 IDs). Each caller passes only IDs from rows
it is returning; no caller may pass a search term, a role filter or arbitrary IDs, so
this is not a user directory. A missing account is omitted (the caller shows null);
a later role change does not hide a name (the current role is returned). Auth never
calls Interaction or Admin.

## Related references

[Decision index](README.md) · [Architecture](../architecture.md) · [Implementation and verification](../testing.md)
